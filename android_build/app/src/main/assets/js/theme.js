/* ==========================================================================
   STORM MULTIMEDIA - STORM HYPER VELVET 2.0.0 THEME / ACCENT / FONT MANAGER
   9 ALL CAPS Themes, 13 Canonical Accents, 11 Canonical Fonts (Century Gothic default)
   SSOT: F:\STORM TEAM\standards\design_system_manifest.json
   ========================================================================== */

let _achModPromise = null;
function trackClientActionLazy(action, meta) {
  (_achModPromise ||= import('./achievements.js?v=2.1.4'))
    .then(m => m.trackClientAction?.(action, meta))
    .catch(() => {});
}

export const THEME_ENTRIES = [
  { key: 'midnight',  name: 'MIDNIGHT',      color: '#8b5cf6', bg: '#0a091c', light: false, defaultHyp: 't03' },
  { key: 'night',     name: 'NIGHT',         color: '#06b6d4', bg: '#06070a', light: false, defaultHyp: 't02' },
  { key: 'dark',      name: 'DARK',          color: '#3b82f6', bg: '#0f1216', light: false, defaultHyp: 't08' },
  { key: 'day',       name: 'DAY',           color: '#2563eb', bg: '#f8fafd', light: true,  defaultHyp: 't01' },
  { key: 'fantasy',   name: 'FANTASY',       color: '#f59e0b', bg: '#130e24', light: false, defaultHyp: 't10' },
  { key: 'cyberpunk', name: 'CYBERPUNK',     color: '#ec4899', bg: '#08070c', light: false, defaultHyp: 't11' },
  { key: 'warhammer', name: 'WARHAMMER 40K', color: '#d97706', bg: '#0b0908', light: false, defaultHyp: 't12' },
  { key: 'elemental', name: 'ELEMENTAL',     color: '#14b8a6', bg: '#061522', light: false, defaultHyp: 't09' },
  { key: 'storm',     name: 'STORM',         color: '#06b6d4', bg: '#09121e', light: false, defaultHyp: 't07' }
];

const HYPERION_THEME_META = {
  t01: { ssot: 'day',       light: true,  bg: '#f8fafd' },
  t02: { ssot: 'night',     light: false, bg: '#06070a' },
  t03: { ssot: 'midnight',  light: false, bg: '#0a091c' },
  t04: { ssot: 'day',       light: true,  bg: '#e4d2fc' },
  t05: { ssot: 'day',       light: true,  bg: '#efede4' },
  t06: { ssot: 'midnight',  light: false, bg: '#100b14' },
  t07: { ssot: 'storm',     light: false, bg: '#09121e' },
  t08: { ssot: 'dark',      light: false, bg: '#0f1216' },
  t09: { ssot: 'elemental', light: false, bg: '#061522' },
  t10: { ssot: 'fantasy',   light: false, bg: '#130e24' },
  t11: { ssot: 'cyberpunk', light: false, bg: '#08070c' },
  t12: { ssot: 'warhammer', light: false, bg: '#0b0908' },
  t13: { ssot: 'day',       light: true,  bg: '#b9c3d1' }
};

export const THEMES = THEME_ENTRIES.map(t => t.name);

export const THEME_KEY_BY_NAME = Object.fromEntries(THEME_ENTRIES.map(t => [t.name, t.key]));
export const THEME_NAME_BY_KEY = Object.fromEntries(THEME_ENTRIES.map(t => [t.key, t.name]));

const LEGACY_THEME_MAP = {
  'STORM MIDNIGHT': 'midnight',
  'STORM NIGHT': 'night',
  'STORM DARK': 'dark',
  'STORM BLADE': 'dark',
  'BLADE': 'dark',
  'STORM DAY': 'day',
  'STORM DREAM': 'day',
  'DREAM': 'day',
  'STORM ELEMENTS': 'day',
  'ELEMENTS': 'day',
  'STORM CITY': 'day',
  'CITY': 'day',
  'STORM GOTHIC': 'midnight',
  'GOTHIC': 'midnight',
  'STORM ENERGY': 'storm',
  'ENERGY': 'storm',
  'STORM ELECTRO': 'elemental',
  'ELECTRO': 'elemental',
  'STORM FANTASY': 'fantasy',
  'STORM CYBERPUNK': 'cyberpunk',
  'STORM CYBERPUNK 2077': 'cyberpunk',
  'CYBERPUNK_2077': 'cyberpunk',
  'STORM WARHAMMER 40K': 'warhammer',
  'STORM WARHAMMER': 'warhammer',
  'WARHAMMER_40K': 'warhammer',
  'STORM ELEMENTAL': 'elemental',
  'STORM MATRIX': 'elemental',
  'STORM': 'storm',
  'T01': 'day',
  'T02': 'night',
  'T03': 'midnight',
  'T04': 'day',
  'T05': 'day',
  'T06': 'midnight',
  'T07': 'storm',
  'T08': 'dark',
  'T09': 'elemental',
  'T10': 'fantasy',
  'T11': 'cyberpunk',
  'T12': 'warhammer',
  'T13': 'day'
};

