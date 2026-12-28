/* ==========================================================================
   STORM MULTIMEDIA - STORM HYPER VELVET 2.0.0 THEME / ACCENT / FONT MANAGER
   9 ALL CAPS Themes, 13 Canonical Accents, 11 Canonical Fonts (Century Gothic default)
   SSOT: F:\STORM TEAM\standards\design_system_manifest.json
   ========================================================================== */

import { trackClientAction } from './achievements.js?v=1.9.0';

export const THEME_ENTRIES = [
  { key: 'midnight',  name: 'MIDNIGHT',      color: '#8b5cf6' },
  { key: 'night',     name: 'NIGHT',         color: '#06b6d4' },
  { key: 'dark',      name: 'DARK',          color: '#3b82f6' },
  { key: 'day',       name: 'DAY',           color: '#2563eb' },
  { key: 'fantasy',   name: 'FANTASY',       color: '#f59e0b' },
  { key: 'cyberpunk', name: 'CYBERPUNK',     color: '#ec4899' },
  { key: 'warhammer', name: 'WARHAMMER 40K', color: '#d97706' },
  { key: 'elemental', name: 'ELEMENTAL',     color: '#14b8a6' },
  { key: 'storm',     name: 'STORM',         color: '#06b6d4' }
];

export const THEMES = THEME_ENTRIES.map(t => t.name);

export const THEME_KEY_BY_NAME = Object.fromEntries(THEME_ENTRIES.map(t => [t.name, t.key]));
export const THEME_NAME_BY_KEY = Object.fromEntries(THEME_ENTRIES.map(t => [t.key, t.name]));

const LEGACY_THEME_MAP = {
  'STORM MIDNIGHT': 'midnight',
  'STORM NIGHT': 'night',
  'STORM DARK': 'dark',
  'STORM DAY': 'day',
  'STORM FANTASY': 'fantasy',
  'STORM CYBERPUNK': 'cyberpunk',
  'STORM WARHAMMER 40K': 'warhammer',
  'STORM ELEMENTAL': 'elemental',
  'STORM MATRIX': 'elemental',
  'STORM': 'storm'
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
  } catch (_) {}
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

function updateMetaThemeColor() {
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    if (currentAccent && currentAccent !== 'default' && ACCENT_META_COLORS[currentAccent]) {
      meta.setAttribute('content', ACCENT_META_COLORS[currentAccent]);
    } else {
      meta.setAttribute('content', THEME_META_COLORS[currentThemeKey] || '#8b5cf6');
    }
  } catch (_) {}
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
  } catch (_) {}
}

function syncIconGrids() {
  try {
    if (typeof window !== 'undefined' && window.StormUniformIconGrid) {
      document.querySelectorAll('.hv-icon-grid').forEach(grid => {
        window.StormUniformIconGrid.sync(grid, { maxLines: 3 });
      });
    }
  } catch (_) {}
}

function syncEcosystemProfile() {
  try {
    if (typeof window === 'undefined' || window.__STORM_BACKEND_ONLINE__ === false) return;
    if (window.location && window.location.protocol === 'file:') return;
    const payload = {
      design_system: 'STORM HYPER VELVET',
      design_system_version: '2.0.0',
      theme: currentThemeKey,
      accent: currentAccent === 'default' ? '#8b5cf6' : (ACCENT_META_COLORS[currentAccent] || '#8b5cf6'),
      font: currentFont,
      scale: currentUiScale,
      language: safeGetStorage('storm_lang', 'auto')
    };
    fetch('/api/user/ecosystem-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(() => {});
  } catch (_) {}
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
    trackClientAction('switch_theme', { themes_count: merged.length, theme: themeName });
  } catch (_) {}
}

export function syncThemeControlsUI(themeKey = currentThemeKey) {
  const normKey = normalizeThemeKey(themeKey);
  const displayName = THEME_NAME_BY_KEY[normKey] || 'MIDNIGHT';

  const profileThemeSelect = document.getElementById('profile-theme-select');
  if (profileThemeSelect && profileThemeSelect.value !== normKey) {
    profileThemeSelect.value = normKey;
  }

  const headerThemeSelect = document.getElementById('header-theme-select');
  if (headerThemeSelect && headerThemeSelect.value !== normKey) {
    headerThemeSelect.value = normKey;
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
  updateMetaThemeColor();
  try {
    const br = window.StormAndroidBridge || window.StormNativeApp;
    if (br && typeof br.setSystemBarTheme === 'function') {
      br.setSystemBarTheme(nextKey === 'day', nextKey === 'day' ? '#f4f6fb' : '#0d0b18');
    }
  } catch (_) {}
  syncIconGrids();

  if (options.fromUser || prevKey !== nextKey) {
    recordThemeHistoryAndAchievement(nextDisplay);
    if (options.fromUser) syncEcosystemProfile();
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('storm:theme-changed', {
      detail: { theme: nextDisplay, themeKey: nextKey, accent: currentAccent }
    }));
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
  if (options.fromUser) syncEcosystemProfile();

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
  if (options.fromUser) syncEcosystemProfile();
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
    if (options.fromUser) syncEcosystemProfile();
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
    if (options.fromUser) syncEcosystemProfile();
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
  } catch (_) {}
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
  } catch (_) {}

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
          import('./auth.js?v=1.9.0').then(m => m.showToast?.(`Тема оформления: ${THEME_NAME_BY_KEY[nextKey]}`, 'info')).catch(() => {});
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
          import('./auth.js?v=1.9.0').then(m => m.showToast?.(`Тема оформления: ${THEME_NAME_BY_KEY[nextKey]}`, 'info')).catch(() => {});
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
          import('./auth.js?v=1.9.0').then(m => m.showToast?.(`Акцент подсветки: ${label}`, 'info')).catch(() => {});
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
