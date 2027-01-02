import express from 'express';
import {
  getUserStats,
  updateUserSettings,
  sanitizePublicUserSettings,
  PROTECTED_SECURITY_SETTINGS_KEYS,
  normalizeIdentity,
  verifyUserPasswordByIdAsync,
  consumeTwoFactorBackupCode,
  getUserBookmarks,
  getContinueWatching,
  getCustomLists,
  getUserFamilyProfiles,
  getUserActiveSessions,
  revokeUserSessionByPrefix,
  logoutAllUserSessions,
  getUserTotpConfig,
  saveUserTotpConfig,
  setFamilyProfilePin,
  verifyFamilyProfilePin,
  getLatestHandoffState,
  getReleaseSubscriptions,
  getUserAchievements,
  getSavedAccountsByTokens,
  removeAccountFromDeviceVault,
  ensureUserRecoveryConfig,
  regenerateUserRecoveryCodes,
  saveUserRecoveryTelegram,
  createTelegramPasswordResetOtp,
  resetUserPasswordWithCode
} from '../db.js';
import {
  generateTotpSecret,
  generateTotpUri,
  verifyTotpCode,
  generateBackupCodes
} from '../services/totp-service.js';
import {
  sanitizeXSS,
  parseVaultTokensFromReq,
  setSecureSessionCookie,
  setVaultCookieOnly,
  clearSecureSessionCookie,
  parseDeviceNameFromUserAgent
} from '../middlewares/security.middleware.js';
import { dispatchTelegramNotification } from '../services/release-notifier.js';

export { consumeTwoFactorBackupCode };

// Строгий in-memory rate limiter (5 запросов / 15 минут на IP + на нормализованный логин) - P1-1003
const strictAuthRateBuckets = new Map();

function consumeRateBucket(key, maxRequests, windowMs, now) {
  let rec = strictAuthRateBuckets.get(key);
  if (!rec || (now - rec.startTime) >= windowMs) {
    rec = { count: 1, startTime: now };
    strictAuthRateBuckets.set(key, rec);
    return { allowed: true, retryAfter: 0 };
  }
  rec.count += 1;
  if (rec.count > maxRequests) {
    const retryAfter = Math.max(1, Math.ceil((rec.startTime + windowMs - now) / 1000));
    return { allowed: false, retryAfter };
  }
  return { allowed: true, retryAfter: 0 };
}

function createStrictAuthRateLimiter({ prefix, maxRequests = 5, windowMs = 15 * 60 * 1000, getIdentityKey = null }) {
  return (req, res, next) => {
    const now = Date.now();
    if (strictAuthRateBuckets.size > 5000) {
      for (const [k, v] of strictAuthRateBuckets.entries()) {
        if (now - v.startTime >= windowMs) strictAuthRateBuckets.delete(k);
      }
    }
    const rawIp = String(req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1')
      .split(',')[0]
      .trim();
    const ipCheck = consumeRateBucket(`${prefix}:ip:${rawIp}`, maxRequests, windowMs, now);
    let identityCheck = { allowed: true, retryAfter: 0 };
    if (typeof getIdentityKey === 'function') {
      const idVal = normalizeIdentity(getIdentityKey(req));
      if (idVal) {
        identityCheck = consumeRateBucket(`${prefix}:id:${idVal}`, maxRequests, windowMs, now);
      }
    }
    if (!ipCheck.allowed || !identityCheck.allowed) {
      const retryAfter = Math.max(ipCheck.retryAfter, identityCheck.retryAfter);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: `Слишком много попыток. Повторите через ${retryAfter} сек.`,
        retryAfter
      });
    }
    next();
  };
}