export const THEME_META_COLORS = Object.fromEntries(
  THEME_ENTRIES.flatMap(t => [[t.key, t.color], [t.name, t.color]])
);

export const ACCENTS = [
  'default',
  'violet',
  'cyan',
  'blue',
  'indigo',
  'teal',
  'emerald',
  'lime',
  'amber',
  'orange',
  'crimson',
  'rose',
  'pink',
  'platinum'
];

export const ACCENT_META_COLORS = {
  violet: '#8b5cf6',
  cyan: '#06b6d4',
  blue: '#3b82f6',
  indigo: '#6366f1',
  teal: '#14b8a6',
  emerald: '#10b981',
  lime: '#84cc16',
  amber: '#f59e0b',
  orange: '#f97316',
  crimson: '#ef4444',
  rose: '#f43f5e',
  pink: '#ec4899',
  magenta: '#ec4899',
  platinum: '#e2e8f0'
};

export const FONTS = [
  'Century Gothic',
  'Inter Variable',
  'Plus Jakarta Sans',
  'Geist Sans',
  'Manrope',
  'Outfit',
  'Montserrat',
  'Rubik',
  'Orbitron',
  'JetBrains Mono',
  'Fira Code'
];

const LEGACY_FONT_MAP = {
  'CenturyGothic': 'Century Gothic',
  'Inter': 'Inter Variable',
  'PlusJakartaSans': 'Plus Jakarta Sans',
  'GeistSans': 'Geist Sans',
  'JetBrainsMono': 'JetBrains Mono',
  'FiraCode': 'Fira Code'
};

function safeGetStorage(key, fallback = '') {
  try {
    return localStorage.getItem(key) || fallback;
  } catch (_) {
    return fallback;
  }
}

