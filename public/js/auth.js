/* ==========================================================================
   STORM MULTIMEDIA - МОДУЛЬ АУТЕНТИФИКАЦИИ И ПРОФИЛЯ ПОЛЬЗОВАТЕЛЯ
   ========================================================================== */

import { t, formatDate } from './i18n.js?v=2.1.7';

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _ico(name, size = 15, cls = '') {
  if (typeof window !== 'undefined' && typeof window.stormIcon === 'function') {
    return window.stormIcon(name, size, cls);
  }
  const c = cls ? `storm-ico ${cls}` : 'storm-ico';
  const w = Number(size) || 15;
  const b = `class="${c}" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
  const m = {
    'check-circle': `<svg ${b} stroke="var(--ico-emerald, #34d399)"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5" stroke="var(--ico-cyan, #22d3ee)"/></svg>`,
    check: `<svg ${b} stroke="var(--ico-emerald, #34d399)"><polyline points="20 6 9 17 4 12"/></svg>`,
    warning: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13" stroke="var(--ico-rose, #fb7185)"/><line x1="12" y1="17" x2="12.01" y2="17" stroke="var(--ico-rose, #fb7185)"/></svg>`,
    bolt: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    film: `<svg ${b} stroke="var(--ico-indigo, #818cf8)"><rect x="2" y="2" width="20" height="20" rx="2.2"/><line x1="7" y1="2" x2="7" y2="22" stroke="var(--ico-cyan, #22d3ee)"/><line x1="17" y1="2" x2="17" y2="22" stroke="var(--ico-cyan, #22d3ee)"/><line x1="2" y1="12" x2="22" y2="12"/></svg>`,
    popcorn: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><path d="M6 10h12l-1.5 11h-9L6 10z"/><path d="M8 10a3 3 0 0 1 2.2-5 3.2 3.2 0 0 1 3.6 0A3 3 0 0 1 16 10" stroke="var(--ico-rose, #fb7185)"/><line x1="10" y1="10" x2="10.5" y2="21"/><line x1="14" y1="10" x2="13.5" y2="21"/></svg>`,
    gem: `<svg ${b} stroke="var(--ico-cyan, #22d3ee)"><polygon points="6 3 18 3 22 9 12 22 2 9 6 3"/><polyline points="2 9 12 13 22 9" stroke="var(--ico-violet, #c084fc)"/></svg>`,
    galaxy: `<svg ${b} stroke="var(--ico-violet, #c084fc)"><circle cx="12" cy="12" r="4" stroke="var(--ico-amber, #fbbf24)"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-24 12 12)" stroke="var(--ico-cyan, #22d3ee)"/></svg>`,
    crown: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><path d="M3 18h18l-2-10-4.5 4L12 5l-2.5 7L5 8l-2 10z"/><line x1="3" y1="21" x2="21" y2="21" stroke="var(--ico-orange, #fb923c)"/></svg>`,
    sparkle: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z"/></svg>`,
    tv: `<svg ${b} stroke="var(--ico-sky, #38bdf8)"><rect x="2" y="7" width="20" height="14" rx="2"/><polyline points="17 2 12 7 7 2" stroke="var(--ico-cyan, #22d3ee)"/></svg>`,
    shield: `<svg ${b} stroke="var(--ico-emerald, #34d399)"><path d="M12 3l7.5 3v6c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9V6L12 3z"/><path d="M9 12.2l2 2 4-4.2" stroke="var(--ico-cyan, #22d3ee)"/></svg>`,
    lock: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="var(--ico-sky, #38bdf8)"/></svg>`,
    clock: `<svg ${b} stroke="var(--ico-cyan, #22d3ee)"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14" stroke="var(--ico-amber, #fbbf24)"/></svg>`,
    palette: `<svg ${b} stroke="var(--ico-pink, #f472b6)"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.2" fill="var(--ico-amber, #fbbf24)" stroke="none"/><circle cx="14.5" cy="9" r="1.2" fill="var(--ico-cyan, #22d3ee)" stroke="none"/><circle cx="15" cy="14" r="1.2" fill="var(--ico-violet, #c084fc)" stroke="none"/></svg>`,
    edit: `<svg ${b} stroke="var(--ico-sky, #38bdf8)"><path d="M12 20h9" stroke="var(--ico-cyan, #22d3ee)"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
    trash: `<svg ${b} stroke="var(--ico-rose, #fb7185)"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6" stroke="var(--ico-amber, #fbbf24)"/></svg>`,
    save: `<svg ${b} stroke="var(--ico-emerald, #34d399)"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21" stroke="var(--ico-cyan, #22d3ee)"/><polyline points="7 3 7 8 15 8"/></svg>`,
    folder: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
    dice: `<svg ${b} stroke="var(--ico-violet, #c084fc)"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="var(--ico-amber, #fbbf24)" stroke="none"/><circle cx="15.5" cy="8.5" r="1.2" fill="var(--ico-cyan, #22d3ee)" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="var(--ico-pink, #f472b6)" stroke="none"/><circle cx="8.5" cy="15.5" r="1.2" fill="var(--ico-emerald, #34d399)" stroke="none"/><circle cx="15.5" cy="15.5" r="1.2" fill="var(--ico-sky, #38bdf8)" stroke="none"/></svg>`,
    compass: `<svg ${b} stroke="var(--ico-cyan, #22d3ee)"><circle cx="12" cy="12" r="9"/><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" stroke="var(--ico-amber, #fbbf24)"/></svg>`,
    star: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    close: `<svg ${b} stroke="var(--ico-rose, #fb7185)"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18" stroke="var(--ico-amber, #fbbf24)"/></svg>`,
    plus: `<svg ${b} stroke="var(--ico-emerald, #34d399)"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12" stroke="var(--ico-cyan, #22d3ee)"/></svg>`,
    kid: `<svg ${b} stroke="var(--ico-amber, #fbbf24)"><circle cx="12" cy="12.5" r="7.5"/><path d="M9.5 14.5c.8 1 1.6 1.5 2.5 1.5s1.7-.5 2.5-1.5" stroke="var(--ico-rose, #fb7185)"/><circle cx="9.5" cy="11" r="1" fill="var(--ico-sky, #38bdf8)" stroke="none"/><circle cx="14.5" cy="11" r="1" fill="var(--ico-sky, #38bdf8)" stroke="none"/></svg>`,
    anime: `<svg ${b} stroke="var(--ico-rose, #fb7185)"><path d="M3 7h18M5 11h14M7 7v14M17 7v14" stroke="var(--ico-rose, #fb7185)"/><path d="M4 5c4 1 12 1 16 0" stroke="var(--ico-amber, #fbbf24)"/></svg>`,
    hourglass: `<svg ${b} stroke="var(--ico-cyan, #22d3ee)"><path d="M5 2h14M5 22h14M7 2v4a5 5 0 0 0 5 5 5 5 0 0 0 5-5V2M7 22v-4a5 5 0 0 1 5-5 5 5 0 0 1 5 5v4"/></svg>`
  };
  return m[name] || '';
}

function _stripLeadingEmoji(str) {
  const raw = String(str || '');
  if (typeof window !== 'undefined' && window.StormIcons && typeof window.StormIcons.stripLeadingEmoji === 'function') {
    return window.StormIcons.stripLeadingEmoji(raw);
  }
  if (typeof window !== 'undefined' && typeof window.stripLeadingEmoji === 'function') {
    return window.stripLeadingEmoji(raw);
  }
  return raw
    .replace(/^(?:[\u{1F1E0}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u2600-\u27BF\u23E9-\u23FA\u2B50\u2705\u274C\u2728\u26A0\u26A1\u270F\u2702\u2708\u2795\u23F1\u23F3\u231A\u2139\u26AA\u2713\u2714\u2715\u2716][\uFE0E\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]*\s*)+/u, '')
    .trim();
}

let currentUser = null;
try {
  const cachedUser = localStorage.getItem('storm_user');
  if (cachedUser) currentUser = JSON.parse(cachedUser);
} catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

let currentToken = localStorage.getItem('storm_token') || null;
let onAuthChangedCallbacks = [];

export function getToken() {
  if (currentToken) return currentToken;
  if (typeof window !== 'undefined' && window.__STORM_CURRENT_TOKEN__) {
    currentToken = window.__STORM_CURRENT_TOKEN__;
    return currentToken;
  }
  const stored = localStorage.getItem('storm_token');
  if (stored) {
    currentToken = stored;
    return currentToken;
  }
  return null;
}

export function getUser() {
  if (currentUser) return currentUser;
  if (typeof window !== 'undefined' && window.__STORM_CURRENT_USER__) {
    currentUser = window.__STORM_CURRENT_USER__;
    return currentUser;
  }
  try {
    const raw = localStorage.getItem('storm_user');
    if (raw) {
      currentUser = JSON.parse(raw);
      return currentUser;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return null;
}

export function onAuthChanged(cb) {
  onAuthChangedCallbacks.push(cb);
}

function notifyAuthChanged(options = {}) {
  if (typeof window !== 'undefined') {
    window.__STORM_CURRENT_USER__ = currentUser || null;
    window.__STORM_CURRENT_TOKEN__ = currentToken || null;
  }
  if (!options.skipHydrate && currentUser && typeof window !== 'undefined' && typeof window.hydrateStateFromDatabase === 'function') {
    window.hydrateStateFromDatabase().catch(() => {});
  }
  onAuthChangedCallbacks.forEach(cb => cb(currentUser));
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const hostParent = document.fullscreenElement || document.webkitFullscreenElement || document.body;
  if (container.parentElement !== hostParent) {
    hostParent.appendChild(container);
  }
  container.style.zIndex = '2147483645';

  const toast = document.createElement('div');
  toast.className = 'storm-toast';

  const rawMsg = String(message || '').trim();
  const cleanMsg = _stripLeadingEmoji(rawMsg) || rawMsg;
  const iconName = type === 'success' ? 'check-circle' : (type === 'error' || type === 'warning') ? 'warning' : 'bolt';

  toast.innerHTML = `<span class="storm-toast-ico" aria-hidden="true">${_ico(iconName, 16)}</span><span>${escapeHtml(cleanMsg)}</span>`;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

export function isRealAuthenticatedAccount(user = currentUser, token = currentToken) {
  const tok = String(token || localStorage.getItem('storm_token') || '').trim();
  if (!user || !user.id || Number(user.id) === 9999 || user.isGuest) return false;
  if (!tok || tok.startsWith('guest_') || tok.startsWith('offline_')) return false;
  return true;
}

export function clearUserSessionLocalCache(options = {}) {
  const { restoreGuestVault = true } = options || {};
  if (typeof window !== 'undefined') {
    window.__STORM_SUPPRESS_DB_SYNC__ = true;
    window.__STORM_SUPPRESS_GUEST_VAULT_WRITE__ = true;
    window.__STORM_CURRENT_USER__ = null;
    window.__STORM_CURRENT_TOKEN__ = null;
    window.__STORM_BOOTSTRAP_DATA__ = null;
    window.__STORM_BOOKMARKS_DIRTY__ = true;
    window.__STORM_CW_DIRTY__ = true;
    window.__STORM_MEMORY_BOOKMARKS__ = [];
    if (typeof window.setMemoryBookmarksCache === 'function') {
      window.setMemoryBookmarksCache([]);
    }
    if (typeof window.resetStormDirtySettingsQueue === 'function') {
      window.resetStormDirtySettingsQueue();
    }
  }
  try {
    localStorage.removeItem('storm_token');
    localStorage.removeItem('storm_user');
    localStorage.removeItem('storm_active_user_id');
    localStorage.removeItem('storm_continue_watching');
    localStorage.removeItem('storm_local_bookmarks');
    localStorage.removeItem('storm_custom_lists');
    localStorage.removeItem('storm_family_profiles');
    localStorage.removeItem('storm_watched_hours');
    localStorage.removeItem('storm_user_xp');
    localStorage.removeItem('storm_user_level');
    localStorage.removeItem('storm_dismissed_continue_v1');
    localStorage.removeItem('storm_achievements_cache');
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (
        k.startsWith('storm_status_') ||
        k.startsWith('storm_watched_') ||
        k.startsWith('storm_season_status_') ||
        k.startsWith('storm_series_completed_meta_') ||
        k.startsWith('storm_resume_state_') ||
        k.startsWith('storm_ep_watched_') ||
        k.startsWith('storm_family_profiles_u_')
      )) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
    try {
      if (typeof DEFAULT_PROFILES !== 'undefined') {
        familyProfiles = DEFAULT_PROFILES.map(p => ({ ...p }));
        activeProfileId = 'primary';
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    if (typeof window !== 'undefined') {
      window.__STORM_BOOTSTRAP_DATA__ = null;
      window.__STORM_BOOKMARKS_DIRTY__ = true;
      window.__STORM_CW_DIRTY__ = true;
      window.__STORM_MEMORY_BOOKMARKS__ = [];
      if (typeof window.setMemoryBookmarksCache === 'function') {
        window.setMemoryBookmarksCache([]);
      }
      if (restoreGuestVault && typeof window.restoreStormGuestVaultToRam === 'function') {
        window.restoreStormGuestVaultToRam();
      }
      window.dispatchEvent(new CustomEvent('storm:continue-watching-updated', { detail: { cleared: !restoreGuestVault } }));
      window.dispatchEvent(new CustomEvent('storm:bookmarks-updated', { detail: { cleared: !restoreGuestVault } }));
    }
  } catch (_) { /* storm-monolith handled */ void _; } finally {
    if (typeof window !== 'undefined') {
      window.__STORM_SUPPRESS_DB_SYNC__ = false;
      window.__STORM_SUPPRESS_GUEST_VAULT_WRITE__ = false;
    }
  }
}

export async function checkAuth() {
  try {
    const headers = {};
    if (currentToken) {
      headers['Authorization'] = `Bearer ${currentToken}`;
    }
    const vaultTokens = typeof getLocalVaultTokens === 'function' ? getLocalVaultTokens() : [];
    if (vaultTokens.length > 0) {
      headers['X-Storm-Vault'] = vaultTokens.join('.');
    }

    if (
      !currentToken &&
      vaultTokens.length === 0 &&
      typeof window !== 'undefined' &&
      window.__STORM_BOOTSTRAP_DATA__ &&
      window.__STORM_BOOTSTRAP_DATA__.authenticated === false
    ) {
      window.__STORM_BACKEND_ONLINE__ = true;
      currentToken = null;
      currentUser = null;
      updateAuthUI();
      window.updateMobileDrawerUser?.();
      window.syncUnifiedSettingsUI?.();
      notifyAuthChanged();
      return null;
    }

    const res = await fetch('/api/auth/me', {
      credentials: 'same-origin',
      headers,
      signal: AbortSignal.timeout(15000)
    });
    if (typeof window !== 'undefined') window.__STORM_BACKEND_ONLINE__ = true;

    if (res.ok) {
      const data = await res.json();
      if (data && data.user && data.user.id) {
        const prevUserId = localStorage.getItem('storm_active_user_id');
        if (!prevUserId || String(prevUserId) !== String(data.user.id)) {
          clearUserSessionLocalCache({ restoreGuestVault: false });
        }
        currentUser = data.user;
        currentUser.stats = data.stats;
        if (data.token) {
          currentToken = data.token;
        }
        if (typeof window !== 'undefined') {
          window.__STORM_CURRENT_USER__ = currentUser;
          window.__STORM_CURRENT_TOKEN__ = currentToken;
        }
        if (data.token) {
          localStorage.setItem('storm_token', currentToken);
        }
        localStorage.setItem('storm_active_user_id', String(data.user.id));
        localStorage.setItem('storm_user', JSON.stringify(currentUser));
        if (Array.isArray(data.vaultTokens)) saveLocalVaultTokens(data.vaultTokens);
        if (Array.isArray(data.savedAccounts)) cachedSavedAccounts = data.savedAccounts;
        updateAuthUI();
        if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
        notifyAuthChanged();
        return currentUser;
      } else {
        const hadTokenOrUser = Boolean(currentToken || currentUser || localStorage.getItem('storm_active_user_id') || !localStorage.getItem('storm_guest_isolated_v3'));
        currentToken = null;
        currentUser = null;
        if (hadTokenOrUser) {
          clearUserSessionLocalCache();
          localStorage.setItem('storm_guest_isolated_v3', '1');
        }
      }
    } else if (res.status === 401 || res.status === 403) {
      currentUser = null;
      currentToken = null;
      clearUserSessionLocalCache();
    }
  } catch (err) {
    if (typeof window !== 'undefined') window.__STORM_BACKEND_ONLINE__ = false;
    console.warn('Автономный режим или сервер недоступен:', err.message);
    if (!currentUser) {
      try {
        const cached = localStorage.getItem('storm_user');
        if (cached) currentUser = JSON.parse(cached);
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }
  }

  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged();
  return currentUser;
}

function collectGuestProgressForRegistration() {
  const vaultSnap = (typeof window !== 'undefined' && typeof window.getStormGuestVaultSnapshot === 'function')
    ? window.getStormGuestVaultSnapshot()
    : {};
  const st = computeLocalAndMergedProfileStats({});
  let bookmarks = [];
  let continueWatching = [];
  let customLists = [];
  let achievements = {};
  try {
    const rawBm = localStorage.getItem('storm_local_bookmarks') || vaultSnap.storm_local_bookmarks;
    if (rawBm) {
      const parsed = JSON.parse(rawBm);
      bookmarks = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    if (typeof window !== 'undefined' && Array.isArray(window.__STORM_MEMORY_BOOKMARKS__)) {
      const seen = new Set(bookmarks.map(b => String(b.media_id || b.id || b.title || '')));
      for (const mb of window.__STORM_MEMORY_BOOKMARKS__) {
        const k = String(mb.media_id || mb.id || mb.title || '');
        if (k && !seen.has(k)) {
          seen.add(k);
          bookmarks.push(mb);
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    const rawCw = localStorage.getItem('storm_continue_watching') || vaultSnap.storm_continue_watching;
    if (rawCw) {
      const parsed = JSON.parse(rawCw);
      continueWatching = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    const rawLists = localStorage.getItem('storm_custom_lists') || vaultSnap.storm_custom_lists;
    if (rawLists) {
      const parsed = JSON.parse(rawLists);
      if (Array.isArray(parsed)) customLists = parsed;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    const rawAch = localStorage.getItem('storm_local_achievements') || vaultSnap.storm_local_achievements;
    if (rawAch) {
      achievements = JSON.parse(rawAch) || {};
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const kv = {};
  for (const [k, v] of Object.entries(vaultSnap)) {
    if (v !== null && v !== undefined && k !== 'storm_family_profiles') {
      kv[k] = String(v);
    }
  }
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k !== 'storm_token' && k !== 'storm_user' && k !== 'storm_family_profiles') {
      const val = localStorage.getItem(k);
      if (val !== null) kv[k] = val;
    }
  }

  const rankInfo = computeRankAndLevelFromStats(st);
  kv.storm_user_xp = String(rankInfo.xp);
  kv.storm_user_level = String(rankInfo.level);
  if (st.totalWatchedHours > 0) {
    kv.storm_watched_hours = String(st.totalWatchedHours);
  }

  return {
    bookmarks,
    continueWatching,
    customLists,
    achievements,
    watchedHours: st.totalWatchedHours || 0,
    xp: rankInfo.xp,
    level: rankInfo.level,
    bio: localStorage.getItem('storm_profile_bio') || vaultSnap.storm_profile_bio || '',
    avatar: localStorage.getItem('storm_guest_avatar') || (currentUser?.isGuest ? currentUser.avatar : '') || '',
    avatarBg: localStorage.getItem('storm_profile_aura') || vaultSnap.storm_profile_aura || '',
    kv
  };
}

export async function register(username, email, password) {
  const uStr = String(username || '').trim();
  const eStr = String(email || '').trim().toLowerCase();
  const pStr = String(password ?? '');

  if (!uStr || !eStr || !pStr) {
    throw new Error('Заполните имя пользователя, email и пароль');
  }
  if (uStr.length < 3) {
    throw new Error('Имя пользователя должно содержать не менее 3 символов');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eStr)) {
    throw new Error('Укажите корректный адрес электронной почты (email)');
  }
  if (pStr.length < 6) {
    throw new Error('Пароль должен содержать не менее 6 символов');
  }

  const guestPayload = (!isRealAuthenticatedAccount()) ? collectGuestProgressForRegistration() : null;

  let res;
  try {
    res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: uStr,
        email: eStr,
        password: pStr,
        avatar: guestPayload?.avatar || undefined,
        guestData: guestPayload
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (typeof window !== 'undefined') window.__STORM_BACKEND_ONLINE__ = true;
  } catch (netErr) {
    if (typeof window !== 'undefined') window.__STORM_BACKEND_ONLINE__ = false;
    throw new Error('Сервер регистрации временно недоступен. Проверьте подключение к сети.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data || !data.user) {
    throw new Error(data?.error || 'Ошибка регистрации');
  }

  if (typeof window !== 'undefined' && typeof window.clearStormGuestVaultSnapshot === 'function') {
    window.clearStormGuestVaultSnapshot();
  }
  clearUserSessionLocalCache({ restoreGuestVault: false });
  localStorage.removeItem('storm_explicit_guest_mode');

  currentToken = data.token;
  currentUser = data.user;
  if (data.stats) currentUser.stats = data.stats;
  if (typeof window !== 'undefined') {
    window.__STORM_CURRENT_USER__ = currentUser;
    window.__STORM_CURRENT_TOKEN__ = currentToken;
  }
  localStorage.setItem('storm_active_user_id', String(data.user.id));
  localStorage.setItem('storm_token', currentToken);
  localStorage.setItem('storm_user', JSON.stringify(currentUser));

  if (guestPayload && guestPayload.kv) {
    for (const [k, v] of Object.entries(guestPayload.kv)) {
      if (v !== null && v !== undefined && k !== 'storm_token' && k !== 'storm_user' && k !== 'storm_family_profiles') {
        localStorage.setItem(k, String(v));
      }
    }
  }

  familyProfiles = DEFAULT_PROFILES.map((p, idx) => enrichProfileDefaults({
    ...p,
    name: idx === 0 ? currentUser.username : p.name,
    avatar: idx === 0 && currentUser.avatar ? currentUser.avatar : p.avatar
  }, idx));
  saveFamilyProfiles(familyProfiles);

  if (Array.isArray(data.vaultTokens)) saveLocalVaultTokens(data.vaultTokens);
  if (Array.isArray(data.savedAccounts)) cachedSavedAccounts = data.savedAccounts;
  if (typeof window !== 'undefined' && typeof window.hydrateStateFromDatabase === 'function') {
    const hydrated = await window.hydrateStateFromDatabase().catch(() => null);
    if (hydrated && hydrated.stats && currentUser) {
      currentUser.stats = hydrated.stats;
    }
  }
  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged({ skipHydrate: true });
  renderSavedAccountsLists();

  const hadGuestProgress = guestPayload && (guestPayload.level > 1 || guestPayload.xp > 50 || (guestPayload.bookmarks && guestPayload.bookmarks.length > 0));
  if (hadGuestProgress) {
    showToast(`Аккаунт «${currentUser.username}» создан! Прогресс гостя (Уровень ${guestPayload.level}, ${guestPayload.xp} XP) перенесён в профиль.`, 'success');
  } else {
    showToast(`Аккаунт «${currentUser.username}» успешно создан!`, 'success');
  }
  if (Array.isArray(data.recovery_codes) && data.recovery_codes.length > 0) {
    showRecoveryCodesModal(data.recovery_codes);
  }
  return currentUser;
}

function showRecoveryCodesModal(codes = []) {
  if (typeof document === 'undefined' || !Array.isArray(codes) || codes.length === 0) return;
  const cleanCodes = codes.map(c => String(c || '').trim()).filter(Boolean);
  if (cleanCodes.length === 0) return;

  let modal = document.getElementById('storm-recovery-codes-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'storm-recovery-codes-modal';
    modal.className = 'storm-modal-backdrop';
    modal.style.zIndex = '10050';
    document.body.appendChild(modal);
  }

  const copyPayload = cleanCodes.join('\n');
  modal.innerHTML = `
    <div class="storm-modal" role="dialog" aria-modal="true" aria-labelledby="storm-rec-codes-title">
      <div class="storm-modal-header">
        <h3 class="storm-modal-title" id="storm-rec-codes-title">Одноразовые коды восстановления</h3>
        <button type="button" class="storm-modal-close" id="storm-rec-codes-close" aria-label="Закрыть">${_ico('close', 16)}</button>
      </div>
      <div class="storm-modal-body" style="display: flex; flex-direction: column; gap: 14px;">
        <p style="margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.5;">
          Сохраните эти коды в надёжном месте. Они показываются только один раз и позволят восстановить доступ к аккаунту без Telegram.
        </p>
        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 12px; border-radius: 6px; background: var(--bg-tertiary); border: 1px solid var(--border-subtle); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; font-weight: 700; letter-spacing: 0.06em;">
          ${cleanCodes.map(c => `<div style="padding: 6px 8px; border-radius: 4px; background: var(--bg-card); border: 1px solid var(--border-subtle); text-align: center; user-select: all;">${escapeHtml(c)}</div>`).join('')}
        </div>
        <div style="display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap;">
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="storm-rec-codes-copy-btn">Скопировать все коды</button>
          <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="storm-rec-codes-done-btn">Я сохранил коды</button>
        </div>
      </div>
    </div>
  `;

  const closeModal = () => {
    modal.classList.remove('is-open');
    if (typeof window.unregisterEscapeHandler === 'function') {
      window.unregisterEscapeHandler('storm-recovery-codes-modal');
    }
    if (!document.querySelector('.storm-modal-backdrop.is-open')) {
      document.body.classList.remove('modal-open');
    }
  };

  modal.querySelector('#storm-rec-codes-close')?.addEventListener('click', closeModal);
  modal.querySelector('#storm-rec-codes-done-btn')?.addEventListener('click', closeModal);
  modal.querySelector('#storm-rec-codes-copy-btn')?.addEventListener('click', async () => {
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(copyPayload);
        copied = true;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = copyPayload;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        ta.remove();
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    showToast(copied ? 'Коды восстановления скопированы в буфер обмена' : 'Выделите и скопируйте коды вручную', copied ? 'success' : 'info');
  });

  modal.classList.add('is-open');
  document.body.classList.add('modal-open');
  if (typeof window.registerEscapeHandler === 'function') {
    window.registerEscapeHandler('storm-recovery-codes-modal', () => {
      if (!modal.classList.contains('is-open')) return false;
      closeModal();
      return true;
    });
  }
}

export async function login(loginStr, password) {
  const lStr = String(loginStr || '').trim();
  const pStr = String(password ?? '');

  if (!lStr || !pStr) {
    throw new Error('Пожалуйста, введите логин и пароль');
  }

  const vaultTokens = typeof getLocalVaultTokens === 'function' ? getLocalVaultTokens() : [];
  const reqHeaders = { 'Content-Type': 'application/json' };
  if (vaultTokens.length > 0) reqHeaders['X-Storm-Vault'] = vaultTokens.join('.');

  let res;
  try {
    res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: reqHeaders,
      body: JSON.stringify({ login: lStr, password: pStr }),
      signal: AbortSignal.timeout(12000)
    });
    if (typeof window !== 'undefined') window.__STORM_BACKEND_ONLINE__ = true;
  } catch (netErr) {
    if (typeof window !== 'undefined') window.__STORM_BACKEND_ONLINE__ = false;
    throw new Error('Сервер авторизации временно недоступен. Проверьте подключение к сети.');
  }

  let data = await res.json().catch(() => ({}));
  if (res.ok && data && data.requires2FA) {
    const totpCode = await requestStormTotpModal(data.message || 'Введите 6-значный код двухфакторной аутентификации (2FA TOTP):');
    if (!totpCode) {
      throw new Error('Вход отменён: требуется код 2FA');
    }
    res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: reqHeaders,
      body: JSON.stringify({ login: lStr, password: pStr, totpCode: String(totpCode).trim() }),
      signal: AbortSignal.timeout(12000)
    });
    data = await res.json().catch(() => ({}));
  }
  if (!res.ok || !data || !data.user) {
    throw new Error(data?.error || 'Неверное имя пользователя или пароль');
  }

  const prevUserId = localStorage.getItem('storm_active_user_id');
  if (!prevUserId || String(prevUserId) !== String(data.user.id)) {
    clearUserSessionLocalCache({ restoreGuestVault: false });
  }
  localStorage.removeItem('storm_explicit_guest_mode');

  currentToken = data.token;
  currentUser = data.user;
  if (data.stats) currentUser.stats = data.stats;
  if (typeof window !== 'undefined') {
    window.__STORM_CURRENT_USER__ = currentUser;
    window.__STORM_CURRENT_TOKEN__ = currentToken;
  }
  localStorage.setItem('storm_active_user_id', String(data.user.id));
  localStorage.setItem('storm_token', currentToken);
  localStorage.setItem('storm_user', JSON.stringify(currentUser));

  if (Array.isArray(data.vaultTokens)) saveLocalVaultTokens(data.vaultTokens);
  if (Array.isArray(data.savedAccounts)) cachedSavedAccounts = data.savedAccounts;
  if (typeof window !== 'undefined' && typeof window.hydrateStateFromDatabase === 'function') {
    const hydrated = await window.hydrateStateFromDatabase().catch(() => null);
    if (hydrated && hydrated.stats && currentUser) {
      currentUser.stats = hydrated.stats;
    }
  }
  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged({ skipHydrate: true });
  renderSavedAccountsLists();
  showToast(t('msg_login_success'), 'success');
  return currentUser;
}

export function loginOfflineUser(username = 'Пользователь', customEmail = '') {
  clearUserSessionLocalCache();
  currentUser = {
    id: Math.floor(Math.random() * 10000) + 100,
    username: username,
    email: customEmail || (username.includes('@') ? username : `${username.toLowerCase()}@storm.local`),
    role: 'user',
    avatar: 'assets/avatar_default.svg',
    created_at: new Date().toISOString(),
    stats: { bookmarks_count: 0, history_count: 0 }
  };
  currentToken = 'offline_user_token_' + Date.now();
  localStorage.setItem('storm_token', currentToken);
  localStorage.setItem('storm_user', JSON.stringify(currentUser));
  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged();
  showToast(`Вход выполнен (${currentUser.username})`, 'success');
  return currentUser;
}

export function loginAsGuest() {
  fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  currentToken = null;
  currentUser = null;
  clearUserSessionLocalCache({ restoreGuestVault: true });
  localStorage.setItem('storm_explicit_guest_mode', '1');
  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged();
  showToast('Включён локальный гостевой профиль (все данные сохраняются на устройстве)', 'info');
  return null;
}

export async function logout() {
  const tokenToRevoke = currentToken || localStorage.getItem('storm_token') || null;
  try {
    const headers = {};
    if (tokenToRevoke) headers['Authorization'] = `Bearer ${tokenToRevoke}`;
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers
    });
  } catch (e) {
    // Игнорируем сетевые ошибки при выходе
  }

  currentToken = null;
  currentUser = null;
  clearUserSessionLocalCache({ restoreGuestVault: true });
  localStorage.setItem('storm_explicit_guest_mode', '1');

  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged();
  showToast(t('msg_logout_success'), 'info');
}

// ==========================================
// ВХОД ПО ОДНОРАЗОВОМУ ТВ-КОДУ (DEVICE CODE FLOW)
// ==========================================
let tvCodePollInterval = null;

export async function startTvDeviceCodeSession() {
  const displayEl = document.getElementById('tv-code-display');
  const statusEl = document.getElementById('tv-code-status-text');
  if (displayEl) displayEl.textContent = '------';
  if (statusEl) statusEl.textContent = 'Генерация одноразового кода...';

  stopTvDeviceCodeSession();

  try {
    const res = await fetch('/api/auth/device/code', { method: 'POST' });
    const data = await res.json();
    if (!res.ok || !data.code) throw new Error(data.error || 'Ошибка запроса кода');

    const code = data.code;
    if (displayEl) displayEl.textContent = code;
    if (statusEl) statusEl.textContent = 'Ожидание подтверждения на устройстве...';

    tvCodePollInterval = setInterval(async () => {
      try {
        const pollRes = await fetch(`/api/auth/device/poll?code=${encodeURIComponent(code)}`);
        const pollData = await pollRes.json();

        if (pollData.status === 'authorized' && pollData.session) {
          stopTvDeviceCodeSession();
          currentToken = pollData.session.token;
          currentUser = pollData.session.user;
          localStorage.setItem('storm_token', currentToken);
          localStorage.setItem('storm_user', JSON.stringify(currentUser));
          updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
          notifyAuthChanged();
          showToast(`Успешный вход на ТВ (${currentUser.username})!`, 'success');
          closeAuthModal();
        } else if (pollData.status === 'expired') {
          stopTvDeviceCodeSession();
          if (statusEl) statusEl.innerHTML = `${_ico('warning', 14)} <span>Срок действия кода истёк. Запросите новый код.</span>`;
        }
      } catch (err) {
        console.warn('Ошибка проверки статуса ТВ-кода:', err);
      }
    }, 2500);
  } catch (err) {
    if (statusEl) statusEl.innerHTML = `${_ico('warning', 14)} <span>${escapeHtml(err.message)}</span>`;
  }
}

export function stopTvDeviceCodeSession() {
  if (tvCodePollInterval) {
    clearInterval(tvCodePollInterval);
    tvCodePollInterval = null;
  }
}

export function updateFamilyHeaderUI() {
  const headerFamilyBtn = document.getElementById('header-family-btn');
  if (!isRealAuthenticatedAccount()) {
    if (headerFamilyBtn) headerFamilyBtn.style.display = 'none';
    ['family-profiles-modal', 'family-profiles-manage-modal', 'family-profile-editor-modal', 'family-pin-prompt-modal'].forEach(id => {
      document.getElementById(id)?.classList.remove('is-open');
    });
    return;
  }
  if (headerFamilyBtn) headerFamilyBtn.style.display = 'inline-flex';

  const profile = getActiveProfile();
  const iconEl = document.getElementById('active-profile-avatar-icon');
  const labelEl = document.getElementById('active-profile-name-label');
  if (iconEl && profile) {
    const resolvedAv = LEGACY_EMOJI_TO_SVG_MAP[profile.avatar] || profile.avatar;
    if (resolvedAv && (resolvedAv.startsWith('http') || resolvedAv.startsWith('/') || resolvedAv.startsWith('data:'))) {
      iconEl.innerHTML = `<img src="${resolvedAv}" alt="" style="width: 18px; height: 18px; border-radius: 50%; object-fit: cover; vertical-align: middle;">`;
    } else {
      iconEl.innerHTML = _ico(profile.isKid ? 'sparkle' : 'crown', 15);
    }
  }
  if (labelEl && profile) {
    labelEl.textContent = profile.name ? profile.name.split(' ')[0] : 'Профиль';
  }
}

export function updateAuthUI() {
  const profileBtn = document.getElementById('user-profile-btn');
  const loginBtn = document.getElementById('login-modal-btn');
  const headerProfileBtn = document.getElementById('header-profile-btn');
  const avatarImg = document.getElementById('user-avatar-img');
  const userNameSpan = document.getElementById('user-name-label');
  const adminDashboardBtn = document.getElementById('admin-dashboard-btn');

  if (isRealAuthenticatedAccount()) {
    if (loginBtn) loginBtn.style.display = 'none';
    if (headerProfileBtn) headerProfileBtn.style.display = 'none';
    if (profileBtn) profileBtn.style.display = 'flex';
    if (avatarImg) {
      avatarImg.src = currentUser.avatar || 'assets/avatar_default.svg';
      avatarImg.onerror = () => {
        if (!avatarImg.src.endsWith('assets/avatar_default.svg')) {
          avatarImg.src = 'assets/avatar_default.svg';
        }
      };
    }
    if (userNameSpan) userNameSpan.textContent = currentUser.username;

    if (adminDashboardBtn) {
      if (currentUser.username === 'ReiKatari' || currentUser.role === 'admin') {
        adminDashboardBtn.style.display = 'inline-flex';
      } else {
        adminDashboardBtn.style.display = 'none';
      }
    }
  } else {
    if (loginBtn) loginBtn.style.display = 'inline-flex';
    if (headerProfileBtn) headerProfileBtn.style.display = 'none';
    if (profileBtn) profileBtn.style.display = 'none';
    if (adminDashboardBtn) adminDashboardBtn.style.display = 'none';
  }

  updateFamilyHeaderUI();
}

function buildStylizedAvatarSvgUri({ c1, c2, accent, kind, visor }) {
  let art = '';
  if (kind === 'mecha') {
    art = `
      <polygon points="50,12 82,28 78,70 50,88 22,70 18,28" fill="#191330" stroke="${accent}" stroke-width="2.5"/>
      <polygon points="32,10 42,24 24,28" fill="${accent}" opacity="0.85"/>
      <polygon points="68,10 58,24 76,28" fill="${accent}" opacity="0.85"/>
      <rect x="26" y="38" width="48" height="14" rx="7" fill="#090d16" stroke="${visor}" stroke-width="2"/>
      <rect x="31" y="42" width="14" height="6" rx="3" fill="${visor}"/>
      <rect x="55" y="42" width="14" height="6" rx="3" fill="${visor}"/>
      <path d="M36 66 L50 73 L64 66" stroke="${accent}" stroke-width="3" fill="none" stroke-linecap="round"/>
    `;
  } else if (kind === 'kitsune') {
    art = `
      <polygon points="20,14 42,32 24,52" fill="${c1}" stroke="${accent}" stroke-width="2"/>
      <polygon points="80,14 58,32 76,52" fill="${c1}" stroke="${accent}" stroke-width="2"/>
      <path d="M22,42 C22,24 78,24 78,42 C78,66 58,84 50,88 C42,84 22,66 22,42 Z" fill="#191330" stroke="${accent}" stroke-width="2.5"/>
      <path d="M30,46 Q40,39 46,47" stroke="${visor}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M70,46 Q60,39 54,47" stroke="${visor}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <polygon points="46,62 54,62 50,69" fill="${visor}"/>
      <circle cx="50" cy="30" r="4.5" fill="${visor}"/>
    `;
  } else if (kind === 'astro') {
    art = `
      <circle cx="50" cy="50" r="34" fill="#191330" stroke="${accent}" stroke-width="2.8"/>
      <rect x="25" y="32" width="50" height="30" rx="15" fill="#070b14" stroke="${visor}" stroke-width="2.2"/>
      <path d="M32,40 Q50,33 66,42" stroke="${visor}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.9"/>
      <circle cx="38" cy="49" r="3.5" fill="${accent}"/>
      <circle cx="62" cy="49" r="3.5" fill="${accent}"/>
      <rect x="42" y="70" width="16" height="6" rx="3" fill="${visor}" opacity="0.85"/>
    `;
  } else if (kind === 'samurai') {
    art = `
      <path d="M16,38 L50,14 L84,38 L74,44 L26,44 Z" fill="${c2}" stroke="${accent}" stroke-width="2.2"/>
      <circle cx="50" cy="24" r="6" fill="${visor}"/>
      <path d="M26,42 L74,42 L68,78 L50,88 L32,78 Z" fill="#191330" stroke="${accent}" stroke-width="2.2"/>
      <rect x="31" y="48" width="38" height="11" rx="5.5" fill="#090d16" stroke="${visor}" stroke-width="1.8"/>
      <circle cx="41" cy="53.5" r="3" fill="${visor}"/>
      <circle cx="59" cy="53.5" r="3" fill="${visor}"/>
      <path d="M37,70 L50,65 L63,70" stroke="${visor}" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    `;
  } else if (kind === 'royal') {
    art = `
      <circle cx="50" cy="54" r="30" fill="#191330" stroke="${accent}" stroke-width="2.5"/>
      <polygon points="22,38 32,16 44,30 50,12 56,30 68,16 78,38" fill="${visor}" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="39" cy="53" r="4" fill="#ffffff"/>
      <circle cx="61" cy="53" r="4" fill="#ffffff"/>
      <path d="M40,67 Q50,74 60,67" stroke="${visor}" stroke-width="3" fill="none" stroke-linecap="round"/>
    `;
  } else {
    art = `
      <rect x="20" y="20" width="60" height="60" rx="22" fill="#191330" stroke="${accent}" stroke-width="2.5"/>
      <circle cx="38" cy="46" r="5" fill="#090d16"/><circle cx="39.5" cy="44.5" r="2" fill="${visor}"/>
      <circle cx="62" cy="46" r="5" fill="#090d16"/><circle cx="63.5" cy="44.5" r="2" fill="${visor}"/>
      <path d="M39,63 Q50,71 61,63" stroke="${visor}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    `;
  }
  const badge = `<polygon points="50,76 55,81 50,86 45,81" fill="${visor}" opacity="0.9"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="120" height="120">
    <rect width="100" height="100" rx="26" fill="${c2}"/>
    <path d="M26,0 H100 V62 L0,100 V26 A26,26 0 0,1 26,0 Z" fill="${c1}" opacity="0.62"/>
    <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
    ${art}
    ${badge}
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.trim().replace(/\s+/g, ' '));
}

const RAW_STYLIZED_AVATARS = [
  // 1. Киберпанк и Неон (10)
  { id: 'cyber-titan', label: 'Кибер-Титан', cat: 'Киберпанк', kind: 'mecha', c1: '#00d2ff', c2: '#0051ff', accent: '#38bdf8', visor: '#00f0ff', bg: 'linear-gradient(135deg, #00d2ff, #0051ff)' },
  { id: 'neon-samurai', label: 'Неоновый Самурай', cat: 'Киберпанк', kind: 'samurai', c1: '#ff007f', c2: '#7928ca', accent: '#f472b6', visor: '#00f0ff', bg: 'linear-gradient(135deg, #ff007f, #7928ca)' },
  { id: 'netrunner-zero', label: 'Нетраннер Зеро', cat: 'Киберпанк', kind: 'mecha', c1: '#00ff66', c2: '#059669', accent: '#34d399', visor: '#a7f3d0', bg: 'linear-gradient(135deg, #00ff66, #059669)' },
  { id: 'synth-valkyrie', label: 'Синт-Валькирия', cat: 'Киберпанк', kind: 'royal', c1: '#a855f7', c2: '#4338ca', accent: '#e879f9', visor: '#fde047', bg: 'linear-gradient(135deg, #a855f7, #4338ca)' },
  { id: 'chrome-ronin', label: 'Хромовый Ронин', cat: 'Киберпанк', kind: 'samurai', c1: '#475569', c2: '#0f172a', accent: '#94a3b8', visor: '#ef4444', bg: 'linear-gradient(135deg, #475569, #0f172a)' },
  { id: 'quantum-ghost', label: 'Квантовый Призрак', cat: 'Киберпанк', kind: 'astro', c1: '#06b6d4', c2: '#3b82f6', accent: '#67e8f9', visor: '#ffffff', bg: 'linear-gradient(135deg, #06b6d4, #3b82f6)' },
  { id: 'night-city-v', label: 'Агент Найт-Сити', cat: 'Киберпанк', kind: 'mecha', c1: '#facc15', c2: '#ea580c', accent: '#fde047', visor: '#00f0ff', bg: 'linear-gradient(135deg, #facc15, #ea580c)' },
  { id: 'matrix-architect', label: 'Архитектор Матрицы', cat: 'Киберпанк', kind: 'astro', c1: '#10b981', c2: '#064e3b', accent: '#6ee7b7', visor: '#00ff66', bg: 'linear-gradient(135deg, #10b981, #064e3b)' },
  { id: 'pulse-hacker', label: 'Пульс-Хакер', cat: 'Киберпанк', kind: 'kitsune', c1: '#ec4899', c2: '#6366f1', accent: '#f9a8d4', visor: '#38bdf8', bg: 'linear-gradient(135deg, #ec4899, #6366f1)' },
  { id: 'aegis-droid', label: 'Дроид Эгида', cat: 'Киберпанк', kind: 'mecha', c1: '#38bdf8', c2: '#1d4ed8', accent: '#bae6fd', visor: '#facc15', bg: 'linear-gradient(135deg, #38bdf8, #1d4ed8)' },

  // 2. Аниме и Фэнтези (10)
  { id: 'kitsune-spirit', label: 'Дух Кицунэ', cat: 'Аниме и Фэнтези', kind: 'kitsune', c1: '#f97316', c2: '#dc2626', accent: '#fdba74', visor: '#fef08a', bg: 'linear-gradient(135deg, #f97316, #dc2626)' },
  { id: 'shadow-shinobi', label: 'Шиноби Тени', cat: 'Аниме и Фэнтези', kind: 'samurai', c1: '#312e81', c2: '#1e1b4b', accent: '#818cf8', visor: '#c084fc', bg: 'linear-gradient(135deg, #312e81, #1e1b4b)' },
  { id: 'arcane-archmage', label: 'Архимаг Эфира', cat: 'Аниме и Фэнтези', kind: 'royal', c1: '#8b5cf6', c2: '#3b0764', accent: '#d8b4fe', visor: '#38bdf8', bg: 'linear-gradient(135deg, #8b5cf6, #3b0764)' },
  { id: 'crimson-alchemist', label: 'Алый Алхимик', cat: 'Аниме и Фэнтези', kind: 'samurai', c1: '#ef4444', c2: '#7f1d1d', accent: '#fca5a5', visor: '#fbbf24', bg: 'linear-gradient(135deg, #ef4444, #7f1d1d)' },
  { id: 'sakura-empress', label: 'Императрица Сакуры', cat: 'Аниме и Фэнтези', kind: 'royal', c1: '#f472b6', c2: '#be185d', accent: '#fbcfe8', visor: '#fef08a', bg: 'linear-gradient(135deg, #f472b6, #be185d)' },
  { id: 'dragon-lord', label: 'Повелитель Драконов', cat: 'Аниме и Фэнтези', kind: 'mecha', c1: '#dc2626', c2: '#991b1b', accent: '#f59e0b', visor: '#fde047', bg: 'linear-gradient(135deg, #dc2626, #991b1b)' },
  { id: 'moonlight-neko', label: 'Лунная Нэко', cat: 'Аниме и Фэнтези', kind: 'kitsune', c1: '#c084fc', c2: '#6b21a8', accent: '#f3e8ff', visor: '#fde047', bg: 'linear-gradient(135deg, #c084fc, #6b21a8)' },
  { id: 'celestial-paladin', label: 'Небесный Паладин', cat: 'Аниме и Фэнтези', kind: 'royal', c1: '#fbbf24', c2: '#b45309', accent: '#fef3c7', visor: '#38bdf8', bg: 'linear-gradient(135deg, #fbbf24, #b45309)' },
  { id: 'abyssal-reaper', label: 'Жнец Бездны', cat: 'Аниме и Фэнтези', kind: 'samurai', c1: '#4c1d95', c2: '#090d16', accent: '#a78bfa', visor: '#f43f5e', bg: 'linear-gradient(135deg, #4c1d95, #090d16)' },
  { id: 'storm-shonen', label: 'Герой Бури', cat: 'Аниме и Фэнтези', kind: 'kitsune', c1: '#0284c7', c2: '#0369a1', accent: '#7dd3fc', visor: '#facc15', bg: 'linear-gradient(135deg, #0284c7, #0369a1)' },

  // 3. Космос и Sci-Fi (10)
  { id: 'star-commander', label: 'Звёздный Командор', cat: 'Космос', kind: 'astro', c1: '#2563eb', c2: '#1e3a8a', accent: '#93c5fd', visor: '#38bdf8', bg: 'linear-gradient(135deg, #2563eb, #1e3a8a)' },
  { id: 'nova-voyager', label: 'Странник Сверхновой', cat: 'Космос', kind: 'astro', c1: '#7c3aed', c2: '#ec4899', accent: '#f9a8d4', visor: '#fde047', bg: 'linear-gradient(135deg, #7c3aed, #ec4899)' },
  { id: 'galactic-corsair', label: 'Галактический Корсар', cat: 'Космос', kind: 'samurai', c1: '#0ea5e9', c2: '#312e81', accent: '#67e8f9', visor: '#f43f5e', bg: 'linear-gradient(135deg, #0ea5e9, #312e81)' },
  { id: 'nebula-oracle', label: 'Оракул Туманности', cat: 'Космос', kind: 'royal', c1: '#d946ef', c2: '#4f46e5', accent: '#f5d0fe', visor: '#00f0ff', bg: 'linear-gradient(135deg, #d946ef, #4f46e5)' },
  { id: 'orbital-guardian', label: 'Орбитальный Страж', cat: 'Космос', kind: 'mecha', c1: '#14b8a6', c2: '#0f766e', accent: '#99f6e4', visor: '#fef08a', bg: 'linear-gradient(135deg, #14b8a6, #0f766e)' },
  { id: 'chrono-pilot', label: 'Хроно-Пилот', cat: 'Космос', kind: 'astro', c1: '#f59e0b', c2: '#7c2d12', accent: '#fde68a', visor: '#38bdf8', bg: 'linear-gradient(135deg, #f59e0b, #7c2d12)' },
  { id: 'eclipse-templar', label: 'Тамплиер Затмения', cat: 'Космос', kind: 'samurai', c1: '#1e293b', c2: '#020617', accent: '#f59e0b', visor: '#fbbf24', bg: 'linear-gradient(135deg, #1e293b, #020617)' },
  { id: 'plasma-valkyrie', label: 'Плазменная Валькирия', cat: 'Космос', kind: 'kitsune', c1: '#06b6d4', c2: '#7e22ce', accent: '#a5f3fc', visor: '#f472b6', bg: 'linear-gradient(135deg, #06b6d4, #7e22ce)' },
  { id: 'void-navigator', label: 'Навигатор Пустоты', cat: 'Космос', kind: 'astro', c1: '#4338ca', c2: '#0f172a', accent: '#a5b4fc', visor: '#2dd4bf', bg: 'linear-gradient(135deg, #4338ca, #0f172a)' },
  { id: 'hyperion-prime', label: 'Гиперион Прайм', cat: 'Космос', kind: 'mecha', c1: '#eab308', c2: '#a16207', accent: '#fef08a', visor: '#00f0ff', bg: 'linear-gradient(135deg, #eab308, #a16207)' },

  // 4. Кино, Игры и Поп-культура (10)
  { id: 'cinema-maestro', label: 'Маэстро Кино', cat: 'Кино и Игры', kind: 'royal', c1: '#e11d48', c2: '#881337', accent: '#fda4af', visor: '#fde047', bg: 'linear-gradient(135deg, #e11d48, #881337)' },
  { id: 'imax-vip', label: 'Властелин 4K UHD', cat: 'Кино и Игры', kind: 'astro', c1: '#d97706', c2: '#78350f', accent: '#fcd34d', visor: '#ffffff', bg: 'linear-gradient(135deg, #d97706, #78350f)' },
  { id: 'pro-esports', label: 'Киберспортсмен', cat: 'Кино и Игры', kind: 'mecha', c1: '#8b5cf6', c2: '#ec4899', accent: '#ddd6fe', visor: '#00ff66', bg: 'linear-gradient(135deg, #8b5cf6, #ec4899)' },
  { id: 'arcade-legend', label: 'Легенда Аркад', cat: 'Кино и Игры', kind: 'cute', c1: '#22c55e', c2: '#15803d', accent: '#bbf7d0', visor: '#fde047', bg: 'linear-gradient(135deg, #22c55e, #15803d)' },
  { id: 'noir-detective', label: 'Нуар-Детектив', cat: 'Кино и Игры', kind: 'samurai', c1: '#52525b', c2: '#18181b', accent: '#d4d4d8', visor: '#f59e0b', bg: 'linear-gradient(135deg, #52525b, #18181b)' },
  { id: 'phantom-opera', label: 'Призрак Театра', cat: 'Кино и Игры', kind: 'royal', c1: '#b45309', c2: '#451a03', accent: '#fcd34d', visor: '#f8fafc', bg: 'linear-gradient(135deg, #b45309, #451a03)' },
  { id: 'synthwave-dj', label: 'Синтвейв Диджей', cat: 'Кино и Игры', kind: 'astro', c1: '#f43f5e', c2: '#6366f1', accent: '#fda4af', visor: '#38bdf8', bg: 'linear-gradient(135deg, #f43f5e, #6366f1)' },
  { id: 'oscar-sovereign', label: 'Золотой Триумфатор', cat: 'Кино и Игры', kind: 'royal', c1: '#eab308', c2: '#ca8a04', accent: '#fef9c3', visor: '#ffffff', bg: 'linear-gradient(135deg, #eab308, #ca8a04)' },
  { id: 'vr-champion', label: 'Чемпион Метавселенной', cat: 'Кино и Игры', kind: 'astro', c1: '#00d2ff', c2: '#9333ea', accent: '#a5f3fc', visor: '#00ff66', bg: 'linear-gradient(135deg, #00d2ff, #9333ea)' },
  { id: 'diamond-critic', label: 'Бриллиантовый Критик', cat: 'Кино и Игры', kind: 'royal', c1: '#38bdf8', c2: '#0369a1', accent: '#e0f2fe', visor: '#fde047', bg: 'linear-gradient(135deg, #38bdf8, #0369a1)' },

  // 5. Звери-хранители и Тотемы (10)
  { id: 'arctic-wolf', label: 'Полярный Волк', cat: 'Тотемы', kind: 'kitsune', c1: '#38bdf8', c2: '#1e3a8a', accent: '#bae6fd', visor: '#00f0ff', bg: 'linear-gradient(135deg, #38bdf8, #1e3a8a)' },
  { id: 'golden-lion', label: 'Имперский Лев', cat: 'Тотемы', kind: 'royal', c1: '#f59e0b', c2: '#b45309', accent: '#fde68a', visor: '#fef08a', bg: 'linear-gradient(135deg, #f59e0b, #b45309)' },
  { id: 'black-panther', label: 'Ночная Пантера', cat: 'Тотемы', kind: 'kitsune', c1: '#581c87', c2: '#090d16', accent: '#c084fc', visor: '#e879f9', bg: 'linear-gradient(135deg, #581c87, #090d16)' },
  { id: 'flame-phoenix', label: 'Огненный Феникс', cat: 'Тотемы', kind: 'royal', c1: '#ef4444', c2: '#ea580c', accent: '#fed7aa', visor: '#fef08a', bg: 'linear-gradient(135deg, #ef4444, #ea580c)' },
  { id: 'emerald-tiger', label: 'Изумрудный Тигр', cat: 'Тотемы', kind: 'kitsune', c1: '#10b981', c2: '#047857', accent: '#a7f3d0', visor: '#fde047', bg: 'linear-gradient(135deg, #10b981, #047857)' },
  { id: 'snow-owl', label: 'Полярная Сова', cat: 'Тотемы', kind: 'cute', c1: '#64748b', c2: '#334155', accent: '#e2e8f0', visor: '#38bdf8', bg: 'linear-gradient(135deg, #64748b, #334155)' },
  { id: 'cyber-shark', label: 'Неоновая Акула', cat: 'Тотемы', kind: 'mecha', c1: '#0284c7', c2: '#1e1b4b', accent: '#7dd3fc', visor: '#f43f5e', bg: 'linear-gradient(135deg, #0284c7, #1e1b4b)' },
  { id: 'mystic-raven', label: 'Мистический Ворон', cat: 'Тотемы', kind: 'samurai', c1: '#4c1d95', c2: '#1e1b4b', accent: '#c4b5fd', visor: '#a855f7', bg: 'linear-gradient(135deg, #4c1d95, #1e1b4b)' },
  { id: 'jade-panda', label: 'Нефритовая Панда', cat: 'Тотемы', kind: 'cute', c1: '#059669', c2: '#064e3b', accent: '#6ee7b7', visor: '#ffffff', bg: 'linear-gradient(135deg, #059669, #064e3b)' },
  { id: 'thunder-lynx', label: 'Грозовая Рысь', cat: 'Тотемы', kind: 'kitsune', c1: '#eab308', c2: '#713f12', accent: '#fef08a', visor: '#38bdf8', bg: 'linear-gradient(135deg, #eab308, #713f12)' },

  // 6. Семья, Дети и Уют (10)
  { id: 'family-cinema', label: 'Семейный Кинозал', cat: 'Семья и Уют', kind: 'cute', c1: '#10b981', c2: '#059669', accent: '#a7f3d0', visor: '#fef08a', bg: 'linear-gradient(135deg, #10b981, #059669)' },
  { id: 'star-unicorn', label: 'Звёздный Единорог', cat: 'Семья и Уют', kind: 'kitsune', c1: '#ec4899', c2: '#8b5cf6', accent: '#fbcfe8', visor: '#fef08a', bg: 'linear-gradient(135deg, #ec4899, #8b5cf6)' },
  { id: 'plush-teddy', label: 'Плюшевый Хранитель', cat: 'Семья и Уют', kind: 'cute', c1: '#f59e0b', c2: '#b45309', accent: '#fde68a', visor: '#ffffff', bg: 'linear-gradient(135deg, #f59e0b, #b45309)' },
  { id: 'sunny-kitty', label: 'Солнечный Котик', cat: 'Семья и Уют', kind: 'kitsune', c1: '#fb7185', c2: '#e11d48', accent: '#ffe4e6', visor: '#fef08a', bg: 'linear-gradient(135deg, #fb7185, #e11d48)' },
  { id: 'happy-corgi', label: 'Весёлый Корги', cat: 'Семья и Уют', kind: 'cute', c1: '#f97316', c2: '#c2410c', accent: '#ffedd5', visor: '#ffffff', bg: 'linear-gradient(135deg, #f97316, #c2410c)' },
  { id: 'magic-bunny', label: 'Волшебный Зайка', cat: 'Семья и Уют', kind: 'kitsune', c1: '#a855f7', c2: '#ec4899', accent: '#f3e8ff', visor: '#fde047', bg: 'linear-gradient(135deg, #a855f7, #ec4899)' },
  { id: 'little-astronaut', label: 'Юный Космонавт', cat: 'Семья и Уют', kind: 'astro', c1: '#38bdf8', c2: '#2563eb', accent: '#e0f2fe', visor: '#fde047', bg: 'linear-gradient(135deg, #38bdf8, #2563eb)' },
  { id: 'dino-explorer', label: 'Дино-Искатель', cat: 'Семья и Уют', kind: 'cute', c1: '#22c55e', c2: '#0d9488', accent: '#dcfce7', visor: '#fef08a', bg: 'linear-gradient(135deg, #22c55e, #0d9488)' },
  { id: 'fairy-butterfly', label: 'Фея Сказки', cat: 'Семья и Уют', kind: 'royal', c1: '#f472b6', c2: '#9333ea', accent: '#fce7f3', visor: '#67e8f9', bg: 'linear-gradient(135deg, #f472b6, #9333ea)' },
  { id: 'cozy-penguin', label: 'Уютный Пингвинёнок', cat: 'Семья и Уют', kind: 'cute', c1: '#0ea5e9', c2: '#0369a1', accent: '#e0f2fe', visor: '#fde047', bg: 'linear-gradient(135deg, #0ea5e9, #0369a1)' }
];

export const FAMILY_AVATAR_PRESETS = RAW_STYLIZED_AVATARS.map(item => ({
  id: item.id,
  icon: buildStylizedAvatarSvgUri(item),
  label: item.label,
  cat: item.cat,
  bg: item.bg
}));

export const AVATAR_PRESETS = FAMILY_AVATAR_PRESETS.map(item => ({
  id: item.id,
  name: item.label,
  cat: item.cat,
  bg: item.bg,
  url: item.icon
}));

export async function updateProfile(username, email, avatar, bio = '') {
  const cleanUser = String(username || '').trim() || 'Пользователь';
  const cleanEmail = String(email || '').trim() || 'user@storm.local';
  const cleanAvatar = String(avatar || '').trim() || 'assets/avatar_default.svg';
  const cleanBio = String(bio || '').trim();

  if (cleanBio) {
    localStorage.setItem('storm_profile_bio', cleanBio);
  } else {
    localStorage.removeItem('storm_profile_bio');
  }

  // Если гость или офлайн-пользователь - создаём/обновляем локальную учётную запись
  if (!currentUser) {
    loginOfflineUser(cleanUser);
  }

  try {
    const token = localStorage.getItem('storm_token') || '';
    if (token && !token.startsWith('offline_') && !token.startsWith('guest_')) {
      const res = await fetch('/api/auth/profile/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ username: cleanUser, email: cleanEmail, avatar: cleanAvatar })
      });

      if (res.ok) {
        const data = await res.json();
        currentUser = { ...currentUser, ...(data.user || data), bio: cleanBio };
      } else {
        currentUser = { ...currentUser, username: cleanUser, email: cleanEmail, avatar: cleanAvatar, bio: cleanBio };
      }
    } else {
      currentUser = { ...currentUser, username: cleanUser, email: cleanEmail, avatar: cleanAvatar, bio: cleanBio };
    }
  } catch (_) {
    currentUser = { ...currentUser, username: cleanUser, email: cleanEmail, avatar: cleanAvatar, bio: cleanBio };
  }

  localStorage.setItem('storm_user', JSON.stringify(currentUser));

  // Синхронизируем также основной профиль в семейных профилях
  const primary = familyProfiles.find(p => p.id === 'primary' || p.isDefault);
  if (primary) {
    primary.name = currentUser.username;
    if (currentUser.avatar) primary.avatar = currentUser.avatar;
    saveFamilyProfiles([...familyProfiles]);
  }

  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged();
  showToast('Профиль успешно обновлён!', 'success');
  return true;
}

export async function changePassword(oldPassword, newPassword) {
  if (!currentUser) return false;
  try {
    const tok = getToken() || localStorage.getItem('storm_token') || '';
    const res = await fetch('/api/auth/profile/password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(tok ? { 'Authorization': `Bearer ${tok}` } : {})
      },
      body: JSON.stringify({ oldPassword, newPassword })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Ошибка смены пароля');
    }

    if (data && data.token) {
      currentToken = data.token;
      if (typeof window !== 'undefined') {
        window.__STORM_CURRENT_TOKEN__ = currentToken;
      }
      localStorage.setItem('storm_token', currentToken);
    }
    if (data && data.user) {
      currentUser = { ...(currentUser || {}), ...data.user };
      if (typeof window !== 'undefined') {
        window.__STORM_CURRENT_USER__ = currentUser;
      }
      localStorage.setItem('storm_user', JSON.stringify(currentUser));
    }
    if (Array.isArray(data?.vaultTokens)) {
      saveLocalVaultTokens(data.vaultTokens);
    } else if (data?.token) {
      saveLocalVaultTokens(getLocalVaultTokens());
    }

    showToast('Пароль успешно изменен!', 'success');
    return true;
  } catch (err) {
    showToast(err.message, 'error');
    return false;
  }
}

function computeLocalAndMergedProfileStats(serverStats = {}) {
  let localBookmarks = [];
  let localContinue = [];
  let localLists = [];
  let watchedEpisodesTotal = 0;
  try {
    const rawBm = localStorage.getItem('storm_local_bookmarks');
    if (rawBm) {
      const parsed = JSON.parse(rawBm);
      localBookmarks = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    if (typeof window !== 'undefined' && Array.isArray(window.__STORM_MEMORY_BOOKMARKS__) && window.__STORM_MEMORY_BOOKMARKS__.length > 0) {
      const seenKeys = new Set(localBookmarks.map(b => String(b.media_id || b.id || b.title || '')));
      for (const mb of window.__STORM_MEMORY_BOOKMARKS__) {
        const k = String(mb.media_id || mb.id || mb.title || '');
        if (k && !seenKeys.has(k)) {
          seenKeys.add(k);
          localBookmarks.push(mb);
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    const rawCw = localStorage.getItem('storm_continue_watching');
    if (rawCw) {
      const parsed = JSON.parse(rawCw);
      localContinue = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    const rawLists = localStorage.getItem('storm_custom_lists');
    if (rawLists) {
      const parsed = JSON.parse(rawLists);
      localLists = Array.isArray(parsed) ? parsed : [];
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  const idSeasonWatched = new Map();
  const legacyIdWatched = new Map();
  const titleSeasonWatched = new Map();
  const storageLen = (() => { try { return localStorage.length; } catch (_) { return 0; } })();
  for (let i = 0; i < storageLen; i++) {
    try {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('storm_watched_eps_')) continue;
      const arr = JSON.parse(localStorage.getItem(k) || '[]');
      if (!Array.isArray(arr) || arr.length === 0) continue;
      const epSet = new Set(arr.map(x => String(x)));
      if (k.startsWith('storm_watched_eps_title_')) {
        const rest = k.slice('storm_watched_eps_title_'.length);
        const m = rest.match(/^(.*)_s(\d+)$/);
        const canonKey = m ? `${m[1]}::s${m[2]}` : `${rest}::s1`;
        const existing = titleSeasonWatched.get(canonKey) || new Set();
        epSet.forEach(e => existing.add(e));
        titleSeasonWatched.set(canonKey, existing);
      } else {
        const rest = k.slice('storm_watched_eps_'.length);
        const m = rest.match(/^(.*)_s(\d+)$/);
        if (m) {
          const canonKey = `${m[1]}::s${m[2]}`;
          const existing = idSeasonWatched.get(canonKey) || new Set();
          epSet.forEach(e => existing.add(e));
          idSeasonWatched.set(canonKey, existing);
        } else {
          const existing = legacyIdWatched.get(rest) || new Set();
          epSet.forEach(e => existing.add(e));
          legacyIdWatched.set(rest, existing);
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  for (const [id, epSet] of legacyIdWatched.entries()) {
    const s1Key = `${id}::s1`;
    if (!idSeasonWatched.has(s1Key)) {
      idSeasonWatched.set(s1Key, epSet);
    }
  }
  const normEpTitleKey = (titleStr) => String(titleStr || '')
    .toLowerCase()
    .replace(/\u0451/g, '\u0435')
    .replace(/\s*[\(\[]\s*(?:постер|4[kк]|uhd|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]/gi, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
  const idToTitleKey = new Map();
  for (const item of [...localBookmarks, ...localContinue]) {
    if (!item) continue;
    const mid = String(item.media_id || item.id || '').trim();
    const tk = normEpTitleKey(item.title || '');
    if (mid && tk) idToTitleKey.set(mid, tk);
  }
  const coveredTitleSeasons = new Set();
  for (const idSeasonKey of idSeasonWatched.keys()) {
    const splitIdx = idSeasonKey.lastIndexOf('::');
    const mid = splitIdx >= 0 ? idSeasonKey.slice(0, splitIdx) : idSeasonKey;
    const sPart = splitIdx >= 0 ? idSeasonKey.slice(splitIdx + 2) : 's1';
    const tk = idToTitleKey.get(mid);
    if (tk) coveredTitleSeasons.add(`${tk}::${sPart}`);
  }
  const idTotalEps = Array.from(idSeasonWatched.values()).reduce((acc, s) => acc + s.size, 0);
  const titleTotalEps = Array.from(titleSeasonWatched.values()).reduce((acc, s) => acc + s.size, 0);
  if (idSeasonWatched.size === 0) {
    watchedEpisodesTotal = titleTotalEps;
  } else {
    let extraTitleEps = 0;
    for (const [tkSeason, epSet] of titleSeasonWatched.entries()) {
      if (!coveredTitleSeasons.has(tkSeason)) {
        extraTitleEps += epSet.size;
      }
    }
    if (coveredTitleSeasons.size === 0 && idSeasonWatched.size >= titleSeasonWatched.size) {
      extraTitleEps = 0;
    }
    watchedEpisodesTotal = idTotalEps + extraTitleEps;
  }

  const countStatus = (statuses) => localBookmarks.filter(b => statuses.includes(b.status || b.user_status)).length;
  const localWatching = countStatus(['watching']);
  const localPlanned = countStatus(['plan', 'planned']);
  const localCompleted = countStatus(['completed', 'watched']);
  const localFavorites = localBookmarks.filter(b => b.status === 'favorite' || b.user_status === 'favorite' || b.isFavorite || b.is_favorite === 1 || b.is_favorite === true).length;
  const localHold = countStatus(['hold', 'on_hold']);
  const localDropped = countStatus(['dropped']);
  const localWont = countStatus(['wont_watch', 'abandoned']);
  const localTotalBm = localBookmarks.length;
  const localTotalLists = localLists.length;

  // Оценка часов просмотра по завершённым, просматриваемым, эпизодам и истории continue_watching
  const estimatedMinutes = (localCompleted * 110) + (localWatching * 45) + (localContinue.length * 35) + (watchedEpisodesTotal * 28);
  const savedHours = parseFloat(localStorage.getItem('storm_watched_hours') || '0') || 0;
  const localHours = Math.max(savedHours, Math.round((estimatedMinutes / 60) * 10) / 10);

  let localUnlockedAch = 0;
  try {
    const rawAch = localStorage.getItem('storm_local_achievements');
    if (rawAch) {
      const parsedAch = JSON.parse(rawAch);
      localUnlockedAch = Object.values(parsedAch || {}).filter(a => a && a.unlocked).length;
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const savedXpLocal = parseInt(localStorage.getItem('storm_user_xp') || '0', 10) || 0;
  const savedLevelLocal = parseInt(localStorage.getItem('storm_user_level') || '1', 10) || 1;
  const savedXpServer = parseInt(serverStats.savedXp || currentUser?.settings?.profileXp || 0, 10) || 0;
  const savedLevelServer = parseInt(serverStats.savedLevel || currentUser?.settings?.profileLevel || 1, 10) || 1;

  return {
    totalWatchedHours: Math.max(Number(serverStats.totalWatchedHours || 0), localHours),
    watchingCount: Math.max(Number(serverStats.watchingCount || 0), localWatching, localContinue.length),
    plannedCount: Math.max(Number(serverStats.plannedCount || 0), localPlanned),
    completedCount: Math.max(Number(serverStats.completedCount || 0), localCompleted),
    favoritesCount: Math.max(Number(serverStats.favoritesCount || serverStats.favoriteCount || 0), localFavorites),
    onHoldCount: Math.max(Number(serverStats.onHoldCount || 0), localHold),
    droppedCount: Math.max(Number(serverStats.droppedCount || 0), localDropped),
    wontWatchCount: Math.max(Number(serverStats.wontWatchCount || 0), localWont),
    bookmarksCount: Math.max(Number(serverStats.bookmarksCount || serverStats.bookmarks_count || 0), localTotalBm),
    customListsCount: Math.max(Number(serverStats.customListsCount || 0), localTotalLists),
    unlockedAchievementsCount: Math.max(Number(serverStats.unlockedAchievementsCount || 0), localUnlockedAch),
    savedXp: Math.max(savedXpLocal, savedXpServer),
    savedLevel: Math.max(savedLevelLocal, savedLevelServer)
  };
}

const STORM_PROFILE_RANKS = [
  { minXp: 0,    level: 1, icon: 'film', name: 'Зритель-исследователь', sub: 'Начало путешествия по кинозалу STORM' },
  { minXp: 150,  level: 2, icon: 'popcorn', name: 'Ценитель премьер', sub: 'Активный поиск лучших фильмов и сериалов' },
  { minXp: 350,  level: 3, icon: 'bolt', name: 'Адепт 4K UHD', sub: 'Высокий вкус и коллекционирование шедевров' },
  { minXp: 700,  level: 4, icon: 'gem', name: 'Хранитель коллекций', sub: 'Эксперт по редким релизам и озвучкам' },
  { minXp: 1300, level: 5, icon: 'galaxy', name: 'Архитектор кинозала', sub: 'Мастер персональных подборок и марафонов' },
  { minXp: 2200, level: 6, icon: 'crown', name: 'Магистр STORM MULTIMEDIA', sub: 'Легендарный статус в экосистеме STORM SOFT' }
];

function computeRankAndLevelFromStats(st = {}) {
  const formulaXp = Math.round(
    (Number(st.totalWatchedHours || 0) * 25) +
    (Number(st.completedCount || 0) * 40) +
    (Number(st.watchingCount || 0) * 20) +
    (Number(st.bookmarksCount || 0) * 15) +
    (Number(st.favoritesCount || 0) * 20) +
    (Number(st.customListsCount || 0) * 50) +
    (Number(st.unlockedAchievementsCount || 0) * 35) +
    50
  );
  const minXpForSavedLevel = STORM_PROFILE_RANKS.find(r => r.level === Number(st.savedLevel || 1))?.minXp || 0;
  const xp = Math.max(formulaXp, Number(st.savedXp || 0), minXpForSavedLevel);

  let currentRank = STORM_PROFILE_RANKS[0];
  let nextRank = STORM_PROFILE_RANKS[1];
  for (let i = 0; i < STORM_PROFILE_RANKS.length; i++) {
    if (xp >= STORM_PROFILE_RANKS[i].minXp) {
      currentRank = STORM_PROFILE_RANKS[i];
      nextRank = STORM_PROFILE_RANKS[i + 1] || null;
    }
  }
  try {
    const prevXp = parseInt(localStorage.getItem('storm_user_xp') || '0', 10) || 0;
    const prevLvl = parseInt(localStorage.getItem('storm_user_level') || '1', 10) || 1;
    if (xp > prevXp) localStorage.setItem('storm_user_xp', String(xp));
    if (currentRank.level > prevLvl) localStorage.setItem('storm_user_level', String(currentRank.level));
  } catch (_) { /* storm-monolith handled */ void _; }

  return { xp, level: currentRank.level, currentRank, nextRank };
}

function updateProfileRankUI(st = {}) {
  const { xp, currentRank, nextRank } = computeRankAndLevelFromStats(st);

  const iconEl = document.getElementById('profile-rank-icon');
  const nameEl = document.getElementById('profile-rank-name');
  const subEl = document.getElementById('profile-rank-sub');
  const levelEl = document.getElementById('profile-level-pill');
  const xpEl = document.getElementById('profile-xp-pill');
  const fillEl = document.getElementById('profile-xp-bar-fill');
  const hintEl = document.getElementById('profile-xp-hint');

  if (iconEl) iconEl.innerHTML = _ico(currentRank.icon, 22);
  if (nameEl) nameEl.textContent = currentRank.name;
  if (subEl) subEl.textContent = currentRank.sub;
  if (levelEl) levelEl.textContent = `Уровень ${currentRank.level}`;
  if (xpEl) xpEl.textContent = `${xp} XP`;

  if (nextRank) {
    const span = nextRank.minXp - currentRank.minXp;
    const progress = Math.min(100, Math.max(8, Math.round(((xp - currentRank.minXp) / span) * 100)));
    if (fillEl) fillEl.style.width = `${progress}%`;
    if (hintEl) hintEl.textContent = `До ранга «${nextRank.name}»: ещё ${Math.max(0, nextRank.minXp - xp)} XP`;
  } else {
    if (fillEl) fillEl.style.width = '100%';
    if (hintEl) hintEl.textContent = 'Достигнут максимальный легендарный ранг экосистемы!';
  }
}

let lastActiveBeforeProfileModal = null;
let lastActiveBeforeAuthModal = null;

export function closeProfileModal(options = {}) {
  if (typeof window !== 'undefined' && typeof window.unregisterEscapeHandler === 'function') {
    window.unregisterEscapeHandler('profile-modal');
  }
  const modal = document.getElementById('profile-modal');
  if (modal) modal.classList.remove('is-open');
  if (!document.querySelector('.storm-modal-backdrop.is-open')) {
    document.body.classList.remove('modal-open');
  }
  const target = lastActiveBeforeProfileModal;
  lastActiveBeforeProfileModal = null;
  if (!options.skipFocusRestore && target && target.isConnected && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

export function closeAuthModal(options = {}) {
  if (typeof window !== 'undefined' && typeof window.unregisterEscapeHandler === 'function') {
    window.unregisterEscapeHandler('auth-modal');
  }
  stopTvDeviceCodeSession();
  const modal = document.getElementById('auth-modal');
  if (modal) modal.classList.remove('is-open');
  if (!document.querySelector('.storm-modal-backdrop.is-open')) {
    document.body.classList.remove('modal-open');
  }
  const target = lastActiveBeforeAuthModal;
  lastActiveBeforeAuthModal = null;
  if (!options.skipFocusRestore && target && target.isConnected && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

export function registerAuthModalOpen(triggerEl = null) {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  if (!modal.classList.contains('is-open')) {
    lastActiveBeforeAuthModal = (triggerEl instanceof HTMLElement)
      ? triggerEl
      : (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  }
  modal.classList.add('is-open');
  if (typeof window !== 'undefined' && typeof window.registerEscapeHandler === 'function') {
    window.registerEscapeHandler('auth-modal', () => {
      const m = document.getElementById('auth-modal');
      if (!m || !m.classList.contains('is-open')) return false;
      closeAuthModal();
      return true;
    });
  }
}

if (typeof window !== 'undefined') {
  window.closeProfileModal = closeProfileModal;
  window.closeAuthModal = closeAuthModal;
}

let _profileHydratedListenerBound = false;

function updateProfileStatsDOM(rawServerStats = {}) {
  const setStat = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val !== undefined && val !== null ? val : 0;
  };
  const st = computeLocalAndMergedProfileStats(rawServerStats);
  setStat('profile-stat-hours', st.totalWatchedHours);
  setStat('profile-stat-watching', st.watchingCount);
  setStat('profile-stat-planned', st.plannedCount);
  setStat('profile-stat-completed', st.completedCount);
  setStat('profile-stat-favorites', st.favoritesCount);
  setStat('profile-stat-onhold', st.onHoldCount);
  setStat('profile-stat-dropped', st.droppedCount);
  setStat('profile-stat-wontwatch', st.wontWatchCount);
  setStat('profile-stat-bookmarks', st.bookmarksCount);
  setStat('profile-stat-lists', st.customListsCount);
  updateProfileRankUI(st);
}

function ensureProfileHydratedListener() {
  if (_profileHydratedListenerBound || typeof window === 'undefined') return;
  _profileHydratedListenerBound = true;
  window.addEventListener('storm:db-hydrated', (ev) => {
    const modal = document.getElementById('profile-modal');
    if (modal && modal.classList.contains('is-open')) {
      const freshStats = ev?.detail?.stats || window.__STORM_BOOTSTRAP_DATA__?.stats || currentUser?.stats || {};
      if (freshStats && currentUser) {
        currentUser.stats = freshStats;
      }
      updateProfileStatsDOM(freshStats);
    }
  });
}

export function openProfileModal() {
  const modal = document.getElementById('profile-modal');
  if (!modal) return;
  ensureProfileHydratedListener();
  if (!modal.classList.contains('is-open') && document.activeElement instanceof HTMLElement) {
    lastActiveBeforeProfileModal = document.activeElement;
  }

  const savedGuestAvatar = localStorage.getItem('storm_guest_avatar') || '';
  const currentAvatar = (currentUser && currentUser.avatar)
    ? currentUser.avatar
    : (savedGuestAvatar || FAMILY_AVATAR_PRESETS[0]?.icon || 'assets/avatar_default.svg');
  const currentAura = localStorage.getItem('storm_profile_avatar_bg') || FAMILY_BG_GRADIENTS[0].bg;
  const avatarEl = document.getElementById('profile-avatar');
  if (avatarEl) {
    avatarEl.src = currentAvatar;
    avatarEl.style.background = currentAura;
    avatarEl.style.padding = '3px';
    avatarEl.style.boxShadow = '0 0 18px rgba(0, 210, 255, 0.35)';
    avatarEl.onerror = () => {
      if (!avatarEl.src.endsWith('assets/avatar_default.svg')) {
        avatarEl.src = 'assets/avatar_default.svg';
      }
    };
  }
  const livePreviewEl = document.getElementById('edit-avatar-live-preview');
  if (livePreviewEl) {
    livePreviewEl.src = currentAvatar;
    livePreviewEl.onerror = () => {
      if (!livePreviewEl.src.endsWith('assets/avatar_default.svg')) {
        livePreviewEl.src = 'assets/avatar_default.svg';
      }
    };
  }

  const userEl = document.getElementById('profile-username');
  if (userEl) userEl.textContent = currentUser ? currentUser.username : 'Гость (Локальный профиль)';

  const emailEl = document.getElementById('profile-email');
  if (emailEl) emailEl.textContent = currentUser ? currentUser.email : 'Все закладки и история сохраняются на устройстве';

  const savedBio = currentUser?.bio || localStorage.getItem('storm_profile_bio') || 'Ценитель качественного кино и 4K UHD релизов';
  const bioDisplay = document.getElementById('profile-bio-display');
  if (bioDisplay) bioDisplay.textContent = savedBio;

  const dateEl = document.getElementById('profile-date');
  if (dateEl) dateEl.textContent = currentUser ? formatDate(currentUser.created_at) : formatDate(Date.now());

  const initialServerStats = (typeof window !== 'undefined' && window.__STORM_BOOTSTRAP_DATA__?.stats) || currentUser?.stats || {};
  updateProfileStatsDOM(initialServerStats);

  // Всегда синхронизируем свежую статистику с сервера при открытии профиля
  if (currentToken && !currentToken.startsWith('offline_') && !currentToken.startsWith('guest_')) {
    fetch('/api/auth/me', {
      credentials: 'same-origin',
      headers: { 'Authorization': `Bearer ${currentToken}` }
    })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d && d.stats) {
          if (currentUser) {
            currentUser.stats = d.stats;
          }
          updateProfileStatsDOM(d.stats);
        }
      })
      .catch(e => console.warn('Ошибка обновления статистики профиля:', e.message));
  }

  // Язык интерфейса в настройках профиля
  const profileLangSelect = document.getElementById('profile-lang-select');
  if (profileLangSelect) {
    profileLangSelect.value = localStorage.getItem('storm_lang') || 'ru';
    profileLangSelect.onchange = (e) => {
      import('./i18n.js?v=2.1.7').then(m => m.setLanguage(e.target.value));
      showToast('Язык интерфейса обновлён', 'info');
    };
  }

  // Синхронизируем счётчик достижений на вкладке сразу при открытии профиля
  import('./achievements.js?v=2.1.7').then(achMod => {
    achMod.autoSyncAchievementsFromState?.();
  }).catch(() => {});

  // Тема оформления, акцент, шрифт и масштаб в настройках профиля
  import('./theme.js?v=2.1.7').then(themeMod => {
    const currentTheme = themeMod.getTheme ? themeMod.getTheme() : (localStorage.getItem('storm_theme') || 'midnight');
    const currentAccent = themeMod.getAccent ? themeMod.getAccent() : (localStorage.getItem('storm_accent') || 'default');
    const currentFont = themeMod.getFont ? themeMod.getFont() : (localStorage.getItem('storm_font') || 'Century Gothic');
    const currentScale = themeMod.getUiScale ? themeMod.getUiScale() : (localStorage.getItem('storm_ui_scale') || '1');

    themeMod.syncThemeControlsUI?.(currentTheme);
    themeMod.syncAccentControlsUI?.(currentAccent);

    const profileThemeSelect = document.getElementById('profile-theme-select');
    if (profileThemeSelect) {
      profileThemeSelect.value = currentTheme;
      profileThemeSelect.onchange = (e) => {
        const val = e.target.value;
        themeMod.setTheme(val, { fromUser: true });
        showToast(`Тема оформления: ${val}`, 'info');
      };
    }

    const profileAccentSelect = document.getElementById('profile-accent-select');
    if (profileAccentSelect) {
      profileAccentSelect.value = currentAccent;
      profileAccentSelect.onchange = (e) => {
        const val = e.target.value;
        themeMod.setAccent(val, { fromUser: true });
        showToast('Акцентный цвет обновлён', 'info');
      };
    }

    // #profile-font-select и #profile-scale-select обрабатываются централизованно в app.js (без дублирования onchange)
    const profileFontSelect = document.getElementById('profile-font-select');
    if (profileFontSelect && profileFontSelect.value !== currentFont) {
      profileFontSelect.value = currentFont;
    }

    const profileScaleSelect = document.getElementById('profile-scale-select');
    if (profileScaleSelect && profileScaleSelect.value !== String(currentScale)) {
      profileScaleSelect.value = String(currentScale);
    }
  }).catch(() => {});

  // Настройки плеера по умолчанию, AdShield, CleanView, Smart Skip и Ambilight
  bindAndSyncPlayerSettingsControls();

  // Настройки безопасности: Детский безопасный режим и история
  const kidModeToggle = document.getElementById('profile-security-kid-toggle');
  if (kidModeToggle) {
    const activeFam = getActiveProfile();
    kidModeToggle.checked = Boolean(activeFam?.isKid || localStorage.getItem('storm_kid_safe_mode') === 'true');
    kidModeToggle.onchange = (e) => {
      const isKid = e.target.checked;
      localStorage.setItem('storm_kid_safe_mode', isKid ? 'true' : 'false');
      const prof = getActiveProfile();
      if (prof) {
        prof.isKid = isKid;
        saveFamilyProfiles([...familyProfiles]);
      }
      updateFamilyHeaderUI();
      if (typeof window.stormRefreshCatalog === 'function') window.stormRefreshCatalog();
      showToast(isKid ? 'Детский безопасный режим (Фильтр 18+) включён' : 'Детский режим отключён', 'info');
    };
  }

  const historyToggle = document.getElementById('profile-security-history-toggle');
  if (historyToggle) {
    historyToggle.checked = localStorage.getItem('storm_save_history') !== 'false';
    historyToggle.onchange = (e) => {
      localStorage.setItem('storm_save_history', e.target.checked ? 'true' : 'false');
      showToast(e.target.checked ? 'Сохранение истории просмотров включено' : 'История просмотров приостановлена', 'info');
    };
  }

  // Заполняем форму редактирования профиля
  const inputUser = document.getElementById('edit-profile-username');
  if (inputUser) inputUser.value = currentUser ? currentUser.username : '';

  const inputEmail = document.getElementById('edit-profile-email');
  if (inputEmail) inputEmail.value = currentUser ? currentUser.email : '';

  const inputAvatar = document.getElementById('edit-avatar-url');
  if (inputAvatar) inputAvatar.value = currentUser?.avatar || '';

  const inputBio = document.getElementById('edit-profile-bio');
  if (inputBio) inputBio.value = savedBio;

  // Рендерим пресеты аватарок
  renderAvatarPresets(currentUser?.avatar || '');

  // Кнопка выхода / входа и быстрой регистрации внизу модалки
  const logoutBtn = document.getElementById('profile-logout-btn');
  const regSwitchBtn = document.getElementById('profile-register-switch-btn');
  if (regSwitchBtn) {
    regSwitchBtn.innerHTML = `${_ico('sparkle', 14)}<span>${currentUser ? 'Новый аккаунт / Сменить профиль' : 'Создать аккаунт (Регистрация)'}</span>`;
    regSwitchBtn.onclick = () => {
      closeProfileModal({ skipFocusRestore: true });
      if (typeof window.openStormAuthModal === 'function') {
        window.openStormAuthModal('register');
      } else {
        registerAuthModalOpen();
        document.getElementById('switch-to-register')?.click();
      }
    };
  }
  if (logoutBtn) {
    if (currentUser) {
      logoutBtn.textContent = t('auth_logout') || 'Выйти из аккаунта';
      logoutBtn.className = 'storm-btn storm-btn-danger';
      logoutBtn.onclick = async () => {
        await logout();
        closeProfileModal();
      };
    } else {
      logoutBtn.textContent = 'Войти в аккаунт';
      logoutBtn.className = 'storm-btn storm-btn-primary';
      logoutBtn.onclick = () => {
        closeProfileModal({ skipFocusRestore: true });
        if (typeof window.openStormAuthModal === 'function') {
          window.openStormAuthModal('login');
        } else {
          registerAuthModalOpen();
        }
      };
    }
  }

  const addAccBtn = document.getElementById('profile-add-account-btn');
  if (addAccBtn) {
    addAccBtn.onclick = () => {
      closeProfileModal({ skipFocusRestore: true });
      if (typeof window.openStormAuthModal === 'function') {
        window.openStormAuthModal('login');
      } else {
        registerAuthModalOpen();
      }
    };
  }
  const switcherCard = document.getElementById('profile-account-switcher-card');
  if (!isRealAuthenticatedAccount()) {
    if (switcherCard) switcherCard.style.display = 'none';
  } else {
    if (switcherCard) switcherCard.style.display = 'block';
    fetchSavedAccounts().catch(() => {});
    loadProfileRecoveryConfigUI().catch(() => {});
  }

  // Сбрасываем активную вкладку на 'overview'
  switchProfileTab('overview');

  modal.classList.add('is-open');
  if (typeof window !== 'undefined' && typeof window.registerEscapeHandler === 'function') {
    window.registerEscapeHandler('profile-modal', () => {
      const m = document.getElementById('profile-modal');
      if (!m || !m.classList.contains('is-open')) return false;
      closeProfileModal();
      return true;
    });
  }
}

function renderAvatarPresets(selectedUrl) {
  const container = document.getElementById('avatar-presets-container');
  if (!container) return;

  let catBar = document.getElementById('profile-avatar-cat-bar');
  if (!catBar && container.parentElement) {
    catBar = document.createElement('div');
    catBar.id = 'profile-avatar-cat-bar';
    catBar.className = 'hyp-option-grid';
    catBar.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 6px; margin-bottom: 10px;';
    container.parentElement.insertBefore(catBar, container);
  }
  if (catBar) {
    const cats = ['Все', 'Киберпанк', 'Аниме и Фэнтези', 'Космос', 'Кино и Игры', 'Тотемы', 'Семья и Уют'];
    const activePillCss = 'background: color-mix(in srgb, var(--accent) 16%, var(--hyp-surf)); border: 1.5px solid var(--accent); color: var(--hyp-fg, var(--text-primary)); font-weight: 800;';
    catBar.innerHTML = cats.map((cat, idx) => `
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm profile-avatar-cat-pill ${idx === 0 ? 'active' : ''}" data-cat="${cat}" style="font-size: 11px; padding: 4px 10px; border-radius: 6px; justify-content: center; ${idx === 0 ? activePillCss : ''}">${cat === 'Все' ? 'Все (60)' : cat}</button>
    `).join('');
    catBar.querySelectorAll('.profile-avatar-cat-pill').forEach(btn => {
      btn.onclick = () => {
        catBar.querySelectorAll('.profile-avatar-cat-pill').forEach(b => {
          b.classList.remove('active');
          b.style.background = '';
          b.style.border = '';
          b.style.color = '';
          b.style.fontWeight = '';
        });
        btn.classList.add('active');
        btn.style.background = 'color-mix(in srgb, var(--accent) 16%, var(--hyp-surf))';
        btn.style.border = '1.5px solid var(--accent)';
        btn.style.color = 'var(--hyp-fg, var(--text-primary))';
        btn.style.fontWeight = '800';
        const c = btn.dataset.cat;
        container.querySelectorAll('.avatar-preset-item').forEach(el => {
          el.style.display = (c === 'Все' || el.dataset.cat === c) ? 'flex' : 'none';
        });
      };
    });
  }

  container.innerHTML = AVATAR_PRESETS.map(preset => `
    <div class="avatar-preset-item ${selectedUrl === preset.url ? 'selected' : ''}" data-cat="${preset.cat || ''}" data-bg="${preset.bg || ''}" data-url="${preset.url}" title="${preset.name} (${preset.cat || ''})" style="background: ${preset.bg || 'var(--hyp-surf-2, var(--bg-secondary))'}; padding: 2px; border-radius: 8px;">
      <img src="${preset.url}" alt="${preset.name}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 6px;">
    </div>
  `).join('');

  container.querySelectorAll('.avatar-preset-item').forEach(item => {
    item.addEventListener('click', () => {
      container.querySelectorAll('.avatar-preset-item').forEach(el => el.classList.remove('selected'));
      item.classList.add('selected');
      const url = item.dataset.url;
      if (!isRealAuthenticatedAccount()) {
        localStorage.setItem('storm_guest_avatar', url);
      }
      const input = document.getElementById('edit-avatar-url');
      if (input) input.value = url;
      const profileAvatar = document.getElementById('profile-avatar');
      if (profileAvatar) profileAvatar.src = url;
      const livePreview = document.getElementById('edit-avatar-live-preview');
      if (livePreview) livePreview.src = url;
    });
  });

  const auraContainer = document.getElementById('profile-aura-presets-container');
  if (auraContainer) {
    const currentAura = localStorage.getItem('storm_profile_avatar_bg') || FAMILY_BG_GRADIENTS[0].bg;
    auraContainer.innerHTML = FAMILY_BG_GRADIENTS.map(g => `
      <button type="button" class="family-bg-swatch ${g.bg === currentAura ? 'selected' : ''}" data-bg="${g.bg}" title="${g.label}" style="background: ${g.bg}; width: 34px; height: 34px; border-radius: 6px; border: 2px solid ${g.bg === currentAura ? 'var(--accent)' : 'var(--hyp-border, var(--border-subtle))'}; cursor: pointer;"></button>
    `).join('');
    auraContainer.querySelectorAll('.family-bg-swatch').forEach(sw => {
      sw.onclick = () => {
        const bg = sw.dataset.bg;
        localStorage.setItem('storm_profile_avatar_bg', bg);
        auraContainer.querySelectorAll('.family-bg-swatch').forEach(s => {
          s.classList.remove('selected');
          s.style.borderColor = 'var(--hyp-border, var(--border-subtle))';
        });
        sw.classList.add('selected');
        sw.style.borderColor = 'var(--accent)';
        const profileAvatar = document.getElementById('profile-avatar');
        if (profileAvatar) {
          profileAvatar.style.background = bg;
          profileAvatar.style.padding = '3px';
        }
        const livePreview = document.getElementById('edit-avatar-live-preview');
        if (livePreview) {
          livePreview.style.background = bg;
          livePreview.style.padding = '3px';
        }
        showToast('Цветовая аура аватара обновлена', 'info');
      };
    });
  }
}

export function switchProfileTab(tabName) {
  document.querySelectorAll('.profile-tab-link').forEach(link => {
    link.classList.toggle('active', link.dataset.ptab === tabName);
  });

  const overview = document.getElementById('ptab-content-overview');
  const achievements = document.getElementById('ptab-content-achievements');
  const edit = document.getElementById('ptab-content-edit');
  const security = document.getElementById('ptab-content-security');

  if (overview) overview.style.display = tabName === 'overview' ? 'block' : 'none';
  if (edit) edit.style.display = tabName === 'edit' ? 'block' : 'none';
  if (security) security.style.display = tabName === 'security' ? 'block' : 'none';

  if (achievements) {
    achievements.style.display = tabName === 'achievements' ? 'block' : 'none';
    if (tabName === 'achievements') {
      import('./achievements.js?v=2.1.7').then(m => m.renderProfileAchievements(achievements));
    }
  }
}

let _isDispatchingPlayerSetting = false;

export function bindAndSyncPlayerSettingsControls() {
  if (typeof document === 'undefined') return;
  try {
    if (!localStorage.getItem('storm_default_player_v42_migrated')) {
      localStorage.setItem('storm_default_player', 'lift_adfree');
      localStorage.setItem('storm_default_player_v42_migrated', '1');
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const dispatchSettingChanged = (key, value) => {
    if (typeof window === 'undefined' || _isDispatchingPlayerSetting) return;
    _isDispatchingPlayerSetting = true;
    try {
      window.dispatchEvent(new CustomEvent('storm:setting-changed', {
        detail: { key, value }
      }));
    } finally {
      _isDispatchingPlayerSetting = false;
    }
  };

  const defaultPlayerSelect = document.getElementById('profile-default-player-select');
  if (defaultPlayerSelect) {
    const savedDefaultPlayer = localStorage.getItem('storm_default_player') || 'lift_adfree';
    if (defaultPlayerSelect.value !== savedDefaultPlayer) {
      defaultPlayerSelect.value = savedDefaultPlayer;
    }
    if (defaultPlayerSelect.dataset.stormPlayerSettingBound !== '1') {
      defaultPlayerSelect.dataset.stormPlayerSettingBound = '1';
      defaultPlayerSelect.addEventListener('change', (e) => {
        const val = e.target.value || 'lift_adfree';
        localStorage.setItem('storm_default_player', val);
        localStorage.setItem('storm_default_player_v42_migrated', '1');
        import('./player.js?v=2.1.7').then(m => {
          if (m.setPreferredDefaultPlayerId) m.setPreferredDefaultPlayerId(val);
        }).catch(() => {});
        dispatchSettingChanged('default_player', val);
        const selectedOptionText = defaultPlayerSelect.options[defaultPlayerSelect.selectedIndex]?.text || val;
        showToast(`Плеер по умолчанию: ${selectedOptionText}`, 'success');
      });
    }
  }

  const adblockToggle = document.getElementById('profile-adblock-toggle');
  if (adblockToggle) {
    adblockToggle.checked = localStorage.getItem('storm_adblock_enabled') !== 'false';
    if (adblockToggle.dataset.stormPlayerSettingBound !== '1') {
      adblockToggle.dataset.stormPlayerSettingBound = '1';
      adblockToggle.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        localStorage.setItem('storm_adblock_enabled', enabled ? 'true' : 'false');
        import('./player.js?v=2.1.7').then(m => {
          if (m.setAdblockEnabled) m.setAdblockEnabled(enabled);
        }).catch(() => {});
        import('./ad-shield.js?v=2.1.7').then(m => {
          if (m.setAdShieldEnabled) m.setAdShieldEnabled(enabled);
        }).catch(() => {});
        dispatchSettingChanged('adblock', enabled);
        showToast(enabled ? 'Защита от рекламы AdShield включена' : 'Блокировка рекламы отключена', 'info');
      });
    }
  }

  const cleanviewToggle = document.getElementById('profile-cleanview-toggle');
  if (cleanviewToggle) {
    try {
      const rawClean = localStorage.getItem('storm_cleanview_settings');
      const parsedClean = rawClean ? JSON.parse(rawClean) : {};
      cleanviewToggle.checked = Boolean(parsedClean.watermarkMaskEnabled);
    } catch (_) {
      cleanviewToggle.checked = false;
    }
    if (cleanviewToggle.dataset.stormPlayerSettingBound !== '1') {
      cleanviewToggle.dataset.stormPlayerSettingBound = '1';
      cleanviewToggle.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        try {
          const raw = localStorage.getItem('storm_cleanview_settings');
          const parsed = raw ? JSON.parse(raw) : {};
          parsed.watermarkMaskEnabled = enabled;
          localStorage.setItem('storm_cleanview_settings', JSON.stringify(parsed));
        } catch (_) { /* storm-monolith handled */ void _; }
        import('./ad-shield.js?v=2.1.7').then(m => {
          if (m.setCleanViewMaskEnabled) m.setCleanViewMaskEnabled(enabled);
        }).catch(() => {});
        dispatchSettingChanged('cleanview', enabled);
        showToast(enabled ? 'Маскирование водяных знаков CleanView включено' : 'Маска водяных знаков выключена', 'info');
      });
    }
  }

  const autoskipToggle = document.getElementById('profile-autoskip-toggle');
  if (autoskipToggle) {
    autoskipToggle.checked = localStorage.getItem('storm_autoskip_intro') !== 'false';
    if (autoskipToggle.dataset.stormPlayerSettingBound !== '1') {
      autoskipToggle.dataset.stormPlayerSettingBound = '1';
      autoskipToggle.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        localStorage.setItem('storm_autoskip_intro', enabled ? 'true' : 'false');
        import('./smart-skip.js?v=2.1.7').then(m => {
          if (m.setAutoSkipIntroEnabled) m.setAutoSkipIntroEnabled(enabled);
        }).catch(() => {});
        dispatchSettingChanged('autoskip', enabled);
        showToast(enabled ? 'Автопропуск заставок и титров включен' : 'Автопропуск заставок выключен', 'info');
      });
    }
  }

  const autonextToggle = document.getElementById('profile-autonext-toggle');
  if (autonextToggle) {
    autonextToggle.checked = localStorage.getItem('storm_autonext_enabled') !== 'false';
    if (autonextToggle.dataset.stormPlayerSettingBound !== '1') {
      autonextToggle.dataset.stormPlayerSettingBound = '1';
      autonextToggle.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        localStorage.setItem('storm_autonext_enabled', enabled ? 'true' : 'false');
        import('./player.js?v=2.1.7').then(m => {
          if (m.setAutoNextEnabled) m.setAutoNextEnabled(enabled);
        }).catch(() => {});
        dispatchSettingChanged('autonext', enabled);
        showToast(enabled ? 'Автопереключение серий и резервный плеер включены' : 'Автопереключение серий выключено', 'info');
      });
    }
  }

  const ambilightToggle = document.getElementById('profile-ambilight-toggle');
  if (ambilightToggle) {
    ambilightToggle.checked = localStorage.getItem('storm_ambilight') !== 'false';
    if (ambilightToggle.dataset.stormPlayerSettingBound !== '1') {
      ambilightToggle.dataset.stormPlayerSettingBound = '1';
      ambilightToggle.addEventListener('change', (e) => {
        const enabled = e.target.checked;
        localStorage.setItem('storm_ambilight', enabled ? 'true' : 'false');
        const ambiAura = document.getElementById('player-ambilight-aura');
        if (ambiAura) {
          ambiAura.classList.toggle('active', enabled);
          ambiAura.style.opacity = enabled ? '0.85' : '0';
        }
        import('./player.js?v=2.1.7').then(m => {
          if (m.setAmbilightEnabled) m.setAmbilightEnabled(enabled);
        }).catch(() => {});
        if (enabled) {
          import('./achievements.js?v=2.1.7').then(m => m.trackClientAction?.('use_ambilight')).catch(() => {});
        }
        dispatchSettingChanged('ambilight', enabled);
        showToast(enabled ? 'Подсветка Ambilight включена' : 'Подсветка Ambilight выключена', 'info');
      });
    }
  }

  if (typeof window !== 'undefined' && !window.__STORM_PLAYER_SETTINGS_SYNC_BOUND__) {
    window.__STORM_PLAYER_SETTINGS_SYNC_BOUND__ = true;
    window.addEventListener('storm:setting-changed', (ev) => {
      if (_isDispatchingPlayerSetting || !ev || !ev.detail) return;
      const { key, value } = ev.detail;
      if (key === 'adblock') {
        const el = document.getElementById('profile-adblock-toggle');
        if (el) el.checked = Boolean(value);
      } else if (key === 'cleanview') {
        const el = document.getElementById('profile-cleanview-toggle');
        if (el) el.checked = Boolean(value);
      } else if (key === 'autoskip') {
        const el = document.getElementById('profile-autoskip-toggle');
        if (el) el.checked = Boolean(value);
      } else if (key === 'autonext') {
        const el = document.getElementById('profile-autonext-toggle');
        if (el) el.checked = Boolean(value);
      } else if (key === 'ambilight') {
        const el = document.getElementById('profile-ambilight-toggle');
        if (el) el.checked = Boolean(value);
      } else if (key === 'default_player') {
        const el = document.getElementById('profile-default-player-select');
        if (el && value) el.value = String(value);
      }
    });
  }
}

export function initProfileHandlers() {
  bindAndSyncPlayerSettingsControls();
  // Переключение вкладок модалки профиля
  document.querySelectorAll('.profile-tab-link').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.ptab;
      switchProfileTab(tab);
    });
  });

  // Быстрые переходы внутри карточки героя профиля
  const avatarQuickEdit = document.getElementById('profile-avatar-quick-edit');
  if (avatarQuickEdit) avatarQuickEdit.addEventListener('click', () => switchProfileTab('edit'));

  const jumpEditBtn = document.getElementById('profile-jump-edit-btn');
  if (jumpEditBtn) jumpEditBtn.addEventListener('click', () => switchProfileTab('edit'));

  const jumpAchBtn = document.getElementById('profile-jump-achievements-btn');
  if (jumpAchBtn) jumpAchBtn.addEventListener('click', () => switchProfileTab('achievements'));

  // Интерактивные 3D-карточки статистики -> переход сразу к списку
  document.querySelectorAll('.profile-interactive-stat-card[data-stat-target]').forEach(card => {
    card.addEventListener('click', () => {
      const target = card.getAttribute('data-stat-target');
      closeProfileModal({ skipFocusRestore: true });

      if (target === 'continue') {
        if (typeof window.switchTab === 'function') window.switchTab('continue');
      } else if (target === 'lists') {
        if (typeof window.switchTab === 'function') window.switchTab('bookmarks', { subTab: 'lists' });
        showToast('Открыты ваши коллекции', 'info');
      } else if (target) {
        if (typeof window.switchTab === 'function') window.switchTab('bookmarks', { subTab: target });
      }
    });
  });

  // Быстрый центр сервисов в профиле
  const bindProfileHub = (btnId, headerBtnId) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', () => {
      closeProfileModal({ skipFocusRestore: true });
      const targetBtn = document.getElementById(headerBtnId);
      if (targetBtn) targetBtn.click();
    });
  };
  bindProfileHub('profile-hub-recommender', 'header-recommender-btn');
  bindProfileHub('profile-hub-calendar', 'header-calendar-btn');
  bindProfileHub('profile-hub-rooms', 'header-rooms-btn');
  bindProfileHub('profile-hub-sync', 'header-sync-btn');

  // Экспорт и импорт базы JSON во вкладке Безопасность
  const exportJsonBtn = document.getElementById('profile-export-json-btn');
  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      try {
        const payload = {
          app: 'STORM MULTIMEDIA',
          version: '1.1.2',
          exportedAt: new Date().toISOString(),
          bookmarks: JSON.parse(localStorage.getItem('storm_local_bookmarks') || '{}'),
          customLists: JSON.parse(localStorage.getItem('storm_custom_lists') || '[]'),
          continueWatching: JSON.parse(localStorage.getItem('storm_continue_watching') || '[]'),
          theme: localStorage.getItem('storm_theme') || 'midnight',
          accent: localStorage.getItem('storm_accent') || 'default',
          defaultPlayer: localStorage.getItem('storm_default_player') || 'lift_adfree',
          bio: localStorage.getItem('storm_profile_bio') || ''
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const dateStr = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `STORM_MULTIMEDIA_Backup_${dateStr}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        import('./achievements.js?v=2.1.7').then(m => m.trackClientAction?.('sync_data')).catch(() => {});
        showToast('Резервная копия базы успешно сохранена!', 'success');
      } catch (err) {
        showToast('Ошибка экспорта базы: ' + err.message, 'error');
      }
    });
  }

  const importJsonInput = document.getElementById('profile-import-json-input');
  if (importJsonInput) {
    importJsonInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const data = JSON.parse(String(evt.target?.result || '{}'));
          if (data.bookmarks && typeof data.bookmarks === 'object') {
            localStorage.setItem('storm_local_bookmarks', JSON.stringify(data.bookmarks));
          }
          if (Array.isArray(data.customLists)) {
            localStorage.setItem('storm_custom_lists', JSON.stringify(data.customLists));
          }
          if (Array.isArray(data.continueWatching)) {
            localStorage.setItem('storm_continue_watching', JSON.stringify(data.continueWatching));
          }
          if (data.bio) localStorage.setItem('storm_profile_bio', data.bio);
          showToast('Резервная копия успешно импортирована!', 'success');
          openProfileModal();
          if (typeof window.stormRefreshCatalog === 'function') window.stormRefreshCatalog();
        } catch (err) {
          showToast('Некорректный файл резервной копии JSON', 'error');
        }
      };
      reader.readAsText(file);
      importJsonInput.value = '';
    });
  }

  const clearCacheBtn = document.getElementById('profile-clear-cache-btn');
  if (clearCacheBtn) {
    clearCacheBtn.addEventListener('click', () => {
      const drawerClearBtn = document.getElementById('mobile-drawer-clear-cache-btn');
      if (drawerClearBtn) {
        drawerClearBtn.click();
      } else {
        showToast('Кэш метаданных и постеров очищен!', 'success');
      }
    });
  }

  // Генерация случайного аватара из встроенных локальных SVG-пресетов
  const randomBtn = document.getElementById('random-avatar-btn');
  if (randomBtn) {
    randomBtn.addEventListener('click', () => {
      const pick = AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)];
      const url = pick ? pick.url : 'assets/avatar_default.svg';
      const input = document.getElementById('edit-avatar-url');
      if (input) input.value = url;
      const profileAvatar = document.getElementById('profile-avatar');
      if (profileAvatar) profileAvatar.src = url;
      const livePreview = document.getElementById('edit-avatar-live-preview');
      if (livePreview) livePreview.src = url;
      document.querySelectorAll('.avatar-preset-item').forEach(el => {
        el.classList.toggle('selected', el.dataset.url === url);
      });
      showToast('Выбран новый уникальный локальный аватар!', 'info');
    });
  }

  // Загрузка аватарки из локального файла
  const fileInput = document.getElementById('avatar-file-input');
  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        showToast('Пожалуйста, выберите файл изображения', 'error');
        return;
      }

      if (file.size > 2 * 1024 * 1024) {
        showToast('Размер файла не должен превышать 2 МБ', 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = (evt) => {
        const dataUrl = evt.target.result;
        const input = document.getElementById('edit-avatar-url');
        if (input) input.value = dataUrl;
        const profileAvatar = document.getElementById('profile-avatar');
        if (profileAvatar) profileAvatar.src = dataUrl;
        const livePreview = document.getElementById('edit-avatar-live-preview');
        if (livePreview) livePreview.src = dataUrl;
        document.querySelectorAll('.avatar-preset-item').forEach(el => el.classList.remove('selected'));
        showToast('Изображение загружено!', 'success');
      };
      reader.readAsDataURL(file);
    });
  }

  // Превью при вводе прямой ссылки
  const avatarUrlInput = document.getElementById('edit-avatar-url');
  if (avatarUrlInput) {
    avatarUrlInput.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (val) {
        const profileAvatar = document.getElementById('profile-avatar');
        if (profileAvatar) profileAvatar.src = val;
        const livePreview = document.getElementById('edit-avatar-live-preview');
        if (livePreview) livePreview.src = val;
      }
    });
  }

  // Форма сохранения профиля
  const editProfileForm = document.getElementById('edit-profile-form');
  if (editProfileForm) {
    editProfileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('edit-profile-username').value.trim();
      const email = document.getElementById('edit-profile-email').value.trim();
      const avatar = document.getElementById('edit-avatar-url').value.trim();
      const bio = document.getElementById('edit-profile-bio')?.value.trim() || '';

      if (!username || !email) {
        showToast('Имя пользователя и email обязательны', 'error');
        return;
      }

      try {
        await updateProfile(username, email, avatar, bio);
        const bioDisplay = document.getElementById('profile-bio-display');
        if (bioDisplay && bio) bioDisplay.textContent = bio;
        const userEl = document.getElementById('profile-username');
        if (userEl) userEl.textContent = username;
        const emailEl = document.getElementById('profile-email');
        if (emailEl) emailEl.textContent = email;
        switchProfileTab('overview');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // Форма смены пароля
  const changePasswordForm = document.getElementById('change-password-form');
  if (changePasswordForm) {
    changePasswordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const oldPass = document.getElementById('old-password').value;
      const newPass = document.getElementById('new-password').value;
      const confirmPass = document.getElementById('confirm-password').value;

      if (!oldPass || !newPass) {
        showToast('Заполните все поля паролей', 'error');
        return;
      }

      if (newPass.length < 6) {
        showToast('Новый пароль должен содержать минимум 6 символов', 'error');
        return;
      }

      if (newPass !== confirmPass) {
        showToast('Новые пароли не совпадают', 'error');
        return;
      }

      try {
        const changed = await changePassword(oldPass, newPass);
        if (changed) {
          changePasswordForm.reset();
          switchProfileTab('overview');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // Привязка ТВ-устройства по коду (Device Code Verification)
  const verifyTvForm = document.getElementById('verify-tv-device-form');
  if (verifyTvForm) {
    verifyTvForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const codeInput = document.getElementById('tv-device-code-input');
      const rawCode = (codeInput?.value || '').trim().toUpperCase();
      if (!rawCode) {
        showToast('Пожалуйста, введите 6-значный ТВ-код', 'error');
        return;
      }
      try {
        const token = getToken();
        const res = await fetch('/api/auth/device/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ code: rawCode })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Не удалось привязать ТВ-устройство');
        showToast('ТВ-устройство успешно авторизовано!', 'success');
        if (codeInput) codeInput.value = '';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}

// ==========================================
// МНОГОПРОФИЛЬНОСТЬ И СЕМЕЙНЫЙ АККАУНТ
// ==========================================

export const FAMILY_BG_GRADIENTS = [
  { id: 'gold', label: 'Золото короны', bg: 'linear-gradient(135deg, #f59e0b, #d97706)' },
  { id: 'cyan', label: 'Кибер-циан', bg: 'linear-gradient(135deg, #00d2ff, #0072ff)' },
  { id: 'emerald', label: 'Изумрудный лес', bg: 'linear-gradient(135deg, #10b981, #059669)' },
  { id: 'neon', label: 'Неон Найт-Сити', bg: 'linear-gradient(135deg, #ff007f, #a855f7)' },
  { id: 'amethyst', label: 'Аметистовая ночь', bg: 'linear-gradient(135deg, #8b5cf6, #4c1d95)' },
  { id: 'ruby', label: 'Огненный рубин', bg: 'linear-gradient(135deg, #ef4444, #991b1b)' },
  { id: 'matrix', label: 'Матричный код', bg: 'linear-gradient(135deg, #00ff66, #065f46)' },
  { id: 'slate', label: 'Имперский титан', bg: 'linear-gradient(135deg, #475569, #0f172a)' },
  // +12 новых цветовых аур (всего 20)
  { id: 'cyber_ice', label: 'Арктический неон', bg: 'linear-gradient(135deg, #00f0ff, #3b82f6, #1d4ed8)' },
  { id: 'sunset_blaze', label: 'Пламя заката', bg: 'linear-gradient(135deg, #ff4e50, #f9d423)' },
  { id: 'aurora_borealis', label: 'Северное сияние', bg: 'linear-gradient(135deg, #00c6ff, #0072ff, #00ff87)' },
  { id: 'sakura_bloom', label: 'Цветение сакуры', bg: 'linear-gradient(135deg, #ff758c, #ff7eb3)' },
  { id: 'quantum_violet', label: 'Квантовый ультрафиолет', bg: 'linear-gradient(135deg, #7f00ff, #e100ff)' },
  { id: 'solar_flare', label: 'Солнечная корона', bg: 'linear-gradient(135deg, #f12711, #f5af19)' },
  { id: 'deep_ocean', label: 'Бездна океана', bg: 'linear-gradient(135deg, #0f2027, #203a43, #2c5364)' },
  { id: 'crimson_velvet', label: 'Кровавый бархат', bg: 'linear-gradient(135deg, #870000, #190a05)' },
  { id: 'toxic_lime', label: 'Кислотный импульс', bg: 'linear-gradient(135deg, #a8ff78, #78ffd6)' },
  { id: 'imperial_gold', label: 'Имперское золото', bg: 'linear-gradient(135deg, #d4af37, #aa7c11, #593e06)' },
  { id: 'cosmic_nebula', label: 'Туманность Андромеды', bg: 'linear-gradient(135deg, #ff0844, #ffb199, #6a11cb)' },
  { id: 'obsidian_rose', label: 'Обсидиановая роза', bg: 'linear-gradient(135deg, #1f1c2c, #928dab, #e94057)' }
];

const THEME_LABELS_MAP = {
  auto: 'Авто (системная)',
  dark: 'Тёмный кибер',
  night: 'Чёрный OLED',
  day: 'Светлая тема',
  midnight: 'Аметистовая ночь',
  matrix: 'Матричный зелёный',
  cyberpunk: 'Неон Найт-Сити',
  fantasy: 'Королевское золото',
  warhammer: 'Имперская готика'
};

const TAB_LABELS_MAP = {
  home: { icon: 'film', label: 'Главная' },
  movies: { icon: 'popcorn', label: 'Фильмы' },
  series: { icon: 'tv', label: 'Сериалы' },
  cartoons: { icon: 'kid', label: 'Мультфильмы' },
  'anime-series': { icon: 'anime', label: 'Аниме' }
};

function renderTabChipHtml(tabKey) {
  const entry = TAB_LABELS_MAP[tabKey] || TAB_LABELS_MAP.home;
  return `${_ico(entry.icon, 12)} <span>${entry.label}</span>`;
}

const DEFAULT_PROFILES = [
  {
    id: 'primary',
    name: 'Основной профиль',
    subtitle: 'Персональный кинозал',
    avatar: FAMILY_AVATAR_PRESETS[0]?.icon || 'assets/avatar_default.svg',
    avatarBg: 'linear-gradient(135deg, #f59e0b, #d97706)',
    isKid: false,
    ageRating: '18+',
    hasPin: false,
    pin: '',
    themePreference: 'auto',
    defaultTab: 'home',
    screenTimeLimit: 0,
    isDefault: true
  }
];

function isMockedPresetProfile(p) {
  if (!p || typeof p !== 'object') return false;
  if (p.id === 'family' || p.id === 'kids') return true;
  if (p.name === 'Семейный просмотр' && p.subtitle === 'Общий кинозал для всей семьи') return true;
  if (p.name === 'Детский профиль' && p.subtitle === 'Добрая анимация и сказки без 18+') return true;
  return false;
}

const LEGACY_EMOJI_TO_SVG_MAP = {
  '👑': FAMILY_AVATAR_PRESETS[17]?.icon || FAMILY_AVATAR_PRESETS[0]?.icon,
  '🦸': FAMILY_AVATAR_PRESETS[0]?.icon,
  '🥷': FAMILY_AVATAR_PRESETS[11]?.icon,
  '🧙': FAMILY_AVATAR_PRESETS[12]?.icon,
  '🕵️': FAMILY_AVATAR_PRESETS[34]?.icon,
  '🤖': FAMILY_AVATAR_PRESETS[9]?.icon,
  '👨‍👩‍👧': FAMILY_AVATAR_PRESETS[50]?.icon,
  '🦄': FAMILY_AVATAR_PRESETS[51]?.icon,
  '🧸': FAMILY_AVATAR_PRESETS[52]?.icon,
  '🐱': FAMILY_AVATAR_PRESETS[53]?.icon,
  '🦁': FAMILY_AVATAR_PRESETS[41]?.icon,
  '🚀': FAMILY_AVATAR_PRESETS[20]?.icon,
  '⚡': FAMILY_AVATAR_PRESETS[19]?.icon,
  '🎮': FAMILY_AVATAR_PRESETS[32]?.icon,
  '🐉': FAMILY_AVATAR_PRESETS[15]?.icon,
  '🦊': FAMILY_AVATAR_PRESETS[10]?.icon,
  '🌸': FAMILY_AVATAR_PRESETS[14]?.icon,
  '👾': FAMILY_AVATAR_PRESETS[33]?.icon,
  '🍿': FAMILY_AVATAR_PRESETS[31]?.icon,
  '🎬': FAMILY_AVATAR_PRESETS[30]?.icon,
  '🎭': FAMILY_AVATAR_PRESETS[35]?.icon,
  '🌟': FAMILY_AVATAR_PRESETS[37]?.icon,
  '🕶️': FAMILY_AVATAR_PRESETS[2]?.icon,
  '💎': FAMILY_AVATAR_PRESETS[39]?.icon
};

function enrichProfileDefaults(p, idx = 0) {
  if (!p || typeof p !== 'object') return DEFAULT_PROFILES[0];
  const isPrim = p.id === 'primary' || p.isDefault || idx === 0;
  const isKid = Boolean(p.isKid);
  const fallbackSub = isPrim
    ? 'Персональный кинозал'
    : (isKid ? 'Безопасный детский режим' : 'Персональный кинопрофиль');
  const resolvedName = (isPrim && (p.name === 'Основной профиль' || !p.name) && isRealAuthenticatedAccount() && currentUser?.username)
    ? currentUser.username
    : (p.name || 'Основной профиль');
  const rawAvatar = p.avatar || DEFAULT_PROFILES[0].avatar;
  const upgradedAvatar = LEGACY_EMOJI_TO_SVG_MAP[rawAvatar] || rawAvatar;
  return {
    ...p,
    name: resolvedName,
    avatar: upgradedAvatar,
    subtitle: p.subtitle || fallbackSub,
    ageRating: p.ageRating || (isKid ? '6+' : '18+'),
    themePreference: p.themePreference || 'auto',
    defaultTab: p.defaultTab || (isKid ? 'cartoons' : 'home'),
    screenTimeLimit: typeof p.screenTimeLimit === 'number' ? p.screenTimeLimit : (parseInt(p.screenTimeLimit, 10) || 0)
  };
}

let familyProfiles = DEFAULT_PROFILES.map(enrichProfileDefaults);
let activeProfileId = localStorage.getItem('storm_active_profile_id') || 'primary';
if (activeProfileId === 'family' || activeProfileId === 'kids') {
  activeProfileId = 'primary';
  try { localStorage.setItem('storm_active_profile_id', 'primary'); } catch (_) { /* storm-monolith handled */ void _; }
}

function sanitizeFamilyProfilesList(list) {
  const filtered = Array.isArray(list) ? list.filter(p => p && !isMockedPresetProfile(p)) : [];
  const base = filtered.length > 0 ? filtered : DEFAULT_PROFILES;
  const mapped = base.map(enrichProfileDefaults);
  if (!mapped.some(p => p.id === activeProfileId)) {
    activeProfileId = mapped[0]?.id || 'primary';
    try { localStorage.setItem('storm_active_profile_id', activeProfileId); } catch (_) { /* storm-monolith handled */ void _; }
  }
  return mapped;
}

function getUserFamilyStorageKey() {
  if (isRealAuthenticatedAccount() && currentUser?.id) {
    return `storm_family_profiles_u_${currentUser.id}`;
  }
  return null;
}

// Фоновая синхронизация профилей ТОЛЬКО для авторизованного пользователя
async function syncProfilesWithServer() {
  try {
    if (!isRealAuthenticatedAccount()) {
      familyProfiles = DEFAULT_PROFILES.map(enrichProfileDefaults);
      updateFamilyHeaderUI();
      return;
    }
    const userKey = getUserFamilyStorageKey();
    if (userKey) {
      try {
        const cached = JSON.parse(localStorage.getItem(userKey) || 'null');
        if (Array.isArray(cached) && cached.length > 0) {
          familyProfiles = sanitizeFamilyProfilesList(cached);
          localStorage.setItem(userKey, JSON.stringify(familyProfiles));
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    const token = getToken();
    if (!token || token === 'local_token') return;
    const res = await fetch('/api/profiles', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.profiles) && data.profiles.length > 0) {
        familyProfiles = sanitizeFamilyProfilesList(data.profiles);
        if (userKey) {
          localStorage.setItem(userKey, JSON.stringify(familyProfiles));
        }
        updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
      }
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

export function getFamilyProfiles() {
  if (!isRealAuthenticatedAccount()) return [];
  familyProfiles = sanitizeFamilyProfilesList(familyProfiles);
  return familyProfiles;
}

export function saveFamilyProfiles(profiles) {
  if (!isRealAuthenticatedAccount()) return;
  if (!Array.isArray(profiles) || profiles.length === 0) return;
  familyProfiles = sanitizeFamilyProfilesList(profiles);
  const userKey = getUserFamilyStorageKey();
  if (userKey) {
    localStorage.setItem(userKey, JSON.stringify(familyProfiles));
  }

  // Фоновая отправка на сервер только при реальном токене
  try {
    const token = getToken();
    if (!token || token === 'local_token') return;
    fetch('/api/profiles/save', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ profiles: familyProfiles })
    }).catch(() => {});
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

export function getActiveProfile() {
  const found = familyProfiles.find(p => p.id === activeProfileId) || familyProfiles[0] || DEFAULT_PROFILES[0];
  return enrichProfileDefaults(found);
}

export function isKidModeActive() {
  const p = getActiveProfile();
  return Boolean(p && p.isKid);
}

export function createFamilyProfile({
  name,
  subtitle = '',
  avatar,
  avatarBg,
  isKid = false,
  ageRating = '18+',
  hasPin = false,
  pin = '',
  themePreference = 'auto',
  defaultTab = 'home',
  screenTimeLimit = 0
}) {
  if (!name || !name.trim()) {
    showToast('Введите имя профиля', 'error');
    return null;
  }
  const cleanName = name.trim();
  const newProfile = enrichProfileDefaults({
    id: `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    name: cleanName,
    subtitle: subtitle ? subtitle.trim() : (isKid ? 'Безопасный детский режим' : 'Персональный кинопрофиль'),
    avatar: avatar || FAMILY_AVATAR_PRESETS[0]?.icon || 'assets/avatar_default.svg',
    avatarBg: avatarBg || 'linear-gradient(135deg, #00d2ff, #0072ff)',
    isKid: Boolean(isKid),
    ageRating: ageRating || (isKid ? '6+' : '18+'),
    hasPin: Boolean(hasPin && pin && pin.length >= 4),
    pin: hasPin ? String(pin).trim() : '',
    themePreference: themePreference || 'auto',
    defaultTab: defaultTab || (isKid ? 'cartoons' : 'home'),
    screenTimeLimit: parseInt(screenTimeLimit, 10) || 0,
    isDefault: false
  });

  const updated = [...familyProfiles, newProfile];
  saveFamilyProfiles(updated);
  showToast(`Профиль «${newProfile.name}» создан`, 'success');
  return newProfile;
}

export function updateFamilyProfile(id, data) {
  const idx = familyProfiles.findIndex(p => p.id === id);
  if (idx === -1) return null;

  const current = familyProfiles[idx];
  const updatedProfile = enrichProfileDefaults({
    ...current,
    name: data.name ? data.name.trim() : current.name,
    subtitle: data.subtitle !== undefined ? String(data.subtitle).trim() : current.subtitle,
    avatar: data.avatar || current.avatar,
    avatarBg: data.avatarBg || current.avatarBg,
    isKid: data.isKid !== undefined ? Boolean(data.isKid) : current.isKid,
    ageRating: data.ageRating || (data.isKid ? '6+' : current.ageRating || '18+'),
    hasPin: data.hasPin !== undefined ? Boolean(data.hasPin) : current.hasPin,
    pin: data.pin !== undefined ? String(data.pin).trim() : current.pin,
    themePreference: data.themePreference !== undefined ? data.themePreference : (current.themePreference || 'auto'),
    defaultTab: data.defaultTab !== undefined ? data.defaultTab : (current.defaultTab || 'home'),
    screenTimeLimit: data.screenTimeLimit !== undefined ? (parseInt(data.screenTimeLimit, 10) || 0) : (current.screenTimeLimit || 0)
  }, idx);

  const updated = [...familyProfiles];
  updated[idx] = updatedProfile;
  saveFamilyProfiles(updated);

  // Немедленно обновляем отображение в шапке
  updateFamilyHeaderUI();

  // Если отредактирован активный профиль, применяем тему при необходимости
  if (id === activeProfileId && updatedProfile.themePreference && updatedProfile.themePreference !== 'auto') {
    try {
      localStorage.setItem('storm_theme', updatedProfile.themePreference);
      document.documentElement.setAttribute('data-theme', updatedProfile.themePreference);
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  // Если отредактирован активный профиль или основной профиль
  if (id === activeProfileId || id === 'primary' || current.isDefault) {
    if (currentUser) {
      currentUser.username = updatedProfile.name;
      if (updatedProfile.avatar && (updatedProfile.avatar.startsWith('http') || updatedProfile.avatar.startsWith('data:') || updatedProfile.avatar.startsWith('/'))) {
        currentUser.avatar = updatedProfile.avatar;
      }
      localStorage.setItem('storm_user', JSON.stringify(currentUser));
      updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
    }
  }

  showToast(`Профиль «${updatedProfile.name}» обновлён`, 'success');
  return updatedProfile;
}

export function deleteFamilyProfile(id) {
  const target = familyProfiles.find(p => p.id === id);
  if (!target) return false;

  if (target.isDefault || target.id === 'primary') {
    showToast('Нельзя удалить основной профиль системы', 'error');
    return false;
  }

  const updated = familyProfiles.filter(p => p.id !== id);
  saveFamilyProfiles(updated);

  if (activeProfileId === id) {
    activeProfileId = 'primary';
    localStorage.setItem('storm_active_profile_id', 'primary');
  }

  showToast(`Профиль «${target.name}» удалён`, 'info');
  return true;
}

export function switchFamilyProfile(profileId, bypassPin = false) {
  const current = getActiveProfile();
  const targetRaw = familyProfiles.find(p => p.id === profileId);
  if (!targetRaw) return false;
  const target = enrichProfileDefaults(targetRaw);

  // Если уже на этом профиле
  if (current.id === target.id) {
    showToast(`Профиль «${target.name}» уже активен`, 'info');
    return true;
  }

  // Проверка необходимости ввода PIN-кода:
  // 1. Выход из детского профиля с PIN-кодом
  // 2. Вход в профиль, защищенный собственным PIN-кодом
  if (!bypassPin) {
    if (current.isKid && current.hasPin && current.pin) {
      openPinPromptModal(current, () => {
        switchFamilyProfile(profileId, true);
      }, 'Выход из детского режима');
      return false;
    }

    if (target.hasPin && target.pin) {
      openPinPromptModal(target, () => {
        switchFamilyProfile(profileId, true);
      }, `Вход в профиль «${target.name}»`);
      return false;
    }
  }

  activeProfileId = target.id;
  localStorage.setItem('storm_active_profile_id', activeProfileId);

  // Персональная тема оформления профиля
  if (target.themePreference && target.themePreference !== 'auto') {
    try {
      localStorage.setItem('storm_theme', target.themePreference);
      document.documentElement.setAttribute('data-theme', target.themePreference);
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  // Персональный стартовый раздел профиля
  if (target.defaultTab) {
    try {
      localStorage.setItem('storm_profile_start_tab', target.defaultTab);
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  showToast(`Переключён профиль: ${target.name}`, 'success');
  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged();

  // Плавная перезагрузка для обновления интерфейса и фильтрации каталога
  setTimeout(() => {
    window.location.reload();
  }, 280);
  return true;
}

function renderAvatarElement(p) {
  const resolved = LEGACY_EMOJI_TO_SVG_MAP[p.avatar] || p.avatar;
  if (resolved && (resolved.startsWith('http') || resolved.startsWith('/') || resolved.startsWith('data:'))) {
    return `<img src="${resolved}" alt="${escapeHtml(p.name || '')}" class="family-profile-avatar-img">`;
  }
  return `<span style="display:inline-flex;align-items:center;justify-content:center;">${_ico(p.isKid ? 'sparkle' : 'crown', 26)}</span>`;
}

function getProfileQuickStats(p) {
  const isPrim = p.id === 'primary' || p.isDefault;
  if (isPrim) {
    const st = computeLocalAndMergedProfileStats(currentUser?.stats || {});
    const watchedCount = (Number(st.completedCount) || 0) + (Number(st.watchingCount) || 0);
    const favCount = Number(st.favoritesCount) || 0;
    return { watchedCount, favCount };
  }
  return {
    watchedCount: Number(p.watchedCount) || 0,
    favCount: Number(p.favCount) || 0
  };
}

// -------------------------------------------------------------
// 1. МОДАЛЬНОЕ ОКНО «КТО СМОТРИТ?» (ВЫБОР И ЦЕНТР ПРОФИЛЕЙ)
// -------------------------------------------------------------
export function openProfileSwitcherModal() {
  if (!isRealAuthenticatedAccount()) {
    showToast('Войдите в аккаунт для настройки семейных профилей', 'info');
    if (typeof window.openStormAuthModal === 'function') {
      window.openStormAuthModal('login');
    } else {
      registerAuthModalOpen();
    }
    return;
  }
  let modal = document.getElementById('family-profiles-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'family-profiles-modal';
    modal.innerHTML = `
      <div class="storm-modal family-profiles-modal-box" style="text-align: center; padding: 0;">
        <div class="storm-modal-header" style="justify-content: space-between; padding: 14px 16px;">
          <div style="display: flex; align-items: center; gap: 10px; text-align: left; min-width: 0; flex: 1 1 auto;">
            <div style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 6px; background: color-mix(in srgb, var(--accent) 14%, var(--hyp-surf-2)); border: 1px solid var(--hyp-border, var(--border-subtle)); display: flex; align-items: center; justify-content: center; color: var(--accent, #00d2ff);">
              <svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="users" data-storm-pack="sculpted_toy_hd" width="18" height="18" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="16.4" cy="8.8" r="3" fill="var(--ico-cyan, #22d3ee)"/><path d="M14.2 19.6c0-3 2-5.2 4.6-5.2 1.8 0 3 1.2 3 3.2v2h-7.6Z" fill="var(--ico-cyan, #22d3ee)"/><circle cx="9.6" cy="8.2" r="3.8" fill="var(--ico-indigo, #818cf8)"/><path d="M2.6 19.8c0-3.8 3.1-6.4 7-6.4s7 2.6 7 6.4H2.6Z" fill="var(--ico-indigo, #818cf8)"/><path d="M9.6 13.4c3.9 0 7 2.6 7 6.4H9.6v-6.4Z" fill="#0f172a" fill-opacity="0.18"/></svg>
            </div>
            <div style="min-width: 0;">
              <h3 class="storm-modal-title" style="margin: 0; font-size: 16px;">Семейный доступ</h3>
              <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Профили, рекомендации и детский режим</div>
            </div>
          </div>
          <button type="button" class="storm-modal-close" id="close-profiles-modal-btn" aria-label="Закрыть" title="Закрыть"><svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg></button>
        </div>
        <div class="storm-modal-body" id="family-profiles-modal-body" style="padding: 14px 16px; flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;"></div>
        <div class="storm-modal-footer" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border-subtle); background: var(--bg-tertiary); flex-shrink: 0;">
          <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="manage-profiles-mode-btn">Управление</button>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="open-personal-cabinet-from-switcher-btn">Достижения</button>
          </div>
          <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="add-new-profile-btn" style="font-weight: 800;">+ Профиль</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#close-profiles-modal-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };
  }

  modal.classList.add('is-open');
  const body = document.getElementById('family-profiles-modal-body');
  const active = getActiveProfile();
  const profilesList = getFamilyProfiles();

  body.innerHTML = `
    <!-- Сводная панель текущего сеанса и семейной защиты -->
    <div class="family-profiles-summary-bar">
      <div class="family-summary-left">
        <div class="family-summary-avatar" style="background: ${active.avatarBg || 'linear-gradient(135deg, #f59e0b, #d97706)'};">
          ${renderAvatarElement(active)}
        </div>
        <div style="text-align: left;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 14px; font-weight: 800; color: var(--hyp-fg, var(--text-primary));">Активен: ${escapeHtml(active.name)}</span>
            <span class="family-profile-badge ${active.isKid ? 'kid-badge' : 'age-badge'}" style="margin: 0; display: inline-flex; align-items: center; gap: 4px;">${active.isKid ? `${_ico('kid', 12)} <span>Детский ${active.ageRating || '6+'}</span>` : `${_ico('film', 12)} <span>Ценз ${active.ageRating || '18+'}</span>`}</span>
          </div>
          <div style="font-size: 11.5px; color: var(--text-secondary); margin-top: 2px;">
            ${escapeHtml(active.subtitle || 'Персональное пространство')} - Профилей: ${profilesList.length} из 8
          </div>
        </div>
      </div>
      <div class="family-summary-actions">
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="quick-edit-active-profile-btn" style="font-size: 12px; padding: 6px 12px; display: inline-flex; align-items: center; gap: 6px;">
          ${_ico('edit', 13)} <span>Настроить текущий</span>
        </button>
      </div>
    </div>

    <!-- Адаптивная 3D-сетка карточек профилей (без обрезки имён) -->
    <div class="family-profiles-grid">
      ${profilesList.map(p => {
        const isAct = p.id === active.id;
        const stats = getProfileQuickStats(p);
        const ageLabel = p.ageRating || (p.isKid ? '6+' : '18+');
        const themeLabel = THEME_LABELS_MAP[p.themePreference || 'auto'] || 'Авто';
        const tabChipHtml = renderTabChipHtml(p.defaultTab || (p.isKid ? 'cartoons' : 'home'));

        return `
        <div class="family-profile-card ${isAct ? 'is-active' : ''}" data-id="${p.id}">
          <div class="family-profile-top-bar">
            <div style="display: flex; align-items: center; gap: 5px;">
              <span class="family-profile-badge ${p.isKid ? 'kid-badge' : 'age-badge'}" style="margin: 0; display: inline-flex; align-items: center; gap: 4px;">${p.isKid ? `${_ico('kid', 11)} <span>${ageLabel}</span>` : ageLabel}</span>
              ${p.hasPin ? `<span class="family-profile-badge pin-badge" style="margin: 0; display: inline-flex; align-items: center; gap: 3px;" title="Защищён PIN-кодом">${_ico('lock', 11)} <span>PIN</span></span>` : ''}
            </div>
            <button type="button" class="family-profile-quick-edit-btn" data-quick-edit="${p.id}" title="Быстро настроить профиль «${escapeHtml(p.name)}»" aria-label="Настроить профиль">${_ico('edit', 13)}</button>
          </div>

          <div class="family-profile-avatar-box" style="background: ${p.avatarBg || 'linear-gradient(135deg, #00d2ff, #0072ff)'};">
            ${renderAvatarElement(p)}
            ${isAct ? '<span class="family-avatar-active-dot" title="Профиль активен"></span>' : ''}
          </div>

          <div class="family-profile-name">${escapeHtml(p.name)}</div>
          <div class="family-profile-subtitle">${escapeHtml(p.subtitle || (p.isKid ? 'Безопасный детский режим' : 'Полный доступ к каталогу'))}</div>

          <div class="family-profile-chips">
            <span class="family-profile-chip" title="Стартовый раздел каталога" style="display: inline-flex; align-items: center; gap: 4px;">${tabChipHtml}</span>
            <span class="family-profile-chip" title="Привязанная тема оформления" style="display: inline-flex; align-items: center; gap: 4px;">${_ico('palette', 12)} <span>${escapeHtml(themeLabel.replace(/\s*\(.*\)/, ''))}</span></span>
            ${p.screenTimeLimit > 0 ? `<span class="family-profile-chip" title="Лимит экранного времени" style="display: inline-flex; align-items: center; gap: 4px;">${_ico('clock', 12)} <span>${p.screenTimeLimit} мин</span></span>` : ''}
          </div>

          <div class="family-profile-stats-row">
            <span title="История просмотров" style="display: inline-flex; align-items: center; gap: 4px;">${_ico('tv', 12)} <span>${stats.watchedCount} просм.</span></span>
            <span>-</span>
            <span title="В избранном и закладках" style="display: inline-flex; align-items: center; gap: 4px;">${_ico('star', 12)} <span>${stats.favCount} избр.</span></span>
          </div>

          <div class="family-profile-meta" style="margin-top: 8px; width: 100%; justify-content: center;">
            ${isAct
              ? `<span class="family-profile-badge active-badge" style="width: 100%; justify-content: center; padding: 5px 10px; display: inline-flex; align-items: center; gap: 5px;">${_ico('check', 12)} <span>Активный профиль</span></span>`
              : '<span class="family-profile-enter-pill">Войти в профиль -&gt;</span>'}
          </div>
        </div>
        `;
      }).join('')}

      ${profilesList.length < 8 ? `
        <div class="family-profile-card family-profile-add-card" id="grid-add-profile-card" role="button" tabindex="0">
          <div class="family-profile-add-circle">${_ico('plus', 20)}</div>
          <div class="family-profile-name" style="margin-top: 4px;">Новый профиль</div>
          <div class="family-profile-subtitle">Создать личный или детский профиль с собственными рекомендациями и PIN</div>
          <div class="family-profile-meta" style="margin-top: auto; padding-top: 8px;">
            <span class="family-profile-enter-pill" style="display: inline-flex; align-items: center; gap: 5px;"><span>Создать профиль</span> ${_ico('sparkle', 12)}</span>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  // Быстрое редактирование профиля по кнопке на карточке
  body.querySelectorAll('.family-profile-quick-edit-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const pid = btn.dataset.quickEdit;
      modal.classList.remove('is-open');
      openProfileEditorModal(pid);
    };
  });

  // Клик по карточке профиля (вход/переключение)
  body.querySelectorAll('.family-profile-card:not(.family-profile-add-card)').forEach(card => {
    card.onclick = (e) => {
      if (e.target.closest('.family-profile-quick-edit-btn')) return;
      const pid = card.dataset.id;
      modal.classList.remove('is-open');
      switchFamilyProfile(pid);
    };
  });

  // Карточка «+ Новый профиль» в сетке
  const gridAddCard = body.querySelector('#grid-add-profile-card');
  if (gridAddCard) {
    gridAddCard.onclick = () => {
      modal.classList.remove('is-open');
      openProfileEditorModal(null);
    };
  }

  // Настроить текущий профиль из верхней панели
  const quickEditActiveBtn = body.querySelector('#quick-edit-active-profile-btn');
  if (quickEditActiveBtn) {
    quickEditActiveBtn.onclick = () => {
      modal.classList.remove('is-open');
      openProfileEditorModal(active.id);
    };
  }

  // Кнопка перехода в режим управления
  const manageBtn = modal.querySelector('#manage-profiles-mode-btn');
  if (manageBtn) {
    manageBtn.onclick = () => {
      modal.classList.remove('is-open');
      openProfileManagementModal();
    };
  }

  // Кнопка перехода в Личный кабинет и достижения
  const cabinetBtn = modal.querySelector('#open-personal-cabinet-from-switcher-btn');
  if (cabinetBtn) {
    cabinetBtn.onclick = () => {
      modal.classList.remove('is-open');
      if (typeof window.openAchievementsModal === 'function') {
        window.openAchievementsModal();
      } else {
        openProfileModal();
      }
    };
  }

  // Кнопка добавления профиля
  const addBtn = modal.querySelector('#add-new-profile-btn');
  if (addBtn) {
    addBtn.onclick = () => {
      modal.classList.remove('is-open');
      openProfileEditorModal(null);
    };
  }
}

// -------------------------------------------------------------
// 2. МОДАЛЬНОЕ ОКНО «УПРАВЛЕНИЕ ПРОФИЛЯМИ»
// -------------------------------------------------------------
export function openProfileManagementModal() {
  if (!isRealAuthenticatedAccount()) return;
  let modal = document.getElementById('family-profiles-manage-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'family-profiles-manage-modal';
    modal.innerHTML = `
      <div class="storm-modal family-profiles-modal-box" style="text-align: center; padding: 0;">
        <div class="storm-modal-header" style="justify-content: space-between; padding: 14px 16px;">
          <div style="display: flex; align-items: center; gap: 10px; text-align: left; min-width: 0; flex: 1 1 auto;">
            <div style="min-width: 0;">
              <h3 class="storm-modal-title" style="margin: 0; font-size: 16px;">Управление профилями</h3>
              <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px;">Аватары, возрастной ценз и PIN-коды</div>
            </div>
          </div>
          <button type="button" class="storm-modal-close" id="close-manage-profiles-btn" aria-label="Закрыть"><svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg></button>
        </div>
        <div class="storm-modal-body" id="manage-profiles-modal-body" style="padding: 14px 16px; flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;"></div>
        <div class="storm-modal-footer" style="display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border-subtle); background: var(--bg-tertiary); flex-shrink: 0;">
          <button type="button" class="storm-btn storm-btn-secondary" id="back-to-switcher-btn" style="font-size: 13px;">
            <span>←</span> Назад к выбору профиля
          </button>
          <button type="button" class="storm-btn storm-btn-primary" id="manage-add-profile-btn" style="font-size: 13px; font-weight: 800;">
            <span>＋</span> Добавить профиль
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#close-manage-profiles-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };
  }

  modal.classList.add('is-open');
  const body = document.getElementById('manage-profiles-modal-body');
  const active = getActiveProfile();
  const profilesList = getFamilyProfiles();

  body.innerHTML = `
    <div class="family-profiles-grid">
      ${profilesList.map(p => {
        const ageLabel = p.ageRating || (p.isKid ? '6+' : '18+');
        const themeLabel = THEME_LABELS_MAP[p.themePreference || 'auto'] || 'Авто';
        const tabChipHtml = renderTabChipHtml(p.defaultTab || (p.isKid ? 'cartoons' : 'home'));
        return `
        <div class="family-profile-card ${p.id === active.id ? 'is-active' : ''}" data-id="${p.id}">
          <div class="family-profile-top-bar">
            <span class="family-profile-badge ${p.isKid ? 'kid-badge' : 'age-badge'}" style="margin: 0; display: inline-flex; align-items: center; gap: 4px;">${p.isKid ? `${_ico('kid', 11)} <span>Детский ${ageLabel}</span>` : `Ценз ${ageLabel}`}</span>
            ${p.hasPin ? `<span class="family-profile-badge pin-badge" style="margin: 0; display: inline-flex; align-items: center; gap: 3px;">${_ico('lock', 11)} <span>PIN</span></span>` : ''}
          </div>
          <div class="family-profile-avatar-box" style="background: ${p.avatarBg || 'linear-gradient(135deg, #00d2ff, #0072ff)'};">
            ${renderAvatarElement(p)}
          </div>
          <div class="family-profile-name">${escapeHtml(p.name)}</div>
          <div class="family-profile-subtitle">${escapeHtml(p.subtitle || '')}</div>
          <div class="family-profile-chips">
            <span class="family-profile-chip" style="display: inline-flex; align-items: center; gap: 4px;">${tabChipHtml}</span>
            <span class="family-profile-chip" style="display: inline-flex; align-items: center; gap: 4px;">${_ico('palette', 12)} <span>${escapeHtml(themeLabel.replace(/\s*\(.*\)/, ''))}</span></span>
          </div>
          <div style="display: flex; gap: 6px; width: 100%; margin-top: 10px;">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" data-edit-profile="${p.id}" style="flex: 1; font-size: 12px; padding: 7px 10px; justify-content: center; display: inline-flex; align-items: center; gap: 5px;">
              ${_ico('edit', 13)} <span>Изменить</span>
            </button>
            ${!p.isDefault && p.id !== 'primary' ? `
              <button type="button" class="storm-btn storm-btn-danger storm-btn-sm" data-delete-profile="${p.id}" title="Удалить профиль" aria-label="Удалить профиль" style="font-size: 12px; padding: 7px 10px; display: inline-flex; align-items: center; justify-content: center;">
                ${_ico('trash', 13)}
              </button>
            ` : ''}
          </div>
        </div>
        `;
      }).join('')}
    </div>
  `;

  body.querySelectorAll('[data-edit-profile]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const pid = btn.dataset.editProfile;
      modal.classList.remove('is-open');
      openProfileEditorModal(pid);
    };
  });

  body.querySelectorAll('[data-delete-profile]').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const pid = btn.dataset.deleteProfile;
      const target = familyProfiles.find(x => x.id === pid);
      if (target && (await (window.StormDialog?.confirm ? window.StormDialog.confirm(`Вы действительно хотите удалить профиль «${target.name}»?`) : Promise.resolve(false)))) {
        deleteFamilyProfile(pid);
        openProfileManagementModal();
      }
    };
  });

  body.querySelectorAll('.family-profile-card').forEach(card => {
    card.onclick = (e) => {
      if (e.target.closest('button')) return;
      const pid = card.dataset.id;
      modal.classList.remove('is-open');
      openProfileEditorModal(pid);
    };
  });

  const backBtn = modal.querySelector('#back-to-switcher-btn');
  if (backBtn) {
    backBtn.onclick = () => {
      modal.classList.remove('is-open');
      openProfileSwitcherModal();
    };
  }

  const addBtn = modal.querySelector('#manage-add-profile-btn');
  if (addBtn) {
    addBtn.onclick = () => {
      modal.classList.remove('is-open');
      openProfileEditorModal(null);
    };
  }
}

// -------------------------------------------------------------
// 3. МОДАЛЬНОЕ ОКНО РЕДАКТИРОВАНИЯ И СОЗДАНИЯ ПРОФИЛЯ
// -------------------------------------------------------------
export function openProfileEditorModal(profileId = null) {
  const isEditing = Boolean(profileId);
  const rawProfile = isEditing ? familyProfiles.find(p => p.id === profileId) : null;
  const profile = rawProfile ? enrichProfileDefaults(rawProfile) : null;

  let selectedAvatar = profile ? profile.avatar : (FAMILY_AVATAR_PRESETS[0]?.icon || 'assets/avatar_default.svg');
  let selectedBg = profile ? profile.avatarBg : 'linear-gradient(135deg, #f59e0b, #d97706)';
  let isKidMode = profile ? Boolean(profile.isKid) : false;
  let ageRatingVal = profile ? (profile.ageRating || '18+') : '18+';
  let hasPinLock = profile ? Boolean(profile.hasPin) : false;
  let pinVal = profile ? (profile.pin || '') : '';
  let themePrefVal = profile ? (profile.themePreference || 'auto') : 'auto';
  let defaultTabVal = profile ? (profile.defaultTab || 'home') : 'home';
  let screenTimeVal = profile ? (profile.screenTimeLimit || 0) : 0;

  let modal = document.getElementById('family-profile-editor-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'family-profile-editor-modal';
    modal.innerHTML = `
      <div class="storm-modal" style="padding: 0;">
        <div class="storm-modal-header" style="justify-content: space-between; padding: 14px 16px;">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto;">
            <span style="display: inline-flex; align-items: center; flex-shrink: 0;" id="editor-title-icon">${_ico('edit', 17)}</span>
            <h3 class="storm-modal-title" id="editor-title-text" style="margin: 0; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Редактирование профиля</h3>
          </div>
          <button type="button" class="storm-modal-close" id="close-profile-editor-btn" aria-label="Закрыть"><svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg></button>
        </div>
        <div class="storm-modal-body" id="profile-editor-body" style="padding: 14px 16px; flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;"></div>
        <div class="storm-modal-footer" id="profile-editor-footer" style="display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--border-subtle); background: var(--bg-tertiary); flex-shrink: 0;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#close-profile-editor-btn');
    if (closeBtn) {
      closeBtn.onclick = () => {
        modal.classList.remove('is-open');
        openProfileSwitcherModal();
      };
    }
    modal.onclick = (e) => {
      if (e.target === modal) {
        modal.classList.remove('is-open');
        openProfileSwitcherModal();
      }
    };
  }

  modal.classList.add('is-open');
  const titleIcon = modal.querySelector('#editor-title-icon');
  const titleText = modal.querySelector('#editor-title-text');
  const body = modal.querySelector('#profile-editor-body');
  const footer = modal.querySelector('#profile-editor-footer');

  if (titleIcon) titleIcon.innerHTML = _ico(isEditing ? 'edit' : 'sparkle', 17);
  if (titleText) titleText.textContent = isEditing ? `Настройка профиля: ${profile.name}` : 'Создание нового профиля';

  body.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 18px;">
      <!-- Шапка аватара, имени и роли -->
      <div style="display: flex; align-items: center; gap: 18px; padding-bottom: 16px; border-bottom: 1px solid var(--border-subtle); flex-wrap: wrap;">
        <div id="editor-avatar-preview" class="family-profile-avatar-box" style="width: 84px; height: 84px; font-size: 38px; margin: 0; background: ${selectedBg}; overflow: hidden; flex-shrink: 0;">
          ${renderAvatarElement({ avatar: selectedAvatar, name: '' })}
        </div>
        <div style="flex: 1; min-width: 220px; display: flex; flex-direction: column; gap: 10px;">
          <div>
            <label style="display: block; font-size: 12px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 4px;">Имя профиля</label>
            <input type="text" id="editor-profile-name-input" class="storm-input" value="${profile ? escapeHtml(profile.name) : ''}" placeholder="Например: Семейный просмотр, Детский профиль" maxlength="34" style="width: 100%; font-size: 14px; font-weight: 700; padding: 9px 13px; border-radius: 6px;">
          </div>
          <div>
            <label style="display: block; font-size: 12px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px;">Подпись или роль в семье</label>
            <input type="text" id="editor-profile-subtitle-input" class="storm-input" value="${profile ? escapeHtml(profile.subtitle || '') : ''}" placeholder="Например: Общий кинозал, Добрая анимация без 18+" maxlength="48" style="width: 100%; font-size: 12.5px; padding: 8px 12px; border-radius: 6px;">
          </div>
        </div>
      </div>

      <!-- Выбор аватарки и цветовой ауры -->
      <div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
          <label style="font-size: 12.5px; font-weight: 700; color: var(--hyp-fg, var(--text-primary));">Выбор аватарки (60 стильных образов)</label>
          <div style="display: flex; gap: 6px;">
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="editor-random-avatar-btn" style="font-size: 11px; padding: 4px 10px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
              ${_ico('dice', 13)} <span>Случайный образ</span>
            </button>
            <label class="storm-btn storm-btn-secondary storm-btn-sm" style="font-size: 11px; padding: 4px 10px; margin: 0; cursor: pointer; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
              ${_ico('folder', 13)} <span>Загрузить фото</span>
              <input type="file" id="editor-avatar-file-input" accept="image/*" style="display: none;">
            </label>
          </div>
        </div>
        <div id="family-avatar-category-tabs" class="hyp-option-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 6px; margin-bottom: 8px;">
          ${['Все', 'Киберпанк', 'Аниме и Фэнтези', 'Космос', 'Кино и Игры', 'Тотемы', 'Семья и Уют'].map((cat, idx) => `
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm family-avatar-cat-btn ${idx === 0 ? 'active' : ''}" data-cat="${cat}" style="font-size: 11px; padding: 4px 9px; border-radius: 6px; justify-content: center; ${idx === 0 ? 'background: color-mix(in srgb, var(--accent) 16%, var(--hyp-surf)); border: 1.5px solid var(--accent); color: var(--hyp-fg, var(--text-primary)); font-weight: 800;' : ''}">${cat === 'Все' ? 'Все (60)' : cat}</button>
          `).join('')}
        </div>
        <div class="family-avatar-picker-grid" id="family-avatar-presets-container" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); gap: 8px; max-height: 220px; overflow-y: auto; padding: 6px; background: var(--hyp-surf-2, var(--bg-tertiary)); border-radius: 8px; border: 1px solid var(--hyp-border, var(--border-subtle));">
          ${FAMILY_AVATAR_PRESETS.map(preset => `
            <button type="button" class="avatar-preset-btn ${preset.icon === selectedAvatar ? 'selected' : ''}" data-cat="${preset.cat}" data-icon="${preset.icon}" data-bg="${preset.bg}" title="${preset.label} (${preset.cat})" style="background: ${preset.bg}; padding: 0; overflow: hidden; width: 52px; height: 52px; border-radius: 8px; display: flex; align-items: center; justify-content: center;">
              <img src="${preset.icon}" alt="${preset.label}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 6px; pointer-events: none;">
            </button>
          `).join('')}
        </div>

        <!-- Палитра градиентов кольца аватара (20 цветовых аур) -->
        <div style="margin-top: 12px;">
          <div style="font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 6px;">Цветовая аура аватара (20 стилей):</div>
          <div class="family-bg-gradient-picker" id="family-bg-gradient-container" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(34px, 1fr)); gap: 8px;">
            ${FAMILY_BG_GRADIENTS.map(g => `
              <button type="button" class="family-bg-swatch ${g.bg === selectedBg ? 'selected' : ''}" data-bg="${g.bg}" title="${g.label}" style="background: ${g.bg}; width: 34px; height: 34px; border-radius: 6px;"></button>
            `).join('')}
          </div>
        </div>

        <div style="margin-top: 10px; display: flex; gap: 8px; align-items: center;">
          <input type="text" id="editor-custom-avatar-input" class="storm-input" placeholder="Или введите свой эмодзи или URL картинки" value="${selectedAvatar && (selectedAvatar.startsWith('http') || selectedAvatar.startsWith('data:')) ? selectedAvatar : ''}" style="flex: 1; font-size: 12px; padding: 7px 10px; border-radius: 6px;">
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="apply-custom-avatar-btn" style="border-radius: 6px;">Применить</button>
        </div>
      </div>

      <!-- Персональная тема оформления и стартовый раздел -->
      <div style="background: var(--hyp-surf, var(--bg-card)); padding: 14px; border-radius: 8px; border: 1px solid var(--hyp-border, var(--border-subtle)); display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px;">
        <div>
          <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 5px;">${_ico('palette', 13)} <span>Тема оформления профиля</span></label>
          <select id="editor-theme-pref-select" class="storm-select" style="width: 100%; font-size: 12.5px; padding: 7px 10px; border-radius: 6px;">
            <option value="auto" ${themePrefVal === 'auto' ? 'selected' : ''}>Синхронно с системой (Авто)</option>
            <option value="midnight" ${themePrefVal === 'midnight' ? 'selected' : ''}>MIDNIGHT (Аметистовая ночь)</option>
            <option value="night" ${themePrefVal === 'night' ? 'selected' : ''}>NIGHT (Черный OLED)</option>
            <option value="dark" ${themePrefVal === 'dark' ? 'selected' : ''}>DARK (Темный сланец)</option>
            <option value="day" ${themePrefVal === 'day' ? 'selected' : ''}>DAY (Светлая тема)</option>
            <option value="fantasy" ${themePrefVal === 'fantasy' ? 'selected' : ''}>FANTASY (Королевское золото)</option>
            <option value="cyberpunk" ${themePrefVal === 'cyberpunk' ? 'selected' : ''}>CYBERPUNK (Неон Найт-Сити)</option>
            <option value="warhammer" ${themePrefVal === 'warhammer' ? 'selected' : ''}>WARHAMMER 40K (Имперская готика)</option>
            <option value="elemental" ${themePrefVal === 'elemental' ? 'selected' : ''}>ELEMENTAL (Природный изумруд)</option>
            <option value="storm" ${themePrefVal === 'storm' ? 'selected' : ''}>STORM (Плазменный спектр)</option>
          </select>
        </div>
        <div>
          <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 5px;">${_ico('compass', 13)} <span>Стартовый раздел при входе</span></label>
          <select id="editor-default-tab-select" class="storm-select" style="width: 100%; font-size: 12.5px; padding: 7px 10px; border-radius: 6px;">
            <option value="home" ${defaultTabVal === 'home' ? 'selected' : ''}>Главная витрина</option>
            <option value="movies" ${defaultTabVal === 'movies' ? 'selected' : ''}>Фильмы в 4K UHD</option>
            <option value="series" ${defaultTabVal === 'series' ? 'selected' : ''}>Сериалы</option>
            <option value="cartoons" ${defaultTabVal === 'cartoons' ? 'selected' : ''}>Мультфильмы и анимация</option>
            <option value="anime-series" ${defaultTabVal === 'anime-series' ? 'selected' : ''}>Аниме</option>
          </select>
        </div>
      </div>

      <!-- Детский режим, возрастной ценз и таймер экранного времени -->
      <div style="background: var(--hyp-surf, var(--bg-card)); padding: 14px; border-radius: 8px; border: 1px solid var(--hyp-border, var(--border-subtle)); display: flex; flex-direction: column; gap: 12px;">
        <div class="hv-toggle-card" style="padding: 10px 12px; border-radius: 8px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle));">
          <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer; margin: 0;">
            <input type="checkbox" class="hv-check" id="editor-kid-toggle" ${isKidMode ? 'checked' : ''} style="margin-top: 2px; flex-shrink: 0;">
            <div>
              <div style="font-weight: 700; font-size: 13px; color: var(--hyp-fg, var(--text-primary));">Детский профиль и родительский контроль</div>
              <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px;">
                Автоматически скрывает фильмы и аниме с ограничением 18+, эротику, жестокость и ужасы.
              </div>
            </div>
          </label>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px;">
          <div>
            <label style="display: block; font-size: 11.5px; font-weight: 700; color: var(--accent); margin-bottom: 4px;">Возрастной ценз контента:</label>
            <select id="editor-age-rating-select" class="storm-select" style="width: 100%; font-size: 12px; padding: 6px 10px; border-radius: 6px;">
              <option value="0+" ${ageRatingVal === '0+' ? 'selected' : ''}>0+ (Только для малышей и сказки)</option>
              <option value="6+" ${ageRatingVal === '6+' ? 'selected' : ''}>6+ (Семейные и детские мультфильмы)</option>
              <option value="12+" ${ageRatingVal === '12+' ? 'selected' : ''}>12+ (Подростковый безопасный контент)</option>
              <option value="16+" ${ageRatingVal === '16+' ? 'selected' : ''}>16+ (Без взрослого контента 18+)</option>
              <option value="18+" ${ageRatingVal === '18+' ? 'selected' : ''}>18+ (Полный каталог без ограничений)</option>
            </select>
          </div>
          <div>
            <label style="display: flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px;">${_ico('clock', 12)} <span>Лимит экранного времени:</span></label>
            <select id="editor-screentime-select" class="storm-select" style="width: 100%; font-size: 12px; padding: 6px 10px; border-radius: 6px;">
              <option value="0" ${screenTimeVal === 0 ? 'selected' : ''}>Без ограничений по времени</option>
              <option value="30" ${screenTimeVal === 30 ? 'selected' : ''}>30 минут за сеанс</option>
              <option value="60" ${screenTimeVal === 60 ? 'selected' : ''}>1 час в день</option>
              <option value="90" ${screenTimeVal === 90 ? 'selected' : ''}>1,5 часа в день</option>
              <option value="120" ${screenTimeVal === 120 ? 'selected' : ''}>2 часа в день</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Защита паролем и PIN-кодом -->
      <div style="background: var(--hyp-surf, var(--bg-card)); padding: 14px; border-radius: 8px; border: 1px solid var(--hyp-border, var(--border-subtle)); display: flex; flex-direction: column; gap: 12px;">
        <div class="hv-toggle-card" style="padding: 10px 12px; border-radius: 8px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle));">
          <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer; margin: 0;">
            <input type="checkbox" class="hv-check" id="editor-pin-toggle" ${hasPinLock ? 'checked' : ''} style="margin-top: 2px; flex-shrink: 0;">
            <div>
              <div style="font-weight: 700; font-size: 13px; color: var(--hyp-fg, var(--text-primary));">Защита профиля PIN-кодом (4 цифры)</div>
              <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px;">
                Защищает профиль от входа другими членами семьи и блокирует самостоятельный выход из детского режима.
              </div>
            </div>
          </label>
        </div>

        <div id="editor-pin-input-box" style="display: ${hasPinLock ? 'flex' : 'none'}; align-items: center; gap: 10px; flex-wrap: wrap;">
          <input type="password" id="editor-pin-code-input" class="storm-input" value="${pinVal}" placeholder="4 цифры" maxlength="4" style="width: 110px; font-size: 16px; font-weight: 800; letter-spacing: 4px; text-align: center; padding: 8px 10px; border-radius: 6px;">
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="toggle-pin-visibility-btn" style="font-size: 11px; border-radius: 6px;">Показать</button>
          <span style="font-size: 11px; color: var(--text-muted);">(например: 1234, 0000)</span>
        </div>
      </div>
    </div>
  `;

  footer.innerHTML = `
    <div>
      ${isEditing && !profile.isDefault && profile.id !== 'primary' ? `
        <button type="button" class="storm-btn storm-btn-danger" id="delete-current-profile-btn" style="font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px;">
          ${_ico('trash', 14)} <span>Удалить профиль</span>
        </button>
      ` : '<div></div>'}
    </div>
    <div style="display: flex; gap: 10px;">
      <button type="button" class="storm-btn storm-btn-secondary" id="cancel-profile-editor-btn" style="font-size: 13px;">Отмена</button>
      <button type="button" class="storm-btn storm-btn-primary" id="save-profile-editor-btn" style="font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
        ${_ico('save', 14)} <span>Сохранить профиль</span>
      </button>
    </div>
  `;

  const nameInput = modal.querySelector('#editor-profile-name-input');
  const subtitleInput = modal.querySelector('#editor-profile-subtitle-input');
  const avatarPreview = modal.querySelector('#editor-avatar-preview');
  const presetsContainer = modal.querySelector('#family-avatar-presets-container');
  const bgGradientContainer = modal.querySelector('#family-bg-gradient-container');
  const customAvatarInput = modal.querySelector('#editor-custom-avatar-input');
  const applyCustomBtn = modal.querySelector('#apply-custom-avatar-btn');
  const fileInput = modal.querySelector('#editor-avatar-file-input');
  const randomAvatarBtn = modal.querySelector('#editor-random-avatar-btn');
  const themePrefSelect = modal.querySelector('#editor-theme-pref-select');
  const defaultTabSelect = modal.querySelector('#editor-default-tab-select');
  const kidToggle = modal.querySelector('#editor-kid-toggle');
  const ageRatingSelect = modal.querySelector('#editor-age-rating-select');
  const screenTimeSelect = modal.querySelector('#editor-screentime-select');
  const pinToggle = modal.querySelector('#editor-pin-toggle');
  const pinInputBox = modal.querySelector('#editor-pin-input-box');
  const pinCodeInput = modal.querySelector('#editor-pin-code-input');
  const pinVisBtn = modal.querySelector('#toggle-pin-visibility-btn');
  const cancelBtn = modal.querySelector('#cancel-profile-editor-btn');
  const saveBtn = modal.querySelector('#save-profile-editor-btn');
  const deleteBtn = modal.querySelector('#delete-current-profile-btn');

  const updatePreview = () => {
    if (avatarPreview) {
      avatarPreview.style.background = selectedBg;
      avatarPreview.innerHTML = renderAvatarElement({ avatar: selectedAvatar, name: '' });
    }
  };

  const catTabs = modal.querySelector('#family-avatar-category-tabs');
  if (catTabs && presetsContainer) {
    catTabs.querySelectorAll('.family-avatar-cat-btn').forEach(cBtn => {
      cBtn.onclick = () => {
        catTabs.querySelectorAll('.family-avatar-cat-btn').forEach(b => {
          b.classList.remove('active');
          b.style.background = '';
          b.style.border = '';
          b.style.color = '';
          b.style.fontWeight = '';
        });
        cBtn.classList.add('active');
        cBtn.style.background = 'color-mix(in srgb, var(--accent) 16%, var(--hyp-surf))';
        cBtn.style.border = '1.5px solid var(--accent)';
        cBtn.style.color = 'var(--hyp-fg, var(--text-primary))';
        cBtn.style.fontWeight = '800';
        const targetCat = cBtn.dataset.cat;
        presetsContainer.querySelectorAll('.avatar-preset-btn').forEach(item => {
          item.style.display = (targetCat === 'Все' || item.dataset.cat === targetCat) ? 'flex' : 'none';
        });
      };
    });
  }

  if (presetsContainer) {
    presetsContainer.querySelectorAll('.avatar-preset-btn').forEach(btn => {
      btn.onclick = () => {
        presetsContainer.querySelectorAll('.avatar-preset-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        selectedAvatar = btn.dataset.icon;
        selectedBg = btn.dataset.bg;
        if (customAvatarInput) customAvatarInput.value = '';
        if (bgGradientContainer) {
          bgGradientContainer.querySelectorAll('.family-bg-swatch').forEach(s => {
            s.classList.toggle('selected', s.dataset.bg === selectedBg);
          });
        }
        updatePreview();
      };
    });
  }

  if (bgGradientContainer) {
    bgGradientContainer.querySelectorAll('.family-bg-swatch').forEach(sw => {
      sw.onclick = () => {
        bgGradientContainer.querySelectorAll('.family-bg-swatch').forEach(s => s.classList.remove('selected'));
        sw.classList.add('selected');
        selectedBg = sw.dataset.bg;
        updatePreview();
      };
    });
  }

  if (applyCustomBtn && customAvatarInput) {
    applyCustomBtn.onclick = () => {
      const val = customAvatarInput.value.trim();
      if (val) {
        selectedAvatar = val;
        if (presetsContainer) {
          presetsContainer.querySelectorAll('.avatar-preset-btn').forEach(b => b.classList.remove('selected'));
        }
        updatePreview();
        showToast('Аватар обновлён', 'info');
      }
    };
  }

  if (fileInput) {
    fileInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast('Пожалуйста, выберите файл изображения', 'error');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        showToast('Размер файла не должен превышать 2 МБ', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = (evt) => {
        selectedAvatar = evt.target.result;
        if (customAvatarInput) customAvatarInput.value = '';
        if (presetsContainer) {
          presetsContainer.querySelectorAll('.avatar-preset-btn').forEach(b => b.classList.remove('selected'));
        }
        updatePreview();
        showToast('Изображение загружено', 'success');
      };
      reader.readAsDataURL(file);
    };
  }

  if (randomAvatarBtn) {
    randomAvatarBtn.onclick = () => {
      const pick = FAMILY_AVATAR_PRESETS[Math.floor(Math.random() * FAMILY_AVATAR_PRESETS.length)];
      selectedAvatar = pick ? pick.icon : 'assets/avatar_default.svg';
      if (pick && pick.bg) selectedBg = pick.bg;
      if (customAvatarInput) customAvatarInput.value = '';
      if (presetsContainer) {
        presetsContainer.querySelectorAll('.avatar-preset-btn').forEach(b => {
          b.classList.toggle('selected', b.dataset.icon === selectedAvatar);
        });
      }
      updatePreview();
      showToast('Выбран случайный локальный образ аватара', 'info');
    };
  }

  if (kidToggle) {
    kidToggle.onchange = () => {
      isKidMode = Boolean(kidToggle.checked);
      if (isKidMode && ageRatingSelect && ageRatingSelect.value === '18+') {
        ageRatingSelect.value = '6+';
      }
      if (isKidMode && defaultTabSelect && defaultTabSelect.value === 'home') {
        defaultTabSelect.value = 'cartoons';
      }
    };
  }

  if (pinToggle && pinInputBox && pinCodeInput) {
    pinToggle.onchange = () => {
      hasPinLock = Boolean(pinToggle.checked);
      pinInputBox.style.display = hasPinLock ? 'flex' : 'none';
      if (hasPinLock && (!pinCodeInput.value || pinCodeInput.value.length < 4)) {
        pinCodeInput.value = '0000';
      }
    };
  }

  if (pinVisBtn && pinCodeInput) {
    pinVisBtn.onclick = () => {
      const isPass = pinCodeInput.type === 'password';
      pinCodeInput.type = isPass ? 'text' : 'password';
      pinVisBtn.textContent = isPass ? 'Скрыть' : 'Показать';
    };
  }

  if (cancelBtn) {
    cancelBtn.onclick = () => {
      modal.classList.remove('is-open');
      openProfileSwitcherModal();
    };
  }

  if (deleteBtn) {
    deleteBtn.onclick = async () => {
      if (await (window.StormDialog?.confirm ? window.StormDialog.confirm(`Вы действительно хотите удалить профиль «${profile.name}»?`) : Promise.resolve(false))) {
        deleteFamilyProfile(profile.id);
        modal.classList.remove('is-open');
        openProfileSwitcherModal();
      }
    };
  }

  if (saveBtn && nameInput) {
    saveBtn.onclick = () => {
      const name = nameInput.value.trim();
      if (!name) {
        showToast('Пожалуйста, укажите имя профиля', 'error');
        nameInput.focus();
        return;
      }

      if (customAvatarInput && customAvatarInput.value.trim()) {
        selectedAvatar = customAvatarInput.value.trim();
      }

      if (hasPinLock) {
        const pin = pinCodeInput.value.trim();
        if (!pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
          showToast('PIN-код должен состоять ровно из 4 цифр', 'error');
          pinCodeInput.focus();
          return;
        }
      }

      const payload = {
        name,
        subtitle: subtitleInput ? subtitleInput.value.trim() : '',
        avatar: selectedAvatar,
        avatarBg: selectedBg,
        isKid: isKidMode,
        ageRating: ageRatingSelect ? ageRatingSelect.value : (isKidMode ? '6+' : '18+'),
        hasPin: hasPinLock,
        pin: hasPinLock ? pinCodeInput.value.trim() : '',
        themePreference: themePrefSelect ? themePrefSelect.value : 'auto',
        defaultTab: defaultTabSelect ? defaultTabSelect.value : 'home',
        screenTimeLimit: screenTimeSelect ? (parseInt(screenTimeSelect.value, 10) || 0) : 0
      };

      if (isEditing) {
        updateFamilyProfile(profile.id, payload);
      } else {
        createFamilyProfile(payload);
      }

      modal.classList.remove('is-open');
      openProfileSwitcherModal();
    };
  }
}

// -------------------------------------------------------------
// 4. ИНТЕРАКТИВНЫЙ ЭКРАН ВВОДА PIN-КОДА (PIN PAD MODAL)
// -------------------------------------------------------------
// -------------------------------------------------------------
// 4. ИНТЕРАКТИВНЫЙ ЭКРАН ВВОДА PIN-КОДА (PIN PAD MODAL)
// -------------------------------------------------------------
export function openPinPromptModal(targetProfile, onSuccess, customTitle = null) {
  let modal = document.getElementById('family-pin-prompt-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'family-pin-prompt-modal';
    modal.innerHTML = `
      <div class="storm-modal" style="text-align: center;">
        <div class="storm-modal-header" style="justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 8px;">
            ${_ico('lock', 18)}
            <h3 class="storm-modal-title" id="pin-prompt-header-title" style="margin: 0;">Вход в защищенный профиль</h3>
          </div>
          <button type="button" class="storm-modal-close" id="close-pin-prompt-btn" aria-label="Закрыть"><svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg></button>
        </div>
        <div class="storm-modal-body" id="pin-prompt-body" style="padding: 24px 20px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#close-pin-prompt-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };
  }

  modal.classList.add('is-open');
  const headerTitle = document.getElementById('pin-prompt-header-title');
  const body = document.getElementById('pin-prompt-body');

  headerTitle.textContent = customTitle || `Вход: ${targetProfile.name}`;

  let enteredPin = '';
  const requiredPin = targetProfile.pin || '0000';

  body.innerHTML = `
    <div style="display: flex; flex-direction: column; align-items: center;">
      <div class="family-profile-avatar-box" style="width: 64px; height: 64px; font-size: 30px; margin-bottom: 10px; background: ${targetProfile.avatarBg || 'linear-gradient(135deg, #f59e0b, #d97706)'};">
        ${renderAvatarElement(targetProfile)}
      </div>
      <div style="font-size: 15px; font-weight: 800; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 4px;">${targetProfile.name}</div>
      <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 16px;">Введите 4-значный PIN-код профиля:</div>

      <div class="family-pin-display" id="family-pin-slots">
        <div class="family-pin-slot" id="pin-slot-0"></div>
        <div class="family-pin-slot" id="pin-slot-1"></div>
        <div class="family-pin-slot" id="pin-slot-2"></div>
        <div class="family-pin-slot" id="pin-slot-3"></div>
      </div>

      <div class="family-pin-keypad">
        <button type="button" class="family-pin-key" data-digit="1">1</button>
        <button type="button" class="family-pin-key" data-digit="2">2</button>
        <button type="button" class="family-pin-key" data-digit="3">3</button>
        <button type="button" class="family-pin-key" data-digit="4">4</button>
        <button type="button" class="family-pin-key" data-digit="5">5</button>
        <button type="button" class="family-pin-key" data-digit="6">6</button>
        <button type="button" class="family-pin-key" data-digit="7">7</button>
        <button type="button" class="family-pin-key" data-digit="8">8</button>
        <button type="button" class="family-pin-key" data-digit="9">9</button>
        <button type="button" class="family-pin-key key-action" id="pin-cancel-btn" aria-label="Отмена" style="display: inline-flex; align-items: center; justify-content: center;">${_ico('close', 16)}</button>
        <button type="button" class="family-pin-key" data-digit="0">0</button>
        <button type="button" class="family-pin-key key-action" id="pin-backspace-btn">⌫</button>
      </div>
    </div>
  `;

  function updateSlots() {
    for (let i = 0; i < 4; i++) {
      const slot = document.getElementById(`pin-slot-${i}`);
      if (!slot) continue;
      if (i < enteredPin.length) {
        slot.textContent = '●';
        slot.classList.add('filled');
      } else {
        slot.textContent = '';
        slot.classList.remove('filled', 'error');
      }
    }
  }

  function handleDigit(d) {
    if (enteredPin.length >= 4) return;
    enteredPin += d;
    updateSlots();

    if (enteredPin.length === 4) {
      if (enteredPin === requiredPin) {
        // Успех!
        for (let i = 0; i < 4; i++) {
          const slot = document.getElementById(`pin-slot-${i}`);
          if (slot) slot.style.borderColor = '#10b981';
        }
        setTimeout(() => {
          modal.classList.remove('is-open');
          cleanup();
          if (typeof onSuccess === 'function') onSuccess();
        }, 200);
      } else {
        // Ошибка PIN
        const slotsWrap = document.getElementById('family-pin-slots');
        if (slotsWrap) {
          slotsWrap.classList.add('shake-anim');
          for (let i = 0; i < 4; i++) {
            const slot = document.getElementById(`pin-slot-${i}`);
            if (slot) slot.classList.add('error');
          }
        }
        showToast('Неверный PIN-код доступа', 'error');
        setTimeout(() => {
          enteredPin = '';
          if (slotsWrap) slotsWrap.classList.remove('shake-anim');
          updateSlots();
        }, 600);
      }
    }
  }

  function handleBackspace() {
    if (enteredPin.length > 0) {
      enteredPin = enteredPin.slice(0, -1);
      updateSlots();
    }
  }

  // Клик по цифровым клавишам
  body.querySelectorAll('.family-pin-key[data-digit]').forEach(key => {
    key.onclick = () => handleDigit(key.dataset.digit);
  });

  const backspaceBtn = document.getElementById('pin-backspace-btn');
  if (backspaceBtn) backspaceBtn.onclick = handleBackspace;

  const cancelPinBtn = document.getElementById('pin-cancel-btn');
  if (cancelPinBtn) {
    cancelPinBtn.onclick = () => {
      modal.classList.remove('is-open');
      cleanup();
    };
  }

  // Обработка физической клавиатуры
  function onKeyDown(e) {
    if (!modal.classList.contains('is-open')) return;
    if (e.key >= '0' && e.key <= '9') {
      handleDigit(e.key);
    } else if (e.key === 'Backspace') {
      handleBackspace();
    } else if (e.key === 'Escape') {
      modal.classList.remove('is-open');
      cleanup();
    }
  }

  function cleanup() {
    window.removeEventListener('keydown', onKeyDown);
  }

  window.addEventListener('keydown', onKeyDown);
}


// =========================================================================
// БЫСТРОЕ ПЕРЕКЛЮЧЕНИЕ АККАУНТОВ (ACCOUNT SWITCHER) И ВОССТАНОВЛЕНИЕ ПАРОЛЯ
// =========================================================================
let cachedSavedAccounts = [];

function getLocalVaultTokens() {
  try {
    const raw = localStorage.getItem('storm_vault_tokens');
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter(Boolean);
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return currentToken ? [currentToken] : [];
}

function saveLocalVaultTokens(tokens = []) {
  try {
    const merged = Array.from(new Set([...(Array.isArray(tokens) ? tokens : []), ...(currentToken ? [currentToken] : [])].filter(t => t && !String(t).startsWith('guest_') && !String(t).startsWith('offline_')))).slice(0, 8);
    if (typeof window !== 'undefined') window.__STORM_SUPPRESS_DB_SYNC__ = true;
    localStorage.setItem('storm_vault_tokens', JSON.stringify(merged));
  } catch (_) { /* storm-monolith handled */ void _; } finally {
    if (typeof window !== 'undefined') window.__STORM_SUPPRESS_DB_SYNC__ = false;
  }
}

export async function fetchSavedAccounts() {
  try {
    const vaultTokens = getLocalVaultTokens();
    const headers = {};
    if (currentToken) headers['Authorization'] = `Bearer ${currentToken}`;
    if (vaultTokens.length > 0) headers['X-Storm-Vault'] = vaultTokens.join('.');
    const res = await fetch('/api/auth/saved-accounts', {
      headers,
      credentials: 'same-origin'
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.vaultTokens)) saveLocalVaultTokens(data.vaultTokens);
      if (Array.isArray(data.accounts)) {
        cachedSavedAccounts = data.accounts;
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  renderSavedAccountsLists();
  return cachedSavedAccounts;
}

export async function switchSavedAccount(targetUserId) {
  const uid = Number(targetUserId || 0);
  if (!uid) return null;
  const vaultTokens = getLocalVaultTokens();
  const headers = { 'Content-Type': 'application/json' };
  if (currentToken) headers['Authorization'] = `Bearer ${currentToken}`;
  if (vaultTokens.length > 0) headers['X-Storm-Vault'] = vaultTokens.join('.');

  const res = await fetch('/api/auth/switch-account', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify({ userId: uid, vaultTokens })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data || !data.user) {
    throw new Error(data?.error || 'Не удалось переключить аккаунт');
  }

  const keepVault = Array.isArray(data.vaultTokens) ? data.vaultTokens : vaultTokens;
  clearUserSessionLocalCache({ restoreGuestVault: false });
  localStorage.removeItem('storm_explicit_guest_mode');
  currentToken = data.token;
  currentUser = data.user;
  if (data.stats) currentUser.stats = data.stats;
  if (typeof window !== 'undefined') {
    window.__STORM_CURRENT_USER__ = currentUser;
    window.__STORM_CURRENT_TOKEN__ = currentToken;
  }
  localStorage.setItem('storm_active_user_id', String(data.user.id));
  localStorage.setItem('storm_token', currentToken);
  localStorage.setItem('storm_user', JSON.stringify(currentUser));
  saveLocalVaultTokens(keepVault);
  if (Array.isArray(data.savedAccounts)) {
    cachedSavedAccounts = data.savedAccounts;
  }
  if (typeof window !== 'undefined' && typeof window.hydrateStateFromDatabase === 'function') {
    const hydrated = await window.hydrateStateFromDatabase().catch(() => null);
    if (hydrated && hydrated.stats && currentUser) {
      currentUser.stats = hydrated.stats;
    }
  }

  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged({ skipHydrate: true });
  renderSavedAccountsLists();
  showToast(`Вы переключились на аккаунт «${currentUser.username}»!`, 'success');
  return currentUser;
}

export async function removeSavedAccount(targetUserId) {
  const uid = Number(targetUserId || 0);
  if (!uid) return;
  const vaultTokens = getLocalVaultTokens();
  const headers = { 'Content-Type': 'application/json' };
  if (currentToken) headers['Authorization'] = `Bearer ${currentToken}`;
  if (vaultTokens.length > 0) headers['X-Storm-Vault'] = vaultTokens.join('.');

  const res = await fetch('/api/auth/saved-accounts/remove', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify({ userId: uid, vaultTokens })
  });
  const data = await res.json().catch(() => ({}));
  if (Array.isArray(data.vaultTokens)) {
    saveLocalVaultTokens(data.vaultTokens);
  }
  if (Array.isArray(data.accounts)) {
    cachedSavedAccounts = data.accounts;
  }
  if (data.removedCurrent) {
    currentToken = null;
    currentUser = null;
    clearUserSessionLocalCache();
    if (Array.isArray(data.vaultTokens)) saveLocalVaultTokens(data.vaultTokens);
    updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
    notifyAuthChanged();
  }
  renderSavedAccountsLists();
  showToast('Аккаунт удалён из списка быстрого доступа на устройстве', 'info');
}

export function renderSavedAccountsLists() {
  const profileListEl = document.getElementById('profile-saved-accounts-list');
  const authBoxEl = document.getElementById('auth-saved-accounts-box');
  const authListEl = document.getElementById('auth-saved-accounts-list');

  const accounts = Array.isArray(cachedSavedAccounts) ? cachedSavedAccounts : [];

  if (profileListEl) {
    if (accounts.length === 0) {
      profileListEl.innerHTML = `<div style="font-size: 12px; color: var(--text-muted); padding: 8px 10px; border-radius: 8px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle));">Нет сохранённых сессий. Войдите в аккаунт или нажмите «Добавить аккаунт».</div>`;
    } else {
      profileListEl.innerHTML = accounts.map(acc => {
        const isCurr = Boolean(currentUser && Number(currentUser.id) === Number(acc.id));
        const roleBadge = (acc.role === 'admin' || String(acc.username || '').toLowerCase() === 'reikatari')
          ? `<span style="padding: 2px 6px; border-radius: 5px; background: color-mix(in srgb, #f59e0b 18%, var(--hyp-surf)); color: var(--ico-amber, #d97706); border: 1px solid rgba(245, 158, 11, 0.45); font-size: 10px; font-weight: 800; margin-left: 6px;">ADMIN</span>`
          : '';
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 8px; background: ${isCurr ? 'color-mix(in srgb, var(--accent) 16%, var(--hyp-surf))' : 'var(--hyp-surf-2, var(--bg-tertiary))'}; border: ${isCurr ? '1.5px solid var(--accent)' : '1px solid var(--hyp-border, var(--border-subtle))'};">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <img src="${escapeHtml(acc.avatar || 'assets/avatar_default.svg')}" alt="" style="width: 34px; height: 34px; border-radius: 50%; object-fit: cover; border: 1px solid var(--hyp-border, var(--border-subtle));" onerror="this.src='assets/avatar_default.svg'">
              <div style="min-width: 0;">
                <div style="font-size: 13px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); display: flex; align-items: center; flex-wrap: wrap;">
                  <span>${escapeHtml(acc.username)}</span>
                  ${roleBadge}
                  ${isCurr ? `<span style="padding: 2px 6px; border-radius: 5px; background: color-mix(in srgb, #10b981 18%, var(--hyp-surf)); color: var(--ico-emerald, #047857); border: 1px solid rgba(16, 185, 129, 0.45); font-size: 10px; font-weight: 800; margin-left: 6px;">АКТИВЕН</span>` : ''}
                </div>
                <div style="font-size: 11px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(acc.email || '')}</div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
              ${!isCurr ? `<button type="button" class="storm-btn storm-btn-primary storm-btn-sm" data-switch-uid="${acc.id}" style="font-size: 11px; padding: 5px 10px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">${_ico('bolt', 12)} <span>Переключить</span></button>` : ''}
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" data-remove-uid="${acc.id}" title="Удалить аккаунт из быстрого переключения" aria-label="Удалить аккаунт из быстрого переключения" style="font-size: 11px; padding: 5px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;">${_ico('close', 13)}</button>
            </div>
          </div>
        `;
      }).join('');

      profileListEl.querySelectorAll('[data-switch-uid]').forEach(btn => {
        btn.onclick = async () => {
          const uid = Number(btn.getAttribute('data-switch-uid'));
          btn.disabled = true;
          btn.innerHTML = `${_ico('hourglass', 12)} <span>Загрузка...</span>`;
          try {
            await switchSavedAccount(uid);
            openProfileModal();
          } catch (err) {
            showToast(err.message, 'error');
            btn.disabled = false;
            btn.innerHTML = `${_ico('bolt', 12)} <span>Переключить</span>`;
          }
        };
      });

      profileListEl.querySelectorAll('[data-remove-uid]').forEach(btn => {
        btn.onclick = async () => {
          const uid = Number(btn.getAttribute('data-remove-uid'));
          await removeSavedAccount(uid);
          if (currentUser) openProfileModal();
        };
      });
    }
  }

  if (authBoxEl && authListEl) {
    if (accounts.length === 0) {
      authBoxEl.style.display = 'none';
    } else {
      authBoxEl.style.display = 'block';
      authListEl.innerHTML = accounts.map(acc => {
        const isCurr = Boolean(currentUser && Number(currentUser.id) === Number(acc.id));
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; border-radius: 8px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle));">
            <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
              <img src="${escapeHtml(acc.avatar || 'assets/avatar_default.svg')}" alt="" style="width: 28px; height: 28px; border-radius: 50%; object-fit: cover;" onerror="this.src='assets/avatar_default.svg'">
              <div style="min-width: 0;">
                <div style="font-size: 12px; font-weight: 700; color: var(--hyp-fg, var(--text-primary));">${escapeHtml(acc.username)} ${isCurr ? '<span style="color:var(--ico-emerald, #047857);font-size:10px;">(активен)</span>' : ''}</div>
                <div style="font-size: 10px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(acc.email || '')}</div>
              </div>
            </div>
            <div style="display: flex; gap: 5px;">
              <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" data-auth-switch-uid="${acc.id}" style="font-size: 11px; padding: 4px 10px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">${_ico('bolt', 12)} <span>Войти</span></button>
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" data-auth-remove-uid="${acc.id}" title="Забыть аккаунт" aria-label="Забыть аккаунт" style="font-size: 11px; padding: 4px 7px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;">${_ico('close', 13)}</button>
            </div>
          </div>
        `;
      }).join('');

      authListEl.querySelectorAll('[data-auth-switch-uid]').forEach(btn => {
        btn.onclick = async () => {
          const uid = Number(btn.getAttribute('data-auth-switch-uid'));
          btn.disabled = true;
          btn.innerHTML = `${_ico('hourglass', 12)} <span>Вход...</span>`;
          try {
            await switchSavedAccount(uid);
            closeAuthModal();
          } catch (err) {
            showToast(err.message, 'error');
            btn.disabled = false;
            btn.innerHTML = `${_ico('bolt', 12)} <span>Войти</span>`;
          }
        };
      });

      authListEl.querySelectorAll('[data-auth-remove-uid]').forEach(btn => {
        btn.onclick = async () => {
          const uid = Number(btn.getAttribute('data-auth-remove-uid'));
          await removeSavedAccount(uid);
        };
      });
    }
  }
}

export async function requestTelegramPasswordReset(loginStr) {
  const cleanLogin = String(loginStr || '').trim();
  if (!cleanLogin) {
    throw new Error('Введите имя пользователя или email, чтобы получить код в Telegram');
  }
  const res = await fetch('/api/auth/password/request-telegram', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login: cleanLogin })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data?.error || 'Ошибка отправки кода в Telegram');
  }
  showToast(`${data.message}`, 'success');
  return data;
}

export async function confirmPasswordReset(loginStr, codeStr, newPasswordStr) {
  const cleanLogin = String(loginStr || '').trim();
  const cleanCode = String(codeStr || '').trim();
  const cleanPass = String(newPasswordStr || '').trim();
  if (!cleanLogin || !cleanCode || !cleanPass) {
    throw new Error('Заполните логин/email, резервный код (или код из Telegram) и новый пароль');
  }
  if (cleanPass.length < 6) {
    throw new Error('Новый пароль должен содержать не менее 6 символов');
  }

  const vaultTokens = getLocalVaultTokens();
  const headers = { 'Content-Type': 'application/json' };
  if (vaultTokens.length > 0) headers['X-Storm-Vault'] = vaultTokens.join('.');

  const res = await fetch('/api/auth/password/reset-confirm', {
    method: 'POST',
    credentials: 'same-origin',
    headers,
    body: JSON.stringify({ login: cleanLogin, code: cleanCode, newPassword: cleanPass })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data || !data.user) {
    throw new Error(data?.error || 'Не удалось сбросить пароль');
  }

  const keepVault = Array.isArray(data.vaultTokens) ? data.vaultTokens : vaultTokens;
  clearUserSessionLocalCache({ restoreGuestVault: false });
  localStorage.removeItem('storm_explicit_guest_mode');
  currentToken = data.token;
  currentUser = data.user;
  if (typeof window !== 'undefined') {
    window.__STORM_CURRENT_USER__ = currentUser;
    window.__STORM_CURRENT_TOKEN__ = currentToken;
  }
  localStorage.setItem('storm_active_user_id', String(data.user.id));
  localStorage.setItem('storm_token', currentToken);
  localStorage.setItem('storm_user', JSON.stringify(currentUser));
  saveLocalVaultTokens(keepVault);
  if (Array.isArray(data.savedAccounts)) {
    cachedSavedAccounts = data.savedAccounts;
  }
  if (typeof window !== 'undefined' && typeof window.hydrateStateFromDatabase === 'function') {
    const hydrated = await window.hydrateStateFromDatabase().catch(() => null);
    if (hydrated && hydrated.stats && currentUser) {
      currentUser.stats = hydrated.stats;
    }
  }

  updateAuthUI();
  if (typeof window !== 'undefined') { window.updateMobileDrawerUser?.(); window.syncUnifiedSettingsUI?.(); }
  notifyAuthChanged({ skipHydrate: true });
  renderSavedAccountsLists();
  showToast(`${data.message || 'Пароль успешно обновлён, вход выполнен!'}`, 'success');
  return currentUser;
}

export async function loadProfileRecoveryConfigUI() {
  const gridEl = document.getElementById('profile-recovery-codes-grid');
  const tgInput = document.getElementById('profile-recovery-tg-input');
  const copyBtn = document.getElementById('profile-copy-recovery-codes-btn');
  const regenBtn = document.getElementById('profile-regen-recovery-codes-btn');
  const saveTgBtn = document.getElementById('profile-save-recovery-tg-btn');
  const testTgBtn = document.getElementById('profile-test-recovery-tg-btn');
  if (!gridEl) return;

  const token = getToken();
  if (!token || token.startsWith('guest_') || token.startsWith('offline_')) {
    gridEl.innerHTML = `<div style="grid-column: 1 / -1; color: var(--text-muted); font-size: 12px;">Войдите в аккаунт, чтобы просматривать резервные коды восстановления и привязать Telegram.</div>`;
    return;
  }

  let currentCodes = [];
  const renderCodes = (codes = []) => {
    currentCodes = codes;
    if (!codes || codes.length === 0) {
      gridEl.innerHTML = `<div style="grid-column: 1 / -1; color: var(--text-muted);">Нет кодов</div>`;
      return;
    }
    gridEl.innerHTML = codes.map(c => `<div style="padding: 6px 8px; border-radius: 6px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle)); color: var(--hyp-fg, var(--text-primary)); user-select: all;">${escapeHtml(c)}</div>`).join('');
  };

  try {
    const res = await fetch('/api/auth/recovery/config', {
      headers: { 'Authorization': `Bearer ${token}` },
      credentials: 'same-origin'
    });
    if (res.ok) {
      const data = await res.json();
      renderCodes(data.recoveryCodes || []);
      if (tgInput) tgInput.value = data.telegramChatId || '';
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  if (copyBtn) {
    copyBtn.onclick = async () => {
      if (!currentCodes.length) return;
      const text = `STORM MULTIMEDIA - Резервные коды восстановления (${currentUser?.username || 'User'}):\n` + currentCodes.join('\n');
      try {
        await navigator.clipboard.writeText(text);
        showToast('Резервные коды скопированы в буфер обмена!', 'success');
      } catch (_) {
        showToast('Коды: ' + currentCodes.join(', '), 'info');
      }
    };
  }

  if (regenBtn) {
    regenBtn.onclick = async () => {
      try {
        const res = await fetch('/api/auth/recovery/regenerate-codes', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${getToken()}` },
          credentials: 'same-origin'
        });
        const data = await res.json();
        if (res.ok && data.recoveryCodes) {
          renderCodes(data.recoveryCodes);
          showToast('Сгенерированы новые одноразовые резервные коды!', 'success');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
  }

  const saveTgHandler = async (sendTest = false) => {
    const chatId = (tgInput?.value || '').trim();
    try {
      const res = await fetch('/api/auth/recovery/telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getToken()}`
        },
        credentials: 'same-origin',
        body: JSON.stringify({ telegramChatId: chatId, sendTest })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка сохранения Telegram');
      showToast(`${data.message}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (saveTgBtn) saveTgBtn.onclick = () => saveTgHandler(false);
  if (testTgBtn) testTgBtn.onclick = () => saveTgHandler(true);
}


function requestStormTotpModal(promptMessage) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !document.body) {
      if (typeof window !== 'undefined' && window.StormDialog?.prompt) {
        window.StormDialog.prompt(promptMessage, '', 'Двухфакторная защита').then(resolve);
      } else {
        resolve(null);
      }
      return;
    }
    const existing = document.getElementById('storm-totp-prompt-modal');
    if (existing) existing.remove();
    const wrap = document.createElement('div');
    wrap.id = 'storm-totp-prompt-modal';
    wrap.className = 'storm-modal-backdrop is-open';
    wrap.style.zIndex = '150050';
    wrap.innerHTML = `
      <div class="storm-modal" role="dialog" aria-modal="true" style="color:var(--hyp-fg, var(--text-primary));">
        <div class="storm-modal-header">
          <h3 class="storm-modal-title" style="margin:0;">Двухфакторная защита (2FA)</h3>
          <button type="button" id="storm-totp-close-btn" class="storm-modal-close" aria-label="Закрыть">${_ico('close', 16)}</button>
        </div>
        <div class="storm-modal-body" style="display:flex;flex-direction:column;justify-content:center;align-items:center;gap:14px;padding:24px;">
          <div style="font-size:13px;color:var(--text-muted);line-height:1.45;max-width:440px;text-align:center;">${promptMessage}</div>
          <input id="storm-totp-modal-input" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="000000"
            style="width:100%;max-width:360px;padding:12px 14px;font-size:20px;letter-spacing:6px;text-align:center;font-weight:700;border-radius:6px;border:1px solid var(--hyp-border, var(--border-subtle));background:var(--hyp-surf-2, var(--bg-input));color:var(--hyp-fg, var(--text-primary));outline:none;">
          <div style="display:flex;gap:10px;justify-content:center;">
            <button type="button" id="storm-totp-cancel-btn" class="storm-btn storm-btn-secondary storm-btn-sm" style="border-radius:6px;">Отмена</button>
            <button type="button" id="storm-totp-confirm-btn" class="storm-btn storm-btn-primary storm-btn-sm" style="border-radius:6px;">Подтвердить</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    const inp = wrap.querySelector('#storm-totp-modal-input');
    const finish = (val) => { wrap.remove(); resolve(val); };
    wrap.querySelector('#storm-totp-close-btn').onclick = () => finish(null);
    wrap.querySelector('#storm-totp-cancel-btn').onclick = () => finish(null);
    wrap.querySelector('#storm-totp-confirm-btn').onclick = () => finish(inp.value.trim() || null);
    wrap.addEventListener('click', (ev) => { if (ev.target === wrap) finish(null); });
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(inp.value.trim() || null); }
      if (ev.key === 'Escape') { ev.preventDefault(); finish(null); }
    });
    setTimeout(() => inp.focus(), 40);
  });
}