export function createAuthRouter({ requireAuth }) {
  const router = express.Router();

  const telegramResetRateLimiter = createStrictAuthRateLimiter({
    prefix: 'pw_req_tg',
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
    getIdentityKey: (req) => req.body?.login || ''
  });

  const passwordResetConfirmRateLimiter = createStrictAuthRateLimiter({
    prefix: 'pw_reset_confirm',
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
    getIdentityKey: (req) => req.body?.login || ''
  });

  const twoFactorVerifyRateLimiter = createStrictAuthRateLimiter({
    prefix: '2fa_verify',
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
    getIdentityKey: (req) => req.user?.username || String(req.user?.id || '')
  });

  const twoFactorDisableRateLimiter = createStrictAuthRateLimiter({
    prefix: '2fa_disable',
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
    getIdentityKey: (req) => req.user?.username || String(req.user?.id || '')
  });

  // Активные сессии и устройства (Пункт 3.10)
  router.get('/api/auth/sessions', requireAuth, (req, res) => {
    try {
      const currentPrefix = String(req.token || '').slice(0, 12);
      const sessions = getUserActiveSessions(req.user.id).map(s => ({
        ...s,
        isCurrent: s.token_prefix === currentPrefix
      }));
      res.json({ success: true, sessions });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/api/auth/sessions/revoke', requireAuth, (req, res) => {
    try {
      const { tokenPrefix, allOthers } = req.body || {};
      if (allOthers) {
        logoutAllUserSessions(req.user.id, req.token);
        return res.json({ success: true, message: 'Все остальные сессии завершены' });
      }
      if (!tokenPrefix) {
        return res.status(400).json({ error: 'Укажите идентификатор сессии' });
      }
      revokeUserSessionByPrefix(req.user.id, String(tokenPrefix));
      res.json({ success: true, revoked: tokenPrefix });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 2FA TOTP (Пункт 3.6)
  router.get('/api/auth/2fa/status', requireAuth, (req, res) => {
    try {
      const cfg = getUserTotpConfig(req.user.id);
      res.json({
        success: true,
        enabled: Boolean(cfg.enabled),
        backupCodesRemaining: (cfg.backupCodes || []).length
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/api/auth/2fa/setup', requireAuth, (req, res) => {
    try {
      const secret = generateTotpSecret(20);
      const otpauthUri = generateTotpUri({
        secret,
        accountName: req.user.username || req.user.email || 'user',
        issuer: 'STORM MULTIMEDIA'
      });
      const backupCodes = generateBackupCodes(8);
      // saveUserTotpConfig хеширует backupCodes at-rest; открытые коды возвращаются пользователю один раз
      saveUserTotpConfig(req.user.id, {
        enabled: false,
        secret,
        backupCodes
      });
      res.json({
        success: true,
        secret,
        otpauthUri,
        backupCodes
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/api/auth/2fa/verify', requireAuth, twoFactorVerifyRateLimiter, (req, res) => {
    try {
      const code = String(req.body?.code || '').trim();
      const cfg = getUserTotpConfig(req.user.id);
      if (!cfg.secret) {
        return res.status(400).json({ error: 'Сначала инициализируйте 2FA' });
      }
      const isValidTotp = verifyTotpCode(cfg.secret, code, 1);
      const isValidBackup = !isValidTotp && consumeTwoFactorBackupCode(req.user.id, code);
      if (!isValidTotp && !isValidBackup) {
        return res.status(400).json({ error: 'Неверный код 2FA' });
      }
      saveUserTotpConfig(req.user.id, {
        enabled: true,
        secret: cfg.secret
      });
      res.json({ success: true, enabled: true, message: 'Двухфакторная аутентификация (2FA TOTP) активирована' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/api/auth/2fa/disable', requireAuth, twoFactorDisableRateLimiter, async (req, res) => {
    try {
      const currentPassword = String(req.body?.password ?? req.body?.currentPassword ?? '');
      const code = String(req.body?.code ?? req.body?.totpCode ?? '').trim();
      if (!currentPassword) {
        return res.status(400).json({ error: 'Для отключения 2FA введите текущий пароль' });
      }
      const passwordOk = await verifyUserPasswordByIdAsync(req.user.id, currentPassword);
      if (!passwordOk) {
        return res.status(403).json({ error: 'Текущий пароль указан неверно' });
      }
      const cfg = getUserTotpConfig(req.user.id);
      if (cfg.enabled && cfg.secret) {
        if (!code) {
          return res.status(400).json({ error: 'Для отключения 2FA введите код 2FA TOTP или резервный код' });
        }
        const isValidTotp = verifyTotpCode(cfg.secret, code, 1);
        const isValidBackup = !isValidTotp && consumeTwoFactorBackupCode(req.user.id, code);
        if (!isValidTotp && !isValidBackup) {
          return res.status(403).json({ error: 'Неверный код 2FA или резервный код' });
        }
      }
      saveUserTotpConfig(req.user.id, {
        enabled: false,
        secret: '',
        backupCodes: []
      });
      res.json({ success: true, enabled: false, message: 'Двухфакторная аутентификация отключена' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // =========================================================================
  // БЫСТРОЕ ПЕРЕКЛЮЧЕНИЕ АККАУНТОВ (ACCOUNT SWITCHER)
  // =========================================================================
  router.get('/api/auth/saved-accounts', (req, res) => {
    try {
      const { accounts, validTokens } = getSavedAccountsByTokens(
        [req.token, ...parseVaultTokensFromReq(req)],
        req.user?.id || null
      );
      res.json({
        success: true,
        currentUserId: req.user?.id || null,
        accounts,
        vaultTokens: validTokens
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/api/auth/switch-account', (req, res) => {
    try {
      const targetUserId = Number(req.body?.userId || 0);
      if (!targetUserId) {
        return res.status(400).json({ error: 'Не указан ID аккаунта для переключения' });
      }
      const extraClientTokens = Array.isArray(req.body?.vaultTokens) ? req.body.vaultTokens : [];
      const { validPairs, validTokens } = getSavedAccountsByTokens(
        [req.token, ...parseVaultTokensFromReq(req), ...extraClientTokens],
        targetUserId
      );
      const match = validPairs.find(p => Number(p.user.id) === targetUserId);
      if (!match) {
        return res.status(404).json({ error: 'Сессия этого аккаунта истекла. Пожалуйста, войдите по паролю.' });
      }
      setSecureSessionCookie(res, match.token, req, validTokens);
      const stats = getUserStats(match.user.id);
      const accounts = validPairs.map(({ user }) => ({
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user.username)}`,
        role: user.role || 'user',
        created_at: user.created_at,
        isCurrent: Number(user.id) === targetUserId
      }));
      const cleanUserSettings = sanitizePublicUserSettings(match.user.settings || {});
      delete cleanUserSettings.kv_store;
      delete cleanUserSettings.recovery_codes;
      res.json({
        success: true,
        token: match.token,
        user: {
          ...match.user,
          settings: cleanUserSettings
        },
        stats,
        savedAccounts: accounts,
        vaultTokens: validTokens
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/api/auth/saved-accounts/remove', (req, res) => {
    try {
      const targetUserId = Number(req.body?.userId || 0);
      if (!targetUserId) {
        return res.status(400).json({ error: 'Не указан ID аккаунта' });
      }
      const extraClientTokens = Array.isArray(req.body?.vaultTokens) ? req.body.vaultTokens : [];
      const remainingTokens = removeAccountFromDeviceVault(
        targetUserId,
        [req.token, ...parseVaultTokensFromReq(req), ...extraClientTokens]
      );
      const isRemovingCurrent = req.user && Number(req.user.id) === targetUserId;
      if (isRemovingCurrent) {
        clearSecureSessionCookie(res, req, remainingTokens);
      } else {
        setVaultCookieOnly(res, remainingTokens, req);
      }
      const { accounts, validTokens } = getSavedAccountsByTokens(
        remainingTokens,
        isRemovingCurrent ? null : (req.user?.id || null)
      );
      res.json({
        success: true,
        removedCurrent: Boolean(isRemovingCurrent),
        accounts,
        vaultTokens: validTokens
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // =========================================================================
  // ВОССТАНОВЛЕНИЕ ПАРОЛЯ ЧЕРЕЗ РЕЗЕРВНЫЙ КОД ИЛИ TELEGRAM-БОТА
  // =========================================================================
  router.get('/api/auth/recovery/config', requireAuth, (req, res) => {
    try {
      const cfg = ensureUserRecoveryConfig(req.user.id);
      res.json({
        success: true,
        ...cfg,
        telegramBotConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN)
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/api/auth/recovery/regenerate-codes', requireAuth, (req, res) => {
    try {
      const recoveryCodes = regenerateUserRecoveryCodes(req.user.id);
      res.json({
        success: true,
        recoveryCodes,
        message: 'Новые резервные коды восстановления сгенерированы (сохраните их сейчас - повторно они не отображаются)'
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/api/auth/recovery/telegram', requireAuth, async (req, res) => {
    try {
      const chatId = String(req.body?.telegramChatId || '').trim();
      const sendTest = Boolean(req.body?.sendTest);
      const savedChatId = saveUserRecoveryTelegram(req.user.id, chatId);
      let testSent = false;
      if (sendTest && savedChatId) {
        testSent = await dispatchTelegramNotification(
          savedChatId,
          `🛡️ <b>STORM MULTIMEDIA</b>\nВаш Telegram успешно привязан к аккаунту <b>${req.user.username}</b> для мгновенного восстановления пароля и уведомлений о премьерах!`
        );
      }
      res.json({
        success: true,
        telegramChatId: savedChatId,
        testSent,
        telegramBotConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
        message: savedChatId
          ? (sendTest
              ? (testSent ? 'Telegram привязан, тестовое сообщение доставлено!' : 'Telegram Chat ID сохранён в профиле (для доставки сообщений укажите TELEGRAM_BOT_TOKEN на сервере)')
              : 'Telegram Chat ID успешно сохранён в профиле')
          : 'Привязка Telegram Chat ID очищена'
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/api/auth/password/request-telegram', telegramResetRateLimiter, async (req, res) => {
    try {
      const login = String(req.body?.login || '').trim();
      if (!login) {
        return res.status(400).json({ error: 'Укажите имя пользователя или email' });
      }
      // Проверяем TELEGRAM_BOT_TOKEN ДО генерации и записи OTP (P1-1003)
      if (!String(process.env.TELEGRAM_BOT_TOKEN || '').trim()) {
        return res.status(503).json({
          error: 'Отправка кодов через Telegram на сервере не настроена. Используйте один из резервных кодов восстановления или 2FA TOTP.'
        });
      }

      // Единый неперечислимый (non-enumerating) ответ независимо от существования аккаунта или привязки Telegram
      const genericSuccessMessage = 'Если аккаунт найден и к нему привязан Telegram, одноразовый 6-значный код отправлен.';
      try {
        const { user, telegramChatId, code } = createTelegramPasswordResetOtp(login);
        if (telegramChatId && code) {
          await dispatchTelegramNotification(
            telegramChatId,
            `🔑 <b>STORM MULTIMEDIA - Восстановление пароля</b>\n\nАккаунт: <b>${user.username}</b>\nОдноразовый код сброса пароля: <code>${code}</code>\n\n⏳ Код действителен в течение 10 минут.`
          );
        }
      } catch (_) {
        // Не раскрываем факт существования логина или отсутствия Telegram Chat ID
      }
      res.json({
        success: true,
        message: genericSuccessMessage
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/api/auth/password/reset-confirm', passwordResetConfirmRateLimiter, (req, res) => {
    try {
      const { login, code, newPassword } = req.body || {};
      const ua = String(req.headers['user-agent'] || '');
      const { session, methodUsed } = resetUserPasswordWithCode(
        login,
        code,
        newPassword,
        verifyTotpCode,
        {
          ipAddress: req.ip || '',
          userAgent: ua,
          deviceName: parseDeviceNameFromUserAgent(ua)
        }
      );
      const vaultRes = getSavedAccountsByTokens([session.token, ...parseVaultTokensFromReq(req)], session.user.id);
      setSecureSessionCookie(res, session.token, req, vaultRes.validTokens);
      res.json({
        success: true,
        methodUsed,
        token: session.token,
        user: {
          ...session.user,
          settings: sanitizePublicUserSettings(session.user.settings || {})
        },
        savedAccounts: vaultRes.accounts,
        vaultTokens: vaultRes.validTokens,
        message: `Пароль для «${session.user.username}» успешно обновлён!`
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Мультипрофили, детский режим и PIN-код в БД (Пункт 2.6)
  router.post('/api/auth/family-profiles/pin', requireAuth, (req, res) => {
    try {
      const { profileId, pinCode, ageRating, kidsSafeMode, action } = req.body || {};
      if (!profileId) {
        return res.status(400).json({ error: 'Не указан ID семейного профиля' });
      }
      if (action === 'verify') {
        const result = verifyFamilyProfilePin(req.user.id, profileId, pinCode);
        if (!result.valid) {
          return res.status(403).json({ valid: false, error: 'Неверный PIN-код профиля' });
        }
        return res.json({ valid: true, profile: result.profile });
      }
      const profiles = setFamilyProfilePin(req.user.id, profileId, pinCode, ageRating, kidsSafeMode);
      res.json({ success: true, profiles });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Полное хранение всех настроек и состояния клиента строго в БД (Пункт 1.7 + Zero LocalStorage)
  router.get('/api/user/settings', (req, res) => {
    if (!req.user) {
      return res.json({ authenticated: false, settings: {}, kv: {} });
    }
    const settings = sanitizePublicUserSettings(req.user.settings || {});
    const kvFiltered = { ...(settings.kv_store || {}) };
    delete kvFiltered.storm_local_bookmarks;
    res.json({
      authenticated: true,
      settings,
      kv: kvFiltered
    });
  });

  function serializeSafeKvValue(rawVal, maxLen = 131072) {
    if (typeof rawVal === 'string') {
      const trimmed = rawVal.trim();
      const looksJson = (trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'));
      if (looksJson) {
        try {
          const parsed = JSON.parse(trimmed);
          if (rawVal.length <= maxLen) return rawVal;
          if (Array.isArray(parsed)) {
            const copy = parsed.slice();
            while (copy.length > 0) {
              const s = JSON.stringify(copy);
              if (s.length <= maxLen) return s;
              copy.pop();
            }
            return '[]';
          }
          if (parsed && typeof parsed === 'object') {
            const out = {};
            for (const [pk, pv] of Object.entries(parsed)) {
              const cand = { ...out, [pk]: pv };
              if (JSON.stringify(cand).length <= maxLen) {
                out[pk] = pv;
              } else {
                break;
              }
            }
            return JSON.stringify(out);
          }
        } catch (_) {
          // Невалидный JSON, храним только если укладывается в безопасный предел без обрезки посередине
          return rawVal.length <= maxLen ? rawVal : null;
        }
      }
      return rawVal.slice(0, 65536);
    }
    try {
      const serialized = JSON.stringify(rawVal);
      if (typeof serialized !== 'string') return null;
      if (serialized.length <= maxLen) return serialized;
      if (Array.isArray(rawVal)) {
        const copy = rawVal.slice();
        while (copy.length > 0) {
          const s = JSON.stringify(copy);
          if (s.length <= maxLen) return s;
          copy.pop();
        }
        return '[]';
      }
      if (rawVal && typeof rawVal === 'object') {
        const out = {};
        for (const [pk, pv] of Object.entries(rawVal)) {
          const cand = { ...out, [pk]: pv };
          if (JSON.stringify(cand).length <= maxLen) {
            out[pk] = pv;
          } else {
            break;
          }
        }
        return JSON.stringify(out);
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  router.post('/api/user/settings', requireAuth, (req, res) => {
    try {
      const currentSettings = sanitizePublicUserSettings({ ...(req.user.settings || {}) });
      const body = req.body || {};

      if (body.settings && typeof body.settings === 'object') {
        const sanitizedIncoming = sanitizeXSS(body.settings);
        for (const [k, v] of Object.entries(sanitizedIncoming)) {
          // Блокируем перезапись критических ключей безопасности через /api/user/settings (P0-1008)
          if (PROTECTED_SECURITY_SETTINGS_KEYS.has(k)) continue;
          if (k === 'kv_store') continue;
          currentSettings[k] = v;
        }
      }
      if (body.kv && typeof body.kv === 'object') {
        const kvStore = { ...(currentSettings.kv_store || {}) };
        // Закладки хранятся в реляционной таблице bookmarks - никогда не сохраняем их в kv_store
        delete kvStore.storm_local_bookmarks;
        const serverAchs = getUserAchievements(req.user.id);
        const serverUnlockedIds = new Set(serverAchs.filter(a => a && a.unlocked).map(a => String(a.id)));

        for (const [k, v] of Object.entries(body.kv)) {
          const safeKey = String(k).slice(0, 120);
          if (
            safeKey.startsWith('storm_lift_') ||
            safeKey.startsWith('storm_cal_') ||
            safeKey.startsWith('storm_catalog_') ||
            safeKey.startsWith('storm_cat_') ||
            safeKey.startsWith('storm_search_') ||
            safeKey === 'storm_tv_mode' ||
            safeKey === 'storm_form_factor' ||
            safeKey === 'storm_form_factor_user_explicit' ||
            safeKey === 'storm_local_bookmarks'
          ) {
            continue;
          }
          if (v === null || v === undefined) {
            if (safeKey === 'storm_toasted_achievements_v1' || safeKey === 'storm_local_achievements') continue;
            delete kvStore[safeKey];
          } else if (safeKey === 'storm_toasted_achievements_v1') {
            const mergedToast = new Set(serverUnlockedIds);
            try {
              const prevArr = JSON.parse(kvStore.storm_toasted_achievements_v1 || '[]');
              if (Array.isArray(prevArr)) prevArr.forEach(id => { if (id) mergedToast.add(String(id)); });
            } catch (_) { /* storm-monolith handled */ void _; }
            try {
              const nextArr = typeof v === 'string' ? JSON.parse(v) : v;
              if (Array.isArray(nextArr)) nextArr.forEach(id => { if (id) mergedToast.add(String(id)); });
            } catch (_) { /* storm-monolith handled */ void _; }
            kvStore.storm_toasted_achievements_v1 = JSON.stringify(Array.from(mergedToast));
          } else if (safeKey === 'storm_local_achievements') {
            let prevMap = {};
            let nextMap = {};
            try { prevMap = JSON.parse(kvStore.storm_local_achievements || '{}') || {}; } catch (_) { /* storm-monolith handled */ void _; }
            try { nextMap = (typeof v === 'string' ? JSON.parse(v) : v) || {}; } catch (_) { /* storm-monolith handled */ void _; }
            const mergedMap = { ...prevMap, ...nextMap };
            for (const a of serverAchs) {
              const prevEntry = prevMap[a.id];
              const nextEntry = nextMap[a.id];
              const isUnl = Boolean(a.unlocked || prevEntry?.unlocked || nextEntry?.unlocked);
              const maxProg = Math.min(a.target || 1, Math.max(a.progress || 0, prevEntry?.progress || 0, nextEntry?.progress || 0));
              mergedMap[a.id] = {
                progress: isUnl ? (a.target || 1) : maxProg,
                target: a.target || 1,
                unlocked: isUnl,
                unlocked_at: prevEntry?.unlocked_at || nextEntry?.unlocked_at || a.unlocked_at || (isUnl ? Date.now() : null)
              };
            }
            kvStore.storm_local_achievements = JSON.stringify(mergedMap);
          } else {
            const safeVal = serializeSafeKvValue(v, 131072);
            if (safeVal !== null) {
              kvStore[safeKey] = safeVal;
            }
          }
        }
        currentSettings.kv_store = kvStore;
      } else if (currentSettings.kv_store && typeof currentSettings.kv_store === 'object') {
        delete currentSettings.kv_store.storm_local_bookmarks;
      }
      if (Array.isArray(body.homeRailsOrder)) {
        currentSettings.home_rails_order = body.homeRailsOrder.map(x => String(x).slice(0, 64)).slice(0, 30);
      }
      if (body.activeFamilyProfileId !== undefined) {
        currentSettings.active_family_profile_id = String(body.activeFamilyProfileId || 'main').slice(0, 64);
      }

      const saved = updateUserSettings(req.user.id, currentSettings);
      res.json({ success: true, settings: sanitizePublicUserSettings(saved) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Единый гидратор состояния из БД при старте (0 байт в localStorage)
  router.get('/api/user/bootstrap', (req, res) => {
    try {
      const isExplicitGuest = req.headers['x-storm-guest-mode'] === '1';
      const vaultBootstrap = getSavedAccountsByTokens(
        [req.token, ...parseVaultTokensFromReq(req)],
        (!isExplicitGuest && req.user?.id) ? req.user.id : null
      );
      if (!req.user || isExplicitGuest) {
        return res.json({
          authenticated: false,
          user: null,
          savedAccounts: vaultBootstrap.accounts,
          vaultTokens: vaultBootstrap.validTokens,
          settings: {},
          kv: {},
          bookmarks: [],
          continueWatching: [],
          customLists: [],
          familyProfiles: [],
          handoff: null,
          subscriptions: [],
          achievements: []
        });
      }
      const userId = req.user.id;
      const settings = sanitizePublicUserSettings(req.user.settings || {});
      const stats = getUserStats(userId);
      const bookmarks = getUserBookmarks(userId);
      const continueWatching = getContinueWatching(userId, 16);
      const customLists = getCustomLists(userId);
      const familyProfiles = getUserFamilyProfiles(userId);
      const handoff = getLatestHandoffState(userId, req.query.device || '');
      const subscriptions = getReleaseSubscriptions(userId);
      const sessions = getUserActiveSessions(userId);
      const achievements = getUserAchievements(userId);
      const kvOut = {};
      for (const [k, v] of Object.entries(settings.kv_store || {})) {
        if (
          k.startsWith('storm_lift_') ||
          k.startsWith('storm_cal_') ||
          k.startsWith('storm_catalog_') ||
          k.startsWith('storm_cat_') ||
          k.startsWith('storm_search_') ||
          k === 'storm_tv_mode' ||
          k === 'storm_form_factor' ||
          k === 'storm_form_factor_user_explicit' ||
          k === 'storm_local_bookmarks'
        ) {
          continue;
        }
        kvOut[k] = v;
      }
      try {
        const toastedSet = new Set();
        try {
          const prevT = JSON.parse(kvOut.storm_toasted_achievements_v1 || '[]');
          if (Array.isArray(prevT)) prevT.forEach(id => { if (id) toastedSet.add(String(id)); });
        } catch (_) { /* storm-monolith handled */ void _; }
        let localAchMap = {};
        try { localAchMap = JSON.parse(kvOut.storm_local_achievements || '{}') || {}; } catch (_) { /* storm-monolith handled */ void _; }
        for (const a of achievements) {
          if (!a || !a.id) continue;
          const isUnl = Boolean(a.unlocked || (a.target > 0 && a.progress >= a.target));
          localAchMap[a.id] = {
            progress: isUnl ? (a.target || 1) : Math.max(a.progress || 0, localAchMap[a.id]?.progress || 0),
            target: a.target || 1,
            unlocked: isUnl,
            unlocked_at: localAchMap[a.id]?.unlocked_at || a.unlocked_at || (isUnl ? Date.now() : null)
          };
          if (isUnl) toastedSet.add(String(a.id));
        }
        kvOut.storm_local_achievements = JSON.stringify(localAchMap);
        kvOut.storm_toasted_achievements_v1 = JSON.stringify(Array.from(toastedSet));
      } catch (_) { /* storm-monolith handled */ void _; }

      // Защита от расхождения kv_store со статусами реальных закладок
      if (Array.isArray(bookmarks)) {
        for (const b of bookmarks) {
          if (!b) continue;
          const bId = String(b.media_id || b.id || '').trim();
          const bStatus = String(b.status || b.user_status || '').trim().toLowerCase();
          if (bId && bStatus && bStatus !== 'none') {
            kvOut[`storm_status_${bId}`] = bStatus;
            const stripped = bId.replace(/^[a-z]+_(?:up_|movie_|tv_|series_)?/i, '');
            if (stripped && stripped !== bId) {
              kvOut[`storm_status_${stripped}`] = bStatus;
            }
          }
          const normT = String(b.title || '').trim().toLowerCase().replace(/ё/g, 'е');
          if (normT && bStatus && bStatus !== 'none') {
            kvOut[`storm_status_title_${normT}`] = bStatus;
            const canonT = normT.replace(/[^\p{L}\p{N}]+/gu, '');
            if (canonT) kvOut[`storm_status_canon_${canonT}`] = bStatus;
          }
          if (b.watched_episodes_json && b.watched_episodes_json !== '{}') {
            try {
              const parsedWe = typeof b.watched_episodes_json === 'string'
                ? JSON.parse(b.watched_episodes_json)
                : b.watched_episodes_json;
              const strippedId = bId.replace(/^[a-z]+_(?:up_|movie_|tv_|series_)?/i, '');
              const tKeyEp = normT
                .replace(/\s*[\(\[]\s*(?:постер|4[kк]|uhd|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]/gi, ' ')
                .replace(/[^\p{L}\p{N}]+/gu, '')
                .trim();
              if (parsedWe && parsedWe.seasons && typeof parsedWe.seasons === 'object') {
                for (const [sStr, epArr] of Object.entries(parsedWe.seasons)) {
                  const sNum = Number(sStr) || 1;
                  if (!Array.isArray(epArr) || epArr.length === 0) continue;
                  const cleanEps = Array.from(new Set(epArr.map(Number).filter(n => Number.isFinite(n) && n > 0))).sort((a, b) => a - b);
                  if (cleanEps.length === 0) continue;
                  const jsonEps = JSON.stringify(cleanEps);
                  if (bId) {
                    kvOut[`storm_watched_eps_${bId}_s${sNum}`] = jsonEps;
                    if (sNum === 1) kvOut[`storm_watched_eps_${bId}`] = jsonEps;
                  }
                  if (strippedId && strippedId !== bId) {
                    kvOut[`storm_watched_eps_${strippedId}_s${sNum}`] = jsonEps;
                    if (sNum === 1) kvOut[`storm_watched_eps_${strippedId}`] = jsonEps;
                  }
                  if (tKeyEp) kvOut[`storm_watched_eps_title_${tKeyEp}_s${sNum}`] = jsonEps;
                }
              }
              if (parsedWe && parsedWe.season_statuses && typeof parsedWe.season_statuses === 'object') {
                for (const [sStr, stVal] of Object.entries(parsedWe.season_statuses)) {
                  const sNum = Number(sStr) || 1;
                  if (!stVal) continue;
                  if (bId) kvOut[`storm_season_status_${bId}_s${sNum}`] = String(stVal);
                  if (strippedId && strippedId !== bId) kvOut[`storm_season_status_${strippedId}_s${sNum}`] = String(stVal);
                  if (tKeyEp) kvOut[`storm_season_status_title_${tKeyEp}_s${sNum}`] = String(stVal);
                }
              }
            } catch (_) { /* storm-monolith handled */ void _; }
          }
        }
      }

      const cleanSettings = { ...settings };
      delete cleanSettings.kv_store;

      const cleanUser = { ...req.user };
      delete cleanUser.settings_json;
      cleanUser.settings = { ...cleanSettings };

      res.json({
        authenticated: true,
        token: req.token || null,
        user: cleanUser,
        stats,
        settings: cleanSettings,
        kv: kvOut,
        bookmarks,
        continueWatching,
        customLists,
        familyProfiles,
        handoff,
        subscriptions,
        achievements,
        activeSessionsCount: sessions.length,
        savedAccounts: vaultBootstrap.accounts,
        vaultTokens: vaultBootstrap.validTokens
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