function safeSetStorage(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function normalizeThemeKey(raw) {
  if (!raw || typeof raw !== 'string') return 'midnight';
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (THEME_NAME_BY_KEY[lower]) return lower;
  const upper = trimmed.toUpperCase();
  if (THEME_KEY_BY_NAME[upper]) return THEME_KEY_BY_NAME[upper];
  if (LEGACY_THEME_MAP[upper]) return LEGACY_THEME_MAP[upper];
  return 'midnight';
}

export function normalizeAccentKey(raw) {
  if (!raw || typeof raw !== 'string') return 'default';
  const lower = raw.trim().toLowerCase();
  if (lower === 'magenta') return 'pink';
  return ACCENTS.includes(lower) ? lower : 'default';
}

export function normalizeFontName(raw) {
  if (!raw || typeof raw !== 'string') return 'Century Gothic';
  const trimmed = raw.trim();
  if (FONTS.includes(trimmed)) return trimmed;
  if (LEGACY_FONT_MAP[trimmed]) return LEGACY_FONT_MAP[trimmed];
  return 'Century Gothic';
}

let currentThemeKey = normalizeThemeKey(safeGetStorage('storm_theme', 'midnight'));
let currentAccent = normalizeAccentKey(safeGetStorage('storm_accent', 'default'));
let currentFont = normalizeFontName(safeGetStorage('storm_font', 'Century Gothic'));
let currentUiScale = safeGetStorage('storm_ui_scale', '1');
let _delegatedListenersBound = false;

export function getTheme() {
  return THEME_NAME_BY_KEY[currentThemeKey] || 'MIDNIGHT';
}

export function getThemeKey() {
  return currentThemeKey;
}

export function getAccent() {
  return currentAccent;
}

export function getFont() {
  return currentFont;
}

export function getUiScale() {
  return currentUiScale;
}

function resolveCurrentThemeSystemMeta(themeKey = currentThemeKey) {
  const entry = THEME_ENTRIES.find(t => t.key === themeKey) || THEME_ENTRIES[0];
  let hypId = (typeof document !== 'undefined' && document.documentElement)
    ? (document.documentElement.getAttribute('data-hyp-theme') || '')
    : '';
  const hypMeta = HYPERION_THEME_META[hypId];
  if (hypMeta && hypMeta.ssot === entry.key) {
    return { light: Boolean(hypMeta.light), bg: hypMeta.bg, hypId };
  }
  return { light: Boolean(entry.light), bg: entry.bg, hypId: entry.defaultHyp };
}

function updateMetaThemeColor() {
  try {
    const sys = resolveCurrentThemeSystemMeta(currentThemeKey);
    const schemeVal = sys.light ? 'only light' : 'only dark';
    if (document.documentElement) {
      document.documentElement.style.colorScheme = schemeVal;
    }
    const csMeta = document.getElementById('storm-color-scheme-meta') || document.querySelector('meta[name="color-scheme"]');
    if (csMeta) csMeta.setAttribute('content', schemeVal);
    const tcMeta = document.getElementById('storm-theme-color-meta') || document.querySelector('meta[name="theme-color"]');
    if (tcMeta) tcMeta.setAttribute('content', sys.bg);
    const apMeta = document.getElementById('storm-apple-status-meta') || document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (apMeta) apMeta.setAttribute('content', sys.light ? 'default' : 'black-translucent');
    return sys;
  } catch (_) {
    return { light: currentThemeKey === 'day', bg: currentThemeKey === 'day' ? '#f8fafd' : '#0a091c', hypId: 't03' };
  }
}

function syncAppearancePreview() {
  try {
    const el = document.getElementById('appearancePreview');
    if (!el) return;
    const tEl = el.querySelector('[data-preview-theme]');
    const aEl = el.querySelector('[data-preview-accent]');
    const fEl = el.querySelector('[data-preview-font]');
    const sEl = el.querySelector('[data-preview-scale]');
    if (tEl) tEl.textContent = getTheme();
    if (aEl) aEl.textContent = currentAccent === 'default' ? 'THEME' : currentAccent.toUpperCase();
    if (fEl) fEl.textContent = currentFont;
    if (sEl) sEl.textContent = currentUiScale === 'auto' ? 'AUTO' : `${Math.round(parseFloat(currentUiScale || '1') * 100)}%`;
  } catch (_) { /* storm-monolith handled */ void _; }
}

function syncIconGrids() {
  try {
    if (typeof window !== 'undefined' && window.StormUniformIconGrid) {
      document.querySelectorAll('.hv-icon-grid').forEach(grid => {
        window.StormUniformIconGrid.sync(grid, { maxLines: 3 });
      });
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}

function syncEcosystemProfile(options = {}) {
  try {
    if (!options || options.fromUser !== true) return;
    if (typeof window === 'undefined' || window.__STORM_BACKEND_ONLINE__ === false) return;
    if (window.location && window.location.protocol === 'file:') return;
    if (window.StormHyperion && typeof window.StormHyperion.syncEcosystemProfile === 'function') {
      window.StormHyperion.syncEcosystemProfile({ fromUser: true });
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}

function recordThemeHistoryAndAchievement(themeName) {
  try {
    const rawSingle = safeGetStorage('storm_theme_history', '[]');
    const rawPlural = safeGetStorage('storm_themes_history', '[]');
    const listA = JSON.parse(rawSingle || '[]');
    const listB = JSON.parse(rawPlural || '[]');
    const merged = Array.from(new Set([...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : []), themeName])).filter(Boolean);
    const jsonStr = JSON.stringify(merged);
    safeSetStorage('storm_theme_history', jsonStr);
    safeSetStorage('storm_themes_history', jsonStr);
    trackClientActionLazy('switch_theme', { themes_count: merged.length, theme: themeName });
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function syncThemeControlsUI(themeKey = currentThemeKey) {
  const normKey = normalizeThemeKey(themeKey);
  const displayName = THEME_NAME_BY_KEY[normKey] || 'MIDNIGHT';

  const profileThemeSelect = document.getElementById('profile-theme-select');
  if (profileThemeSelect && profileThemeSelect.value !== normKey) {
    profileThemeSelect.value = normKey;
  }

  document.querySelectorAll('.profile-theme-swatch-card, .drawer-theme-card').forEach(card => {
    const raw = card.getAttribute('data-theme-swatch') || card.getAttribute('data-drawer-theme') || card.dataset.themeName || '';
    const isMatch = normalizeThemeKey(raw) === normKey;
    card.classList.toggle('is-active', isMatch);
    card.classList.toggle('active', isMatch);
    card.classList.toggle('selected', isMatch);
    card.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
  });

  syncAppearancePreview();
  return displayName;
}

export function syncAccentControlsUI(accentName = currentAccent) {
  const norm = normalizeAccentKey(accentName);
  const select = document.getElementById('profile-accent-select');
  if (select && select.value !== norm) {
    select.value = norm;
  }

  document.querySelectorAll('.profile-accent-dot').forEach(dot => {
    const dotAccent = normalizeAccentKey(dot.getAttribute('data-accent-dot') || dot.dataset.accent || '');
    const isMatch = dotAccent === norm;
    dot.classList.toggle('is-active', isMatch);
    dot.classList.toggle('active', isMatch);
    dot.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
  });

  syncAppearancePreview();
}

export function setTheme(themeName, options = {}) {
  const nextKey = normalizeThemeKey(themeName);
  const nextDisplay = THEME_NAME_BY_KEY[nextKey] || 'MIDNIGHT';
  const prevKey = currentThemeKey;
  currentThemeKey = nextKey;

  document.documentElement.setAttribute('data-theme', nextKey);
  if (document.body) {
    THEME_ENTRIES.forEach(t => document.body.classList.remove(`theme-${t.key}`));
    document.body.classList.add(`theme-${nextKey}`);
  }
  safeSetStorage('storm_theme', nextKey);

  if (options.fromUser && currentAccent !== 'default') {
    currentAccent = 'default';
    document.documentElement.removeAttribute('data-accent');
    safeSetStorage('storm_accent', 'default');
    syncAccentControlsUI('default');
  }

  syncThemeControlsUI(nextKey);
  const sysMeta = updateMetaThemeColor();
  try {
    const br = window.StormAndroidBridge || window.StormNativeApp;
    if (br && typeof br.setSystemBarTheme === 'function') {
      br.setSystemBarTheme(Boolean(sysMeta.light), sysMeta.bg);
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  syncIconGrids();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('storm:theme-changed', {
      detail: { theme: nextDisplay, themeKey: nextKey, accent: currentAccent, fromUser: Boolean(options.fromUser) }
    }));
  }

  if (options.fromUser || prevKey !== nextKey) {
    recordThemeHistoryAndAchievement(nextDisplay);
    if (options.fromUser) syncEcosystemProfile({ fromUser: true });
  }
}

export function setAccent(accentName, options = {}) {
  const cleanAccent = normalizeAccentKey(accentName);
  currentAccent = cleanAccent;
  if (cleanAccent === 'default') {
    document.documentElement.removeAttribute('data-accent');
  } else {
    document.documentElement.setAttribute('data-accent', cleanAccent);
  }
  safeSetStorage('storm_accent', cleanAccent);
  syncAccentControlsUI(cleanAccent);
  updateMetaThemeColor();
  if (options.fromUser) syncEcosystemProfile({ fromUser: true });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('storm:accent-changed', {
      detail: { accent: cleanAccent, theme: getTheme(), themeKey: currentThemeKey, fromUser: Boolean(options.fromUser) }
    }));
  }
}

export function setFont(fontName, options = {}) {
  const cleanFont = normalizeFontName(fontName);
  currentFont = cleanFont;
  document.documentElement.setAttribute('data-font', cleanFont);
  safeSetStorage('storm_font', cleanFont);
  const select = document.getElementById('profile-font-select');
  if (select && select.value !== cleanFont) select.value = cleanFont;
  syncAppearancePreview();
  syncIconGrids();
  if (options.fromUser) syncEcosystemProfile({ fromUser: true });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('storm:font-changed', { detail: { font: cleanFont } }));
  }
}

export function setUiScale(scaleVal, options = {}) {
  if (String(scaleVal).toLowerCase() === 'auto') {
    currentUiScale = 'auto';
    document.documentElement.style.setProperty('--storm-ui-scale', '1');
    safeSetStorage('storm_ui_scale', 'auto');
    const select = document.getElementById('profile-scale-select');
    if (select && select.value !== 'auto') select.value = 'auto';
    syncAppearancePreview();
    syncIconGrids();
    if (options.fromUser) syncEcosystemProfile({ fromUser: true });
    return;
  }
  const num = parseFloat(scaleVal);
  if (!isNaN(num) && num >= 0.75 && num <= 2.0) {
    currentUiScale = String(num);
    document.documentElement.style.setProperty('--storm-ui-scale', currentUiScale);
    safeSetStorage('storm_ui_scale', currentUiScale);
    const select = document.getElementById('profile-scale-select');
    if (select && select.value !== currentUiScale) select.value = currentUiScale;
    syncAppearancePreview();
    syncIconGrids();
    if (options.fromUser) syncEcosystemProfile({ fromUser: true });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('storm:scale-changed', { detail: { scale: currentUiScale } }));
    }
  }
}

