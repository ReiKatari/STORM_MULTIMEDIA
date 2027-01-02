// =========================================================================
// STORM MULTIMEDIA 1.2.0 - ZERO-LOCALSTORAGE DB STATE ENGINE & UX CORE
// «Локально НИЧЕГО НЕ ДОЛЖНО ХРАНИТЬСЯ! Все только в базе!»
// Все настройки, состояние, история, закладки и сессии хранятся в БД сервера.
// =========================================================================

(function initStormDbStateEngine() {
  if (window.__STORM_DB_STATE_ENGINE_ACTIVE__) return;
  window.__STORM_DB_STATE_ENGINE_ACTIVE__ = true;

  // 1. Изолированное локальное хранилище для Гостя + синхронизируемое с БД хранилище для Авторизованного профиля
  const ramStore = new Map();
  window.__STORM_EPHEMERAL_RAM_STORE__ = ramStore;
  const nativeLSRef = (() => {
    try { return window.localStorage; } catch (_) { return null; }
  })();
  let localStorageIntercepted = false;

  function _ico(name, size = 15, cls = '') {
    if (typeof window !== 'undefined' && typeof window.stormIcon === 'function') {
      return window.stormIcon(name, size, cls);
    }
    const c = cls ? `storm-ico ${cls}` : 'storm-ico';
    const w = Number(size) || 15;
    const base = `class="${c}" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
    const map = {
      smartphone: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="smartphone" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="5.8" y="2.2" width="12.4" height="19.6" rx="2.8" fill="var(--ico-indigo, #818cf8)"/><rect x="7.4" y="4.2" width="9.2" height="14.2" rx="1.4" fill="var(--ico-cyan, #22d3ee)"/><path d="M7.4 4.2h5.2l-3.4 14.2H7.4V4.2Z" fill="#ffffff" fill-opacity="0.28"/><circle cx="12" cy="19.8" r="1" fill="var(--ico-amber, #fbbf24)"/></svg>`,
      play: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="play" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="var(--ico-pink, #f472b6)"/><path d="M12 3.5h5a4.5 4.5 0 0 1 4.5 4.5v8a4.5 4.5 0 0 1-4.5 4.5h-5v-17Z" fill="#0f172a" fill-opacity="0.2"/><path d="M4.5 7.5A2.5 2.5 0 0 1 7 5h10a2.5 2.5 0 0 1 2.5 2.5v2H4.5v-2Z" fill="#ffffff" fill-opacity="0.26"/><path d="M9.4 7.8 17.2 12 9.4 16.2V7.8Z" fill="var(--ico-amber, #fbbf24)"/><path d="M9.4 7.8 17.2 12H9.4V7.8Z" fill="#ffffff" fill-opacity="0.58"/></svg>`,
      close: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg>`,
      shield: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="shield" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 2.2 4 5.5v6c0 5.2 3.4 9.4 8 10.8 4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="var(--ico-emerald, #34d399)"/><path d="M12 2.2v20.1c4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="#0f172a" fill-opacity="0.18"/><path d="M12 2.2 4 5.5v1.8L12 4l8 3.3V5.5L12 2.2Z" fill="var(--ico-amber, #fbbf24)"/><path d="m8.3 12.1 2.6 2.6 5.1-5.3" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
      lock: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="lock" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M7.8 10.5V7.8a4.2 4.2 0 1 1 8.4 0v2.7" stroke="var(--ico-amber, #fbbf24)" stroke-width="2.6" stroke-linecap="round"/><rect x="4.4" y="10" width="15.2" height="11.2" rx="2.8" fill="var(--ico-indigo, #818cf8)"/><path d="M12 10h4.8a2.8 2.8 0 0 1 2.8 2.8v5.6a2.8 2.8 0 0 1-2.8 2.8H12V10Z" fill="#0f172a" fill-opacity="0.2"/><rect x="4.4" y="10" width="15.2" height="2.4" rx="1.2" fill="#ffffff" fill-opacity="0.28"/><circle cx="12" cy="14.8" r="1.8" fill="var(--ico-amber, #fbbf24)"/><path d="M12 16.2v2.4" stroke="var(--ico-amber, #fbbf24)" stroke-width="1.9" stroke-linecap="round"/></svg>`,
      ban: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="ban" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-rose, #fb7185)" fill-opacity="0.24" stroke="var(--ico-rose, #fb7185)" stroke-width="2.6"/><path d="M5.6 5.6l12.8 12.8" stroke="var(--ico-rose, #fb7185)" stroke-width="2.8" stroke-linecap="round"/></svg>`,
      'check-circle': `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="check-circle" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-emerald, #34d399)"/><path d="M12 2.4a9.6 9.6 0 0 1 0 19.2Z" fill="#0f172a" fill-opacity="0.16"/><path d="M7.6 12.4l3 3 5.8-6.2" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
      folder: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="folder" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M2.5 6.5A2 2 0 0 1 4.5 4.5h4.8l2.2 2.2h8a2 2 0 0 1 2 2v9.8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-12Z" fill="var(--ico-orange, #fb923c)"/><rect x="5" y="7.5" width="14" height="5" rx="1.2" fill="#ffffff" fill-opacity="0.92"/><path d="M2.5 10.2h19v8.3a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-8.3Z" fill="var(--ico-amber, #fbbf24)"/><path d="M2.5 10.2h19v2.1h-19v-2.1Z" fill="#ffffff" fill-opacity="0.34"/><rect x="8.8" y="13.8" width="6.4" height="2.4" rx="1.2" fill="var(--ico-sky, #38bdf8)"/></svg>`,
      subtitles: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="chat" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M4.5 4.2h15a2.5 2.5 0 0 1 2.5 2.5v8.8a2.5 2.5 0 0 1-2.5 2.5H9.2L4 21.4V18a2 2 0 0 1-2-2V6.7a2.5 2.5 0 0 1 2.5-2.5Z" fill="var(--ico-sky, #38bdf8)"/><path d="M12 4.2h7.5A2.5 2.5 0 0 1 22 6.7v8.8a2.5 2.5 0 0 1-2.5 2.5H12V4.2Z" fill="#0f172a" fill-opacity="0.14"/><circle cx="8" cy="11.1" r="1.5" fill="#ffffff"/><circle cx="12" cy="11.1" r="1.5" fill="var(--ico-amber, #fbbf24)"/><circle cx="16" cy="11.1" r="1.5" fill="#ffffff"/></svg>`,
      mic: `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="mic" data-storm-pack="sculpted_toy_hd" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="8.2" y="2.5" width="7.6" height="12" rx="3.8" fill="var(--ico-pink, #f472b6)"/><path d="M12 2.5a3.8 3.8 0 0 1 3.8 3.8v4.4a3.8 3.8 0 0 1-3.8 3.8V2.5Z" fill="#0f172a" fill-opacity="0.2"/><rect x="9.6" y="4.5" width="2.2" height="6.2" rx="1.1" fill="#ffffff" fill-opacity="0.45"/><path d="M5.5 11.2a6.5 6.5 0 0 0 13 0" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2.2" stroke-linecap="round"/><path d="M12 17.7v3.6M8.5 21.3h7" stroke="var(--ico-sky, #38bdf8)" stroke-width="2.2" stroke-linecap="round"/></svg>`
    };
    return map[name] || '';
  }

  function setHydratedKey(key, value) {
    const k = String(key);
    const v = String(value);
    ramStore.set(k, v);
    if (nativeLSRef && (!localStorageIntercepted || AUTH_PERSIST_KEYS.includes(k))) {
      try { nativeLSRef.setItem(k, v); } catch (_) { /* storm-monolith handled */ void _; }
    }
  }
  const GUEST_VAULT_KEY = 'storm_guest_local_vault_v1';
  const AUTH_PERSIST_KEYS = ['storm_token', 'storm_user', 'storm_active_user_id', 'storm_vault_tokens', 'storm_explicit_guest_mode'];

  function isRealAuthenticatedSession() {
    const tok = String(ramStore.get('storm_token') || '').trim();
    if (!tok || tok.startsWith('guest_') || tok.startsWith('offline_')) return false;
    try {
      const uRaw = ramStore.get('storm_user');
      if (uRaw) {
        const u = JSON.parse(uRaw);
        if (!u || !u.id || Number(u.id) === 9999 || u.isGuest) return false;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    return true;
  }

  function loadGuestVaultFromDisk() {
    if (!nativeLSRef) return {};
    try {
      const raw = nativeLSRef.getItem(GUEST_VAULT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    return {};
  }

  let guestVaultCache = loadGuestVaultFromDisk();
  let guestVaultSaveTimer = null;
  let guestVaultIdleId = null;
  let guestVaultDirty = false;

  function flushGuestVaultToDiskImmediate() {
    if (guestVaultSaveTimer) {
      clearTimeout(guestVaultSaveTimer);
      guestVaultSaveTimer = null;
    }
    if (guestVaultIdleId && typeof window.cancelIdleCallback === 'function') {
      try { window.cancelIdleCallback(guestVaultIdleId); } catch (_) { /* storm-monolith handled */ void _; }
      guestVaultIdleId = null;
    }
    if (!guestVaultDirty || !nativeLSRef) return;
    guestVaultDirty = false;
    try {
      nativeLSRef.setItem(GUEST_VAULT_KEY, JSON.stringify(guestVaultCache));
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  function persistGuestVaultToDisk() {
    if (!nativeLSRef) return;
    guestVaultDirty = true;
    if (guestVaultSaveTimer) clearTimeout(guestVaultSaveTimer);
    if (guestVaultIdleId && typeof window.cancelIdleCallback === 'function') {
      try { window.cancelIdleCallback(guestVaultIdleId); } catch (_) { /* storm-monolith handled */ void _; }
      guestVaultIdleId = null;
    }
    guestVaultSaveTimer = setTimeout(() => {
      guestVaultSaveTimer = null;
      if (typeof window.requestIdleCallback === 'function') {
        guestVaultIdleId = window.requestIdleCallback(() => {
          guestVaultIdleId = null;
          flushGuestVaultToDiskImmediate();
        }, { timeout: 3000 });
      } else {
        flushGuestVaultToDiskImmediate();
      }
    }, 2000);
  }

  try {
    if (nativeLSRef && nativeLSRef.length > 0) {
      for (const preserveKey of [
        ...AUTH_PERSIST_KEYS,
        'storm_purge_rev',
        'storm_toasted_achievements_v1', 'storm_local_achievements',
        'storm_view_mode', 'storm_theme', 'storm_accent', 'storm_font', 'storm_ui_scale', 'storm_lang',
        'storm_hyp_theme', 'storm_hyp_view', 'storm_hyp_struct', 'storm_hyp_icon_pack',
        'storm_hyp_glass', 'storm_hyp_low_power', 'storm_hyp_sound', 'storm_hyp_icon_only', 'storm_hyp_sidebar_w',
        'storm_tv_mode', 'storm_form_factor', 'storm_form_factor_user_explicit', 'storm_catalog_layout',
        'storm_cookie_consent_v1', 'storm_consent_log_v1'
      ]) {
        const val = nativeLSRef.getItem(preserveKey);
        if (val !== null && val !== undefined) ramStore.set(preserveKey, val);
      }
      // Если сессия гостевая - восстанавливаем локальные данные гостя в память
      if (!isRealAuthenticatedSession()) {
        for (const [gk, gv] of Object.entries(guestVaultCache)) {
          if (gv !== null && gv !== undefined && !AUTH_PERSIST_KEYS.includes(gk) && gk !== 'storm_family_profiles') {
            ramStore.set(gk, String(gv));
          }
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  window.getStormGuestVaultSnapshot = function() {
    const merged = { ...loadGuestVaultFromDisk(), ...guestVaultCache };
    if (!isRealAuthenticatedSession()) {
      for (const [k, v] of ramStore.entries()) {
        if (shouldPersistKeyToDatabase(k) && k !== 'storm_family_profiles') {
          merged[k] = v;
        }
      }
    }
    return merged;
  };

  window.restoreStormGuestVaultToRam = function() {
    guestVaultCache = loadGuestVaultFromDisk();
    for (const [gk, gv] of Object.entries(guestVaultCache)) {
      if (gv !== null && gv !== undefined && !AUTH_PERSIST_KEYS.includes(gk) && gk !== 'storm_family_profiles') {
        ramStore.set(gk, String(gv));
      }
    }
  };

  window.clearStormGuestVaultSnapshot = function() {
    guestVaultCache = {};
    try {
      if (nativeLSRef) nativeLSRef.removeItem(GUEST_VAULT_KEY);
    } catch (_) { /* storm-monolith handled */ void _; }
  };

  let syncTimer = null;
  const dirtyKv = {};

  function isVolatilePlaybackKey(key) {
    if (!key || typeof key !== 'string') return false;
    return (
      key.startsWith('storm_ep_watchtime_') ||
      key.startsWith('storm_resume_state_') ||
      key.startsWith('storm_real_watchtime_')
    );
  }

  const DEVICE_LOCAL_ONLY_KEYS = new Set([
    'storm_tv_mode',
    'storm_form_factor',
    'storm_form_factor_user_explicit'
  ]);

  function shouldPersistKeyToDatabase(key) {
    if (!key || typeof key !== 'string') return false;
    if (
      key.startsWith('storm_cat_cache_') ||
      key.startsWith('storm_sw_') ||
      key.startsWith('storm_mod_healed_') ||
      key.startsWith('storm_lift_') ||
      key.startsWith('storm_cal_') ||
      key.startsWith('storm_catalog_') ||
      key.startsWith('storm_search_') ||
      DEVICE_LOCAL_ONLY_KEYS.has(key) ||
      key === 'storm_local_bookmarks' ||
      key === 'storm_purge_rev' ||
      key === 'storm_token' ||
      key === 'storm_user' ||
      key === GUEST_VAULT_KEY
    ) {
      return false;
    }
    return true;
  }

  function flushDirtyKvImmediate() {
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    if (!isRealAuthenticatedSession()) return;
    const keysToSync = Object.keys(dirtyKv).filter(k => !isVolatilePlaybackKey(k));
    for (const k of Object.keys(dirtyKv)) {
      if (isVolatilePlaybackKey(k)) delete dirtyKv[k];
    }
    if (keysToSync.length === 0) return;
    const payloadKv = {};
    for (const k of keysToSync) {
      payloadKv[k] = dirtyKv[k];
      delete dirtyKv[k];
    }
    try {
      const headers = { 'Content-Type': 'application/json' };
      const token = ramStore.get('storm_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
      fetch('/api/user/settings', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        keepalive: true,
        body: JSON.stringify({ kv: payloadKv })
      }).catch(() => {});
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  function scheduleDatabaseSettingsSync() {
    if (!isRealAuthenticatedSession()) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      flushDirtyKvImmediate();
    }, 350);
  }

  // Переопределение window.localStorage: локальное сохранение для гостя и облачная синхронизация для аккаунта
  try {
    const ephemStorage = {
      getItem(key) {
        const k = String(key);
        return ramStore.has(k) ? ramStore.get(k) : null;
      },
      setItem(key, value) {
        const k = String(key);
        const v = String(value);
        ramStore.set(k, v);
        try {
          if (nativeLSRef && (AUTH_PERSIST_KEYS.includes(k) || DEVICE_LOCAL_ONLY_KEYS.has(k) || k === 'storm_purge_rev' || k === 'storm_view_mode' || k === 'storm_theme' || k === 'storm_accent' || k === 'storm_font' || k === 'storm_ui_scale' || k === 'storm_lang' || k === 'storm_cookie_consent_v1' || k === 'storm_consent_log_v1' || k.startsWith('storm_hyp_'))) {
            nativeLSRef.setItem(k, v);
          }
        } catch (_) { /* storm-monolith handled */ void _; }

        if (isRealAuthenticatedSession()) {
          if (!window.__STORM_SUPPRESS_DB_SYNC__ && shouldPersistKeyToDatabase(k) && !isVolatilePlaybackKey(k)) {
            dirtyKv[k] = v;
            scheduleDatabaseSettingsSync();
          }
        } else if (!window.__STORM_SUPPRESS_GUEST_VAULT_WRITE__ && shouldPersistKeyToDatabase(k) && k !== 'storm_family_profiles') {
          guestVaultCache[k] = v;
          persistGuestVaultToDisk();
        }
      },
      removeItem(key) {
        const k = String(key);
        ramStore.delete(k);
        try {
          if (nativeLSRef && (AUTH_PERSIST_KEYS.includes(k) || DEVICE_LOCAL_ONLY_KEYS.has(k) || k === 'storm_cookie_consent_v1' || k === 'storm_consent_log_v1')) {
            nativeLSRef.removeItem(k);
          }
        } catch (_) { /* storm-monolith handled */ void _; }

        if (isRealAuthenticatedSession()) {
          if (!window.__STORM_SUPPRESS_DB_SYNC__ && shouldPersistKeyToDatabase(k) && !isVolatilePlaybackKey(k)) {
            dirtyKv[k] = null;
            scheduleDatabaseSettingsSync();
          }
        } else if (!window.__STORM_SUPPRESS_GUEST_VAULT_WRITE__ && shouldPersistKeyToDatabase(k)) {
          delete guestVaultCache[k];
          persistGuestVaultToDisk();
        }
      },
      clear() {
        ramStore.clear();
      },
      key(index) {
        return Array.from(ramStore.keys())[index] || null;
      },
      get length() {
        return ramStore.size;
      }
    };

    Object.defineProperty(window, 'localStorage', {
      value: ephemStorage,
      configurable: true,
      writable: false
    });
    localStorageIntercepted = (window.localStorage === ephemStorage);
  } catch (_) {
    localStorageIntercepted = false;
  }

  // Определение имени текущего устройства для кросс-девайс Handoff (Пункт 4.5)
  function detectClientDeviceName() {
    const ua = navigator.userAgent || '';
    if (/Android.*TV|BRAVIA|AFT|SmartTV|Tizen|Web0S/i.test(ua)) return 'Smart TV';
    if (/iPad|Tablet/i.test(ua)) return 'Планшет';
    if (/iPhone|Android.*Mobile/i.test(ua)) return 'Смартфон';
    if (/Windows/i.test(ua)) return 'ПК Windows';
    if (/Macintosh/i.test(ua)) return 'Mac';
    return 'Веб-клиент';
  }
  const CLIENT_DEVICE_NAME = detectClientDeviceName();
  window.__STORM_DEVICE_NAME__ = CLIENT_DEVICE_NAME;

  // 2. Пакетная отправка прогресса просмотра раз в 5 секунд (Пункт 1.8)
  const pendingProgressBatch = new Map();
  let progressBatchTimer = null;

  function flushClientProgressBatch() {
    if (pendingProgressBatch.size === 0) return;
    const items = Array.from(pendingProgressBatch.values());
    pendingProgressBatch.clear();
    const headers = {
      'Content-Type': 'application/json',
      'X-Storm-Device': CLIENT_DEVICE_NAME
    };
    const token = ramStore.get('storm_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch('/api/media/progress/batch', {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify({ items, device_name: CLIENT_DEVICE_NAME })
    }).catch(() => {});
  }

  window.queueStormWatchProgress = function queueStormWatchProgress(progressObj) {
    if (!progressObj || !progressObj.media_id) return;
    if (Number(progressObj.real_watched_seconds || 0) < 600 || Number(progressObj.time_seconds ?? progressObj.progress_seconds ?? 0) < 600) return;
    const key = `${progressObj.source || 'fanfilm4k'}:${progressObj.media_id}:s${progressObj.season_number || 0}:e${progressObj.episode_number || 0}`;
    pendingProgressBatch.set(key, {
      ...progressObj,
      device_name: CLIENT_DEVICE_NAME
    });
    if (!progressBatchTimer) {
      progressBatchTimer = setTimeout(() => {
        progressBatchTimer = null;
        flushClientProgressBatch();
      }, 5000);
    }
  };
  window.cancelStormWatchProgressQueue = function(mediaId, title = '') {
    const cleanId = String(mediaId || '').trim();
    const normTitle = String(title || '').trim().toLowerCase().replace(/\u0451/g, '\u0435');
    for (const [k, v] of pendingProgressBatch.entries()) {
      const vId = String(v.media_id || '').trim();
      const vTitle = String(v.title || '').trim().toLowerCase().replace(/\u0451/g, '\u0435');
      if ((cleanId && vId === cleanId) || (normTitle && vTitle === normTitle)) pendingProgressBatch.delete(k);
    }
  };

  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushDirtyKvImmediate();
      flushClientProgressBatch();
      flushGuestVaultToDiskImmediate();
    }
    // Авто-заморозка фоновых анимаций при неактивной вкладке (Пункт 5.10)
    document.body.classList.toggle('storm-tab-hidden', document.hidden);
  });
  window.addEventListener('pagehide', () => {
    flushDirtyKvImmediate();
    flushClientProgressBatch();
    flushGuestVaultToDiskImmediate();
  });

  // 3. Гидратация всех данных и настроек пользователя напрямую из БД (/api/user/bootstrap)
  async function hydrateStateFromDatabase() {
    try {
      const headers = { 'X-Storm-Device': CLIENT_DEVICE_NAME };
      const token = ramStore.get('storm_token');
      if (token && !String(token).startsWith('guest_') && !String(token).startsWith('offline_')) {
        headers['Authorization'] = `Bearer ${token}`;
      } else if (ramStore.get('storm_explicit_guest_mode') === '1' || String(token || '').startsWith('guest_')) {
        headers['X-Storm-Guest-Mode'] = '1';
      }

      const bsCtrl = new AbortController();
      const bsTimer = setTimeout(() => bsCtrl.abort(), 6500);
      let res;
      try {
        res = await fetch(`/api/user/bootstrap?device=${encodeURIComponent(CLIENT_DEVICE_NAME)}`, {
          headers,
          credentials: 'same-origin',
          signal: bsCtrl.signal
        });
      } finally {
        clearTimeout(bsTimer);
      }
      if (!res.ok) return null;
      const data = await res.json();
      if (data && typeof data === 'object') window.__STORM_BOOTSTRAP_DATA__ = data;
      if (!data || !data.authenticated || !data.user) return null;

      window.__STORM_BOOKMARKS_DIRTY__ = false;
      window.__STORM_CW_DIRTY__ = false;
      const prevSuppressSync = window.__STORM_SUPPRESS_DB_SYNC__;
      window.__STORM_SUPPRESS_DB_SYNC__ = true;
      try {
        if (data.token) setHydratedKey('storm_token', String(data.token));
        if (data.user) {
          setHydratedKey('storm_user', JSON.stringify(data.user));
          if (data.user.id) setHydratedKey('storm_active_user_id', String(data.user.id));
        }
        if (data.kv && typeof data.kv === 'object') {
          for (const [k, v] of Object.entries(data.kv)) {
            if (DEVICE_LOCAL_ONLY_KEYS.has(k)) continue;
            if (v !== null && v !== undefined) {
              setHydratedKey(k, String(v));
            }
          }
        }
        if (Array.isArray(data.customLists)) {
          setHydratedKey('storm_custom_lists', JSON.stringify(data.customLists));
        }

        if (Array.isArray(data.bookmarks)) {
          window.__STORM_MEMORY_BOOKMARKS__ = data.bookmarks;
          if (typeof window.setMemoryBookmarksCache === 'function') {
            window.setMemoryBookmarksCache(data.bookmarks);
          }
          for (const b of data.bookmarks) {
            if (!b) continue;
            const bId = String(b.media_id || b.id || '').trim();
            const bStripped = bId.replace(/^[a-z]+_(?:up_|movie_|tv_|series_)?/i, '');
            const bStatus = String(b.status || b.user_status || '').trim().toLowerCase();
            if (bId && bStatus && bStatus !== 'none') {
              setHydratedKey(`storm_status_${bId}`, bStatus);
              if (bStripped && bStripped !== bId) {
                setHydratedKey(`storm_status_${bStripped}`, bStatus);
              }
            }
            const rawTitleStr = String(b.title || '').trim();
            const normT = rawTitleStr.toLowerCase().replace(/ё/g, 'е');
            const strippedNormT = normT.replace(/\s*[\(\[]\s*(?:постер|4[kк]|uhd|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]/gi, ' ');
            const tKeyEp = strippedNormT.replace(/[^\p{L}\p{N}]+/gu, '').trim();
            if (normT && bStatus && bStatus !== 'none') {
              setHydratedKey(`storm_status_title_${normT}`, bStatus);
              const canonT = normT.replace(/[^\p{L}\p{N}]+/gu, '');
              if (canonT) setHydratedKey(`storm_status_canon_${canonT}`, bStatus);
            }
            if (b.watched_episodes_json && b.watched_episodes_json !== '{}') {
              try {
                const parsedEp = typeof b.watched_episodes_json === 'string'
                  ? JSON.parse(b.watched_episodes_json)
                  : b.watched_episodes_json;
                if (parsedEp && parsedEp.seasons && typeof parsedEp.seasons === 'object') {
                  for (const [sStr, epArr] of Object.entries(parsedEp.seasons)) {
                    const sNum = Number(sStr) || 1;
                    if (!Array.isArray(epArr)) continue;
                    const mergedSet = new Set(epArr.map(Number).filter(n => Number.isFinite(n) && n > 0));
                    for (const exKey of [
                      bId ? `storm_watched_eps_${bId}_s${sNum}` : '',
                      (bStripped && bStripped !== bId) ? `storm_watched_eps_${bStripped}_s${sNum}` : '',
                      (bId && sNum === 1) ? `storm_watched_eps_${bId}` : '',
                      tKeyEp ? `storm_watched_eps_title_${tKeyEp}_s${sNum}` : ''
                    ]) {
                      if (!exKey) continue;
                      const exRaw = ramStore.get(exKey);
                      if (!exRaw) continue;
                      try {
                        const exArr = JSON.parse(exRaw);
                        if (Array.isArray(exArr)) exArr.map(Number).filter(n => Number.isFinite(n) && n > 0).forEach(n => mergedSet.add(n));
                      } catch (_) { /* storm-monolith handled */ void _; }
                    }
                    const jsonEps = JSON.stringify(Array.from(mergedSet).sort((a, b) => a - b));
                    if (bId) {
                      setHydratedKey(`storm_watched_eps_${bId}_s${sNum}`, jsonEps);
                      if (sNum === 1) setHydratedKey(`storm_watched_eps_${bId}`, jsonEps);
                    }
                    if (bStripped && bStripped !== bId) {
                      setHydratedKey(`storm_watched_eps_${bStripped}_s${sNum}`, jsonEps);
                      if (sNum === 1) setHydratedKey(`storm_watched_eps_${bStripped}`, jsonEps);
                    }
                    if (tKeyEp) setHydratedKey(`storm_watched_eps_title_${tKeyEp}_s${sNum}`, jsonEps);
                  }
                }
                if (parsedEp && parsedEp.season_statuses && typeof parsedEp.season_statuses === 'object') {
                  for (const [sStr, stVal] of Object.entries(parsedEp.season_statuses)) {
                    const sNum = Number(sStr) || 1;
                    if (!stVal) continue;
                    if (bId) setHydratedKey(`storm_season_status_${bId}_s${sNum}`, String(stVal));
                    if (bStripped && bStripped !== bId) setHydratedKey(`storm_season_status_${bStripped}_s${sNum}`, String(stVal));
                    if (tKeyEp) setHydratedKey(`storm_season_status_title_${tKeyEp}_s${sNum}`, String(stVal));
                  }
                }
              } catch (_) { /* storm-monolith handled */ void _; }
            }
          }
        }

        if (Array.isArray(data.achievements)) {
          try {
            const localAch = JSON.parse(ramStore.get('storm_local_achievements') || '{}');
            const toastedList = JSON.parse(ramStore.get('storm_toasted_achievements_v1') || '[]');
            const toastedSet = new Set(Array.isArray(toastedList) ? toastedList.map(String) : []);
            for (const a of data.achievements) {
              if (!a || !a.id) continue;
              const isUnl = Boolean(a.unlocked || (a.target > 0 && a.progress >= a.target));
              localAch[a.id] = { progress: isUnl ? (a.target || 1) : (a.progress || 0), target: a.target || 1, unlocked: isUnl, unlocked_at: a.unlocked_at || (isUnl ? Date.now() : null) };
              if (isUnl) toastedSet.add(String(a.id));
            }
            setHydratedKey('storm_local_achievements', JSON.stringify(localAch));
            setHydratedKey('storm_toasted_achievements_v1', JSON.stringify(Array.from(toastedSet)));
          } catch (_) { /* storm-monolith handled */ void _; }
        }
      } finally {
        window.__STORM_SUPPRESS_DB_SYNC__ = prevSuppressSync;
      }
      const s = data.settings || {};
      const theme = ramStore.get('storm_theme') || s.theme;
      if (theme) document.documentElement.setAttribute('data-theme', theme);
      const accent = ramStore.get('storm_accent') || s.accent;
      if (accent && accent !== 'default') document.documentElement.setAttribute('data-accent', accent);
      const font = ramStore.get('storm_font') || s.font;
      if (font) document.documentElement.setAttribute('data-font', font);
      const scale = parseFloat(ramStore.get('storm_ui_scale') || s.ui_scale || '1');
      if (!isNaN(scale) && scale >= 0.75 && scale <= 2.0) {
        document.documentElement.style.setProperty('--storm-ui-scale', String(scale));
      }

      if (data.handoff && data.handoff.media_id && data.handoff.progress_seconds >= 600) {
        renderSeamlessHandoffBanner(data.handoff);
      }

      window.dispatchEvent(new CustomEvent('storm:db-hydrated', { detail: data }));
      return data;
    } catch (_) {
      return null;
    }
  }

  window.hydrateStateFromDatabase = hydrateStateFromDatabase;
  window.resetStormDirtySettingsQueue = function() {
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    for (const k of Object.keys(dirtyKv)) {
      delete dirtyKv[k];
    }
  };

  // 4. Баннер бесшовной эстафеты просмотра между устройствами (Пункт 4.5)
  function renderSeamlessHandoffBanner(handoff) {
    if (document.getElementById('storm-handoff-banner')) return;
    const mins = Math.floor((handoff.progress_seconds || 0) / 60);
    const secs = String(Math.floor((handoff.progress_seconds || 0) % 60)).padStart(2, '0');
    const banner = document.createElement('div');
    banner.id = 'storm-handoff-banner';
    banner.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9990;background:var(--hyp-surf, var(--bg-secondary));color:var(--hyp-fg, var(--text-primary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:8px;padding:14px 16px;box-shadow:var(--hyp-shadow, 0 16px 40px rgba(0,0,0,0.45));backdrop-filter:blur(16px);display:flex;align-items:center;gap:14px;max-width:420px;animation:stormFadeInUp 0.35s cubic-bezier(0.22,1,0.36,1);';
    banner.innerHTML = `
      <div style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:6px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));flex-shrink:0;">${_ico('smartphone', 20)}</div>
      <div style="flex:1;min-width:0;">
        <div style="font-size:11px;font-weight:800;color:var(--accent);text-transform:uppercase;letter-spacing:0.8px;">Эстафета просмотра - ${handoff.device_name || 'Другое устройство'}</div>
        <div style="font-size:13px;font-weight:700;color:var(--hyp-fg, var(--text-primary));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${handoff.title || 'Продолжить просмотр'}</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Остановлено на ${mins}:${secs}${handoff.season_number ? ` - С${handoff.season_number}:Э${handoff.episode_number || 1}` : ''}</div>
      </div>
      <button type="button" id="storm-handoff-resume-btn" class="storm-btn storm-btn-primary storm-btn-sm" style="border-radius:6px;padding:8px 14px;font-size:12px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">${_ico('play', 12)}<span>Смотреть</span></button>
      <button type="button" id="storm-handoff-close-btn" aria-label="Закрыть" style="background:transparent;color:var(--text-muted);border:none;cursor:pointer;padding:4px;display:inline-flex;align-items:center;justify-content:center;">${_ico('close', 16)}</button>
    `;
    document.body.appendChild(banner);
    banner.querySelector('#storm-handoff-close-btn')?.addEventListener('click', () => banner.remove());
    banner.querySelector('#storm-handoff-resume-btn')?.addEventListener('click', () => {
      banner.remove();
      if (typeof window.openMediaDetailsModal === 'function') {
        window.openMediaDetailsModal(handoff.media_id, handoff.source || 'fanfilm4k', handoff.media_type || 'movie', handoff.title || '');
      }
    });
    setTimeout(() => { if (banner.parentNode) banner.remove(); }, 18000);
  }

  // 5. Плавная рамка фокуса для ТВ отключена (P0-1101: .storm-tv-focus-aura скрыта CSS и вызывала синхронный layout на каждый focusin)

  // 6. Глобальные горячие клавиши ПК и Omnisearch по '/' (Пункт 4.2, 4.3)
  function initGlobalHotkeysAndOmnisearch() {
    document.addEventListener('keydown', (e) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      const isTyping = activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select' || document.activeElement?.isContentEditable;

      // Быстрый вызов живого поиска по '/' (Ctrl+K зарезервирован за Command Palette STORM PRISM)
      if (e.key === '/' && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const searchInput = document.getElementById('global-search-input') || document.querySelector('input[type="search"], .storm-search-input');
        if (searchInput) {
          searchInput.focus();
          searchInput.select?.();
        }
        return;
      }

      if (isTyping) return;

      // Горячие клавиши видеоплеера (Space, F, M, J/L, 0-9)
      const videoEl = document.querySelector('#video-player-modal video, .storm-player-active video');
      if (!videoEl) return;

      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (videoEl.paused) videoEl.play().catch(() => {});
        else videoEl.pause();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          (videoEl.closest('.storm-modal-content') || videoEl).requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        videoEl.muted = !videoEl.muted;
      } else if (e.key.toLowerCase() === 'j') {
        e.preventDefault();
        videoEl.currentTime = Math.max(0, (videoEl.currentTime || 0) - 10);
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        videoEl.currentTime = Math.min(videoEl.duration || Infinity, (videoEl.currentTime || 0) + 10);
      } else if (/^[0-9]$/.test(e.key) && videoEl.duration > 0) {
        e.preventDefault();
        const pct = parseInt(e.key, 10) / 10;
        videoEl.currentTime = videoEl.duration * pct;
      }
    });
  }

  // 7. Асинхронное декодирование обложек полагается на нативные loading="lazy" decoding="async" (P0-1102: удален глобальный subtree MutationObserver)

  // 8. Панель 2FA TOTP и Активных Сессий в модальном окне профиля (Пункты 3.6, 3.10)
  async function injectSecurityPanelIntoProfileModal() {
    const profileModalBody = document.querySelector('#profile-modal .storm-modal-body, #user-profile-modal .storm-modal-body');
    if (!profileModalBody || document.getElementById('storm-security-sessions-panel')) return;

    const secBlock = document.createElement('div');
    secBlock.id = 'storm-security-sessions-panel';
    secBlock.className = 'profile-setting-block';
    secBlock.style.cssText = 'margin-top:16px;padding:16px;border-radius:8px;background:var(--hyp-surf, var(--bg-secondary));border:1px solid var(--hyp-border, var(--border-subtle));color:var(--hyp-fg, var(--text-primary));';
    secBlock.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
        <div>
          <div style="font-size:14px;font-weight:800;color:var(--hyp-fg, var(--text-primary));display:flex;align-items:center;gap:7px;">${_ico('shield', 16)}<span>Центр безопасности: Активные устройства и 2FA TOTP</span></div>
          <div style="font-size:12px;color:var(--text-muted);">Контроль активных сессий в реальном времени и двухфакторная защита аккаунта</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="storm-setup-2fa-btn" class="storm-btn storm-btn-secondary" style="font-size:12px;padding:6px 12px;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;">${_ico('lock', 14)}<span>Настроить 2FA TOTP</span></button>
          <button type="button" id="storm-revoke-other-sessions-btn" class="storm-btn storm-btn-secondary" style="font-size:12px;padding:6px 12px;border-radius:6px;cursor:pointer;color:var(--hyp-fg, var(--text-primary));border-color:color-mix(in srgb, var(--ico-rose, #fb7185) 55%, var(--hyp-border, var(--border-subtle)));display:inline-flex;align-items:center;gap:6px;">${_ico('ban', 14)}<span>Завершить остальные сессии</span></button>
        </div>
      </div>
      <div id="storm-2fa-Interactive-box" style="display:none;margin-bottom:12px;padding:12px;border-radius:8px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));color:var(--hyp-fg, var(--text-primary));"></div>
      <div id="storm-active-sessions-list" style="display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--text-muted);">Загрузка списка устройств...</div>
    `;
    profileModalBody.appendChild(secBlock);

    function escapeSessionHtml(val) {
      return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function formatSessionDateTime(ts) {
      if (ts === null || ts === undefined || ts === '') return 'сейчас';
      let ms = NaN;
      if (typeof ts === 'number' && Number.isFinite(ts)) {
        ms = ts < 1e12 ? ts * 1000 : ts;
      } else {
        const str = String(ts).trim();
        if (/^\d{10,16}$/.test(str)) {
          const num = Number(str);
          ms = num < 1e12 ? num * 1000 : num;
        } else {
          const parsed = Date.parse(str);
          if (!Number.isNaN(parsed)) ms = parsed;
        }
      }
      if (!Number.isFinite(ms) || ms <= 0) return 'сейчас';
      const d = new Date(ms);
      if (Number.isNaN(d.getTime())) return 'сейчас';
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = String(d.getFullYear());
      const hh = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
    }

    async function refreshSessionsList() {
      const listEl = secBlock.querySelector('#storm-active-sessions-list');
      if (!listEl) return;
      if (!isRealAuthenticatedSession()) {
        listEl.innerHTML = '<div style="color:var(--text-muted);">Войдите в аккаунт для просмотра активных устройств.</div>';
        return;
      }
      try {
        const token = ramStore.get('storm_token');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch('/api/auth/sessions', { headers, credentials: 'same-origin' });
        if (!res.ok) {
          listEl.innerHTML = '<div style="color:var(--text-muted);">Войдите в аккаунт для просмотра активных устройств.</div>';
          return;
        }
        const data = await res.json();
        const sessions = data.sessions || [];
        if (sessions.length === 0) {
          listEl.innerHTML = '<div style="color:var(--text-muted);">Активные сессии не найдены (войдите в аккаунт).</div>';
          return;
        }
        listEl.innerHTML = sessions.map(s => {
          const rawDeviceName = String(s.device_name || 'Устройство').replace(/\s*[\u2022\u00B7\u2012-\u2015]\s*/g, ' - ').trim();
          const cleanIp = String(s.ip_address || 'LAN').replace(/^::ffff:/i, '').trim() || 'LAN';
          const formattedTime = formatSessionDateTime(s.last_active_at || s.created_at);
          const safeDevice = escapeSessionHtml(rawDeviceName);
          const safeIp = escapeSessionHtml(cleanIp);
          const safeTime = escapeSessionHtml(formattedTime);
          const safePrefix = escapeSessionHtml(s.token_prefix || '');
          return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-radius:8px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));">
            <div style="min-width:0;">
              <span style="font-weight:700;color:var(--hyp-fg, var(--text-primary));">${safeDevice}</span>
              ${s.isCurrent ? '<span style="margin-left:8px;padding:2px 6px;border-radius:4px;background:color-mix(in srgb, #10b981 18%, var(--hyp-surf));color:#10b981;border:1px solid #10b981;font-size:10px;font-weight:800;">ТЕКУЩИЙ СЕАНС</span>' : ''}
              <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">IP: ${safeIp} - Активность: ${safeTime}</div>
            </div>
            ${!s.isCurrent ? `<button type="button" class="storm-btn storm-btn-danger storm-btn-xs" data-revoke-prefix="${safePrefix}">Отключить</button>` : ''}
          </div>
        `;
        }).join('');

        listEl.querySelectorAll('[data-revoke-prefix]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const prefix = btn.getAttribute('data-revoke-prefix');
            const token = ramStore.get('storm_token');
            await fetch('/api/auth/sessions/revoke', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}) },
              credentials: 'same-origin',
              body: JSON.stringify({ tokenPrefix: prefix })
            });
            refreshSessionsList();
          });
        });
      } catch (_) {
        listEl.innerHTML = '<div style="color:var(--text-muted);">Войдите в аккаунт для просмотра активных устройств.</div>';
      }
    }

    secBlock.querySelector('#storm-revoke-other-sessions-btn')?.addEventListener('click', async () => {
      const token = ramStore.get('storm_token');
      await fetch('/api/auth/sessions/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}) },
        credentials: 'same-origin',
        body: JSON.stringify({ allOthers: true })
      });
      refreshSessionsList();
    });

    secBlock.querySelector('#storm-setup-2fa-btn')?.addEventListener('click', async () => {
      const box = secBlock.querySelector('#storm-2fa-Interactive-box');
      if (!box) return;
      box.style.display = 'block';
      box.innerHTML = 'Генерация секретного ключа RFC 6238 TOTP...';
      try {
        const token = ramStore.get('storm_token');
        const res = await fetch('/api/auth/2fa/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}) },
          credentials: 'same-origin'
        });
        const data = await res.json();
        if (!data.secret) {
          box.innerHTML = `<span style="color:#f87171;">${data.error || 'Требуется вход в аккаунт'}</span>`;
          return;
        }
        box.innerHTML = `
          <div style="font-size:12px;color:var(--hyp-fg, var(--text-primary));font-weight:700;margin-bottom:6px;">Секретный ключ TOTP (Google Authenticator / Authy): <code style="color:var(--accent);user-select:all;">${data.secret}</code></div>
          <div style="font-size:11px;color:var(--text-muted);margin-bottom:8px;">Резервные коды: ${(data.backupCodes || []).join(', ')}</div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="text" id="storm-2fa-code-input" placeholder="6-значный код" maxlength="8" style="padding:6px 10px;border-radius:6px;border:1px solid var(--hyp-border, var(--border-subtle));background:var(--hyp-surf, var(--bg-input));color:var(--hyp-fg, var(--text-primary));width:140px;font-size:12px;">
            <button type="button" id="storm-2fa-confirm-btn" style="background:#047857;color:#ffffff;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;">Активировать 2FA</button>
          </div>
        `;
        box.querySelector('#storm-2fa-confirm-btn')?.addEventListener('click', async () => {
          const code = box.querySelector('#storm-2fa-code-input')?.value || '';
          const vRes = await fetch('/api/auth/2fa/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(token ? { 'Authorization': `Bearer ${token}` } : {}) },
            credentials: 'same-origin',
            body: JSON.stringify({ code })
          });
          const vData = await vRes.json();
          if (vData.success) {
            box.innerHTML = `<div style="color:var(--ico-emerald, #34d399);font-weight:700;display:flex;align-items:center;gap:6px;">${_ico('check-circle', 15)}<span>${vData.message}</span></div>`;
          } else {
            if (window.StormDialog?.alert) {
              window.StormDialog.alert(vData.error || 'Неверный код 2FA', 'Ошибка 2FA');
            } else {
              box.innerHTML = `<div style="color:#f87171;font-weight:700;">${vData.error || 'Неверный код 2FA'}</div>`;
            }
          }
        });
      } catch (e) {
        box.innerHTML = `<span style="color:#f87171;">Ошибка: ${e.message}</span>`;
      }
    });

    refreshSessionsList();
  }

  // 9. Внешний загрузчик локальных аудиодорожек и субтитров (.srt/.vtt/.mp3/.m4a) с ползунком синхронизации ±5000 мс (Пункт 2.10)
  // и кнопка 4K HDR Remux TorrServer (Пункт 2.1)
  function initPlayerAdvancedExtensions() {
    let customAudioEl = null;
    let subtitleOffsetMs = 0;

    window.openStormExternalTracksTool = function openStormExternalTracksTool() {
      let modal = document.getElementById('storm-external-tracks-modal');
      if (modal) {
        modal.style.display = 'flex';
        return;
      }
      modal = document.createElement('div');
      modal.id = 'storm-external-tracks-modal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(5,7,15,0.72);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;padding:16px;';
      modal.innerHTML = `
        <div style="background:var(--hyp-surf, var(--bg-secondary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:8px;max-width:520px;width:100%;padding:20px;color:var(--hyp-fg, var(--text-primary));box-shadow:var(--hyp-shadow, 0 24px 60px rgba(0,0,0,0.65));">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
            <div style="font-size:16px;font-weight:800;color:var(--hyp-fg, var(--text-primary));display:flex;align-items:center;gap:8px;">${_ico('folder', 16)}<span>Внешние субтитры, аудиодорожки и 4K TorrServer</span></div>
            <button type="button" id="storm-ext-tracks-close" aria-label="Закрыть" style="background:none;border:none;color:var(--text-muted);cursor:pointer;padding:4px;display:inline-flex;align-items:center;justify-content:center;">${_ico('close', 16)}</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;font-size:13px;">
            <div style="padding:12px;border-radius:8px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));">
              <div style="font-weight:700;margin-bottom:6px;color:var(--hyp-fg, var(--text-primary));display:flex;align-items:center;gap:6px;">${_ico('subtitles', 15)}<span>Подключить файл субтитров (.vtt, .srt)</span></div>
              <input type="file" id="storm-ext-sub-file" accept=".vtt,.srt,.ass" style="font-size:12px;color:var(--hyp-fg, var(--text-primary));width:100%;">
              <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;color:var(--text-muted);">
                <span>Сдвиг тайминга субтитров: <b id="storm-sub-offset-val" style="color:var(--hyp-fg, var(--text-primary));">0 мс</b></span>
                <input type="range" id="storm-sub-offset-range" min="-5000" max="5000" step="100" value="0" style="width:180px;">
              </div>
            </div>
            <div style="padding:12px;border-radius:8px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));">
              <div style="font-weight:700;margin-bottom:6px;color:var(--hyp-fg, var(--text-primary));display:flex;align-items:center;gap:6px;">${_ico('mic', 15)}<span>Подключить внешнюю аудиодорожку (.mp3, .m4a, .aac)</span></div>
              <input type="file" id="storm-ext-audio-file" accept=".mp3,.m4a,.aac,.ogg,.wav" style="font-size:12px;color:var(--hyp-fg, var(--text-primary));width:100%;">
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.querySelector('#storm-ext-tracks-close')?.addEventListener('click', () => {
        modal.style.display = 'none';
      });
      window.addEventListener('keydown', (e) => {
        if ((e.key === 'Escape' || e.keyCode === 27) && modal.style.display !== 'none') {
          modal.style.display = 'none';
        }
      });

      const rangeEl = modal.querySelector('#storm-sub-offset-range');
      const valEl = modal.querySelector('#storm-sub-offset-val');
      rangeEl?.addEventListener('input', () => {
        subtitleOffsetMs = Number(rangeEl.value) || 0;
        if (valEl) valEl.textContent = `${subtitleOffsetMs > 0 ? '+' : ''}${subtitleOffsetMs} мс`;
      });

      modal.querySelector('#storm-ext-sub-file')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        let text = await file.text();
        if (file.name.toLowerCase().endsWith('.srt')) {
          text = 'WEBVTT\n\n' + text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
        }
        const blob = new Blob([text], { type: 'text/vtt' });
        const url = URL.createObjectURL(blob);
        const videoEl = document.querySelector('video');
        if (videoEl) {
          const track = document.createElement('track');
          track.kind = 'subtitles';
          track.label = file.name;
          track.srclang = 'ru';
          track.src = url;
          track.default = true;
          videoEl.appendChild(track);
        }
      });

      modal.querySelector('#storm-ext-audio-file')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (customAudioEl) {
          customAudioEl.pause();
          customAudioEl.remove();
        }
        const url = URL.createObjectURL(file);
        customAudioEl = new Audio(url);
        const videoEl = document.querySelector('video');
        if (videoEl) {
          videoEl.muted = true;
          customAudioEl.currentTime = videoEl.currentTime || 0;
          if (!videoEl.paused) customAudioEl.play().catch(() => {});
          videoEl.addEventListener('play', () => customAudioEl?.play().catch(() => {}));
          videoEl.addEventListener('pause', () => customAudioEl?.pause());
          videoEl.addEventListener('seeked', () => {
            if (customAudioEl) customAudioEl.currentTime = videoEl.currentTime + (subtitleOffsetMs / 1000);
          });
        }
      });
    };
  }

  // Старт всех подсистем 1.2.0
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      hydrateStateFromDatabase();
      initGlobalHotkeysAndOmnisearch();
      initPlayerAdvancedExtensions();
      setTimeout(injectSecurityPanelIntoProfileModal, 1200);
    });
  } else {
    hydrateStateFromDatabase();
    initGlobalHotkeysAndOmnisearch();
    initPlayerAdvancedExtensions();
    setTimeout(injectSecurityPanelIntoProfileModal, 1200);
  }
})();