export function triggerHapticFeedback(intensity = 10) {
  try {
    if (window.StormNativeApp && typeof window.StormNativeApp.hapticFeedback === 'function') {
      window.StormNativeApp.hapticFeedback();
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(intensity);
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function initTheme() {
  setTheme(currentThemeKey, { fromUser: false });
  setAccent(currentAccent, { fromUser: false });
  setFont(currentFont, { fromUser: false });
  setUiScale(currentUiScale, { fromUser: false });

  try {
    const raw = safeGetStorage('storm_theme_history', '[]');
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed) || parsed.length === 0) {
      safeSetStorage('storm_theme_history', JSON.stringify([getTheme()]));
      safeSetStorage('storm_themes_history', JSON.stringify([getTheme()]));
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  if (typeof window !== 'undefined' && window.StormUniformIconGrid) {
    document.querySelectorAll('.hv-icon-grid').forEach(grid => {
      window.StormUniformIconGrid.observe(grid, { maxLines: 3 });
    });
  }

  if (!_delegatedListenersBound && typeof document !== 'undefined') {
    _delegatedListenersBound = true;

    document.addEventListener('click', (e) => {
      const swatchBtn = e.target?.closest?.('.profile-theme-swatch-card');
      if (swatchBtn) {
        const raw = swatchBtn.getAttribute('data-theme-swatch') || swatchBtn.dataset.themeName;
        if (raw) {
          const nextKey = normalizeThemeKey(raw);
          setTheme(nextKey, { fromUser: true });
          triggerHapticFeedback(12);
          import('./auth.js?v=2.1.4').then(m => m.showToast?.(`Тема оформления: ${THEME_NAME_BY_KEY[nextKey]}`, 'info')).catch(() => {});
        }
        return;
      }

      const drawerCard = e.target?.closest?.('.drawer-theme-card');
      if (drawerCard) {
        const raw = drawerCard.getAttribute('data-drawer-theme') || drawerCard.dataset.themeName;
        if (raw) {
          const nextKey = normalizeThemeKey(raw);
          setTheme(nextKey, { fromUser: true });
          triggerHapticFeedback(12);
          import('./auth.js?v=2.1.4').then(m => m.showToast?.(`Тема оформления: ${THEME_NAME_BY_KEY[nextKey]}`, 'info')).catch(() => {});
        }
        return;
      }

      const accentDot = e.target?.closest?.('.profile-accent-dot');
      if (accentDot) {
        const raw = accentDot.getAttribute('data-accent-dot') || accentDot.dataset.accent;
        if (raw) {
          const norm = normalizeAccentKey(raw);
          setAccent(norm, { fromUser: true });
          triggerHapticFeedback(12);
          const label = accentDot.getAttribute('title') || norm;
          import('./auth.js?v=2.1.4').then(m => m.showToast?.(`Акцент подсветки: ${label}`, 'info')).catch(() => {});
        }
      }
    });

    document.addEventListener('pointerdown', (e) => {
      const interactive = e.target && e.target.closest && e.target.closest('button, .storm-btn, .hv-btn, .storm-tab-btn, .mobile-bottom-nav-item, .storm-dropdown-trigger, .media-card, .profile-interactive-stat-card');
      if (interactive) {
        triggerHapticFeedback(8);
      }
    }, { passive: true });
  }
}
