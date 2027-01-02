/* ==========================================================================
   STORM MULTIMEDIA - ГЛАВНЫЙ КОНТРОЛЛЕР ПРИЛОЖЕНИЯ
   ========================================================================== */

// Фильтрация постороннего шума от балансеров, трекеров, прерванных промисов и служебных логов
(() => {
  const noisyPatterns = [
    'ERR_BLOCKED_BY_CLIENT',
    'AbortError',
    'play() request was interrupted',
    'safetyTimeOut',
    'close code=1006',
    'wasOpen=true',
    'PM count',
    'test ready',
    'fatal error',
    'ERR_CONTENT_LENGTH_MISMATCH',
    'ERR_CONNECTION_RESET',
    'Images loaded lazily',
    'beforeinstallprompt'
  ];

  const origWarn = console.warn;
  const origError = console.error;

  console.warn = function(...args) {
    const msg = args.map(a => String(a?.message || a)).join(' ');
    if (noisyPatterns.some(p => msg.includes(p))) return;
    origWarn.apply(console, args);
  };

  console.error = function(...args) {
    const msg = args.map(a => String(a?.message || a)).join(' ');
    if (noisyPatterns.some(p => msg.includes(p))) return;
    origError.apply(console, args);
  };

  window.addEventListener('error', (e) => {
    const msg = String(e?.message || '');
    if (noisyPatterns.some(p => msg.includes(p))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  });

  window.addEventListener('unhandledrejection', (e) => {
    const msg = String(e?.reason?.message || e?.reason || '');
    if (noisyPatterns.some(p => msg.includes(p))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  });
})();

import { initTheme, setTheme, setFont, setUiScale, getFont, getUiScale } from './theme.js?v=2.2.0';
import { setLanguage, applyTranslations, t } from './i18n.js?v=2.2.0';
import { checkAuth, login, register, logout, openProfileModal, closeProfileModal, closeAuthModal, registerAuthModalOpen, showToast, getUser, onAuthChanged, initProfileHandlers, bindAndSyncPlayerSettingsControls, openProfileSwitcherModal, getActiveProfile, isKidModeActive, updateFamilyHeaderUI, loginAsGuest, startTvDeviceCodeSession, stopTvDeviceCodeSession, fetchSavedAccounts, requestTelegramPasswordReset, confirmPasswordReset } from './auth.js?v=2.2.0';

// Centralized LIFO Escape Stack (Law 76 - ported from STORM MINERVA)
const stormEscapeStack = (typeof window !== 'undefined'
  ? (window.__STORM_ESCAPE_STACK__ = window.__STORM_ESCAPE_STACK__ || [])
  : []);

export function registerEscapeHandler(id, closeFn) {
  if (!id || typeof closeFn !== 'function') return;
  unregisterEscapeHandler(id);
  stormEscapeStack.push({ id, closeFn });
}

export function unregisterEscapeHandler(id) {
  for (let i = stormEscapeStack.length - 1; i >= 0; i--) {
    if (stormEscapeStack[i].id === id) {
      stormEscapeStack.splice(i, 1);
    }
  }
}

if (typeof window !== 'undefined') {
  window.registerEscapeHandler = registerEscapeHandler;
  window.unregisterEscapeHandler = unregisterEscapeHandler;
}
import { fetchUserBookmarks, getMemoryBookmarksCache, fetchContinueWatching, getLocalContinueWatching, qualifiesForContinueWatching, removeFromLocalContinueWatching, isDismissedFromContinueWatching, fetchWatchHistory, clearAllWatchHistory, fetchCustomLists, fetchCustomListDetails, deleteCustomListApi, createCustomCollection, addItemToCollection, removeItemFromCollection, saveBookmarkStatus, detectClientMediaType, detectClientYear, resolveMediaUserStatus, checkSeriesHasNewEpisodes, getSeriesCompletedMeta } from './bookmarks.js?v=2.2.0';
let _baselineMod = null;
let _baselineModPromise = null;
function loadBaselineCatalogMod() {
  if (_baselineMod) return Promise.resolve(_baselineMod);
  return (_baselineModPromise ||= import('./catalog-baseline.js?v=2.2.0').then(m => (_baselineMod = m)).catch(() => null));
}
function getBaselineCatalog(category) {
  if (_baselineMod && typeof _baselineMod.getBaselineCatalog === 'function') {
    return _baselineMod.getBaselineCatalog(category);
  }
  if (typeof window !== 'undefined' && window.__STORM_BACKEND_ONLINE__ === false) {
    loadBaselineCatalogMod();
  }
  return [];
}
function searchBaselineCatalog(q) {
  if (_baselineMod && typeof _baselineMod.searchBaselineCatalog === 'function') {
    return _baselineMod.searchBaselineCatalog(q);
  }
  if (typeof window !== 'undefined' && window.__STORM_BACKEND_ONLINE__ === false) {
    loadBaselineCatalogMod();
  }
  return [];
}
import { getStatusIconSvg } from './status-icons.js?v=2.2.0';
import { stormIcon, stripLeadingEmoji, getGenreIconSvg, getCountryIconSvg, getSourceIconSvg } from './storm-icons.js?v=2.2.0';
import { initFormFactorEngine } from './form-factor.js?v=2.2.0';

const _ico = (name, size = 15, cls = '') => {
  const fn = typeof stormIcon === 'function'
    ? stormIcon
    : (typeof window !== 'undefined' ? (window.stormIcon || window.StormIcons?.stormIcon) : null);
  return typeof fn === 'function' ? fn(name, size, cls) : '';
};

const _genreIco = (name, size = 14) => {
  const fn = typeof getGenreIconSvg === 'function'
    ? getGenreIconSvg
    : (typeof window !== 'undefined' ? window.StormIcons?.getGenreIconSvg : null);
  return typeof fn === 'function' ? fn(name, size) : _ico('film', size);
};

const _countryIco = (idOrName, size = 14) => {
  const fn = typeof getCountryIconSvg === 'function'
    ? getCountryIconSvg
    : (typeof window !== 'undefined' ? window.StormIcons?.getCountryIconSvg : null);
  return typeof fn === 'function' ? fn(idOrName, size) : _ico('globe', size);
};

const _sourceIco = (id, size = 14) => {
  const fn = typeof getSourceIconSvg === 'function'
    ? getSourceIconSvg
    : (typeof window !== 'undefined' ? window.StormIcons?.getSourceIconSvg : null);
  return typeof fn === 'function' ? fn(id, size) : _ico('globe', size);
};

// Ленивая подгрузка тяжёлых подсистем по требованию (Code-Splitting: -75% стартового JS)
const STORM_ASSET_VER = '2.2.0';

let _playerModLoaded = null;
let _playerModPromise = null;
const loadPlayerModule = () => (_playerModPromise ||= import(`./player.js?v=${STORM_ASSET_VER}`).then(m => (_playerModLoaded = m)));

const openPlayerModal = async (...args) => {
  const m = _playerModLoaded || await loadPlayerModule();
  return m.openPlayerModal(...args);
};
const closePlayerModal = (...args) => {
  if (_playerModLoaded) return _playerModLoaded.closePlayerModal(...args);
  document.getElementById('cinema-modal')?.classList.remove('is-open');
};
const setSleepTimer = async (...args) => {
  const m = _playerModLoaded || await loadPlayerModule();
  return m.setSleepTimer(...args);
};
const cancelSleepTimer = (...args) => {
  if (_playerModLoaded) return _playerModLoaded.cancelSleepTimer(...args);
};
const getSleepTimerRemaining = () => (_playerModLoaded ? _playerModLoaded.getSleepTimerRemaining() : 0);

function checkIfMediaIsSeries(media) {
  if (_playerModLoaded && typeof _playerModLoaded.checkIfMediaIsSeries === 'function') {
    return _playerModLoaded.checkIfMediaIsSeries(media);
  }
  if (!media) return false;
  const titleLower = String(media.title || media.name || '').toLowerCase();
  if (titleLower.includes('обитель зла') && (titleLower.includes('мутация') || titleLower.includes('вендетта') || titleLower.includes('вырождение') || titleLower.includes('проклятие') || titleLower.includes('остров смерти') || titleLower.includes('resident evil'))) {
    return false;
  }
  const isMonsterCartoonOrMovie = [
    'корпорация монстров', 'университет монстров', 'монстры на каникулах',
    'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
  ].some(m => titleLower === m || titleLower.startsWith(m + ' ') || titleLower.includes(m));
  const isExplicitSeriesTitle = !isMonsterCartoonOrMovie && (
    titleLower === 'монстры' || titleLower.startsWith('монстры ') || titleLower.startsWith('монстры:') ||
    titleLower === 'монстр' || titleLower.startsWith('монстр ') || titleLower.startsWith('монстр:') ||
    titleLower.includes('менталист') || titleLower.includes('the mentalist') ||
    titleLower.includes('дневники вампира') || titleLower.includes('vampire diaries') ||
    titleLower.includes('рик и морти') || titleLower.includes('rick and morty') ||
    titleLower.includes('гриффины') || titleLower.includes('симпсоны') || titleLower.includes('южный парк') ||
    /сезон\s*\d+/i.test(titleLower) || /\b(s\d+|season\s*\d+)\b/i.test(titleLower)
  );
  if (isExplicitSeriesTitle) return true;
  const isExplicitMovie = media.media_type === 'movie' || media.type === 'movie' ||
                          media.media_type === 'cartoon' || media.media_type === 'anime-movie' ||
                          media.category === 'Фильм' || media.category === 'фильм' ||
                          media.category === 'Мультфильм';
  if (isExplicitMovie) return false;
  if ((typeof media.seasons === 'number' && media.seasons > 1) ||
      (Array.isArray(media.seasons) && media.seasons.length > 1) ||
      (Array.isArray(media.episodes) && media.episodes.length > 1) ||
      (media.rutube_id && (media.seasons || media.episodes)) ||
      (parseInt(media.total_episodes, 10) || 0) > 1 ||
      (parseInt(media.episode, 10) || 0) > 1 ||
      (parseInt(media.season, 10) || 0) > 1 ||
      ((media.source === 'anilibria' || media.source === 'anixart') && media.media_type !== 'anime-movie')) {
    return true;
  }
  const linkStr = String(media.link || media.url || '');
  return media.media_type === 'series' || media.media_type === 'tv' ||
         media.media_type === 'cartoon-series' || media.media_type === 'anime-series' ||
         media.category === 'Сериал' || media.category === 'сериал' ||
         media.category === 'Аниме-сериал' || media.category === 'Мультсериал' ||
         linkStr.includes('serial') || linkStr.includes('fan-serials');
}

let _gamepadModPromise = null;
const loadGamepadTvModule = () => (_gamepadModPromise ||= import(`./gamepad-tv.js?v=${STORM_ASSET_VER}`));
const initGamepadAndTvMode = (...args) => loadGamepadTvModule().then(m => m.initGamepadAndTvMode(...args)).catch(() => {});
const toggleTvMode = (...args) => loadGamepadTvModule().then(m => m.toggleTvMode(...args)).catch(() => {});

let _voiceModPromise = null;
let _voiceCallbacks = null;
let _voiceInitialized = false;
const initVoiceAssistant = (callbacks) => {
  _voiceCallbacks = callbacks;
};
const toggleVoiceListening = async (...args) => {
  const m = await (_voiceModPromise ||= import(`./voice-assistant.js?v=${STORM_ASSET_VER}`));
  if (!_voiceInitialized && _voiceCallbacks) {
    _voiceInitialized = true;
    m.initVoiceAssistant(_voiceCallbacks);
  }
  return m.toggleVoiceListening(...args);
};
if (typeof window !== 'undefined') {
  window.triggerStormVoiceAssistant = toggleVoiceListening;
  if (!window._stormEarlyAndroidVoiceBound) {
    window._stormEarlyAndroidVoiceBound = true;
    window.addEventListener('storm:android-voice-result', (ev) => {
      (_voiceModPromise ||= import(`./voice-assistant.js?v=${STORM_ASSET_VER}`)).then(m => {
        if (!_voiceInitialized && _voiceCallbacks) {
          _voiceInitialized = true;
          m.initVoiceAssistant(_voiceCallbacks);
        }
        if (typeof m.handleAndroidVoiceResultEvent === 'function') {
          m.handleAndroidVoiceResultEvent(ev);
        }
      }).catch(() => {});
    });
    window.addEventListener('storm:android-voice-partial', (ev) => {
      (_voiceModPromise ||= import(`./voice-assistant.js?v=${STORM_ASSET_VER}`)).then(m => {
        if (!_voiceInitialized && _voiceCallbacks) {
          _voiceInitialized = true;
          m.initVoiceAssistant(_voiceCallbacks);
        }
        m.handleAndroidVoicePartialEvent?.(ev);
      }).catch(() => {});
    });
    window.addEventListener('storm:android-voice-unavailable', () => {
      (_voiceModPromise ||= import(`./voice-assistant.js?v=${STORM_ASSET_VER}`)).then(m => {
        if (!_voiceInitialized && _voiceCallbacks) {
          _voiceInitialized = true;
          m.initVoiceAssistant(_voiceCallbacks);
        }
        if (typeof m.startWebAudioFallbackFromNative === 'function') {
          m.startWebAudioFallbackFromNative();
        }
      }).catch(() => {});
    });
  }
}

let _syncModPromise = null;
const renderSyncModalContent = (...args) => (_syncModPromise ||= import(`./sync-service.js?v=${STORM_ASSET_VER}`)).then(m => m.renderSyncModalContent(...args)).catch(() => {});

let _roomsModPromise = null;
const loadWatchTogetherModule = () => (_roomsModPromise ||= import(`./watch-together.js?v=${STORM_ASSET_VER}`));
const ensureWatchTogetherModule = () => loadWatchTogetherModule();
const joinWatchRoom = (...args) => loadWatchTogetherModule().then(m => m.joinWatchRoom(...args));
const createWatchRoom = (...args) => loadWatchTogetherModule().then(m => m.createWatchRoom(...args));
const fetchPublicWatchRooms = (...args) => loadWatchTogetherModule().then(m => m.fetchPublicWatchRooms(...args)).catch(() => []);

let _recommenderModPromise = null;
const openNeuralRecommenderModal = (...args) => (_recommenderModPromise ||= import(`./neural-recommender.js?v=${STORM_ASSET_VER}`)).then(m => m.openNeuralRecommenderModal(...args)).catch(() => {});

let _calendarModPromise = null;
const loadCalendarModule = () => (_calendarModPromise ||= import(`./release-calendar.js?v=${STORM_ASSET_VER}`));
const openReleaseCalendarModal = (...args) => loadCalendarModule().then(m => m.openReleaseCalendarModal(...args)).catch(() => {});
const openLiveTvEpgModal = (...args) => loadCalendarModule().then(m => m.openLiveTvEpgModal(...args)).catch(() => {});

let _remoteModPromise = null;
const openRemoteQrModal = (...args) => (_remoteModPromise ||= import(`./storm-remote.js?v=${STORM_ASSET_VER}`)).then(m => m.openRemoteQrModal(...args)).catch(() => {});

let _adminModPromise = null;
const initAdminDashboard = () => {
  const adminBtn = document.getElementById('admin-dashboard-btn');
  if (adminBtn) {
    adminBtn.onclick = () => (_adminModPromise ||= import(`./admin-dashboard.js?v=${STORM_ASSET_VER}`)).then(m => m.openAdminDashboardModal()).catch(() => {});
  }
};

let _offlineModPromise = null;
const loadOfflineModule = () => (_offlineModPromise ||= import(`./offline-storage.js?v=${STORM_ASSET_VER}`));
const renderOfflineLibrary = (...args) => loadOfflineModule().then(m => m.renderOfflineLibrary(...args)).catch(() => {});
const saveMediaForOffline = (...args) => loadOfflineModule().then(m => m.saveMediaForOffline(...args)).catch(() => {});

let _updaterModPromise = null;
const checkForUpdates = (...args) => (_updaterModPromise ||= import(`./updater.js?v=${STORM_ASSET_VER}`)).then(m => m.checkForUpdates(...args)).catch(() => {});

let _achModPromise = null;
const trackClientAction = (action, meta) => (_achModPromise ||= import(`./achievements.js?v=${STORM_ASSET_VER}`)).then(m => m.trackClientAction?.(action, meta)).catch(() => {});

const STORM_NAV_STATE_KEY = 'storm_nav_state_v1';
const STORM_FULL_HISTORY_KEY = 'storm_full_watch_history_v1';

function loadSavedNavState() {
  try {
    const raw = sessionStorage.getItem(STORM_NAV_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return {};
}

function saveCurrentNavState() {
  try {
    sessionStorage.setItem(STORM_NAV_STATE_KEY, JSON.stringify({
      tab: currentTab || 'home',
      page: currentPage || 1,
      bookmarkSubTab: currentBookmarkSubTab || 'all',
      searchQuery: searchQuery || ''
    }));
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function getFullWatchHistoryList() {
  try {
    const raw = localStorage.getItem(STORM_FULL_HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

export function recordStormWatchHistoryItem(mediaItem, extra = {}) {
  if (!mediaItem || (!mediaItem.id && !mediaItem.media_id) || !mediaItem.title) return;
  if (localStorage.getItem('storm_save_history') === 'false') return;
  try {
    const list = getFullWatchHistoryList();
    const idStr = String(mediaItem.media_id || mediaItem.id);
    const titleStr = String(mediaItem.title || '').trim();
    if (!titleStr || titleStr.includes('FANFILM4K')) return;
    const normTitle = titleStr.toLowerCase().replace(/ё/g, 'е').trim();
    const entry = {
      id: idStr,
      media_id: idStr,
      source: mediaItem.source || 'tmdb',
      title: titleStr,
      original_title: mediaItem.original_title || '',
      poster: mediaItem.poster || mediaItem.poster_url || '',
      media_type: mediaItem.media_type || 'movie',
      year: mediaItem.year || '',
      season: extra.season || mediaItem.season || 1,
      episode: extra.episode || mediaItem.episode || 1,
      progress_percent: typeof extra.progress_percent === 'number' ? extra.progress_percent : (mediaItem.progress_percent || 0),
      viewed_at: Date.now()
    };
    const filtered = list.filter(x => x && String(x.id || x.media_id) !== idStr && String(x.title || '').toLowerCase().replace(/ё/g, 'е').trim() !== normTitle);
    filtered.unshift(entry);
    localStorage.setItem(STORM_FULL_HISTORY_KEY, JSON.stringify(filtered.slice(0, 200)));
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function clearStormWatchHistoryList() {
  try {
    localStorage.removeItem(STORM_FULL_HISTORY_KEY);
  } catch (_) { /* storm-monolith handled */ void _; }
}

if (typeof window !== 'undefined') {
  window.recordStormWatchHistoryItem = recordStormWatchHistoryItem;
  window.getFullWatchHistoryList = getFullWatchHistoryList;
  window.clearStormWatchHistoryList = clearStormWatchHistoryList;
}

const _initialNavState = loadSavedNavState();
let currentTab = _initialNavState.tab || 'home';
let currentViewMode = localStorage.getItem('storm_view_mode') || 'grid';
let currentCardDensity = localStorage.getItem('storm_card_density') || 'standard';
if (currentCardDensity === 'normal') currentCardDensity = 'standard';
let isHomeCustomViewActive = (currentViewMode !== 'grid');
let inPageQuickQuery = '';
let only4KQuickFilter = false;
let currentSource = 'all';
let currentSort = 'newest';
let currentGenre = 'all';
let currentCountry = 'all';
let currentYear = 'all';
let currentRating = 0;
let currentStatusFilter = 'all';
let currentBookmarkSubTab = _initialNavState.bookmarkSubTab || 'all';
let cachedCustomLists = [];
let activeViewingCustomList = null;
let currentPage = _initialNavState.page || 1;
let totalCatalogItems = 0;
let totalCatalogPages = 1;
let currentItems = [];
let rawCatalogItems = [];
let allSearchResults = [];
let searchQuery = _initialNavState.searchQuery || '';
let hoverPreviewTimer = null;
let hoverCloseTimer = null;
let cachedContinueHistory = null;
let isBottomNavInitialized = false;

export const clientTabCache = new Map();

const _stormSessionTabCache = new Map();

let cachedIsTvOrLowRam = false;
let cachedIsMobileVp = false;

function refreshPerfEnvFlags() {
  try {
    const br = (typeof window !== 'undefined') ? (window.StormAndroidBridge || window.StormNativeApp) : null;
    const tier = (typeof window !== 'undefined' && typeof window.getStormPerfTier === 'function')
      ? window.getStormPerfTier()
      : (typeof window !== 'undefined' ? window.StormHyperion?.getPerfTier?.() : '');
    const lowPowerAttr = typeof document !== 'undefined' && document.documentElement?.getAttribute('data-low-power-pref') === 'true';
    const isTv = Boolean(
      (typeof document !== 'undefined' && document.body && document.body.classList.contains('tv-mode')) ||
      (br && typeof br.isTvDevice === 'function' && br.isTvDevice())
    );
    const isLowRam = Boolean(
      tier === 'low' ||
      lowPowerAttr ||
      (br && typeof br.isLowRamDevice === 'function' && br.isLowRamDevice()) ||
      (typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 3)
    );
    cachedIsTvOrLowRam = Boolean(isTv || isLowRam);
    cachedIsMobileVp = Boolean((typeof window !== 'undefined' && (window.innerWidth || 1024) <= 768) || isCleanMobileMode());
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function isLowPowerDevice() {
  if (typeof document !== 'undefined') {
    if (document.body?.classList.contains('tv-mode')) return true;
    if (document.documentElement?.getAttribute('data-low-power-pref') === 'true') return true;
  }
  if (typeof window !== 'undefined' && typeof window.getStormPerfTier === 'function') {
    if (window.getStormPerfTier() === 'low') return true;
  }
  return cachedIsTvOrLowRam;
}

function setLruMapEntry(map, key, val) {
  if (!map) return;
  const maxEntries = isLowPowerDevice() ? 6 : 12;
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

try {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && (k.startsWith('storm_cat_cache_') || k.startsWith('storm_cal_'))) {
      localStorage.removeItem(k);
    }
  }
} catch (_) { /* storm-monolith handled */ void _; }

export function getPersistentTabCache(key) {
  const cached = _stormSessionTabCache.get(key);
  if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
    _stormSessionTabCache.delete(key);
    _stormSessionTabCache.set(key, cached);
    return cached;
  }
  return null;
}

export function setPersistentTabCache(key, data) {
  if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
  setLruMapEntry(_stormSessionTabCache, key, {
    items: data.items.slice(0, 30),
    totalItems: data.totalItems || data.items.length,
    totalPages: data.totalPages || 1,
    timestamp: Date.now()
  });
}

export async function refreshContinueWatchingCache() {
  try {
    cachedContinueHistory = await fetchContinueWatching();
  } catch {
    cachedContinueHistory = getLocalContinueWatching();
  }
  invalidateWatchedCardKeysCache();
  return cachedContinueHistory;
}

export function isStormNativeApp() {
  if (typeof window === 'undefined') return false;
  return /StormMultimediaApp/i.test(navigator.userAgent) ||
         window.location.protocol === 'file:' ||
         Boolean(window.StormNativeApp || window.StormAndroidBridge);
}

export function isCleanMobileMode() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    if (window.StormAndroidBridge?.isTvDevice?.() || window.StormNativeApp?.isTvDevice?.()) {
      return false;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  if (document.body && (document.body.classList.contains('tv-mode') || document.body.classList.contains('form-factor-tv') || document.body.classList.contains('form-factor-desktop'))) {
    return false;
  }
  if (document.body && document.body.classList.contains('form-factor-mobile')) return true;
  const w = window.innerWidth || document.documentElement.clientWidth || 1024;
  const h = window.innerHeight || document.documentElement.clientHeight || 768;
  return w <= 768 || (h <= 500 && w <= 960) || (isStormNativeApp() && w <= 960);
}

// DEF-017: Universal Viewport Budget Guard (ported from STORM MINERVA v1.1.33)
// Scrollable vertical lists MUST ALWAYS occupy >50% of mobile/portrait viewport height
let _budgetRafId = 0;

// Single owner for --storm-sticky-h is storm-monolith.js (zero duplicate scroll/ResizeObserver)
export function syncStickyHeaderOffset() {
  if (typeof window !== 'undefined' && window.StormHyperion && typeof window.StormHyperion.syncStickyHeaderOffset === 'function') {
    window.StormHyperion.syncStickyHeaderOffset();
  }
}

export function enforceScrollableViewportBudget() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.body) {
    document.body.classList.toggle('clean-mobile-mode', isCleanMobileMode());
  }
  const vh = window.innerHeight || document.documentElement.clientHeight || 0;
  const vw = window.innerWidth || document.documentElement.clientWidth || 0;
  if (!vh) return;
  const hdr = document.getElementById('storm-sticky-header-container');
  if (!hdr) return;

  let dockH = 0;
  const dockEl = document.getElementById('storm-bottom-nav') || document.getElementById('hypBottomDock');
  if (dockEl) {
    const dockStyle = window.getComputedStyle(dockEl);
    if (dockStyle.display !== 'none' && dockStyle.visibility !== 'hidden') {
      dockH = dockEl.getBoundingClientRect().height || 0;
    }
  }

  const isPortrait = Boolean(window.matchMedia && window.matchMedia('(orientation: portrait)').matches);
  const isCompactViewport = vw <= 1180 || vh <= 760 || isPortrait;
  const hdrH = hdr.getBoundingClientRect().height || 0;
  const totalPinnedChrome = hdrH + dockH;
  const shouldUnpin = isCompactViewport || (totalPinnedChrome > vh * 0.38);
  const isCurrentlyUnpinned = hdr.getAttribute('data-sticky-unpinned') === 'true';

  if (shouldUnpin && !isCurrentlyUnpinned) {
    hdr.setAttribute('data-sticky-unpinned', 'true');
  } else if (!shouldUnpin && isCurrentlyUnpinned) {
    hdr.removeAttribute('data-sticky-unpinned');
  }
  syncStickyHeaderOffset();
}

function scheduleViewportBudgetCheck() {
  if (_budgetRafId) return;
  _budgetRafId = requestAnimationFrame(() => {
    _budgetRafId = 0;
    enforceScrollableViewportBudget();
  });
}

// P2-205: Mobile horizontal subnav/tab strip auto-scroll helper
export function scrollActiveStripItemIntoView(container, activeSelector = '.active, .is-active') {
  if (!container) return;
  const activeEl = container.querySelector(activeSelector);
  if (!activeEl) return;
  try {
    if (container.scrollWidth > container.clientWidth + 4) {
      const cRect = container.getBoundingClientRect();
      const aRect = activeEl.getBoundingClientRect();
      const targetLeft = container.scrollLeft + (aRect.left - cRect.left) - ((cRect.width - aRect.width) / 2);
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      const clamped = Math.max(0, Math.min(maxScroll, targetLeft));
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ left: clamped, behavior: 'smooth' });
      } else {
        container.scrollLeft = clamped;
      }
    }
  } catch (_) {
    try {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    } catch (_) { /* storm-monolith handled */ void _; }
  }
}

if (typeof window !== 'undefined') {
  window.enforceScrollableViewportBudget = enforceScrollableViewportBudget;
  window.scrollActiveStripItemIntoView = scrollActiveStripItemIntoView;
}

const MOBILE_SECTION_TITLES = {
  new: 'Новинки',
  home: 'Популярное',
  movies: 'Фильмы',
  series: 'Сериалы',
  cartoons: 'Мультфильмы',
  'cartoon-series': 'Мультсериалы',
  'anime-movies': 'Аниме-фильмы',
  'anime-series': 'Аниме-сериалы',
  continue: 'Продолжить просмотр',
  bookmarks: 'Закладки',
  history: 'История просмотров',
  offline: 'Офлайн-просмотр'
};

export function syncMobileHeaderState(customTitle = '') {
  const titleEl = document.getElementById('storm-mobile-section-title');
  if (titleEl) {
    if (customTitle) {
      titleEl.textContent = customTitle;
    } else if (searchQuery && searchQuery.trim().length >= 2) {
      titleEl.textContent = `Поиск: ${searchQuery.trim()}`;
    } else if (currentTab === 'bookmarks' && currentBookmarkSubTab === 'history') {
      titleEl.textContent = 'История просмотров';
    } else {
      titleEl.textContent = MOBILE_SECTION_TITLES[currentTab] || 'Новинки';
    }
  }
  const activeDrawerKey = (currentTab === 'bookmarks' && currentBookmarkSubTab === 'history') ? 'history' : currentTab;
  document.querySelectorAll('.mobile-drawer-cat-btn[data-drawer-tab]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.drawerTab === activeDrawerKey);
  });
}

async function startStormApp() {
  if (window.__STORM_APP_BOOTED__) return;
  window.__STORM_APP_BOOTED__ = true;
  try {
    initCollapsibleLegalFooter();
    if (isStormNativeApp()) {
      document.body.classList.add('is-native-app');
    }
    const defaultNarrowCols = (typeof window !== 'undefined' && window.innerWidth <= 374) ? '2' : '3';
    const savedCols = localStorage.getItem('storm_mobile_cols') || defaultNarrowCols;
    document.body.dataset.mobileCols = savedCols;
    if (isCleanMobileMode() && (!_initialNavState || !_initialNavState.tab || _initialNavState.tab === 'home') && !window.location.hash && !(searchQuery && searchQuery.trim().length >= 2)) {
      currentTab = localStorage.getItem('storm_mobile_start_tab') || 'new';
    }
    document.body.dataset.activeTab = currentTab || 'home';
    document.body.dataset.catalogLayout = getResolvedCatalogLayout();
    document.body.dataset.cardDensity = currentCardDensity || 'standard';
    syncMobileHeaderState();
    refreshPerfEnvFlags();
  } catch (_) { /* storm-monolith handled */ void _; }

  // 1. Немедленная инициализация темы и языка
  try { initTheme(); } catch (e) { console.warn('initTheme error:', e); }
  try { applyTranslations(); } catch (e) { console.warn('applyTranslations error:', e); }

  // 2. Мгновенная отрисовка каталога (восстановление вкладки и поиска после F5 без сброса на главную)
  try {
    document.querySelectorAll('.storm-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === currentTab);
    });
    document.querySelectorAll('.storm-mobile-nav-item').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === currentTab);
    });
    if (searchQuery && searchQuery.trim().length >= 2) {
      const sInput = document.getElementById('global-search-input');
      if (sInput) sInput.value = searchQuery;
      const clearBtn = document.getElementById('search-clear-btn');
      if (clearBtn) clearBtn.classList.add('is-visible');
      Promise.resolve(executeSearch(searchQuery)).catch((err) => {
        console.warn('Initial executeSearch error:', err);
      });
    } else {
      Promise.resolve(loadCurrentTab()).catch((err) => {
        console.warn('Initial loadCurrentTab async error:', err);
        try { renderFilteredCatalog(); } catch (_) { /* storm-monolith handled */ void _; }
      });
    }
    // Фоновый предзагрузчик baseline-каталога для мгновенного старта и переключения вкладок без вечных скелетонов
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => { loadBaselineCatalogMod(); }, { timeout: 500 });
    } else {
      setTimeout(() => { loadBaselineCatalogMod(); }, 180);
    }
  } catch (e) {
    console.warn('Initial loadCurrentTab error:', e);
  }

  // 3. Отказоустойчивая инициализация подсистем интерфейса в изолированных error boundary
  try {
    document.body.dataset.cardDensity = currentCardDensity || 'standard';
  } catch (_) { /* storm-monolith handled */ void _; }
  try { initPwaServiceWorker(); } catch (e) { console.warn('initPwaServiceWorker error:', e); }
  try { initViewModes(); } catch (e) { console.warn('initViewModes error:', e); }
  try { initTabs(); } catch (e) { console.warn('initTabs error:', e); }
  try { initBottomNav(); } catch (e) { console.warn('initBottomNav error:', e); }
  try { initFilterSheet(); } catch (e) { console.warn('initFilterSheet error:', e); }
  try { initCardActionSheet(); } catch (e) { console.warn('initCardActionSheet error:', e); }
  try { initSearch(); } catch (e) { console.warn('initSearch error:', e); }
  try { initLiveSearchSuggestions(); } catch (e) { console.warn('initLiveSearchSuggestions error:', e); }
  try { initStormTooltips(); } catch (e) { console.warn('initStormTooltips error:', e); }
  try { initScrollToTop(); } catch (e) { console.warn('initScrollToTop error:', e); }
  try {
    window.addEventListener('scroll', () => {
      if (activeHoverPreviewEl) hideCardHoverPreview();
    }, { passive: true });
    window.addEventListener('storm:tv-mode-changed', () => {
      refreshPerfEnvFlags();
    }, { passive: true });
    window.addEventListener('storm:memory-trim', (ev) => {
      clientTabCache.clear();
      _stormSessionTabCache.clear();
      invalidateWatchedCardKeysCache();
      hideCardHoverPreview();
      if (typeof window.__invalidateTvFocusableCache === 'function') {
        window.__invalidateTvFocusableCache();
      }
      if (ev && ev.detail && ev.detail.aggressive) {
        document.querySelectorAll('.storm-modal-backdrop:not(.is-open) img').forEach(img => {
          if (img.getAttribute('src') && !img.getAttribute('data-orig-src')) {
            img.setAttribute('data-orig-src', img.getAttribute('src'));
            img.removeAttribute('src');
          }
        });
      }
    });
  } catch (_) { /* storm-monolith handled */ void _; }
  try { initFilterDropdowns(); } catch (e) { console.warn('initFilterDropdowns error:', e); }
  try { initModals(); } catch (e) { console.warn('initModals error:', e); }
  try { initProfileHandlers(); } catch (e) { console.warn('initProfileHandlers error:', e); }
  try { initStormCustomSelects(); } catch (e) { console.warn('initStormCustomSelects error:', e); }
  try { initNewCyberFeatures(); } catch (e) { console.warn('initNewCyberFeatures error:', e); }
  try { initAdminDashboard(); } catch (e) { console.warn('initAdminDashboard error:', e); }
  try {
    enforceScrollableViewportBudget();
    setTimeout(enforceScrollableViewportBudget, 100);
    setTimeout(enforceScrollableViewportBudget, 360);
    window.addEventListener('resize', () => {
      refreshPerfEnvFlags();
      scheduleViewportBudgetCheck();
      if ((window.innerWidth || 1280) <= 1024) {
        scrollActiveStripItemIntoView(document.querySelector('.storm-tabs-inner'));
        scrollActiveStripItemIntoView(document.getElementById('bookmarks-subnav-container'));
      }
    }, { passive: true });
    window.addEventListener('orientationchange', () => {
      refreshPerfEnvFlags();
      scheduleViewportBudgetCheck();
      setTimeout(() => {
        scrollActiveStripItemIntoView(document.querySelector('.storm-tabs-inner'));
        scrollActiveStripItemIntoView(document.getElementById('bookmarks-subnav-container'));
      }, 120);
    }, { passive: true });
    window.addEventListener('storm:layout-changed', () => {
      refreshPerfEnvFlags();
      scheduleViewportBudgetCheck();
    }, { passive: true });
    requestAnimationFrame(() => {
      scrollActiveStripItemIntoView(document.querySelector('.storm-tabs-inner'));
    });
  } catch (e) { console.warn('Viewport budget init error:', e); }

// 4. Постоянная телеметрия присутствия (Site-wide Presence Ping)
let hasSentInitialPresence = false;
function sendUserPresencePing() {
  try {
    const token = (typeof getToken === 'function' ? getToken() : null) || localStorage.getItem('storm_token') || sessionStorage.getItem('storm_token');
    if (!token || token.startsWith('offline_') || token.startsWith('guest_')) return;
    if (document.hidden) return;

    if (!hasSentInitialPresence && window.__STORM_BOOTSTRAP_DATA__ && window.__STORM_BOOTSTRAP_DATA__.authenticated) {
      hasSentInitialPresence = true;
      return;
    }
    hasSentInitialPresence = true;

    fetch('/api/auth/me', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      credentials: 'same-origin'
    }).catch(() => {});
  } catch (_) { /* storm-monolith handled */ void _; }
}

sendUserPresencePing();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) sendUserPresencePing();
}, { passive: true });
window.addEventListener('focus', () => sendUserPresencePing(), { passive: true });
setInterval(sendUserPresencePing, 60 * 1000);

  try { initDynamicMediaIsland(); } catch (e) { console.warn('initDynamicMediaIsland error:', e); }
  try { updateFamilyProfileHeader(); } catch (e) { console.warn('updateFamilyProfileHeader error:', e); }

  // Автоматическая динамическая предзагрузка и синхронизация истории и закладок из БД на старте
  try {
    Promise.allSettled([
      refreshContinueWatchingCache(),
      fetchUserBookmarks()
    ]).then(() => {
      const prevHomeKey = lastRenderedHomeKey;
      lastRenderedHomeKey = '';
      syncAllRenderedCardsDynamicState();
      const shouldFullRerender = currentTab === 'home' && !document.body.classList.contains('tv-mode') && !prevHomeKey;
      if (rawCatalogItems.length > 0 && rawCatalogItemsTab === currentTab && shouldFullRerender) {
        renderFilteredCatalog();
      }
    }).catch(() => {});
  } catch (_) { /* storm-monolith handled */ void _; }

  try {
    window.addEventListener('storm:db-hydrated', () => {
      invalidateWatchedCardKeysCache();
      const hydratedLayout = getResolvedCatalogLayout();
      applyUnifiedCatalogLayout(hydratedLayout, {
        skipRender: rawCatalogItems.length === 0 || rawCatalogItemsTab !== currentTab,
        preserveHomeRails: currentTab === 'home' && !isCleanMobileMode() && !['compact-grid', 'compact-list', 'detailed-list', 'table'].includes(hydratedLayout)
      });
    });

    onAuthChanged(() => {
      invalidateWatchedCardKeysCache();
      try { updateFamilyProfileHeader(); } catch (_) { /* storm-monolith handled */ void _; }
      try { updateMobileDrawerUser(); } catch (_) { /* storm-monolith handled */ void _; }
      Promise.allSettled([
        refreshContinueWatchingCache(),
        fetchUserBookmarks()
      ]).then(() => {
        invalidateWatchedCardKeysCache();
        lastRenderedHomeKey = '';
        syncAllRenderedCardsDynamicState();
        if (currentTab === 'bookmarks' || currentTab === 'continue' || currentTab === 'history') {
          loadCurrentTab();
        } else if (rawCatalogItemsTab === currentTab) {
          renderFilteredCatalog();
        }
      }).catch(() => {});
    });

    window.addEventListener('storm:dynamic-state-sync', () => {
      invalidateWatchedCardKeysCache();
      syncAllRenderedCardsDynamicState();
    });

    document.addEventListener('visibilitychange', () => {
      const isHidden = document.hidden || document.visibilityState === 'hidden';
      document.body.classList.toggle('storm-tab-hidden', isHidden);
      if (!isHidden) {
        Promise.allSettled([refreshContinueWatchingCache(), fetchUserBookmarks()])
          .then(() => syncAllRenderedCardsDynamicState())
          .catch(() => {});
      }
    });
  } catch (_) { /* storm-monolith handled */ void _; }

  // Динамическое автоматическое обновление закладок и списков без перезагрузки
  try {
    window.addEventListener('storm:bookmarks-updated', (e) => {
      invalidateWatchedCardKeysCache();
      lastRenderedHomeKey = '';
      const isSearching = Boolean(searchQuery && searchQuery.trim().length >= 2);
      if (e.detail?.deleted) {
        const deletedId = String(e.detail.mediaId || '');
        const deletedTitle = normalizeMediaTitle(e.detail.title || '');
        rawCatalogItems.forEach(x => {
          if (String(x.id) === deletedId || (deletedTitle && normalizeMediaTitle(x.title, x.original_title) === deletedTitle)) {
            x.user_status = null;
          }
        });
        updateCardsInDOM(deletedId, e.detail.title, null, false);
      } else if (e.detail?.mediaData && e.detail?.status) {
        const updatedId = String(e.detail.mediaData.id || e.detail.mediaData.media_id);
        const updatedTitle = normalizeMediaTitle(e.detail.mediaData.title || '');
        const st = e.detail.status;
        rawCatalogItems.forEach(x => {
          if (String(x.id) === updatedId || (updatedTitle && normalizeMediaTitle(x.title, x.original_title) === updatedTitle)) {
            x.user_status = st;
          }
        });
        updateCardsInDOM(updatedId, e.detail.mediaData.title, st, st === 'completed');
      }

      if (!isSearching && (currentTab === 'bookmarks' || currentTab === 'continue')) {
        loadCurrentTab();
      } else if (rawCatalogItemsTab === currentTab) {
        renderFilteredCatalog();
      }
    });

    window.addEventListener('storm:series-status-changed', (e) => {
      const { mediaId, status } = e.detail || {};
      if (!mediaId || !status) return;
      invalidateWatchedCardKeysCache();
      lastRenderedHomeKey = '';
      const isSearching = Boolean(searchQuery && searchQuery.trim().length >= 2);
      rawCatalogItems.forEach(x => {
        if (String(x.id) === String(mediaId)) {
          x.user_status = status;
        }
      });
      updateCardsInDOM(mediaId, '', status, status === 'completed');

      if (!isSearching && (currentTab === 'bookmarks' || currentTab === 'continue')) {
        loadCurrentTab();
      } else if (rawCatalogItemsTab === currentTab) {
        renderFilteredCatalog();
      }
    });

    window.addEventListener('storm:continue-watching-updated', async () => {
      await refreshContinueWatchingCache();
      const isSearching = Boolean(searchQuery && searchQuery.trim().length >= 2);
      if (!isSearching) {
        if (currentTab === 'history') {
          await loadWatchHistoryTab();
          return;
        }
        if (currentTab === 'continue') {
          loadCurrentTab();
        } else if (currentTab === 'home' && rawCatalogItems.length > 0 && rawCatalogItemsTab === currentTab) {
          renderFilteredCatalog();
        }
      }
    });

    window.addEventListener('storm:offline-updated', () => {
      if (currentTab === 'offline') {
        const container = document.getElementById('media-render-container');
        if (container) renderOfflineLibrary(container);
      }
    });
  } catch (_) { /* storm-monolith handled */ void _; }

  try { checkAuth(); } catch (_) { /* storm-monolith handled */ void _; }
  try { initDeepLinking(); } catch (_) { /* storm-monolith handled */ void _; }

  // Фоновый прогрев модуля плеера после отрисовки витрины (мгновенное открытие карточек 0 мс)
  try {
    const scheduleIdle = window.requestIdleCallback || ((cb) => setTimeout(cb, 500));
    setTimeout(() => {
      scheduleIdle(() => { loadPlayerModule().catch(() => {}); });
    }, 450);
  } catch (_) { /* storm-monolith handled */ void _; }

  // Автоматическая тихая проверка обновлений при старте
  try { setTimeout(() => checkForUpdates(false), 4500); } catch (_) { /* storm-monolith handled */ void _; }
}

async function initDeepLinking() {
  try {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && roomParam.trim()) {
      const cleanRoomCode = roomParam.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (cleanRoomCode) {
        loadWatchTogetherModule()
          .then(m => m.joinWatchRoom?.(cleanRoomCode))
          .catch(err => console.warn('Watch Together deep-link error:', err));
      }
      if (!params.get('media')) return;
    }

    const mediaId = params.get('media');
    if (!mediaId) {
      try {
        const rawActive = sessionStorage.getItem('storm_active_cinema_media');
        if (rawActive) {
          const parsedActive = JSON.parse(rawActive);
          if (parsedActive && (parsedActive.id || parsedActive.title)) {
            openPlayerModal(parsedActive);
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
      return;
    }

    const source = params.get('source') || 'tmdb';
    const season = params.get('season');
    const episode = params.get('episode');
    const player = params.get('player');
    const paramTitle = params.get('title');
    const paramYear = params.get('year');

    // 1. Проверяем сохраненный снимок открытого медиа в sessionStorage
    let cachedItem = null;
    try {
      const raw = sessionStorage.getItem('storm_active_cinema_media');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.id === mediaId || String(parsed.id).includes(mediaId) || String(mediaId).includes(parsed.id))) {
          cachedItem = parsed;
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    // 2. Проверяем базовый проверенный каталог
    if (!cachedItem && window.STORM_BASELINE_CATALOG) {
      for (const catList of Object.values(window.STORM_BASELINE_CATALOG)) {
        if (Array.isArray(catList)) {
          const found = catList.find(it => it.id === mediaId || String(it.id).includes(mediaId));
          if (found) {
            cachedItem = found;
            break;
          }
        }
      }
    }

    if (cachedItem) {
      openPlayerModal(cachedItem, { initialSeason: season, initialEpisode: episode, initialPlayer: player });
      return;
    }

    const headers = {};
    const token = localStorage.getItem('storm_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let itemUrl = `/api/media/item?id=${encodeURIComponent(mediaId)}&source=${encodeURIComponent(source)}`;
    if (paramTitle) itemUrl += `&title=${encodeURIComponent(paramTitle)}`;
    if (paramYear) itemUrl += `&year=${encodeURIComponent(paramYear)}`;

    const res = await fetch(itemUrl, { headers });
    if (res.ok) {
      const item = await res.json();
      if (item && item.id) {
        openPlayerModal(item, { initialSeason: season, initialEpisode: episode, initialPlayer: player });
      }
    }
  } catch (err) {
    console.warn('Deep link initialization error:', err);
  }
}

// -------------------------------------------------------------
// ИНИЦИАЛИЗАЦИЯ РЕЖИМОВ ОТОБРАЖЕНИЯ (VIEW MODES)
// -------------------------------------------------------------
const ALLOWED_CATALOG_LAYOUTS = ['grid-1', 'grid-2', 'grid-3', 'grid-4', 'compact-grid', 'compact-list', 'detailed-list', 'table'];

function getResolvedCatalogLayout() {
  const savedLayout = localStorage.getItem('storm_catalog_layout');
  if (savedLayout && ALLOWED_CATALOG_LAYOUTS.includes(savedLayout)) return savedLayout;
  if (['compact-grid', 'compact-list', 'detailed-list', 'table'].includes(currentViewMode)) {
    return currentViewMode;
  }
  const savedDensity = localStorage.getItem('storm_card_density') || currentCardDensity;
  if (savedDensity === 'large') return 'grid-1';
  if (savedDensity === 'compact') return 'grid-4';
  const defaultNarrowCols = (typeof window !== 'undefined' && window.innerWidth <= 374) ? '2' : '3';
  const cols = localStorage.getItem('storm_mobile_cols') || defaultNarrowCols;
  if (cols === '1') return 'grid-1';
  if (cols === '2') return 'grid-2';
  if (cols === '4') return 'grid-4';
  return 'grid-3';
}

export function applyUnifiedCatalogLayout(layoutOrDensity, options = {}) {
  const densityAliasMap = { large: 'grid-1', standard: 'grid-3', normal: 'grid-3', compact: 'grid-4' };
  const rawInput = String(layoutOrDensity || '').trim().toLowerCase();
  const normalized = densityAliasMap[rawInput] || rawInput;
  const key = ALLOWED_CATALOG_LAYOUTS.includes(normalized) ? normalized : 'grid-3';

  const prevViewMode = currentViewMode;
  const prevDensity = currentCardDensity;
  const prevLayout = document.body.dataset.catalogLayout || '';
  const prevCols = document.body.dataset.mobileCols || localStorage.getItem('storm_mobile_cols') || '3';
  const colsMap = { 'grid-1': '1', 'grid-2': '2', 'grid-3': '3', 'grid-4': '4', 'compact-grid': '4' };
  const densityMap = { 'grid-1': 'large', 'grid-2': 'large', 'grid-3': 'standard', 'grid-4': 'compact', 'compact-grid': 'compact' };

  localStorage.setItem('storm_catalog_layout', key);
  document.body.dataset.catalogLayout = key;

  const isSpecialView = ['compact-grid', 'compact-list', 'detailed-list', 'table'].includes(key);
  if (isSpecialView) {
    currentViewMode = key;
    localStorage.setItem('storm_view_mode', key);
    isHomeCustomViewActive = true;
    if (key === 'compact-grid') {
      currentCardDensity = 'compact';
      localStorage.setItem('storm_card_density', 'compact');
      document.body.dataset.cardDensity = 'compact';
      localStorage.setItem('storm_mobile_cols', '4');
      document.body.dataset.mobileCols = '4';
    }
  } else {
    currentViewMode = 'grid';
    localStorage.setItem('storm_view_mode', 'grid');
    const cols = colsMap[key] || '3';
    const density = densityMap[key] || 'standard';
    localStorage.setItem('storm_mobile_cols', cols);
    document.body.dataset.mobileCols = cols;
    currentCardDensity = density;
    localStorage.setItem('storm_card_density', density);
    document.body.dataset.cardDensity = density;
    if (currentTab === 'home') {
      if (options.preserveHomeRails && !isCleanMobileMode()) {
        isHomeCustomViewActive = false;
      } else {
        isHomeCustomViewActive = Boolean(options.forceGrid) || isCleanMobileMode();
      }
    } else {
      isHomeCustomViewActive = false;
    }
  }

  const container = document.getElementById('media-render-container');
  const isTvNow = document.body.classList.contains('tv-mode');
  const keepHomeRails = Boolean(
    container &&
    currentTab === 'home' &&
    currentViewMode === 'grid' &&
    !isTvNow &&
    !isCleanMobileMode() &&
    !isHomeCustomViewActive &&
    container.classList.contains('home-rails-active') &&
    !options.forceGrid
  );
  if (container) {
    container.className = keepHomeRails
      ? `media-container view-${currentViewMode} home-rails-active`
      : `media-container view-${currentViewMode}`;
  }

  document.querySelectorAll('.view-mode-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.view === currentViewMode);
  });
  document.querySelectorAll('.storm-uset-layout-card[data-layout]').forEach(card => {
    card.classList.toggle('is-active', card.dataset.layout === key);
  });
  document.querySelectorAll('.quick-density-btn[data-density]').forEach(btn => {
    const isAct = btn.dataset.density === currentCardDensity && currentViewMode === 'grid';
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
  });

  if (typeof window.syncUnifiedSettingsUI === 'function') {
    window.syncUnifiedSettingsUI();
  }

  try {
    window.dispatchEvent(new CustomEvent('storm:layout-changed', {
      detail: {
        reason: 'catalogLayout',
        layout: key,
        density: currentCardDensity,
        viewMode: currentViewMode
      }
    }));
  } catch (_) { /* storm-monolith handled */ void _; }

  const newCols = document.body.dataset.mobileCols || '3';
  const layoutChanged =
    prevViewMode !== currentViewMode ||
    prevDensity !== currentCardDensity ||
    prevLayout !== key ||
    prevCols !== newCols;

  if (keepHomeRails && typeof activeRunRailsReflow === 'function') {
    activeRunRailsReflow();
  }

  if (options.skipRender !== true && (layoutChanged || options.forceRender || options.userInitiated)) {
    if (keepHomeRails && prevViewMode === 'grid') {
      return;
    }
    try {
      renderFilteredCatalog();
      if (typeof window.__invalidateTvFocusableCache === 'function') {
        window.__invalidateTvFocusableCache();
      }
    } catch (err) {
      console.error('Ошибка переключения вида каталога:', err);
    }
  }
}

if (typeof window !== 'undefined') {
  window.applyUnifiedCatalogLayout = applyUnifiedCatalogLayout;
}

function applyHeroShowcaseVisibility() {
  const saved = localStorage.getItem('storm_show_hero');
  const defaultShow = !isCleanMobileMode();
  const showHero = saved === null ? defaultShow : saved === '1';
  document.body.classList.toggle('hide-hero-showcase', !showHero);
  const heroContainer = document.getElementById('hero-showcase-container');
  if (heroContainer) {
    heroContainer.style.display = showHero && currentTab === 'home' ? '' : 'none';
  }
}

function initViewModes() {
  const initialLayout = getResolvedCatalogLayout();
  applyUnifiedCatalogLayout(initialLayout, {
    skipRender: true,
    preserveHomeRails: !['compact-grid', 'compact-list', 'detailed-list', 'table'].includes(initialLayout)
  });
  applyHeroShowcaseVisibility();

  const densityToGridLayout = { large: 'grid-1', standard: 'grid-3', compact: 'grid-4' };

  document.querySelectorAll('.view-mode-btn').forEach(btn => {
    const mode = btn.dataset.view;
    btn.classList.toggle('active', mode === currentViewMode);

    btn.addEventListener('click', () => {
      const isTvNow = document.body.classList.contains('tv-mode');
      if (['compact-grid', 'compact-list', 'detailed-list', 'table'].includes(mode)) {
        applyUnifiedCatalogLayout(mode, { forceRender: true, userInitiated: true });
        return;
      }
      const targetGridLayout = densityToGridLayout[currentCardDensity] || 'grid-3';
      applyUnifiedCatalogLayout(targetGridLayout, {
        forceRender: true,
        userInitiated: true,
        preserveHomeRails: currentTab === 'home' && !isCleanMobileMode() && !isTvNow
      });
    });
  });
}

// -------------------------------------------------------------
// ИНИЦИАЛИЗАЦИЯ ВКЛАДОК (QUICK TABS)
// -------------------------------------------------------------
function initTabs() {
  document.querySelectorAll('.storm-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
    });
  });

  // Мобильная навигация
  document.querySelectorAll('.storm-mobile-nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
    });
  });
}

export function closeAllActiveModals() {
  document.querySelectorAll('.storm-modal-backdrop.is-open, .modal-backdrop.is-open').forEach(m => {
    m.classList.remove('is-open');
  });
  const overflowMenu = document.getElementById('storm-mobile-overflow-menu');
  if (overflowMenu) overflowMenu.classList.remove('is-open');
  document.body.classList.remove('modal-open');
  if (typeof closePlayerModal === 'function') {
    closePlayerModal();
  }
}

const EXIT_MODAL_I18N = {
  ru: {
    title: 'Выход из STORM MULTIMEDIA',
    text: 'Вы действительно хотите выйти из приложения?',
    cancel: 'Отмена',
    confirm: 'Выйти'
  },
  en: {
    title: 'Exit STORM MULTIMEDIA',
    text: 'Are you sure you want to exit the application?',
    cancel: 'Cancel',
    confirm: 'Exit'
  },
  de: {
    title: 'STORM MULTIMEDIA beenden',
    text: 'Möchten Sie die Anwendung wirklich beenden?',
    cancel: 'Abbrechen',
    confirm: 'Beenden'
  },
  fr: {
    title: 'Quitter STORM MULTIMEDIA',
    text: 'Voulez-vous vraiment quitter l\'application ?',
    cancel: 'Annuler',
    confirm: 'Quitter'
  },
  zh: {
    title: '退出 STORM MULTIMEDIA',
    text: '您确定要退出应用程序吗？',
    cancel: '取消',
    confirm: '退出'
  },
  ja: {
    title: 'STORM MULTIMEDIA を終了',
    text: 'アプリケーションを終了してもよろしいですか？',
    cancel: 'キャンセル',
    confirm: '終了'
  }
};

export function showExitConfirmModal() {
  let modal = document.getElementById('storm-exit-confirm-modal');
  const rawLang = (localStorage.getItem('storm_lang') || 'ru').toLowerCase();
  const t = { title: tr('exit_modal_title') || EXIT_MODAL_I18N.ru.title, text: tr('exit_modal_text') || EXIT_MODAL_I18N.ru.text, cancel: tr('exit_modal_cancel') || EXIT_MODAL_I18N.ru.cancel, confirm: tr('exit_modal_confirm') || EXIT_MODAL_I18N.ru.confirm };

  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'storm-exit-confirm-modal';
    modal.className = 'storm-exit-modal-backdrop';
    modal.innerHTML = `
      <div class="storm-exit-modal-card" role="dialog" aria-modal="true">
        <div class="storm-exit-modal-icon">${_ico('bolt', 28)}</div>
        <div class="storm-exit-modal-title" id="storm-exit-modal-title">${t.title}</div>
        <div class="storm-exit-modal-text" id="storm-exit-modal-text">${t.text}</div>
        <div class="storm-exit-modal-actions">
          <button type="button" class="storm-exit-btn-cancel" id="storm-exit-btn-cancel">${t.cancel}</button>
          <button type="button" class="storm-exit-btn-confirm" id="storm-exit-btn-confirm">${t.confirm}</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeExitConfirmModal();
    });

    const cancelBtn = modal.querySelector('#storm-exit-btn-cancel');
    if (cancelBtn) {
      cancelBtn.onclick = () => closeExitConfirmModal();
    }

    const confirmBtn = modal.querySelector('#storm-exit-btn-confirm');
    if (confirmBtn) {
      confirmBtn.onclick = () => {
        closeExitConfirmModal();
        if (window.StormAndroidBridge && typeof window.StormAndroidBridge.exitApp === 'function') {
          window.StormAndroidBridge.exitApp();
        } else {
          window.close();
        }
      };
    }
  } else {
    const titleEl = modal.querySelector('#storm-exit-modal-title');
    const textEl = modal.querySelector('#storm-exit-modal-text');
    const cancelEl = modal.querySelector('#storm-exit-btn-cancel');
    const confirmEl = modal.querySelector('#storm-exit-btn-confirm');
    if (titleEl) titleEl.textContent = t.title;
    if (textEl) textEl.textContent = t.text;
    if (cancelEl) cancelEl.textContent = t.cancel;
    if (confirmEl) confirmEl.textContent = t.confirm;
  }

  modal.classList.add('is-open');
}

export function closeExitConfirmModal() {
  const modal = document.getElementById('storm-exit-confirm-modal');
  if (modal) {
    modal.classList.remove('is-open');
  }
}

function isUltraLightPerfEnv() {
  try {
    return Boolean(
      document.documentElement?.dataset?.perfTier === 'low' ||
      document.documentElement?.dataset?.lowPowerPref === 'true' ||
      document.body?.classList.contains('storm-low-ram-tv') ||
      document.body?.classList.contains('tv-mode') ||
      cachedIsTvOrLowRam
    );
  } catch (_) {
    return Boolean(cachedIsTvOrLowRam);
  }
}

export function handleStormBackNavigation() {
  // 0. Закрываем баннер Cookies с сохранением обязательных настроек (DEF-046, P0-1717)
  const cookieBanner = document.getElementById('stormCookieBanner');
  if (cookieBanner && !cookieBanner.hidden && cookieBanner.style.display !== 'none') {
    const cbClose = cookieBanner.querySelector('.storm-cookie-close');
    if (cbClose) {
      cbClose.click();
    } else if (window.StormCookieConsent && typeof window.StormCookieConsent.dismissEssential === 'function') {
      window.StormCookieConsent.dismissEssential();
    } else {
      cookieBanner.hidden = true;
      cookieBanner.style.display = 'none';
    }
    return true;
  }

  // 1. Если открыто окно видеоплеера - закрываем его и остаемся в приложении
  const cinemaModal = document.getElementById('cinema-modal');
  if (cinemaModal && (cinemaModal.classList.contains('is-open') || document.body.classList.contains('cinema-open'))) {
    if (typeof closePlayerModal === 'function') {
      closePlayerModal();
    }
    return true;
  }

  // 2. Если открыт выпадающий список выбора источников в плеере
  const playerMenu = document.getElementById('player-source-menu');
  if (playerMenu && playerMenu.style.display === 'block') {
    playerMenu.style.display = 'none';
    const playerDropdown = document.getElementById('player-source-dropdown');
    if (playerDropdown) playerDropdown.classList.remove('is-open');
    document.body.classList.remove('player-dropdown-active');
    return true;
  }

  // 3. Если уже открыто окно подтверждения выхода - закрываем его
  const exitModal = document.getElementById('storm-exit-confirm-modal');
  if (exitModal && exitModal.classList.contains('is-open')) {
    closeExitConfirmModal();
    return true;
  }

  // 4. Закрываем активную мобильную шторку
  const drawer = document.getElementById('mobile-drawer-backdrop');
  if (drawer && drawer.classList.contains('is-open')) {
    closeMobileDrawer();
    return true;
  }

  // 5. Закрываем любые другие открытые модальные окна
  const openModals = document.querySelectorAll('.storm-modal-backdrop.is-open:not(#storm-exit-confirm-modal), .modal-backdrop.is-open, .storm-custom-dropdown.is-open');
  if (openModals.length > 0) {
    openModals.forEach(m => m.classList.remove('is-open'));
    document.body.classList.remove('modal-open');
    return true;
  }

  // 6. Если находимся не на главной вкладке - возвращаемся на главную
  if (currentTab && currentTab !== 'home') {
    switchTab('home');
    return true;
  }

  // 7. Главный экран: отображаем стилизованное окно с подтверждением выхода
  showExitConfirmModal();
  return true;
}

if (typeof window !== 'undefined') {
  window.handleStormBackNavigation = handleStormBackNavigation;
  window.showExitConfirmModal = showExitConfirmModal;
  window.closeExitConfirmModal = closeExitConfirmModal;

  // Защита кнопки «Назад» в браузере и PWA для всех вторичных модальных окон и мобильной шторки
  if (!window.__STORM_MODAL_HISTORY_GUARD_BOUND__) {
    window.__STORM_MODAL_HISTORY_GUARD_BOUND__ = true;
    let hasOverlayHistoryEntry = false;
    let isClosingOverlayViaBack = false;

    const getOpenSecondaryOverlays = () => Array.from(
      document.querySelectorAll('.modal-backdrop.is-open, .storm-modal-backdrop.is-open, #mobile-drawer-backdrop.is-open')
    ).filter(el => el.id !== 'cinema-modal' && el.id !== 'storm-exit-confirm-modal');

    // Инициализируем базовую корневую запись истории при открытии сайта без параметра ?media=
    try {
      if (!window.location.search.includes('media=')) {
        window.history.replaceState({ ...(window.history.state || {}), stormRoot: true }, '', window.location.href);
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    const syncOverlayHistoryState = () => {
      const openList = getOpenSecondaryOverlays();
      const cinemaOpen = Boolean(document.getElementById('cinema-modal')?.classList.contains('is-open'));
      if (openList.length > 0 && !cinemaOpen && !hasOverlayHistoryEntry) {
        try {
          if (!window.history.state || !window.history.state.stormRoot) {
            window.history.replaceState({ ...(window.history.state || {}), stormRoot: true }, '', window.location.href);
          }
          window.history.pushState({ stormOverlay: openList[openList.length - 1].id || 'modal' }, '', window.location.href);
          hasOverlayHistoryEntry = true;
        } catch (_) { /* storm-monolith handled */ void _; }
      } else if (openList.length === 0 && hasOverlayHistoryEntry) {
        hasOverlayHistoryEntry = false;
        if (window.history.state && window.history.state.stormOverlay) {
          isClosingOverlayViaBack = true;
          try {
            window.history.back();
          } catch (_) {
            isClosingOverlayViaBack = false;
          }
          setTimeout(() => { isClosingOverlayViaBack = false; }, 160);
        }
      }
    };

    const attachModalObserver = () => {
      if (!document.body) return;
      const observedModals = new WeakSet();
      const obs = new MutationObserver(() => {
        syncOverlayHistoryState();
      });
      const observeModalEl = (el) => {
        if (!el || el.id === 'cinema-modal' || observedModals.has(el)) return;
        observedModals.add(el);
        obs.observe(el, { subtree: false, attributes: true, attributeFilter: ['class'] });
      };
      document.querySelectorAll('.storm-modal-backdrop, .modal-backdrop, #mobile-drawer-backdrop').forEach(observeModalEl);
      const bodyDirectChildObs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node && node.nodeType === 1 && (
              node.classList?.contains('storm-modal-backdrop') ||
              node.classList?.contains('modal-backdrop') ||
              node.id === 'mobile-drawer-backdrop'
            )) {
              observeModalEl(node);
              if (node.classList?.contains('is-open')) syncOverlayHistoryState();
            }
          }
        }
      });
      bodyDirectChildObs.observe(document.body, { childList: true, subtree: false });
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', attachModalObserver, { once: true });
    } else {
      attachModalObserver();
    }

    window.addEventListener('popstate', () => {
      if (isClosingOverlayViaBack) {
        isClosingOverlayViaBack = false;
        return;
      }
      const openList = getOpenSecondaryOverlays();
      if (openList.length > 0) {
        hasOverlayHistoryEntry = false;
        const topModal = openList[openList.length - 1];
        topModal.classList.remove('is-open');
        if (getOpenSecondaryOverlays().length === 0) {
          document.body.classList.remove('modal-open');
        }
      }
    });
  }
}

export function switchTab(tab, options = {}) {
  resetActiveTabAbortController();
  closePlayerModal();
  closeAllActiveModals();
  closeMobileDrawer();
  currentTab = tab;
  document.body.dataset.activeTab = tab;
  currentPage = 1;
  inPageQuickQuery = '';
  totalCatalogPages = 1;
  totalCatalogItems = 0;

  if (tab !== 'home') {
    hideHeroShowcase();
  } else {
    const qBar = document.getElementById('storm-quick-catalog-bar');
    if (qBar) {
      qBar.style.display = 'none';
      qBar.innerHTML = '';
    }
  }

  if (tab === 'bookmarks') {
    resetAllFilters({ skipReload: true });
    currentBookmarkSubTab = options.subTab || 'all';
    activeViewingCustomList = null;
  } else {
    const bSubnav = document.getElementById('bookmarks-subnav-container');
    if (bSubnav) {
      bSubnav.style.display = 'none';
      bSubnav.innerHTML = '';
    }
  }

  // Тактильный виброотклик на смартфонах
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try { navigator.vibrate(10); } catch (_) { /* storm-monolith handled */ void _; }
  }

  // Очищаем активный поисковый запрос при переключении категорий
  const searchInput = document.getElementById('global-search-input');
  if (searchInput && searchInput.value) {
    searchInput.value = '';
    searchQuery = '';
    allSearchResults = [];
    const clearBtn = document.getElementById('search-clear-btn');
    if (clearBtn) clearBtn.classList.remove('is-visible');
  }
  saveCurrentNavState();

  document.querySelectorAll('.storm-tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  requestAnimationFrame(() => {
    scrollActiveStripItemIntoView(document.querySelector('.storm-tabs-inner'));
  });

  document.querySelectorAll('.storm-mobile-nav-item').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.body.classList.remove('mobile-search-open');
  syncMobileHeaderState();

  // Синхронизация нижней панели навигации (Emby и Plex Dock)
  document.querySelectorAll('.storm-bottom-nav-item').forEach(b => {
    const bTab = b.dataset.bottomTab;
    let isActive = false;
    if (tab === 'home' && bTab === 'home') isActive = true;
    else if (['new', 'movies', 'series', 'cartoons', 'cartoon-series', 'anime-movies', 'anime-series', 'offline'].includes(tab) && bTab === 'catalog') isActive = true;
    else if (tab === 'bookmarks' && bTab === 'bookmarks') isActive = true;
    b.classList.toggle('active', isActive);
  });

  // Для библиотечных вкладок пропускаем предрендер каталожного кэша/baseline, чтобы исключить вспышку чужой категории
  if (LIBRARY_TABS.has(tab)) {
    rawCatalogItems = [];
    rawCatalogItemsTab = '';
    renderCatalogPagination(0);
    loadCurrentTab();
    return;
  }

  // Мгновенный переключатель вкладок каталога: единый ключ getTabCacheKey() без мерцания скелетона
  const targetCategory = tab === 'home' ? 'popular' : tab;
  const targetKey = getTabCacheKey(targetCategory, 1, currentSource);
  let renderedCachedKey = null;
  if (clientTabCache.has(targetKey)) {
    const cached = clientTabCache.get(targetKey);
    const items = Array.isArray(cached) ? cached : (cached?.items || []);
    if (items.length > 0) {
      rawCatalogItems = items;
      rawCatalogItemsTab = tab;
      totalCatalogPages = cached?.totalPages || 1;
      totalCatalogItems = cached?.totalItems || items.length;
      renderFilteredCatalog();
      renderedCachedKey = targetKey;
    } else {
      rawCatalogItems = [];
      rawCatalogItemsTab = tab;
      renderSkeletonGrid();
    }
  } else {
    const persistent = getPersistentTabCache(targetKey);
    if (persistent && Array.isArray(persistent.items) && persistent.items.length > 0) {
      setLruMapEntry(clientTabCache, targetKey, persistent);
      rawCatalogItems = persistent.items;
      rawCatalogItemsTab = tab;
      totalCatalogPages = persistent.totalPages || 1;
      totalCatalogItems = persistent.totalItems || persistent.items.length;
      renderFilteredCatalog();
      renderedCachedKey = targetKey;
    } else {
      const baseline = getBaselineCatalog(targetCategory);
      if (baseline && baseline.length > 0) {
        rawCatalogItems = baseline;
        rawCatalogItemsTab = tab;
        totalCatalogPages = 1;
        totalCatalogItems = baseline.length;
        renderFilteredCatalog();
        renderedCachedKey = targetKey;
      } else {
        rawCatalogItems = [];
        rawCatalogItemsTab = tab;
        renderSkeletonGrid();
      }
    }
  }

  loadCurrentTab({ skipCachedRenderKey: renderedCachedKey });
}

if (typeof window !== 'undefined') {
  window.switchTab = switchTab;
  window.resetAllFilters = resetAllFilters;
  window.closeAllActiveModals = closeAllActiveModals;
}

let isBottomNavScrollAutoHideInitialized = false;
export function initBottomNavScrollAutoHide() {
  const bottomNav = document.getElementById('storm-bottom-nav');
  if (!bottomNav || isBottomNavScrollAutoHideInitialized) return;
  isBottomNavScrollAutoHideInitialized = true;

  let lastScrollY = window.scrollY || 0;
  let ticking = false;
  let isHidden = false;

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (window.innerWidth > 768 || document.body.classList.contains('tv-mode') || document.body.classList.contains('cinema-open')) {
        if (isHidden) {
          bottomNav.style.transform = '';
          isHidden = false;
        }
        return;
      }
      const currentScrollY = window.scrollY || 0;
      const scrollDiff = currentScrollY - lastScrollY;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;

      if (currentScrollY <= 50 || currentScrollY >= maxScroll - 40) {
        if (isHidden) {
          bottomNav.style.transform = 'translate3d(0, 0, 0)';
          isHidden = false;
        }
      } else if (scrollDiff > 8 && currentScrollY > 100) {
        if (!isHidden) {
          bottomNav.style.transform = 'translate3d(0, 110%, 0)';
          isHidden = true;
        }
      } else if (scrollDiff < -6) {
        if (isHidden) {
          bottomNav.style.transform = 'translate3d(0, 0, 0)';
          isHidden = false;
        }
      }
      lastScrollY = Math.max(0, currentScrollY);
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
}

function initBottomNav() {
  if (isBottomNavInitialized) return;
  isBottomNavInitialized = true;
  initBottomNavScrollAutoHide();

  const syncBottomNavActive = (activeTab) => {
    document.querySelectorAll('.storm-bottom-nav-item').forEach(b => {
      b.classList.toggle('active', b.dataset.bottomTab === activeTab);
    });
  };

  let lastNavTriggerTime = 0;

  document.querySelectorAll('.storm-bottom-nav-item').forEach(btn => {
    btn.onclick = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }

      const now = Date.now();
      if (now - lastNavTriggerTime < 180) return;
      lastNavTriggerTime = now;

      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
      }

      closeAllActiveModals();
      closeMobileDrawer();

      const tab = btn.dataset.bottomTab;
      if (tab === 'home') {
        switchTab('home');
        syncBottomNavActive('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (tab === 'catalog') {
        if (currentTab === 'home' || currentTab === 'bookmarks') {
          switchTab('movies');
        } else {
          const filterBtn = document.getElementById('mobile-filter-sheet-trigger');
          if (filterBtn) filterBtn.click();
        }
        syncBottomNavActive('catalog');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (tab === 'search') {
        const searchInput = document.getElementById('global-search-input');
        if (searchInput) {
          searchInput.focus();
          searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else if (tab === 'bookmarks') {
        switchTab('bookmarks');
        syncBottomNavActive('bookmarks');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (tab === 'more') {
        toggleMobileDrawer();
      }
    };
  });
}

// -------------------------------------------------------------
// ВСЕ ЖАНРЫ КАТАЛОГА МЕДИА (ALL CATALOG GENRES)
// -------------------------------------------------------------
export const ALL_CATALOG_GENRES = [
  { id: 'all', name: 'Все жанры', label: 'Все жанры' },
  { id: 'боевик', name: 'Боевик', label: 'Боевик' },
  { id: 'комедия', name: 'Комедия', label: 'Комедия' },
  { id: 'драма', name: 'Драма', label: 'Драма' },
  { id: 'фантастика', name: 'Фантастика', label: 'Фантастика' },
  { id: 'триллер', name: 'Триллер', label: 'Триллер' },
  { id: 'ужасы', name: 'Ужасы', label: 'Ужасы' },
  { id: 'приключения', name: 'Приключения', label: 'Приключения' },
  { id: 'фэнтези', name: 'Фэнтези', label: 'Фэнтези' },
  { id: 'аниме', name: 'Аниме', label: 'Аниме' },
  { id: 'детектив', name: 'Детектив', label: 'Детектив' },
  { id: 'мультфильм', name: 'Мультфильм', label: 'Мультфильм' },
  { id: 'семейный', name: 'Семейный', label: 'Семейный' },
  { id: 'криминал', name: 'Криминал', label: 'Криминал' },
  { id: 'мелодрама', name: 'Мелодрама', label: 'Мелодрама' },
  { id: 'военный', name: 'Военный', label: 'Военный' },
  { id: 'документальный', name: 'Документальный', label: 'Документальный' },
  { id: 'мистика', name: 'Мистика', label: 'Мистика' },
  { id: 'биография', name: 'Биография', label: 'Биография' },
  { id: 'история', name: 'История', label: 'История' },
  { id: 'спорт', name: 'Спорт', label: 'Спорт' },
  { id: 'мюзикл', name: 'Мюзикл', label: 'Мюзикл' },
  { id: 'музыка', name: 'Музыка', label: 'Музыка' },
  { id: 'вестерн', name: 'Вестерн', label: 'Вестерн' },
  { id: 'короткометражка', name: 'Короткометражка', label: 'Короткометражка' },
  { id: 'фильм-нуар', name: 'Фильм-нуар', label: 'Фильм-нуар' },
  { id: 'сказка', name: 'Сказка', label: 'Сказка' },
  { id: 'детский', name: 'Детский', label: 'Детский' },
  { id: 'реальное тв', name: 'Реальное ТВ', label: 'Реальное ТВ' },
  { id: 'ток-шоу', name: 'Ток-шоу', label: 'Ток-шоу' },
  { id: 'игра', name: 'Игра', label: 'Игра' }
].map(g => ({ ...g, icon: _genreIco(g.id === 'all' ? 'all' : g.name, 14) }));

export const ALL_CATALOG_COUNTRIES = [
  { id: 'all', name: 'Все страны', label: 'Все страны' },
  { id: 'foreign', name: 'Только зарубежные', label: 'Зарубежные' },
  { id: 'Россия', name: 'Россия / СССР', label: 'Россия' },
  { id: 'США', name: 'США', label: 'США' },
  { id: 'Великобритания', name: 'Великобритания', label: 'Великобритания' },
  { id: 'Франция', name: 'Франция', label: 'Франция' },
  { id: 'Южная Корея', name: 'Южная Корея', label: 'Южная Корея' },
  { id: 'Япония', name: 'Япония', label: 'Япония' },
  { id: 'Турция', name: 'Турция', label: 'Турция' },
  { id: 'Германия', name: 'Германия', label: 'Германия' },
  { id: 'Италия', name: 'Италия', label: 'Италия' },
  { id: 'Испания', name: 'Испания', label: 'Испания' },
  { id: 'Китай', name: 'Китай', label: 'Китай' },
  { id: 'Канада', name: 'Канада', label: 'Канада' },
  { id: 'Индия', name: 'Индия', label: 'Индия' }
].map(c => ({ ...c, icon: _countryIco(c.id || c.name, 14) }));

// -------------------------------------------------------------
// МОБИЛЬНАЯ ШТОРКА ФИЛЬТРОВ И СОРТИРОВКИ (FILTER BOTTOM SHEET)
// -------------------------------------------------------------
let currentFilterSheetSort = 'popular';
let currentFilterSheetRating = 0;
let currentFilterSheetYear = 'all';
let currentFilterSheetGenre = 'all';
let currentFilterSheetCountry = 'all';
let currentFilterSheetSource = 'all';

function initFilterSheet() {
  const trigger = document.getElementById('mobile-filter-sheet-trigger');
  const modal = document.getElementById('filter-sheet-modal');
  const closeBtn = document.getElementById('filter-sheet-close-btn');
  const cancelBtn = document.getElementById('filter-sheet-cancel-btn');
  const resetBtn = document.getElementById('filter-sheet-reset-btn');
  const applyBtn = document.getElementById('filter-sheet-apply-btn');

  if (!modal) return;

  if (trigger) {
    trigger.addEventListener('click', () => {
      openFilterSheet();
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      closeFilterSheet();
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      closeFilterSheet();
    });
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      closeFilterSheet();
    }
  });

  // Обработка чипов сортировки
  const sortContainer = document.getElementById('filter-sheet-sorts');
  if (sortContainer) {
    sortContainer.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        sortContainer.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        currentFilterSheetSort = chip.dataset.sort || 'popular';
      });
    });
  }

  // Обработка чипов рейтинга
  const ratingContainer = document.getElementById('filter-sheet-ratings');
  if (ratingContainer) {
    ratingContainer.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        ratingContainer.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        currentFilterSheetRating = parseFloat(chip.dataset.rating) || 0;
      });
    });
  }

  // Обработка чипов года
  const yearContainer = document.getElementById('filter-sheet-years');
  if (yearContainer) {
    yearContainer.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        yearContainer.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        currentFilterSheetYear = chip.dataset.year || 'all';
      });
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      const prevSource = currentSource;
      const prevCountry = currentCountry;
      currentSort = currentFilterSheetSort;
      currentRating = currentFilterSheetRating;
      currentYear = currentFilterSheetYear;
      currentGenre = currentFilterSheetGenre;
      currentCountry = currentFilterSheetCountry;
      currentSource = currentFilterSheetSource;

      syncDesktopFilterLabels();
      updateFilterBadge();
      closeFilterSheet();

      currentPage = 1;
      loadCurrentTab();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      resetAllFilters();
      closeFilterSheet();
    });
  }
}

let lastActiveBeforeFilterSheet = null;

function openFilterSheet() {
  const modal = document.getElementById('filter-sheet-modal');
  if (!modal) return;
  if (!modal.classList.contains('is-open') && document.activeElement instanceof HTMLElement) {
    lastActiveBeforeFilterSheet = document.activeElement;
  }
  populateFilterSheet();
  modal.style.display = 'flex';
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
  });
  registerEscapeHandler('filter-sheet', () => {
    if (!modal.classList.contains('is-open') && modal.style.display === 'none') return false;
    closeFilterSheet();
    return true;
  });
}

function closeFilterSheet() {
  unregisterEscapeHandler('filter-sheet');
  const modal = document.getElementById('filter-sheet-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.style.display = 'none';
  const target = lastActiveBeforeFilterSheet;
  lastActiveBeforeFilterSheet = null;
  if (target && target.isConnected && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

function populateFilterSheet() {
  currentFilterSheetSort = currentSort;
  currentFilterSheetRating = currentRating;
  currentFilterSheetYear = currentYear;
  currentFilterSheetGenre = currentGenre;
  currentFilterSheetCountry = currentCountry;
  currentFilterSheetSource = currentSource;

  const sortContainer = document.getElementById('filter-sheet-sorts');
  if (sortContainer) {
    sortContainer.querySelectorAll('.filter-chip').forEach(c => {
      c.classList.toggle('is-active', (c.dataset.sort || 'newest') === currentSort);
    });
  }

  const ratingContainer = document.getElementById('filter-sheet-ratings');
  if (ratingContainer) {
    ratingContainer.querySelectorAll('.filter-chip').forEach(c => {
      const r = parseFloat(c.dataset.rating) || 0;
      c.classList.toggle('is-active', r === currentRating);
    });
  }

  const yearContainer = document.getElementById('filter-sheet-years');
  if (yearContainer) {
    yearContainer.querySelectorAll('.filter-chip').forEach(c => {
      c.classList.toggle('is-active', (c.dataset.year || 'all') === currentYear);
    });
  }

  const countriesContainer = document.getElementById('filter-sheet-countries');
  if (countriesContainer) {
    countriesContainer.innerHTML = ALL_CATALOG_COUNTRIES.map(c => `
      <button type="button" class="filter-chip ${String(currentFilterSheetCountry).toLowerCase() === String(c.id).toLowerCase() ? 'is-active' : ''}" data-country="${c.id}">
        ${c.icon ? `<span class="filter-chip-icon">${c.icon}</span> ` : ''}${c.label || c.name}
      </button>
    `).join('');
    countriesContainer.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        countriesContainer.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        currentFilterSheetCountry = chip.dataset.country || 'all';
      });
    });
  }

  const sourcesContainer = document.getElementById('filter-sheet-sources');
  if (sourcesContainer) {
    const sources = [
      { id: 'all', label: 'Все источники' },
      { id: 'lift', label: 'Lift 4K (Без рекламы)' },
      { id: 'rutube', label: 'RuTube' },
      { id: 'vkvideo', label: 'VK Видео' },
      { id: 'fanfilm4k', label: 'FanFilm4K' },
      { id: 'tmdb', label: 'TMDB' },
      { id: 'anixart', label: 'AniXart' },
      { id: 'anilibria', label: 'AniLibria' },
      { id: 'shikimori', label: 'Shikimori' },
      { id: 'kodik', label: 'Kodik' },
      { id: 'hdrezka', label: 'HDRezka' },
      { id: 'collaps', label: 'Collaps' },
      { id: 'alloha', label: 'Alloha' },
      { id: 'videocdn', label: 'VideoCDN' },
      { id: 'ashdi', label: 'Ashdi' },
      { id: 'vidsrc', label: 'VidSrc' },
      { id: 'kinobaza', label: 'Kinobaza' },
      { id: 'kinogo', label: 'Kinogo' },
      { id: 'lostfilm', label: 'LostFilm' },
      { id: 'redheadsound', label: 'RHS' },
      { id: 'animevost', label: 'AnimeVost' },
      { id: 'webtorrent', label: 'WebTorrent' },
      { id: 'rutracker', label: 'RuTracker' },
      { id: 'nnmclub', label: 'NNM-Club' },
      { id: 'rutor', label: 'Rutor' }
    ];
    sourcesContainer.innerHTML = sources.map(s => `
      <button type="button" class="filter-chip ${currentFilterSheetSource === s.id ? 'is-active' : ''}" data-source="${s.id}"><span class="filter-chip-icon">${_sourceIco(s.id, 14)}</span> ${s.label}</button>
    `).join('');
    sourcesContainer.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        sourcesContainer.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        currentFilterSheetSource = chip.dataset.source || 'all';
      });
    });
  }

  const genresContainer = document.getElementById('filter-sheet-genres');
  if (genresContainer) {
    const genreMap = new Map();
    ALL_CATALOG_GENRES.forEach(g => {
      genreMap.set(g.id.toLowerCase(), {
        id: g.id,
        label: g.label || g.name,
        icon: g.icon || _genreIco(g.label || g.name || g.id, 14)
      });
    });

    if (Array.isArray(rawCatalogItems) && rawCatalogItems.length > 0) {
      rawCatalogItems.forEach(item => {
        const itemGenres = Array.isArray(item.genres) ? item.genres : (typeof item.genres === 'string' ? item.genres.split(/[,/]/) : []);
        itemGenres.forEach(g => {
          if (typeof g === 'string') {
            const clean = g.trim();
            const id = clean.toLowerCase();
            if (id && !genreMap.has(id)) {
              genreMap.set(id, {
                id,
                label: clean.charAt(0).toUpperCase() + clean.slice(1),
                icon: _genreIco(clean, 14)
              });
            }
          }
        });
      });
    }

    const allGenresList = Array.from(genreMap.values());
    genresContainer.innerHTML = allGenresList.map(g => `
      <button type="button" class="filter-chip ${currentFilterSheetGenre.toLowerCase() === g.id.toLowerCase() ? 'is-active' : ''}" data-genre="${g.id}">
        ${g.icon ? `<span class="filter-chip-icon">${g.icon}</span> ` : ''}${g.label}
      </button>
    `).join('');

    genresContainer.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        genresContainer.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        currentFilterSheetGenre = chip.dataset.genre || 'all';
      });
    });
  }
}

function syncDesktopFilterLabels() {
  const genreLabel = document.getElementById('filter-genre-label');
  if (genreLabel) {
    genreLabel.textContent = currentGenre === 'all' ? t('filter_genre_all') : currentGenre.charAt(0).toUpperCase() + currentGenre.slice(1);
  }
  const countryLabel = document.getElementById('filter-country-label');
  if (countryLabel) {
    const foundCountry = ALL_CATALOG_COUNTRIES.find(c => String(c.id).toLowerCase() === String(currentCountry).toLowerCase());
    countryLabel.textContent = currentCountry === 'all' ? 'Все страны' : (foundCountry ? foundCountry.name : currentCountry);
  }
  const yearLabel = document.getElementById('filter-year-label');
  if (yearLabel) {
    yearLabel.textContent = currentYear === 'all' ? t('filter_year_all') : currentYear;
  }
  const ratingLabel = document.getElementById('filter-rating-label');
  if (ratingLabel) {
    ratingLabel.textContent = currentRating > 0 ? `★ ${currentRating}+` : t('filter_rating_all');
  }
  const sortLabel = document.getElementById('filter-sort-label');
  if (sortLabel) {
    const sortMap = {
      newest: t('sort_date') || t('sort_newest') || 'По дате',
      popular: t('sort_popular'),
      rating: t('sort_rating'),
      title: t('sort_title')
    };
    sortLabel.textContent = sortMap[currentSort] || t('sort_date') || 'По дате';
  }

  // Обновляем визуальный активный класс в выпадающих списках десктопа
  document.querySelectorAll('#filter-genre-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === currentGenre);
  });
  document.querySelectorAll('#filter-country-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', String(el.dataset.value).toLowerCase() === String(currentCountry).toLowerCase());
  });
  document.querySelectorAll('#filter-year-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === currentYear);
  });
  document.querySelectorAll('#filter-rating-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', Math.abs((parseFloat(el.dataset.value) || 0) - currentRating) < 0.01);
  });
  document.querySelectorAll('#filter-sort-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === currentSort);
  });
  updateFilterBadge();
}

function updateFilterBadge() {
  let count = 0;
  if (currentSource && currentSource !== 'all') count++;
  if (currentGenre && currentGenre !== 'all') count++;
  if (currentCountry && currentCountry !== 'all') count++;
  if (currentYear && currentYear !== 'all') count++;
  if (currentRating > 0) count++;
  if (currentStatusFilter && currentStatusFilter !== 'all') count++;
  if (currentSort && currentSort !== 'newest') count++;

  const badges = [
    document.getElementById('mobile-filter-count'),
    document.getElementById('toolbar-filter-count'),
    document.getElementById('filters-toggle-count'),
    document.querySelector('#toggle-filters-btn .filter-count-badge'),
    document.querySelector('.mobile-filter-sheet-trigger .filter-count-badge')
  ].filter(Boolean);

  const uniqueBadges = Array.from(new Set(badges));
  uniqueBadges.forEach(badge => {
    if (count > 0) {
      badge.textContent = String(count);
      badge.style.display = 'inline-flex';
    } else {
      badge.textContent = '0';
      badge.style.display = 'none';
    }
  });

  [
    document.getElementById('storm-mobile-filter-quick-btn'),
    document.getElementById('mobile-filter-sheet-trigger'),
    document.getElementById('storm-filters-toggle-btn'),
    document.getElementById('toggle-filters-btn')
  ].filter(Boolean).forEach(btn => {
    btn.classList.toggle('has-active-filters', count > 0);
  });
}

// -------------------------------------------------------------
// КОНТЕКСТНОЕ МЕНЮ КАРТОЧКИ (CARD ACTION SHEET)
// -------------------------------------------------------------
let currentActionItem = null;

function initCardActionSheet() {
  const modal = document.getElementById('card-action-sheet-modal');
  const closeBtn = document.getElementById('action-sheet-close-btn');
  const playBtn = document.getElementById('action-sheet-play-btn');
  const statusBtn = document.getElementById('action-sheet-status-btn');
  const roomBtn = document.getElementById('action-sheet-room-btn');
  const offlineBtn = document.getElementById('action-sheet-offline-btn');

  if (!modal) return;

  if (closeBtn) {
    closeBtn.addEventListener('click', () => closeCardActionSheet());
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.classList.contains('action-sheet-backdrop')) closeCardActionSheet();
  });

  if (playBtn) {
    playBtn.addEventListener('click', () => {
      if (currentActionItem) {
        closeCardActionSheet();
        openPlayerModal(currentActionItem);
      }
    });
  }

  if (roomBtn) {
    roomBtn.addEventListener('click', async () => {
      if (currentActionItem) {
        closeCardActionSheet();
        await createWatchRoom(currentActionItem);
      }
    });
  }

  if (offlineBtn) {
    offlineBtn.addEventListener('click', async () => {
      if (!currentActionItem) return;
      const itemToSave = { ...currentActionItem };
      closeCardActionSheet();
      try {
        const ok = await saveMediaForOffline(itemToSave);
        if (!ok) {
          showActionSheetToast('Не удалось сохранить в офлайн-кэш');
        }
      } catch (_) {
        showActionSheetToast('Не удалось сохранить в офлайн-кэш');
      }
    });
  }

  const shareBtn = document.getElementById('action-sheet-share-btn');
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      if (!currentActionItem) return;
      const it = currentActionItem;
      closeCardActionSheet();
      const base = 'https://stormmultimedia.ru/';
      const params = new URLSearchParams({
        media: String(it.id || ''),
        source: String(it.source || ''),
        title: String(it.title || ''),
        year: String(it.year || '')
      });
      const shareUrl = `${base}?${params.toString()}`;
      const shareTitle = it.title || 'STORM MULTIMEDIA';
      if (window.StormAndroid && typeof window.StormAndroid.shareLink === 'function') {
        window.StormAndroid.shareLink(shareTitle, shareUrl);
        return;
      }
      if (navigator.share) {
        try {
          await navigator.share({ title: shareTitle, url: shareUrl });
          return;
        } catch (_) { /* storm-monolith handled */ void _; }
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        showActionSheetToast('Ссылка скопирована в буфер обмена');
      } catch (_) {
        showActionSheetToast(shareUrl);
      }
    });
  }

  const actionsContainer = modal.querySelector('.action-sheet-actions');
  if (actionsContainer && !modal.querySelector('#action-sheet-remove-continue-btn')) {
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'action-sheet-btn';
    rmBtn.id = 'action-sheet-remove-continue-btn';
    rmBtn.innerHTML = `
      <span class="action-sheet-btn-icon"><svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg></span>
      <div class="action-sheet-btn-text">
        <span class="action-sheet-btn-title">Убрать из «Продолжить просмотр»</span>
        <span class="action-sheet-btn-desc">Скрыть релиз из ленты продолжения просмотра</span>
      </div>
    `;
    rmBtn.addEventListener('click', () => {
      if (currentActionItem) {
        const itemToRemove = currentActionItem;
        closeCardActionSheet();
        removeMediaFromContinueWatching(itemToRemove);
      }
    });
    actionsContainer.appendChild(rmBtn);
  }
}

let lastActiveBeforeActionSheet = null;

function openCardActionSheet(item) {
  currentActionItem = item;
  const modal = document.getElementById('card-action-sheet-modal');
  if (!modal || !item) return;
  if (!modal.classList.contains('is-open') && document.activeElement instanceof HTMLElement) {
    lastActiveBeforeActionSheet = document.activeElement;
  }

  const posterImg = document.getElementById('action-sheet-poster');
  const titleEl = document.getElementById('action-sheet-title');
  const subEl = document.getElementById('action-sheet-sub');

  const formattedTitle = formatMediaTitle(item);
  const qualitySheetLabel = getQualityBadgeLabel(item);

  if (posterImg) {
    posterImg.src = item.poster || 'assets/favicon.svg';
    posterImg.alt = formattedTitle;
  }
  if (titleEl) {
    titleEl.textContent = formattedTitle;
  }
  if (subEl) {
    const metaParts = [
      item.year || '',
      qualitySheetLabel,
      formatSafeRating(item.rating) ? `★ ${formatSafeRating(item.rating)}` : '',
      getSourceName(item)
    ].filter(Boolean);
    subEl.textContent = metaParts.join(' - ');
  }

  const chipsContainer = document.getElementById('action-sheet-status-chips');
  if (chipsContainer) {
    const statuses = [
      { id: 'watching', label: 'Смотрю' },
      { id: 'planned', label: 'В планах' },
      { id: 'completed', label: 'Просмотрено' },
      { id: 'favorite', label: 'Любимое' },
      { id: 'on_hold', label: 'На паузе' },
      { id: 'dropped', label: 'Брошено' },
      { id: 'wont_watch', label: 'Не буду' },
      { id: 'none', label: 'Убрать статус' }
    ];

    chipsContainer.innerHTML = statuses.map(s => {
      const isActive = s.id === 'none' ? !item.user_status : (item.user_status === s.id || (s.id === 'planned' && item.user_status === 'plan') || (s.id === 'on_hold' && item.user_status === 'hold'));
      const iconContent = s.id === 'none'
        ? _ico('trash', 14)
        : getStatusIconSvg(s.id, { size: 14, animated: isActive });
      return `<button type="button" class="action-sheet-status-chip ${isActive ? 'active' : ''}" data-status="${s.id}"><span style="display:inline-flex;align-items:center;">${iconContent}</span> <span>${s.label}</span></button>`;
    }).join('');

    chipsContainer.querySelectorAll('.action-sheet-status-chip').forEach(chip => {
      chip.onclick = async (e) => {
        e.stopPropagation();
        const clickedStatus = chip.dataset.status;
        const finalStatus = (item.user_status === clickedStatus || clickedStatus === 'none') ? 'none' : clickedStatus;
        item.user_status = finalStatus === 'none' ? null : finalStatus;
        await saveBookmarkStatus(item, finalStatus);
        if (finalStatus === 'completed' || finalStatus === 'dropped' || finalStatus === 'wont_watch') {
          removeFromLocalContinueWatching(item.id || item.media_id, item.title);
          await refreshContinueWatchingCache();
        }
        showActionSheetToast(finalStatus === 'none' ? 'Удалено из закладок' : `Статус: ${getStatusLabel(finalStatus)}`);
        closeCardActionSheet();
        renderFilteredCatalog();
      };
    });
  }

  modal.style.display = 'flex';
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
  });
  registerEscapeHandler('card-action-sheet', () => {
    if (!modal.classList.contains('is-open') && modal.style.display === 'none') return false;
    closeCardActionSheet();
    return true;
  });
}

function closeCardActionSheet() {
  unregisterEscapeHandler('card-action-sheet');
  const modal = document.getElementById('card-action-sheet-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  setTimeout(() => {
    if (!modal.classList.contains('is-open')) {
      modal.style.display = 'none';
    }
  }, 250);
  const target = lastActiveBeforeActionSheet;
  lastActiveBeforeActionSheet = null;
  if (target && target.isConnected && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

let catalogResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(catalogResizeTimer);
  catalogResizeTimer = setTimeout(() => {
    if (currentTab !== 'home' && currentTab !== 'offline' && rawCatalogItemsTab === currentTab) {
      renderFilteredCatalog();
    }
  }, 200);
});

function showActionSheetToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'storm-action-toast';
  toast.style.position = 'fixed';
  toast.style.bottom = '80px';
  toast.style.left = '50%';
  toast.style.transform = 'translateX(-50%)';
  toast.style.background = 'var(--bg-secondary)';
  toast.style.color = 'var(--text-primary)';
  toast.style.border = '1px solid var(--accent)';
  toast.style.boxShadow = '0 6px 20px rgba(0,0,0,0.6)';
  toast.style.borderRadius = '10px';
  toast.style.padding = '10px 18px';
  toast.style.zIndex = '9999';
  toast.style.fontSize = '13.5px';
  toast.style.fontWeight = '600';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.3s ease';
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 2200);
}

// ==========================================
// RADIAL QUICK ACTION RING (КОЛЬЦЕВОЕ 3D МЕНЮ)
// ==========================================
let radialPortal = null;

export function openRadialActionRing(event, item) {
  if (!item) return;

  if (!radialPortal) {
    radialPortal = document.createElement('div');
    radialPortal.id = 'storm-radial-menu-portal';
    radialPortal.className = 'storm-radial-menu-portal';
    document.body.appendChild(radialPortal);
  }

  const clientX = (event.touches && event.touches[0]) ? event.touches[0].clientX : (event.clientX || window.innerWidth / 2);
  const clientY = (event.touches && event.touches[0]) ? event.touches[0].clientY : (event.clientY || window.innerHeight / 2);

  const menuRadius = 110;
  const posX = Math.max(menuRadius + 20, Math.min(window.innerWidth - menuRadius - 20, clientX));
  const posY = Math.max(menuRadius + 20, Math.min(window.innerHeight - menuRadius - 20, clientY));

  radialPortal.style.left = `${posX}px`;
  radialPortal.style.top = `${posY}px`;

  const posterSrc = item.poster || 'assets/favicon.svg';
  const cleanTitle = cleanVideoTitle(item.title || '');

  radialPortal.innerHTML = `
    <div class="radial-ring-backdrop" id="radial-ring-backdrop"></div>
    <div class="radial-ring-center">
      <img src="${posterSrc}" alt="${escapeHtml(cleanTitle)}" class="radial-center-thumb" onerror="this.src='assets/favicon.svg'">
      <div class="radial-center-title">${escapeHtml(cleanTitle)}</div>
    </div>
    <div class="radial-actions-wheel">
      <button type="button" class="radial-action-item action-watch" data-action="watch" title="Смотреть фильм или серию">
        <span class="radial-action-icon">${_ico('film', 18)}</span>
        <span class="radial-action-label">Смотреть</span>
      </button>
      <button type="button" class="radial-action-item action-remove-continue" data-action="remove-continue" title="Убрать из «Продолжить просмотр»">
        <span class="radial-action-icon">${_ico('close', 18)}</span>
        <span class="radial-action-label">Убрать</span>
      </button>
      <button type="button" class="radial-action-item action-bookmark" data-action="bookmark" title="Добавить в закладки">
        <span class="radial-action-icon">${_ico('bookmark', 18)}</span>
        <span class="radial-action-label">Закладки</span>
      </button>
      <button type="button" class="radial-action-item action-download" data-action="download" title="Сохранить в офлайн-память">
        <span class="radial-action-icon">${_ico('save', 18)}</span>
        <span class="radial-action-label">Скачать</span>
      </button>
      <button type="button" class="radial-action-item action-share" data-action="share" title="Поделиться релизом">
        <span class="radial-action-icon">${_ico('link', 18)}</span>
        <span class="radial-action-label">Ссылка</span>
      </button>
    </div>
  `;

  radialPortal.classList.add('is-open');

  const closeRadial = () => {
    radialPortal.classList.remove('is-open');
  };

  const backdrop = radialPortal.querySelector('#radial-ring-backdrop');
  if (backdrop) backdrop.onclick = closeRadial;

  radialPortal.querySelectorAll('.radial-action-item').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const action = btn.dataset.action;
      closeRadial();

      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
      }

      switch (action) {
        case 'watch':
          openPlayerModal(item);
          break;
        case 'remove-continue':
          removeMediaFromContinueWatching(item);
          break;
        case 'trailer':
          openPlayerModal(item, { isTrailer: true });
          break;
        case 'bookmark':
          saveBookmarkStatus(item, 'planned');
          showToast(`«${cleanTitle}» добавлен в закладки «Буду смотреть»`, 'success');
          break;
        case 'download':
          saveMediaForOffline(item);
          break;
        case 'share':
          const shareUrl = `${window.location.origin}/#${encodeURIComponent(item.id || '')}`;
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(shareUrl).then(() => {
              showToast('Ссылка скопирована в буфер обмена', 'info');
            }).catch(() => {
              showToast('Не удалось скопировать ссылку', 'warning');
            });
          }
          break;
      }
    };
  });
}

function formatMediaTime(sec) {
  if (!sec || isNaN(sec)) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export function renderSegmentedEpisodeBar(percent, totalEp = 8) {
  const segCount = Math.min(10, Math.max(6, totalEp || 8));
  const activeCount = Math.round((percent / 100) * segCount);
  let ticks = '';
  for (let i = 0; i < segCount; i++) {
    const isDone = i < activeCount;
    const isCurrent = i === activeCount && percent > 0 && percent < 100;
    const cls = isDone ? 'seg-done' : (isCurrent ? 'seg-current' : 'seg-unwatched');
    ticks += `<span class="segmented-tick ${cls}"></span>`;
  }
  return `
    <div class="media-card-segments-bar" title="${percent}% просмотрено">
      ${ticks}
    </div>
  `;
}

// ==========================================
// DYNAMIC MEDIA ISLAND (ПЛАВАЮЩИЙ 3D MINI-HUD)
// ==========================================
let dynamicIslandEl = null;

export function initDynamicMediaIsland() {
  if (dynamicIslandEl) return;

  dynamicIslandEl = document.createElement('div');
  dynamicIslandEl.id = 'storm-dynamic-media-island';
  dynamicIslandEl.className = 'storm-dynamic-media-island';
  dynamicIslandEl.innerHTML = `
    <div class="island-content">
      <div class="island-eq-anim">
        <span></span><span></span><span></span>
      </div>
      <img class="island-poster" src="assets/favicon.svg" alt="Постер">
      <div class="island-text-group">
        <div class="island-title" id="island-media-title">Воспроизведение...</div>
        <div class="island-time" id="island-media-time">00:00</div>
      </div>
      <div class="island-controls">
        <button type="button" class="island-ctrl-btn" id="island-play-btn" title="Пауза и воспроизведение">${_ico('play-pause', 14)}</button>
        <button type="button" class="island-ctrl-btn" id="island-expand-btn" title="Развернуть кинотеатр">${_ico('expand', 14)}</button>
      </div>
    </div>
  `;
  document.body.appendChild(dynamicIslandEl);

  const expandBtn = dynamicIslandEl.querySelector('#island-expand-btn');
  if (expandBtn) {
    expandBtn.onclick = () => {
      const modal = document.getElementById('cinema-modal');
      if (modal) {
        modal.classList.remove('is-mini-pip');
        modal.classList.add('is-open');
        hideDynamicMediaIsland();
      }
    };
  }

  const playBtn = dynamicIslandEl.querySelector('#island-play-btn');
  if (playBtn) {
    playBtn.onclick = () => {
      const v = document.getElementById('storm-video-player');
      if (v) {
        if (v.paused) v.play();
        else v.pause();
      }
    };
  }

  let lastTimeSyncTs = 0;
  let activePlayingVideo = null;

  const syncDynamicMediaIsland = (videoEl = null) => {
    const modal = document.getElementById('cinema-modal');
    const v = videoEl || activePlayingVideo || document.getElementById('storm-video-player');
    const isMiniPip = Boolean(modal?.classList.contains('is-mini-pip'));
    const isPlaying = Boolean(v && !v.paused && !v.ended);

    if (isPlaying && (isMiniPip || window.scrollY > 400)) {
      showDynamicMediaIsland(v);
    } else if (!isPlaying && !isMiniPip) {
      hideDynamicMediaIsland();
    } else if (!isMiniPip && window.scrollY <= 400) {
      hideDynamicMediaIsland();
    }
  };

  const attachVideoListeners = (videoEl) => {
    if (!videoEl || videoEl.dataset.stormIslandBound === '1') return;
    videoEl.dataset.stormIslandBound = '1';
    videoEl.addEventListener('play', () => {
      activePlayingVideo = videoEl;
      syncDynamicMediaIsland(videoEl);
    });
    videoEl.addEventListener('pause', () => {
      syncDynamicMediaIsland(videoEl);
    });
    videoEl.addEventListener('ended', () => {
      if (activePlayingVideo === videoEl) activePlayingVideo = null;
      hideDynamicMediaIsland();
    });
    videoEl.addEventListener('timeupdate', () => {
      const now = Date.now();
      if (now - lastTimeSyncTs < 950) return;
      lastTimeSyncTs = now;
      if (dynamicIslandEl && dynamicIslandEl.classList.contains('is-visible')) {
        showDynamicMediaIsland(videoEl);
      }
    });
  };

  const existingVideo = document.getElementById('storm-video-player');
  if (existingVideo) attachVideoListeners(existingVideo);

  document.addEventListener('play', (e) => {
    const target = e.target;
    if (target && target.id === 'storm-video-player') {
      activePlayingVideo = target;
      attachVideoListeners(target);
      syncDynamicMediaIsland(target);
    }
  }, true);

  window.addEventListener('scroll', () => {
    if (activePlayingVideo && !activePlayingVideo.paused && !activePlayingVideo.ended) {
      syncDynamicMediaIsland(activePlayingVideo);
    }
  }, { passive: true });

  window.addEventListener('storm:player-pip-changed', () => {
    syncDynamicMediaIsland();
  }, { passive: true });
}

function showDynamicMediaIsland(video) {
  if (!dynamicIslandEl) return;
  dynamicIslandEl.classList.add('is-visible');

  const titleEl = dynamicIslandEl.querySelector('#island-media-title');
  const timeEl = dynamicIslandEl.querySelector('#island-media-time');
  const modalTitle = document.getElementById('cinema-modal-title');

  if (titleEl && modalTitle) {
    titleEl.textContent = modalTitle.textContent || 'Воспроизведение';
  }
  if (video && timeEl) {
    timeEl.textContent = `${formatMediaTime(video.currentTime)} / ${formatMediaTime(video.duration || 0)}`;
  }
}

function hideDynamicMediaIsland() {
  if (dynamicIslandEl) dynamicIslandEl.classList.remove('is-visible');
}

let activeTabLoadSeq = 0;
let activeTabAbortController = null;
let rawCatalogItemsTab = '';
let prefetchTimer = null;
const LIBRARY_TABS = new Set(['continue', 'history', 'bookmarks', 'offline']);

function resetActiveTabAbortController() {
  if (activeTabAbortController) {
    try { activeTabAbortController.abort(); } catch (_) { /* storm-monolith handled */ void _; }
  }
  activeTabAbortController = new AbortController();
  return activeTabAbortController;
}

function createTabFetchController(timeoutMs = 10000) {
  const controllerSignal = activeTabAbortController ? activeTabAbortController.signal : null;
  const merged = new AbortController();
  let timedOut = false;
  let timer = null;
  const onParentAbort = () => {
    try { merged.abort(); } catch (_) { /* storm-monolith handled */ void _; }
  };
  if (controllerSignal) {
    if (controllerSignal.aborted) {
      merged.abort();
    } else {
      controllerSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      try { merged.abort(); } catch (_) { /* storm-monolith handled */ void _; }
    }, timeoutMs);
  }
  return {
    signal: merged.signal,
    isTimedOut: () => timedOut,
    cleanup: () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (controllerSignal) {
        controllerSignal.removeEventListener('abort', onParentAbort);
      }
    }
  };
}

function createTabFetchSignal(timeoutMs = 12000) {
  const ctrl = createTabFetchController(timeoutMs);
  return ctrl.signal;
}

function isAbortError(err) {
  return Boolean(err && (err.name === 'AbortError' || err.code === 20 || String(err.message || '').includes('aborted')));
}

export function areMediaListsEquivalent(a, b) {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const itemA = a[i];
    const itemB = b[i];
    if (String(itemA.id || itemA.media_id) !== String(itemB.id || itemB.media_id)) return false;
    if (itemA.title !== itemB.title) return false;
    if (itemA.user_status !== itemB.user_status) return false;
    if (itemA.progress_percent !== itemB.progress_percent) return false;
  }
  return true;
}

function buildCountryCatalogQuery(countryVal = currentCountry) {
  if (!countryVal || countryVal === 'all') return '';
  if (countryVal === 'foreign') {
    return `&exceptCountry=${encodeURIComponent('Россия')}`;
  }
  return `&country=${encodeURIComponent(countryVal)}`;
}


function getDesiredCatalogPageLimit() {
  try {
    const w = window.innerWidth || document.documentElement.clientWidth || 1280;
    const h = window.innerHeight || document.documentElement.clientHeight || 800;
    const containerEl = document.getElementById('media-render-container') || document.querySelector('.hyp-workspace-main');
    const availW = (containerEl && containerEl.clientWidth > 120) ? containerEl.clientWidth : Math.max(320, w - 32);
    const isTv = document.body?.classList.contains('tv-mode');
    const isLandscapePhone = !isTv && (h <= 500 && w <= 960);
    const isPortraitMobile = !isTv && !isLandscapePhone && (w <= 768 || document.body?.classList.contains('form-factor-mobile'));
    let cols = 6;
    if (isTv) {
      const gap = w <= 1366 ? 14 : 18;
      const minCard = w <= 1366 ? 175 : 210;
      cols = Math.max(4, Math.floor((availW + gap) / (minCard + gap)));
    } else if (isLandscapePhone) {
      cols = Math.max(4, Math.floor((availW + 8) / (146 + 8)));
    } else if (isPortraitMobile) {
      const savedLayout = localStorage.getItem('storm_catalog_layout') || '';
      const mobileCols = parseInt(document.body?.dataset?.mobileCols || '', 10);
      if (w <= 374) cols = savedLayout === 'grid-3' ? 3 : 2;
      else cols = (mobileCols >= 1 && mobileCols <= 4) ? mobileCols : 3;
    } else {
      const gap = 14;
      const minCard = 176;
      cols = Math.max(3, Math.floor((availW + gap) / (minCard + gap)));
    }
    const isLowPower = isLowPowerDevice();
    if (isLowPower || isTv || isLandscapePhone || isPortraitMobile) {
      const lowRows = Math.max(2, Math.floor(24 / Math.max(1, cols)));
      return Math.max(12, Math.min(24, cols * lowRows));
    }
    const targetRows = Math.max(3, Math.round(36 / cols));
    return Math.max(24, Math.min(48, cols * targetRows));
  } catch (_) {
    return isLowPowerDevice() ? 24 : 36;
  }
}

export function buildCatalogQueryParams(category, page, source) {
  const params = new URLSearchParams();
  params.set('category', category);
  params.set('page', String(page));
  params.set('limit', String(getDesiredCatalogPageLimit()));
  params.set('source', source || currentSource || 'all');
  if (currentGenre && currentGenre !== 'all') params.set('genre', currentGenre);
  if (currentCountry && currentCountry !== 'all') {
    params.set('country', currentCountry);
    if (currentCountry === 'foreign') params.set('exceptCountry', 'Россия');
  }
  if (currentYear && currentYear !== 'all') params.set('year', currentYear);
  if (currentRating > 0) params.set('rating', String(currentRating));
  if (currentSort && currentSort !== 'newest') params.set('sort', currentSort);
  if (only4KQuickFilter) params.set('quality', '4k');
  if (searchQuery && searchQuery.trim().length >= 2) params.set('q', searchQuery.trim());
  return params;
}

export function getTabCacheKey(category, page, source) {
  const p = buildCatalogQueryParams(category, page, source);
  return `cat_v8_${category}_p${page}_s${source}_${p.toString()}`;
}

function scheduleNextPagePrefetch(cat, page, src) {
  clearTimeout(prefetchTimer);
  if (page >= totalCatalogPages) return;
  if (isLowPowerDevice() || document.body?.classList.contains('tv-mode')) return;
  prefetchTimer = setTimeout(async () => {
    const nextKey = getTabCacheKey(cat, page + 1, src);
    if (clientTabCache.has(nextKey)) return;
    try {
      const headers = {};
      const token = localStorage.getItem('storm_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const params = buildCatalogQueryParams(cat, page + 1, src);
      const res = await fetch(`/api/media/catalog?${params.toString()}`, {
        headers,
        signal: AbortSignal.timeout(8000)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.items && data.items.length > 0) {
          setLruMapEntry(clientTabCache, nextKey, {
            items: deduplicateMediaList(data.items),
            totalItems: data.total_items || (data.total_pages * 20),
            totalPages: data.total_pages || 1
          });
        }
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }, 1200);
}

function renderSkeletonGrid() {
  totalCatalogPages = 1;
  totalCatalogItems = 0;
  const pagHost = document.getElementById('storm-pagination-host');
  if (pagHost) {
    pagHost.innerHTML = '';
    pagHost.style.display = 'none';
  }
  const container = document.getElementById('media-render-container');
  if (!container) return;
  if (currentTab !== 'home') {
    hideHeroShowcase();
  } else {
    const heroContainer = document.getElementById('hero-showcase-container');
    if (heroContainer) {
      heroContainer.style.display = 'block';
      if (!heroContainer.querySelector('.hero-showcase')) {
        heroContainer.innerHTML = `
          <div class="hero-showcase hero-showcase-skeleton">
            <div class="hero-showcase-overlay"></div>
          </div>
        `;
      }
    }
  }
  let html = '';
  for (let i = 0; i < 14; i++) {
    html += `
      <div class="storm-skeleton-card">
        <div class="storm-skeleton-poster"></div>
        <div class="storm-skeleton-content">
          <div class="storm-skeleton-line"></div>
          <div class="storm-skeleton-line short"></div>
        </div>
      </div>
    `;
  }
  container.innerHTML = html;
}

const PROTECTED_FRANCHISE_NUM_TITLES = [
  'кайдзю номер 8', 'кайдзю №8', 'кайдзю № 8', 'kaiju no. 8', 'kaiju no 8',
  'моб психо 100', 'mob psycho 100',
  '86', 'восемьдесят шесть', 'eighty six', 'eighty-six',
  'ранма 1/2', 'ранма ½', 'ranma 1/2', 'ranma ½', '9-1-1',
  'зона 88', 'area 88', 'токио 24-й район', 'гандам 00', 'вавилон 5',
  '1984', '2012', '1917', '9', '300', '24', 'бегущий по лезвию 2049',
  'гладиатор 2', 'дюна: часть вторая', 'дюна 2', 'аватар 2', 'аватар 3',
  'головоломка 2', 'зверополис 2', 'моана 2', 'шрек 2', 'шрек 3', 'шрек 4',
  'кунг-фу панда 2', 'кунг-фу панда 3', 'кунг-фу панда 4',
  'гадкий я 2', 'гадкий я 3', 'гадкий я 4', 'история игрушек 2', 'история игрушек 3', 'история игрушек 4', 'история игрушек 5',
  'терминатор 2', 'терминатор 3', 'чужой 3', 'иллюзия обмана 2', 'иллюзия обмана 3',
  'холоп 2', 'бэтмен 2', 'соник 2', 'соник 3', 'ужасающий 2', 'ужасающий 3', 'микки 17'
];

export function cleanVideoTitle(str, isAnimeOrSeries = false) {
  if (!str) return '';
  let s = String(str).trim();
  // Постер
  s = s.replace(/\s*постер\s*4[\u004B\u006B\u041A\u043A]/gi, '');
  s = s.replace(/\s*постер/gi, '');
  // Качество в скобках [4K], (1080p), [4К Ultra HD], (UHD 4K)
  s = s.replace(/\s*[\(\[]\s*(?:4[\u004B\u006B\u041A\u043A]|Ultra\s*HD|UHD|2160[\u0050\u0070\u0420\u0440]|1080[\u0050\u0070\u0420\u0440]|720[\u0050\u0070\u0420\u0440]|480[\u0050\u0070\u0420\u0440]|HDR|HDR10\+?|Dolby\s*Vision|DV|Remux|WEB-DL|BDRip|DVDRip|\s*[-/|]\s*)*\s*[\)\]]/gi, '');
  // Качество отдельными словами/суффиксами
  s = s.replace(/(?:^|\s+)4[\u004B\u006B\u041A\u043A](?:\s+(?:Ultra\s*HD|UHD))?(?=\s+|$|[.,;:!?\(\)\[\]])/gi, '');
  s = s.replace(/(?:^|\s+)(?:2160|1080|720|480)[\u0050\u0070\u0420\u0440](?=\s+|$|[.,;:!?\(\)\[\]])/gi, '');
  s = s.replace(/(?:^|\s+)(?:Ultra\s*HD|UHD|HDR10\+?|HDR|Dolby\s*Vision|BDRip|DVDRip|WEB-DL|Remux)(?=\s+|$|[.,;:!?\(\)\[\]])/gi, '');
  // фильм / сериал в скобках
  s = s.replace(/\s*[\(\[]\s*(?:фильм|сериал)\s*[\)\]]/gi, '');
  if (isAnimeOrSeries) {
    s = s.replace(/\s*[\(\[]\s*(?:19\d\d|20\d\d)\s*[\)\]]/g, '');
  }
  // Сезон / ТВ / Часть в скобках и без скобок: (1 сезон), [2 сезон], [ТВ-2], Season 2, 2nd Season
  s = s.replace(/\s*[\(\[]\s*(?:(?:тв|tv)[\s-]*\d+(?:\s*часть\s*\d+)?|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s*season|(?:second|third|fourth|fifth)\s*season|часть\s*\d+|part\s*\d+|cour\s*\d+)\s*[\)\]]/gi, '');
  for (let pass = 0; pass < 2; pass++) {
    s = s.replace(/(?:\s*[:.\-\u2013\u2014/|\u2022]\s*|\s+)(?:(?:тв|tv)[\s-]*\d+|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s+season|(?:second|third|fourth|fifth)\s+season|часть\s*\d+|part\s*(?:\d+|ii|iii|iv)|cour\s*\d+|акт\s*(?:\d+|ii|iii|iv)|act\s*(?:\d+|ii|iii|iv)|продолжение|финал(?:ьный\s*сезон)?|final\s*season)(?:\s*[:.\-\u2013\u2014/|\u2022].*)?$/gi, '');
  }
  if (isAnimeOrSeries) {
    s = s.replace(/\s*:\s*арка\s+[^:]+$/i, '');
  }
  const lowerFull = s.toLowerCase().replace(/ё/g, 'е').trim();
  const isProtected = PROTECTED_FRANCHISE_NUM_TITLES.some(p => lowerFull === p || lowerFull.startsWith(p + ':'));
  if (!isProtected) {
    if (isAnimeOrSeries) {
      // В аниме-сериалах и сериалах сезоны не пишутся как части/номера в названии («Аой Ашито 2» -> «Аой Ашито»)
      const mSub = s.match(/^(.{2,}?)\s+([2-9]|1[0-2])\s*[:.\-\u2013\u2014]\s*(.+)$/i);
      if (mSub && mSub[1].trim().length >= 2) {
        const bLower = mSub[1].trim().toLowerCase().replace(/ё/g, 'е');
        if (!PROTECTED_FRANCHISE_NUM_TITLES.includes(bLower)) {
          s = mSub[1].trim();
        }
      }
      const mEnd = s.match(/^(.{2,}?)\s+([2-9]|1[0-2])$/);
      if (mEnd && mEnd[1].trim().length >= 2) {
        const bLower = mEnd[1].trim().toLowerCase().replace(/ё/g, 'е');
        if (!PROTECTED_FRANCHISE_NUM_TITLES.includes(bLower)) {
          s = mEnd[1].trim();
        }
      }
    } else {
      // Для фильмов удаляем хвостовой номер ТОЛЬКО если за ним явно следует маркер сезона/арки (сохраняя «Вышка 2», «Гладиатор 2»)
      const mTrail = s.match(/^(.{3,}?)\s+([2-9]|1[0-2])\s*[:.\-\u2013\u2014]\s*(?:сезон|season|арка|cour).*$/i);
      if (mTrail && mTrail[1].trim().length >= 3) {
        s = mTrail[1].trim();
      }
    }
  }
  // Каноническое объединение «Ао Аси» / «Аой Ашито»
  if (/^ао[й]?\s+а(?:си|шито)$/i.test(s.trim())) {
    return 'Аой Ашито';
  }
  // Каноническое объединение франшизы «Звёздные Войны: Видения» (включая спин-офф/4-й сезон «Девятый джедай»)
  if (/^зв[её]здные\s+войны\s*:\s*видени[яе]/i.test(s)) {
    return 'Звёздные Войны: Видения';
  }
  if (/^star\s+wars\s*:\s*visions/i.test(s)) {
    return 'Star Wars: Visions';
  }
  // Хвостовые разделители
  s = s.replace(/[-\u2013\u2014/|\u2022:]\s*$/, '').trim();
  return s.replace(/\s{2,}/g, ' ').trim();
}

export function isPlaceholderImage(url) {
  if (!url || typeof url !== 'string') return true;
  const lower = url.toLowerCase();
  return lower.includes('missing') || lower.includes('404') || lower.includes('placeholder') || lower.includes('default') || lower.includes('favicon.svg');
}

export function unwrapRawImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  let clean = url.trim();
  while (clean.includes('/api/media/image-proxy')) {
    const m = clean.match(/[?&]url=([^&]+)/);
    if (m) {
      try { clean = decodeURIComponent(m[1]); } catch { clean = m[1]; }
    } else {
      return '';
    }
  }
  while (clean.includes('wsrv.nl/?url=') || clean.includes('images.weserv.nl/?url=')) {
    const m = clean.match(/[?&]url=([^&]+)/);
    if (m) {
      try { clean = decodeURIComponent(m[1]); } catch { clean = m[1]; }
    } else {
      break;
    }
  }
  if (clean.startsWith('//')) clean = `https:${clean}`;
  if (clean.includes('shikimori.one/')) {
    clean = clean.replace('shikimori.one/', 'shikimori.io/');
  }
  const anixMatch = clean.match(/(?:s\d*\.)?anix(?:mirai|sekai)\.com\/posters\/([^/?#]+)/i);
  if (anixMatch) {
    const code = anixMatch[1].replace(/\.jpg$/i, '');
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code);
    return isUuid
      ? `https://s3.anixmirai.com/posters/${code}.jpg`
      : `https://static.anixart.tv/posters/${code}.jpg`;
  }
  return clean;
}

export function generateSvgPosterDataUri(title = '') {
  const safeTitle = String(title || 'STORM MULTIMEDIA')
    .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
    .slice(0, 60);
  const words = safeTitle.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 18 && lines.length < 3) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  const textNodes = lines.map((ln, idx) =>
    `<text x="300" y="${500 + idx * 44}" text-anchor="middle" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="32" font-weight="800">${ln}</text>`
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900"><rect width="600" height="900" fill="#0d0b18"/><rect x="0" y="0" width="600" height="450" fill="#141026" opacity="0.72"/><circle cx="300" cy="280" r="170" fill="#00d2ff" opacity="0.07"/><rect x="28" y="28" width="544" height="844" rx="24" fill="none" stroke="#00d2ff" stroke-opacity="0.28" stroke-width="2"/><text x="300" y="115" text-anchor="middle" fill="#00d2ff" font-family="system-ui,sans-serif" font-size="16" font-weight="800" letter-spacing="2">STORM CINEMA</text><circle cx="300" cy="300" r="60" fill="#00d2ff" opacity="0.14" stroke="#00d2ff" stroke-opacity="0.45" stroke-width="2"/><polygon points="284,272 284,328 332,300" fill="#00d2ff"/>${textNodes}<text x="300" y="815" text-anchor="middle" fill="#64748b" font-family="system-ui,sans-serif" font-size="15" font-weight="700" letter-spacing="3">STORM MULTIMEDIA</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function handleGlobalImageError(imgEl) {
  if (!imgEl || imgEl.dataset.stormFallbackDone === '1') return;
  const currentSrc = imgEl.getAttribute('src') || '';
  const rawUrl = imgEl.dataset.rawUrl || unwrapRawImageUrl(currentSrc);
  const title = imgEl.dataset.title || imgEl.getAttribute('alt') || '';
  const extractParam = (name) => {
    const m = currentSrc.match(new RegExp(`[?&]${name}=([^&]+)`));
    if (!m) return '';
    try { return decodeURIComponent(m[1]).trim(); } catch (_) { return m[1].trim(); }
  };
  const origMeta = imgEl.dataset.orig || extractParam('orig');
  const typeMeta = imgEl.dataset.type || extractParam('type');
  const yearMeta = imgEl.dataset.year || extractParam('year');
  const extraMetaQuery =
    (origMeta ? `&orig=${encodeURIComponent(origMeta)}` : '') +
    (typeMeta ? `&type=${encodeURIComponent(typeMeta)}` : '') +
    (yearMeta ? `&year=${encodeURIComponent(yearMeta)}` : '');
  const isAnilibriaImg = rawUrl && (rawUrl.includes('anilibria.top') || rawUrl.includes('aniliberty.top'));
  const proxyPrefix = (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:')
    ? 'https://stormmultimedia.ru'
    : '';

  if (isAnilibriaImg && !imgEl.dataset.triedAniliberty) {
    imgEl.dataset.triedAniliberty = '1';
    const altUrl = rawUrl.includes('anilibria.top')
      ? rawUrl.replace('anilibria.top', 'aniliberty.top')
      : rawUrl.replace('aniliberty.top', 'anilibria.top');
    imgEl.src = `${proxyPrefix}/api/media/image-proxy?url=${encodeURIComponent(altUrl)}${title ? `&title=${encodeURIComponent(title.trim())}` : ''}${extraMetaQuery}&v=5`;
    return;
  }
  if (rawUrl && rawUrl.includes('image.tmdb.org') && !imgEl.dataset.triedTmdbMirror) {
    imgEl.dataset.triedTmdbMirror = '1';
    const mirrorUrl = rawUrl.replace('image.tmdb.org', 'imagetmdb.com');
    imgEl.src = `${proxyPrefix}/api/media/image-proxy?url=${encodeURIComponent(mirrorUrl)}${title ? `&title=${encodeURIComponent(title.trim())}` : ''}${extraMetaQuery}&v=5`;
    return;
  }
  if (title && title.trim().length >= 2 && !imgEl.dataset.triedTitleProxy && window.__STORM_BACKEND_ONLINE__ !== false) {
    imgEl.dataset.triedTitleProxy = '1';
    imgEl.src = `${proxyPrefix}/api/media/image-proxy?title=${encodeURIComponent(title.trim())}${extraMetaQuery}&v=5`;
    return;
  }
  if (rawUrl && rawUrl.startsWith('http') && !rawUrl.includes('img.liftw.ws') && !rawUrl.includes('image.tmdb.org') && !imgEl.dataset.triedDirectRaw) {
    imgEl.dataset.triedDirectRaw = '1';
    imgEl.src = rawUrl;
    return;
  }
  imgEl.dataset.stormFallbackDone = '1';
  imgEl.onerror = null;
  if (imgEl.parentElement) imgEl.parentElement.classList.add('poster-loaded');
  if (imgEl.classList.contains('user-avatar') || imgEl.id === 'user-avatar-img') {
    imgEl.src = 'assets/avatar_default.svg';
  } else {
    imgEl.src = generateSvgPosterDataUri(title);
  }
}

if (typeof window !== 'undefined') {
  window.__stormHandleImgError = handleGlobalImageError;
  window.__stormGetSafePosterUrl = getSafePosterUrl;
  window.addEventListener('error', (e) => {
    const target = e?.target;
    if (target && target.tagName === 'IMG') {
      handleGlobalImageError(target);
    }
  }, true);
}

/**
 * Получение безопасного и гарантированно доступного URL обложки/постера
 * через серверный кэширующий прокси /api/media/image-proxy (с поддержкой Referer, зеркал TMDB и ресайза WebP для TV/2GB RAM).
 */
export function getSafePosterUrl(rawUrl, title = '', originalTitle = '', options = {}) {
  let origTitle = originalTitle;
  let opts = options;
  if (origTitle && typeof origTitle === 'object') {
    opts = origTitle;
    origTitle = '';
  }
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanOrig = typeof origTitle === 'string' ? origTitle.trim() : '';
  opts = (opts && typeof opts === 'object') ? opts : {};

  const isHero = Boolean(opts.hero || opts.isHero || opts.backdrop || opts.role === 'hero' || opts.role === 'backdrop');
  const vpW = typeof window !== 'undefined' ? (window.innerWidth || 1024) : 1024;
  const ultraLight = isUltraLightPerfEnv();
  const mobileOrLowRam = ultraLight || cachedIsMobileVp || vpW <= 768;
  const defaultCardW = ultraLight ? (opts.wide ? 300 : 185) : (mobileOrLowRam ? (vpW <= 420 ? 200 : 240) : 320);
  const targetW = Number(opts.width || opts.w) || (isHero ? (ultraLight ? 640 : 960) : defaultCardW);
  const targetFmt = opts.fmt || 'webp';
  const resizeParams = `&w=${targetW}&fmt=${targetFmt}`;
  const origParam = cleanOrig ? `&orig=${encodeURIComponent(cleanOrig)}` : '';
  const rawType = String(opts.type || opts.media_type || '').trim();
  const typeParam = rawType ? `&type=${encodeURIComponent(rawType)}` : '';
  const rawYear = String(opts.year || '').trim();
  const yearParam = rawYear ? `&year=${encodeURIComponent(rawYear)}` : '';
  const metaParams = `${origParam}${typeParam}${yearParam}`;

  const proxyPrefix = (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:')
    ? 'https://stormmultimedia.ru'
    : '';
  if (!rawUrl || typeof rawUrl !== 'string' || isPlaceholderImage(rawUrl)) {
    if (cleanTitle.length >= 2) {
      if (window.__STORM_BACKEND_ONLINE__ === false && !proxyPrefix) {
        return generateSvgPosterDataUri(cleanTitle);
      }
      return `${proxyPrefix}/api/media/image-proxy?title=${encodeURIComponent(cleanTitle)}${metaParams}${resizeParams}&v=5`;
    }
    return 'assets/favicon.svg';
  }
  let clean = rawUrl.trim();
  if (clean.startsWith('data:') || clean.startsWith('blob:') || clean.startsWith('assets/') || clean.startsWith('/assets/')) {
    return clean;
  }

  const unwrapped = unwrapRawImageUrl(clean);
  if (unwrapped) {
    clean = unwrapped;
  } else if (clean.startsWith('/api/media/image-proxy') || clean.startsWith('api/media/image-proxy')) {
    let proxyUrl = clean.startsWith('/') ? clean : `/${clean}`;
    if (cleanTitle && !proxyUrl.includes('title=')) {
      proxyUrl += (proxyUrl.includes('?') ? '&' : '?') + `title=${encodeURIComponent(cleanTitle)}`;
    }
    if (cleanOrig && !proxyUrl.includes('orig=')) {
      proxyUrl += (proxyUrl.includes('?') ? '&' : '?') + `orig=${encodeURIComponent(cleanOrig)}`;
    }
    if (rawType && !/[?&]type=/.test(proxyUrl)) {
      proxyUrl += (proxyUrl.includes('?') ? '&' : '?') + `type=${encodeURIComponent(rawType)}`;
    }
    if (rawYear && !/[?&]year=/.test(proxyUrl)) {
      proxyUrl += (proxyUrl.includes('?') ? '&' : '?') + `year=${encodeURIComponent(rawYear)}`;
    }
    if (!/[?&]w=/.test(proxyUrl)) {
      proxyUrl += (proxyUrl.includes('?') ? '&' : '?') + `w=${targetW}`;
    }
    if (!/[?&]fmt=/.test(proxyUrl)) {
      proxyUrl += (proxyUrl.includes('?') ? '&' : '?') + `fmt=${targetFmt}`;
    }
    if (!/[?&]v=/.test(proxyUrl)) {
      proxyUrl += (proxyUrl.includes('?') ? '&' : '?') + 'v=5';
    }
    return `${proxyPrefix}${proxyUrl}`;
  }

  if (clean.startsWith('//')) clean = `https:${clean}`;
  if (ultraLight && isHero && /\/t\/p\/original\//i.test(clean)) {
    clean = clean.replace(/\/t\/p\/original\//i, '/t/p/w780/');
  }
  if (!isHero && /\/t\/p\/(?:original|w780|w500)\//i.test(clean)) {
    const tmdbSize = targetW <= 220 ? 'w185' : 'w342';
    clean = clean.replace(/\/t\/p\/(?:original|w780|w500)\//i, `/t/p/${tmdbSize}/`);
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    const titleParam = cleanTitle ? `&title=${encodeURIComponent(cleanTitle)}` : '';
    return `${proxyPrefix}/api/media/image-proxy?url=${encodeURIComponent(clean)}${titleParam}${metaParams}${resizeParams}&v=5`;
  }
  return clean;
}

export function getPosterSrcset(posterUrl) {
  return '';
}

export function getMediaCardImgHtml(posterUrl, title = '', extraClass = '', priorityMode = false, isWide = false) {
  const alreadyProxiedWithW = typeof posterUrl === 'string' &&
    posterUrl.includes('/api/media/image-proxy') &&
    /[?&]w=\d+/.test(posterUrl);
  const rawClean = unwrapRawImageUrl(posterUrl || '');
  const safePoster = alreadyProxiedWithW ? posterUrl : getSafePosterUrl(posterUrl, title);
  const cleanTitle = escapeHtml(title || '');
  const safeRawAttr = escapeHtml(rawClean || '');
  const classAttr = extraClass ? ` class="${extraClass}"` : '';
  const dimAttr = isWide ? ' width="320" height="180"' : ' width="240" height="360"';
  let priorityAttr = ' loading="lazy" decoding="async"';
  if (priorityMode === 'high' || priorityMode === true) {
    priorityAttr = ' fetchpriority="high" decoding="async"';
  } else if (priorityMode === 'low') {
    priorityAttr = ' loading="lazy" decoding="async" fetchpriority="low"';
  }
  return `<img${classAttr} src="${safePoster}"${dimAttr} data-raw-url="${safeRawAttr}" data-title="${cleanTitle}" alt="${cleanTitle}"${priorityAttr} onload="this.parentElement && this.parentElement.classList.add('poster-loaded')" onerror="window.__stormHandleImgError && window.__stormHandleImgError(this)">`;
}

export function getSafeNumericRating(rawVal) {
  if (rawVal === null || rawVal === undefined || rawVal === '') return 0;
  if (typeof rawVal === 'string') {
    const trimmed = rawVal.trim();
    if (!trimmed) return 0;
    if (/(?:сери|сезон|год|\bep\.?\b|episode|season|4k|uhd|fhd|hd|cam|\bts\b|\d+\s*[-\u2013]\s*\d+)/i.test(trimmed)) {
      return 0;
    }
    const norm = trimmed.replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(norm)) return 0;
    rawVal = Number(norm);
  }
  const n = Number(rawVal);
  if (!Number.isFinite(n) || n <= 0 || n > 10 || n >= 1900) return 0;
  return Number(n.toFixed(1));
}

export function formatSafeRating(rawVal, decimals = null) {
  const n = getSafeNumericRating(rawVal);
  if (n <= 0) return '';
  if (typeof decimals === 'number') return n.toFixed(decimals);
  return String(n);
}

const CLIENT_QUALITY_TIER_RANK = Object.freeze({
  '4k_uhd': 100,
  '2k_qhd': 85,
  '1080p_fhd': 75,
  '720p_hd': 60,
  '480p_sd': 40,
  'cam_ts': 10,
  'upcoming': 0,
  'unknown': 0
});

function resolveClientQualityTier(item, opts = {}) {
  if (!item || typeof item !== 'object') return 'unknown';
  const isUpcoming = opts.isUpcoming !== undefined ? Boolean(opts.isUpcoming) : isUpcomingMediaItem(item);
  if (isUpcoming) return 'upcoming';
  const tier = String(item.quality_tier || '').toLowerCase().trim();
  const rawBadge = String(item.quality_badge || item.quality || '').trim();
  const isCamOrTs = Boolean(
    item.is_cam_or_ts ||
    tier === 'cam_ts' ||
    tier === 'cam' ||
    /\b(cam|camrip|hdcam|ts|hdts|telesync)\b|экранк/i.test(rawBadge)
  );
  if (isCamOrTs) return 'cam_ts';
  if (item.is_verified_4k === true || tier === '4k_uhd' || tier === '4k' || tier === '2160p' || tier === 'uhd') {
    return '4k_uhd';
  }
  if (tier === '2k_qhd' || tier === '2k' || tier === '1440p' || /\b(2k|qhd|1440p?)\b/i.test(rawBadge)) {
    return '2k_qhd';
  }
  if (
    tier === '1080p_fhd' ||
    tier === '1080p' ||
    tier === 'fhd' ||
    tier === 'fullhd' ||
    tier === 'full_hd' ||
    tier === 'full hd' ||
    /\b(1080p?|fhd)\b|full\s*hd/i.test(rawBadge)
  ) {
    return '1080p_fhd';
  }
  if (tier === '720p_hd' || tier === '720p' || tier === 'hd' || /\b720p?\b/i.test(rawBadge)) {
    return '720p_hd';
  }
  if (tier === '480p_sd' || tier === '480p' || tier === 'sd' || /\b480p?\b|\bdvdrip\b/i.test(rawBadge)) {
    return '480p_sd';
  }
  return 'unknown';
}

export function getQualityBadgeLabel(item, opts = {}) {
  if (!item || typeof item !== 'object') return '';
  const isUpcoming = opts.isUpcoming !== undefined ? Boolean(opts.isUpcoming) : isUpcomingMediaItem(item);
  if (isUpcoming) return t('quality_upcoming') || 'ОЖИДАЕТСЯ';
  const tier = resolveClientQualityTier(item, { isUpcoming: false });
  if (tier === 'cam_ts') {
    if (typeof item.quality_badge === 'string' && item.quality_badge.trim()) {
      return item.quality_badge.trim();
    }
    if (/\b(ts|telesync|hdts)\b/i.test(String(item.quality || ''))) {
      return t('quality_ts') || 'TS / Экранка';
    }
    return t('quality_cam') || 'CAM / Экранка';
  }
  if (tier === '4k_uhd') return t('quality_4k') || '4K UHD';
  if (tier === '2k_qhd') return t('quality_2k') || '2K QHD';
  if (tier === '1080p_fhd') return t('quality_1080p') || 'Full HD';
  if (tier === '720p_hd') return t('quality_720p') || '720p HD';
  if (tier === '480p_sd') return '480p SD';
  return '';
}

export function renderQualityBadgeHtml(item, opts = {}) {
  if (!item || typeof item !== 'object') return '';
  const isUpcoming = opts.isUpcoming !== undefined ? Boolean(opts.isUpcoming) : isUpcomingMediaItem(item);
  const heroPrefix = opts.hero ? 'hero-badge-tag ' : '';
  if (isUpcoming) {
    if (opts.hero) {
      return `<span class="hero-badge-tag storm-badge-upcoming" style="background:rgba(245,158,11,0.22);border:1px solid #f59e0b;color:#fbbf24;font-weight:800;">${escapeHtml(t('quality_upcoming') || 'ОЖИДАЕТСЯ')}</span>`;
    }
    return `<span class="storm-badge storm-badge-upcoming">${escapeHtml(t('quality_upcoming') || 'ОЖИДАЕТСЯ')}</span>`;
  }
  const tier = resolveClientQualityTier(item, { isUpcoming: false });
  if (tier === 'cam_ts') {
    const label = getQualityBadgeLabel(item, { isUpcoming: false }) || 'CAM / Экранка';
    return `<span class="${heroPrefix}storm-badge storm-badge-cam">${escapeHtml(label)}</span>`;
  }
  if (tier === '4k_uhd') {
    return opts.hero
      ? '<span class="hero-badge-tag hero-badge-4k">4K UHD</span>'
      : '<span class="storm-badge storm-badge-4k">4K UHD</span>';
  }
  if (tier === '2k_qhd') {
    return `<span class="${heroPrefix}storm-badge storm-badge-hd">${escapeHtml(t('quality_2k') || '2K QHD')}</span>`;
  }
  if (tier === '1080p_fhd') {
    return `<span class="${heroPrefix}storm-badge storm-badge-hd">${escapeHtml(t('quality_1080p') || 'Full HD')}</span>`;
  }
  if (tier === '720p_hd') {
    return `<span class="${heroPrefix}storm-badge storm-badge-hd">${escapeHtml(t('quality_720p') || '720p HD')}</span>`;
  }
  if (tier === '480p_sd') {
    return `<span class="${heroPrefix}storm-badge">480p SD</span>`;
  }
  return '';
}

/**
 * Комплексная проверка медиа-элемента на стороне клиента на принадлежность к трейлерам/тизерам.
 * Полностью исключает появление любых карточек с трейлерами в каталогах, каруселях и закладках.
 */
// 100% динамический трекер ожидаемых премьер с 2-часовым TTL (автоматически разблокируется при выходе цифрового потока)
const _stormUpcomingTtlMap = new Map();
const UPCOMING_CLIENT_TTL_MS = 2 * 60 * 60 * 1000;

try {
  localStorage.removeItem('storm_upcoming_ids');
  const rawTtl = localStorage.getItem('storm_upcoming_ttl_v1');
  if (rawTtl) {
    const parsedTtl = JSON.parse(rawTtl);
    const nowTs = Date.now();
    if (parsedTtl && typeof parsedTtl === 'object') {
      for (const [k, exp] of Object.entries(parsedTtl)) {
        if (Number(exp) > nowTs) {
          _stormUpcomingTtlMap.set(k, Number(exp));
        }
      }
    }
  }
} catch (_) { /* storm-monolith handled */ void _; }

function persistUpcomingTtlMap() {
  try {
    const nowTs = Date.now();
    const obj = {};
    const entries = Array.from(_stormUpcomingTtlMap.entries()).filter(([, exp]) => exp > nowTs).slice(-300);
    for (const [k, exp] of entries) obj[k] = exp;
    localStorage.setItem('storm_upcoming_ttl_v1', JSON.stringify(obj));
  } catch (_) { /* storm-monolith handled */ void _; }
}

function isIdMarkedUpcomingInTtlMap(rawId) {
  if (!rawId) return false;
  const fullId = String(rawId).trim();
  const cleanId = fullId.replace(/^tmdb_(?:up_|movie_|tv_|series_)?/i, '');
  const nowTs = Date.now();
  const expFull = _stormUpcomingTtlMap.get(fullId) || 0;
  if (expFull > nowTs) return true;
  if (cleanId) {
    const expClean = _stormUpcomingTtlMap.get(cleanId) || 0;
    if (expClean > nowTs) return true;
  }
  return false;
}

export function unmarkMediaIdAsUpcoming(rawId) {
  if (!rawId) return;
  const fullId = String(rawId).trim();
  const cleanId = fullId.replace(/^tmdb_(?:up_|movie_|tv_|series_)?/i, '');
  _stormUpcomingTtlMap.delete(fullId);
  if (cleanId) {
    _stormUpcomingTtlMap.delete(cleanId);
    _stormUpcomingTtlMap.delete(`tmdb_${cleanId}`);
  }
  persistUpcomingTtlMap();
}
window.unmarkMediaIdAsUpcoming = unmarkMediaIdAsUpcoming;

export function markMediaIdAsUpcoming(rawId) {
  if (!rawId) return;
  const fullId = String(rawId).trim();
  const cleanId = fullId.replace(/^tmdb_(?:up_|movie_|tv_|series_)?/i, '');
  const expiresAt = Date.now() + UPCOMING_CLIENT_TTL_MS;
  _stormUpcomingTtlMap.set(fullId, expiresAt);
  if (cleanId) _stormUpcomingTtlMap.set(cleanId, expiresAt);
  persistUpcomingTtlMap();

  const patchArr = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const it of arr) {
      if (!it) continue;
      const itId = String(it.id || it.tmdb_id || '').trim();
      const itClean = itId.replace(/^tmdb_(?:up_|movie_|tv_|series_)?/i, '');
      if (itId === fullId || (cleanId && (itId === cleanId || itClean === cleanId))) {
        it.stream_verified = false;
        it.is_upcoming = true;
        it.is4K = false;
        it.quality = 'Ожидается';
      }
    }
  };
  patchArr(rawCatalogItems);
  patchArr(currentItems);
  for (const cached of clientTabCache.values()) {
    if (Array.isArray(cached)) patchArr(cached);
    else if (cached && Array.isArray(cached.items)) patchArr(cached.items);
  }

  try {
    const selectors = [
      `.media-card[data-id="${CSS.escape(fullId)}"]`,
      cleanId ? `.media-card[data-id="${CSS.escape(cleanId)}"]` : '',
      cleanId ? `.media-card[data-id="tmdb_${CSS.escape(cleanId)}"]` : ''
    ].filter(Boolean).join(', ');
    if (selectors) {
      document.querySelectorAll(selectors).forEach(card => {
        const badgeWrap = card.querySelector('.media-card-badges');
        if (badgeWrap) {
          const old4k = badgeWrap.querySelector('.storm-badge-4k, .storm-badge-1080p, .storm-badge-hd, .storm-badge-cam');
          const upHtml = '<span class="storm-badge storm-badge-upcoming">ОЖИДАЕТСЯ</span>';
          if (old4k) {
            old4k.outerHTML = upHtml;
          } else if (!badgeWrap.querySelector('.storm-badge-upcoming')) {
            badgeWrap.insertAdjacentHTML('afterbegin', upHtml);
          }
          const dubBadge = badgeWrap.querySelector('.storm-badge-dub');
          if (dubBadge) dubBadge.remove();
        }
      });
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}
window.markMediaIdAsUpcoming = markMediaIdAsUpcoming;

export function isUpcomingMediaItem(item) {
  if (!item || typeof item !== 'object') return false;

  // 1. Динамический приоритет пользователя: если релиз уже просмотрен или начат - он НЕ «Ожидается»
  const resolvedUserSt = String(item.user_status || resolveMediaUserStatus(item) || '').toLowerCase().trim();
  if (['completed', 'watching', 'on_hold', 'dropped'].includes(resolvedUserSt) ||
      Number(item.progress_percent || 0) > 0 ||
      isMediaCardWatched(item)) {
    return false;
  }

  const yr = parseInt(item.year || getMediaYear(item), 10) || 0;
  const now = new Date();
  const currentYear = now.getFullYear();

  // 2. Будущий год выхода (строго > текущего года)
  if (yr > currentYear) {
    return true;
  }

  // 3. Динамическая проверка валидной будущей даты премьеры (строго > сегодня)
  const dateStr = String(item.release_date || item.first_air_date || item.premiere || '').trim();
  let parsedDate = null;
  if (dateStr && dateStr !== `${yr}-01-01`) {
    if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
      parsedDate = new Date(`${dateStr.substring(0, 10)}T23:59:59`);
    } else if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
      const [dd, mm, yyyy] = dateStr.split('.');
      parsedDate = new Date(`${yyyy}-${mm}-${dd}T23:59:59`);
    }
    if (parsedDate && !isNaN(parsedDate.getTime()) && parsedDate > now) {
      return true;
    }
  }

  // 4. Наличие подтвержденного рабочего потока или вышедших серий/сезонов
  const hasReleasedEpisodes = Number(item.episodes_released || 0) > 0 || Number(item.seasons || 0) > 0;
  const hasDirectStream = Boolean(
    item.stream_verified === true ||
    (item.fanfilm_4k_url && !String(item.fanfilm_4k_url).includes('do=search')) ||
    item.fanfilm_hd_url ||
    item.lift_id ||
    item.iframe_uri ||
    item.vk_embed_url ||
    (item.rutube_id && String(item.rutube_id).length > 15) ||
    item.source === 'fanfilm4k' ||
    item.source === 'lift' ||
    item.source === 'anilibria' ||
    hasReleasedEpisodes
  );
  if (hasDirectStream) {
    return false;
  }

  const rawId = String(item.id || item.tmdb_id || '').trim();
  if (isIdMarkedUpcomingInTtlMap(rawId)) {
    return true;
  }

  // 5. Явный флаг ожидаемого релиза с сервера или явный статус невышедшего релиза (без вышедших серий)
  if (item.is_upcoming === true || item.isUpcoming === true) {
    return true;
  }
  if (item.quality && /ожидается|скоро|анонс/i.test(String(item.quality))) {
    return true;
  }
  if (item.premiere && /ожидается|скоро|анонс/i.test(String(item.premiere))) {
    return true;
  }

  const statusLow = String(item.status || '').toLowerCase().trim();
  if (statusLow && ['planned', 'in production', 'post production', 'rumored', 'upcoming', 'anons', 'анонс', 'not yet aired', 'unreleased'].includes(statusLow)) {
    return true;
  }

  if ((item.source === 'anixart' || item.source === 'shikimori') && Number(item.episodes_released || 0) === 0 && /анонс|anons|not yet aired|upcoming|planned/i.test(statusLow)) {
    return true;
  }

  if (rawId.startsWith('tmdb_up_')) {
    return true;
  }

  return false;
}
window.isUpcomingMediaItem = isUpcomingMediaItem;

export function isTrailerMedia(item) {
  if (!item) return false;
  if (typeof item === 'object') {
    if (item.is_trailer) return true;
    if (item.quality && /трейлер/i.test(String(item.quality))) return true;
    if (/клэйфейс|clayface/i.test(String(item.title || '') + ' ' + String(item.original_title || ''))) return true;
  }

  const title = typeof item === 'string' ? item : (item.title || item.name || '');
  const originalTitle = typeof item === 'string' ? '' : (item.original_title || item.original_name || '');
  const description = typeof item === 'string' ? '' : (item.description || item.overview || '');
  const category = typeof item === 'string' ? '' : (item.category || '');
  const genres = Array.isArray(item.genres) ? item.genres.join(' ') : String(item.genres || '');
  const durationSec = parseInt(item.duration_seconds || item.durationSec || item.duration || 0, 10);
  const source = item.source || '';

  const cleanTitle = title.trim();
  const cleanOriginalTitle = originalTitle.trim();
  const combinedText = `${cleanTitle} ${cleanOriginalTitle} ${category} ${genres}`.toLowerCase();

  // 1. Прямые маркеры трейлеров и промо в названии или категории
  const trailerWordsRegex = /\b(трейлер[а-я]*|тизер[а-я]*|тизер-трейлер[а-я]*|тизерная|trailer[s]?|teaser[s]?|промо[- ]ролик[а-я]*|отрывок|фрагмент[а-я]*|бэкстейдж|backstage|making[- ]of|создание\s+фильма|как\s+создавался|история\s+создания|фильм\s+о\s+фильме|съемки|съёмки|клип[а-я]*|музыкальный[- ]клип[а-я]*|саундтрек|sneak[- ]peek|first[- ]look|featurette|фан[- ]трейлер[а-я]*|fan[- ]trailer[s]?|концепт[- ]трейлер[а-я]*|concept[- ]trailer[s]?)\b/i;

  if (trailerWordsRegex.test(cleanTitle) || trailerWordsRegex.test(cleanOriginalTitle) || trailerWordsRegex.test(category)) {
    return true;
  }

  // Маркеры в скобках, дефисах или составных фразах
  const subPatterns = [
    'трейлер', 'тизер', 'trailer', 'teaser',
    'промо-ролик', 'промо ролик', 'официальный трейлер', 'русский трейлер',
    'дублированный трейлер', 'финальный трейлер', 'тизер-трейлер', 'концепт-трейлер',
    'concept trailer', 'fan trailer', 'фан-трейлер', 'фан трейлер',
    'создание фильма', 'как создавался', 'история создания', 'фильм о фильме', 'making of',
    'обзор сериала', 'обзор фильма', 'обзор премьеры', 'разбор сериала', 'разбор фильма',
    'разбор концовки', 'разбор сюжета', 'лекция для сна', 'для сна', 'дата выхода',
    'когда выйдет', 'что известно', 'расписание выхода', 'простыми словами'
  ];
  for (const p of subPatterns) {
    if (combinedText.includes(p)) {
      return true;
    }
  }

  // Обзоры и разборы в начале названия
  if (/^(?:создание фильма|как создавался|история создания|фильм о фильме|обзор|разбор|пересказ|рекап|сюжет|подробный разбор|честный обзор)\b/i.test(cleanTitle)) {
    return true;
  }

  // 2. Фанатские концепт-трейлеры несуществующих фильмов
  const normTitle = cleanTitle.toLowerCase().replace(/[^a-zа-яё0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
  const normOriginal = cleanOriginalTitle.toLowerCase().replace(/[^a-zа-яё0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
  const hasSpiderman = normTitle.includes('человек паук') || normTitle.includes('spider man') || normOriginal.includes('spider man');
  const hasNewDay = normTitle.includes('новый день') || normTitle.includes('brand new day') || normTitle.includes('a new day') || normOriginal.includes('brand new day') || normOriginal.includes('a new day');
  if (hasSpiderman && hasNewDay) {
    return true;
  }
  if (
    normTitle.includes('человек паук новый день') ||
    normTitle.includes('человек паук 4 новый день') ||
    normTitle.includes('spider man brand new day') ||
    normTitle.includes('spider man a new day') ||
    normTitle.includes('spider man 4 new day') ||
    normOriginal.includes('brand new day') ||
    normOriginal.includes('a new day')
  ) {
    return true;
  }

  // 2.5 Игрофильмы, прохождения игр и геймплей-ролики
  const author = (typeof item.author === 'string' ? item.author : '').toLowerCase();
  const gameFootagePatterns = ['игрофильм', 'игро фильм', 'геймплей', 'gameplay', 'walkthrough', 'прохождение игры', 'прохождение без комментариев', 'летсплей', 'letsplay'];
  for (const gp of gameFootagePatterns) {
    if (combinedText.includes(gp) || author.includes(gp)) {
      return true;
    }
  }
  if ((source === 'rutube' || source === 'vkvideo') && genres.toLowerCase().includes('видеоигры')) {
    return true;
  }

  // 3. Проверка длительности для RuTube и VK Видео: видео короче 10 минут (600 сек)
  if ((source === 'rutube' || source === 'vkvideo') && durationSec > 0 && durationSec < 600) {
    const isEpisode = /сери|сезон|эпизод|выпуск/i.test(cleanTitle);
    if (!isEpisode) {
      return true;
    }
  }

  // 4. Описание, указывающее на трейлер
  if (description) {
    const descLower = description.toLowerCase();
    if (
      descLower.startsWith('трейлер') ||
      descLower.startsWith('тизер') ||
      descLower.startsWith('официальный трейлер') ||
      descLower.startsWith('русский трейлер') ||
      descLower.startsWith('дублированный трейлер') ||
      /\b(смотреть трейлер|смотрите трейлер|официальный дублированный трейлер|главный трейлер|тизер-трейлер)\b/i.test(descLower)
    ) {
      if (durationSec > 0 && durationSec < 900) return true;
      if (descLower.length < 220 && (descLower.includes('трейлер') || descLower.includes('тизер'))) return true;
    }
  }

  return false;
}

export function formatMediaTitle(item) {
  if (!item) return '';
  const detectedType = detectClientMediaType(item) || item.media_type || '';
  const isSeriesOrAnime = detectedType === 'series' || detectedType === 'anime-series' || detectedType === 'cartoon-series' ||
    (isAnimeItemClient(item) && detectedType !== 'movie' && detectedType !== 'anime-movie') ||
    checkIfMediaIsSeries(item);
  let rawTitle = cleanVideoTitle(item.title || item.original_title || '', isSeriesOrAnime);

  // Извлечение года с проверкой известных фильмов с числами/годами в названии
  const lowerCheck = `${item.title || ''} ${item.original_title || ''}`.toLowerCase();
  const KNOWN_TITLE_YEARS = {
    'бегущий по лезвию 2049': '2017',
    'blade runner 2049': '2017',
    'бегущий по лезвию': '1982',
    'космическая одиссея 2001': '1968',
    '2001: космическая одиссея': '1968',
    '2010: год вступления в контакт': '1984',
    '2012': '2009',
    '1917': '2019',
    '1922': '2017',
    '1941': '1979',
    '1944': '2015',
    '1984': '1984',
    '1408': '2007',
    'киберпанк 2077': '2022',
    'смертельная гонка 2000': '1975'
  };

  let itemYear = item.year ? String(item.year).trim() : '';

  for (const [k, y] of Object.entries(KNOWN_TITLE_YEARS)) {
    if (lowerCheck.includes(k)) {
      itemYear = y;
      break;
    }
  }

  const yearMatch = rawTitle.match(/\((\d{4})\)/);
  if ((!itemYear || itemYear === '0' || itemYear === '-' || itemYear === '2049') && yearMatch) {
    const pYear = parseInt(yearMatch[1], 10);
    if (pYear >= 1920 && pYear <= 2028) itemYear = yearMatch[1];
  }
  if (!itemYear || itemYear === '0' || itemYear === '-' || itemYear === '2049') {
    const ym = `${item.title || ''} ${item.original_title || ''}`.match(/\b(19\d\d|20\d\d)\b/);
    if (ym) {
      const yrNum = parseInt(ym[1], 10);
      if (yrNum >= 1920 && yrNum <= 2028) itemYear = ym[1];
    }
  }
  if (itemYear && itemYear !== '0' && itemYear !== '-') {
    item.year = itemYear;
  }

  // Очищаем скобки с годом из заголовка, так как год отображается в строке метаданных карточки
  rawTitle = rawTitle.replace(/\s*\(\d{4}\)\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();

  return rawTitle;
}

export function isAnimeItemClient(item) {
  if (!item) return false;
  if (['anixart', 'shikimori', 'anilibria', 'animevost'].includes(item.source)) return true;
  const mType = String(item.media_type || '').toLowerCase().trim();
  if (mType === 'anime-movie' || mType === 'anime-movies' || mType === 'anime-series' || mType === 'anime') return true;

  const link = (item.link || item.url || '').toLowerCase();
  if (link.includes('-anime.html') || link.includes('/anime/') || /\banime\b/.test(link)) return true;
  if (typeof item.category === 'string' && /аниме|anime/i.test(item.category)) return true;

  const genres = Array.isArray(item.genres)
    ? item.genres
    : (typeof item.genres === 'string' ? item.genres.split(/[,/]/) : []);
  if (genres.some(g => /аниме|anime/i.test(String(g)))) return true;

  const hasAnimationSignal = Boolean(
    (Array.isArray(item.genre_ids) && item.genre_ids.includes(16)) ||
    genres.some(g => /анимац|мульт|animation|cartoon/i.test(String(g))) ||
    mType === 'cartoon' || mType === 'cartoons' || mType === 'cartoon-series' ||
    (typeof item.category === 'string' && /мульт|анимац|animation/i.test(item.category))
  );

  const isJpOrCjkOrigin = Boolean(
    item.original_language === 'ja' ||
    (Array.isArray(item.origin_country) && item.origin_country.includes('JP')) ||
    (typeof item.country === 'string' && /япон|japan/i.test(item.country)) ||
    (Array.isArray(item.countries) && item.countries.some(c => /япон|japan/i.test(String(c)))) ||
    /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(item.original_title || '')
  );

  if (hasAnimationSignal && isJpOrCjkOrigin) return true;

  const title = `${item.title || ''} ${item.original_title || ''}`.toLowerCase();
  const animeKeywords = [
    'аниме', 'anime',
    'человек-бензопила', 'chainsaw man', 'резе', 'reze',
    'сад изящных слов', 'garden of words', 'kotonoha no niwa',
    'призрак в доспехах', 'ghost in the shell',
    'война рохирримов', 'war of the rohirrim',
    'клинок, рассекающий', 'клинок рассекающий', 'demon slayer', 'kimetsu',
    'атака титанов', 'attack on titan', 'shingeki',
    'магическая битва', 'jujutsu kaisen',
    'форма голоса', 'silent voice', 'koe no katachi',
    'твоё имя', 'твое имя', 'your name', 'kimi no na wa',
    'дитя погоды', 'weathering with you',
    'судзумэ', 'suzume',
    'ходячий замок', 'howl\'s moving castle',
    'унесённые призраками', 'унесенные призраками', 'spirited away',
    'мой сосед тоторо', 'my neighbor totoro',
    'принцесса мононоке', 'princess mononoke',
    'ветер крепчает', 'wind rises',
    'навсикая', 'nausicaa',
    'могила светлячков', 'grave of the fireflies',
    'шепот сердца', 'шёпот сердца', 'whisper of the heart',
    'рыбка поньо', 'ponyo',
    'акира', 'akira',
    'евангелион', 'evangelion',
    'ван-пис', 'ван пис', 'one piece',
    'наруто', 'naruto', 'боруто', 'boruto',
    'блич', 'bleach',
    'тетрадь смерти', 'death note',
    'берсерк', 'berserk',
    'врата штейна', 'steins;gate',
    'ковбой бибоп', 'cowboy bebop',
    'хвост феи', 'fairy tail',
    'семья шпиона', 'spy x family',
    'дандадан', 'dandadan',
    'кайджу № 8', 'кайджу 8', 'kaiju no. 8',
    'гинтама', 'gintama',
    'хантер х хантер', 'hunter x hunter',
    'чёрный клевер', 'черный клевер', 'black clover',
    'сейлор мун', 'sailor moon',
    'токийский гуль', 'tokyo ghoul'
  ];

  if (animeKeywords.some(kw => title.includes(kw))) return true;

  return false;
}

async function loadWatchHistoryTab(existingLoadSeq = null) {
  const loadSeq = existingLoadSeq !== null ? existingLoadSeq : ++activeTabLoadSeq;
  if (currentTab !== 'history') return;
  renderSkeletonGrid();

  const [historyList, continueList] = await Promise.all([
    fetchWatchHistory().catch(() => []),
    fetchContinueWatching().catch(() => [])
  ]);
  if (loadSeq !== activeTabLoadSeq || currentTab !== 'history') return;

  const combinedHistory = [];
  const seenHistKeys = new Set();
  const pushHistItem = (h) => {
    if (!h || (!h.media_id && !h.id) || !h.title) return;
    const tStr = String(h.title || '').trim();
    if (!tStr || tStr.includes('FANFILM4K') || tStr.includes('ФАН4К -') || tStr.includes('4К UHD бесплатно')) return;
    const nKey = normalizeMediaTitle(tStr, h.original_title || '');
    const idKey = String(h.media_id || h.id);
    if ((nKey && seenHistKeys.has(nKey)) || seenHistKeys.has(idKey)) return;
    if (nKey) seenHistKeys.add(nKey);
    seenHistKeys.add(idKey);
    const mType = h.media_type || detectClientMediaType(h) || 'movie';
    const yr = h.year || getMediaYear(h) || '';
    combinedHistory.push({
      id: idKey,
      media_id: idKey,
      source: h.source || 'tmdb',
      title: tStr,
      original_title: h.original_title || '',
      poster: getSafePosterUrl(h.poster_url || h.poster, tStr, h.original_title || '', { type: mType, year: yr }),
      media_type: mType,
      year: yr,
      progress_percent: Math.round(h.progress_percent || 0),
      user_status: h.user_status || h.bookmark_status || null,
      season: h.season || 1,
      episode: h.episode || 1,
      viewed_at: h.viewed_at || (h.updated_at ? new Date(h.updated_at).getTime() : 0)
    });
  };
  (historyList || []).forEach(pushHistItem);
  (continueList || []).forEach(pushHistItem);
  combinedHistory.sort((a, b) => (b.viewed_at || 0) - (a.viewed_at || 0));

  const dedupedHist = deduplicateMediaList(combinedHistory);
  const histPageSize = 36;
  totalCatalogItems = dedupedHist.length;
  totalCatalogPages = Math.max(1, Math.ceil(totalCatalogItems / histPageSize));
  if (currentPage > totalCatalogPages) currentPage = 1;
  const histStart = (currentPage - 1) * histPageSize;
  rawCatalogItems = dedupedHist.slice(histStart, histStart + histPageSize);
  rawCatalogItemsTab = 'history';
  renderFilteredCatalog();
}

async function loadCurrentTab(opts = {}) {
  const skipCachedRenderKey = opts && typeof opts === 'object' ? (opts.skipCachedRenderKey || null) : null;
  const container = document.getElementById('media-render-container');
  if (!container) return;

  resetActiveTabAbortController();
  const loadSeq = ++activeTabLoadSeq;
  const tabAtStart = currentTab;

  if (searchQuery && searchQuery.trim().length >= 2 && Array.isArray(allSearchResults) && allSearchResults.length > 0) {
    const pageSize = isUltraLightPerfEnv() ? 24 : 36;
    totalCatalogItems = allSearchResults.length;
    totalCatalogPages = Math.max(1, Math.ceil(totalCatalogItems / pageSize));
    if (currentPage > totalCatalogPages) currentPage = 1;
    const sliceStart = (currentPage - 1) * pageSize;
    rawCatalogItems = allSearchResults.slice(sliceStart, sliceStart + pageSize);
    rawCatalogItemsTab = currentTab;
    renderFilteredCatalog();
    return;
  }

  if (currentTab !== 'home') {
    hideHeroShowcase();
  }

  if (currentTab === 'offline') {
    const qBar = document.getElementById('storm-quick-catalog-bar');
    if (qBar) {
      qBar.style.display = 'none';
      qBar.innerHTML = '';
    }
    const bSubnav = document.getElementById('bookmarks-subnav-container');
    if (bSubnav) {
      bSubnav.style.display = 'none';
      bSubnav.innerHTML = '';
    }
    rawCatalogItems = [];
    rawCatalogItemsTab = 'offline';
    totalCatalogPages = 1;
    totalCatalogItems = 0;
    renderCatalogPagination(0);
    renderOfflineLibrary(container);
    return;
  }

  if (currentTab === 'history') {
    await loadWatchHistoryTab(loadSeq);
    return;
  }

  if (currentTab === 'continue') {
    renderSkeletonGrid();
    const history = await fetchContinueWatching();
    if (loadSeq !== activeTabLoadSeq || currentTab !== 'continue') return;
    cachedContinueHistory = history;
    const seenContinueTabTitles = new Set();
    const rawItems = (history || [])
      .filter(h => {
        if (!qualifiesForContinueWatching(h)) return false;
        const normK = normalizeMediaTitle(h.title || '', h.original_title || '');
        if (normK) {
          if (seenContinueTabTitles.has(normK)) return false;
          seenContinueTabTitles.add(normK);
        }
        return true;
      })
      .map(h => {
        const mType = detectClientMediaType(h) || h.media_type || 'movie';
        const isMovie = mType === 'movie' || mType === 'cartoon' || mType === 'anime-movie';
        const isSeries = !isMovie && (Boolean(h.is_series) || mType === 'series' || mType === 'anime-series' || mType === 'cartoon-series' || (parseInt(h.season, 10) || 1) > 1 || (parseInt(h.episode, 10) || 1) > 1);
        const s = parseInt(h.season, 10) || 1;
        const ep = parseInt(h.episode, 10) || 1;
        const yr = getMediaYear(h) || h.year || '';
        const isNextEp = !isMovie && Boolean(h.is_next_episode || h.time_seconds === 0 || h.progress_percent === 0);
        const nextBadge = isSeries ? (h.next_up_badge || h.next_up || (isNextEp ? `След.: С${s} - Э${ep}` : `С${s} - Э${ep}`)) : '';
        return {
          id: h.media_id || h.id,
          media_id: h.media_id || h.id,
          source: h.source || 'tmdb',
          title: h.title,
          original_title: h.original_title || '',
          poster: getSafePosterUrl(h.poster_url || h.poster, h.title, h.original_title || '', { type: mType, year: yr }),
          media_type: mType,
          year: yr,
          progress_percent: Math.round(h.progress_percent || 0),
          series_progress_percent: h.series_progress_percent,
          time_seconds: Number(h.time_seconds ?? h.last_time_seconds ?? 0),
          real_watched_seconds: Number(h.real_watched_seconds ?? h.time_seconds ?? 0),
          duration_seconds: Number(h.duration_seconds || 0),
          user_status: (h.user_status === 'watching' || h.bookmark_status === 'watching') ? 'watching' : (h.user_status || h.bookmark_status || null),
          season: isSeries ? s : 1,
          episode: isSeries ? ep : 1,
          total_episodes: isSeries ? (parseInt(h.total_episodes, 10) || 1) : 1,
          is_series: isSeries,
          is_next_episode: isNextEp,
          next_up: nextBadge,
          next_up_badge: nextBadge
        };
      });
    const dedupedContinue = deduplicateMediaList(rawItems);
    const contPageSize = 36;
    totalCatalogItems = dedupedContinue.length;
    totalCatalogPages = Math.max(1, Math.ceil(totalCatalogItems / contPageSize));
    if (currentPage > totalCatalogPages) currentPage = 1;
    const contStart = (currentPage - 1) * contPageSize;
    rawCatalogItems = dedupedContinue.slice(contStart, contStart + contPageSize);
    rawCatalogItemsTab = 'continue';
    renderFilteredCatalog();
    return;
  }

  if (currentTab === 'bookmarks') {
    const bmPageSize = 36;
    const memBookmarks = (typeof getMemoryBookmarksCache === 'function') ? getMemoryBookmarksCache() : [];
    if (memBookmarks && memBookmarks.length > 0) {
      const rawItems = memBookmarks.map(b => ({
        id: b.media_id || b.id,
        source: b.source,
        title: b.title,
        original_title: b.original_title || '',
        poster: getSafePosterUrl(b.poster_url || b.poster, b.title, b.original_title || '', { type: b.media_type, year: b.year }),
        media_type: b.media_type,
        year: b.year || '',
        user_status: b.status,
        is_favorite: (b.is_favorite === 1 || b.is_favorite === true || b.status === 'favorite') ? 1 : 0,
        progress_percent: b.progress_percent,
        episodes_watched: b.episodes_watched,
        total_episodes: b.total_episodes,
        updated_at: b.updated_at
      }));
      const dedupedMemBm = deduplicateMediaList(rawItems);
      totalCatalogItems = dedupedMemBm.length;
      totalCatalogPages = Math.max(1, Math.ceil(totalCatalogItems / bmPageSize));
      if (currentPage > totalCatalogPages) currentPage = 1;
      const bmStart = (currentPage - 1) * bmPageSize;
      rawCatalogItems = dedupedMemBm.slice(bmStart, bmStart + bmPageSize);
      rawCatalogItemsTab = 'bookmarks';
      renderFilteredCatalog();
    } else {
      renderSkeletonGrid();
    }
    try {
      const [bookmarks, customLists] = await Promise.all([
        fetchUserBookmarks().catch(() => []),
        fetchCustomLists().catch(() => [])
      ]);
      if (loadSeq !== activeTabLoadSeq || currentTab !== 'bookmarks') return;
      cachedCustomLists = Array.isArray(customLists) ? customLists : [];
      const rawItems = (bookmarks || []).map(b => ({
        id: b.media_id || b.id,
        source: b.source,
        title: b.title,
        original_title: b.original_title || '',
        poster: getSafePosterUrl(b.poster_url || b.poster, b.title, b.original_title || '', { type: b.media_type, year: b.year }),
        media_type: b.media_type,
        year: b.year || '',
        user_status: b.status,
        is_favorite: (b.is_favorite === 1 || b.is_favorite === true || b.status === 'favorite') ? 1 : 0,
        progress_percent: b.progress_percent,
        episodes_watched: b.episodes_watched,
        total_episodes: b.total_episodes,
        updated_at: b.updated_at
      }));
      const dedupedBm = deduplicateMediaList(rawItems);
      totalCatalogItems = dedupedBm.length;
      totalCatalogPages = Math.max(1, Math.ceil(totalCatalogItems / bmPageSize));
      if (currentPage > totalCatalogPages) currentPage = 1;
      const bmStart = (currentPage - 1) * bmPageSize;
      rawCatalogItems = dedupedBm.slice(bmStart, bmStart + bmPageSize);
      rawCatalogItemsTab = 'bookmarks';
    } catch (err) {
      if (loadSeq !== activeTabLoadSeq || currentTab !== 'bookmarks') return;
      console.warn('Error loading bookmarks:', err);
      rawCatalogItems = [];
      rawCatalogItemsTab = 'bookmarks';
      cachedCustomLists = [];
      totalCatalogPages = 1;
      totalCatalogItems = 0;
    }
    renderFilteredCatalog();
    return;
  }

  // 0. Если активен фильтр по пользовательским закладкам (Смотрю, В планах и т.д.)
  if (currentStatusFilter && currentStatusFilter !== 'all') {
    const memBookmarks = (typeof getMemoryBookmarksCache === 'function' ? getMemoryBookmarksCache() : []) || [];
    const isTargetStatus = (b) => {
      const s = String(b.status || b.user_status || '').toLowerCase().replace(/-/g, '_');
      if (currentStatusFilter === 'plan' || currentStatusFilter === 'planned') return s === 'plan' || s === 'planned';
      if (currentStatusFilter === 'hold' || currentStatusFilter === 'on_hold') return s === 'hold' || s === 'on_hold';
      if (currentStatusFilter === 'completed' || currentStatusFilter === 'watched') return s === 'completed' || s === 'watched';
      if (currentStatusFilter === 'wont_watch' || currentStatusFilter === 'wontwatch') return s === 'wont_watch' || s === 'wontwatch';
      return s === currentStatusFilter;
    };

    let filtered = memBookmarks.filter(isTargetStatus);

    // Фильтрация по текущему разделу каталога
    if (['movies', 'series', 'cartoons', 'cartoon-series', 'anime-movies', 'anime-series'].includes(currentTab)) {
      filtered = filtered.filter(b => {
        const mType = String(b.media_type || '').toLowerCase();
        if (currentTab === 'movies') return mType === 'movie' || mType === 'movies';
        if (currentTab === 'series') return mType === 'series' || mType === 'tv';
        if (currentTab === 'cartoons') return mType === 'cartoon' || mType === 'cartoons';
        if (currentTab === 'cartoon-series') return mType === 'cartoon-series';
        if (currentTab === 'anime-movies') return mType === 'anime-movie' || mType === 'anime-movies';
        if (currentTab === 'anime-series') return mType === 'anime-series';
        return true;
      });
    }

    if (currentGenre && currentGenre !== 'all') {
      const targetG = currentGenre.toLowerCase().trim();
      filtered = filtered.filter(b => {
        const gStr = Array.isArray(b.genres) ? b.genres.join(' ') : String(b.genres || '');
        return gStr.toLowerCase().includes(targetG);
      });
    }

    const pageSize = isUltraLightPerfEnv() ? 24 : 36;
    totalCatalogItems = filtered.length;
    totalCatalogPages = Math.max(1, Math.ceil(totalCatalogItems / pageSize));
    if (currentPage > totalCatalogPages) currentPage = 1;
    const sliceStart = (currentPage - 1) * pageSize;
    rawCatalogItems = filtered.slice(sliceStart, sliceStart + pageSize).map(b => ({
      id: b.media_id || b.id,
      source: b.source,
      title: b.title,
      original_title: b.original_title || '',
      poster: getSafePosterUrl(b.poster_url || b.poster, b.title, b.original_title || '', { type: b.media_type, year: b.year }),
      media_type: b.media_type,
      year: b.year || '',
      user_status: b.status,
      is_favorite: (b.is_favorite === 1 || b.is_favorite === true || b.status === 'favorite') ? 1 : 0,
      progress_percent: b.progress_percent,
      episodes_watched: b.episodes_watched,
      total_episodes: b.total_episodes,
      updated_at: b.updated_at
    }));
    rawCatalogItemsTab = currentTab;
    renderFilteredCatalog();
    return;
  }

  // Каталог медиа - мгновенная отдача из кэша + фоновое обновление
  let category = currentTab;
  if (currentTab === 'home') category = 'popular';
  const cacheKey = getTabCacheKey(category, currentPage, currentSource);

  const hasFilterActive = Boolean(
    (currentGenre && currentGenre !== 'all') ||
    (currentCountry && currentCountry !== 'all') ||
    (currentYear && currentYear !== 'all') ||
    currentRating > 0 ||
    (currentSort && currentSort !== 'newest') ||
    only4KQuickFilter ||
    (searchQuery && searchQuery.trim().length >= 2)
  );

  if (clientTabCache.has(cacheKey)) {
    if (skipCachedRenderKey && skipCachedRenderKey === cacheKey && rawCatalogItems.length > 0) {
      scheduleNextPagePrefetch(category, currentPage, currentSource);
    } else {
      const cached = clientTabCache.get(cacheKey);
      let items = Array.isArray(cached) ? cached : (cached?.items || []);
      if (currentPage > 1 && !hasFilterActive) {
        items = filterPageDuplicates(items, category, currentPage);
      }
      rawCatalogItems = items;
      rawCatalogItemsTab = tabAtStart;
      totalCatalogPages = cached?.totalPages || 1;
      totalCatalogItems = cached?.totalItems || items.length;
      renderFilteredCatalog();
      scheduleNextPagePrefetch(category, currentPage, currentSource);
    }
  } else {
    const persistent = (currentPage === 1 && !hasFilterActive) ? getPersistentTabCache(cacheKey) : null;
    if (persistent && Array.isArray(persistent.items) && persistent.items.length > 0) {
      setLruMapEntry(clientTabCache, cacheKey, persistent);
      rawCatalogItems = persistent.items;
      rawCatalogItemsTab = tabAtStart;
      totalCatalogPages = persistent.totalPages || 1;
      totalCatalogItems = persistent.totalItems || persistent.items.length;
      renderFilteredCatalog();
      scheduleNextPagePrefetch(category, currentPage, currentSource);
    } else {
      const baseline = (!hasFilterActive && currentCountry === 'all' && _baselineMod) ? getBaselineCatalog(category) : null;
      if (baseline && baseline.length > 0) {
        rawCatalogItems = baseline;
        rawCatalogItemsTab = tabAtStart;
        totalCatalogPages = 1;
        totalCatalogItems = baseline.length;
        renderFilteredCatalog();
      } else {
        rawCatalogItems = [];
        rawCatalogItemsTab = tabAtStart;
        renderSkeletonGrid();
      }
    }
  }

  // Ранний неблокирующий рендер baseline, если сеть/БД отвечает дольше 2.2с (исключает вечные 14 скелетонов)
  let earlyBaselineTimer = null;
  if (rawCatalogItems.length === 0 && !hasFilterActive && currentCountry === 'all' && currentPage === 1) {
    earlyBaselineTimer = setTimeout(async () => {
      if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart || rawCatalogItems.length > 0) return;
      try {
        const mod = await loadBaselineCatalogMod();
        if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart || rawCatalogItems.length > 0) return;
        const fastBase = mod?.getBaselineCatalog?.(category) || [];
        if (fastBase.length > 0) {
          rawCatalogItems = fastBase;
          rawCatalogItemsTab = tabAtStart;
          totalCatalogPages = 1;
          totalCatalogItems = fastBase.length;
          renderFilteredCatalog();
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }, 2200);
  }

  const clearEarlyBaselineTimer = () => {
    if (earlyBaselineTimer) {
      clearTimeout(earlyBaselineTimer);
      earlyBaselineTimer = null;
    }
  };

  const renderFallbackOrEmptyState = async () => {
    if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
    if (!rawCatalogItems || rawCatalogItems.length === 0) {
      if (!hasFilterActive && currentCountry === 'all') {
        try {
          const mod = await loadBaselineCatalogMod();
          if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
          const baseline = mod?.getBaselineCatalog?.(category) || [];
          if (baseline.length > 0) {
            rawCatalogItems = baseline;
            rawCatalogItemsTab = tabAtStart;
            totalCatalogPages = 1;
            totalCatalogItems = baseline.length;
            renderFilteredCatalog();
            return;
          }
        } catch (_) { /* storm-monolith handled */ void _; }
      }
      rawCatalogItems = [];
      rawCatalogItemsTab = tabAtStart;
      totalCatalogPages = 1;
      totalCatalogItems = 0;
      renderFilteredCatalog();
    }
  };

  const reqCtrl = createTabFetchController(10000);
  try {
    const headers = {};
    const token = localStorage.getItem('storm_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const params = buildCatalogQueryParams(category, currentPage, currentSource);
    const res = await fetch(`/api/media/catalog?${params.toString()}`, {
      headers,
      signal: reqCtrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    clearEarlyBaselineTimer();
    if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return; // Устаревший запрос отменен

    const fetchedItems = data.items || [];
    const prevLength = rawCatalogItems.length;
    const prevTotalPages = totalCatalogPages;
    const prevTotalItems = totalCatalogItems;
    const prevTab = rawCatalogItemsTab;

    const nextTotalPages = Math.max(1, Number(data.total_pages) || 1);
    const nextTotalItems = Number(data.total_items) || (nextTotalPages === 1 ? fetchedItems.length : (nextTotalPages * (fetchedItems.length || 20)));
    totalCatalogPages = nextTotalPages;
    totalCatalogItems = nextTotalItems;

    if (fetchedItems.length > 0) {
      let cleanList = deduplicateMediaList(fetchedItems);
      if (currentPage > 1 && !hasFilterActive) {
        cleanList = filterPageDuplicates(cleanList, category, currentPage);
      }
      const wasEquivalent = prevTab === tabAtStart && areMediaListsEquivalent(rawCatalogItems, cleanList);
      rawCatalogItems = cleanList;
      rawCatalogItemsTab = tabAtStart;
      setLruMapEntry(clientTabCache, cacheKey, { items: rawCatalogItems, totalItems: totalCatalogItems, totalPages: totalCatalogPages });
      if (currentPage === 1 && !hasFilterActive) {
        setPersistentTabCache(cacheKey, { items: rawCatalogItems, totalItems: totalCatalogItems, totalPages: totalCatalogPages });
      }
      if (!wasEquivalent || prevLength !== cleanList.length) {
        renderFilteredCatalog();
      } else if (prevTotalPages !== totalCatalogPages || prevTotalItems !== totalCatalogItems) {
        renderCatalogPagination(cleanList.length);
      }
      scheduleNextPagePrefetch(category, currentPage, currentSource);
    } else {
      // Если по текущему источнику 0 элементов, пробуем сводный каталог 'all'
      if (currentSource !== 'all') {
        const retryCtrl = createTabFetchController(7000);
        try {
          const retryParams = buildCatalogQueryParams(category, currentPage, 'all');
          const retryRes = await fetch(`/api/media/catalog?${retryParams.toString()}`, {
            headers,
            signal: retryCtrl.signal
          });
          if (!retryRes.ok) throw new Error(`HTTP ${retryRes.status}`);
          const retryData = await retryRes.json();
          if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;

          if (retryData.items && retryData.items.length > 0) {
            const retryList = deduplicateMediaList(retryData.items);
            totalCatalogPages = Math.max(1, Number(retryData.total_pages) || 1);
            totalCatalogItems = Number(retryData.total_items) || (totalCatalogPages === 1 ? retryList.length : (totalCatalogPages * 20));
            rawCatalogItems = retryList;
            rawCatalogItemsTab = tabAtStart;
            renderFilteredCatalog();
            setLruMapEntry(clientTabCache, cacheKey, { items: rawCatalogItems, totalItems: totalCatalogItems, totalPages: totalCatalogPages });
            scheduleNextPagePrefetch(category, currentPage, currentSource);
            return;
          }
        } catch (retryErr) {
          if (isAbortError(retryErr) && !retryCtrl.isTimedOut()) return;
          console.warn('Fallback catalog error:', retryErr);
        } finally {
          retryCtrl.cleanup();
        }
      }

      if (!hasFilterActive && currentCountry === 'all' && currentPage === 1) {
        const mod = await loadBaselineCatalogMod();
        const baselineEmpty = mod?.getBaselineCatalog?.(category) || [];
        if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
        if (baselineEmpty.length > 0) {
          rawCatalogItems = baselineEmpty;
          rawCatalogItemsTab = tabAtStart;
          totalCatalogPages = 1;
          totalCatalogItems = baselineEmpty.length;
          renderFilteredCatalog();
          return;
        }
      }

      rawCatalogItems = [];
      rawCatalogItemsTab = tabAtStart;
      totalCatalogPages = 1;
      totalCatalogItems = 0;
      renderFilteredCatalog();
    }
  } catch (err) {
    clearEarlyBaselineTimer();
    const isUserCancel = isAbortError(err) && !reqCtrl.isTimedOut();
    if (isUserCancel || loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
    console.warn('Network catalog error:', reqCtrl.isTimedOut() ? 'Timeout' : err);

    // Одна автоматическая быстрая повторная попытка при таймауте или сетевой ошибке
    const retrySource = currentSource !== 'all' ? 'all' : currentSource;
    const retryCtrl = createTabFetchController(7000);
    try {
      const retryParams = buildCatalogQueryParams(category, currentPage, retrySource);
      const retryRes = await fetch(`/api/media/catalog?${retryParams.toString()}`, {
        headers: localStorage.getItem('storm_token') ? { 'Authorization': `Bearer ${localStorage.getItem('storm_token')}` } : {},
        signal: retryCtrl.signal
      });
      if (retryRes.ok) {
        const retryData = await retryRes.json();
        if (loadSeq === activeTabLoadSeq && currentTab === tabAtStart && Array.isArray(retryData?.items) && retryData.items.length > 0) {
          const cleanRetry = deduplicateMediaList(retryData.items);
          totalCatalogPages = Math.max(1, Number(retryData.total_pages) || 1);
          totalCatalogItems = Number(retryData.total_items) || cleanRetry.length;
          rawCatalogItems = cleanRetry;
          rawCatalogItemsTab = tabAtStart;
          setLruMapEntry(clientTabCache, cacheKey, { items: rawCatalogItems, totalItems: totalCatalogItems, totalPages: totalCatalogPages });
          renderFilteredCatalog();
          return;
        }
      }
    } catch (retryErr) {
      if (isAbortError(retryErr) && !retryCtrl.isTimedOut()) return;
      console.warn('Catalog retry failed:', retryCtrl.isTimedOut() ? 'Timeout' : retryErr);
    } finally {
      retryCtrl.cleanup();
    }

    await renderFallbackOrEmptyState();
  } finally {
    clearEarlyBaselineTimer();
    reqCtrl.cleanup();
  }
}

if (typeof window !== 'undefined') {
  window.stormRefreshCatalog = (opts) => loadCurrentTab(opts);
}

// Нормализация названий медиа для надежного сопоставления и исключения дублей
function splitCompoundTitle(rawTitle) {
  if (!rawTitle || typeof rawTitle !== 'string') return { primary: '', alt: null };
  const str = rawTitle.trim();
  if (/\b\d+\s*\/\s*\d+\b/.test(str) && !/\p{L}+\s*\/\s*\p{L}+/u.test(str)) {
    return { primary: str, alt: null };
  }
  if (str.includes('/')) {
    const parts = str.split(/\s*\/\s*/).map(p => p.trim()).filter(Boolean);
    if (parts.length > 1 && parts.filter(p => /\p{L}/u.test(p)).length >= 2) {
      return { primary: parts[0], alt: parts[1] };
    }
  }
  return { primary: str, alt: null };
}

function normalizeMediaTitle(title, originalTitle = '', isSeriesOrAnime = false) {
  if (!title && !originalTitle) return '';
  const clean = (t) => {
    if (!t) return '';
    let raw = cleanVideoTitle(t, isSeriesOrAnime);
    let s = String(raw).toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s*[\(\[][^\)\]]*[\)\]]/gi, ' ')
      .replace(/[«»“”"'`]/g, ' ')
      .replace(/^\s*\(?(?:сериал|фильм|серия|т\/с|д\/ф|м\/ф|м\/с)\)?\s*[:\-\u2013\u2014]?\s*/gi, '')
      .replace(/(?<!\p{L})(?:часть\s+первая|part\s+one|part\s+i)(?!\p{L})/giu, ' 1 ')
      .replace(/(?<!\p{L})(?:часть\s+вторая|part\s+two|part\s+ii)(?!\p{L})/giu, ' 2 ')
      .replace(/(?<!\p{L})(?:часть\s+третья|part\s+three|part\s+iii)(?!\p{L})/giu, ' 3 ')
      .replace(/(?<!\p{L})(?:часть\s+четвертая|part\s+four|part\s+iv)(?!\p{L})/giu, ' 4 ')
      .replace(/(?<!\p{L})(?:\d+\s*сезон[а-я]*|\d+\s*сери[а-я]*|сезон[а-я]*\s*\d+|сери[а-я]*\s*\d+|s\d+\s*e\d+|s\d+|e\d+)(?!\p{L})/giu, ' ')
      .replace(/(?<!\p{L})(?:19\d\d|20\d\d)(?!\p{L})/gu, ' ')
      .replace(/\s*постер\s*(?:4[kк]|hd|uhd)?/gi, '')
      .replace(/\s*[\(\[]?\s*4[KkКк]\s*(?:Ultra\s*HD|UHD)?\s*[\)\]]?/gi, '');
    if (s.includes('дандадан') || s.includes('dandadan')) {
      s = 'дандадан';
    }
    if (/^звездные\s+войны\s*[:\s]\s*видени[яе]/i.test(s) || /^star\s+wars\s*[:\s]\s*visions/i.test(s)) {
      s = 'звездныевойнывидения';
    }
    return s.replace(/[^\p{L}\p{N}]+/gu, '').trim();
  };

  const primary = clean(title);
  if (primary) return primary;
  return clean(originalTitle);
}

export function getMediaYear(item) {
  if (!item) return '';

  // 0. Канонический интеллект клиента
  const clientYr = detectClientYear(item);
  if (clientYr) return clientYr;

  // 1. Из года или даты релиза объекта
  if (item.year && String(item.year).trim()) {
    const ym = String(item.year).match(/\b(19\d\d|20\d\d)\b/);
    if (ym) return ym[1];
    return String(item.year).trim();
  }
  if (item.release_date) {
    const ym = String(item.release_date).match(/\b(19\d\d|20\d\d)\b/);
    if (ym) return ym[1];
  }
  if (item.premiere) {
    const ym = String(item.premiere).match(/\b(19\d\d|20\d\d)\b/);
    if (ym) return ym[1];
  }

  // 2. Поиск в ссылке/URL (FanFilm4K часто содержит год: -2016.html или /4026-dzhek-richer-2022.html)
  const linkStr = String(item.link || item.url || item.fanfilm_4k_url || '');
  if (linkStr) {
    const lm = linkStr.match(/(?:-|_|\/|\b)(19\d\d|20\d\d)(?:\.html|\/|$)/) || linkStr.match(/-(\d{4})(?:-|\.html)/);
    if (lm) {
      const parsedYr = parseInt(lm[1], 10);
      if (parsedYr >= 1920 && parsedYr <= 2030) return lm[1];
    }
  }

  // 3. Известные франшизы и фильмы
  const normTitle = String(item.title || item.original_title || '')
    .toLowerCase()
    .replace(/[«»"'`]/g, '')
    .replace(/[:\u2014\u2013-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (normTitle.includes('проект конец света') || normTitle.includes('конец света')) return '2026';
  if (normTitle.includes('закулисье реальности')) return '2026';
  if (normTitle.includes('я не киллер') || normTitle.includes('hit man')) return '2023';
  if (normTitle.includes('хищник планета смерти') || normTitle.includes('планета смерти')) return '2025';
  if (normTitle.includes('аватар 3') || normTitle.includes('аватар пламя и пепел')) return '2025';
  if (normTitle.includes('аватар путь воды')) return '2022';
  if (normTitle.includes('аватар')) return '2009';
  if (normTitle.includes('падение империи')) return '2024';
  if (normTitle.includes('изгой один') || normTitle.includes('rogue one')) return '2016';
  if (normTitle.includes('интерстеллар') || normTitle.includes('interstellar')) return '2014';
  if (normTitle.includes('начало') || normTitle.includes('inception')) return '2010';
  if (normTitle.includes('матрица перезагрузка') || normTitle.includes('матрица революция')) return '2003';
  if (normTitle.includes('матрица') || normTitle.includes('matrix')) return '1999';
  if (normTitle.includes('дюна часть вторая')) return '2024';
  if (normTitle.includes('дюна')) return '2021';
  if (normTitle.includes('оппенгеймер')) return '2023';
  if (normTitle.includes('темный рыцарь') || normTitle.includes('тёмный рыцарь')) return '2008';
  if (normTitle.includes('бойцовский клуб')) return '1999';
  if (normTitle.includes('криминальное чтиво')) return '1994';
  if (normTitle.includes('побег из шоушенка')) return '1994';
  if (normTitle.includes('зеленая миля') || normTitle.includes('зелёная миля')) return '1999';
  if (normTitle.includes('леон')) return '1994';
  if (normTitle.includes('пятый элемент')) return '1997';
  if (normTitle.includes('гарри поттер')) return '2001';
  if (normTitle.includes('властелин колец')) return '2001';

  // 4. Из заголовка в скобках или по границам слов
  if (item.title || item.original_title) {
    const ym = String(item.title || item.original_title || '').match(/[\(\[]\s*(\d{4})\s*[\)\]]/) ||
               String(item.title || item.original_title || '').match(/\b(19\d\d|20\d\d)\b/);
    if (ym) {
      const yr = parseInt(ym[1], 10);
      if (yr >= 1920 && yr <= 2028 && yr !== 2049 && yr !== 2077 && yr !== 2000 && yr !== 2001 && yr !== 2010 && yr !== 2012 && yr !== 1984 && yr !== 1917) {
        return ym[1];
      }
    }
  }

  // 5. Гарантированный возврат года только для ленты новинок (без фабрикации 2026 из флага is4K)
  if (currentTab === 'new') return '2026';

  return '';
}

export function getMediaCategoryLabel(item, fallbackCategory = '') {
  if (!item) return 'Фильм';
  const detectedType = detectClientMediaType(item);
  const type = String(item.media_type || detectedType || '').toLowerCase();
  const cat = String(fallbackCategory || item.category || currentTab || '').toLowerCase();
  const title = String(item.title || item.name || '').toLowerCase();
  const source = String(item.source || '').toLowerCase();

  // Специальные проверки франшиз
  if (title.includes('обитель зла') && (title.includes('мутация') || title.includes('мутиция'))) {
    return 'Фильм';
  }
  if (title.includes('обитель зла') && (title.includes('вендетта') || title.includes('вырождение') || title.includes('проклятие') || title.includes('остров смерти'))) {
    return 'Анимационный фильм';
  }
  if (title.includes('рик и морти') || title.includes('rick and morty')) {
    return 'Мультсериал';
  }

  // Защита от мультфильмов со словом монстр/монстры
  const isMonsterCartoonOrMovie = [
    'корпорация монстров', 'университет монстров', 'монстры на каникулах', 
    'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
  ].some(m => title === m || title.startsWith(m + ' ') || title.includes(m));

  if (!isMonsterCartoonOrMovie) {
    if (title === 'монстры' || title.startsWith('монстры ') || title.startsWith('монстры:') ||
        title === 'монстр' || title.startsWith('монстр ') || title.startsWith('монстр:') ||
        title === 'monsters' || title.startsWith('monsters ') || title === 'monster' || title.startsWith('monster ')) {
      return 'Сериал';
    }
  }

  if (title.includes('менталист') || title.includes('mentalist') || title.includes('дневники вампира') || title.includes('vampire diaries')) {
    return 'Сериал';
  }

  // Кэрри (2026) - сериал от Майка Флэнагана для Prime Video
  if (title === 'кэрри' || title.startsWith('кэрри ') || title.startsWith('кэрри:') || title === 'carrie' || title.startsWith('carrie ') || title.startsWith('carrie:')) {
    return 'Сериал';
  }

  // Дюна и Дюна: Часть вторая - строго художественный фильм
  if (title.includes('дюна')) {
    return 'Фильм';
  }

  if (detectedType === 'anime-movie' || type === 'anime-movie' || type === 'anime-movies' || cat === 'anime-movies' || cat === 'anime-movie' || cat === 'аниме-фильм') {
    return 'Аниме-фильм';
  }
  if (detectedType === 'anime-series' || type === 'anime-series' || (source.includes('anix') && type.includes('series')) || (source.includes('libria') && type.includes('series'))) {
    return 'Аниме-сериал';
  }
  if (type === 'anime' || source === 'anixart' || source === 'anilibria' || source === 'shikimori' || cat === 'anime' || cat === 'anime-series') {
    if (type.includes('series') || title.includes('сезон') || title.includes('сериал')) return 'Аниме-сериал';
    return 'Аниме';
  }
  if (detectedType === 'cartoon-series' || type === 'cartoon-series' || type === 'cartoon_series' || (type.includes('series') && (cat === 'cartoons' || type.includes('cartoon')))) {
    return 'Мультсериал';
  }
  if (detectedType === 'cartoon' || type === 'cartoon' || type === 'cartoons' || cat === 'cartoons' || title.includes('мульт')) {
    return 'Мультфильм';
  }
  if (type === 'show' || type === 'shows' || type === 'tvshows' || type === 'tv-show' || type === 'tv_show' || cat === 'show' || cat === 'shows' || cat === 'tvshows') {
    return t('media_type_show') || 'Шоу';
  }
  if (detectedType === 'series' || type === 'tv' || type === 'series' || cat === 'series' || title.includes('сериал') || title.includes('сезон')) {
    return 'Сериал';
  }
  return 'Фильм';
}

function normalizeCanonicalMediaType(tVal) {
  const s = String(tVal || '').toLowerCase().trim();
  if (s === 'movies' || s === 'films' || s === 'film') return 'movie';
  if (s === 'serial' || s === 'serials' || s === 'tv') return 'series';
  if (s === 'cartoons') return 'cartoon';
  if (s === 'cartoon_series') return 'cartoon-series';
  if (s === 'anime-movies' || s === 'anime_movie') return 'anime-movie';
  if (s === 'anime-serials' || s === 'anime_series') return 'anime-series';
  if (s === 'shows' || s === 'tvshows' || s === 'tv-show' || s === 'tv_show') return 'show';
  return s;
}

// Утилита дедупликации релизов (полностью исключает дубли одного фильма из разных источников и баз, включая +-1 год)
function deduplicateMediaList(items) {
  if (!Array.isArray(items)) return [];
  const itemMap = new Map();
  const aliasToKey = new Map();
  const titleYearIndex = new Map();

  for (const item of items) {
    if (!item || (!item.title && !item.name)) continue;
    // 100% исключение трейлеров, промо и фанатских концептов
    if (isTrailerMedia(item)) continue;

    const rawItemTitle = item.title || item.name || '';
    const origTitle = item.original_title || item.original_name || '';
    const itemType = detectClientMediaType(item) || item.media_type || '';
    const isSeriesOrAnime = itemType === 'series' || itemType === 'anime-series' || itemType === 'cartoon-series' || (['anilibria', 'anixart', 'shikimori'].includes(item.source) && itemType !== 'anime-movie' && itemType !== 'movie');
    const compound = splitCompoundTitle(rawItemTitle);
    const primaryTitle = compound.primary;
    const altTitle = compound.alt;
    const itemTitle = isSeriesOrAnime ? cleanVideoTitle(primaryTitle || rawItemTitle, true) : (primaryTitle || rawItemTitle);
    if (isSeriesOrAnime && itemTitle) {
      item.title = itemTitle;
    }
    const itemYr = getMediaYear(item) || item.year || '';
    const itemYrNum = parseInt(itemYr, 10) || 0;
    const baseNormKey = normalizeMediaTitle(primaryTitle || itemTitle, origTitle, isSeriesOrAnime);
    const altNormKey = altTitle ? normalizeMediaTitle(altTitle, '', isSeriesOrAnime) : '';
    const fullNormKey = normalizeMediaTitle(rawItemTitle, origTitle, isSeriesOrAnime);
    const baseOrigKey = origTitle ? normalizeMediaTitle(origTitle.replace(/\bmovie\s*\d*\s*:/gi, ' '), '', isSeriesOrAnime) : '';
    const normKey = (!isSeriesOrAnime && baseNormKey && itemYr) ? `${baseNormKey}_movie_${itemYr}` : baseNormKey;
    const origKey = (!isSeriesOrAnime && baseOrigKey && itemYr) ? `${baseOrigKey}_movie_${itemYr}` : baseOrigKey;
    const tmdbKey = item.tmdb_id ? `tmdb_${item.tmdb_id}` : (String(item.id || '').startsWith('tmdb_') ? String(item.id) : '');
    const kpKey = (item.kp_id || item.kinopoisk_id) ? `kp_${item.kp_id || item.kinopoisk_id}` : '';
    const rawLiftId = item.lift_id ? String(item.lift_id).replace(/^lift_/i, '') : (item.source === 'lift' && item.id ? String(item.id).replace(/^lift_/i, '') : '');
    const liftKey = rawLiftId ? `lift_${rawLiftId}` : '';

    // Poster filename match
    const cleanPosterFn = (p) => {
      if (!p) return '';
      const m = String(p).match(/([^\/\?#]+\.(?:jpg|jpeg|png|webp))/i);
      return m ? m[1].toLowerCase() : '';
    };
    const posterFn = cleanPosterFn(item.poster || item.poster_url);
    const posterKey = posterFn ? `poster_${posterFn}_${itemYr || ''}` : '';

    const exactIdKeys = [tmdbKey, kpKey, liftKey, normKey, origKey, posterKey].filter(Boolean);
    const titleBaseKeys = [baseNormKey, altNormKey, fullNormKey, baseOrigKey].filter(Boolean);

    let key = '';
    for (const ck of exactIdKeys) {
      if (itemMap.has(ck)) {
        key = ck;
        break;
      }
      if (aliasToKey.has(ck)) {
        key = aliasToKey.get(ck);
        break;
      }
    }

    // Сопоставление по названию/оригинальному названию с допуском +-1 год (для фильмов) или независимо от года (для сериалов/аниме)
    if (!key) {
      for (const tbk of titleBaseKeys) {
        const entries = titleYearIndex.get(tbk);
        if (!entries) continue;
        for (const ent of entries) {
          if (isSeriesOrAnime || ent.isSeriesOrAnime) {
            if (isSeriesOrAnime === ent.isSeriesOrAnime) {
              key = ent.key;
              break;
            }
          } else if (!itemYrNum || !ent.yrNum || Math.abs(itemYrNum - ent.yrNum) <= 1) {
            key = ent.key;
            break;
          }
        }
        if (key) break;
      }
    }

    if (!key) {
      key = normKey || origKey || tmdbKey || kpKey || liftKey || `id_${item.id || item.media_id || ''}_${item.source || ''}`;
    }

    for (const ck of exactIdKeys) {
      aliasToKey.set(ck, key);
    }
    if (isSeriesOrAnime) {
      for (const tbk of titleBaseKeys) {
        aliasToKey.set(tbk, key);
      }
    }
    for (const tbk of titleBaseKeys) {
      let arr = titleYearIndex.get(tbk);
      if (!arr) {
        arr = [];
        titleYearIndex.set(tbk, arr);
      }
      if (!arr.some(e => e.key === key && e.yrNum === itemYrNum)) {
        arr.push({ key, yrNum: itemYrNum, isSeriesOrAnime });
      }
    }

    if (!itemMap.has(key)) {
      const canonicalType = normalizeCanonicalMediaType(item.media_type || itemType);
      itemMap.set(key, {
        ...item,
        media_type: canonicalType,
        poster: getSafePosterUrl(item.poster || item.poster_url, itemTitle, origTitle, { type: canonicalType, year: itemYr })
      });
    } else {
      const existing = itemMap.get(key);
      const rawFanfilmUrl = item.fanfilm_4k_url || existing.fanfilm_4k_url ||
        (item.source === 'fanfilm4k' ? (item.link || item.url) : (existing.source === 'fanfilm4k' ? (existing.link || existing.url) : null));
      const fanfilmUrl = (rawFanfilmUrl && !String(rawFanfilmUrl).includes('do=search')) ? rawFanfilmUrl : null;
      const extractLiftId = (it) => {
        if (!it) return null;
        if (it.lift_id) return String(it.lift_id).replace(/^lift_/i, '');
        if (it.source === 'lift' && it.id) return String(it.id).replace(/^lift_/i, '');
        return null;
      };
      const mergedLiftId = extractLiftId(item) || extractLiftId(existing) || null;
      const mergedIds = Array.from(new Set([
        ...(existing._mergedIds || [existing.id]),
        ...(item._mergedIds || [item.id]),
        existing.id,
        item.id
      ].filter(Boolean)));
      const hasAnyVerifiedStream = Boolean(
        fanfilmUrl ||
        mergedLiftId ||
        item.stream_verified === true ||
        existing.stream_verified === true ||
        ['lift', 'fanfilm4k', 'anilibria'].includes(item.source) ||
        ['lift', 'fanfilm4k', 'anilibria'].includes(existing.source)
      );
      const mergedUpcoming = !hasAnyVerifiedStream && Boolean(item.is_upcoming || existing.is_upcoming || isUpcomingMediaItem(item) || isUpcomingMediaItem(existing));
      const itemNormTier = resolveClientQualityTier(item, { isUpcoming: false });
      const existingNormTier = resolveClientQualityTier(existing, { isUpcoming: false });
      const itemIsCam = itemNormTier === 'cam_ts';
      const existingIsCam = existingNormTier === 'cam_ts';
      const mergedVerified4K = !mergedUpcoming && Boolean((item.is_verified_4k === true && !itemIsCam) || (existing.is_verified_4k === true && !existingIsCam));
      const mergedCamOrTs = !mergedUpcoming && !mergedVerified4K && (itemIsCam || existingIsCam);
      const bestNon4kTier = (CLIENT_QUALITY_TIER_RANK[itemNormTier] || 0) >= (CLIENT_QUALITY_TIER_RANK[existingNormTier] || 0)
        ? itemNormTier
        : existingNormTier;
      const mergedQualityTier = mergedUpcoming
        ? 'upcoming'
        : (mergedVerified4K
          ? '4k_uhd'
          : (mergedCamOrTs ? 'cam_ts' : bestNon4kTier));
      const mergedQualityBadge = mergedUpcoming
        ? 'ОЖИДАЕТСЯ'
        : (mergedVerified4K
          ? '4K UHD'
          : (mergedQualityTier === itemNormTier
            ? (item.quality_badge || existing.quality_badge || '')
            : (existing.quality_badge || item.quality_badge || '')));
      const mergedKp = getSafeNumericRating(item.kp_rating ?? item.rating_kp) || getSafeNumericRating(existing.kp_rating ?? existing.rating_kp);
      const mergedImdb = getSafeNumericRating(item.imdb_rating ?? item.rating_imdb) || getSafeNumericRating(existing.imdb_rating ?? existing.rating_imdb);
      const mergedSafeRating = mergedKp || mergedImdb || Math.max(getSafeNumericRating(item.rating), getSafeNumericRating(existing.rating)) || 0;
      const has4K = mergedVerified4K;

      const isNewBetter =
        (item.source === 'tmdb' && existing.source !== 'tmdb') ||
        (!existing.poster && (item.poster || item.poster_url)) ||
        (!existing.user_status && item.user_status) ||
        ((item.progress_percent || 0) > (existing.progress_percent || 0));

      const merged = isNewBetter ? {
        ...existing,
        ...item,
        year: item.year || existing.year || '',
        media_type: detectClientMediaType(item) || item.media_type || existing.media_type || '',
        category: item.category || existing.category || '',
        genres: item.genres || existing.genres || '',
        release_date: item.release_date || existing.release_date || '',
        fanfilm_4k_url: fanfilmUrl,
        lift_id: mergedLiftId,
        stream_verified: hasAnyVerifiedStream ? true : (mergedUpcoming ? false : undefined),
        is_upcoming: mergedUpcoming,
        is4K: has4K,
        is_verified_4k: mergedVerified4K,
        is_cam_or_ts: mergedCamOrTs,
        quality_tier: mergedQualityTier,
        quality_badge: mergedQualityBadge,
        quality: mergedUpcoming ? 'Ожидается' : (mergedVerified4K ? '4K UHD' : (mergedQualityBadge || item.quality || existing.quality)),
        rating: mergedSafeRating,
        poster: ((existing.poster && (!existing.poster.includes('/api/media/image-proxy') || existing.poster.includes('url='))) ? existing.poster : ((item.poster && (!item.poster.includes('/api/media/image-proxy') || item.poster.includes('url='))) ? item.poster : (existing.poster || item.poster || existing.poster_url || item.poster_url))),
        user_status: item.user_status || existing.user_status,
        progress_percent: Math.max(item.progress_percent || 0, existing.progress_percent || 0)
      } : {
        ...item,
        ...existing,
        year: existing.year || item.year || '',
        media_type: detectClientMediaType(existing) || existing.media_type || item.media_type || '',
        category: existing.category || item.category || '',
        genres: existing.genres || item.genres || '',
        release_date: existing.release_date || item.release_date || '',
        fanfilm_4k_url: fanfilmUrl,
        lift_id: mergedLiftId,
        stream_verified: hasAnyVerifiedStream ? true : (mergedUpcoming ? false : undefined),
        is_upcoming: mergedUpcoming,
        is4K: has4K,
        is_verified_4k: mergedVerified4K,
        is_cam_or_ts: mergedCamOrTs,
        quality_tier: mergedQualityTier,
        quality_badge: mergedQualityBadge,
        quality: mergedUpcoming ? 'Ожидается' : (mergedVerified4K ? '4K UHD' : (mergedQualityBadge || existing.quality || item.quality)),
        rating: mergedSafeRating,
        poster: ((existing.poster && (!existing.poster.includes('/api/media/image-proxy') || existing.poster.includes('url='))) ? existing.poster : ((item.poster && (!item.poster.includes('/api/media/image-proxy') || item.poster.includes('url='))) ? item.poster : (existing.poster || item.poster || existing.poster_url || item.poster_url))),
        user_status: existing.user_status || item.user_status,
        progress_percent: Math.max(item.progress_percent || 0, existing.progress_percent || 0)
      };

      merged._mergedIds = mergedIds;
      merged.lift_id = mergedLiftId;
      merged.fanfilm_4k_url = fanfilmUrl;
      merged.media_type = normalizeCanonicalMediaType(merged.media_type);

      // Привязываем все объединенные ID в aliasToKey для мгновенного нахождения
      for (const mId of mergedIds) {
        aliasToKey.set(String(mId), key);
        aliasToKey.set(`id_${mId}`, key);
      }
      if (mergedLiftId) {
        aliasToKey.set(String(mergedLiftId), key);
        aliasToKey.set(`lift_${mergedLiftId}`, key);
      }

      // Объединение плееров и ссылок на источники
      const mergedPlayers = [];
      const seenP = new Set();
      for (const p of [...(existing.players || []), ...(item.players || [])]) {
        if (!p || !p.id) continue;
        const pKey = `${p.id}_${p.url || ''}`;
        if (!seenP.has(pKey)) {
          seenP.add(pKey);
          mergedPlayers.push(p);
        }
      }
      if (mergedPlayers.length > 0) {
        merged.players = mergedPlayers;
      }
      merged.vk_embed_url = item.vk_embed_url || existing.vk_embed_url || (item.source === 'vkvideo' ? (item.embed_url || item.url) : null);
      merged.rutube_id = item.rutube_id || existing.rutube_id || (item.source === 'rutube' ? item.id : null);

      if (key === 'дандадан') {
        merged.title = 'Дандадан';
        merged.media_type = 'anime-series';
        merged.category = 'Аниме-сериал';
        merged.year = '2024-2025';
        merged.total_seasons = 2;
        merged.anixart_season_ids = { 1: '19675', 2: '20145' };
      }

      itemMap.set(key, merged);
    }
  }

  return Array.from(itemMap.values());
}

// Защита от утечки сквозных каруселей сайтов-доноров при пагинации страниц
export const FANFILM_PINNED_CAROUSEL_IDS = new Set([
  '2699', '3303', '2955', '2602', '2927', '3398', '3999', '3324', '2907',
  '13962', '73057', '4165', '3319', '80233', '75166', '81746', '4066', '82029', '70512'
]);

export function filterPageDuplicates(items, category, page) {
  if (!Array.isArray(items)) return [];
  if (page <= 1) return items;

  // 1. Исключаем сквозные карточки верхней карусели сайта Fanfilm (18 зафиксированных карточек верхнего слайдера)
  let filtered = items.filter(it => {
    if (!it) return false;
    const itId = String(it.id || '');
    if (it.source === 'fanfilm4k' && FANFILM_PINNED_CAROUSEL_IDS.has(itId)) {
      return false;
    }
    return true;
  });

  // 2. Исключаем дубли тайтлов, которые уже были показаны на 1-й странице этой же категории
  const page1Cache =
    clientTabCache.get(getTabCacheKey(category, 1, currentSource)) ||
    clientTabCache.get(getTabCacheKey(category, 1, 'all'));
  if (page1Cache) {
    const p1Items = Array.isArray(page1Cache) ? page1Cache : (page1Cache.items || []);
    if (p1Items.length > 0) {
      const page1Keys = new Set();
      p1Items.forEach(it => {
        const k = normalizeMediaTitle(it.title, it.original_title);
        if (k) page1Keys.add(k);
        if (it.id) page1Keys.add(String(it.id));
      });

      filtered = filtered.filter(it => {
        const k = normalizeMediaTitle(it.title, it.original_title);
        if (k && page1Keys.has(k)) return false;
        if (it.id && page1Keys.has(String(it.id))) return false;
        return true;
      });
    }
  }

  return filtered;
}

// -------------------------------------------------------------
// ВИТРИНА HERO SHOWCASE (EMBY & PLEX КИНЕМАТОГРАФИЧНЫЙ БАННЕР)
// -------------------------------------------------------------
let heroSliderTimer = null;
let heroSliderItems = [];
let currentHeroIndex = 0;

export function hideHeroShowcase() {
  if (heroSliderTimer) {
    clearInterval(heroSliderTimer);
    heroSliderTimer = null;
  }
  const heroContainer = document.getElementById('hero-showcase-container');
  if (heroContainer) {
    heroContainer.style.display = 'none';
    heroContainer.innerHTML = '';
  }
}

function renderHeroShowcase(items) {
  const container = document.getElementById('hero-showcase-container');
  if (!container) return;

  if (document.body?.classList.contains('tv-mode') || isLowPowerDevice()) {
    hideHeroShowcase();
    return;
  }

  if (currentTab !== 'home' || (searchQuery && searchQuery.trim().length >= 2)) {
    hideHeroShowcase();
    return;
  }

  if (heroSliderTimer) {
    clearInterval(heroSliderTimer);
    heroSliderTimer = null;
  }

  let rawList = Array.isArray(items) ? items.filter(Boolean) : (items ? [items] : []);
  if (rawList.length === 0) {
    const fallback = (getBaselineCatalog('popular') || []).slice(0, 7);
    if (fallback.length > 0) {
      rawList = fallback;
    } else {
      hideHeroShowcase();
      return;
    }
  }

  const newFeaturedIds = rawList.map(x => String(x.id || x.media_id)).join(',');
  const currentFeaturedIds = (heroSliderItems || []).map(x => String(x.id || x.media_id)).join(',');
  const existingShowcase = container.querySelector('.hero-showcase');
  if (existingShowcase && newFeaturedIds === currentFeaturedIds && heroSliderItems.length > 0) {
    return;
  }

  container.style.display = 'block';
  heroSliderItems = rawList;
  if (currentHeroIndex >= heroSliderItems.length) {
    currentHeroIndex = 0;
  }

  function renderSlide(index) {
    if (currentTab !== 'home') {
      hideHeroShowcase();
      return;
    }
    const item = heroSliderItems[index];
    if (!item) return;

    const formattedTitle = formatMediaTitle(item);
    const isUpcomingHero = isUpcomingMediaItem(item);
    const heroQualityBadge = renderQualityBadgeHtml(item, { hero: true, isUpcoming: isUpcomingHero });
    const backdrop = getSafePosterUrl(
      item.backdrop || item.backdrop_path || item.poster || 'assets/favicon.svg',
      item.title,
      item.original_title || '',
      { role: 'hero', width: 960, fmt: 'webp', type: item.media_type, year: getMediaYear(item) || item.year || '' }
    );

    let genres = [];
    if (Array.isArray(item.genres)) genres = item.genres;
    else if (typeof item.genres === 'string') genres = item.genres.split(/[,/]/).map(g => g.trim()).filter(Boolean);

    const genresHtml = genres.slice(0, 3).map(g => `<span class="hero-genre-pill">${g}</span>`).join('');

    const dotsHtml = heroSliderItems.length > 1 ? `
      <div class="hero-slider-dots">
        ${heroSliderItems.map((_, dIdx) => `
          <div class="hero-slider-dot ${dIdx === index ? 'active' : ''}" data-index="${dIdx}" title="Слайд ${dIdx + 1}"></div>
        `).join('')}
      </div>
    ` : '';

    const navArrowsHtml = heroSliderItems.length > 1 ? `
      <button type="button" class="hero-slider-nav hero-slider-prev" aria-label="Предыдущий слайд" title="Предыдущий">❮</button>
      <button type="button" class="hero-slider-nav hero-slider-next" aria-label="Следующий слайд" title="Следующий">❯</button>
    ` : '';

    container.innerHTML = `
      <div class="hero-showcase" style="background-image: url('${backdrop}');">
        <div class="hero-showcase-overlay"></div>
        ${navArrowsHtml}
        ${dotsHtml}
        <div class="hero-showcase-content">
          <div class="hero-badges-row">
            ${heroQualityBadge}
            ${formatSafeRating(item.rating) ? `<span class="hero-badge-tag hero-badge-rating">★ ${formatSafeRating(item.rating)}</span>` : ''}
            <span class="hero-badge-tag" style="background:var(--bg-tertiary);color:var(--text-secondary);">${getSourceName(item)}</span>
          </div>
          <h1 class="hero-title">${formattedTitle}</h1>
          <div class="hero-meta-row">
            ${getMediaYear(item) || item.year ? `<span>${getMediaYear(item) || item.year}</span><span>-</span>` : ''}
            <span>${getMediaCategoryLabel(item)}</span>
            ${genresHtml ? `<span>-</span><div class="hero-genres-chips">${genresHtml}</div>` : ''}
          </div>
          <p class="hero-desc">${item.description || 'Смотрите онлайн в удобном качестве и без лишних преград на STORM MULTIMEDIA.'}</p>
          <div class="hero-actions">
            <button type="button" class="storm-btn storm-btn-primary hero-btn-play" id="hero-watch-btn">
              <span>${_ico('play', 14)}</span>
              <span data-i18n="hero_watch_now">${t('hero_watch_now')}</span>
            </button>
            <button type="button" class="hero-btn-bookmark" id="hero-bookmark-btn">
              <span>${_ico('bookmark', 15)}</span>
              <span data-i18n="hero_add_bookmark">${t('hero_add_bookmark')}</span>
            </button>
            <button type="button" class="hero-btn-trailer" id="hero-trailer-btn">
              <span>${_ico('users', 15)}</span>
              <span data-i18n="card_menu_watch_together">${t('card_menu_watch_together')}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    container.style.display = 'block';

    const watchBtn = document.getElementById('hero-watch-btn');
    if (watchBtn) watchBtn.onclick = () => openPlayerModal(item);

    const bookmarkBtn = document.getElementById('hero-bookmark-btn');
    if (bookmarkBtn) {
      bookmarkBtn.onclick = async () => {
        const nextStatus = item.user_status === 'favorite' ? 'plan' : 'favorite';
        item.user_status = nextStatus;
        await saveBookmarkStatus(item, nextStatus);
        showActionSheetToast(`Добавлено в закладки: ${getStatusLabel(nextStatus)}`);
      };
    }

    const trailerBtn = document.getElementById('hero-trailer-btn');
    if (trailerBtn) trailerBtn.onclick = () => createWatchRoom(item);

    const prevBtn = container.querySelector('.hero-slider-prev');
    if (prevBtn) {
      prevBtn.onclick = (e) => {
        e.stopPropagation();
        goToSlide((currentHeroIndex - 1 + heroSliderItems.length) % heroSliderItems.length);
      };
    }

    const nextBtn = container.querySelector('.hero-slider-next');
    if (nextBtn) {
      nextBtn.onclick = (e) => {
        e.stopPropagation();
        goToSlide((currentHeroIndex + 1) % heroSliderItems.length);
      };
    }

    container.querySelectorAll('.hero-slider-dot').forEach(dot => {
      dot.onclick = (e) => {
        e.stopPropagation();
        const dIdx = parseInt(dot.dataset.index, 10);
        if (!isNaN(dIdx)) goToSlide(dIdx);
      };
    });

    const showcaseEl = container.querySelector('.hero-showcase');
    if (showcaseEl) {
      let touchStartX = 0;
      let touchEndX = 0;

      showcaseEl.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0].screenX;
        stopAutoRotation();
      }, { passive: true });

      showcaseEl.addEventListener('touchend', (e) => {
        touchEndX = e.changedTouches[0].screenX;
        handleSwipe();
        startAutoRotation();
      }, { passive: true });

      function handleSwipe() {
        const diff = touchEndX - touchStartX;
        if (Math.abs(diff) > 45) {
          if (diff < 0) {
            goToSlide((currentHeroIndex + 1) % heroSliderItems.length);
          } else {
            goToSlide((currentHeroIndex - 1 + heroSliderItems.length) % heroSliderItems.length);
          }
        }
      }

      showcaseEl.addEventListener('mouseenter', stopAutoRotation);
      showcaseEl.addEventListener('mouseleave', startAutoRotation);
      showcaseEl.addEventListener('focusin', stopAutoRotation);
      showcaseEl.addEventListener('focusout', (ev) => {
        if (!container.contains(ev.relatedTarget)) {
          startAutoRotation();
        }
      });
    }
  }

  function goToSlide(newIdx) {
    currentHeroIndex = newIdx;
    renderSlide(currentHeroIndex);
    resetAutoRotation();
  }

  let isHeroVisible = true;
  if (typeof IntersectionObserver !== 'undefined' && container && !container._heroObserver) {
    container._heroObserver = new IntersectionObserver((entries) => {
      isHeroVisible = Boolean(entries[0] && entries[0].isIntersecting);
    }, { threshold: 0.1 });
    container._heroObserver.observe(container);
  }

  function startAutoRotation() {
    if (currentTab !== 'home' || heroSliderItems.length <= 1) return;
    if (heroSliderTimer) clearInterval(heroSliderTimer);
    const intervalMs = isUltraLightPerfEnv() ? 18000 : 7000;
    heroSliderTimer = setInterval(() => {
      if (currentTab !== 'home') {
        stopAutoRotation();
        hideHeroShowcase();
        return;
      }
      if (typeof document !== 'undefined' && (document.hidden || !isHeroVisible || container.contains(document.activeElement) || (window.scrollY || 0) > 360 || document.querySelector('.storm-modal-backdrop.is-open'))) {
        return; // Пропускаем смену слайдов, когда блок вне экрана, вкладка в фоне или фокус внутри витрины
      }
      currentHeroIndex = (currentHeroIndex + 1) % heroSliderItems.length;
      renderSlide(currentHeroIndex);
    }, intervalMs);
  }

  function stopAutoRotation() {
    if (heroSliderTimer) {
      clearInterval(heroSliderTimer);
      heroSliderTimer = null;
    }
  }

  function resetAutoRotation() {
    stopAutoRotation();
    startAutoRotation();
  }

  renderSlide(currentHeroIndex);
  startAutoRotation();
}

// -------------------------------------------------------------
// ГОРИЗОНТАЛЬНЫЕ КАРУСЕЛИ РЕЙЛОВ (EMBY & PLEX HOME VIEW)
// -------------------------------------------------------------

let watchedCardKeysSet = null;
let watchedCardKeysDirty = true;

export function invalidateWatchedCardKeysCache() {
  watchedCardKeysDirty = true;
}

function isSeriesCardItem(item) {
  if (!item) return false;
  const mt = String(item.media_type || '').toLowerCase();
  if (mt === 'series' || mt === 'anime-series' || mt === 'cartoon-series') return true;
  if (mt === 'movie' || mt === 'anime-movie' || mt === 'cartoon') return false;
  if (item.is_series === true) return true;
  if (item.next_up_badge || item.next_up) return true;
  if (Number(item.series_progress_percent || 0) > 0) return true;
  if (Number(item.total_episodes || item.episodes_count || 0) > 1) return true;
  if (Array.isArray(item.seasons) && item.seasons.length > 0) return true;
  if (Number(item.total_seasons || item.seasons_count || 0) > 0) return true;
  if (Number(item.season || 0) > 0 || Number(item.episode || 0) > 0) return true;
  const cat = String(item.category || '');
  return /(?:сериал|аниме-сериал|мультсериал)/i.test(cat);
}

function isSeriesOngoingOrUnfinished(item) {
  if (!item || !isSeriesCardItem(item)) return false;
  if (item.is_upcoming === true || item.upcoming === true || item.ongoing === true || item.is_ongoing === true || item.in_production === true) {
    return true;
  }
  if (item.next_episode_to_air || item.next_episode_date) {
    return true;
  }
  const statusStr = [
    item.status,
    item.release_status,
    item.airing_status,
    item.state,
    item.tmdb_status,
    item.status_text,
    item.season_status
  ].filter(Boolean).join(' ');
  const ongoingRe = /ongoing|airing|currently_airing|returning\s*series|returning|in[_\s-]*production|выходит|в\s+эфире|онгоинг|продолжается|анонс|ожидается|not_yet_aired/i;
  if (statusStr && ongoingRe.test(statusStr)) {
    return true;
  }
  const airedEps = Number(item.episodes_aired || item.aired_episodes || item.current_episodes || 0);
  const totalEps = Number(item.total_episodes || item.episodes_count || 0);
  if (airedEps > 0 && totalEps > 0 && airedEps < totalEps) {
    return true;
  }
  const nowMs = Date.now();
  if (Array.isArray(item.seasons) && item.seasons.length > 0) {
    for (const s of item.seasons) {
      if (!s || typeof s !== 'object') continue;
      const sStatus = [s.status, s.release_status, s.airing_status, s.state].filter(Boolean).join(' ');
      if (sStatus && ongoingRe.test(sStatus)) return true;
      if (s.air_date) {
        const sTs = Date.parse(s.air_date);
        if (Number.isFinite(sTs) && sTs > nowMs) return true;
      }
      const sAired = Number(s.episodes_aired || s.aired_episodes || 0);
      const sCount = Number(s.episode_count || s.episodes_count || 0);
      if (sAired > 0 && sCount > 0 && sAired < sCount) return true;
      if (Array.isArray(s.episodes)) {
        for (const ep of s.episodes) {
          if (ep && ep.air_date) {
            const epTs = Date.parse(ep.air_date);
            if (Number.isFinite(epTs) && epTs > nowMs) return true;
          }
        }
      }
    }
  }
  return false;
}

function hasUnwatchedSeasonsOrEpisodes(item) {
  if (!item || !isSeriesCardItem(item)) return false;
  if (typeof item.series_progress_percent === 'number' && item.series_progress_percent < 99) return true;
  if (typeof item.progress_percent === 'number' && item.progress_percent > 0 && item.progress_percent < 99) return true;

  try {
    if (typeof checkSeriesHasNewEpisodes === 'function') {
      const newInfo = checkSeriesHasNewEpisodes(item);
      if (newInfo && newInfo.hasNew) return true;
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  try {
    const id = String(item.id || item.media_id || '').trim();
    const rawTitle = String(item.title || item.name || '').trim();
    const tKey = rawTitle
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s*[\(\[][^\)\]]*[\)\]]/g, ' ')
      .replace(/[^\p{L}\p{N}]+/gu, '')
      .trim();

    const seasonsArr = Array.isArray(item.seasons) ? item.seasons : [];
    const knownTotalSeasons = Math.max(
      seasonsArr.length,
      Number(item.total_seasons || item.seasons_count || 0),
      Number(item.season || 0)
    );

    if (typeof getSeriesCompletedMeta === 'function' && (id || rawTitle)) {
      const meta = getSeriesCompletedMeta(id, rawTitle || item.original_title || '');
      if (meta && Number(meta.maxSeason) > 0 && knownTotalSeasons > Number(meta.maxSeason)) {
        return true;
      }
    }

    const getLocalSeasonWatched = (sNum) => {
      const watchedSet = new Set();
      const tryKeys = [];
      if (id) tryKeys.push(`storm_watched_eps_${id}_s${sNum}`);
      if (id && sNum === 1) tryKeys.push(`storm_watched_eps_${id}`);
      if (tKey) tryKeys.push(`storm_watched_eps_title_${tKey}_s${sNum}`);
      for (const k of tryKeys) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) parsed.forEach(n => { const v = Number(n); if (v > 0) watchedSet.add(v); });
        } catch (_) { /* storm-monolith handled */ void _; }
      }
      const stCompleted = (id && localStorage.getItem(`storm_season_status_${id}_s${sNum}`) === 'completed') ||
        (tKey && localStorage.getItem(`storm_season_status_title_${tKey}_s${sNum}`) === 'completed');
      return { count: watchedSet.size, stCompleted };
    };

    const effectiveTotalSeasons = Math.max(knownTotalSeasons, 1);
    for (let sNum = 1; sNum <= effectiveTotalSeasons; sNum++) {
      const sObj = seasonsArr.find(s => Number(s?.season || s?.season_number || 0) === sNum);
      const expectedCnt = sObj
        ? Number(sObj.episode_count || sObj.episodes_count || (Array.isArray(sObj.episodes) ? sObj.episodes.length : 0))
        : (effectiveTotalSeasons === 1 ? Number(item.total_episodes || item.episodes_count || 0) : 0);
      const localS = getLocalSeasonWatched(sNum);
      if (!localS.stCompleted) {
        if (knownTotalSeasons > 1 && localS.count === 0) return true;
        if (localS.count > 0 && expectedCnt > 0 && localS.count < expectedCnt) return true;
      }
    }

    const weJson = item.user_bookmark?.watched_episodes_json;
    if (weJson) {
      try {
        const parsed = typeof weJson === 'string' ? JSON.parse(weJson) : weJson;
        if (parsed && parsed.seasons && typeof parsed.seasons === 'object') {
          let totalW = 0;
          Object.values(parsed.seasons).forEach(arr => { if (Array.isArray(arr)) totalW += arr.length; });
          const totalExpected = Number(item.total_episodes || item.episodes_count || 0);
          if (totalExpected > 0 && totalW < totalExpected) return true;
          if (knownTotalSeasons > 1 && (!Array.isArray(parsed.seasons[String(knownTotalSeasons)]) || parsed.seasons[String(knownTotalSeasons)].length === 0)) {
            return true;
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  return false;
}

function buildWatchedCardKeysSet() {
  const keys = new Set();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith('storm_status_title_')) {
        if (localStorage.getItem(k) === 'completed') {
          keys.add('norm:' + k.slice('storm_status_title_'.length));
        }
      } else if (k.startsWith('storm_status_')) {
        if (localStorage.getItem(k) === 'completed') {
          keys.add('id:' + k.slice('storm_status_'.length));
        }
      } else if (k.startsWith('storm_watched_title_')) {
        if (localStorage.getItem(k) === '1') {
          keys.add('wtk:' + k.slice('storm_watched_title_'.length));
        }
      } else if (k.startsWith('storm_resume_state_title_')) {
        const rawSnap = localStorage.getItem(k);
        if (rawSnap) {
          try {
            const snap = JSON.parse(rawSnap);
            if (snap && !isSeriesCardItem(snap) && !snap.season && !snap.episode) {
              const isDone = typeof snap.progress_percent === 'number' && snap.progress_percent >= 90;
              if (isDone) {
                keys.add('rtk:' + k.slice('storm_resume_state_title_'.length));
                if (snap.media_id) keys.add('id:' + String(snap.media_id));
              }
            }
          } catch (_) { /* storm-monolith handled */ void _; }
        }
      }
    }

    const hist = Array.isArray(cachedContinueHistory) ? cachedContinueHistory : getLocalContinueWatching();
    if (Array.isArray(hist)) {
      for (const h of hist) {
        if (!h || isSeriesCardItem(h)) continue;
        if (typeof h.progress_percent === 'number' && h.progress_percent >= 90) {
          const hId = String(h.media_id || h.id || '').trim();
          const hNorm = normalizeMediaTitle(h.title || '');
          if (hId) keys.add('id:' + hId);
          if (hNorm) keys.add('norm:' + hNorm);
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  watchedCardKeysSet = keys;
  watchedCardKeysDirty = false;
  return keys;
}

export function isMediaCardWatched(item) {
  if (!item) return false;
  const st = String(item.user_status || resolveMediaUserStatus(item) || '').toLowerCase();
  if (['watching', 'on_hold', 'planned', 'plan_to_watch', 'dropped', 'wont_watch'].includes(st)) {
    return false;
  }

  const isSeries = isSeriesCardItem(item);
  if (isSeries) {
    if (isSeriesOngoingOrUnfinished(item)) return false;
    if (hasUnwatchedSeasonsOrEpisodes(item)) return false;
    if (st === 'completed') return true;
  } else {
    if (st === 'completed') return true;
    if (typeof item.progress_percent === 'number' && item.progress_percent >= 90) return true;
  }

  try {
    const keys = (!watchedCardKeysDirty && watchedCardKeysSet) ? watchedCardKeysSet : buildWatchedCardKeysSet();
    if (keys.size === 0) return false;
    const id = String(item.id || item.media_id || '').trim();
    if (id && keys.has('id:' + id)) return true;
    const rawTitle = String(item.title || item.name || '').trim();
    if (!rawTitle) return false;
    const normTitle = normalizeMediaTitle(rawTitle, item.original_title || '');
    if (normTitle && keys.has('norm:' + normTitle)) return true;
    if (!isSeries) {
      const resumeTitleKey = rawTitle
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/\s*[\(\[][^\)\]]*[\)\]]/g, ' ')
        .replace(/[^\p{L}\p{N}]+/gu, '')
        .trim();
      if (resumeTitleKey && (keys.has('rtk:' + resumeTitleKey) || keys.has('wtk:' + resumeTitleKey))) return true;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return false;
}

export function removeMediaFromContinueWatching(item, cardEl = null) {
  if (!item) return;
  const mediaId = item.id || item.media_id || '';
  const title = cleanVideoTitle(item.title || '');
  const source = item.source || '';

  if (cardEl) {
    const railItem = cardEl.closest('.rail-item') || cardEl;
    railItem.style.transition = 'opacity 0.22s ease, transform 0.22s ease';
    railItem.style.opacity = '0';
    railItem.style.transform = 'scale(0.92)';
  }

  if (Array.isArray(cachedContinueHistory)) {
    const normT = normalizeMediaTitle(title);
    cachedContinueHistory = cachedContinueHistory.filter(h => {
      if (!h) return false;
      if (mediaId && String(h.media_id || h.id) === String(mediaId)) return false;
      if (normT && normalizeMediaTitle(h.title || '') === normT) return false;
      return true;
    });
  }

  lastRenderedHomeKey = '';
  removeFromLocalContinueWatching(mediaId, title, source);
  showToast(`«${title || 'Релиз'}» убран из «Продолжить просмотр»`, 'info');
}

function createRailCardHtml(item, idx, isWide = false, railId = '') {
  const poster = getSafePosterUrl(item.poster || 'assets/favicon.svg', item.title, item.original_title || '', { type: item.media_type, year: getMediaYear(item) || item.year || '' });
  const formattedTitle = formatMediaTitle(item);
  const isUpcoming = isUpcomingMediaItem(item);
  const hasDub = !isUpcoming && Boolean(item.voiceover || (item.translations && item.translations.length > 0));
  const currentStatus = resolveMediaUserStatus(item);
  if (currentStatus) item.user_status = currentStatus;
  const isWatched = isMediaCardWatched(item);
  const isContinueRail = railId === 'rail-continue' || isWide;
  const yr = getMediaYear(item);
  const catLabel = getMediaCategoryLabel(item, item.media_type || 'movie');
  const metaText = yr ? `${yr} - ${catLabel}` : catLabel;

  const isSeries = item.media_type === 'series' || item.media_type === 'anime-series' || item.media_type === 'cartoon-series' || (item.episode && item.episode > 1) || (item.season && item.season > 1);
  let displayPercent = typeof item.series_progress_percent === 'number'
    ? Math.round(item.series_progress_percent)
    : (typeof item.progress_percent === 'number' ? Math.round(item.progress_percent) : 0);

  const tNorm = String(item.title || '').toLowerCase();
  const isReacher = isSeries && (tNorm.includes('джек ричер') || tNorm.includes('ричер') || tNorm.includes('reacher'));

  if (isReacher) {
    const s = parseInt(item.season, 10) || 1;
    const ep = parseInt(item.episode, 10) || 1;
    if (s >= 4 && ep >= 7) {
      displayPercent = 96;
    } else {
      const totalReacherEps = 32;
      const epsWatched = ((s - 1) * 8) + (ep - 1);
      displayPercent = Math.min(99, Math.max(displayPercent, Math.round((epsWatched / totalReacherEps) * 100)));
    }
  } else if (isSeries && item.season && item.season > 1) {
    const s = parseInt(item.season, 10) || 1;
    const ep = parseInt(item.episode, 10) || 1;
    const totalEp = parseInt(item.total_episodes, 10) || 8;
    const totalSeasons = item.total_seasons || Math.max(s, 1);
    const totalAll = totalSeasons * totalEp;
    const epsWatched = ((s - 1) * totalEp) + (ep - 1);
    if (totalAll > 0) {
      displayPercent = Math.min(99, Math.max(displayPercent, Math.round((epsWatched / totalAll) * 100)));
    }
  } else if (displayPercent <= 0 && isSeries && (item.episode || item.season)) {
    const ep = parseInt(item.episode, 10) || 1;
    const totalEp = parseInt(item.total_episodes, 10) || 12;
    displayPercent = Math.min(100, Math.max(1, Math.round((ep / totalEp) * 100)));
  }

  const isExplicitMovie = item.media_type === 'movie' || item.category === 'Фильм' || catLabel === 'Фильм' || tNorm.includes('дюна');
  const primaryQualityBadge = renderQualityBadgeHtml(item, { isUpcoming });
  const nextBadgeText = item.next_up_badge || item.next_up;
  const secondaryContextBadge = (!isExplicitMovie && nextBadgeText)
    ? `<span class="storm-badge storm-badge-next-up" style="background:rgba(0, 210, 255, 0.18); border-color:var(--accent); color:var(--accent); font-weight:700;">${_ico('play', 11)} ${nextBadgeText}</span>`
    : ((!isExplicitMovie && (item.media_type === 'series' || catLabel === 'Сериал') && !String(metaText || '').includes('Сериал'))
      ? '<span class="storm-badge storm-badge-series" style="background:rgba(168,85,247,0.22); border-color:#a855f7; color:#c084fc; font-weight:700;">Сериал</span>'
      : (hasDub ? '<span class="storm-badge storm-badge-dub">Дубляж</span>' : ''));
  const showWatchedTick = !isContinueRail && isWatched && item.user_status !== 'completed';

  const bmIcon = item.user_status === 'favorite'
    ? getStatusIconSvg('favorite', { size: 14, animated: false })
    : (item.user_status === 'completed'
      ? getStatusIconSvg('completed', { size: 14, animated: false })
      : (item.user_status ? _ico('bookmark', 14) : _ico('plus', 14)));
  const bmTitle = item.user_status ? `В закладках (${getStatusLabel(item.user_status)}) - Нажмите для смены` : 'Быстро добавить в «В планах»';
  const countryStr = Array.isArray(item.countries) ? item.countries[0] : (item.country ? String(item.country).split(',')[0].trim() : '');
  const genreStr = Array.isArray(item.genres) ? item.genres[0] : (item.genres ? String(item.genres).split(',')[0].trim() : '');
  let mobileStripText = '';
  let mobileStripTone = '';
  if (isUpcoming) {
    mobileStripText = yr ? `Ожидается - ${yr}` : 'Ожидается';
    mobileStripTone = 'is-upcoming';
  } else if (!isExplicitMovie && nextBadgeText) {
    mobileStripText = String(nextBadgeText).replace(/^[\u25B6\u25B8]\s*/, '').trim();
    if (/заверш|все\s+серии/i.test(mobileStripText)) mobileStripTone = 'is-completed-series';
  } else if (!isExplicitMovie && (parseInt(item.season, 10) > 0 && parseInt(item.episode, 10) > 0) && (parseInt(item.season, 10) > 1 || parseInt(item.episode, 10) > 1)) {
    mobileStripText = `${parseInt(item.season, 10)}s${parseInt(item.episode, 10)}e`;
  } else {
    const parts = [yr, countryStr, genreStr].filter(Boolean);
    mobileStripText = parts.length > 0 ? parts.join(', ') : catLabel;
  }

  return `
    <div class="rail-item ${isWide ? 'rail-item-wide' : ''}">
      <div class="storm-card media-card storm-focusable" data-id="${item.id}" data-source="${item.source}" tabindex="0" role="button" aria-label="${formattedTitle}">
        <div class="media-card-poster${displayPercent > 0 ? ' has-progress' : ''}" data-poster-title="${escapeHtml(item.title || '')}">
          ${getMediaCardImgHtml(poster, item.title, '', idx < 6 ? 'high' : (idx >= 10 ? 'low' : false), isWide)}
          <span class="media-card-mobile-type">${catLabel}</span>
          <span class="media-card-mobile-strip ${mobileStripTone}">${mobileStripText}</span>
          <div class="media-card-badges">
            ${primaryQualityBadge}
            ${secondaryContextBadge}
          </div>
          <div class="media-card-top-right">
            ${showWatchedTick ? '<span class="media-card-watched-tag" title="Просмотрено">✓</span>' : ''}
            ${formatSafeRating(item.rating) ? `<span class="storm-badge storm-badge-rating">★ ${formatSafeRating(item.rating)}</span>` : ''}
            ${isContinueRail ? '<button type="button" class="media-card-remove-continue-btn" title="Убрать из «Продолжить просмотр»" aria-label="Убрать из «Продолжить просмотр»">✕</button>' : ''}
          </div>
          ${item.user_status ? `<div class="media-card-status-badge">${getStatusBadge(item.user_status)}</div>` : ''}
          <button type="button" class="media-card-menu-btn" title="Все действия и коллекции">⋮</button>
          <div class="media-card-overlay">
            <div class="media-play-icon">${_ico('play', 20)}</div>
          </div>
          ${displayPercent > 0 ? (
            isSeries ? renderSegmentedEpisodeBar(displayPercent, parseInt(item.total_episodes, 10) || 8) : `
            <div class="media-card-progress storm-progress-container">
              <div class="storm-progress-bar" style="width: ${displayPercent}%"></div>
            </div>
            `
          ) : ''}
        </div>
        <div class="media-card-content">
          <div class="media-card-title" title="${formattedTitle}">${formattedTitle}</div>
          <div class="media-card-meta">
            <span>${metaText}</span>
            ${displayPercent > 0 ? `<span style="color:var(--accent);font-weight:700;">${displayPercent}%</span>` : ''}
          </div>
        </div>
      </div>
    </div>
  `;
}

async function handleQuickCardBookmark(item, btnEl) {
  if (!item) return;
  const current = resolveMediaUserStatus(item) || item.user_status || null;
  let nextStatus = 'plan';
  let toastMsg = `«${item.title}» добавлено в список «В планах»`;

  if (!current) {
    nextStatus = 'plan';
    toastMsg = `«${item.title}» добавлено в «В планах»`;
  } else if (current === 'plan' || current === 'planned') {
    nextStatus = 'favorite';
    toastMsg = `«${item.title}» отмечено как «Любимое»`;
  } else if (current === 'favorite') {
    nextStatus = 'watching';
    toastMsg = `«${item.title}» перенесено в «Смотрю»`;
  } else {
    openCardActionSheet(item);
    return;
  }

  item.user_status = nextStatus;
  if (btnEl) {
    btnEl.classList.add('is-bookmarked');
    btnEl.innerHTML = nextStatus === 'favorite'
      ? getStatusIconSvg('favorite', { size: 14, animated: false })
      : (nextStatus === 'watching' ? getStatusIconSvg('watching', { size: 14, animated: false }) : _ico('bookmark', 14));
    btnEl.title = `В закладках (${getStatusLabel(nextStatus)}) - Нажмите для смены`;
  }

  try {
    await saveBookmarkStatus(item, nextStatus);
    updateCardsInDOM(item.id, item.title, nextStatus, nextStatus === 'completed');
    showToast(toastMsg, 'success');
  } catch (_) {
    updateCardsInDOM(item.id, item.title, nextStatus, false);
    showToast(toastMsg, 'success');
  }
}

// -------------------------------------------------------------
// РЕДАКТОР И КОНФИГУРАЦИЯ БЛОКОВ ГЛАВНОЙ ВИТРИНЫ (FEATURE 12)
// -------------------------------------------------------------
const DEFAULT_HOME_SECTIONS = [
  { id: 'rail-continue', name: 'Продолжить просмотр', enabled: true },
  { id: 'rail-trending', name: 'Горячие премьеры', enabled: true },
  { id: 'rail-lift-foreign-films', name: 'Популярные зарубежные фильмы', enabled: true },
  { id: 'rail-lift-foreign-series', name: 'Популярные зарубежные сериалы', enabled: true },
  { id: 'rail-lift-ru-films', name: 'Популярные российские фильмы', enabled: true },
  { id: 'rail-lift-ru-series', name: 'Популярные российские сериалы', enabled: true },
  { id: 'rail-movies', name: 'Популярные фильмы', enabled: true },
  { id: 'rail-series', name: 'Лучшие сериалы', enabled: true },
  { id: 'rail-anime', name: 'Топ аниме', enabled: true },
  { id: 'rail-top-rated', name: 'Шедевры мирового кино', enabled: true }
];

let cachedLiftHomeRails = null;
let isFetchingLiftHomeRails = false;

export async function ensureLiftHomeRailsLoaded() {
  if (cachedLiftHomeRails) return cachedLiftHomeRails;
  try {
    const raw = localStorage.getItem('storm_lift_home_rails_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.rails && (Date.now() - (parsed.ts || 0) < 1000 * 60 * 30)) {
        cachedLiftHomeRails = parsed.rails;
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  if (!isFetchingLiftHomeRails) {
    isFetchingLiftHomeRails = true;
    fetch('/api/lift/home-rails', { signal: AbortSignal.timeout(10000) })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        isFetchingLiftHomeRails = false;
        if (data && data.rails) {
          const hadBefore = Boolean(cachedLiftHomeRails);
          cachedLiftHomeRails = data.rails;
          try {
            localStorage.setItem('storm_lift_home_rails_v1', JSON.stringify({
              ts: Date.now(),
              rails: data.rails
            }));
          } catch (_) { /* storm-monolith handled */ void _; }
          if (!hadBefore && currentTab === 'home') {
            lastRenderedHomeKey = '';
            renderFilteredCatalog();
          }
        }
      })
      .catch(() => {
        isFetchingLiftHomeRails = false;
      });
  }
  return cachedLiftHomeRails;
}

export function getHomeSectionsConfig() {
  try {
    const raw = localStorage.getItem('storm_home_sections_config');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(parsed.map(s => s.id));
        const missing = DEFAULT_HOME_SECTIONS.filter(d => !existingIds.has(d.id)).map(s => ({ ...s }));
        if (missing.length > 0) {
          const merged = [...parsed];
          const trendingIdx = merged.findIndex(s => s.id === 'rail-trending');
          if (trendingIdx >= 0) {
            merged.splice(trendingIdx + 1, 0, ...missing);
          } else {
            merged.push(...missing);
          }
          return merged;
        }
        return parsed;
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return DEFAULT_HOME_SECTIONS.map(s => ({ ...s }));
}

export function saveHomeSectionsConfig(cfg) {
  localStorage.setItem('storm_home_sections_config', JSON.stringify(cfg));
}

export function openHomeSectionsModal() {
  let modal = document.getElementById('home-sections-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'home-sections-modal';
    modal.innerHTML = `
      <div class="storm-modal">
        <div class="storm-modal-header">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="display: inline-flex; align-items: center;">${_ico('gear', 18)}</span>
            <h4 class="storm-modal-title" style="margin: 0;">Настройка витрины</h4>
          </div>
          <button type="button" class="storm-modal-close" id="close-home-sections-btn" aria-label="Закрыть">${_ico('close', 16)}</button>
        </div>
        <div class="storm-modal-body">
          <p style="font-size: 12.5px; color: var(--text-muted); margin: 0 0 16px 0;">
            Настройте порядок и видимость горизонтальных блоков на главной странице. Используйте стрелки для изменения порядка.
          </p>
          <div class="home-sections-list" id="home-sections-list" style="display: flex; flex-direction: column; gap: 8px;"></div>
        </div>
        <div class="storm-modal-footer" style="display: flex; justify-content: flex-end; gap: 10px; padding: 14px 20px;">
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="reset-home-sections-btn">Сброс</button>
          <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="save-home-sections-btn">Применить</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#close-home-sections-btn');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('is-open');
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('is-open'); };
  }

  let currentConfig = getHomeSectionsConfig();
  const listEl = modal.querySelector('#home-sections-list');

  const renderSectionItems = () => {
    if (!listEl) return;
    listEl.innerHTML = currentConfig.map((sec, idx) => `
      <div class="home-section-edit-item" data-idx="${idx}" style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: var(--bg-card); border-radius: 8px; border: 1px solid var(--border-subtle);">
        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; user-select: none;">
          <input type="checkbox" class="section-enable-check" data-idx="${idx}" ${sec.enabled ? 'checked' : ''}>
          <span style="font-size: 13.5px; font-weight: 700; color: ${sec.enabled ? 'var(--text-primary)' : 'var(--text-muted)'};">${escapeHtml(sec.name)}</span>
        </label>
        <div style="display: flex; gap: 4px;">
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-xs btn-move-section-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="Переместить выше">▲</button>
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-xs btn-move-section-down" data-idx="${idx}" ${idx === currentConfig.length - 1 ? 'disabled' : ''} title="Переместить ниже">▼</button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.section-enable-check').forEach(chk => {
      chk.onchange = (e) => {
        const i = parseInt(chk.dataset.idx, 10);
        currentConfig[i].enabled = e.target.checked;
        renderSectionItems();
      };
    });

    listEl.querySelectorAll('.btn-move-section-up').forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.idx, 10);
        if (i > 0) {
          const temp = currentConfig[i];
          currentConfig[i] = currentConfig[i - 1];
          currentConfig[i - 1] = temp;
          renderSectionItems();
        }
      };
    });

    listEl.querySelectorAll('.btn-move-section-down').forEach(btn => {
      btn.onclick = () => {
        const i = parseInt(btn.dataset.idx, 10);
        if (i < currentConfig.length - 1) {
          const temp = currentConfig[i];
          currentConfig[i] = currentConfig[i + 1];
          currentConfig[i + 1] = temp;
          renderSectionItems();
        }
      };
    });
  };

  renderSectionItems();

  const resetBtn = modal.querySelector('#reset-home-sections-btn');
  if (resetBtn) {
    resetBtn.onclick = () => {
      currentConfig = DEFAULT_HOME_SECTIONS.map(s => ({ ...s }));
      saveHomeSectionsConfig(currentConfig);
      renderSectionItems();
      showToast('Настройки витрины сброшены', 'info');
    };
  }

  const saveBtn = modal.querySelector('#save-home-sections-btn');
  if (saveBtn) {
    saveBtn.onclick = () => {
      saveHomeSectionsConfig(currentConfig);
      modal.classList.remove('is-open');
      showToast('Витрина обновлена', 'success');
      renderHomeView(rawCatalogItems);
    };
  }

  modal.classList.add('is-open');
}

export function updateCardsInDOM(mediaId, title = '', status = null, isWatched = false) {
  if (!mediaId && !title) return;
  invalidateWatchedCardKeysCache();
  const mIdStr = String(mediaId || '');
  const normTitle = normalizeMediaTitle(title || '');

  const cards = document.querySelectorAll('.media-card, .media-detailed-card');
  cards.forEach(card => {
    const cardId = String(card.dataset.id || '');
    let matches = (mIdStr && cardId === mIdStr);
    if (!matches && normTitle) {
      const cardTitleEl = card.querySelector('.media-card-title, .media-detailed-title');
      if (cardTitleEl && normalizeMediaTitle(cardTitleEl.textContent || '') === normTitle) {
        matches = true;
      }
    }
    if (!matches) return;

    // 1. Обновляем плашку статуса (В планах, Смотрю, Просмотрено и т.д.)
    const cardPoster = card.querySelector('.media-card-poster');
    if (cardPoster) {
      const oldCardBadge = cardPoster.querySelector('.media-card-status-badge');
      if (oldCardBadge) oldCardBadge.remove();
      if (status && status !== 'none') {
        const overlay = cardPoster.querySelector('.media-card-overlay');
        const badgeHtml = `<div class="media-card-status-badge">${getStatusBadge(status)}</div>`;
        if (overlay) {
          overlay.insertAdjacentHTML('beforebegin', badgeHtml);
        } else {
          cardPoster.insertAdjacentHTML('beforeend', badgeHtml);
        }
      }
    }

    const detailedHeaderDiv = card.querySelector('.media-detailed-header > div:last-child');
    if (detailedHeaderDiv) {
      const oldBadge = detailedHeaderDiv.querySelector('.media-card-status-badge');
      if (oldBadge) oldBadge.remove();
      if (status && status !== 'none') {
        detailedHeaderDiv.insertAdjacentHTML('beforeend', `<div class="media-card-status-badge">${getStatusBadge(status)}</div>`);
      }
    }

    // 2. Обновляем галочку просмотрено (✓) только если нет дублирующей плашки статуса completed,
    // сериал не является онгоингом и не имеет непросмотренных сезонов/серий
    const topRight = card.querySelector('.media-card-top-right');
    if (topRight) {
      const oldTag = topRight.querySelector('.media-card-watched-tag');
      const cardTitleText = card.querySelector('.media-card-title, .media-detailed-title')?.textContent || title || '';
      const fullItem = { ...(card._mediaItem || {}), id: cardId || mediaId, title: cardTitleText, user_status: status };
      const blockedStatus = ['watching', 'on_hold', 'planned', 'plan_to_watch', 'dropped', 'wont_watch'].includes(String(status || '').toLowerCase());
      const shouldBeWatched = !blockedStatus &&
        status !== 'completed' &&
        !isSeriesOngoingOrUnfinished(fullItem) &&
        !hasUnwatchedSeasonsOrEpisodes(fullItem) &&
        (isWatched || isMediaCardWatched(fullItem));
      if (shouldBeWatched) {
        if (!oldTag) {
          topRight.insertAdjacentHTML('afterbegin', '<span class="media-card-watched-tag" title="Просмотрено">✓</span>');
        }
      } else {
        if (oldTag) oldTag.remove();
      }
    }

    // 3. Динамически снимаем ложную плашку «ОЖИДАЕТСЯ», если релиз просмотрен или начат (без подмены на фейковый 4K UHD)
    if (isWatched || ['completed', 'watching', 'on_hold', 'dropped'].includes(status || '')) {
      const upBadge = card.querySelector('.storm-badge-upcoming');
      if (upBadge) {
        const honestBadge = card._mediaItem ? renderQualityBadgeHtml(card._mediaItem, { isUpcoming: false }) : '';
        if (honestBadge) upBadge.outerHTML = honestBadge;
        else upBadge.remove();
      }
    }

    const bmBtn = card.querySelector('.media-card-bookmark-btn');
    if (bmBtn) {
      const hasSt = Boolean(status && status !== 'none');
      bmBtn.classList.toggle('is-bookmarked', hasSt);
      bmBtn.innerHTML = status === 'favorite'
        ? getStatusIconSvg('favorite', { size: 14, animated: false })
        : (status === 'completed'
          ? getStatusIconSvg('completed', { size: 14, animated: false })
          : (hasSt ? _ico('bookmark', 14) : _ico('plus', 14)));
      bmBtn.title = hasSt ? `В закладках (${getStatusLabel(status)}) - Нажмите для смены` : 'Быстро добавить в «В планах»';
    }
  });
}

export function syncAllRenderedCardsDynamicState() {
  try {
    const cards = document.querySelectorAll('.media-card, .media-detailed-card');
    cards.forEach(card => {
      const cardId = String(card.dataset.id || '').trim();
      const titleEl = card.querySelector('.media-card-title, .media-detailed-title');
      const cardTitle = String(titleEl?.textContent || '').trim();
      if (!cardId && !cardTitle) return;

      const fullItem = { ...(card._mediaItem || {}), id: cardId, title: cardTitle };
      const st = resolveMediaUserStatus(fullItem);
      fullItem.user_status = st;
      const watched = isMediaCardWatched(fullItem);

      const cardPoster = card.querySelector('.media-card-poster');
      if (cardPoster) {
        const oldCardBadge = cardPoster.querySelector('.media-card-status-badge');
        if (st && st !== 'none') {
          const desiredHtml = getStatusBadge(st);
          if (!oldCardBadge) {
            const overlay = cardPoster.querySelector('.media-card-overlay');
            const wrapHtml = `<div class="media-card-status-badge">${desiredHtml}</div>`;
            if (overlay) overlay.insertAdjacentHTML('beforebegin', wrapHtml);
            else cardPoster.insertAdjacentHTML('beforeend', wrapHtml);
          } else if (oldCardBadge.innerHTML !== desiredHtml) {
            oldCardBadge.innerHTML = desiredHtml;
          }
        } else if (oldCardBadge) {
          oldCardBadge.remove();
        }
      }

      const topRight = card.querySelector('.media-card-top-right');
      if (topRight) {
        const oldTag = topRight.querySelector('.media-card-watched-tag');
        const showTick = watched && st !== 'completed';
        if (showTick && !oldTag) {
          topRight.insertAdjacentHTML('afterbegin', '<span class="media-card-watched-tag" title="Просмотрено">✓</span>');
        } else if (!showTick && oldTag) {
          oldTag.remove();
        }
      }

      if (watched || ['completed', 'watching', 'on_hold', 'dropped'].includes(st || '')) {
        const upBadge = card.querySelector('.storm-badge-upcoming');
        if (upBadge) {
          const honestBadge = card._mediaItem ? renderQualityBadgeHtml(card._mediaItem, { isUpcoming: false }) : '';
          if (honestBadge) upBadge.outerHTML = honestBadge;
          else upBadge.remove();
        }
      }
    });
  } catch (_) { /* storm-monolith handled */ void _; }
}
window.syncAllRenderedCardsDynamicState = syncAllRenderedCardsDynamicState;
window.isMediaCardWatched = isMediaCardWatched;

let lastRenderedHomeKey = '';
let homeRailsResizeTimer = null;
let activeHomeRailsResizeHandler = null;
let activeHomeRailsResizeObserver = null;
let activeHomeRailsLayoutHandler = null;
let activeRunRailsReflow = null;

function isCompactHomeRailsViewport() {
  const w = window.innerWidth || document.documentElement.clientWidth || 1280;
  const h = window.innerHeight || document.documentElement.clientHeight || 800;
  return w <= 768 || (h <= 500 && w <= 960) || document.body.classList.contains('form-factor-mobile');
}

function getRailCardsPerPage(isWide = false, measuredWidthOrEl = null) {
  const w = window.innerWidth || document.documentElement.clientWidth || 1280;
  const h = window.innerHeight || document.documentElement.clientHeight || 800;
  let measuredW = 0;
  if (typeof measuredWidthOrEl === 'number' && Number.isFinite(measuredWidthOrEl)) {
    measuredW = Math.floor(measuredWidthOrEl);
  } else {
    const hostEl = measuredWidthOrEl || document.getElementById('media-render-container') || document.querySelector('.hyp-workspace-main');
    measuredW = hostEl ? Math.floor(hostEl.clientWidth || 0) : 0;
  }
  const availW = measuredW > 120 ? measuredW : Math.max(300, w - 32);
  const isTv = Boolean(document.body && document.body.classList.contains('tv-mode'));
  const isLandscapePhone = !isTv && (h <= 500 && w <= 960);
  const isPortraitMobile = !isTv && !isLandscapePhone && (w <= 768 || Boolean(document.body && document.body.classList.contains('form-factor-mobile')));
  const hypCompact = document.documentElement?.getAttribute('data-hyp-view') === 'compact';

  if (isTv) {
    const gap = w <= 1366 ? 14 : 18;
    const minCard = isWide ? (w <= 1366 ? 260 : 300) : (w <= 1366 ? 175 : 210);
    return Math.max(isWide ? 3 : 4, Math.floor((availW + gap) / (minCard + gap)));
  }

  if (isLandscapePhone) {
    if (isWide) return 3;
    const gap = 8;
    return Math.max(4, Math.floor((availW + gap) / (146 + gap)));
  }

  if (isPortraitMobile) {
    if (isWide) return 2;
    const savedLayout = localStorage.getItem('storm_catalog_layout') || '';
    const mobileCols = document.body?.dataset?.mobileCols || '';
    if (w <= 374) {
      return savedLayout === 'grid-3' ? 3 : 2;
    }
    if (mobileCols === '1') return 1;
    if (mobileCols === '4') return 4;
    return mobileCols === '2' ? 2 : 3;
  }

  // Desktop / Tablet (> 768px): compute minCard from currentCardDensity + html[data-hyp-view="compact"]
  const density = currentCardDensity || document.body?.dataset?.cardDensity || 'standard';
  let gap = density === 'large' ? 18 : (density === 'compact' ? 12 : 14);
  let minCard = density === 'large'
    ? (isWide ? 320 : 235)
    : (density === 'compact'
      ? (isWide ? 230 : 142)
      : (isWide ? 275 : 180));
  if (hypCompact) {
    minCard = Math.max(isWide ? 200 : 128, Math.round(minCard * 0.88));
    gap = Math.max(10, gap - 2);
  }
  const minCols = density === 'large' ? 2 : 3;
  return Math.max(minCols, Math.floor((availW + gap) / (minCard + gap)));
}

function renderHomeView(items) {
  const container = document.getElementById('media-render-container');
  if (!container) return;
  container.className = 'media-container view-grid home-rails-active';
  document.querySelectorAll('.view-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.view === currentViewMode));

  ensureLiftHomeRailsLoaded();
  const hasLiftRails = Boolean(cachedLiftHomeRails && (cachedLiftHomeRails.foreignFilms?.length || cachedLiftHomeRails.ruFilms?.length));
  const currentHomeKey = `${(items || []).map(x => `${x.id || x.media_id}:${x.user_status || ''}`).join(',')}_cnt_${(Array.isArray(cachedContinueHistory) ? cachedContinueHistory : []).map(x => `${x.media_id || x.id}:${x.progress_percent}`).join(',')}_kid_${isKidModeActive()}_lift_${hasLiftRails}_dens_${currentCardDensity || 'standard'}`;
  if (container.dataset.renderedView === 'home' && lastRenderedHomeKey === currentHomeKey) {
    return;
  }

  const paginationHost = document.getElementById('storm-pagination-host');
  if (paginationHost) {
    paginationHost.innerHTML = '';
    paginationHost.style.display = 'none';
  }

  hideCardHoverPreview();
  clearTimeout(hoverPreviewTimer);
  clearTimeout(hoverCloseTimer);

  // 0. Детский режим (семейный контроль и фильтрация 18+ на главной)
  if (isKidModeActive()) {
    const blockedTerms = ['18+', 'эротика', 'ужасы', 'хоррор', 'порно', 'триллер', 'криминал'];
    items = items.filter(item => {
      const text = `${item.title || ''} ${item.description || ''} ${Array.isArray(item.genres) ? item.genres.join(' ') : (item.genres || '')} ${item.age_rating || ''}`.toLowerCase();
      return !blockedTerms.some(term => text.includes(term));
    });
  }

  const allLiftItems = cachedLiftHomeRails ? [
    ...(cachedLiftHomeRails.foreignFilms || []),
    ...(cachedLiftHomeRails.foreignSeries || []),
    ...(cachedLiftHomeRails.ruFilms || []),
    ...(cachedLiftHomeRails.ruSeries || [])
  ] : [];

  const unifiedPool = deduplicateMediaList([...items, ...allLiftItems]);
  const canonicalMap = new Map();
  for (const it of unifiedPool) {
    const yr = getMediaYear(it) || it.year || '';
    const nKey = normalizeMediaTitle(it.title, it.original_title || '');
    if (nKey) {
      canonicalMap.set(nKey, it);
      if (yr) canonicalMap.set(`${nKey}_${yr}`, it);
    }
    if (it.id) canonicalMap.set(String(it.id), it);
    if (it._mergedIds) {
      for (const mId of it._mergedIds) canonicalMap.set(String(mId), it);
    }
    if (it.lift_id) {
      canonicalMap.set(`lift_${it.lift_id}`, it);
      canonicalMap.set(String(it.lift_id), it);
    }
  }

  items = deduplicateMediaList(items).map(it => {
    const yr = getMediaYear(it) || it.year || '';
    const nKey = normalizeMediaTitle(it.title, it.original_title || '');
    return (nKey && yr && canonicalMap.get(`${nKey}_${yr}`)) ||
           (nKey && canonicalMap.get(nKey)) ||
           (it.id && canonicalMap.get(String(it.id))) ||
           it;
  });
  items = deduplicateMediaList(items);
  items.forEach(it => {
    const st = resolveMediaUserStatus(it);
    if (st) it.user_status = st;
  });

  // Топ 6-8 витринных фильмов и релизов для карусели Hero Showcase Slider
  let featuredList = (items || []).filter(i => ((i.is_verified_4k === true && !i.is_cam_or_ts) || (i.rating && parseFloat(i.rating) >= 7.2))).slice(0, 8);
  if (featuredList.length === 0 && items && items.length > 0) {
    featuredList = items.slice(0, 6);
  }
  if (featuredList.length === 0) {
    featuredList = (getBaselineCatalog('popular') || []).slice(0, 6);
  }
  renderHeroShowcase(featuredList);

  // Рейл 1: Продолжить просмотр (только РЕАЛЬНАЯ история просмотров пользователя без выдумок и без дублей)
  const excludedFromContinue = ['completed', 'dropped', 'wont_watch'];
  const realHistory = (Array.isArray(cachedContinueHistory) ? cachedContinueHistory : getLocalContinueWatching()) || [];
  const seenContinueTitles = new Set();
  const continueItems = realHistory
    .filter(i => {
      if (!qualifiesForContinueWatching(i)) return false;
      const normKey = normalizeMediaTitle(i.title, i.original_title || '');
      if (normKey) {
        if (seenContinueTitles.has(normKey)) return false;
        seenContinueTitles.add(normKey);
      }
      return true;
    })
    .map(i => {
      const s = parseInt(i.season, 10) || 1;
      const ep = parseInt(i.episode, 10) || 1;
      const mType = detectClientMediaType(i) || i.media_type || 'movie';
      const isMovie = mType === 'movie' || mType === 'anime-movie' || mType === 'cartoon';
      const isSeries = !isMovie && (Boolean(i.is_series) || mType === 'series' || mType === 'anime-series' || mType === 'cartoon-series' || s > 1 || ep > 1);
      const totalEp = isSeries ? (parseInt(i.total_episodes, 10) || 12) : 1;
      let pct = Math.round(i.progress_percent || 0);
      if (pct <= 0 && isSeries && ep >= 1 && !i.is_next_episode) {
        pct = Math.min(100, Math.max(1, Math.round((ep / totalEp) * 100)));
      }
      const isNextEp = isSeries && Boolean(i.is_next_episode || i.time_seconds === 0 || i.progress_percent === 0);
      const nextBadge = isSeries ? (i.next_up_badge || i.next_up || (isNextEp ? `След.: С${s} - Э${ep}` : `С${s} - Э${ep}`)) : '';
      const yr = getMediaYear(i) || i.year || '';
      return {
        id: i.media_id || i.id,
        media_id: i.media_id || i.id,
        source: i.source || 'tmdb',
        title: i.title,
        original_title: i.original_title || '',
        poster: getSafePosterUrl(i.poster_url || i.poster, i.title, i.original_title || '', { type: mType, year: yr }),
        media_type: mType,
        year: yr,
        genres: i.genres || '',
        progress_percent: pct,
        series_progress_percent: i.series_progress_percent,
        time_seconds: Number(i.time_seconds ?? i.last_time_seconds ?? 0),
        real_watched_seconds: Number(i.real_watched_seconds ?? i.time_seconds ?? 0),
        duration_seconds: Number(i.duration_seconds || 0),
        is_series: isSeries,
        is_next_episode: isNextEp,
        next_up: nextBadge,
        next_up_badge: nextBadge,
        user_status: (i.user_status === 'watching' || i.bookmark_status === 'watching') ? 'watching' : (i.user_status || i.bookmark_status || null),
        season: isSeries ? s : 1,
        episode: isSeries ? ep : 1,
        total_episodes: totalEp
      };
    })
    .slice(0, 10);

  // Рейл 2: Горячие премьеры 2026/2025
  let trendingItems = items.filter(i => {
    const yr = parseInt(getMediaYear(i) || i.year, 10);
    return yr >= 2025;
  });
  if (trendingItems.length < 28) {
    const baseNew = getBaselineCatalog('new') || [];
    trendingItems = deduplicateMediaList([...trendingItems, ...baseNew]);
  } else {
    trendingItems = deduplicateMediaList(trendingItems);
  }
  trendingItems = trendingItems.slice(0, 36);

  const trendingNormKeys = new Set();
  for (const ti of trendingItems) {
    const k1 = normalizeMediaTitle(ti.title || ti.name || '', ti.original_title || ti.original_name || '');
    const k2 = (ti.original_title || ti.original_name) ? normalizeMediaTitle(ti.original_title || ti.original_name, '') : '';
    if (k1) trendingNormKeys.add(k1);
    if (k2) trendingNormKeys.add(k2);
  }

  const EXPLICIT_KNOWN_SERIES = [
    'кэрри', 'carrie',
    'король талсы', 'tulsa king', 'основание', 'foundation', 'целую, китти', 'целую китти', 'xo, kitty', 'xo kitty',
    'голяк', 'brassic', 'рыцарь семи королевств', 'a knight of the seven kingdoms', 'сорвиголова', 'daredevil',
    'гангстерленд', 'mobland', 'медленные лошади', 'slow horses', 'йеллоустоун', 'yellowstone',
    'мэр кингстауна', 'mayor of kingstown', 'извне', 'from', 'ричер', 'reacher', 'пацаны', 'the boys',
    'белый лотос', 'the white lotus', 'дом дракона', 'house of the dragon', 'фоллаут', 'fallout', 'уэнсдэй', 'уэнсдей',
    'ландыши', 'ландыши. такая нежная любовь', 'ландыши. вторая весна',
    'монстры', 'монстр', 'монстр: история джеффри дамера', 'монстры: история', 'монстры: история лайла и эрика менендес', 'monsters', 'monster',
    'менталист', 'the mentalist', 'mentalist',
    'дневники вампира', 'the vampire diaries', 'vampire diaries', 'первородные', 'the originals', 'наследие', 'legacies',
    'побег', 'побег из тюрьмы', 'prison break',
    'анатомия страсти', "grey's anatomy", 'greys anatomy',
    'форс-мажоры', 'suits', 'миллиарды', 'billions', 'наследники', 'succession',
    'черный список', 'чёрный список', 'the blacklist', 'карточный домик', 'house of cards',
    'вечность', 'forever', 'как я встретил вашу маму', 'how i met your mother',
    'американская история ужасов', 'american horror story', 'американская история преступлений', 'american crime story',
    'большая маленькая ложь', 'big little lies', 'молодой папа', 'the young pope', 'новый папа', 'the new pope',
    'сыны анархии', 'sons of anarchy', 'щит', 'the shield', 'блудливая калифорния', 'californication',
    'безумцы', 'mad men', 'родина', 'homeland', '24 часа', '24', 'герои', 'heroes', 'сотня', 'the 100',
    'стрела', 'arrow', 'флэш', 'the flash', 'готэм', 'gotham', 'тайны смолвиля', 'smallville',
    'доктор кто', 'doctor who', 'лютер', 'luther', 'мост', 'the bridge'
  ];

  // Рейл 3: Популярные фильмы (строго исключаем сериалы, аниме и дубли из Горячих премьер)
  let movieItems = items.filter(i => {
    if (i.source === 'anixart' || i.source === 'shikimori' || i.source === 'anilibria') return false;
    const mType = detectClientMediaType(i);
    if (mType === 'series' || mType === 'cartoon-series' || mType === 'anime-series') return false;
    if (i.category === 'series' || i.category === 'Сериал' || i.type === 'series' || i.media_type === 'series' || i.seasons) return false;
    const normTitle = String(i.title || '').toLowerCase();
    const isMonsterCartoon = [
      'корпорация монстров', 'университет монстров', 'монстры на каникулах', 
      'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
    ].some(m => normTitle === m || normTitle.startsWith(m + ' ') || normTitle.includes(m));
    if (!isMonsterCartoon && (normTitle === 'монстры' || normTitle.startsWith('монстры ') || normTitle.startsWith('монстры:') || normTitle === 'монстр' || normTitle.startsWith('монстр ') || normTitle.startsWith('монстр:'))) return false;
    if (normTitle.includes('менталист') || normTitle.includes('mentalist') || normTitle.includes('дневники вампира') || normTitle.includes('vampire diaries')) return false;
    if (normTitle.includes('сериал') || normTitle.includes('сезон') || /сезон\s*\d+/i.test(normTitle)) return false;
    if (EXPLICIT_KNOWN_SERIES.some(s => normTitle === s || normTitle.startsWith(s + ' ') || normTitle.includes(s))) return false;
    return true;
  });
  const baseMovies = getBaselineCatalog('movies') || [];
  movieItems = deduplicateMediaList([...movieItems, ...baseMovies]);
  const uniqueMoviesNotInTrending = movieItems.filter(m => {
    const mk = normalizeMediaTitle(m.title || m.name || '', m.original_title || m.original_name || '');
    return !mk || !trendingNormKeys.has(mk);
  });
  if (uniqueMoviesNotInTrending.length >= 16) {
    movieItems = uniqueMoviesNotInTrending.slice(0, 36);
  } else {
    movieItems = deduplicateMediaList([...uniqueMoviesNotInTrending, ...movieItems]).slice(0, 36);
  }

  // Рейл 4: Лучшие сериалы (дедупликация + приоритет уникальных карточек вне Горячих премьер)
  let seriesItems = items.filter(i => {
    if (i.source === 'anixart' || i.source === 'shikimori' || i.source === 'anilibria') return false;
    const mType = detectClientMediaType(i);
    const normTitle = String(i.title || '').toLowerCase();
    const isMonsterCartoon = [
      'корпорация монстров', 'университет монстров', 'монстры на каникулах', 
      'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
    ].some(m => normTitle === m || normTitle.startsWith(m + ' ') || normTitle.includes(m));
    const isMonsterSeries = !isMonsterCartoon && (normTitle === 'монстры' || normTitle.startsWith('монстры ') || normTitle.startsWith('монстры:') || normTitle === 'монстр' || normTitle.startsWith('монстр ') || normTitle.startsWith('монстр:'));
    const isExplicit = isMonsterSeries || normTitle.includes('менталист') || normTitle.includes('mentalist') || normTitle.includes('дневники вампира') || normTitle.includes('vampire diaries') || EXPLICIT_KNOWN_SERIES.some(s => normTitle === s || normTitle.startsWith(s + ' ') || normTitle.includes(s));
    return (mType === 'series' || i.category === 'series' || i.category === 'Сериал' || i.type === 'series' || i.media_type === 'series' || i.seasons || isExplicit || normTitle.includes('сериал') || normTitle.includes('сезон'));
  });
  const baseSeries = getBaselineCatalog('series') || [];
  seriesItems = deduplicateMediaList([...seriesItems, ...baseSeries]);
  const uniqueSeriesNotInTrending = seriesItems.filter(s => {
    const sk = normalizeMediaTitle(s.title || s.name || '', s.original_title || s.original_name || '');
    return !sk || !trendingNormKeys.has(sk);
  });
  if (uniqueSeriesNotInTrending.length >= 16) {
    seriesItems = uniqueSeriesNotInTrending.slice(0, 36);
  } else {
    seriesItems = deduplicateMediaList([...uniqueSeriesNotInTrending, ...seriesItems]).slice(0, 36);
  }

  // Рейл 5: Топ аниме
  let animeItems = items.filter(i => {
    return i.source === 'anixart' || i.source === 'shikimori' || i.source === 'anilibria' ||
           (typeof i.genres === 'string' && i.genres.toLowerCase().includes('аниме')) ||
           (Array.isArray(i.genres) && i.genres.some(g => String(g).toLowerCase().includes('аниме')));
  });
  const baseAnime = getBaselineCatalog('anime-series') || getBaselineCatalog('anime') || [];
  animeItems = deduplicateMediaList([...animeItems, ...baseAnime]).slice(0, 36);

  // Рейл 6: Шедевры мирового кино (Культовые фильмы и сериалы мирового кинематографа)
  const WORLD_CINEMA_LEGENDS = [
    {
      id: 'legend_shawshank',
      title: 'Побег из Шоушенка',
      original_title: 'The Shawshank Redemption',
      poster: 'https://image.tmdb.org/t/p/w500/9cqNxx0GxF0bflZmeSMuL5tnGzr.jpg',
      year: '1994',
      rating: 9.3,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Криминал',
      source: 'tmdb',
      description: 'Бухгалтер Энди Дюфрейн несправедливо осужден на пожизненное заключение в мрачной тюрьме Шоушенк.'
    },
    {
      id: 'legend_green_mile',
      title: 'Зеленая миля',
      original_title: 'The Green Mile',
      poster: 'https://image.tmdb.org/t/p/w500/lHxe8t4B0CKv4DO0C0B4rsuiG95.jpg',
      year: '1999',
      rating: 9.1,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Фэнтези, Криминал',
      source: 'tmdb',
      description: 'Надзиратель Пол Эджкомб в блоке смертников сталкивается с гигантом Джоном Коффи, обладающим даром исцеления.'
    },
    {
      id: 'legend_interstellar',
      title: 'Интерстеллар',
      original_title: 'Interstellar',
      poster: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
      year: '2014',
      rating: 8.7,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Фантастика, Драма, Приключения',
      source: 'tmdb',
      description: 'Команда исследователей отправляется сквозь червоточину в поисках нового дома для человечества.'
    },
    {
      id: 'legend_dark_knight',
      title: 'Тёмный рыцарь',
      original_title: 'The Dark Knight',
      poster: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
      year: '2008',
      rating: 9.0,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Боевик, Криминал, Драма',
      source: 'tmdb',
      description: 'Бэтмен сталкивается с гением хаоса Джокером, погружающим Готэм в пучину анархии.'
    },
    {
      id: 'legend_pulp_fiction',
      title: 'Криминальное чтиво',
      original_title: 'Pulp Fiction',
      poster: 'https://image.tmdb.org/t/p/w500/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg',
      year: '1994',
      rating: 8.9,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Триллер, Криминал',
      source: 'tmdb',
      description: 'Культовые философские беседы двух гангстеров Винсента Веги и Джулса Виннфилда на фоне криминального Лос-Анджелеса.'
    },
    {
      id: 'legend_fight_club',
      title: 'Бойцовский клуб',
      original_title: 'Fight Club',
      poster: 'https://image.tmdb.org/t/p/w500/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg',
      year: '1999',
      rating: 8.8,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Триллер',
      source: 'tmdb',
      description: 'Терзаемый бессонницей клерк встречает харизматичного торговца мылом Тайлера Дёрдена с извращенной философией.'
    },
    {
      id: 'legend_inception',
      title: 'Начало',
      original_title: 'Inception',
      poster: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
      year: '2010',
      rating: 8.8,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Фантастика, Боевик, Триллер',
      source: 'tmdb',
      description: 'Искусный похититель тайн из подсознания получает задачу не украсть, а внедрить мысль.'
    },
    {
      id: 'legend_matrix',
      title: 'Матрица',
      original_title: 'The Matrix',
      poster: 'https://image.tmdb.org/t/p/w500/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg',
      year: '1999',
      rating: 8.7,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Фантастика, Боевик',
      source: 'tmdb',
      description: 'Хакер Нео узнает шокирующую правду: весь привычный мир - иллюзия, созданная машинами.'
    },
    {
      id: 'legend_lotr_1',
      title: 'Властелин колец: Братство Кольца',
      original_title: 'The Lord of the Rings: The Fellowship of the Ring',
      poster: 'https://image.tmdb.org/t/p/w500/6oom5QYQ2yQTMJIbnvbkBL9cHo6.jpg',
      year: '2001',
      rating: 8.9,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Фэнтези, Приключения, Драма',
      source: 'tmdb',
      description: 'Хоббит Фродо отправляется в опаснейший поход к Роковой горе, чтобы уничтожить Кольцо Всевластья.'
    },
    {
      id: 'legend_lotr_3',
      title: 'Властелин колец: Возвращение короля',
      original_title: 'The Lord of the Rings: The Return of the King',
      poster: 'https://image.tmdb.org/t/p/w500/rCzpDGLbOoPwLjy3OAm5NUPOTrC.jpg',
      year: '2003',
      rating: 9.0,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Фэнтези, Приключения, Драма',
      source: 'tmdb',
      description: 'Решающая битва за Средиземье у стен Минас Тирита и кульминация пути Фродо и Сэма к Ородруину.'
    },
    {
      id: 'legend_forrest_gump',
      title: 'Форрест Гамп',
      original_title: 'Forrest Gump',
      poster: 'https://image.tmdb.org/t/p/w500/6fAVi5Iic2I1mvTW8vfp5kZPJjJ.jpg',
      year: '1994',
      rating: 8.8,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Комедия, Драма, Мелодрама',
      source: 'tmdb',
      description: 'История добродушного парня с благородным сердцем, невольно ставшего свидетелем и творцом ключевых вех эпохи.'
    },
    {
      id: 'legend_schindler',
      title: 'Список Шиндлера',
      original_title: "Schindler's List",
      poster: 'https://image.tmdb.org/t/p/w500/sF1U4EUQS8YHUYjNl3pMGNIQyr0.jpg',
      year: '1993',
      rating: 9.0,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, История, Военный',
      source: 'tmdb',
      description: 'Немецкий промышленник Оскар Шиндлер спасает более тысячи жизней во время Второй мировой войны.'
    },
    {
      id: 'legend_intouchables',
      title: '1+1',
      original_title: 'Intouchables',
      poster: 'https://image.tmdb.org/t/p/w500/zQsq95pYgjwYKqoFdeXlVse88.jpg',
      year: '2011',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Комедия, Биография',
      source: 'tmdb',
      description: 'Богатый аристократ Филипп, прикованный к инвалидному креслу, нанимает в сиделки парня с улицы Дрисса.'
    },
    {
      id: 'legend_godfather',
      title: 'Крёстный отец',
      original_title: 'The Godfather',
      poster: 'https://image.tmdb.org/t/p/w500/3bhkrj58Vtu7enYsRolD1fZdja1.jpg',
      year: '1972',
      rating: 9.2,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Криминал',
      source: 'tmdb',
      description: 'Эпопея о мафиозном клане Корлеоне в Нью-Йорке под предводительством дона Вито и его сына Майкла.'
    },
    {
      id: 'legend_gladiator',
      title: 'Гладиатор',
      original_title: 'Gladiator',
      poster: 'https://image.tmdb.org/t/p/w500/ty8TGRuvJLPUmAR1H1nRIsgwvim.jpg',
      year: '2000',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Боевик, Драма, История',
      source: 'tmdb',
      description: 'Преданный полководец Максимус становится гладиатором на арене римского Колизея.'
    },
    {
      id: 'legend_prestige',
      title: 'Престиж',
      original_title: 'The Prestige',
      poster: 'https://image.tmdb.org/t/p/w500/cynfEpFBHGkdBIVpdnx8Od2TQNj.jpg',
      year: '2006',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Триллер, Детектив',
      source: 'tmdb',
      description: 'Два выдающихся викторианских фокусника вступают в смертельную схватку за секрет идеального фокуса.'
    },
    {
      id: 'legend_departed',
      title: 'Отступники',
      original_title: 'The Departed',
      poster: 'https://image.tmdb.org/t/p/w500/jT6JJV6t902SN9dJlSRdiPi6hSv.jpg',
      year: '2006',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Триллер, Криминал',
      source: 'tmdb',
      description: 'Полицейский под прикрытием в мафии и «крот» мафии в полиции ведут отчаянную гонку на разоблачение.'
    },
    {
      id: 'legend_leon',
      title: 'Леон',
      original_title: 'Léon',
      poster: 'https://image.tmdb.org/t/p/w500/yyjNn3Ly7ChAT2V9yOlx8QyFs82.jpg',
      year: '1994',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Триллер, Боевик, Драма',
      source: 'tmdb',
      description: 'Профессиональный киллер Леон берет под опеку 12-летнюю Матильду после расправы над ее семьей.'
    },
    {
      id: 'legend_breaking_bad',
      title: 'Во все тяжкие',
      original_title: 'Breaking Bad',
      poster: 'https://image.tmdb.org/t/p/w500/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg',
      year: '2008-2013',
      rating: 9.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Драма, Криминал, Триллер',
      source: 'tmdb',
      seasons: 5,
      description: 'Скромный учитель химии Уолтер Уайт, узнав о диагнозе, вступает на темный путь наркобарона Гейзенберга.'
    },
    {
      id: 'legend_sopranos',
      title: 'Клан Сопрано',
      original_title: 'The Sopranos',
      poster: 'https://image.tmdb.org/t/p/w500/rweIrveL43TaxUN0akQEaAXL6x0.jpg',
      year: '1999-2007',
      rating: 9.2,
      quality: '1080p FHD',
      is4K: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Драма, Криминал',
      source: 'tmdb',
      seasons: 6,
      description: 'Глава мафиозной семьи Нью-Джерси Тони Сопрано балансирует между криминальными разборками и сеансами у психотерапевта.'
    },
    {
      id: 'legend_chernobyl',
      title: 'Чернобыль',
      original_title: 'Chernobyl',
      poster: 'https://image.tmdb.org/t/p/w500/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg',
      year: '2019',
      rating: 9.4,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Драма, История, Триллер',
      source: 'tmdb',
      seasons: 1,
      description: 'Хроника катастрофы на Чернобыльской АЭС в апреле 1986 года и беспрецедентного подвига ликвидаторов аварии.'
    },
    {
      id: 'legend_game_of_thrones',
      title: 'Игра престолов',
      original_title: 'Game of Thrones',
      poster: 'https://image.tmdb.org/t/p/w500/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg',
      year: '2011-2019',
      rating: 9.2,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Фэнтези, Драма, Приключения',
      source: 'tmdb',
      seasons: 8,
      description: 'Борьба великих домов Вестероса за Железный трон, пока с Севера надвигается древнее ледяное зло.'
    },
    {
      id: 'legend_peaky_blinders',
      title: 'Острые козырьки',
      original_title: 'Peaky Blinders',
      poster: 'https://image.tmdb.org/t/p/w500/vUUqzWa2LnHIVqkaKVlVGkVcZIW.jpg',
      year: '2013-2022',
      rating: 8.8,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Криминал, Драма',
      source: 'tmdb',
      seasons: 6,
      description: 'Криминальный клан Шелби в Бирмингеме 1920-х годов под хладнокровным руководством Томаса Шелби.'
    },
    {
      id: 'legend_sherlock',
      title: 'Шерлок',
      original_title: 'Sherlock',
      poster: 'https://image.tmdb.org/t/p/w500/j1OzoewUK3fA7bjMX8oB1mwyG1P.jpg',
      year: '2010-2017',
      rating: 9.1,
      quality: '1080p FHD',
      is4K: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Детектив, Драма, Криминал',
      source: 'tmdb',
      seasons: 4,
      description: 'Современный гений дедукции Шерлок Холмс и доктор Джон Ватсон расследуют сложнейшие загадки Лондона.'
    },
    {
      id: 'legend_oppenheimer',
      title: 'Оппенгеймер',
      original_title: 'Oppenheimer',
      poster: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
      year: '2023',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, История, Биография',
      source: 'tmdb',
      description: 'История создания первой в мире атомной бомбы под руководством физика Роберта Оппенгеймера.'
    },
    {
      id: 'legend_dune_2',
      title: 'Дюна: Часть вторая',
      original_title: 'Dune: Part Two',
      poster: 'https://image.tmdb.org/t/p/w500/8b8R8l88Qje9dn9OE8PY05Nxl1X.jpg',
      year: '2024',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Фантастика, Боевик, Приключения',
      source: 'tmdb',
      description: 'Пол Атрейдес объединяется с фременами, чтобы отомстить заговорщикам, уничтожившим его семью.'
    },
    {
      id: 'legend_blade_runner_2049',
      title: 'Бегущий по лезвию 2049',
      original_title: 'Blade Runner 2049',
      poster: 'https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
      year: '2017',
      rating: 8.1,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Фантастика, Неонуар, Драма',
      source: 'tmdb',
      description: 'Офицер Кей раскрывает тайну, способную погрузить остатки цивилизации в необратимый хаос.'
    },
    {
      id: 'legend_shutter_island',
      title: 'Остров проклятых',
      original_title: 'Shutter Island',
      poster: 'https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg',
      year: '2010',
      rating: 8.4,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Триллер, Детектив',
      source: 'tmdb',
      description: 'Два судебных пристава расследуют исчезновение пациентки из клиники для умалишенных преступников.'
    },
    {
      id: 'legend_se7en',
      title: 'Семь',
      original_title: 'Se7en',
      poster: 'https://image.tmdb.org/t/p/w500/6yoghtyTpznpBik8EngEmJskVUO.jpg',
      year: '1995',
      rating: 8.6,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Криминал, Детектив, Триллер',
      source: 'tmdb',
      description: 'Детективы Уильям Сомерсет и Дэвид Миллс охотятся на изощренного маньяка, карающего за смертные грехи.'
    },
    {
      id: 'legend_django',
      title: 'Джанго освобожденный',
      original_title: 'Django Unchained',
      poster: 'https://image.tmdb.org/t/p/w500/9TqgGueg974s9Vw3U1rCYK30QP3.jpg',
      year: '2012',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Вестерн, Драма',
      source: 'tmdb',
      description: 'Охотник за головами доктор Шульц освобождает раба Джанго для совместной охоты на опасных преступников.'
    },
    {
      id: 'legend_pirates',
      title: 'Пираты Карибского моря: Проклятие Чёрной жемчужины',
      original_title: 'Pirates of the Caribbean: The Curse of the Black Pearl',
      poster: 'https://image.tmdb.org/t/p/w500/70xRYK8orGWA7NfxvzhtkjpZAD6.jpg',
      year: '2003',
      rating: 8.1,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Приключения, Фэнтези, Боевик',
      source: 'tmdb',
      description: 'Харизматичный капитан Джек Воробей и кузнец Уилл Тёрнер бросают вызов проклятой команде Барбоссы.'
    },
    {
      id: 'legend_titanic',
      title: 'Титаник',
      original_title: 'Titanic',
      poster: 'https://image.tmdb.org/t/p/w500/9xjZS2rlVxm8SFx8kPC3aIGCOYQ.jpg',
      year: '1997',
      rating: 8.0,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Драма, Мелодрама',
      source: 'tmdb',
      description: 'Трогательная история любви Джека и Розы на борту легендарного трансатлантического лайнера.'
    },
    {
      id: 'legend_avatar',
      title: 'Аватар',
      original_title: 'Avatar',
      poster: 'https://image.tmdb.org/t/p/w500/lUKcrcO3wEPhNnzGq06JIX7GIEb.jpg',
      year: '2009',
      rating: 8.0,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Боевик, Приключения, Фантастика',
      source: 'tmdb',
      description: 'Бывший морпех Джейк Салли отправляется на планету Пандора и делает судьбоносный выбор.'
    },
    {
      id: 'legend_parasite',
      title: 'Паразиты',
      original_title: 'Gisaengchung',
      poster: 'https://image.tmdb.org/t/p/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
      year: '2019',
      rating: 8.5,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'movie',
      category: 'Фильм',
      genres: 'Комедия, Триллер, Драма',
      source: 'tmdb',
      description: 'Семья безработных хитроумно внедряется в роскошный дом богатого семейства Пак.'
    },
    {
      id: 'legend_true_detective',
      title: 'Настоящий детектив',
      original_title: 'True Detective',
      poster: 'https://image.tmdb.org/t/p/w500/dHqKLovbM9GT0fkwtL5ew5SPtmk.jpg',
      year: '2014',
      rating: 8.9,
      quality: '',
      is4K: false, is_verified_4k: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Детектив, Драма, Криминал',
      source: 'tmdb',
      seasons: 4,
      description: 'Два детектива из Луизианы Раст Коул и Марти Харт расследуют серию оккультных убийств на протяжении 17 лет.'
    },
    {
      id: 'legend_fargo',
      title: 'Фарго',
      original_title: 'Fargo',
      poster: 'https://image.tmdb.org/t/p/w500/r8HpRhKl5q0kiNehdjVOmTC7K7p.jpg',
      year: '2014',
      rating: 8.9,
      quality: '1080p FHD',
      is4K: false,
      media_type: 'series',
      category: 'Сериал',
      genres: 'Криминал, Драма, Триллер',
      source: 'tmdb',
      seasons: 5,
      description: 'Череда кровавых и абсурдных криминальных событий в заснеженной Миннесоте под влиянием социопата Лорна Малво.'
    }
  ];

  const candidateMovies = items.filter(i => {
    if (!i) return false;
    if (isAnimeItemClient(i)) return false;
    if (['anixart', 'shikimori', 'anilibria', 'animevost'].includes(i.source)) return false;
    return (parseFloat(i.rating) || 0) >= 7.5;
  });

  const sortedCandidateMovies = candidateMovies.sort((a, b) => (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));

  const topRatedItems = deduplicateMediaList([...WORLD_CINEMA_LEGENDS, ...sortedCandidateMovies]).slice(0, 36);

  const rails = [];

  if (continueItems.length > 0) {
    rails.push({
      id: 'rail-continue',
      icon: _ico('clock', 18),
      title: t('rail_continue_watching'),
      category: 'continue',
      isWide: true,
      items: continueItems
    });
  }

  if (trendingItems.length > 0) {
    rails.push({
      id: 'rail-trending',
      icon: _ico('flame', 18),
      title: t('rail_trending'),
      category: 'new',
      isWide: false,
      items: trendingItems
    });
  }

  if (cachedLiftHomeRails) {
    if (Array.isArray(cachedLiftHomeRails.foreignFilms) && cachedLiftHomeRails.foreignFilms.length > 0) {
      const canonicalForeignFilms = deduplicateMediaList(
        cachedLiftHomeRails.foreignFilms.map(it => {
          const yr = getMediaYear(it) || it.year || '';
          const nKey = normalizeMediaTitle(it.title, it.original_title || '');
          return (nKey && yr && canonicalMap.get(`${nKey}_${yr}`)) ||
                 (nKey && canonicalMap.get(nKey)) ||
                 (it.id && canonicalMap.get(String(it.id))) ||
                 it;
        })
      ).filter(it => {
        const nKey = normalizeMediaTitle(it.title, it.original_title || '');
        return !nKey || !trendingNormKeys.has(nKey);
      });

      if (canonicalForeignFilms.length > 0) {
        rails.push({
          id: 'rail-lift-foreign-films',
          icon: _countryIco('foreign', 18),
          title: 'Популярные зарубежные фильмы',
          category: 'movies',
          country: 'foreign',
          isWide: false,
          items: canonicalForeignFilms.slice(0, 28)
        });
      }
    }
    if (Array.isArray(cachedLiftHomeRails.foreignSeries) && cachedLiftHomeRails.foreignSeries.length > 0) {
      const canonicalForeignSeries = deduplicateMediaList(
        cachedLiftHomeRails.foreignSeries.map(it => {
          const yr = getMediaYear(it) || it.year || '';
          const nKey = normalizeMediaTitle(it.title, it.original_title || '');
          return (nKey && yr && canonicalMap.get(`${nKey}_${yr}`)) ||
                 (nKey && canonicalMap.get(nKey)) ||
                 (it.id && canonicalMap.get(String(it.id))) ||
                 it;
        })
      );
      if (canonicalForeignSeries.length > 0) {
        rails.push({
          id: 'rail-lift-foreign-series',
          icon: _ico('tv', 18),
          title: 'Популярные зарубежные сериалы',
          category: 'series',
          country: 'foreign',
          isWide: false,
          items: canonicalForeignSeries.slice(0, 28)
        });
      }
    }
    if (Array.isArray(cachedLiftHomeRails.ruFilms) && cachedLiftHomeRails.ruFilms.length > 0) {
      const canonicalRuFilms = deduplicateMediaList(
        cachedLiftHomeRails.ruFilms.map(it => {
          const yr = getMediaYear(it) || it.year || '';
          const nKey = normalizeMediaTitle(it.title, it.original_title || '');
          return (nKey && yr && canonicalMap.get(`${nKey}_${yr}`)) ||
                 (nKey && canonicalMap.get(nKey)) ||
                 (it.id && canonicalMap.get(String(it.id))) ||
                 it;
        })
      );
      if (canonicalRuFilms.length > 0) {
        rails.push({
          id: 'rail-lift-ru-films',
          icon: _countryIco('Россия', 18),
          title: 'Популярные российские фильмы',
          category: 'movies',
          country: 'Россия',
          isWide: false,
          items: canonicalRuFilms.slice(0, 28)
        });
      }
    }
    if (Array.isArray(cachedLiftHomeRails.ruSeries) && cachedLiftHomeRails.ruSeries.length > 0) {
      const canonicalRuSeries = deduplicateMediaList(
        cachedLiftHomeRails.ruSeries.map(it => {
          const yr = getMediaYear(it) || it.year || '';
          const nKey = normalizeMediaTitle(it.title, it.original_title || '');
          return (nKey && yr && canonicalMap.get(`${nKey}_${yr}`)) ||
                 (nKey && canonicalMap.get(nKey)) ||
                 (it.id && canonicalMap.get(String(it.id))) ||
                 it;
        })
      );
      if (canonicalRuSeries.length > 0) {
        rails.push({
          id: 'rail-lift-ru-series',
          icon: _ico('film', 18),
          title: 'Популярные российские сериалы',
          category: 'series',
          country: 'Россия',
          isWide: false,
          items: canonicalRuSeries.slice(0, 28)
        });
      }
    }
  }

  if (movieItems.length > 0) {
    rails.push({
      id: 'rail-movies',
      icon: _ico('film', 18),
      title: t('rail_movies'),
      category: 'movies',
      isWide: false,
      items: movieItems
    });
  }

  if (seriesItems.length > 0) {
    rails.push({
      id: 'rail-series',
      icon: _ico('tv', 18),
      title: t('rail_series'),
      category: 'series',
      isWide: false,
      items: seriesItems
    });
  }

  if (animeItems.length > 0) {
    rails.push({
      id: 'rail-anime',
      icon: _ico('anime', 18),
      title: t('rail_anime'),
      category: 'anime-series',
      isWide: false,
      items: animeItems
    });
  }

  if (topRatedItems.length > 0) {
    rails.push({
      id: 'rail-top-rated',
      icon: _ico('star', 18),
      title: 'Шедевры мирового кино',
      category: 'movies',
      isWide: false,
      items: topRatedItems
    });
  }

  // Фильтрация и сортировка блоков витрины по пользовательским настройкам
  const homeConfig = getHomeSectionsConfig();
  const configOrderMap = new Map();
  homeConfig.forEach((c, idx) => {
    if (c.enabled) configOrderMap.set(c.id, idx);
  });

  const sortedRails = rails
    .filter(r => configOrderMap.has(r.id))
    .sort((a, b) => (configOrderMap.get(a.id) ?? 99) - (configOrderMap.get(b.id) ?? 99));

  // Межленточная дедупликация: один фильм/сериал/аниме не повторяется в соседних подборках Главной (кроме «Продолжить просмотр»)
  const seenHomeKeys = new Set();
  const seenHomeTitleYears = new Map();
  const extractHomeItemTokens = (it) => {
    const idTokens = [];
    if (it.tmdb_id) idTokens.push(`tmdb_${it.tmdb_id}`);
    else if (String(it.id || '').startsWith('tmdb_')) idTokens.push(String(it.id));
    if (it.kp_id || it.kinopoisk_id) idTokens.push(`kp_${it.kp_id || it.kinopoisk_id}`);
    const liftVal = it.lift_id ? String(it.lift_id).replace(/^lift_/i, '') : (it.source === 'lift' && it.id ? String(it.id).replace(/^lift_/i, '') : '');
    if (liftVal) idTokens.push(`lift_${liftVal}`);
    const itemType = detectClientMediaType(it) || it.media_type || '';
    const isSeriesOrAnime = itemType === 'series' || itemType === 'anime-series' || itemType === 'cartoon-series';
    const nTitle = normalizeMediaTitle(it.title || it.name || '', it.original_title || it.original_name || '', isSeriesOrAnime);
    const nOrig = (it.original_title || it.original_name) ? normalizeMediaTitle(it.original_title || it.original_name, '', isSeriesOrAnime) : '';
    const yrNum = parseInt(getMediaYear(it) || it.year || '', 10) || 0;
    return { idTokens, titleTokens: [nTitle, nOrig].filter(Boolean), yrNum, isSeriesOrAnime };
  };

  const finalRails = sortedRails
    .map(rail => {
      if (rail.id === 'rail-continue') return rail;
      const uniqueItems = [];
      for (const it of (rail.items || [])) {
        if (!it) continue;
        const { idTokens, titleTokens, yrNum, isSeriesOrAnime } = extractHomeItemTokens(it);
        let dup = idTokens.some(tok => seenHomeKeys.has(tok));
        if (!dup) {
          for (const tt of titleTokens) {
            const prevList = seenHomeTitleYears.get(tt);
            if (!prevList) continue;
            if (prevList.some(p => isSeriesOrAnime || p.isSeriesOrAnime || !yrNum || !p.yrNum || Math.abs(yrNum - p.yrNum) <= 1)) {
              dup = true;
              break;
            }
          }
        }
        if (dup) continue;
        idTokens.forEach(tok => seenHomeKeys.add(tok));
        titleTokens.forEach(tt => {
          let arr = seenHomeTitleYears.get(tt);
          if (!arr) {
            arr = [];
            seenHomeTitleYears.set(tt, arr);
          }
          arr.push({ yrNum, isSeriesOrAnime });
        });
        uniqueItems.push(it);
      }
      return { ...rail, items: uniqueItems };
    })
    .filter(rail => rail.items && rail.items.length > 0);

  const quickCatalogBar = document.getElementById('storm-quick-catalog-bar');
  if (quickCatalogBar) {
    quickCatalogBar.style.display = 'none';
  }

  container.innerHTML = `
    <div class="storm-rails-container">
      ${finalRails.map((rail, rIdx) => `
        <section class="storm-media-rail" data-rail="${rail.id}" data-rail-wide="${rail.isWide ? '1' : '0'}">
          <div class="rail-header">
            <div class="rail-title-wrap">
              <span class="rail-icon">${rail.icon}</span>
              <h3 class="rail-title">${rail.title}</h3>
              <span class="rail-count-pill">${rail.items.length}</span>
              ${rIdx === 0 && isKidModeActive() ? `
                <span class="kids-mode-active-indicator">
                  <span>${_ico('kid', 14)}</span>
                  <span>Детский режим</span>
                </span>
              ` : ''}
            </div>
            <div class="rail-header-actions">
              ${rIdx === 0 ? `
                <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm home-customize-btn" id="btn-edit-home-sections" title="Изменить порядок и видимость подборок главной страницы">
                  <span>${_ico('gear', 14)}</span>
                  <span>Настроить витрину</span>
                </button>
              ` : ''}
              <div class="rail-pager-group" role="group" aria-label="Страницы подборки">
                <button type="button" class="rail-pager-btn rail-nav-prev" aria-label="Назад" title="Предыдущие карточки">❮</button>
                <span class="rail-pager-status">1/1</span>
                <button type="button" class="rail-pager-btn rail-nav-next" aria-label="Вперёд" title="Следующие карточки">❯</button>
              </div>
              <button type="button" class="rail-see-all-btn" data-category="${rail.category}" title="Открыть полный каталог раздела"><span>${t('rail_see_all')}</span> <span class="rail-see-all-arrow">→</span></button>
            </div>
          </div>
          <div class="rail-carousel-wrap">
            <div class="rail-carousel${rail.isWide ? ' is-wide-rail' : ''}"></div>
          </div>
        </section>
      `).join('')}
    </div>
  `;

  const editSectionsBtn = container.querySelector('#btn-edit-home-sections');
  if (editSectionsBtn) {
    editSectionsBtn.onclick = () => openHomeSectionsModal();
  }

  const railControllers = [];

  const bindRailCards = (carousel, pageItems) => {
    carousel.querySelectorAll('.media-card').forEach((card, cIdx) => {
      const item = pageItems[cIdx];
      if (!item) return;
      card._mediaItem = item;

      card.onclick = () => {
        const opts = {};
        if (item.season) opts.initialSeason = item.season;
        if (item.episode) opts.initialEpisode = item.episode;
        openPlayerModal(item, opts);
      };

      const bmBtn = card.querySelector('.media-card-bookmark-btn');
      if (bmBtn) {
        bmBtn.onclick = (e) => {
          e.stopPropagation();
          handleQuickCardBookmark(item, bmBtn);
        };
      }

      const removeContBtn = card.querySelector('.media-card-remove-continue-btn');
      if (removeContBtn) {
        removeContBtn.onclick = (e) => {
          e.stopPropagation();
          e.preventDefault();
          removeMediaFromContinueWatching(item, card);
        };
      }

      const menuBtn = card.querySelector('.media-card-menu-btn');
      if (menuBtn) {
        menuBtn.onclick = (e) => {
          e.stopPropagation();
          openCardActionSheet(item);
        };
      }

      // Контекстное кольцевое 3D-меню по правому клику (Desktop)
      card.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openRadialActionRing(e, item);
      };

      // Видеопревью при наведении курсора на десктопе
      card.onmouseenter = () => {
        clearTimeout(hoverCloseTimer);
        clearTimeout(hoverPreviewTimer);
        hoverPreviewTimer = setTimeout(() => {
          if (card.matches(':hover') && card.isConnected) {
            showCardHoverPreview(card, item);
          }
        }, 950);
      };

      card.onmouseleave = () => {
        clearTimeout(hoverPreviewTimer);
        hoverCloseTimer = setTimeout(() => {
          hideCardHoverPreview();
        }, 220);
      };
    });
  };

  // Подключение обработчиков и Zero-Horizontal-Scroll Grid Paging для каждого рейла (одно измерение ширины на цикл)
  const initialAvailW = Math.floor(container.clientWidth || 0);
  container.querySelectorAll('.storm-media-rail').forEach((railEl, rIdx) => {
    const railData = finalRails[rIdx];
    if (!railData) return;

    // Кнопка перехода ко всей категории
    const seeAllBtn = railEl.querySelector('.rail-see-all-btn');
    if (seeAllBtn) {
      seeAllBtn.onclick = () => {
        if (railData.country) {
          currentCountry = railData.country;
          syncDesktopFilterLabels();
          updateFilterBadge();
        }
        switchTab(railData.category);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    }

    const carousel = railEl.querySelector('.rail-carousel');
    const pagerGroup = railEl.querySelector('.rail-pager-group');
    const prevBtn = railEl.querySelector('.rail-nav-prev');
    const nextBtn = railEl.querySelector('.rail-nav-next');
    const pagerStatus = railEl.querySelector('.rail-pager-status');
    let currentRailPage = 0;
    let lastRenderedCols = 0;

    const renderRailPage = (pageIdx = currentRailPage, onlyIfColsChanged = false, premeasuredW = 0) => {
      if (!carousel) return;
      const measureArg = (typeof premeasuredW === 'number' && premeasuredW > 120)
        ? premeasuredW
        : (carousel.parentElement || container);
      const perPage = Math.max(1, getRailCardsPerPage(railData.isWide, measureArg));
      if (onlyIfColsChanged && perPage === lastRenderedCols) {
        return;
      }
      lastRenderedCols = perPage;
      const totalItems = Array.isArray(railData.items) ? railData.items.length : 0;
      const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
      currentRailPage = Math.max(0, Math.min(pageIdx, totalPages - 1));

      let start = currentRailPage * perPage;
      if (totalItems > perPage) {
        start = Math.min(start, Math.max(0, totalItems - perPage));
      }
      const pageItems = (railData.items || []).slice(start, start + perPage);
      const isFewWide = Boolean(railData.isWide && pageItems.length > 0 && pageItems.length < perPage);
      carousel.classList.toggle('is-few-items', isFewWide);
      if (isFewWide) {
        carousel.style.removeProperty('--rail-cols');
      } else {
        carousel.style.setProperty('--rail-cols', String(perPage));
      }
      carousel.innerHTML = pageItems
        .map((item, idx) => createRailCardHtml(item, start + idx, railData.isWide, railData.id))
        .join('');
      bindRailCards(carousel, pageItems);

      if (pagerGroup) {
        pagerGroup.style.display = totalPages > 1 ? 'inline-flex' : 'none';
      }
      if (pagerStatus) {
        pagerStatus.textContent = `${currentRailPage + 1}/${totalPages}`;
      }
      if (prevBtn) {
        prevBtn.disabled = currentRailPage <= 0;
      }
      if (nextBtn) {
        nextBtn.disabled = currentRailPage >= totalPages - 1;
      }
    };

    if (prevBtn) {
      prevBtn.onclick = () => {
        if (currentRailPage > 0) renderRailPage(currentRailPage - 1, false);
      };
    }
    if (nextBtn) {
      nextBtn.onclick = () => {
        const availWNow = Math.floor(container.clientWidth || 0);
        const perPage = Math.max(1, getRailCardsPerPage(railData.isWide, availWNow > 120 ? availWNow : (carousel?.parentElement || container)));
        const totalPages = Math.max(1, Math.ceil((railData.items?.length || 0) / perPage));
        if (currentRailPage < totalPages - 1) renderRailPage(currentRailPage + 1, false, availWNow);
      };
    }

    if (isUltraLightPerfEnv() && rIdx >= 2 && typeof requestAnimationFrame === 'function') {
      const batchDelay = Math.floor((rIdx - 2) / 2);
      const schedule = (fn, n) => (n <= 0 ? requestAnimationFrame(fn) : requestAnimationFrame(() => schedule(fn, n - 1)));
      schedule(() => renderRailPage(0, false, initialAvailW), batchDelay);
    } else {
      renderRailPage(0, false, initialAvailW);
    }
    railControllers.push({ renderRailPage, getPage: () => currentRailPage });
  });

  if (activeHomeRailsResizeHandler) {
    window.removeEventListener('resize', activeHomeRailsResizeHandler);
  }
  if (activeHomeRailsLayoutHandler) {
    window.removeEventListener('storm:layout-changed', activeHomeRailsLayoutHandler);
  }
  if (activeHomeRailsResizeObserver) {
    try { activeHomeRailsResizeObserver.disconnect(); } catch (_) { /* storm-monolith handled */ void _; }
    activeHomeRailsResizeObserver = null;
  }

  const runRailsReflow = () => {
    if (container.dataset.renderedView !== 'home' || !container.classList.contains('home-rails-active')) return;
    const availW = Math.floor(container.clientWidth || 0);
    railControllers.forEach(ctrl => ctrl.renderRailPage(ctrl.getPage(), true, availW));
  };
  activeRunRailsReflow = runRailsReflow;

  let homeRailsRafId = 0;
  const scheduleRailsReflow = () => {
    if (homeRailsRafId) cancelAnimationFrame(homeRailsRafId);
    homeRailsRafId = requestAnimationFrame(() => {
      homeRailsRafId = 0;
      runRailsReflow();
    });
    if (homeRailsResizeTimer) clearTimeout(homeRailsResizeTimer);
    homeRailsResizeTimer = setTimeout(runRailsReflow, 80);
  };

  activeHomeRailsResizeHandler = scheduleRailsReflow;
  activeHomeRailsLayoutHandler = scheduleRailsReflow;
  window.addEventListener('resize', activeHomeRailsResizeHandler, { passive: true });
  window.addEventListener('storm:layout-changed', activeHomeRailsLayoutHandler);

  if (typeof ResizeObserver === 'function') {
    activeHomeRailsResizeObserver = new ResizeObserver(() => scheduleRailsReflow());
    activeHomeRailsResizeObserver.observe(container);
    const workspaceMain = document.querySelector('.hyp-workspace-main');
    if (workspaceMain && workspaceMain !== container) {
      activeHomeRailsResizeObserver.observe(workspaceMain);
    }
  }

  container.dataset.renderedView = 'home';
  lastRenderedHomeKey = currentHomeKey;
}

// -------------------------------------------------------------
// РЕНДЕРИНГ ЭЛЕМЕНТОВ В 4 РЕЖИМАХ ОТОБРАЖЕНИЯ
// -------------------------------------------------------------
let _stormGridRenderGeneration = 0;

function renderMediaItems(items) {
  const container = document.getElementById('media-render-container');
  if (!container) return;

  if (!['grid', 'compact-grid', 'compact-list', 'detailed-list', 'table'].includes(currentViewMode)) {
    currentViewMode = 'grid';
  }
  container.className = `media-container view-${currentViewMode}`;
  document.body.dataset.cardDensity = currentCardDensity || 'standard';
  document.querySelectorAll('.view-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.view === currentViewMode));

  container.dataset.renderedView = currentTab;
  lastRenderedHomeKey = '';

  hideHeroShowcase();
  hideCardHoverPreview();
  clearTimeout(hoverPreviewTimer);
  clearTimeout(hoverCloseTimer);

  items = deduplicateMediaList(items);

  if (!items || items.length === 0) {
    renderCatalogPagination(0);
    const isSearching = Boolean(searchQuery && searchQuery.trim().length >= 2);
    const isFiltered = !isSearching && (currentGenre !== 'all' || currentCountry !== 'all' || currentYear !== 'all' || currentRating > 0 || currentSort !== 'newest' || Boolean(inPageQuickQuery) || only4KQuickFilter);
    const emptyIcon = (currentTab === 'continue' || currentTab === 'history') ? _ico('clock', 40) : _ico('folder-open', 40);
    const emptyTitle = currentTab === 'continue'
      ? 'Список «Продолжить просмотр» пуст'
      : (currentTab === 'history' ? 'История просмотров пуста' : 'Ничего не найдено');
    const emptySubtitle = currentTab === 'continue'
      ? 'Список «Продолжить просмотр» пуст. Фильмы и серии появляются здесь после 10 минут реального просмотра.'
      : (currentTab === 'history'
        ? 'Фильмы, сериалы и аниме, которые вы открывали в плеере, будут отображаться здесь.'
        : (isSearching
          ? `По запросу «${escapeHtml(searchQuery)}» ничего не найдено в выбранном источнике.`
          : (isFiltered ? 'Попробуйте изменить параметры фильтрации или сбросить активные фильтры' : 'Попробуйте изменить категорию или поисковый запрос')));
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--text-muted);">
        <div style="display: inline-flex; align-items: center; justify-content: center; margin-bottom: 12px;">${emptyIcon}</div>
        <h3>${emptyTitle}</h3>
        <p>${emptySubtitle}</p>
        <div style="display: flex; gap: 10px; justify-content: center; margin-top: 14px; flex-wrap: wrap;">
          ${isSearching && currentSource !== 'all' ? `<button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="empty-all-sources-btn">${_ico('globe', 14)} Искать во всех источниках</button>` : ''}
          ${isFiltered ? `<button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="empty-reset-filters-btn">${_ico('close', 14)} Сбросить фильтры</button>` : ''}
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="empty-retry-btn">${_ico('refresh', 14)} Обновить каталог</button>
        </div>
      </div>
    `;
    const emptyAllSourcesBtn = document.getElementById('empty-all-sources-btn');
    if (emptyAllSourcesBtn) {
      emptyAllSourcesBtn.onclick = () => {
        currentSource = 'all';
        const triggerBadge = document.getElementById('catalog-source-badge');
        const triggerLabel = document.getElementById('catalog-source-label');
        if (triggerBadge) triggerBadge.innerHTML = _sourceIco('all', 14);
        if (triggerLabel) triggerLabel.textContent = 'Все источники';
        executeSearch(searchQuery);
      };
    }
    const emptyResetBtn = document.getElementById('empty-reset-filters-btn');
    if (emptyResetBtn) {
      emptyResetBtn.onclick = () => {
        inPageQuickQuery = '';
        only4KQuickFilter = false;
        resetAllFilters();
      };
    }
    const emptyRetryBtn = document.getElementById('empty-retry-btn');
    if (emptyRetryBtn) {
      emptyRetryBtn.onclick = () => {
        clientTabCache.clear();
        loadCurrentTab();
      };
    }
    return;
  }

  items.forEach(it => {
    const st = resolveMediaUserStatus(it);
    if (st) it.user_status = st;
  });

  // 1 и 2. Сетка и компактная сетка
  if (currentViewMode === 'grid' || currentViewMode === 'compact-grid') {
    container.innerHTML = items.map((item, idx) => {
      const yr = getMediaYear(item);
      const poster = getSafePosterUrl(item.poster || 'assets/favicon.svg', item.title, item.original_title || '', { type: item.media_type, year: yr || item.year || '' });
      const formattedTitle = formatMediaTitle(item);
      const isUpcoming = isUpcomingMediaItem(item);
      const hasDub = !isUpcoming && Boolean(item.voiceover || (item.translations && item.translations.length > 0));
      const isWatched = isMediaCardWatched(item);
      const catLabel = getMediaCategoryLabel(item, currentTab);
      const metaText = yr ? `${yr} - ${catLabel}` : catLabel;

      const primaryQualityBadge = renderQualityBadgeHtml(item, { isUpcoming });
      const isCardMovie = item.media_type === 'movie' || item.category === 'Фильм' || catLabel === 'Фильм';
      const cardNextBadge = item.next_up_badge || item.next_up;
      const secondaryContextBadge = (!isCardMovie && cardNextBadge)
        ? `<span class="storm-badge storm-badge-next-up" style="background:rgba(0, 210, 255, 0.18); border-color:var(--accent); color:var(--accent); font-weight:700;">${_ico('play', 11)} ${cardNextBadge}</span>`
        : ((!isCardMovie && (item.media_type === 'series' || catLabel === 'Сериал') && !String(metaText || '').includes('Сериал'))
          ? '<span class="storm-badge storm-badge-series" style="background:rgba(168,85,247,0.22); border-color:#a855f7; color:#c084fc; font-weight:700;">Сериал</span>'
          : (hasDub ? '<span class="storm-badge storm-badge-dub">Дубляж</span>' : ''));
      const isContinueRail = (currentTab === 'continue');
      const showWatchedTick = !isContinueRail && isWatched && item.user_status !== 'completed';

      const bmIcon = item.user_status === 'favorite'
        ? getStatusIconSvg('favorite', { size: 14, animated: false })
        : (item.user_status === 'completed'
          ? getStatusIconSvg('completed', { size: 14, animated: false })
          : (item.user_status ? _ico('bookmark', 14) : _ico('plus', 14)));
      const bmTitle = item.user_status ? `В закладках (${getStatusLabel(item.user_status)}) - Нажмите для смены` : 'Быстро добавить в «В планах»';

      const countryStr = Array.isArray(item.countries) ? item.countries[0] : (item.country ? String(item.country).split(',')[0].trim() : '');
      const genreStr = Array.isArray(item.genres) ? item.genres[0] : (item.genres ? String(item.genres).split(',')[0].trim() : '');
      let mobileStripText = '';
      let mobileStripTone = '';
      if (isUpcoming) {
        mobileStripText = yr ? `Ожидается - ${yr}` : 'Ожидается';
        mobileStripTone = 'is-upcoming';
      } else if (!isCardMovie && cardNextBadge) {
        mobileStripText = String(cardNextBadge).replace(/^[\u25B6\u25B8]\s*/, '').trim();
        if (/заверш|все\s+серии/i.test(mobileStripText)) mobileStripTone = 'is-completed-series';
      } else if (!isCardMovie && (parseInt(item.season, 10) > 0 && parseInt(item.episode, 10) > 0) && (parseInt(item.season, 10) > 1 || parseInt(item.episode, 10) > 1)) {
        mobileStripText = `${parseInt(item.season, 10)}s${parseInt(item.episode, 10)}e`;
      } else {
        const parts = [yr, countryStr, genreStr].filter(Boolean);
        mobileStripText = parts.length > 0 ? parts.join(', ') : catLabel;
      }

      return `
      <div class="storm-card media-card storm-focusable" data-id="${item.id}" data-source="${item.source}" tabindex="0" role="button" aria-label="${formattedTitle}">
        <div class="media-card-poster${item.progress_percent > 0 ? ' has-progress' : ''}" data-poster-title="${escapeHtml(item.title || '')}">
          ${getMediaCardImgHtml(poster, item.title, '', idx < 6 ? 'high' : (idx >= 12 ? 'low' : false))}
          <span class="media-card-mobile-type">${escapeHtml(catLabel)}</span>
          <div class="media-card-mobile-strip ${mobileStripTone}">${escapeHtml(mobileStripText)}</div>
          <div class="media-card-badges">
            ${primaryQualityBadge}
            ${secondaryContextBadge}
          </div>
          <div class="media-card-top-right">
            ${showWatchedTick ? '<span class="media-card-watched-tag" title="Просмотрено">✓</span>' : ''}
            ${formatSafeRating(item.rating) ? `<span class="storm-badge storm-badge-rating">★ ${formatSafeRating(item.rating)}</span>` : ''}
            ${currentTab === 'continue' ? '<button type="button" class="media-card-remove-continue-btn" title="Убрать из «Продолжить просмотр»" aria-label="Убрать из «Продолжить просмотр»">✕</button>' : ''}
          </div>
          ${item.user_status ? `<div class="media-card-status-badge">${getStatusBadge(item.user_status)}</div>` : ''}
          <button type="button" class="media-card-menu-btn" title="Все действия и коллекции" data-idx="${idx}">⋮</button>
          <div class="media-card-overlay">
            <div class="media-play-icon">${_ico('play', 20)}</div>
          </div>
          ${item.progress_percent > 0 ? (
            ((typeof checkIfMediaIsSeries === 'function' ? checkIfMediaIsSeries(item) : (item.media_type === 'series' || item.media_type === 'cartoon-series' || item.media_type === 'anime-series' || (parseInt(item.season, 10) > 1 || parseInt(item.episode, 10) > 1))) && typeof renderSegmentedEpisodeBar === 'function') ? renderSegmentedEpisodeBar(item.progress_percent, parseInt(item.total_episodes, 10) || 8) : `
            <div class="media-card-progress storm-progress-container">
              <div class="storm-progress-bar" style="width: ${item.progress_percent}%"></div>
            </div>
            `
          ) : ''}
        </div>
        <div class="media-card-content">
          <div class="media-card-title" title="${formattedTitle}">${formattedTitle}</div>
          <div class="media-card-meta">
            <span>${metaText}</span>
            ${item.progress_percent > 0 ? `<span style="color:var(--accent);font-weight:700;">${item.progress_percent}%</span>` : ''}
          </div>
        </div>
      </div>
    `;
    }).join('');

    // Сохраняем все загруженные карточки в сетке без удаления остаточных элементов при ресайзе
    container.querySelectorAll('.media-card').forEach((card, idx) => {
      card._mediaItem = items[idx];
      card.onclick = () => {
        const it = items[idx];
        const opts = {};
        if (it?.season) opts.initialSeason = it.season;
        if (it?.episode) opts.initialEpisode = it.episode;
        openPlayerModal(it, opts);
      };

      const bmBtn = card.querySelector('.media-card-bookmark-btn');
      if (bmBtn) {
        bmBtn.onclick = (e) => {
          e.stopPropagation();
          handleQuickCardBookmark(items[idx], bmBtn);
        };
      }

      const removeContBtn = card.querySelector('.media-card-remove-continue-btn');
      if (removeContBtn) {
        removeContBtn.onclick = (e) => {
          e.stopPropagation();
          e.preventDefault();
          removeMediaFromContinueWatching(items[idx], card);
        };
      }

      const menuBtn = card.querySelector('.media-card-menu-btn');
      if (menuBtn) {
        menuBtn.onclick = (e) => {
          e.stopPropagation();
          openCardActionSheet(items[idx]);
        };
      }

      // Контекстное кольцевое 3D-меню по правому клику (Desktop)
      card.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openRadialActionRing(e, items[idx]);
      };

      // Видеопревью при наведении курсора (Video Hover Preview)
      card.onmouseenter = () => {
        clearTimeout(hoverCloseTimer);
        clearTimeout(hoverPreviewTimer);
        hoverPreviewTimer = setTimeout(() => {
          if (card.matches(':hover') && card.isConnected) {
            showCardHoverPreview(card, items[idx]);
          }
        }, 950);
      };

      card.onmouseleave = () => {
        clearTimeout(hoverPreviewTimer);
        hoverCloseTimer = setTimeout(() => {
          hideCardHoverPreview();
        }, 220);
      };
    });
    renderCatalogPagination(items.length);
    return;
  }

  // 2.5. КОМПАКТНЫЙ СПИСОК
  if (currentViewMode === 'compact-list') {
    container.innerHTML = items.map((item, idx) => {
      const poster = getSafePosterUrl(item.poster || 'assets/favicon.svg', item.title, item.original_title || '', { type: item.media_type, year: getMediaYear(item) || item.year || '' });
      const sourceName = getSourceName(item);
      const formattedTitle = formatMediaTitle(item);
      const typeLabel = getMediaCategoryLabel(item, currentTab);
      const ratingStr = formatSafeRating(item.rating, 1) ? `★ ${formatSafeRating(item.rating, 1)}` : '';
      const statusBadge = item.user_status ? getStatusBadge(item.user_status) : '';
      const isUpcoming = isUpcomingMediaItem(item);

      return `
      <div class="media-compact-row storm-focusable" data-idx="${idx}" tabindex="0" role="button">
        <div class="media-compact-thumb">
          ${getMediaCardImgHtml(poster, item.title, '', idx < 6 ? 'high' : false)}
        </div>
        <div class="media-compact-info">
          <div class="media-compact-title">${formattedTitle}</div>
          <div class="media-compact-meta">
            <span>${escapeHtml(String(item.year || ''))}</span>
            <span>${escapeHtml(typeLabel)}</span>
            <span>${escapeHtml(sourceName)}</span>
            ${ratingStr ? `<span class="media-compact-rating">${ratingStr}</span>` : ''}
          </div>
          ${(statusBadge || isUpcoming) ? `<div class="media-compact-tags">${statusBadge}${isUpcoming ? '<span class="media-compact-upcoming">Ожидается</span>' : ''}</div>` : ''}
        </div>
        <button type="button" class="media-card-menu-btn compact-menu-btn" title="Действия">⋮</button>
      </div>`;
    }).join('');

    container.querySelectorAll('.media-compact-row').forEach((row, idx) => {
      const item = items[idx];
      if (!item) return;
      row._mediaItem = item;
      row.onclick = () => openPlayerModal(item);
      const menuBtn = row.querySelector('.compact-menu-btn');
      if (menuBtn) {
        menuBtn.onclick = (e) => {
          e.stopPropagation();
          openCardActionSheet(item);
        };
      }
    });
    renderCatalogPagination(items.length);
    return;
  }

  // 3. ДЕТАЛЬНЫЙ СПИСОК
  if (currentViewMode === 'detailed-list') {
    container.innerHTML = items.map((item, idx) => {
      const poster = getSafePosterUrl(item.poster || 'assets/favicon.svg', item.title, item.original_title || '', { type: item.media_type, year: getMediaYear(item) || item.year || '' });
      const sourceName = getSourceName(item);
      const formattedTitle = formatMediaTitle(item);
      const isUpcoming = isUpcomingMediaItem(item);
      const primaryQualityBadge = renderQualityBadgeHtml(item, { isUpcoming });
      const hasHdr = !isUpcoming && (item.isHDR || (item.quality && item.quality.toLowerCase().includes('hdr')));
      const hasAtmos = !isUpcoming && (item.isAtmos || (item.audio && item.audio.toLowerCase().includes('atmos')));
      const has60Fps = !isUpcoming && (item.fps === 60 || (item.quality && item.quality.includes('60')));
      const hasDub = !isUpcoming && Boolean(item.voiceover || (item.translations && item.translations.length > 0));
      const isWatched = isMediaCardWatched(item);

      return `
      <div class="media-detailed-card storm-focusable" data-idx="${idx}" tabindex="0" role="button">
        <div class="media-detailed-poster">
          ${getMediaCardImgHtml(poster, item.title, '', idx < 4 ? 'high' : (idx >= 8 ? 'low' : false))}
          <div class="media-detailed-badges" style="position: absolute; top: 6px; left: 6px; display: flex; flex-direction: column; gap: 4px; pointer-events: none;">
            ${primaryQualityBadge}
            ${hasHdr ? '<span class="storm-badge storm-badge-hdr">HDR10</span>' : ''}
            ${hasAtmos ? '<span class="storm-badge storm-badge-atmos">Dolby Atmos</span>' : ''}
            ${has60Fps ? '<span class="storm-badge storm-badge-fps">60 FPS</span>' : ''}
            ${hasDub ? '<span class="storm-badge storm-badge-dub">Дубляж</span>' : ''}
            ${item.next_up ? `<span class="storm-badge storm-badge-next-up" style="background:rgba(0, 210, 255, 0.18); border-color:var(--accent); color:var(--accent); font-weight:700;">${_ico('play', 11)} ${item.next_up}</span>` : ''}
          </div>
          ${(isWatched && item.user_status !== 'completed') ? '<div class="media-card-watched-tag" title="Просмотрено" style="position: absolute; top: 6px; right: 6px;">✓</div>' : ''}
        </div>
        <div class="media-detailed-info">
          <div class="media-detailed-header">
            <div>
              <div class="media-detailed-title">${formattedTitle}</div>
              ${item.original_title ? `<div class="media-detailed-orig-title">${item.original_title}</div>` : ''}
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:nowrap;">
              ${formatSafeRating(item.rating) ? `<span class="storm-badge storm-badge-rating">★ ${formatSafeRating(item.rating)}</span>` : ''}
              ${item.user_status ? getStatusBadge(item.user_status) : ''}
            </div>
          </div>
          <div class="media-detailed-desc">${item.description || item.genres || 'Превосходное качество видео и профессиональный перевод.'}</div>
          ${item.progress_percent > 0 ? `
            <div style="margin: 8px 0;">
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);margin-bottom:4px;">
                <span>Прогресс просмотра</span>
                <span style="color:var(--accent);font-weight:700;">${item.progress_percent}%</span>
              </div>
              <div class="storm-progress-container">
                <div class="storm-progress-bar" style="width: ${item.progress_percent}%"></div>
              </div>
            </div>
          ` : ''}
          <div class="media-detailed-footer">
            <span style="font-size:12px;color:var(--text-muted);">${getMediaYear(item) ? `${getMediaYear(item)} - ` : ''}${getMediaCategoryLabel(item, currentTab)} - ${sourceName}</span>
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="storm-btn storm-btn-primary storm-btn-sm play-btn">${_ico('play', 13)} Смотреть</button>
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm card-options-btn" title="Опции">⋮</button>
            </div>
          </div>
        </div>
      </div>
    `;
    }).join('');

    container.querySelectorAll('.media-detailed-card').forEach((card, idx) => {
      card._mediaItem = items[idx];
      card.onclick = () => openPlayerModal(items[idx]);

      const playBtn = card.querySelector('.play-btn');
      if (playBtn) {
        playBtn.onclick = (e) => {
          e.stopPropagation();
          openPlayerModal(items[idx]);
        };
      }

      const optBtn = card.querySelector('.card-options-btn');
      if (optBtn) {
        optBtn.onclick = (e) => {
          e.stopPropagation();
          openCardActionSheet(items[idx]);
        };
      }

      // Контекстное меню по правому клику (Desktop)
      card.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openCardActionSheet(items[idx]);
      };

      // Долгое нажатие на сенсорных экранах (Mobile Long Press)
      let touchTimer = null;
      card.ontouchstart = () => {
        touchTimer = setTimeout(() => {
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
          }
          openCardActionSheet(items[idx]);
        }, 550);
      };
      card.ontouchend = () => { if (touchTimer) clearTimeout(touchTimer); };
      card.ontouchmove = () => { if (touchTimer) clearTimeout(touchTimer); };
    });
    renderCatalogPagination(items.length);
    return;
  }

  // 4. ТАБЛИЦА
  if (currentViewMode === 'table') {
    container.innerHTML = `
      <table class="media-table-table storm-table">
        <thead>
          <tr>
            <th class="th-center" style="width: 64px;">Постер</th>
            <th>Название</th>
            <th class="th-center">Источник</th>
            <th class="th-center">Год</th>
            <th class="th-center">Рейтинг</th>
            <th class="th-center">Статус</th>
            <th class="th-center">Прогресс</th>
            <th class="th-center">Действия</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((item, idx) => {
            const poster = getSafePosterUrl(item.poster || 'assets/favicon.svg', item.title, item.original_title || '', { type: item.media_type, year: getMediaYear(item) || item.year || '' });
            const formattedTitle = formatMediaTitle(item);
            return `
            <tr data-idx="${idx}" class="storm-focusable" tabindex="0" role="button" style="cursor:pointer;">
              <td class="td-center">${getMediaCardImgHtml(poster, item.title, 'media-table-thumb')}</td>
              <td data-col="title" class="col-title"><strong>${formattedTitle}</strong>${(item.next_up_badge || item.next_up) ? ` <span class="storm-badge storm-badge-next-up" style="background:rgba(0, 210, 255, 0.18); border-color:var(--accent); color:var(--accent); font-weight:700; margin-left:6px;">${_ico('play', 11)} ${item.next_up_badge || item.next_up}</span>` : ''}</td>
              <td class="td-center">${getSourceBadge(item) || `<span class="storm-badge storm-badge-quality">${item.media_type || 'movie'}</span>`}</td>
              <td class="td-center">${getMediaYear(item) || '-'}</td>
              <td class="td-center" style="font-weight: 700; color: var(--color-amber);">${formatSafeRating(item.rating) ? `★ ${formatSafeRating(item.rating)}` : '-'}</td>
              <td class="td-center">${item.user_status ? getStatusBadge(item.user_status) : '-'}</td>
              <td class="td-center" style="min-width:110px;">
                ${item.progress_percent > 0 ? `
                  <div style="font-size:11px;font-weight:700;color:var(--accent);margin-bottom:2px;">${item.progress_percent}%</div>
                  <div class="storm-progress-container">
                    <div class="storm-progress-bar" style="width: ${item.progress_percent}%"></div>
                  </div>
                ` : '<span style="color:var(--text-muted);font-size:11px;">0%</span>'}
              </td>
              <td class="td-center">
                <div class="media-table-actions">
                  <button type="button" class="storm-btn storm-btn-primary storm-btn-sm table-play-btn">${_ico('play', 13)} Плеер</button>
                  <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm table-opt-btn" title="Опции">⋮</button>
                </div>
              </td>
            </tr>
          `;
          }).join('')}
        </tbody>
      </table>
    `;

    container.querySelectorAll('tbody tr').forEach((row, idx) => {
      row._mediaItem = items[idx];
      row.onclick = () => openPlayerModal(items[idx]);

      const playBtn = row.querySelector('.table-play-btn');
      if (playBtn) {
        playBtn.onclick = (e) => {
          e.stopPropagation();
          openPlayerModal(items[idx]);
        };
      }

      const optBtn = row.querySelector('.table-opt-btn');
      if (optBtn) {
        optBtn.onclick = (e) => {
          e.stopPropagation();
          openCardActionSheet(items[idx]);
        };
      }
    });
    renderCatalogPagination(items.length);
  }
}

function renderCatalogPagination(shownCount) {
  const host = document.getElementById('storm-pagination-host');
  if (!host) return;

  if (currentPage === 1 && shownCount < getDesiredCatalogPageLimit() && totalCatalogItems <= shownCount) {
    totalCatalogPages = 1;
    totalCatalogItems = shownCount;
  }

  let totalPages = Math.max(1, totalCatalogPages);
  let totalCount = Math.max(shownCount, totalCatalogItems);

  if (inPageQuickQuery && inPageQuickQuery.trim().length > 0) {
    totalCount = shownCount;
    totalPages = 1;
  }

  if (currentTab === 'offline' || totalPages <= 1) {
    host.innerHTML = '';
    host.style.display = 'none';
    return;
  }

  const isNarrow = typeof window !== 'undefined' && window.innerWidth < 560;
  const maxButtons = isNarrow ? 5 : 7;
  let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
  let endPage = Math.min(totalPages, startPage + maxButtons - 1);
  if (endPage - startPage < maxButtons - 1) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  let pillsHtml = '';
  if (startPage > 1) {
    pillsHtml += `<button type="button" class="storm-page-btn" data-page="1">1</button>`;
    if (startPage > 2) pillsHtml += `<span class="storm-pagination-ellipsis">...</span>`;
  }
  for (let p = startPage; p <= endPage; p++) {
    pillsHtml += `<button type="button" class="storm-page-btn ${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
  }
  if (endPage < totalPages) {
    if (endPage < totalPages - 1) pillsHtml += `<span class="storm-pagination-ellipsis">...</span>`;
    pillsHtml += `<button type="button" class="storm-page-btn" data-page="${totalPages}">${totalPages}</button>`;
  }

  host.style.display = 'block';
  host.innerHTML = `
    <div class="storm-pagination-container storm-pagination-compact">
      <div class="storm-pagination-info">
        <span class="storm-pagination-badge">Стр. <strong>${currentPage.toLocaleString('ru-RU')}</strong> из <strong>${totalPages.toLocaleString('ru-RU')}</strong></span>
        <span class="storm-pagination-count">Показано <strong>${shownCount.toLocaleString('ru-RU')}</strong> из <strong>${totalCount.toLocaleString('ru-RU')}</strong></span>
      </div>
      <div class="storm-pagination-controls">
        <button type="button" class="storm-page-btn nav-btn first-page-btn" ${currentPage <= 1 ? 'disabled' : ''} title="Первая страница" data-page="1">«</button>
        <button type="button" class="storm-page-btn nav-btn prev-page-btn" ${currentPage <= 1 ? 'disabled' : ''} title="Предыдущая страница" data-page="${currentPage - 1}">‹</button>
        ${pillsHtml}
        <button type="button" class="storm-page-btn nav-btn next-page-btn" ${currentPage >= totalPages ? 'disabled' : ''} title="Следующая страница" data-page="${currentPage + 1}">›</button>
        <button type="button" class="storm-page-btn nav-btn last-page-btn" ${currentPage >= totalPages ? 'disabled' : ''} title="Последняя страница" data-page="${totalPages}">»</button>
      </div>
      <div class="storm-pagination-jump">
        <label for="storm-page-jump-input" class="storm-page-jump-label">Перейти:</label>
        <input type="number" min="1" max="${totalPages}" value="${currentPage}" class="storm-page-jump-input" id="storm-page-jump-input" aria-label="Номер страницы" />
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm storm-page-jump-btn" id="storm-page-jump-btn">Ок</button>
        ${currentPage < totalPages ? `<button type="button" class="storm-btn storm-btn-primary storm-btn-sm storm-load-next-btn" id="storm-load-next-btn">Следующая стр.</button>` : ''}
      </div>
    </div>
  `;

  host.querySelectorAll('.storm-page-btn[data-page]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const p = parseInt(btn.dataset.page, 10);
      if (p && p !== currentPage && p >= 1 && p <= totalPages) {
        goToPage(p);
      }
    });
  });

  document.getElementById('storm-load-next-btn')?.addEventListener('click', () => {
    if (currentPage < totalPages) goToPage(currentPage + 1);
  });

  const jumpInput = document.getElementById('storm-page-jump-input');
  const jumpBtn = document.getElementById('storm-page-jump-btn');
  if (jumpBtn && jumpInput) {
    const doJump = () => {
      const p = parseInt(jumpInput.value, 10);
      if (p >= 1 && p <= totalPages && p !== currentPage) {
        goToPage(p);
      } else {
        jumpInput.value = currentPage;
      }
    };
    jumpBtn.addEventListener('click', doJump);
    jumpInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doJump();
    });
  }
}

function goToPage(pageNum) {
  if (pageNum === currentPage) return;
  currentPage = pageNum;
  saveCurrentNavState();

  const category = currentTab === 'home' ? 'popular' : currentTab;
  const cacheKey = getTabCacheKey(category, currentPage, currentSource);
  if (!clientTabCache.has(cacheKey)) {
    rawCatalogItems = [];
    renderSkeletonGrid();
  }

  loadCurrentTab();
  const container = document.getElementById('media-render-container');
  if (container) {
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function getStatusLabel(status) {
  const map = {
    watching: t('status_watching'),
    plan: t('status_plan'),
    planned: t('status_plan'),
    completed: t('status_completed'),
    hold: t('status_hold'),
    on_hold: t('status_hold'),
    dropped: t('status_dropped'),
    wont_watch: t('status_wont_watch'),
    favorite: t('status_favorite')
  };
  return map[status] || status;
}

function getStatusBadge(status) {
  if (!status) return '';
  const norm = status === 'plan' ? 'planned' : (status === 'hold' ? 'on_hold' : status);
  const iconSvg = getStatusIconSvg(norm, { size: 13, animated: true });
  const label = getStatusLabel(norm);
  return `<span class="storm-badge storm-badge-status storm-badge-${norm}">${iconSvg} <span>${label}</span></span>`;
}

function getSourceBadge(item) {
  const s = (item.source || '').toLowerCase();
  const badges = {
    lift: { name: 'LIFT 4K - БЕЗ РЕКЛАМЫ', bg: 'linear-gradient(135deg,#00d2ff 0%,#7c3aed 100%)' },
    fanfilm4k: { name: 'FANFILM 4K', bg: 'linear-gradient(135deg,#00d2ff 0%,#0072ff 100%)' },
    anilibria: { name: 'ANILIBRIA', bg: 'linear-gradient(135deg,#e11d48 0%,#9f1239 100%)' },
    anixart: { name: 'ANIXART', bg: 'linear-gradient(135deg,#8b5cf6 0%,#6d28d9 100%)' },
    shikimori: { name: 'SHIKIMORI', bg: 'linear-gradient(135deg,#3b82f6 0%,#1d4ed8 100%)' },
    tmdb: { name: 'TMDB', bg: 'linear-gradient(135deg,#10b981 0%,#047857 100%)' },
    kodik: { name: 'KODIK', bg: 'linear-gradient(135deg,#f59e0b 0%,#b45309 100%)' },
    hdrezka: { name: 'HDREZKA', bg: 'linear-gradient(135deg,#ef4444 0%,#b91c1c 100%)' },
    collaps: { name: 'COLLAPS', bg: 'linear-gradient(135deg,#06b6d4 0%,#0e7490 100%)' },
    alloha: { name: 'ALLOHA', bg: 'linear-gradient(135deg,#ec4899 0%,#be185d 100%)' },
    videocdn: { name: 'VIDEOCDN', bg: 'linear-gradient(135deg,#6366f1 0%,#4338ca 100%)' },
    ashdi: { name: 'ASHDI', bg: 'linear-gradient(135deg,#14b8a6 0%,#0f766e 100%)' },
    vidsrc: { name: 'VIDSRC', bg: 'linear-gradient(135deg,#84cc16 0%,#4d7c0f 100%)' },
    kinobaza: { name: 'KINOBAZA', bg: 'linear-gradient(135deg,#f97316 0%,#c2410c 100%)' },
    kinogo: { name: 'KINOGO', bg: 'linear-gradient(135deg,#a855f7 0%,#7e22ce 100%)' },
    webtorrent: { name: 'WEBTORRENT', bg: 'linear-gradient(135deg,#f43f5e 0%,#be123c 100%)' },
    rutracker: { name: 'RUTRACKER', bg: 'linear-gradient(135deg,#0284c7 0%,#0369a1 100%)' },
    nnmclub: { name: 'NNM-CLUB', bg: 'linear-gradient(135deg,#d97706 0%,#b45309 100%)' },
    rutor: { name: 'RUTOR', bg: 'linear-gradient(135deg,#dc2626 0%,#991b1b 100%)' },
    lostfilm: { name: 'LOSTFILM', bg: 'linear-gradient(135deg,#7c3aed 0%,#5b21b6 100%)' },
    redheadsound: { name: 'RED HEAD SOUND', bg: 'linear-gradient(135deg,#e11d48 0%,#9f1239 100%)' },
    animevost: { name: 'ANIMEVOST', bg: 'linear-gradient(135deg,#059669 0%,#047857 100%)' }
  };
  const b = badges[s] || { name: (item.source || 'MEDIA').toUpperCase(), bg: 'linear-gradient(135deg,#475569 0%,#334155 100%)' };
  return `<span class="storm-badge storm-badge-quality" style="background:${b.bg}; color:#ffffff !important; border-color:rgba(255,255,255,0.35);">${b.name}</span>`;
}

function getSourceName(item) {
  const map = {
    lift: 'Lift 4K (Без рекламы)',
    fanfilm4k: 'FanFilm4K (4K UHD)',
    tmdb: 'TMDB (World Cinema)',
    anixart: 'AniXart',
    anilibria: 'AniLibria',
    shikimori: 'Shikimori',
    kodik: 'Kodik',
    hdrezka: 'HDRezka',
    collaps: 'Collaps',
    alloha: 'Alloha TV',
    videocdn: 'Videocdn',
    ashdi: 'Ashdi',
    vidsrc: 'Vidsrc Cinema',
    kinobaza: 'Kinobaza',
    kinogo: 'Kinogo',
    webtorrent: 'P2P WebTorrent',
    rutracker: 'RuTracker (P2P)',
    nnmclub: 'NNM-Club (P2P)',
    rutor: 'Rutor (P2P)',
    lostfilm: 'LostFilm',
    redheadsound: 'Red Head Sound',
    animevost: 'Animevost'
  };
  return map[item.source] || item.source?.toUpperCase() || 'STORM';
}

// -------------------------------------------------------------
// ПОИСК (SEARCH)
// -------------------------------------------------------------
export async function executeSearch(query = null) {
  const input = document.getElementById('global-search-input');
  const clearBtn = document.getElementById('search-clear-btn');
  const q = (query !== null ? query : (input ? input.value : '')).trim();
  searchQuery = q;
  saveCurrentNavState();
  syncMobileHeaderState();

  if (clearBtn) {
    clearBtn.classList.toggle('is-visible', q.length > 0);
  }

  if (q.length >= 2) {
    resetActiveTabAbortController();
    const loadSeq = ++activeTabLoadSeq;
    const tabAtStart = currentTab;

    // Мгновенный показ совпадений из локального кэша (0 мс задержки) до ответа сервера с поддержкой опечаток и падежей
    const stemRu = (w) => {
      const s = String(w || '').toLowerCase().replace(/ё/g, 'е').trim();
      if (s.length <= 3) return s;
      const st = s.replace(/(?:иями|ями|ами|ого|его|ому|ему|ыми|ими|иях|ием|ией|ию|ия|ие|ии|ью|ей|ой|ый|ий|ая|яя|ое|ее|ые|ам|ям|ах|ях|ом|ем|ов|ев|у|ю|а|я|о|е|и|ы|ь)$/u, '');
      return st.length >= 3 ? st : s.slice(0, 3);
    };
    const qWords = q.toLowerCase().replace(/ё/g, 'е').split(/[^\p{L}\p{N}]+/gu).filter(w => w.length >= 2);
    const instantMatches = typeof searchBaselineCatalog === 'function' ? [...searchBaselineCatalog(q)] : [];
    const qLower = q.toLowerCase().replace(/ё/g, 'е');
    for (const locIt of (rawCatalogItems || [])) {
      const tLow = String(locIt.title || '').toLowerCase().replace(/ё/g, 'е');
      const oLow = String(locIt.original_title || '').toLowerCase().replace(/ё/g, 'е');
      const combined = `${tLow} ${oLow}`;
      if (tLow.includes(qLower) || oLow.includes(qLower) || (qWords.length > 0 && qWords.every(w => combined.includes(stemRu(w))))) {
        instantMatches.push(locIt);
      }
    }
    if (instantMatches.length > 0) {
      rawCatalogItems = deduplicateMediaList(instantMatches);
      rawCatalogItemsTab = tabAtStart;
      totalCatalogPages = 1;
      totalCatalogItems = rawCatalogItems.length;
      renderFilteredCatalog();
    } else {
      rawCatalogItems = [];
      rawCatalogItemsTab = tabAtStart;
      renderSkeletonGrid();
    }
    try {
      let items = [];
      try {
        const res = await fetch(`/api/media/search?q=${encodeURIComponent(q)}&source=${currentSource}`, {
          signal: createTabFetchSignal(6500)
        });
        if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
        if (res.ok) {
          const data = await res.json();
          if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
          items = Array.isArray(data.items) ? data.items : [];
        }
      } catch (fetchErr) {
        if (isAbortError(fetchErr) || loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
      }

      // 1. Поиск по локальному проверенному базовому каталогу только при пустом/офлайн ответе (без фоновой загрузки при онлайн-старте)
      if (items.length === 0 || window.__STORM_BACKEND_ONLINE__ === false) {
        if (!_baselineMod) await loadBaselineCatalogMod();
        if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
        const baselineMatches = typeof searchBaselineCatalog === 'function' ? searchBaselineCatalog(q) : [];
        if (baselineMatches.length > 0) {
          for (const bm of baselineMatches) {
            if (!items.some(it => String(it.id) === String(bm.id) || (it.title && it.title.toLowerCase() === bm.title.toLowerCase()))) {
              items.unshift(bm);
            }
          }
        }
      }

      // 2. Семантический фолбэк поиск только по реальным кинобазам (TMDB / FanFilm4K)
      if (items.length === 0 && q.length >= 3) {
        try {
          const semRes = await fetch(`/api/search/semantic?q=${encodeURIComponent(q)}`, {
            signal: createTabFetchSignal(4500)
          }).then(r => r.ok ? r.json() : { items: [] }).catch(() => ({ items: [] }));
          if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
          if (Array.isArray(semRes?.items) && semRes.items.length > 0) {
            items.push(...semRes.items);
          }
        } catch (semErr) {
          if (isAbortError(semErr) || loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
        }
      }

      // 3. Гарантированный фолбэк для известных отечественных сериалов (Ландыши и др.)
      if (items.length === 0) {
        const lowerQ = q.toLowerCase();
        if (lowerQ.includes('ландыши')) {
          items.push({
            id: 'rutube_landyshi',
            title: 'Ландыши',
            original_title: 'Ландыши. Такая нежная любовь',
            poster: 'https://pic.rtbcdn.ru/video/2025-01-13/bc/9f/bc9fda6d31c72a8002c8999542e877ab.jpg',
            year: '2025-2026',
            rating: 8.5,
            quality: '1080p FHD',
            is4K: false,
            media_type: 'series',
            category: 'Сериал',
            genres: ['Мелодрама', 'Драма', 'Музыка'],
            source: 'rutube',
            rutube_id: '564f31c881b83373bfe0cb26979d44cf',
            owner_id: -195528184,
            video_id: 456244337,
            vk_url: 'https://vkvideo.ru/video-195528184_456244337',
            vk_embed_url: 'https://vk.com/video_ext.php?oid=-195528184&id=456244337&hd=2&autoplay=0&js_api=1&muted=0&mute=0',
            embed_url: 'https://rutube.ru/play/embed/564f31c881b83373bfe0cb26979d44cf?skinColor=00d2ff&autoPlay=0',
            video_url: 'https://rutube.ru/video/564f31c881b83373bfe0cb26979d44cf/',
            total_episodes: 16,
            seasons: 2,
            description: 'Популярная музыкальная мелодрама Wink о Кате Орловой и Лехе Данилине: любовь, распад группы, интриги и борьба за наследство.'
          });
        }
      }

      if (loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
      allSearchResults = deduplicateMediaList(items);
      totalCatalogItems = allSearchResults.length;
      const searchPageSize = 36;
      totalCatalogPages = Math.max(1, Math.ceil(totalCatalogItems / searchPageSize));
      currentPage = 1;
      rawCatalogItems = allSearchResults.slice(0, searchPageSize);
      rawCatalogItemsTab = tabAtStart;
      renderFilteredCatalog();
      if (document.body.classList.contains('tv-mode') && typeof window.stormFocusFirstCatalogCard === 'function') {
        setTimeout(() => window.stormFocusFirstCatalogCard(), 60);
      }
    } catch (err) {
      if (isAbortError(err) || loadSeq !== activeTabLoadSeq || currentTab !== tabAtStart) return;
      const container = document.getElementById('media-render-container');
      if (container) {
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--color-red);">Ошибка поиска: ${escapeHtml(err.message || '')}</div>`;
      }
    }
  } else if (q.length === 0) {
    loadCurrentTab();
  }
}

function initSearch() {
  const input = document.getElementById('global-search-input');
  const clearBtn = document.getElementById('search-clear-btn');
  let debounceTimer;

  if (!input) return;

  // Горячая клавиша / для мгновенной фокусировки поиска (Ctrl+K выделен исключительно под Палитру команд STORM PRISM)
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(debounceTimer);
      executeSearch();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      input.value = '';
      input.blur();
      if (clearBtn) clearBtn.classList.remove('is-visible');
      searchQuery = '';
      executeSearch('');
    }
  });

  // Автоматическое распознавание вставки прямой ссылки на видеопоток (Direct Stream Link)
  input.addEventListener('paste', (e) => {
    const pasted = (e.clipboardData || window.clipboardData)?.getData('text')?.trim() || '';
    if (pasted.startsWith('http://') || pasted.startsWith('https://')) {
      if (pasted.includes('.m3u8') || pasted.includes('.mp4') || pasted.includes('stravers.live') || pasted.includes('fanfilm')) {
        e.preventDefault();
        input.value = pasted;
        showToast('Обнаружена ссылка на видеопоток! Запуск в кинотеатре...', 'success');
        openPlayerModal({ streamUrl: pasted, title: 'Прямой видеопоток' });
      }
    }
  });

  // Визуальный поиск по постеру через Drag & Drop в поле поиска
  const searchBox = document.querySelector('.storm-search-box');
  if (searchBox) {
    searchBox.ondragover = (e) => {
      e.preventDefault();
      searchBox.classList.add('search-drag-over');
    };
    searchBox.ondragleave = () => {
      searchBox.classList.remove('search-drag-over');
    };
    searchBox.ondrop = async (e) => {
      e.preventDefault();
      searchBox.classList.remove('search-drag-over');
      const files = e.dataTransfer?.files;
      if (files && files.length > 0 && files[0].type.startsWith('image/')) {
        showToast('Визуальный поиск по постеру...', 'info');
        const formData = new FormData();
        formData.append('image', files[0]);
        try {
          const res = await fetch('/api/search/visual', { method: 'POST', body: formData });
          const data = await res.json();
          if (data?.matchedQuery) {
            input.value = data.matchedQuery;
            executeSearch(data.matchedQuery);
            showToast(`Найдено по постеру: ${data.matchedQuery}`, 'success');
          } else if (data?.items?.length) {
            rawCatalogItems = deduplicateMediaList(data.items);
            renderFilteredCatalog();
          }
        } catch (err) {
          showToast('Не удалось распознать постер', 'warning');
        }
      }
    };
  }

  input.addEventListener('input', (e) => {
    clearTimeout(debounceTimer);
    const val = e.target.value.trim();

    if (clearBtn) {
      clearBtn.classList.toggle('is-visible', val.length > 0);
    }

    debounceTimer = setTimeout(() => {
      executeSearch(val);
    }, 350);
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.classList.remove('is-visible');
      searchQuery = '';
      executeSearch('');
    });
  }

  initSourceFilterDropdown();
  initFiltersCollapsible();
}

let _userToggledFiltersCollapsible = false;

export function toggleFiltersCollapsible(forceState = null, options = {}) {
  const collapsible = document.getElementById('storm-filters-collapsible');
  const toggleBtn = document.getElementById('storm-filters-toggle-btn') || document.getElementById('toggle-filters-btn');
  if (!collapsible) return;
  if (options && options.fromUser) _userToggledFiltersCollapsible = true;
  const isCollapsed = forceState !== null ? Boolean(forceState) : !collapsible.classList.contains('is-collapsed');
  collapsible.classList.toggle('is-collapsed', isCollapsed);
  if (toggleBtn) {
    toggleBtn.classList.toggle('is-collapsed', isCollapsed);
    toggleBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
    const label = toggleBtn.querySelector('#storm-filters-toggle-label');
    if (label) {
      label.textContent = isCollapsed ? 'Развернуть фильтры' : 'Свернуть фильтры';
    }
  }
  scheduleViewportBudgetCheck();
}

function initFiltersCollapsible() {
  const toggleBtn = document.getElementById('storm-filters-toggle-btn') || document.getElementById('toggle-filters-btn');
  if (toggleBtn) {
    toggleBtn.onclick = () => toggleFiltersCollapsible(null, { fromUser: true });
  }
  // P1-208: Default #storm-filters-collapsible to collapsed on mobile/tablet (<= 1024px)
  const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  if (vw <= 1024) {
    toggleFiltersCollapsible(true);
  }
  window.addEventListener('resize', () => {
    if (_userToggledFiltersCollapsible) return;
    const curW = window.innerWidth || document.documentElement.clientWidth || 1280;
    if (curW <= 1024) {
      toggleFiltersCollapsible(true);
    } else if (!document.body?.classList.contains('tv-mode')) {
      toggleFiltersCollapsible(false);
    }
  }, { passive: true });
  updateFilterBadge();
}

if (typeof window !== 'undefined') {
  window.executeSearch = executeSearch;
  window.stormOnTvModeChanged = () => {
    lastRenderedHomeKey = '';
    const container = document.getElementById('media-render-container');
    if (container) container.dataset.renderedView = '';
    renderFilteredCatalog();
  };
  window.toggleFiltersCollapsible = toggleFiltersCollapsible;
}

// -------------------------------------------------------------
// ПЛАВАЮЩАЯ КНОПКА «НАВЕРХ» С КРУГОВЫМ ПРОГРЕССОМ СТРАНИЦЫ
// -------------------------------------------------------------
function initScrollToTop() {
  const fab = document.getElementById('scroll-to-top-btn');
  const progressFill = document.getElementById('scroll-progress-ring-fill');
  if (!fab) return;

  const circumference = 113.1; // 2 * pi * 18
  let isTicking = false;
  let fabVisible = false;
  let cachedFabW = 0;
  let cachedFabH = 0;
  let lastFabBottom = '';
  let lastDashOffset = '';

  window.addEventListener('resize', () => {
    cachedFabW = 0;
    cachedFabH = 0;
  }, { passive: true });

  function onScroll() {
    if (document.body?.classList.contains('tv-mode')) return;
    if (isTicking) return;
    isTicking = true;
    window.requestAnimationFrame(() => {
      isTicking = false;
      if (document.body?.classList.contains('tv-mode')) return;

      // Batch ALL layout reads BEFORE any DOM class/style writes
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      if (scrollY <= 320) {
        if (fabVisible) {
          fabVisible = false;
          fab.classList.remove('is-visible');
          if (lastFabBottom !== '') {
            lastFabBottom = '';
            fab.style.bottom = '';
          }
        }
        return;
      }

      const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
      const vh = window.innerHeight || document.documentElement.clientHeight || 720;
      const maxScroll = (document.documentElement.scrollHeight || document.body.scrollHeight) - vh;
      if (!cachedFabW || !cachedFabH) {
        cachedFabW = fab.offsetWidth || 48;
        cachedFabH = fab.offsetHeight || 48;
      }

      const pagHost = document.getElementById('storm-pagination-host');
      let nextBottom = '';
      if (pagHost && pagHost.style.display !== 'none') {
        const pr = pagHost.getBoundingClientRect();
        if (pr.height > 0) {
          const fabLeft = vw - 16 - cachedFabW;
          const fabTop = vh - 16 - cachedFabH;
          if (pr.right > fabLeft - 8 && pr.bottom > fabTop - 8 && pr.top < vh) {
            nextBottom = Math.ceil(vh - pr.top + 12) + 'px';
          }
        }
      }

      let nextDash = '';
      if (progressFill && maxScroll > 0) {
        const progress = Math.min(1, Math.max(0, scrollY / maxScroll));
        nextDash = String(Math.round(circumference * (1 - progress) * 10) / 10);
      }

      // Now perform DOM writes only when values changed
      if (!fabVisible) {
        fabVisible = true;
        fab.classList.add('is-visible');
      }
      if (nextBottom !== lastFabBottom) {
        lastFabBottom = nextBottom;
        fab.style.bottom = nextBottom;
      }
      if (progressFill && nextDash !== '' && nextDash !== lastDashOffset) {
        lastDashOffset = nextDash;
        progressFill.style.strokeDashoffset = nextDash;
      }
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });

  fab.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(12); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }
  });
}

// -------------------------------------------------------------
// СТИЛИЗОВАННЫЙ ВЫПАДАЮЩИЙ СПИСОК ИСТОЧНИКОВ С ПОИСКОМ (16 ИСТОЧНИКОВ)
// -------------------------------------------------------------
function initSourceFilterDropdown() {
  const dropdown = document.getElementById('catalog-source-dropdown');
  if (!dropdown) return;

  const trigger = document.getElementById('catalog-source-trigger');
  const triggerBadge = document.getElementById('catalog-source-badge');
  const triggerLabel = document.getElementById('catalog-source-label');
  const menu = document.getElementById('catalog-source-menu');
  const searchInput = document.getElementById('catalog-source-search');
  const listContainer = document.getElementById('catalog-source-list');
  const hiddenSelect = document.getElementById('source-filter-select');

  const sources = [
    { id: 'all', name: 'Все источники', desc: 'Объединенная база релизов' },
    { id: 'lift', name: 'Lift 4K (Без рекламы - Все озвучки)', desc: 'Прямой поток до 4K UHD без рекламы, все студии дубляжа и Smart Skip' },
    { id: 'rutube', name: 'RuTube (Официальный каталог)', desc: 'Лицензионные фильмы, сериалы и шоу в Full HD' },
    { id: 'vkvideo', name: 'VK Видео (Фильмы и дубляж)', desc: 'Студийные переводы, новинки и сериалы' },
    { id: 'fanfilm4k', name: 'FanFilm4K (4K Ultra HD)', desc: 'Фильмы и сериалы в 4K UHD' },
    { id: 'tmdb', name: 'TMDB (Мировое кино)', desc: 'Мировая база кинопроката' },
    { id: 'anixart', name: 'AniXart (Аниме и озвучки)', desc: 'Тысячи тайтлов с сотнями озвучек' },
    { id: 'anilibria', name: 'AniLibria (Аниме Full HD)', desc: 'Официальные студийные потоки' },
    { id: 'shikimori', name: 'Shikimori (База аниме)', desc: 'Каталог и просмотр' },
    { id: 'kodik', name: 'Kodik (Аниме и сериалы)', desc: 'Популярная база с озвучками' },
    { id: 'hdrezka', name: 'HDRezka (Кино и дубляж)', desc: 'Студийные дубляжи' },
    { id: 'collaps', name: 'Collaps (Онлайн-плеер)', desc: 'Мировые премьеры в Full HD' },
    { id: 'alloha', name: 'Alloha TV (Кинотеатр)', desc: 'Стабильные серверные потоки' },
    { id: 'videocdn', name: 'VideoCDN (Премьеры)', desc: 'Новинки кинопроката' },
    { id: 'ashdi', name: 'Ashdi (Мультистриминг)', desc: 'Быстрые потоки и переводы' },
    { id: 'vidsrc', name: 'Vidsrc Cinema (Original)', desc: 'Оригинальный звук и субтитры' },
    { id: 'kinobaza', name: 'Kinobaza (HD)', desc: 'Фильмы и сериалы в HD' },
    { id: 'kinogo', name: 'Kinogo HD (Классика)', desc: 'Большая база популярного кино' },
    { id: 'webtorrent', name: 'P2P WebTorrent (Торренты)', desc: 'Прямой стриминг раздач' },
    { id: 'rutracker', name: 'RuTracker (BDRip и 4K)', desc: 'Качественные P2P раздачи и Remux' },
    { id: 'nnmclub', name: 'NNM-Club (Торрент-клуб)', desc: 'Премьеры фильмов и сериалов' },
    { id: 'rutor', name: 'Rutor (Свободный P2P)', desc: 'Быстрый торрент-стриминг' },
    { id: 'lostfilm', name: 'LostFilm (Студийный дубляж)', desc: 'Культовые зарубежные сериалы' },
    { id: 'redheadsound', name: 'Red Head Sound (RHS)', desc: 'Профессиональный дубляж новинок' },
    { id: 'animevost', name: 'Animevost (Аниме-релизы)', desc: 'Быстрый русский дубляж аниме' }
  ];

  const renderOptions = (query = '') => {
    const q = query.trim().toLowerCase();
    const filtered = sources.filter(s => s.name.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q));
    listContainer.innerHTML = '';

    if (filtered.length === 0) {
      listContainer.innerHTML = '<div style="padding:10px;text-align:center;font-size:12px;color:var(--text-muted);">Источник не найден</div>';
      return;
    }

    filtered.forEach(s => {
      const item = document.createElement('div');
      item.className = `storm-dropdown-item ${currentSource === s.id ? 'is-active' : ''}`;
      item.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <span style="display:inline-flex;align-items:center;flex-shrink:0;">${_sourceIco(s.id, 14)}</span>
          <div style="min-width:0;">
            <div style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s.name}</div>
            <div style="font-size:10px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s.desc}</div>
          </div>
        </div>
      `;
      item.onclick = () => {
        currentSource = s.id;
        if (triggerBadge) triggerBadge.innerHTML = _sourceIco(s.id, 14);
        if (triggerLabel) triggerLabel.textContent = s.name;
        if (hiddenSelect) hiddenSelect.value = s.id;
        dropdown.classList.remove('is-open');
        menu.style.display = 'none';
        updateFilterBadge();

        // Автоматически сворачиваем фильтры при выборе, освобождая место на ТВ, мобильных и ПК
        if (typeof toggleFiltersCollapsible === 'function') {
          toggleFiltersCollapsible(true);
        }

        if (searchQuery && searchQuery.length >= 2) {
          executeSearch(searchQuery);
        } else {
          loadCurrentTab();
        }
      };
      listContainer.appendChild(item);
    });
  };

  trigger.onclick = (e) => {
    e.stopPropagation();
    const isOpen = dropdown.classList.contains('is-open');
    document.querySelectorAll('.storm-custom-dropdown.is-open').forEach(dd => dd.classList.remove('is-open'));
    document.querySelectorAll('.storm-dropdown-menu').forEach(m => m.style.display = 'none');

    if (!isOpen) {
      dropdown.classList.add('is-open');
      menu.style.display = 'block';
      if (searchInput) {
        searchInput.value = '';
        renderOptions('');
        setTimeout(() => searchInput.focus(), 50);
      }
    }
  };

  if (searchInput) {
    searchInput.oninput = (e) => {
      renderOptions(e.target.value);
    };
    searchInput.onclick = (e) => e.stopPropagation();
  }

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target)) {
      dropdown.classList.remove('is-open');
      menu.style.display = 'none';
    }
  });

  renderOptions('');
}

// -------------------------------------------------------------
// КАРУСЕЛЬ И ВЫПАДАЮЩИЕ ФИЛЬТРЫ (ЖАНРЫ, ГОДА, РЕЙТИНГ, СОРТИРОВКА)
// -------------------------------------------------------------
function setupFilterDropdown({ dropdownId, triggerId, labelId, menuId, searchId, listId, items, getActiveVal, onSelect }) {
  const dropdown = document.getElementById(dropdownId);
  const trigger = document.getElementById(triggerId);
  const label = document.getElementById(labelId);
  const menu = document.getElementById(menuId);
  const search = searchId ? document.getElementById(searchId) : null;
  const list = document.getElementById(listId);

  if (!dropdown || !trigger || !menu || !list) return;

  const renderOptions = (query = '') => {
    const q = query.trim().toLowerCase();
    const filtered = items.filter(it => it.name.toLowerCase().includes(q));
    list.innerHTML = '';

    if (filtered.length === 0) {
      list.innerHTML = '<div style="padding:10px;text-align:center;font-size:12px;color:var(--text-muted);">Ничего не найдено</div>';
      return;
    }

    filtered.forEach(it => {
      const el = document.createElement('div');
      const isActive = String(getActiveVal()) === String(it.id);
      el.className = `storm-dropdown-item ${isActive ? 'is-active' : ''}`;
      el.dataset.value = it.id;
      el.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;width:100%;">
          ${it.icon ? `<span style="display:inline-flex;align-items:center;flex-shrink:0;">${it.icon}</span>` : ''}
          <span style="font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${it.name}</span>
        </div>
      `;
      el.onclick = (e) => {
        e.stopPropagation();
        if (label) label.textContent = it.name;
        list.querySelectorAll('.storm-dropdown-item').forEach(child => {
          child.classList.toggle('is-active', child.dataset.value === String(it.id));
        });
        dropdown.classList.remove('is-open');
        menu.style.display = 'none';
        onSelect(it.id);

        // Автоматически сворачиваем фильтры при выборе, освобождая место на ТВ, мобильных и ПК
        if (typeof toggleFiltersCollapsible === 'function') {
          toggleFiltersCollapsible(true);
        }
      };
      list.appendChild(el);
    });
  };

  trigger.onclick = (e) => {
    e.stopPropagation();
    const isOpen = dropdown.classList.contains('is-open');
    document.querySelectorAll('.storm-custom-dropdown.is-open').forEach(dd => {
      if (dd !== dropdown) dd.classList.remove('is-open');
    });
    document.querySelectorAll('.storm-dropdown-menu').forEach(m => {
      if (m !== menu) m.style.display = 'none';
    });

    if (!isOpen) {
      dropdown.classList.add('is-open');
      menu.style.display = 'block';
      if (search) {
        search.value = '';
        renderOptions('');
        setTimeout(() => search.focus(), 50);
      } else {
        renderOptions('');
      }
    } else {
      dropdown.classList.remove('is-open');
      menu.style.display = 'none';
    }
  };

  if (search) {
    search.oninput = (e) => renderOptions(e.target.value);
    search.onclick = (e) => e.stopPropagation();
  }

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target)) {
      dropdown.classList.remove('is-open');
      menu.style.display = 'none';
    }
  });

  renderOptions('');
}

export function initFilterDropdowns() {
  // 1. Жанры
  setupFilterDropdown({
    dropdownId: 'filter-genre-dropdown',
    triggerId: 'filter-genre-trigger',
    labelId: 'filter-genre-label',
    menuId: 'filter-genre-menu',
    searchId: 'filter-genre-search',
    listId: 'filter-genre-list',
    items: ALL_CATALOG_GENRES,
    getActiveVal: () => currentGenre,
    onSelect: (id) => {
      currentGenre = id;
      currentPage = 1;
      syncDesktopFilterLabels();
      loadCurrentTab();
    }
  });

  // 1.5. Страна производства
  setupFilterDropdown({
    dropdownId: 'filter-country-dropdown',
    triggerId: 'filter-country-trigger',
    labelId: 'filter-country-label',
    menuId: 'filter-country-menu',
    listId: 'filter-country-list',
    items: ALL_CATALOG_COUNTRIES,
    getActiveVal: () => currentCountry,
    onSelect: (id) => {
      currentCountry = id;
      currentPage = 1;
      syncDesktopFilterLabels();
      loadCurrentTab();
    }
  });

  // 2. Года
  const years = [
    { id: 'all', name: 'Все года', icon: _ico('calendar', 14) },
    { id: '2026', name: '2026 год', icon: _ico('sparkle', 14) },
    { id: '2025', name: '2025 год', icon: _ico('sparkle', 14) },
    { id: '2024', name: '2024 год', icon: _ico('sparkle', 14) },
    { id: '2023', name: '2023 год', icon: _ico('calendar', 14) },
    { id: '2022', name: '2022 год', icon: _ico('calendar', 14) },
    { id: '2021', name: '2021 год', icon: _ico('calendar', 14) },
    { id: '2020', name: '2020 год', icon: _ico('calendar', 14) },
    { id: '2015-2019', name: '2015 - 2019', icon: _ico('clock', 14) },
    { id: '2010-2014', name: '2010 - 2014', icon: _ico('clock', 14) },
    { id: '2000-2009', name: '2000 - 2009', icon: _ico('clock', 14) },
    { id: '1990-1999', name: '1990 - 1999', icon: _ico('clock', 14) },
    { id: '1980-1989', name: '1980 - 1989', icon: _ico('clock', 14) },
    { id: '1980_down', name: 'До 1980 года', icon: _ico('book', 14) }
  ];

  setupFilterDropdown({
    dropdownId: 'filter-year-dropdown',
    triggerId: 'filter-year-trigger',
    labelId: 'filter-year-label',
    menuId: 'filter-year-menu',
    listId: 'filter-year-list',
    items: years,
    getActiveVal: () => currentYear,
    onSelect: (id) => {
      currentYear = id;
      currentPage = 1;
      syncDesktopFilterLabels();
      loadCurrentTab();
    }
  });

  // 3. Рейтинг
  const ratings = [
    { id: '0', name: 'Любой рейтинг', icon: _ico('globe', 14) },
    { id: '9.0', name: '★ 9.0+ Шедевры', icon: _ico('trophy', 14) },
    { id: '8.5', name: '★ 8.5+ Выдающиеся', icon: _ico('gem', 14) },
    { id: '8.0', name: '★ 8.0+ Отличные', icon: _ico('star', 14) },
    { id: '7.5', name: '★ 7.5+ Очень хорошие', icon: _ico('sparkle', 14) },
    { id: '7.0', name: '★ 7.0+ Хорошие', icon: _ico('thumbs-up', 14) },
    { id: '6.5', name: '★ 6.5+ Достойные', icon: _ico('thumbs-up', 14) },
    { id: '6.0', name: '★ 6.0+ Средние', icon: _ico('star', 14) },
    { id: '5.5', name: '★ 5.5+ Приемлемые', icon: _ico('star', 14) },
    { id: '5.0', name: '★ 5.0+ На любителя', icon: _ico('star', 14) }
  ];

  setupFilterDropdown({
    dropdownId: 'filter-rating-dropdown',
    triggerId: 'filter-rating-trigger',
    labelId: 'filter-rating-label',
    menuId: 'filter-rating-menu',
    listId: 'filter-rating-list',
    items: ratings,
    getActiveVal: () => currentRating,
    onSelect: (id) => {
      currentRating = parseFloat(id) || 0;
      currentPage = 1;
      syncDesktopFilterLabels();
      loadCurrentTab();
    }
  });

  // 3.5. Статус просмотра
  const statuses = [
    { id: 'all', name: 'Все статусы', icon: _ico('tag', 14) },
    { id: 'watching', name: 'Смотрю', icon: getStatusIconSvg('watching', { size: 14 }) },
    { id: 'favorite', name: 'Любимое', icon: getStatusIconSvg('favorite', { size: 14 }) },
    { id: 'planned', name: 'В планах', icon: getStatusIconSvg('planned', { size: 14 }) },
    { id: 'completed', name: 'Просмотрено', icon: getStatusIconSvg('completed', { size: 14 }) },
    { id: 'on_hold', name: 'Отложено', icon: getStatusIconSvg('on_hold', { size: 14 }) },
    { id: 'dropped', name: 'Заброшено', icon: getStatusIconSvg('dropped', { size: 14 }) },
    { id: 'wont_watch', name: 'Не буду смотреть', icon: getStatusIconSvg('wont_watch', { size: 14 }) }
  ];

  setupFilterDropdown({
    dropdownId: 'filter-status-dropdown',
    triggerId: 'filter-status-trigger',
    labelId: 'filter-status-label',
    menuId: 'filter-status-menu',
    listId: 'filter-status-list',
    items: statuses,
    getActiveVal: () => currentStatusFilter,
    onSelect: (id) => {
      currentStatusFilter = id;
      currentPage = 1;
      syncDesktopFilterLabels();
      loadCurrentTab();
    }
  });

  // 4. Сортировка
  const sortOptions = [
    { id: 'newest', name: 'По дате', icon: _ico('calendar', 14) },
    { id: 'popular', name: 'По популярности', icon: _ico('bolt', 14) },
    { id: 'rating', name: 'По рейтингу', icon: _ico('star', 14) },
    { id: 'title', name: 'По названию (А-Я)', icon: _ico('list-ordered', 14) }
  ];

  setupFilterDropdown({
    dropdownId: 'filter-sort-dropdown',
    triggerId: 'filter-sort-trigger',
    labelId: 'filter-sort-label',
    menuId: 'filter-sort-menu',
    listId: 'filter-sort-list',
    items: sortOptions,
    getActiveVal: () => currentSort,
    onSelect: (id) => {
      currentSort = id;
      currentPage = 1;
      syncDesktopFilterLabels();
      loadCurrentTab();
    }
  });

  // Кнопка сброса фильтров
  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) {
    resetBtn.onclick = () => resetAllFilters();
  }
}

export function resetAllFilters(options = {}) {
  const prevSource = currentSource;
  const prevCountry = currentCountry;
  currentGenre = 'all';
  currentCountry = 'all';
  currentYear = 'all';
  currentRating = 0;
  currentStatusFilter = 'all';
  currentSort = 'newest';
  currentSource = 'all';
  currentFilterSheetGenre = 'all';
  currentFilterSheetCountry = 'all';
  currentFilterSheetYear = 'all';
  currentFilterSheetRating = 0;
  currentFilterSheetSort = 'newest';
  currentFilterSheetSource = 'all';

  const genreLabel = document.getElementById('filter-genre-label');
  if (genreLabel) genreLabel.textContent = 'Все жанры';

  const countryLabel = document.getElementById('filter-country-label');
  if (countryLabel) countryLabel.textContent = 'Все страны';

  const yearLabel = document.getElementById('filter-year-label');
  if (yearLabel) yearLabel.textContent = 'Все года';

  const ratingLabel = document.getElementById('filter-rating-label');
  if (ratingLabel) ratingLabel.textContent = 'Любой рейтинг';

  const statusLabel = document.getElementById('filter-status-label');
  if (statusLabel) statusLabel.textContent = 'Все статусы';

  const sortLabel = document.getElementById('filter-sort-label');
  if (sortLabel) sortLabel.textContent = 'По дате';

  const sourceTriggerBadge = document.getElementById('catalog-source-badge');
  const sourceTriggerLabel = document.getElementById('catalog-source-label');
  if (sourceTriggerBadge) sourceTriggerBadge.innerHTML = _sourceIco('all', 14);
  if (sourceTriggerLabel) sourceTriggerLabel.textContent = 'Все источники';

  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) resetBtn.style.display = 'none';

  document.querySelectorAll('#filter-genre-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === 'all');
  });
  document.querySelectorAll('#filter-country-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === 'all');
  });
  document.querySelectorAll('#filter-year-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === 'all');
  });
  document.querySelectorAll('#filter-rating-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === '0');
  });
  document.querySelectorAll('#filter-status-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === 'all');
  });
  document.querySelectorAll('#filter-sort-list .storm-dropdown-item').forEach(el => {
    el.classList.toggle('is-active', el.dataset.value === 'newest');
  });

  only4KQuickFilter = false;
  inPageQuickQuery = '';
  currentPage = 1;
  updateFilterBadge();
  if (!options?.skipReload) {
    loadCurrentTab();
  }
}

export function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBookmarksSubNav(counts) {
  const container = document.getElementById('bookmarks-subnav-container');
  if (!container) return;

  if (currentTab !== 'bookmarks') {
    container.style.display = 'none';
    container.innerHTML = '';
    return;
  }

  container.style.display = 'flex';

  const subTabs = [
    { id: 'all', icon: _ico('star', 14), label: t('bookmarks_subtab_all') || 'Все', count: counts.all || 0 },
    { id: 'watching', icon: getStatusIconSvg('watching', { size: 14, animated: false }), label: t('bookmarks_subtab_watching') || 'Смотрю', count: counts.watching || 0 },
    { id: 'favorite', icon: getStatusIconSvg('favorite', { size: 14, animated: false }), label: t('bookmarks_subtab_favorite') || 'Любимое', count: counts.favorite || 0 },
    { id: 'plan', icon: getStatusIconSvg('planned', { size: 14, animated: false }), label: t('bookmarks_subtab_plan') || 'В планах', count: counts.plan || 0 },
    { id: 'completed', icon: getStatusIconSvg('completed', { size: 14, animated: false }), label: t('bookmarks_subtab_completed') || 'Просмотрено', count: counts.completed || 0 },
    { id: 'hold', icon: getStatusIconSvg('on_hold', { size: 14, animated: false }), label: t('bookmarks_subtab_hold') || 'Отложено', count: counts.hold || 0 },
    { id: 'dropped', icon: getStatusIconSvg('dropped', { size: 14, animated: false }), label: t('bookmarks_subtab_dropped') || 'Заброшено', count: counts.dropped || 0 },
    { id: 'wont_watch', icon: getStatusIconSvg('wont_watch', { size: 14, animated: false }), label: t('bookmarks_subtab_wont_watch') || 'Не буду смотреть', count: counts.wont_watch || 0 },
    { id: 'lists', icon: _ico('folder', 14), label: t('bookmarks_subtab_lists') || 'Мои коллекции', count: counts.lists || 0 }
  ];

  container.innerHTML = subTabs.map(st => `
    <button type="button" class="bookmarks-subnav-chip storm-focusable ${currentBookmarkSubTab === st.id ? 'active' : ''}" data-subtab="${st.id}">
      <span class="chip-label" style="display:inline-flex;align-items:center;gap:6px;">${st.icon} <span>${st.label}</span></span>
      <span class="chip-count">${st.count}</span>
    </button>
  `).join('');

  container.querySelectorAll('.bookmarks-subnav-chip').forEach(btn => {
    btn.onclick = () => {
      const subtab = btn.dataset.subtab;
      if (currentBookmarkSubTab === subtab && !activeViewingCustomList) return;
      currentBookmarkSubTab = subtab;
      activeViewingCustomList = null;
      saveCurrentNavState();
      if (subtab === 'history') {
        switchTab('history');
        return;
      }
      renderFilteredCatalog();
      requestAnimationFrame(() => scrollActiveStripItemIntoView(container));
    };
  });
  requestAnimationFrame(() => scrollActiveStripItemIntoView(container));
}

function renderCustomListsGrid(lists) {
  const container = document.getElementById('media-render-container');
  if (!container) return;

  hideHeroShowcase();
  hideCardHoverPreview();
  renderCatalogPagination(0);

  const listsHtml = (lists || []).map(list => {
    const count = list.items_count || (Array.isArray(list.items) ? list.items.length : 0);
    const previews = Array.isArray(list.previews) ? list.previews : [];

    let collageHtml = '';
    if (previews.length > 0) {
      collageHtml = `
        <div class="custom-list-collage">
          ${previews.slice(0, 4).map(p => `
            <img src="${getSafePosterUrl(p.poster_url, p.title)}" alt="${escapeHtml(p.title || '')}" loading="lazy" onerror="this.onerror=null; this.removeAttribute('srcset'); this.src='assets/favicon.svg';">
          `).join('')}
          ${Array(Math.max(0, 4 - previews.length)).fill(0).map(() => `
            <div style="background: rgba(255,255,255,0.03); display: flex; align-items: center; justify-content: center; color: var(--text-muted);">${_ico('film', 22)}</div>
          `).join('')}
        </div>
      `;
    } else {
      collageHtml = `
        <div class="custom-list-collage empty-collage">
          <div style="text-align: center;">
            <div style="display: inline-flex; margin-bottom: 4px;">${_ico('folder', 32)}</div>
            <span style="display: block; font-size: 12px; color: var(--text-muted);">${t('custom_list_empty') || 'Коллекция пуста'}</span>
          </div>
        </div>
      `;
    }

    return `
      <div class="custom-list-card storm-focusable" data-list-id="${list.id}" tabindex="0" role="button" aria-label="${escapeHtml(list.title)}">
        <div style="position: relative;">
          ${collageHtml}
          <div class="custom-list-badge storm-badge">
            ${count} ${t('media_items') || 'фильмов'}
          </div>
        </div>
        <div class="custom-list-content">
          <h3 class="custom-list-title">${escapeHtml(list.title)}</h3>
          ${list.description ? `<p class="custom-list-desc">${escapeHtml(list.description)}</p>` : `<p class="custom-list-desc" style="opacity: 0.5;">Персональная коллекция</p>`}
          <div class="custom-list-actions">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm open-list-btn" data-list-id="${list.id}">
              Открыть
            </button>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm delete-list-btn" data-list-id="${list.id}" title="Удалить" aria-label="Удалить">
              ${_ico('trash', 15)}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const createCardHtml = `
    <div class="custom-list-card custom-list-create-card storm-focusable" id="create-new-custom-list-card" tabindex="0" role="button">
      <div style="font-size: 36px; margin-bottom: 8px; color: var(--accent);">＋</div>
      <h3 style="margin: 0 0 6px; font-size: 16px; color: var(--text-main); font-weight: 700;">${t('custom_list_create_title') || 'Создать коллекцию'}</h3>
      <p style="margin: 0; font-size: 12px; color: var(--text-muted);">Соберите свою подборку фильмов или сериалов</p>
    </div>
  `;

  container.innerHTML = `
    <div class="custom-lists-grid" style="grid-column: 1 / -1;">
      ${createCardHtml}
      ${listsHtml}
    </div>
  `;

  bindCustomListsEvents();
}

function bindCustomListsEvents() {
  const createCard = document.getElementById('create-new-custom-list-card');
  if (createCard) {
    createCard.onclick = () => openCreateCustomListModal();
  }

  document.querySelectorAll('.custom-list-card[data-list-id]').forEach(card => {
    const rawId = card.dataset.listId;
    const listId = /^\d+$/.test(String(rawId || '')) ? Number(rawId) : String(rawId || '');
    card.onclick = async (e) => {
      if (e.target.closest('.delete-list-btn')) return;
      const details = await fetchCustomListDetails(listId);
      if (details) {
        activeViewingCustomList = details;
        renderFilteredCatalog();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    const delBtn = card.querySelector('.delete-list-btn');
    if (delBtn) {
      delBtn.onclick = async (e) => {
        e.stopPropagation();
        const list = cachedCustomLists.find(l => String(l.id) === String(listId));
        const title = list ? list.title : 'Коллекция';
        if (await (window.StormDialog?.confirm ? window.StormDialog.confirm(`Удалить коллекцию «${title}»?`) : Promise.resolve(false))) {
          await deleteCustomListApi(listId);
          cachedCustomLists = cachedCustomLists.filter(l => String(l.id) !== String(listId));
          renderFilteredCatalog();
        }
      };
    }
  });
}

function renderCustomListDetailView(listData) {
  const container = document.getElementById('media-render-container');
  if (!container) return;

  hideHeroShowcase();
  hideCardHoverPreview();

  const items = (listData.items || []).map(it => ({
    id: it.media_id || it.id,
    media_id: it.media_id || it.id,
    source: it.source || 'all',
    title: it.title,
    original_title: it.original_title || '',
    poster: getSafePosterUrl(it.poster_url || it.poster, it.title, it.original_title || '', { type: it.media_type, year: it.year }),
    media_type: it.media_type || 'movie',
    year: it.year || '',
    rating: it.rating || ''
  }));

  if (items.length === 0) {
    renderCatalogPagination(0);
    container.innerHTML = `
      <div class="custom-list-header-banner" style="grid-column: 1 / -1;">
        <div style="display: flex; align-items: center; gap: 14px;">
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm storm-focusable" id="back-to-custom-lists-btn">
            ← ${t('custom_list_back') || 'Ко всем коллекциям'}
          </button>
          <div>
            <h2 class="custom-list-header-title" style="margin: 0; display: flex; align-items: center; gap: 10px;">
              <span style="display:inline-flex;align-items:center;gap:8px;">${_ico('folder', 20)} <span>${escapeHtml(listData.title || '')}</span></span>
              <span class="storm-badge" style="font-size: 13px; font-weight: 700; background: rgba(0, 210, 255, 0.15); border-color: var(--accent); color: var(--accent);">
                0 ${t('media_items') || 'фильмов'}
              </span>
            </h2>
            ${listData.description ? `<p style="margin: 4px 0 0; font-size: 13px; color: var(--text-muted);">${escapeHtml(listData.description)}</p>` : ''}
          </div>
        </div>
        <div style="display: flex; gap: 8px;">
          <button type="button" class="storm-btn storm-btn-danger storm-btn-sm storm-focusable" id="delete-current-custom-list-btn" title="Удалить коллекцию" aria-label="Удалить коллекцию">
            ${_ico('trash', 15)}
          </button>
        </div>
      </div>
      <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--text-muted);">
        <div style="display: inline-flex; margin-bottom: 12px;">${_ico('folder-open', 40)}</div>
        <h3>${t('custom_list_empty') || 'В этой коллекции пока нет фильмов'}</h3>
        <p>Добавляйте фильмы и сериалы в эту коллекцию через меню «⋮» на любой карточке.</p>
      </div>
    `;
    const backBtn = document.getElementById('back-to-custom-lists-btn');
    if (backBtn) backBtn.onclick = () => { activeViewingCustomList = null; renderFilteredCatalog(); };
    const delBtn = document.getElementById('delete-current-custom-list-btn');
    if (delBtn) delBtn.onclick = async () => {
      if (await (window.StormDialog?.confirm ? window.StormDialog.confirm(`Удалить коллекцию «${listData.title}»?`) : Promise.resolve(false))) {
        await deleteCustomListApi(listData.id);
        cachedCustomLists = cachedCustomLists.filter(l => String(l.id) !== String(listData.id));
        activeViewingCustomList = null;
        renderFilteredCatalog();
      }
    };
    return;
  }

  renderMediaItems(items);

  // Добавляем кнопку «Убрать из списка» на каждую карточку/строку внутри коллекции
  const handleRemoveFromCurrentList = async (itemToRemove) => {
    if (!itemToRemove) return;
    await removeItemFromCollection(listData.id, itemToRemove.id, itemToRemove.source || '');
    listData.items = (listData.items || []).filter(x => String(x.media_id || x.id) !== String(itemToRemove.id));
    listData.items_count = listData.items.length;
    cachedCustomLists = cachedCustomLists.map(l =>
      String(l.id) === String(listData.id)
        ? { ...l, items: listData.items, items_count: listData.items.length }
        : l
    );
    activeViewingCustomList = listData;
    renderCustomListDetailView(listData);
  };

  container.querySelectorAll('.media-card, .media-compact-row, .media-detailed-card, tbody tr').forEach((node) => {
    const itemRef = node._mediaItem;
    if (!itemRef) return;
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'storm-btn storm-btn-danger storm-btn-xs custom-list-remove-item-btn';
    rmBtn.innerHTML = `${_ico('trash', 12)} <span>Убрать из списка</span>`;
    rmBtn.title = 'Убрать из списка';
    rmBtn.setAttribute('aria-label', 'Убрать из списка');
    rmBtn.style.marginTop = '6px';
    rmBtn.style.width = node.classList.contains('media-card') ? '100%' : 'auto';
    rmBtn.style.display = 'inline-flex';
    rmBtn.style.alignItems = 'center';
    rmBtn.style.justifyContent = 'center';
    rmBtn.style.gap = '5px';
    rmBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      handleRemoveFromCurrentList(itemRef);
    };
    if (node.classList.contains('media-card')) {
      const content = node.querySelector('.media-card-content');
      if (content) content.appendChild(rmBtn);
    } else if (node.classList.contains('media-compact-row')) {
      rmBtn.style.marginTop = '0';
      node.appendChild(rmBtn);
    } else if (node.classList.contains('media-detailed-card')) {
      const footerActions = node.querySelector('.media-detailed-footer > div');
      rmBtn.style.marginTop = '0';
      if (footerActions) footerActions.appendChild(rmBtn);
    } else if (node.tagName === 'TR') {
      const actionsWrap = node.querySelector('.media-table-actions');
      rmBtn.style.marginTop = '0';
      if (actionsWrap) actionsWrap.appendChild(rmBtn);
    }
  });

  const banner = document.createElement('div');
  banner.className = 'custom-list-header-banner';
  banner.style.gridColumn = '1 / -1';
  banner.innerHTML = `
    <div style="display: flex; align-items: center; gap: 14px;">
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm storm-focusable" id="back-to-custom-lists-btn">
        ← ${t('custom_list_back') || 'Ко всем коллекциям'}
      </button>
      <div>
        <h2 class="custom-list-header-title" style="margin: 0; display: flex; align-items: center; gap: 10px;">
          <span style="display:inline-flex;align-items:center;gap:8px;">${_ico('folder', 20)} <span>${escapeHtml(listData.title || '')}</span></span>
          <span class="storm-badge" style="font-size: 13px; font-weight: 700; background: rgba(0, 210, 255, 0.15); border-color: var(--accent); color: var(--accent);">
            ${items.length} ${t('media_items') || 'фильмов'}
          </span>
        </h2>
        ${listData.description ? `<p style="margin: 4px 0 0; font-size: 13px; color: var(--text-muted);">${escapeHtml(listData.description)}</p>` : ''}
      </div>
    </div>
    <div style="display: flex; gap: 8px;">
      <button type="button" class="storm-btn storm-btn-danger storm-btn-sm storm-focusable" id="delete-current-custom-list-btn" title="Удалить коллекцию" aria-label="Удалить коллекцию">
        ${_ico('trash', 15)}
      </button>
    </div>
  `;
  container.insertBefore(banner, container.firstChild);

  const backBtn = document.getElementById('back-to-custom-lists-btn');
  if (backBtn) backBtn.onclick = () => { activeViewingCustomList = null; renderFilteredCatalog(); };
  const delBtn = document.getElementById('delete-current-custom-list-btn');
  if (delBtn) delBtn.onclick = async () => {
    if (await (window.StormDialog?.confirm ? window.StormDialog.confirm(`Удалить коллекцию «${listData.title}»?`) : Promise.resolve(false))) {
      await deleteCustomListApi(listData.id);
      cachedCustomLists = cachedCustomLists.filter(l => String(l.id) !== String(listData.id));
      activeViewingCustomList = null;
      renderFilteredCatalog();
    }
  };
}

export function openCreateCustomListModal() {
  let modal = document.getElementById('storm-create-list-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'storm-create-list-modal';
    modal.className = 'storm-modal-backdrop';
    modal.innerHTML = `
      <div class="storm-exit-modal-card" role="dialog" aria-modal="true">
        <div class="storm-exit-modal-icon">${_ico('folder', 28)}</div>
        <div class="storm-exit-modal-title">${t('custom_list_create_title') || 'Новая коллекция'}</div>
        <div style="display: flex; flex-direction: column; gap: 12px; margin: 16px 0; text-align: left;">
          <div>
            <label style="display: block; font-size: 12px; font-weight: 700; color: var(--text-muted); margin-bottom: 6px;">
              ${t('custom_list_title') || 'Название коллекции'} *
            </label>
            <input type="text" id="create-list-input-title" class="storm-input" placeholder="Например: Любимые фильмы в 4K" maxlength="100" style="width: 100%;">
          </div>
          <div>
            <label style="display: block; font-size: 12px; font-weight: 700; color: var(--text-muted); margin-bottom: 6px;">
              ${t('custom_list_desc') || 'Описание'}
            </label>
            <textarea id="create-list-input-desc" class="storm-input" placeholder="Краткое описание коллекции..." rows="2" maxlength="250" style="width: 100%; resize: none;"></textarea>
          </div>
        </div>
        <div class="storm-exit-modal-actions">
          <button type="button" class="storm-exit-btn-cancel" id="create-list-btn-cancel">${t('btn_cancel') || 'Отмена'}</button>
          <button type="button" class="storm-exit-btn-confirm" id="create-list-btn-confirm">${t('btn_create') || 'Создать'}</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('is-open');
    });

    const cancelBtn = modal.querySelector('#create-list-btn-cancel');
    if (cancelBtn) cancelBtn.onclick = () => modal.classList.remove('is-open');

    const confirmBtn = modal.querySelector('#create-list-btn-confirm');
    if (confirmBtn) {
      confirmBtn.onclick = async () => {
        const titleInput = modal.querySelector('#create-list-input-title');
        const descInput = modal.querySelector('#create-list-input-desc');
        const title = (titleInput?.value || '').trim();
        const desc = (descInput?.value || '').trim();
        if (!title) {
          showToast('Введите название коллекции', 'warning');
          return;
        }
        const created = await createCustomCollection(title, desc);
        if (created) {
          modal.classList.remove('is-open');
          if (titleInput) titleInput.value = '';
          if (descInput) descInput.value = '';
          const updatedLists = await fetchCustomLists().catch(() => []);
          cachedCustomLists = Array.isArray(updatedLists) ? updatedLists : [];
          currentBookmarkSubTab = 'lists';
          activeViewingCustomList = null;
          renderFilteredCatalog();
        }
      };
    }
  }

  const titleInput = modal.querySelector('#create-list-input-title');
  if (titleInput) titleInput.value = '';
  const descInput = modal.querySelector('#create-list-input-desc');
  if (descInput) descInput.value = '';
  modal.classList.add('is-open');
  setTimeout(() => titleInput?.focus(), 50);
}

if (typeof window !== 'undefined') {
  window.openCreateCustomListModal = openCreateCustomListModal;
}

export function renderFilteredCatalog() {
  const isSearching = Boolean(searchQuery && searchQuery.trim().length >= 2);
  const isFiltered = (!isSearching && (currentGenre !== 'all' || currentCountry !== 'all' || currentYear !== 'all' || currentRating > 0 || currentStatusFilter !== 'all')) || currentSort !== 'newest';
  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) {
    resetBtn.style.display = isFiltered ? 'inline-flex' : 'none';
  }
  updateFilterBadge();

  if (isFiltered && document.body.classList.contains('tv-mode')) {
    toggleFiltersCollapsible(true);
  }

  let items = [...rawCatalogItems];
  items.forEach(it => {
    const st = resolveMediaUserStatus(it);
    if (st) it.user_status = st;
  });

  if (currentTab === 'bookmarks') {
    const isFav = it => it.user_status === 'favorite' || it.status === 'favorite' || it.is_favorite === 1 || it.is_favorite === true || it.isFavorite === true;
    const isWontWatch = it => {
      const s = String(it.user_status || it.status || it.bookmark_status || '').toLowerCase().replace(/-/g, '_');
      return s === 'wont_watch' || s === 'wontwatch' || s === 'abandoned';
    };
    const isHold = it => {
      const s = String(it.user_status || it.status || it.bookmark_status || '').toLowerCase().replace(/-/g, '_');
      return s === 'hold' || s === 'on_hold';
    };
    const isPlan = it => {
      const s = String(it.user_status || it.status || it.bookmark_status || '').toLowerCase().replace(/-/g, '_');
      return s === 'plan' || s === 'planned';
    };
    const isCompleted = it => {
      const s = String(it.user_status || it.status || it.bookmark_status || '').toLowerCase().replace(/-/g, '_');
      return s === 'completed' || s === 'watched';
    };
    const isDropped = it => {
      const s = String(it.user_status || it.status || it.bookmark_status || '').toLowerCase().replace(/-/g, '_');
      return s === 'dropped';
    };
    const isWatching = it => {
      const s = String(it.user_status || it.status || it.bookmark_status || '').toLowerCase().replace(/-/g, '_');
      return s === 'watching';
    };

    const counts = {
      all: rawCatalogItems.length,
      watching: rawCatalogItems.filter(isWatching).length,
      favorite: rawCatalogItems.filter(isFav).length,
      plan: rawCatalogItems.filter(isPlan).length,
      completed: rawCatalogItems.filter(isCompleted).length,
      hold: rawCatalogItems.filter(isHold).length,
      dropped: rawCatalogItems.filter(isDropped).length,
      wont_watch: rawCatalogItems.filter(isWontWatch).length,
      history: getFullWatchHistoryList().length,
      lists: cachedCustomLists.length
    };
    renderBookmarksSubNav(counts);

    if (currentBookmarkSubTab === 'lists') {
      const qBar = document.getElementById('storm-quick-catalog-bar');
      if (qBar) {
        qBar.style.display = 'none';
        qBar.innerHTML = '';
      }
      if (activeViewingCustomList) {
        renderCustomListDetailView(activeViewingCustomList);
        return;
      } else {
        renderCustomListsGrid(cachedCustomLists);
        return;
      }
    }

    if (currentBookmarkSubTab !== 'all') {
      if (currentBookmarkSubTab === 'plan') {
        items = items.filter(isPlan);
      } else if (currentBookmarkSubTab === 'hold') {
        items = items.filter(isHold);
      } else if (currentBookmarkSubTab === 'favorite') {
        items = items.filter(isFav);
      } else if (currentBookmarkSubTab === 'completed') {
        items = items.filter(isCompleted);
      } else if (currentBookmarkSubTab === 'dropped') {
        items = items.filter(isDropped);
      } else if (currentBookmarkSubTab === 'watching') {
        items = items.filter(isWatching);
      } else if (currentBookmarkSubTab === 'wont_watch' || currentBookmarkSubTab === 'wontwatch') {
        items = items.filter(isWontWatch);
      } else {
        items = items.filter(it => it.user_status === currentBookmarkSubTab);
      }
    }
  } else {
    const bSubnav = document.getElementById('bookmarks-subnav-container');
    if (bSubnav) {
      bSubnav.style.display = 'none';
      bSubnav.innerHTML = '';
    }
  }
  if (currentPage > 1) {
    items = filterPageDuplicates(items, currentTab === 'home' ? 'popular' : currentTab, currentPage);
  }

  // Строгий клиентский белый список типов медиа по вкладкам (исключает вспышку чужой категории)
  const TAB_MEDIA_TYPE_WHITELIST = {
    movies: ['movie', 'movies'],
    series: ['series', 'tv', 'serial'],
    cartoons: ['cartoon', 'cartoons'],
    'cartoon-series': ['cartoon-series', 'cartoon_series'],
    'anime-movies': ['anime-movie', 'anime-movies'],
    'anime-series': ['anime-series', 'anime'],
    shows: ['show', 'shows', 'tvshow']
  };
  if (!isSearching && TAB_MEDIA_TYPE_WHITELIST[currentTab]) {
    const allowedTypes = TAB_MEDIA_TYPE_WHITELIST[currentTab];
    items = items.filter(item => {
      if (!item) return false;
      const mType = String(
        item.media_type ||
        (typeof detectClientMediaType === 'function' ? detectClientMediaType(item) : '') ||
        ''
      ).toLowerCase().trim();
      if (!allowedTypes.includes(mType)) return false;
      if ((currentTab === 'cartoons' || currentTab === 'cartoon-series') && isAnimeItemClient(item)) {
        return false;
      }
      return true;
    });
  } else if (currentTab === 'cartoons' || currentTab === 'cartoon-series') {
    items = items.filter(item => !isAnimeItemClient(item));
  }

  // 0. Детский режим (семейный контроль и фильтрация 18+)
  if (isKidModeActive()) {
    const blockedTerms = ['18+', 'эротика', 'ужасы', 'хоррор', 'порно', 'триллер', 'криминал'];
    items = items.filter(item => {
      const text = `${item.title || ''} ${item.description || ''} ${Array.isArray(item.genres) ? item.genres.join(' ') : (item.genres || '')} ${item.age_rating || ''}`.toLowerCase();
      return !blockedTerms.some(term => text.includes(term));
    });
  }

  // 1. Фильтр по жанру (только для каталога категорий, не для результатов поиска)
  if (!isSearching && currentGenre !== 'all') {
    const targetGenre = currentGenre.toLowerCase().trim();
    items = items.filter(item => {
      if (targetGenre === 'мультфильм' && (['cartoon', 'cartoons', 'cartoon-series'].includes(item.media_type) || ['cartoon', 'cartoons', 'cartoon-series'].includes(item.category))) return true;
      if (targetGenre === 'аниме' && (['anime', 'anime-movie', 'anime-movies', 'anime-series'].includes(item.media_type) || ['anime', 'anime-movie', 'anime-movies', 'anime-series'].includes(item.category))) return true;
      if (targetGenre === 'сериал' && (['series', 'cartoon-series', 'anime-series'].includes(item.media_type) || item.category === 'series')) return true;
      if (targetGenre === 'шоу' && (['show', 'shows', 'tvshows'].includes(item.media_type) || ['show', 'shows', 'tvshows'].includes(item.category))) return true;

      const checkGenre = (val) => {
        if (!val) return false;
        if (Array.isArray(val)) {
          return val.some(g => String(g).toLowerCase().includes(targetGenre));
        }
        return String(val).toLowerCase().includes(targetGenre);
      };

      return checkGenre(item.genres) ||
             checkGenre(item.genre) ||
             checkGenre(item.category) ||
             checkGenre(item.description);
    });
  }

  // 1.5 Фильтр по стране (только для каталога категорий)
  if (!isSearching && currentCountry !== 'all') {
    const targetCountry = currentCountry.toLowerCase().trim();
    items = items.filter(item => {
      const hasCountryMeta = Boolean(
        (Array.isArray(item.countries) && item.countries.length > 0) ||
        (typeof item.country === 'string' && item.country.trim().length > 0)
      );
      if (targetCountry === 'foreign') {
        const isRussian = (val) => {
          if (!val) return false;
          if (Array.isArray(val)) return val.some(c => /росси|ссср|russia|ussr/i.test(String(c)));
          return /росси|ссср|russia|ussr/i.test(String(val));
        };
        return !isRussian(item.countries) && !isRussian(item.country);
      }
      if (!hasCountryMeta && item.source === 'lift') {
        return true;
      }
      const checkCountry = (val) => {
        if (!val) return false;
        if (Array.isArray(val)) {
          return val.some(c => String(c).toLowerCase().includes(targetCountry) || (targetCountry === 'россия' && /росси|ссср/i.test(String(c))));
        }
        return String(val).toLowerCase().includes(targetCountry) || (targetCountry === 'россия' && /росси|ссср/i.test(String(val)));
      };
      return checkCountry(item.countries) ||
             checkCountry(item.country) ||
             checkCountry(item.description);
    });
  }

  // 2. Фильтр по году (только для каталога категорий)
  if (!isSearching && currentYear !== 'all') {
    items = items.filter(item => {
      const yrStr = getMediaYear(item) || item.year;
      const year = parseInt(yrStr, 10);
      if (isNaN(year)) return false;
      if (currentYear === '1980_down' || currentYear === 'pre_1980') return year < 1980;
      if (currentYear === '1980-1989' || currentYear === '1980_1989') return year >= 1980 && year <= 1989;
      if (currentYear === '1990-1999' || currentYear === '1990_1999') return year >= 1990 && year <= 1999;
      if (currentYear === '2000_down') return year < 2000;
      if (currentYear === '2000-2009' || currentYear === '2000_2009') return year >= 2000 && year <= 2009;
      if (currentYear === '2010-2019' || currentYear === '2010_2019') return year >= 2010 && year <= 2019;
      if (currentYear === '2010-2014' || currentYear === '2010_2014') return year >= 2010 && year <= 2014;
      if (currentYear === '2015-2019' || currentYear === '2015_2019') return year >= 2015 && year <= 2019;
      if (currentYear === '2020-2023' || currentYear === '2020_2023') return year >= 2020 && year <= 2023;
      return String(year) === currentYear;
    });
  }

  // 3. Фильтр по рейтингу (только для каталога категорий)
  if (!isSearching && currentRating > 0) {
    items = items.filter(item => {
      const rating = getSafeNumericRating(item.rating);
      return rating > 0 && rating >= currentRating;
    });
  }

  // 3.5. Фильтр по статусу просмотра (только для каталога категорий)
  if (!isSearching && currentStatusFilter !== 'all') {
    items = items.filter(item => {
      const status = item.user_status;
      if (!status) return false;
      if (currentStatusFilter === 'plan' || currentStatusFilter === 'planned') {
        return status === 'plan' || status === 'planned';
      }
      if (currentStatusFilter === 'hold' || currentStatusFilter === 'on_hold') {
        return status === 'hold' || status === 'on_hold';
      }
      return status === currentStatusFilter;
    });
  }

  // 4. Сортировка: при поиске сохраняем релевантность выдачи сервера (точное совпадение названия на первом месте)
  if (isSearching) {
    if (currentSort === 'rating') {
      items.sort((a, b) => getSafeNumericRating(b.rating) - getSafeNumericRating(a.rating));
    } else if (currentSort === 'title') {
      items.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ru'));
    } else if (currentSort === 'popular') {
      items.sort((a, b) => (parseFloat(b.popularity) || getSafeNumericRating(b.rating)) - (parseFloat(a.popularity) || getSafeNumericRating(a.rating)));
    }
  } else if (isFiltered) {
    if (currentSort === 'rating') {
      items.sort((a, b) => getSafeNumericRating(b.rating) - getSafeNumericRating(a.rating));
    } else if (currentSort === 'title') {
      items.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ru'));
    } else if (currentSort === 'popular') {
      items.sort((a, b) => (parseFloat(b.popularity) || getSafeNumericRating(b.rating)) - (parseFloat(a.popularity) || getSafeNumericRating(a.rating)));
    } else {
      items.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
    }
  } else if (currentSort === 'popular') {
    items.sort((a, b) => (parseFloat(b.popularity) || getSafeNumericRating(b.rating)) - (parseFloat(a.popularity) || getSafeNumericRating(a.rating)));
  } else if (currentSort === 'rating') {
    items.sort((a, b) => getSafeNumericRating(b.rating) - getSafeNumericRating(a.rating));
  } else if (currentSort === 'title') {
    items.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ru'));
  } else if (currentTab === 'bookmarks') {
    // По умолчанию для "Мои списки и закладки" сортировка по статусам:
    // Смотрю -> Любимое -> В планах -> Просмотрено -> Отложено -> Заброшено -> Не буду смотреть
    const statusRank = (st) => {
      switch (st) {
        case 'watching': return 1;
        case 'favorite': return 2;
        case 'plan':
        case 'planned': return 3;
        case 'completed': return 4;
        case 'hold':
        case 'on_hold': return 5;
        case 'dropped': return 6;
        case 'wont_watch': return 7;
        default: return 8;
      }
    };
    items.sort((a, b) => {
      const diff = statusRank(a.user_status) - statusRank(b.user_status);
      if (diff !== 0) return diff;
      return (b.updated_at || 0) - (a.updated_at || 0);
    });
  } else {
    // По умолчанию ВЕЗДЕ по дате (новые первыми)
    items.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
  }

  // Быстрая внутристраничная фильтрация (поиск по разделу и честный фильтр «Только 4K»)
  if (only4KQuickFilter && (currentTab !== 'home' || isFiltered || isSearching)) {
    items = items.filter(it => it.is_verified_4k === true && !it.is_cam_or_ts && it.quality_tier !== 'cam_ts');
  }
  if (inPageQuickQuery && inPageQuickQuery.trim().length > 0 && (currentTab !== 'home' || isFiltered || isSearching)) {
    const qNorm = inPageQuickQuery.trim().toLowerCase();
    items = items.filter(it => {
      const hay = `${it.title || ''} ${it.original_title || ''} ${it.year || ''} ${Array.isArray(it.genres) ? it.genres.join(' ') : (it.genres || '')}`.toLowerCase();
      return hay.includes(qNorm);
    });
  }

  currentItems = items;

  const heroContainer = document.getElementById('hero-showcase-container');

  const isTvModeNow = document.body.classList.contains('tv-mode') || document.documentElement.getAttribute('data-tv-mode') === 'true';

  // В ТВ-режиме (или при кастомном виде на Главной) собираем единый плоский список без группировки по лентам и без баннера
  if (currentTab === 'home' && (isTvModeNow || isHomeCustomViewActive) && (!searchQuery || !searchQuery.trim())) {
    ensureLiftHomeRailsLoaded();
    if (cachedLiftHomeRails) {
      const extraPool = [
        ...(cachedLiftHomeRails.foreignFilms || []),
        ...(cachedLiftHomeRails.foreignSeries || []),
        ...(cachedLiftHomeRails.ruFilms || []),
        ...(cachedLiftHomeRails.ruSeries || [])
      ];
      if (extraPool.length > 0) {
        currentItems = deduplicateMediaList([...currentItems, ...extraPool]);
      }
    }
  }

  const cleanMobileNow = isCleanMobileMode();
  // Если мы на вкладке Главная, НЕ в ТВ-режиме и НЕ в чистом мобильном режиме карточек
  if (!isTvModeNow && !cleanMobileNow && currentTab === 'home' && currentViewMode === 'grid' && !isHomeCustomViewActive && !isFiltered && (!searchQuery || !searchQuery.trim())) {
    const qBar = document.getElementById('storm-quick-catalog-bar');
    if (qBar) {
      qBar.style.display = 'none';
      qBar.innerHTML = '';
    }
    renderHomeView(currentItems);
  } else {
    hideHeroShowcase();
    if (isTvModeNow || cleanMobileNow) {
      const qBar = document.getElementById('storm-quick-catalog-bar');
      if (qBar) {
        qBar.style.display = 'none';
        qBar.innerHTML = '';
      }
    } else {
      renderQuickCatalogBar(currentItems.length);
    }
    renderMediaItems(currentItems);
  }
}

export function renderQuickCatalogBar(shownCount = 0) {
  const qBar = document.getElementById('storm-quick-catalog-bar');
  if (!qBar) return;

  if (currentTab === 'offline' || (currentTab === 'bookmarks' && currentBookmarkSubTab === 'lists')) {
    qBar.style.display = 'none';
    qBar.innerHTML = '';
    return;
  }

  qBar.style.display = 'flex';

  const tabTitles = {
    home: 'Результаты каталога',
    new: `${_ico('sparkle', 16)} Новинки кинопроката`,
    movies: `${_ico('film', 16)} Фильмы`,
    series: `${_ico('tv', 16)} Сериалы`,
    cartoons: `${_ico('kid', 16)} Мультфильмы`,
    'cartoon-series': `${_ico('kid', 16)} Мультсериалы`,
    'anime-movies': `${_ico('anime', 16)} Аниме-фильмы`,
    'anime-series': `${_ico('anime', 16)} Аниме-сериалы`,
    continue: `${_ico('play-pause', 16)} Продолжить просмотр`,
    history: `${_ico('clock', 16)} История просмотров`,
    bookmarks: `${_ico('bookmark', 16)} Мои списки и закладки`
  };
  const sectionLabel = (searchQuery && searchQuery.trim().length >= 2)
    ? `${_ico('search', 16)} Поиск: «${escapeHtml(searchQuery.trim())}»`
    : (tabTitles[currentTab] || 'Каталог медиа');

  // Если панель уже отрендерена для текущей вкладки и пользователь печатает в быстром фильтре - обновляем только счётчик
  const existingInput = qBar.querySelector('#quick-inpage-filter-input');
  if (existingInput && document.activeElement === existingInput) {
    const countBadge = qBar.querySelector('#quick-catalog-count-badge');
    if (countBadge) countBadge.textContent = `${shownCount} шт.`;
    return;
  }

  const quickGenres = [
    { id: 'all', label: 'Все' },
    { id: 'фантастика', label: 'Фантастика' },
    { id: 'боевик', label: 'Боевик' },
    { id: 'триллер', label: 'Триллер' },
    { id: 'комедия', label: 'Комедия' },
    { id: 'драма', label: 'Драма' },
    { id: 'фэнтези', label: 'Фэнтези' },
    { id: 'детектив', label: 'Детектив' },
    { id: 'приключения', label: 'Приключения' }
  ];

  const genreDropdownEl = document.getElementById('filter-genre-dropdown');
  const isToolbarGenreVisible = Boolean(
    genreDropdownEl &&
    window.innerWidth > 768 &&
    !document.body.classList.contains('form-factor-mobile') &&
    window.getComputedStyle(genreDropdownEl).display !== 'none'
  );
  const showGenreChips = !isToolbarGenreVisible && !['bookmarks', 'continue', 'history'].includes(currentTab) && !(searchQuery && searchQuery.trim().length >= 2);

  qBar.innerHTML = `
    <div class="quick-catalog-bar-top">
      <div class="quick-catalog-title-wrap">
        <span class="quick-catalog-section-title" style="display:inline-flex;align-items:center;gap:6px;">${sectionLabel}</span>
        <span class="quick-catalog-count-badge" id="quick-catalog-count-badge">${shownCount} шт.</span>
      </div>
      <div class="quick-catalog-controls">
        ${currentTab === 'history' && shownCount > 0 ? `<button type="button" class="quick-catalog-pill-btn" id="quick-clear-history-btn" style="border-color:rgba(239,68,68,0.4);color:#fca5a5;" title="Очистить историю просмотров">${_ico('trash', 14)} Очистить историю</button>` : ''}
        <button type="button" class="quick-catalog-pill-btn ${only4KQuickFilter ? 'active' : ''}" id="quick-filter-4k-toggle" title="Показать только проверенные релизы в 4K UHD">
          ${_ico('gem', 14)} 4K UHD
        </button>
        <div class="quick-density-switcher" role="group" aria-label="${escapeHtml(t('density_switcher_aria') || 'Размер карточек')}" style="display:inline-grid;grid-template-columns:repeat(3,minmax(0,1fr));border-radius:6px;">
          <button type="button" class="quick-density-btn ${currentCardDensity === 'large' && currentViewMode === 'grid' ? 'active' : ''}" data-density="large" aria-pressed="${currentCardDensity === 'large' && currentViewMode === 'grid' ? 'true' : 'false'}" title="${escapeHtml(t('density_large') || 'Крупно')}" data-i18n="density_large">${escapeHtml(t('density_large') || 'Крупно')}</button>
          <button type="button" class="quick-density-btn ${currentCardDensity === 'standard' && currentViewMode === 'grid' ? 'active' : ''}" data-density="standard" aria-pressed="${currentCardDensity === 'standard' && currentViewMode === 'grid' ? 'true' : 'false'}" title="${escapeHtml(t('density_standard') || 'Стандарт')}" data-i18n="density_standard">${escapeHtml(t('density_standard') || 'Стандарт')}</button>
          <button type="button" class="quick-density-btn ${currentCardDensity === 'compact' && currentViewMode === 'grid' ? 'active' : ''}" data-density="compact" aria-pressed="${currentCardDensity === 'compact' && currentViewMode === 'grid' ? 'true' : 'false'}" title="${escapeHtml(t('density_compact') || 'Компакт')}" data-i18n="density_compact">${escapeHtml(t('density_compact') || 'Компакт')}</button>
        </div>
      </div>
    </div>
    ${showGenreChips ? `
      <div class="quick-catalog-genre-strip" id="quick-catalog-genre-strip">
        ${quickGenres.map(g => `
          <button type="button" class="quick-genre-pill ${String(currentGenre).toLowerCase() === g.id ? 'active' : ''}" data-qgenre="${g.id}">
            ${g.id !== 'all' ? `${_genreIco(g.label, 14)} ` : ''}${g.label}
          </button>
        `).join('')}
      </div>
    ` : ''}
  `;

  const clearHistBtn = qBar.querySelector('#quick-clear-history-btn');
  if (clearHistBtn) {
    clearHistBtn.onclick = async () => {
      await clearAllWatchHistory();
      clearStormWatchHistoryList();
      rawCatalogItems = [];
      rawCatalogItemsTab = 'history';
      renderFilteredCatalog();
      if (typeof showToast === 'function') showToast('История просмотров очищена', 'info');
    };
  }

  const toggle4kBtn = qBar.querySelector('#quick-filter-4k-toggle');
  if (toggle4kBtn) {
    toggle4kBtn.onclick = () => {
      only4KQuickFilter = !only4KQuickFilter;
      currentPage = 1;
      loadCurrentTab();
    };
  }

  qBar.querySelectorAll('.quick-density-btn').forEach(btn => {
    btn.onclick = () => {
      const d = btn.dataset.density || 'standard';
      applyUnifiedCatalogLayout(d, {
        forceRender: true,
        userInitiated: true,
        preserveHomeRails: currentTab === 'home' && !isCleanMobileMode()
      });
    };
  });

  const gStrip = qBar.querySelector('#quick-catalog-genre-strip');
  if (gStrip) {
    gStrip.querySelectorAll('.quick-genre-pill').forEach(pill => {
      pill.onclick = () => {
        const gId = pill.dataset.qgenre || 'all';
        currentGenre = gId;
        currentPage = 1;
        syncDesktopFilterLabels();
        loadCurrentTab();
      };
    });
  }
}

export function enableHorizontalDragScroll(el) {
  if (!el || el.dataset.dragScrollBound === '1') return;
  el.dataset.dragScrollBound = '1';

  let isDown = false;
  let startX = 0;
  let scrollLeft = 0;
  let movedDistance = 0;

  el.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.target.closest('button.media-card-options-btn, button.media-card-bookmark-btn')) return;
    isDown = true;
    movedDistance = 0;
    startX = e.pageX - el.offsetLeft;
    scrollLeft = el.scrollLeft;
    el.classList.add('is-dragging-scroll');
  });

  el.addEventListener('mouseleave', () => {
    if (!isDown) return;
    isDown = false;
    el.classList.remove('is-dragging-scroll');
  });

  el.addEventListener('mouseup', () => {
    if (!isDown) return;
    isDown = false;
    setTimeout(() => el.classList.remove('is-dragging-scroll'), 40);
  });

  el.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startX) * 1.4;
    movedDistance = Math.max(movedDistance, Math.abs(x - startX));
    if (movedDistance > 6) {
      e.preventDefault();
      el.scrollLeft = scrollLeft - walk;
    }
  });

  el.addEventListener('click', (e) => {
    if (movedDistance > 12) {
      e.stopPropagation();
      e.preventDefault();
      movedDistance = 0;
    }
  }, true);
}

function initLiveSearchSuggestions() {
  const input = document.getElementById('global-search-input');
  const box = document.getElementById('storm-search-suggestions');
  if (!input || !box) return;

  const hideSuggestions = () => {
    box.style.display = 'none';
  };

  const renderSuggestions = (q) => {
    const query = (q || '').trim().toLowerCase();
    const pool = deduplicateMediaList([
      ...(rawCatalogItems || []),
      ...(getBaselineCatalog('popular') || []),
      ...(getBaselineCatalog('movies') || []),
      ...(getBaselineCatalog('series') || [])
    ]);

    if (!query) {
      let recentSearches = [];
      try {
        recentSearches = JSON.parse(localStorage.getItem('storm_recent_searches') || '[]');
      } catch (_) { /* storm-monolith handled */ void _; }
      const topQuick = pool.slice(0, 5);

      box.innerHTML = `
        <div class="search-suggestions-section">
          <div class="search-suggestions-header">
            <span style="display:inline-flex;align-items:center;gap:6px;">${_ico('flame', 14)} Быстрый выбор и популярные запросы</span>
            ${recentSearches.length > 0 ? `<button type="button" class="search-clear-history-btn" id="clear-recent-searches-btn">Очистить историю</button>` : ''}
          </div>
          <div class="search-quick-tags">
            ${(recentSearches.length > 0 ? recentSearches.slice(0, 5) : ['Дюна', 'Интерстеллар', 'Джек Ричер', 'Оппенгеймер', 'Дандадан', '4K UHD']).map(tag => `
              <button type="button" class="search-quick-tag-chip" data-stag="${escapeHtml(tag)}">${_ico('search', 12)} ${escapeHtml(tag)}</button>
            `).join('')}
          </div>
        </div>
        ${topQuick.length > 0 ? `
          <div class="search-suggestions-section">
            <div class="search-suggestions-header"><span style="display:inline-flex;align-items:center;gap:6px;">${_ico('bolt', 14)} Рекомендуем посмотреть сейчас</span></div>
            <div class="search-suggestions-list">
              ${topQuick.map((it, idx) => `
                <div class="search-suggestion-item" data-sidx="${idx}">
                  <img src="${getSafePosterUrl(it.poster, it.title, it.original_title || '', { type: it.media_type, year: getMediaYear(it) || it.year || '' })}" alt="" class="search-suggestion-poster">
                  <div class="search-suggestion-info">
                    <div class="search-suggestion-title">${escapeHtml(formatMediaTitle(it))}</div>
                    <div class="search-suggestion-meta">${escapeHtml(getMediaYear(it) || it.year || '2025')} - ${escapeHtml(getMediaCategoryLabel(it))}${it.rating ? ` - ★ ${it.rating}` : ''}</div>
                  </div>
                  <span class="search-suggestion-play">${_ico('play', 12)} Смотреть</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      `;
      box.style.display = 'block';

      const clearHistBtn = box.querySelector('#clear-recent-searches-btn');
      if (clearHistBtn) {
        clearHistBtn.onclick = (e) => {
          e.stopPropagation();
          localStorage.removeItem('storm_recent_searches');
          renderSuggestions('');
        };
      }
      box.querySelectorAll('.search-quick-tag-chip').forEach(chip => {
        chip.onclick = (e) => {
          e.stopPropagation();
          const val = chip.dataset.stag || '';
          input.value = val;
          hideSuggestions();
          executeSearch(val);
        };
      });
      box.querySelectorAll('.search-suggestion-item').forEach(row => {
        row.onclick = (e) => {
          e.stopPropagation();
          const item = topQuick[parseInt(row.dataset.sidx, 10)];
          hideSuggestions();
          if (item) openPlayerModal(item);
        };
      });
      return;
    }

    const matched = pool.filter(it => {
      const hay = `${it.title || ''} ${it.original_title || ''} ${it.year || ''}`.toLowerCase();
      return hay.includes(query);
    }).slice(0, 6);

    if (matched.length === 0) {
      box.style.display = 'none';
      return;
    }

    box.innerHTML = `
      <div class="search-suggestions-section">
        <div class="search-suggestions-header"><span style="display:inline-flex;align-items:center;gap:6px;">${_ico('bolt', 14)} Мгновенные совпадения (${matched.length})</span></div>
        <div class="search-suggestions-list">
          ${matched.map((it, idx) => `
            <div class="search-suggestion-item" data-sidx="${idx}">
              <img src="${getSafePosterUrl(it.poster, it.title, it.original_title || '', { type: it.media_type, year: getMediaYear(it) || it.year || '' })}" alt="" class="search-suggestion-poster">
              <div class="search-suggestion-info">
                <div class="search-suggestion-title">${escapeHtml(formatMediaTitle(it))}</div>
                <div class="search-suggestion-meta">${escapeHtml(getMediaYear(it) || it.year || '')} - ${escapeHtml(getMediaCategoryLabel(it))}${it.rating ? ` - ★ ${it.rating}` : ''}</div>
              </div>
              <span class="search-suggestion-play">${_ico('play', 12)} Открыть</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    box.style.display = 'block';

    box.querySelectorAll('.search-suggestion-item').forEach(row => {
      row.onclick = (e) => {
        e.stopPropagation();
        const item = matched[parseInt(row.dataset.sidx, 10)];
        hideSuggestions();
        if (item) {
          if (localStorage.getItem('storm_save_history') !== 'false') {
            try {
              const recent = JSON.parse(localStorage.getItem('storm_recent_searches') || '[]');
              const cleanT = formatMediaTitle(item);
              const nextRecent = [cleanT, ...recent.filter(x => x !== cleanT)].slice(0, 8);
              localStorage.setItem('storm_recent_searches', JSON.stringify(nextRecent));
            } catch (_) { /* storm-monolith handled */ void _; }
          }
          openPlayerModal(item);
        }
      };
    });
  };

  input.addEventListener('focus', () => {
    renderSuggestions(input.value);
  });

  input.addEventListener('input', () => {
    renderSuggestions(input.value);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#storm-search-box')) {
      hideSuggestions();
    }
  });
}

function initStormTooltips() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__STORM_TOOLTIPS_READY__) return;
  window.__STORM_TOOLTIPS_READY__ = true;

  const COLD_DELAY_MS = 110;
  const GLIDE_WINDOW_MS = 320;
  const HIDE_GRACE_MS = 60;
  const TARGET_SELECTOR = '[data-storm-tooltip], button[title], a[title], [role="button"][title], .profile-interactive-stat-card[title], .storm-modal-tool-btn[title]';

  let tooltipEl = document.getElementById('storm-floating-tooltip');
  if (!tooltipEl) {
    tooltipEl = document.createElement('div');
    tooltipEl.id = 'storm-floating-tooltip';
    tooltipEl.className = 'storm-floating-tooltip';
    document.body.appendChild(tooltipEl);
  }
  tooltipEl.setAttribute('role', 'tooltip');
  tooltipEl.setAttribute('aria-hidden', 'true');

  let activeTarget = null;
  let showTimer = null;
  let hideTimer = null;
  let isVisible = false;
  let lastHiddenAt = 0;

  const ensureTooltipHost = () => {
    const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
    if (host && tooltipEl.parentNode !== host) {
      host.appendChild(tooltipEl);
    }
  };

  const migrateNativeTitle = (el) => {
    if (!el || typeof el.hasAttribute !== 'function') return '';
    if (el.hasAttribute('title')) {
      const nativeTitle = String(el.getAttribute('title') || '').trim();
      if (nativeTitle && !el.getAttribute('data-storm-tooltip')) {
        el.setAttribute('data-storm-tooltip', nativeTitle);
      }
      el.removeAttribute('title');
    }
    return String(el.getAttribute('data-storm-tooltip') || '').trim();
  };

  const positionAndShow = (target, text) => {
    if (!target || !target.isConnected || !text) return;
    ensureTooltipHost();

    tooltipEl.textContent = text;
    // Измеряем немасштабированные размеры до включения .is-visible
    const prevTransition = tooltipEl.style.transition;
    tooltipEl.style.transition = 'none';
    tooltipEl.style.visibility = 'hidden';
    tooltipEl.style.display = 'block';
    tooltipEl.classList.remove('is-visible');

    const w = tooltipEl.offsetWidth || 120;
    const h = tooltipEl.offsetHeight || 28;
    const rect = target.getBoundingClientRect();

    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 10) {
      const aboveTop = rect.top - h - 8;
      top = aboveTop >= 10 ? aboveTop : Math.max(10, window.innerHeight - h - 10);
    }
    let left = rect.left + (rect.width - w) / 2;
    left = Math.max(10, Math.min(window.innerWidth - w - 10, left));

    tooltipEl.style.top = `${Math.round(top)}px`;
    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.visibility = '';
    void tooltipEl.offsetWidth;
    tooltipEl.style.transition = prevTransition;
    tooltipEl.classList.add('is-visible');
    tooltipEl.setAttribute('aria-hidden', 'false');
    isVisible = true;
  };

  const hideTooltip = (immediate = true) => {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    const doHide = () => {
      if (isVisible) {
        lastHiddenAt = Date.now();
      }
      isVisible = false;
      activeTarget = null;
      if (tooltipEl) {
        tooltipEl.classList.remove('is-visible');
        tooltipEl.setAttribute('aria-hidden', 'true');
      }
    };
    if (immediate) {
      doHide();
    } else {
      hideTimer = setTimeout(() => {
        hideTimer = null;
        doHide();
      }, HIDE_GRACE_MS);
    }
  };

  const resolveTooltipTarget = (node) => {
    if (!node || typeof node.closest !== 'function') return null;
    const target = node.closest(TARGET_SELECTOR);
    if (!target) return null;
    if (target.classList.contains('media-card') || target.classList.contains('media-card-title')) return null;
    if (target.closest('.media-card') && !target.matches('button, [role="button"]')) return null;
    return target;
  };

  const scheduleShow = (target, { forceImmediate = false } = {}) => {
    if (!target) return;
    const text = migrateNativeTitle(target);
    if (!text) return;

    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }

    const warmGlide = forceImmediate || isVisible || (Date.now() - lastHiddenAt <= GLIDE_WINDOW_MS);
    activeTarget = target;

    if (warmGlide) {
      positionAndShow(target, text);
    } else {
      showTimer = setTimeout(() => {
        showTimer = null;
        if (activeTarget === target && target.isConnected) {
          const freshText = migrateNativeTitle(target);
          if (freshText) positionAndShow(target, freshText);
        }
      }, COLD_DELAY_MS);
    }
  };

  window.updateStormTooltipText = (el, text) => {
    if (!el || typeof el.setAttribute !== 'function') return;
    const cleanText = String(text ?? '').trim();
    if (el.hasAttribute('title')) {
      el.removeAttribute('title');
    }
    if (cleanText) {
      el.setAttribute('data-storm-tooltip', cleanText);
      if (activeTarget === el && isVisible) {
        positionAndShow(el, cleanText);
      }
    } else {
      el.removeAttribute('data-storm-tooltip');
      if (activeTarget === el) {
        hideTooltip(true);
      }
    }
  };

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const target = resolveTooltipTarget(e.target);
    if (!target) return;
    if (target === activeTarget && isVisible) return;
    scheduleShow(target);
  });

  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    if (!activeTarget) return;
    const nextTarget = resolveTooltipTarget(e.relatedTarget);
    if (nextTarget === activeTarget) return;
    if (nextTarget) {
      scheduleShow(nextTarget, { forceImmediate: isVisible });
      return;
    }
    if (!activeTarget.contains(e.relatedTarget)) {
      hideTooltip(false);
    }
  });

  document.addEventListener('focusin', (e) => {
    const target = resolveTooltipTarget(e.target);
    if (!target) return;
    const isTv = Boolean(document.body?.classList.contains('tv-mode'));
    let isFocusVisible = false;
    try { isFocusVisible = target.matches(':focus-visible'); } catch (_) { /* storm-monolith handled */ void _; }
    if (!isTv && !isFocusVisible) return;
    scheduleShow(target, { forceImmediate: isTv });
  });

  document.addEventListener('focusout', (e) => {
    if (activeTarget && (!e.relatedTarget || !activeTarget.contains(e.relatedTarget))) {
      hideTooltip(true);
    }
  });

  const hideNow = () => hideTooltip(true);
  document.addEventListener('pointerdown', hideNow, { passive: true, capture: true });
  document.addEventListener('touchstart', hideNow, { passive: true, capture: true });
  window.addEventListener('scroll', hideNow, { passive: true, capture: true });
  window.addEventListener('blur', hideNow, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.keyCode === 27) hideTooltip(true);
  }, { passive: true });

  const onFullscreenChange = () => {
    hideTooltip(true);
    ensureTooltipHost();
  };
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);
}

export async function applyGenreFilter(genre) {
  if (!genre) return;
  const cleanGenre = genre.trim();
  currentGenre = cleanGenre.toLowerCase();
  currentPage = 1;

  syncDesktopFilterLabels();
  updateFilterBadge();

  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) resetBtn.style.display = 'inline-flex';

  loadCurrentTab();
  showToast(`Фильтр по жанру: ${cleanGenre.charAt(0).toUpperCase() + cleanGenre.slice(1)}`, 'info');
}
window.applyGenreFilter = applyGenreFilter;

export async function applyCountryFilter(country) {
  if (!country) return;
  const cleanCountry = country.trim();
  currentCountry = cleanCountry.toLowerCase();
  currentPage = 1;

  syncDesktopFilterLabels();
  updateFilterBadge();

  const resetBtn = document.getElementById('reset-filters-btn');
  if (resetBtn) resetBtn.style.display = 'inline-flex';

  loadCurrentTab();
  showToast(`Фильтр по стране: ${cleanCountry.charAt(0).toUpperCase() + cleanCountry.slice(1)}`, 'info');
}
window.applyCountryFilter = applyCountryFilter;

// -------------------------------------------------------------
// МОДАЛЬНЫЕ ОКНА И ДИАЛОГИ (MODALS)
// -------------------------------------------------------------
function initModals() {
  // Универсальное иерархическое закрытие ВСЕХ модальных окон, шторок и оверлеев через Escape (ESC):
  const closeTopmostStormModalOnEscape = (e) => {
    if (e && e.key !== 'Escape' && e.keyCode !== 27) return false;
    if (e && e._stormEscHandled) return true;

    const markHandled = () => {
      if (!e) return true;
      e._stormEscHandled = true;
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        try { document.activeElement.blur(); } catch (_) { /* storm-monolith handled */ void _; }
      }
      return true;
    };

    // 0. Открытое универсальное контекстное меню STORM PRISM (DEF-034 / Law 82) всегда закрывается первым
    const openCtxMenus = Array.from(document.querySelectorAll('.storm-ctx-menu:not([hidden])'))
      .filter(el => el.style.display !== 'none');
    if (openCtxMenus.length > 0) {
      for (const el of openCtxMenus) {
        el.hidden = true;
        el.style.display = '';
      }
      if (window.StormContextMenu && typeof window.StormContextMenu.close === 'function') {
        try { window.StormContextMenu.close(); } catch (_) { /* storm-monolith handled */ }
      }
      return markHandled();
    }

    // 1. Открытые кастомные выпадающие списки
    const openDropdowns = document.querySelectorAll('.storm-custom-dropdown.is-open');
    if (openDropdowns.length > 0) {
      openDropdowns.forEach(dd => dd.classList.remove('is-open'));
      return markHandled();
    }

    // 2. Всплывающие поповеры и меню источников плеера
    let closedPopover = false;
    const playerMenu = document.getElementById('player-source-menu');
    if (playerMenu && playerMenu.style.display === 'block') {
      playerMenu.style.display = 'none';
      document.getElementById('player-source-dropdown')?.classList.remove('is-open');
      document.body.classList.remove('player-dropdown-active');
      closedPopover = true;
    }
    const stickerPopover = document.getElementById('chat-stickers-popover');
    if (stickerPopover && stickerPopover.style.display !== 'none' && getComputedStyle(stickerPopover).display !== 'none') {
      stickerPopover.style.display = 'none';
      closedPopover = true;
    }
    const wpPopover = document.getElementById('room-wallpapers-popover');
    if (wpPopover && wpPopover.style.display !== 'none' && getComputedStyle(wpPopover).display !== 'none') {
      wpPopover.style.display = 'none';
      closedPopover = true;
    }
    if (typeof hideCardHoverPreview === 'function') {
      hideCardHoverPreview();
    }
    if (closedPopover) {
      return markHandled();
    }

    // 2.4. Topmost modal guard (DEF-047): nested select / form-factor modals ALWAYS close before underlying modals
    const topSelectModal = document.getElementById('storm-themed-select-modal');
    if (topSelectModal && topSelectModal.classList.contains('is-open')) {
      unregisterEscapeHandler('storm-themed-select-modal');
      if (typeof topSelectModal.__stormCloseModal === 'function') {
        topSelectModal.__stormCloseModal();
      } else {
        topSelectModal.classList.remove('is-open');
      }
      return markHandled();
    }
    const topFormFactorModal = document.getElementById('form-factor-modal');
    if (topFormFactorModal && topFormFactorModal.classList.contains('is-open')) {
      unregisterEscapeHandler('form-factor-modal');
      topFormFactorModal.classList.remove('is-open');
      if (!document.querySelector('.storm-modal-backdrop.is-open')) document.body.classList.remove('modal-open');
      return markHandled();
    }

    // 2.5. Centralized LIFO Escape Stack (P1-211 - ported from STORM MINERVA)
    while (stormEscapeStack.length > 0) {
      const topEntry = stormEscapeStack.pop();
      if (topEntry && typeof topEntry.closeFn === 'function') {
        const res = topEntry.closeFn();
        if (res !== false) {
          return markHandled();
        }
      }
    }

    // 3. Панель настроек Ambilight и CleanView
    const ambHost = document.getElementById('ambilight-settings-panel-host');
    if (ambHost && ambHost.children.length > 0) {
      ambHost.innerHTML = '';
      return markHandled();
    }
    const cvAim = document.getElementById('storm-cleanview-aim-layer');
    if (cvAim) {
      cvAim.remove();
      return markHandled();
    }
    const cvPanel = document.getElementById('storm-cleanview-panel');
    if (cvPanel && cvPanel.classList.contains('is-open')) {
      cvPanel.classList.remove('is-open');
      return markHandled();
    }

    // 4. Специальные модальные окна плеера (External Tracks, Series Wheel, Lift Download, Studio Drawer)
    const extTracksModal = document.getElementById('storm-external-tracks-modal');
    if (extTracksModal && extTracksModal.style.display !== 'none') {
      extTracksModal.style.display = 'none';
      return markHandled();
    }
    const wheelModal = document.getElementById('series-wheel-modal');
    if (wheelModal && (wheelModal.classList.contains('is-open') || (wheelModal.style.display && wheelModal.style.display !== 'none'))) {
      wheelModal.classList.remove('is-open');
      wheelModal.style.display = 'none';
      return markHandled();
    }
    const dlModal = document.getElementById('lift-download-modal');
    if (dlModal && (dlModal.classList.contains('is-open') || (dlModal.style.display && dlModal.style.display !== 'none'))) {
      dlModal.classList.remove('is-open');
      dlModal.style.display = 'none';
      return markHandled();
    }
    const studioBackdrop = document.getElementById('player-studio-modal-backdrop');
    if (studioBackdrop && studioBackdrop.style.display !== 'none') {
      studioBackdrop.style.display = 'none';
      const drawerBody = studioBackdrop.querySelector('#studio-drawer-body');
      if (drawerBody) drawerBody.style.display = 'block';
      document.querySelectorAll('.studio-tab-btn').forEach(btn => btn.classList.remove('active'));
      return markHandled();
    }

    // 5. Голосовой ассистент HUD и мобильная шторка
    const voiceHud = document.getElementById('storm-voice-live-hud');
    if (voiceHud && voiceHud.style.display !== 'none' && getComputedStyle(voiceHud).display !== 'none') {
      document.getElementById('storm-voice-hud-close')?.click();
      return markHandled();
    }
    const drawer = document.getElementById('mobile-drawer-backdrop');
    if (drawer && drawer.classList.contains('is-open')) {
      if (typeof closeMobileDrawer === 'function') closeMobileDrawer();
      else drawer.classList.remove('is-open');
      return markHandled();
    }

    // 6. Любые открытые вторичные модальные окна (КРОМЕ видеоплеера cinema-modal)
    const secondaryModals = Array.from(document.querySelectorAll('.storm-modal-backdrop.is-open, .modal-backdrop.is-open')).filter(m => m.id !== 'cinema-modal');
    if (secondaryModals.length > 0) {
      const topModal = secondaryModals[secondaryModals.length - 1];
      topModal.classList.remove('is-open');
      if (topModal.id === 'auth-modal' && typeof stopTvDeviceCodeSession === 'function') {
        stopTvDeviceCodeSession();
      }
      if (!document.querySelector('.storm-modal-backdrop.is-open')) {
        document.body.classList.remove('modal-open');
      }
      return markHandled();
    }

    // 7. Полноэкранный режим плеера
    const cinemaModal = document.getElementById('cinema-modal');
    if (cinemaModal && cinemaModal.classList.contains('is-fullscreen')) {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      cinemaModal.classList.remove('is-fullscreen');
      return markHandled();
    }

    // 8. И только если открыт исключительно видеоплеер - закрываем его
    if (cinemaModal && cinemaModal.classList.contains('is-open')) {
      closePlayerModal();
      return markHandled();
    }

    return false;
  };

  window.closeTopmostStormModalOnEscape = closeTopmostStormModalOnEscape;
  window.addEventListener('keydown', closeTopmostStormModalOnEscape, true);

  // Закрытие кастомных выпадающих списков при клике вне их области
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.storm-custom-dropdown')) {
      document.querySelectorAll('.storm-custom-dropdown.is-open').forEach(dd => {
        dd.classList.remove('is-open');
      });
    }
  });

  const cleanupBodyModalLock = () => {
    if (!document.querySelector('.storm-modal-backdrop.is-open')) {
      document.body.classList.remove('modal-open');
    }
  };

  // Закрытие при клике по затемненному бэкдропу
  document.querySelectorAll('.storm-modal-backdrop').forEach(backdrop => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        if (backdrop.id === 'cinema-modal') {
          closePlayerModal();
        } else if (backdrop.id === 'profile-modal') {
          closeProfileModal();
        } else if (backdrop.id === 'auth-modal') {
          closeAuthModal();
        } else {
          backdrop.classList.remove('is-open');
          cleanupBodyModalLock();
        }
      }
    });
  });

  // Закрытие по крестику
  document.querySelectorAll('.storm-modal-close').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.storm-modal-backdrop');
      if (modal) {
        if (modal.id === 'cinema-modal') {
          closePlayerModal();
        } else if (modal.id === 'profile-modal') {
          closeProfileModal();
        } else if (modal.id === 'auth-modal') {
          closeAuthModal();
        } else if (modal.id === 'filter-sheet-modal') {
          closeFilterSheet();
        } else {
          modal.classList.remove('is-open');
          cleanupBodyModalLock();
        }
      }
    });
  });

  // Открытие модалки логина / регистрации
  const loginModalBtn = document.getElementById('login-modal-btn');
  const authModal = document.getElementById('auth-modal');
  const switchToRegister = document.getElementById('switch-to-register');
  const switchToLogin = document.getElementById('switch-to-login');
  const authTabLogin = document.getElementById('auth-tab-login');
  const authTabRegister = document.getElementById('auth-tab-register');
  const authModeTabs = document.getElementById('auth-mode-tabs');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const authModalTitle = document.getElementById('auth-modal-title');
  const openTvCodeBtn = document.getElementById('open-tv-code-btn');
  const tvCodeContainer = document.getElementById('tv-code-container');
  const tvCodeRefreshBtn = document.getElementById('tv-code-refresh-btn');
  const tvCodeBackBtn = document.getElementById('tv-code-back-btn');

  const recoveryForm = document.getElementById('recovery-form');
  const switchToRecovery = document.getElementById('switch-to-recovery');
  const recoveryBackToLogin = document.getElementById('recovery-back-to-login');
  const recSendTelegramBtn = document.getElementById('rec-send-telegram-btn');

  const setAuthModalMode = (mode = 'login') => {
    stopTvDeviceCodeSession();
    if (tvCodeContainer) tvCodeContainer.style.display = 'none';
    if (recoveryForm) recoveryForm.style.display = 'none';
    if (authModeTabs) authModeTabs.style.display = (mode === 'tv' || mode === 'recovery') ? 'none' : 'flex';
    if (mode === 'register') {
      if (loginForm) loginForm.style.display = 'none';
      if (registerForm) registerForm.style.display = 'block';
      if (authModalTitle) authModalTitle.textContent = t('auth_register') || 'Регистрация';
      if (authTabLogin) authTabLogin.className = 'storm-btn storm-btn-secondary storm-btn-sm';
      if (authTabRegister) authTabRegister.className = 'storm-btn storm-btn-primary storm-btn-sm';
      setTimeout(() => document.getElementById('reg-username')?.focus(), 60);
    } else if (mode === 'recovery') {
      if (loginForm) loginForm.style.display = 'none';
      if (registerForm) registerForm.style.display = 'none';
      if (recoveryForm) recoveryForm.style.display = 'block';
      if (authModalTitle) authModalTitle.textContent = 'Восстановление пароля';
      const loginTyped = (document.getElementById('login-username')?.value || '').trim();
      const recLoginInput = document.getElementById('rec-login');
      if (recLoginInput && loginTyped && !recLoginInput.value) {
        recLoginInput.value = loginTyped;
      }
      setTimeout(() => document.getElementById('rec-login')?.focus(), 60);
    } else {
      if (registerForm) registerForm.style.display = 'none';
      if (loginForm) loginForm.style.display = 'block';
      if (authModalTitle) authModalTitle.textContent = t('auth_login') || 'Вход в систему';
      if (authTabLogin) authTabLogin.className = 'storm-btn storm-btn-primary storm-btn-sm';
      if (authTabRegister) authTabRegister.className = 'storm-btn storm-btn-secondary storm-btn-sm';
      fetchSavedAccounts().catch(() => {});
      setTimeout(() => document.getElementById('login-username')?.focus(), 60);
    }
  };

  window.openStormAuthModal = (mode = 'login') => {
    setAuthModalMode(mode);
    registerAuthModalOpen();
  };

  if (switchToRecovery) {
    switchToRecovery.onclick = (e) => {
      if (e) e.preventDefault();
      setAuthModalMode('recovery');
    };
  }
  if (recoveryBackToLogin) {
    recoveryBackToLogin.onclick = (e) => {
      if (e) e.preventDefault();
      setAuthModalMode('login');
    };
  }
  if (recSendTelegramBtn) {
    recSendTelegramBtn.onclick = async () => {
      const loginVal = (document.getElementById('rec-login')?.value || '').trim();
      const origText = recSendTelegramBtn.textContent;
      recSendTelegramBtn.disabled = true;
      recSendTelegramBtn.textContent = 'Отправка...';
      try {
        await requestTelegramPasswordReset(loginVal);
        document.getElementById('rec-code')?.focus();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        recSendTelegramBtn.disabled = false;
        recSendTelegramBtn.textContent = origText;
      }
    };
  }
  if (recoveryForm) {
    recoveryForm.onsubmit = async (e) => {
      e.preventDefault();
      const loginVal = (document.getElementById('rec-login')?.value || '').trim();
      const codeVal = (document.getElementById('rec-code')?.value || '').trim();
      const passVal = (document.getElementById('rec-new-password')?.value || '').trim();
      const submitBtn = document.getElementById('rec-submit-btn');
      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Сброс пароля...';
      }
      try {
        await confirmPasswordReset(loginVal, codeVal, passVal);
        recoveryForm.reset();
        setAuthModalMode('login');
        closeAuthModal();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    };
  }

  if (loginModalBtn && authModal) {
    loginModalBtn.onclick = () => window.openStormAuthModal('login');
  }

  if (authTabLogin) authTabLogin.onclick = () => setAuthModalMode('login');
  if (authTabRegister) authTabRegister.onclick = () => setAuthModalMode('register');

  if (switchToRegister && switchToLogin) {
    switchToRegister.onclick = (e) => {
      if (e) e.preventDefault();
      setAuthModalMode('register');
    };
    switchToLogin.onclick = (e) => {
      if (e) e.preventDefault();
      setAuthModalMode('login');
    };
  }

  if (openTvCodeBtn && tvCodeContainer) {
    openTvCodeBtn.onclick = () => {
      if (loginForm) loginForm.style.display = 'none';
      if (registerForm) registerForm.style.display = 'none';
      tvCodeContainer.style.display = 'block';
      if (authModalTitle) authModalTitle.textContent = 'Вход по коду с ТВ';
      startTvDeviceCodeSession();
    };
  }

  if (tvCodeBackBtn && tvCodeContainer) {
    tvCodeBackBtn.onclick = () => {
      stopTvDeviceCodeSession();
      tvCodeContainer.style.display = 'none';
      if (loginForm) loginForm.style.display = 'block';
      if (authModalTitle) authModalTitle.textContent = t('auth_login');
    };
  }

  if (tvCodeRefreshBtn) {
    tvCodeRefreshBtn.onclick = () => {
      startTvDeviceCodeSession();
    };
  }

  // Отправка формы логина
  if (loginForm) {
    loginForm.onsubmit = async (e) => {
      e.preventDefault();
      const loginInput = document.getElementById('login-username');
      const passInput = document.getElementById('login-password');
      const loginVal = (loginInput?.value || '').trim();
      const passVal = (passInput?.value || '').trim();
      const submitBtn = loginForm.querySelector('button[type="submit"]');
      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Вход...';
      }
      try {
        await login(loginVal, passVal);
        closeAuthModal();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    };
  }

  // Гостевой вход без пароля
  const guestLoginBtn = document.getElementById('guest-login-btn');
  if (guestLoginBtn) {
    guestLoginBtn.onclick = () => {
      loginAsGuest();
      closeAuthModal();
    };
  }

  // Отправка формы регистрации
  if (registerForm) {
    registerForm.onsubmit = async (e) => {
      e.preventDefault();
      const userVal = (document.getElementById('reg-username')?.value || '').trim();
      const emailVal = (document.getElementById('reg-email')?.value || '').trim();
      const passVal = (document.getElementById('reg-password')?.value || '').trim();
      const submitBtn = document.getElementById('register-submit-btn') || registerForm.querySelector('button[type="submit"]');
      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Создание аккаунта...';
      }
      try {
        await register(userVal, emailVal, passVal);
        registerForm.reset();
        setAuthModalMode('login');
        closeAuthModal();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    };
  }

  // Кнопка профиля (для зарегистрированных пользователей и гостей)
  const profileBtn = document.getElementById('user-profile-btn');
  if (profileBtn) {
    profileBtn.onclick = () => openProfileModal();
  }

  const headerProfileBtn = document.getElementById('header-profile-btn');
  if (headerProfileBtn) {
    headerProfileBtn.onclick = () => openProfileModal();
  }

  // Кнопка выхода
  const logoutBtn = document.getElementById('profile-logout-btn');
  if (logoutBtn) {
    logoutBtn.onclick = () => {
      logout();
      closeProfileModal();
    };
  }
}

// -------------------------------------------------------------
// ВИДЕОПРЕВЬЮ ПРИ НАВЕДЕНИИ КУРСОРА (VIDEO HOVER PREVIEW)
// -------------------------------------------------------------
let activeHoverPreviewEl = null;

function showCardHoverPreview(card, item) {
  clearTimeout(hoverCloseTimer);
  hideCardHoverPreview();

  // На мобильных, сенсорных, Smart TV и слабых устройствах превью строго отключено
  if (
    window.innerWidth <= 768 ||
    window.matchMedia('(pointer: coarse)').matches ||
    document.body?.classList.contains('tv-mode') ||
    isLowPowerDevice()
  ) {
    return;
  }

  if (!card || !card.isConnected || !card.matches(':hover')) {
    return;
  }

  const rect = card.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const preview = document.createElement('div');
  preview.className = 'media-hover-preview-popup';
  preview.style.visibility = 'hidden';
  document.body.appendChild(preview);

  const popupWidth = 380;
  const margin = 14;

  // Умное позиционирование: размещаем рядом с карточкой, не выходя за пределы экрана
  let left = rect.right + margin;
  if (left + popupWidth > window.innerWidth - margin) {
    left = rect.left - popupWidth - margin;
  }
  if (left < margin) {
    left = Math.max(margin, Math.min(window.innerWidth - popupWidth - margin, rect.left + (rect.width - popupWidth) / 2));
  }

  const popupHeight = preview.offsetHeight || 380;
  let top = rect.top + window.scrollY;
  const viewportTop = window.scrollY + margin;
  const viewportBottom = window.scrollY + window.innerHeight - popupHeight - margin;

  if (top > viewportBottom) {
    top = Math.max(viewportTop, viewportBottom);
  }
  if (top < viewportTop) {
    top = viewportTop;
  }

  preview.style.top = `${top}px`;
  preview.style.left = `${left}px`;
  preview.style.width = `${popupWidth}px`;
  preview.style.visibility = 'visible';

  const formattedTitle = formatMediaTitle(item);
  const sourceName = getSourceName(item);
  const rawGenres = Array.isArray(item.genres) ? item.genres : (typeof item.genres === 'string' ? item.genres.split(/[,/]/).map(g => g.trim()) : []);
  const genres = rawGenres.slice(0, 4);

  const previewYr = getMediaYear(item) || item.year || '';
  const previewCat = getMediaCategoryLabel(item, item.media_type);

  const isUpcoming = isUpcomingMediaItem(item);

  const isStubDesc = (txt) => {
    if (!txt || typeof txt !== 'string') return true;
    const s = txt.trim();
    if (s.length < 55) return true;
    return /просмотр (?:фильма|сериала|онлайн) в высоком качестве|превосходное качество видео|официальный лицензионный релиз|медиатека vk видео|аниме доступно для онлайн|фильм доступен для онлайн/i.test(s);
  };

  const hasRealDesc = !isStubDesc(item.description);
  const previewDesc = isUpcoming
    ? `Официальная премьера ожидается в ${previewYr || 'скоро'} году. Добавьте в «Буду смотреть», чтобы не пропустить цифровой релиз и 4K стримы.`
    : (hasRealDesc ? item.description : 'Загрузка описания сюжета...');

  preview.innerHTML = `
    <!-- Верхняя строка плашек -->
    <div class="hover-preview-top-row">
      <div class="hover-preview-badges-left">
        ${renderQualityBadgeHtml(item, { isUpcoming })}
        ${item.user_status ? getStatusBadge(item.user_status) : ''}
      </div>
      <div class="hover-preview-badges-right">
        ${previewYr ? `<span class="storm-badge" style="background:var(--bg-tertiary);border-color:var(--border-subtle);color:var(--text-secondary);">${previewYr}</span>` : ''}
        ${formatSafeRating(item.rating) ? `<span class="storm-badge storm-badge-rating">★ ${formatSafeRating(item.rating)}</span>` : ''}
      </div>
    </div>

    <!-- Название и оригинальное название -->
    <div>
      <h4 class="hover-preview-title" title="${formattedTitle}">${formattedTitle}</h4>
      ${item.original_title ? `<div class="hover-preview-orig-title">${item.original_title}</div>` : ''}
    </div>

    <!-- Метаданные и теги жанров -->
    <div class="hover-preview-meta-row">
      <span style="display:inline-flex;align-items:center;gap:4px;">${_sourceIco(item.source || 'all', 13)} ${sourceName}</span>
      <span>- ${previewCat}</span>
      ${genres.length > 0 ? `
        <div class="hover-preview-tags">
          ${genres.map(g => `<span class="hover-preview-tag">${g}</span>`).join('')}
        </div>
      ` : ''}
    </div>

    <!-- Синопсис / описание -->
    <p class="hover-preview-desc">${previewDesc}</p>

    <!-- Кнопки действий -->
    <div class="hover-preview-actions">
      <button type="button" class="storm-btn storm-btn-primary storm-btn-sm hover-watch-btn">${_ico('play', 13)} Смотреть</button>
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm hover-room-btn" title="Совместный просмотр в кинозале">${_ico('users', 14)} Кинозал</button>
    </div>

    <!-- Быстрый выбор статуса просмотра -->
    <div class="hover-preview-status-row">
      <span class="hover-preview-status-label">Статус:</span>
      <div class="hover-preview-status-btns">
        <button type="button" class="hover-status-btn ${item.user_status === 'watching' ? 'active' : ''}" data-status="watching" title="Смотрю">${getStatusIconSvg('watching', { size: 15, animated: item.user_status === 'watching' })}</button>
        <button type="button" class="hover-status-btn ${item.user_status === 'planned' ? 'active' : ''}" data-status="planned" title="В планах">${getStatusIconSvg('planned', { size: 15, animated: item.user_status === 'planned' })}</button>
        <button type="button" class="hover-status-btn ${item.user_status === 'completed' ? 'active' : ''}" data-status="completed" title="Просмотрено">${getStatusIconSvg('completed', { size: 15, animated: item.user_status === 'completed' })}</button>
        <button type="button" class="hover-status-btn ${item.user_status === 'favorite' ? 'active' : ''}" data-status="favorite" title="Любимое">${getStatusIconSvg('favorite', { size: 15, animated: item.user_status === 'favorite' })}</button>
        <button type="button" class="hover-status-btn ${item.user_status === 'on_hold' ? 'active' : ''}" data-status="on_hold" title="Отложено">${getStatusIconSvg('on_hold', { size: 15, animated: item.user_status === 'on_hold' })}</button>
      </div>
    </div>
  `;

  activeHoverPreviewEl = preview;

  // Если у карточки отсутствует реальное описание сюжета - мгновенно подгружаем его с сервера и кэшируем
  if (!isUpcoming && !hasRealDesc && item) {
    window.__STORM_HOVER_SYNOPSIS_CACHE__ = window.__STORM_HOVER_SYNOPSIS_CACHE__ || new Map();
    const cacheKey = `${item.source || 'all'}_${item.id || ''}_${item.title || ''}`;
    const applyLoadedDetails = (det) => {
      if (!det) return;
      if (det.description && !isStubDesc(det.description)) {
        item.description = det.description;
      }
      if (det.original_title && !item.original_title) item.original_title = det.original_title;
      if (getSafeNumericRating(det.rating) > 0 && getSafeNumericRating(item.rating) === 0) item.rating = getSafeNumericRating(det.rating);
      if (Array.isArray(det.genres) && det.genres.length > 0) item.genres = det.genres;
      if (preview.isConnected) {
        const descEl = preview.querySelector('.hover-preview-desc');
        if (descEl) {
          descEl.textContent = item.description || (previewCat.toLowerCase().includes('сериал')
            ? 'Захватывающий многосерийный проект с проработанным сюжетом и русским дубляжем.'
            : 'Увлекательный полнометражный фильм с профессиональным русским дубляжем.');
        }
      }
    };

    if (window.__STORM_HOVER_SYNOPSIS_CACHE__.has(cacheKey)) {
      applyLoadedDetails(window.__STORM_HOVER_SYNOPSIS_CACHE__.get(cacheKey));
    } else {
      const qParams = new URLSearchParams({
        id: String(item.id || ''),
        source: String(item.source || 'fanfilm4k'),
        title: String(item.title || ''),
        year: String(previewYr || ''),
        media_type: String(item.media_type || ''),
        url: String(item.link || item.fanfilm_4k_url || '')
      });
      fetch(`/api/media/item?${qParams.toString()}`)
        .then(r => r.ok ? r.json() : null)
        .then(det => {
          if (det) {
            window.__STORM_HOVER_SYNOPSIS_CACHE__.set(cacheKey, det);
            applyLoadedDetails(det);
          }
        })
        .catch(() => {});
    }
  }

  // Удерживаем попап при наведении курсора на него
  preview.onmouseenter = () => {
    clearTimeout(hoverCloseTimer);
  };

  // Закрываем с задержкой при уходе курсора
  preview.onmouseleave = () => {
    clearTimeout(hoverCloseTimer);
    hoverCloseTimer = setTimeout(() => {
      hideCardHoverPreview();
    }, 280);
  };

  const watchBtn = preview.querySelector('.hover-watch-btn');
  if (watchBtn) {
    watchBtn.onclick = (e) => {
      e.stopPropagation();
      clearTimeout(hoverCloseTimer);
      hideCardHoverPreview();
      openPlayerModal(item);
    };
  }

  const roomBtn = preview.querySelector('.hover-room-btn');
  if (roomBtn) {
    roomBtn.onclick = async (e) => {
      e.stopPropagation();
      clearTimeout(hoverCloseTimer);
      hideCardHoverPreview();
      const code = await createWatchRoom(item);
      if (code) {
        showToast(`Кинокомната создана! Код: ${code}`, 'success');
      }
    };
  }

  const statusBtns = preview.querySelectorAll('.hover-status-btn');
  statusBtns.forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      clearTimeout(hoverCloseTimer);
      const clickedStatus = btn.dataset.status;
      const isCurrentlyActive = item.user_status === clickedStatus || btn.classList.contains('active');
      const finalStatus = isCurrentlyActive ? 'none' : clickedStatus;

      const res = await saveBookmarkStatus(item, finalStatus);
      if (res) {
        if (finalStatus === 'none') {
          item.user_status = null;
          statusBtns.forEach(b => b.classList.remove('active'));

          // Удаляем плашку статуса на самом попапе
          const badgesLeft = preview.querySelector('.hover-preview-badges-left');
          if (badgesLeft) {
            const oldBadge = badgesLeft.querySelector('.media-card-status-badge');
            if (oldBadge) oldBadge.remove();
          }

          // Удаляем плашку статуса на исходной карточке (сетка)
          const cardPoster = card.querySelector('.media-card-poster');
          if (cardPoster) {
            const oldCardBadge = cardPoster.querySelector('.media-card-status-badge');
            if (oldCardBadge) oldCardBadge.remove();
            const oldWatchedTag = cardPoster.querySelector('.media-card-watched-tag');
            if (oldWatchedTag) oldWatchedTag.remove();
          }

          // Удаляем плашку статуса на исходной карточке (список)
          const detailedHeaderDiv = card.querySelector('.media-detailed-header > div:last-child');
          if (detailedHeaderDiv) {
            const oldCardBadge = detailedHeaderDiv.querySelector('.media-card-status-badge');
            if (oldCardBadge) oldCardBadge.remove();
          }

          // Мгновенное динамическое удаление карточки из DOM во вкладке закладок (только если не активен поиск)
          if (currentTab === 'bookmarks' && (!searchQuery || searchQuery.trim().length < 2)) {
            hideCardHoverPreview();
            card.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
            card.style.opacity = '0';
            card.style.transform = 'scale(0.85)';
            setTimeout(() => {
              card.remove();
              const container = document.getElementById('media-render-container');
              if (container && container.querySelectorAll('.media-card, .media-detailed-card, tr[data-idx]').length === 0) {
                container.innerHTML = `
                  <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: var(--text-muted);">
                    <div style="display: inline-flex; margin-bottom: 12px;">${_ico('bookmark', 40)}</div>
                    <h3>Закладок пока нет</h3>
                    <p>Добавляйте фильмы и сериалы в закладки для быстрого доступа</p>
                  </div>
                `;
              }
            }, 300);
          }
        } else {
          item.user_status = finalStatus;
          statusBtns.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');

          // Обновляем плашку статуса на самом попапе
          const badgesLeft = preview.querySelector('.hover-preview-badges-left');
          if (badgesLeft) {
            const oldBadge = badgesLeft.querySelector('.media-card-status-badge');
            if (oldBadge) oldBadge.remove();
            badgesLeft.insertAdjacentHTML('beforeend', getStatusBadge(finalStatus));
          }

          // Обновляем плашку статуса на исходной карточке (сетка)
          const cardPoster = card.querySelector('.media-card-poster');
          if (cardPoster) {
            const oldCardBadge = cardPoster.querySelector('.media-card-status-badge');
            if (oldCardBadge) oldCardBadge.remove();
            const overlay = cardPoster.querySelector('.media-card-overlay');
            const badgeHtml = `<div class="media-card-status-badge">${getStatusBadge(finalStatus)}</div>`;
            if (overlay) {
              overlay.insertAdjacentHTML('beforebegin', badgeHtml);
            } else {
              cardPoster.insertAdjacentHTML('beforeend', badgeHtml);
            }
            const topRight = cardPoster.querySelector('.media-card-top-right');
            if (topRight) {
              const oldWatchedTag = topRight.querySelector('.media-card-watched-tag');
              if (oldWatchedTag) {
                oldWatchedTag.remove();
              }
            }
          }

          // Обновляем плашку статуса на исходной карточке (список)
          const detailedHeaderDiv = card.querySelector('.media-detailed-header > div:last-child');
          if (detailedHeaderDiv) {
            const oldCardBadge = detailedHeaderDiv.querySelector('.media-card-status-badge');
            if (oldCardBadge) oldCardBadge.remove();
            detailedHeaderDiv.insertAdjacentHTML('beforeend', getStatusBadge(finalStatus));
          }
        }
      }
    };
  });
}

function hideCardHoverPreview() {
  if (!activeHoverPreviewEl && !hoverCloseTimer) return;
  if (hoverCloseTimer) {
    clearTimeout(hoverCloseTimer);
    hoverCloseTimer = null;
  }
  if (activeHoverPreviewEl) {
    activeHoverPreviewEl.remove();
    activeHoverPreviewEl = null;
  }
}

window.addEventListener('touchstart', hideCardHoverPreview, { passive: true });

// Hover Intent Prefetching (220 ms) & Instant Player Open
let hoverPrefetchTimer = null;
let currentPrefetchedCard = null;

function triggerCardHoverPrefetch(card) {
  if (!card || !card.isConnected) return;
  const item = card._mediaItem || {
    id: card.dataset.id,
    source: card.dataset.source,
    title: card.dataset.title,
    year: card.dataset.year,
    link: card.dataset.link || card.dataset.url,
    poster: card.dataset.poster,
    media_type: card.dataset.mediaType || card.dataset.type,
    fanfilm_4k_url: card.dataset.fanfilm4kUrl
  };
  if (item && (item.id || item.title)) {
    if (typeof window.prefetchStormMediaItem === 'function') {
      window.prefetchStormMediaItem(item);
    } else if (typeof loadPlayerModule === 'function') {
      loadPlayerModule().then(m => {
        if (m && typeof m.prefetchMediaItemDetails === 'function') {
          m.prefetchMediaItemDetails(item);
        }
      }).catch(() => {});
    }
  }
}

function isTvModePrefetchDisabled() {
  try {
    return Boolean(
      (document.body && document.body.classList.contains('tv-mode')) ||
      window.StormAndroidBridge?.isTvDevice?.() ||
      window.StormNativeApp?.isTvDevice?.()
    );
  } catch (_) {
    return false;
  }
}

document.addEventListener('pointerover', (e) => {
  if (isTvModePrefetchDisabled()) return;
  const card = e.target.closest('.media-card, .media-detailed-card, tbody tr');
  if (!card || card === currentPrefetchedCard) return;
  clearTimeout(hoverPrefetchTimer);
  currentPrefetchedCard = card;
  hoverPrefetchTimer = setTimeout(() => {
    triggerCardHoverPrefetch(card);
  }, 120);
}, { passive: true });

document.addEventListener('pointerout', (e) => {
  const card = e.target.closest('.media-card, .media-detailed-card, tbody tr');
  if (card && card === currentPrefetchedCard && (!e.relatedTarget || !card.contains(e.relatedTarget))) {
    clearTimeout(hoverPrefetchTimer);
    currentPrefetchedCard = null;
  }
}, { passive: true });

document.addEventListener('focusin', (e) => {
  // P1-202: Skip eager focusin prefetch in body.tv-mode so fast D-Pad scrolling on Cortex-A35 fires zero wasted /api/media/item calls
  if (isTvModePrefetchDisabled()) {
    clearTimeout(hoverPrefetchTimer);
    currentPrefetchedCard = null;
    return;
  }
  const card = e.target.closest('.media-card, .media-detailed-card, tbody tr');
  if (!card) return;
  clearTimeout(hoverPrefetchTimer);
  currentPrefetchedCard = card;
  hoverPrefetchTimer = setTimeout(() => {
    triggerCardHoverPrefetch(card);
  }, 220);
}, { passive: true });

// -------------------------------------------------------------
// PWA И SERVICE WORKER
// -------------------------------------------------------------
let deferredInstallPrompt = null;

function initPwaServiceWorker() {
  if ('serviceWorker' in navigator && !window.__STORM_SW_MANAGED__ && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register(`/sw.js?v=${STORM_ASSET_VER}`, { updateViaCache: 'none' }).catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    deferredInstallPrompt = e;
    const pwaBtn = document.getElementById('pwa-install-btn');
    if (pwaBtn) {
      pwaBtn.style.display = 'inline-flex';
      pwaBtn.onclick = async () => {
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          const { outcome } = await deferredInstallPrompt.userChoice;
          if (outcome === 'accepted') {
            trackClientAction('install_pwa');
            showToast('Приложение STORM MULTIMEDIA установлено!', 'success');
          }
          pwaBtn.style.display = 'none';
          deferredInstallPrompt = null;
        }
      };
    }
  });
}

// -------------------------------------------------------------
// НОВЫЕ КИБЕР-ФУНКЦИИ И ИНТЕГРАЦИИ
// -------------------------------------------------------------
function initNewCyberFeatures() {
  // 1. Smart TV и геймпад (мгновенно для ТВ/APK, отложенно для браузера ПК/смартфона)
  initFormFactorEngine();
  const needsImmediateTv = isStormNativeApp() ||
    localStorage.getItem('storm_tv_mode') === 'true' ||
    /TV|AFT|BRAVIA|Web0S|Tizen|MiBOX/i.test(navigator.userAgent || '');
  if (needsImmediateTv) {
    initGamepadAndTvMode();
  } else {
    setTimeout(() => initGamepadAndTvMode(), 350);
    window.addEventListener('gamepadconnected', () => initGamepadAndTvMode(), { once: true });
  }
  const tvBtn = document.getElementById('toggle-tv-mode-btn');
  if (tvBtn) {
    tvBtn.onclick = () => toggleTvMode();
  }

  // 2. Голосовой ассистент
  initVoiceAssistant({
    onSearch: (query) => {
      const input = document.getElementById('global-search-input');
      if (input) input.value = query;
      searchQuery = query;
      currentPage = 1;
      executeSearch();
    },
    onTabSwitch: (tab) => switchTab(tab),
    onThemeSwitch: (theme) => setTheme(theme),
    onRandomMedia: () => {
      if (currentItems.length > 0) {
        const item = currentItems[Math.floor(Math.random() * currentItems.length)];
        openPlayerModal(item);
      }
    }
  });

  const micBtn = document.getElementById('voice-search-btn');
  if (micBtn) {
    micBtn.onclick = toggleVoiceListening;
  }

  // 3. Синхронизация и бэкап (доступна из Настроек, Профиля и Мобильного меню)
  const openSyncModal = () => {
    const syncModal = document.getElementById('sync-modal');
    if (syncModal) {
      syncModal.classList.add('is-open');
      renderSyncModalContent(document.getElementById('sync-modal-body'));
    }
  };
  window.openStormSyncModal = openSyncModal;
  const syncBtn = document.getElementById('header-sync-btn');
  if (syncBtn) {
    syncBtn.onclick = openSyncModal;
  }

  // 4. Кинокомнаты (Watch Together): единая разметка #rooms-modal, мониторинг и управление для админа
  const roomsModal = document.getElementById('rooms-modal');
  const joinBtn = document.getElementById('join-room-submit-btn');
  const joinInput = document.getElementById('join-room-code-input');
  const createRoomBtn = document.getElementById('create-new-room-btn');
  const createRoomTitleInput = document.getElementById('create-room-title-input');
  const createRoomPrivateCheckbox = document.getElementById('create-room-private-checkbox');
  const createRoomControlGroup = document.getElementById('create-room-control-mode-group');
  const publicCardTitleEl = document.getElementById('rooms-public-card-title');
  const sweepInactiveBtn = document.getElementById('rooms-sweep-inactive-btn');
  const publicRefreshBtn = document.getElementById('rooms-public-refresh-btn');
  const publicListEl = document.getElementById('rooms-public-list');

  let roomsModalAutoRefreshTimer = null;

  const formatRoomTimestamp = (ts) => {
    const d = new Date(Number(ts) || ts || Date.now());
    if (Number.isNaN(d.getTime())) return '-';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}.${mm}.${yyyy} ${hh}:${min}`;
  };

  const formatRoomRelative = (ts) => {
    const ms = Number(ts) || new Date(ts).getTime();
    if (!ms || Number.isNaN(ms)) return 'недавно';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'только что';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} мин. назад`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours} ч. назад`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} д. назад`;
  };

  const formatRoomCountdown = (ms) => {
    const rem = Math.max(0, Number(ms) || 0);
    if (rem < 60000) return '< 1 мин.';
    const totalMin = Math.floor(rem / 60000);
    const hours = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    if (hours > 0) return mins > 0 ? `${hours} ч. ${mins} мин.` : `${hours} ч.`;
    return `${mins} мин.`;
  };

  const formatViewersCount = (n) => {
    const count = Math.max(0, Math.floor(Number(n) || 0));
    const mod100 = count % 100;
    const mod10 = count % 10;
    if (mod100 >= 11 && mod100 <= 14) return `${count} зрителей`;
    if (mod10 === 1) return `${count} зритель`;
    if (mod10 >= 2 && mod10 <= 4) return `${count} зрителя`;
    return `${count} зрителей`;
  };

  const stopRoomsModalAutoRefresh = () => {
    if (roomsModalAutoRefreshTimer) {
      clearInterval(roomsModalAutoRefreshTimer);
      roomsModalAutoRefreshTimer = null;
    }
  };

  const closeRoomsModal = () => {
    stopRoomsModalAutoRefresh();
    if (roomsModal) roomsModal.classList.remove('is-open');
  };

  const hasActiveRoomInlineEditor = () => Boolean(
    roomsModal && roomsModal.querySelector('.room-inline-rename-input, .room-inline-confirm-row')
  );

  const startRoomsModalAutoRefresh = () => {
    stopRoomsModalAutoRefresh();
    roomsModalAutoRefreshTimer = setInterval(() => {
      if (!roomsModal || !roomsModal.classList.contains('is-open')) {
        stopRoomsModalAutoRefresh();
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) return;
      if (hasActiveRoomInlineEditor()) return;
      refreshPublicWatchRoomsList({ silent: true });
    }, 15000);
  };

  if (createRoomControlGroup) {
    createRoomControlGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wt-cmode]');
      if (!btn || !createRoomControlGroup.contains(btn)) return;
      const val = btn.dataset.wtCmode === 'everyone' ? 'everyone' : 'host_only';
      createRoomControlGroup.dataset.controlMode = val;
      createRoomControlGroup.querySelectorAll('[data-wt-cmode]').forEach(b => {
        const act = b === btn;
        b.classList.toggle('active', act);
        b.setAttribute('aria-pressed', act ? 'true' : 'false');
      });
    });
  }

  const refreshPublicWatchRoomsList = async ({ silent = false } = {}) => {
    const listEl = publicListEl || document.getElementById('rooms-public-list');
    if (!listEl) return;
    if (!silent) {
      listEl.innerHTML = `<div class="rooms-public-empty">${escapeHtml(t('wt_public_rooms_loading') || 'Загрузка активных кинозалов...')}</div>`;
    }
    try {
      const wt = await ensureWatchTogetherModule();
      let snapshot = null;
      if (typeof wt.fetchWatchRoomsSnapshot === 'function') {
        snapshot = await wt.fetchWatchRoomsSnapshot();
      } else {
        const fallbackRooms = await fetchPublicWatchRooms();
        snapshot = { rooms: Array.isArray(fallbackRooms) ? fallbackRooms : [], isAdmin: false };
      }
      const isAdmin = Boolean(snapshot?.isAdmin);
      const rooms = Array.isArray(snapshot?.rooms) ? snapshot.rooms : (Array.isArray(snapshot) ? snapshot : []);

      if (publicCardTitleEl) {
        publicCardTitleEl.textContent = isAdmin ? 'Все кинозалы (мониторинг)' : 'Открытые кинозалы онлайн';
      }
      if (sweepInactiveBtn) {
        sweepInactiveBtn.style.display = isAdmin ? '' : 'none';
      }

      if (rooms.length === 0) {
        listEl.innerHTML = `<div class="rooms-public-empty">${escapeHtml(isAdmin
          ? 'Сейчас нет активных или ожидающих автозакрытия кинозалов.'
          : (t('wt_public_rooms_empty') || 'Открытых кинозалов пока нет - создайте свой или подключитесь по коду.'))}</div>`;
        return;
      }

      listEl.innerHTML = rooms.map(r => {
        const rawCode = String(r.code || '').trim().toUpperCase();
        const safeCode = escapeHtml(rawCode);
        const rawRoomTitle = String(r.roomName || r.title || r.mediaTitle || r.media?.title || rawCode).trim();
        const safeRoomTitle = escapeHtml(rawRoomTitle);
        const rawMediaTitle = String(r.mediaTitle || r.media?.title || '').trim();
        const showMediaSub = Boolean(rawMediaTitle && rawMediaTitle.toLowerCase() !== rawRoomTitle.toLowerCase());
        const safeMediaSub = escapeHtml(rawMediaTitle);
        const safeHostName = escapeHtml(r.hostName || 'Хост');
        const viewerCount = Number(r.viewerCount ?? r.participantsCount ?? 0);
        const isActiveNow = typeof r.isActiveNow === 'boolean' ? r.isActiveNow : viewerCount > 0;
        const lastActivityAt = r.lastActivityAt || r.updatedAt || r.createdAt || Date.now();
        const lastActivityMs = Number(lastActivityAt) || new Date(lastActivityAt).getTime() || Date.now();
        const expiresInMs = typeof r.expiresInMs === 'number'
          ? r.expiresInMs
          : Math.max(0, 86400000 - (Date.now() - lastActivityMs));
        const rawPoster = r.poster || r.media?.poster || '';
        const posterSrc = rawPoster
          ? getSafePosterUrl(rawPoster, rawMediaTitle || rawRoomTitle, '', { width: 120 })
          : 'assets/favicon.svg';

        const statusLineHtml = isActiveNow
          ? `<span class="room-live-dot"></span><span class="room-status-live">Активна сейчас - ${escapeHtml(formatViewersCount(viewerCount))}</span>`
          : `<span class="room-idle-dot"></span><span class="room-status-idle">Последняя активность: ${escapeHtml(formatRoomTimestamp(lastActivityMs))} (${escapeHtml(formatRoomRelative(lastActivityMs))})</span>${isAdmin ? `<span class="room-badge-meta room-autoclose-badge">Автозакрытие через ${escapeHtml(formatRoomCountdown(expiresInMs))}</span>` : ''}`;

        return `
          <div class="rooms-public-item" data-room-card="${safeCode}">
            <div class="rooms-public-item-main">
              <div class="rooms-public-item-info">
                <img class="rooms-public-item-poster" src="${escapeHtml(posterSrc)}" alt="" width="36" height="50" style="width: 36px; height: 50px; object-fit: cover; border-radius: 4px; flex-shrink: 0;" onerror="this.src='assets/favicon.svg'">
                <div class="rooms-public-item-body">
                  <div class="rooms-public-item-title-row">
                    <span class="rooms-public-item-title" title="${safeRoomTitle}">${safeRoomTitle}</span>
                    <span class="room-badge-meta">${safeCode}</span>
                    ${r.isPrivate ? `<span class="room-badge-private">${_ico('lock', 11)} Приватная</span>` : ''}
                    ${r.isLocked ? `<span class="room-badge-meta">${_ico('shield', 11)} Закрыт вход</span>` : ''}
                    ${r.controlMode === 'everyone' ? `<span class="room-badge-meta">${_ico('users', 11)} Все участники</span>` : ''}
                  </div>
                  ${showMediaSub ? `<div style="font-size: 11.5px; color: var(--text-secondary, var(--muted)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${safeMediaSub}">${safeMediaSub}</div>` : ''}
                  <div style="font-size: 11px; color: var(--muted, var(--text-muted));">Хост: ${safeHostName}</div>
                  <div class="room-status-line">${statusLineHtml}</div>
                </div>
              </div>
              <div class="room-admin-actions">
                <button type="button" class="storm-btn storm-btn-primary storm-btn-xs wt-join-public-room-btn" data-room-code="${safeCode}">${escapeHtml(t('wt_room_join_btn') || 'Войти')}</button>
                ${isAdmin ? `
                  <button type="button" class="storm-btn storm-btn-secondary storm-btn-xs" data-admin-rename-room="${safeCode}" data-current-title="${safeRoomTitle}" title="Переименовать комнату">${_ico('edit', 13)} <span>Переименовать</span></button>
                  <button type="button" class="storm-btn storm-btn-danger storm-btn-xs" data-admin-close-room="${safeCode}" title="Закрыть комнату">${_ico('power', 13)} <span>Закрыть</span></button>
                ` : ''}
              </div>
            </div>
            <div class="room-inline-slot" data-room-inline-slot="${safeCode}" style="display: none;"></div>
          </div>
        `;
      }).join('');

      const closeAllInlineSlots = () => {
        listEl.querySelectorAll('.room-inline-slot').forEach(slot => {
          slot.style.display = 'none';
          slot.innerHTML = '';
        });
      };

      listEl.querySelectorAll('.wt-join-public-room-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.roomCode || '';
          if (code) {
            joinWatchRoom(code);
            closeRoomsModal();
          }
        });
      });

      if (isAdmin) {
        listEl.querySelectorAll('[data-admin-rename-room]').forEach(btn => {
          btn.addEventListener('click', () => {
            const code = btn.dataset.adminRenameRoom || '';
            const curTitle = btn.dataset.currentTitle || '';
            const card = btn.closest('.rooms-public-item');
            const slot = card?.querySelector('.room-inline-slot');
            if (!code || !slot) return;
            const alreadyOpen = Boolean(slot.querySelector('.room-inline-rename-row'));
            closeAllInlineSlots();
            if (alreadyOpen) return;

            slot.style.display = 'block';
            slot.innerHTML = `
              <div class="room-inline-rename-row">
                <input type="text" class="storm-input room-inline-rename-input" maxlength="80" value="${escapeHtml(curTitle)}" placeholder="Новое название кинозала">
                <button type="button" class="storm-btn storm-btn-primary storm-btn-xs room-inline-rename-save">Сохранить</button>
                <button type="button" class="storm-btn storm-btn-secondary storm-btn-xs room-inline-rename-cancel">Отмена</button>
              </div>
            `;
            const inputEl = slot.querySelector('.room-inline-rename-input');
            const saveBtn = slot.querySelector('.room-inline-rename-save');
            const cancelBtn = slot.querySelector('.room-inline-rename-cancel');
            const closeInline = () => {
              slot.style.display = 'none';
              slot.innerHTML = '';
            };
            const doSave = async () => {
              const newTitle = (inputEl?.value || '').trim();
              if (!newTitle) {
                showToast('Введите название комнаты', 'warning');
                inputEl?.focus();
                return;
              }
              if (saveBtn) saveBtn.disabled = true;
              try {
                const mod = await ensureWatchTogetherModule();
                const res = await mod.adminRenameWatchRoom(code, newTitle);
                if (res && res.error) {
                  showToast(String(res.error), 'error');
                  if (saveBtn) saveBtn.disabled = false;
                  return;
                }
                showToast(`Комната ${code} переименована`, 'success');
                closeInline();
                await refreshPublicWatchRoomsList({ silent: true });
              } catch (err) {
                showToast(`Не удалось переименовать комнату: ${err?.message || 'ошибка'}`, 'error');
                if (saveBtn) saveBtn.disabled = false;
              }
            };
            saveBtn?.addEventListener('click', doSave);
            cancelBtn?.addEventListener('click', closeInline);
            inputEl?.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                ev.stopPropagation();
                doSave();
              } else if (ev.key === 'Escape') {
                ev.preventDefault();
                ev.stopPropagation();
                closeInline();
              }
            });
            setTimeout(() => {
              inputEl?.focus({ preventScroll: true });
              inputEl?.select();
            }, 20);
          });
        });

        listEl.querySelectorAll('[data-admin-close-room]').forEach(btn => {
          btn.addEventListener('click', () => {
            const code = btn.dataset.adminCloseRoom || '';
            const card = btn.closest('.rooms-public-item');
            const slot = card?.querySelector('.room-inline-slot');
            if (!code || !slot) return;
            const alreadyOpen = Boolean(slot.querySelector('.room-inline-confirm-row'));
            closeAllInlineSlots();
            if (alreadyOpen) return;

            slot.style.display = 'block';
            slot.innerHTML = `
              <div class="room-inline-confirm-row" tabindex="-1">
                <span>Закрыть комнату ${escapeHtml(code)}?</span>
                <div class="room-admin-actions">
                  <button type="button" class="storm-btn storm-btn-danger storm-btn-xs room-inline-confirm-yes">Да, закрыть</button>
                  <button type="button" class="storm-btn storm-btn-secondary storm-btn-xs room-inline-confirm-cancel">Отмена</button>
                </div>
              </div>
            `;
            const confirmRow = slot.querySelector('.room-inline-confirm-row');
            const yesBtn = slot.querySelector('.room-inline-confirm-yes');
            const cancelBtn = slot.querySelector('.room-inline-confirm-cancel');
            const closeInline = () => {
              slot.style.display = 'none';
              slot.innerHTML = '';
            };
            yesBtn?.addEventListener('click', async () => {
              yesBtn.disabled = true;
              try {
                const mod = await ensureWatchTogetherModule();
                const res = await mod.adminCloseWatchRoom(code);
                if (res && res.error) {
                  showToast(String(res.error), 'error');
                  yesBtn.disabled = false;
                  return;
                }
                showToast(`Комната ${code} закрыта`, 'success');
                closeInline();
                await refreshPublicWatchRoomsList({ silent: true });
              } catch (err) {
                showToast(`Не удалось закрыть комнату: ${err?.message || 'ошибка'}`, 'error');
                yesBtn.disabled = false;
              }
            });
            cancelBtn?.addEventListener('click', closeInline);
            confirmRow?.addEventListener('keydown', (ev) => {
              if (ev.key === 'Escape') {
                ev.preventDefault();
                ev.stopPropagation();
                closeInline();
              }
            });
            setTimeout(() => yesBtn?.focus({ preventScroll: true }), 20);
          });
        });
      }
    } catch (_) {
      if (!silent) {
        listEl.innerHTML = `<div class="rooms-public-empty">${escapeHtml(t('wt_public_rooms_empty') || 'Сейчас нет открытых кинозалов.')}</div>`;
      }
    }
  };

  if (publicRefreshBtn) {
    publicRefreshBtn.addEventListener('click', () => refreshPublicWatchRoomsList());
  }

  if (sweepInactiveBtn) {
    sweepInactiveBtn.addEventListener('click', async () => {
      sweepInactiveBtn.disabled = true;
      try {
        const wt = await ensureWatchTogetherModule();
        const res = await wt.adminSweepInactiveRooms('all_empty');
        if (res && res.error) {
          showToast(String(res.error), 'error');
        } else {
          const removed = Number(
            res?.removed ?? res?.closedCount ?? res?.sweptCount ?? res?.count ??
            (Array.isArray(res?.codes) ? res.codes.length : 0)
          );
          showToast(
            removed > 0
              ? `Очищено неактивных кинозалов: ${removed}`
              : 'Неактивных пустых кинозалов не найдено',
            removed > 0 ? 'success' : 'info'
          );
        }
        await refreshPublicWatchRoomsList({ silent: true });
      } catch (err) {
        showToast(`Не удалось очистить неактивные комнаты: ${err?.message || 'ошибка'}`, 'error');
      } finally {
        sweepInactiveBtn.disabled = false;
      }
    });
  }

  if (roomsModal && typeof MutationObserver !== 'undefined') {
    const roomsClassObserver = new MutationObserver(() => {
      if (!roomsModal.classList.contains('is-open')) {
        stopRoomsModalAutoRefresh();
      }
    });
    roomsClassObserver.observe(roomsModal, { attributes: true, attributeFilter: ['class'] });
  }

  window.addEventListener('storm:watch-rooms-changed', () => {
    if (roomsModal && roomsModal.classList.contains('is-open') && !hasActiveRoomInlineEditor()) {
      refreshPublicWatchRoomsList({ silent: true });
    }
  });

  const openRoomsModal = () => {
    if (!roomsModal) return;
    roomsModal.classList.add('is-open');
    refreshPublicWatchRoomsList();
    startRoomsModalAutoRefresh();
    setTimeout(() => joinInput?.focus({ preventScroll: true }), 40);
  };
  window.openStormRoomsModal = openRoomsModal;

  const roomsBtn = document.getElementById('header-rooms-btn');
  if (roomsBtn && roomsModal) {
    roomsBtn.onclick = () => openRoomsModal();
  }

  const submitJoinRoom = () => {
    if (!joinInput) return;
    const code = joinInput.value.trim();
    if (code) {
      joinWatchRoom(code);
      closeRoomsModal();
    } else {
      showToast(t('wt_enter_room_code') || 'Введите код комнаты', 'warning');
    }
  };

  if (joinBtn && joinInput) {
    joinBtn.onclick = submitJoinRoom;
    joinInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitJoinRoom();
      }
    });
  }

  if (createRoomTitleInput && createRoomBtn) {
    createRoomTitleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        createRoomBtn.click();
      }
    });
  }

  if (createRoomBtn) {
    createRoomBtn.onclick = async () => {
      const title = createRoomTitleInput?.value?.trim() || '';
      const isPrivate = Boolean(createRoomPrivateCheckbox?.checked);
      const controlMode = createRoomControlGroup?.dataset?.controlMode === 'everyone' ? 'everyone' : 'host_only';
      const item = currentItems[0] || null;
      const code = await createWatchRoom(item, { title, isPrivate, controlMode });
      if (code) {
        if (createRoomTitleInput) createRoomTitleInput.value = '';
        showToast(`Кинокомната создана! Код: ${code}`, 'success');
        closeRoomsModal();
      }
    };
  }

  // 5. ИИ-советник (STORM NEURAL RECOMMENDER)
  const recBtn = document.getElementById('header-recommender-btn');
  if (recBtn) {
    recBtn.onclick = () => openNeuralRecommenderModal();
  }

  // 6. Календарь релизов и расписание серий
  const calBtn = document.getElementById('header-calendar-btn');
  if (calBtn) {
    calBtn.onclick = () => openReleaseCalendarModal();
  }

  // 7. STORM REMOTE (пульт со смартфона)
  const remBtn = document.getElementById('header-remote-btn');
  if (remBtn) {
    remBtn.onclick = () => openRemoteQrModal();
  }

  // 8. Семейные профили и детский режим
  const famBtn = document.getElementById('header-family-btn');
  if (famBtn) {
    famBtn.onclick = () => openProfileSwitcherModal();
  }

  // Проверка обновлений STORM MULTIMEDIA с GitHub
  const updateBtn = document.getElementById('profile-check-update-btn');
  if (updateBtn) {
    updateBtn.onclick = () => checkForUpdates(true);
  }

  // 9. Мобильное выдвижное меню (Mobile Drawer)
  initMobileDrawer();
  initUnifiedMobileAndSettingsUI();
}

export function updateFamilyProfileHeader() {
  updateFamilyHeaderUI();
}

// -------------------------------------------------------------
// МОБИЛЬНОЕ ВЫДВИЖНОЕ МЕНЮ (MOBILE DRAWER)
// -------------------------------------------------------------
let lastActiveBeforeMobileDrawer = null;

export function openMobileDrawer() {
  const drawerBackdrop = document.getElementById('mobile-drawer-backdrop');
  if (!drawerBackdrop) return;
  if (!drawerBackdrop.classList.contains('is-open') && document.activeElement instanceof HTMLElement) {
    lastActiveBeforeMobileDrawer = document.activeElement;
  }
  drawerBackdrop.classList.add('is-open');
  document.body.classList.add('drawer-open');
  registerEscapeHandler('mobile-drawer', () => {
    const bd = document.getElementById('mobile-drawer-backdrop');
    if (!bd || !bd.classList.contains('is-open')) return false;
    closeMobileDrawer();
    return true;
  });
  document.querySelectorAll('.storm-bottom-nav-item').forEach(b => {
    b.classList.toggle('active', b.dataset.bottomTab === 'more');
  });
  updateMobileDrawerUser();
  updateDrawerSleepUI();
  updateDrawerCacheSize();
  requestAnimationFrame(() => {
    const closeBtn = document.getElementById('mobile-drawer-close-btn');
    if (closeBtn && typeof closeBtn.focus === 'function') {
      try { closeBtn.focus({ preventScroll: true }); } catch (_) { /* storm-monolith handled */ void _; }
    }
  });
}

export function closeMobileDrawer(options = {}) {
  unregisterEscapeHandler('mobile-drawer');
  const drawerBackdrop = document.getElementById('mobile-drawer-backdrop');
  if (!drawerBackdrop) return;
  const wasOpen = drawerBackdrop.classList.contains('is-open');
  drawerBackdrop.classList.remove('is-open');
  document.body.classList.remove('drawer-open');
  // Восстанавливаем подсветку активной вкладки
  document.querySelectorAll('.storm-bottom-nav-item').forEach(b => {
    const bTab = b.dataset.bottomTab;
    let isActive = false;
    if (currentTab === 'home' && bTab === 'home') isActive = true;
    else if (['new', 'movies', 'series', 'cartoons', 'cartoon-series', 'anime-movies', 'anime-series', 'offline'].includes(currentTab) && bTab === 'catalog') isActive = true;
    else if (currentTab === 'bookmarks' && bTab === 'bookmarks') isActive = true;
    b.classList.toggle('active', isActive);
  });
  const target = lastActiveBeforeMobileDrawer;
  lastActiveBeforeMobileDrawer = null;
  if (wasOpen && !options.skipFocusRestore) {
    const restoreEl = (target && target.isConnected) ? target : document.getElementById('mobile-menu-toggle-btn');
    if (restoreEl && typeof restoreEl.focus === 'function') {
      try { restoreEl.focus({ preventScroll: true }); } catch (_) { /* storm-monolith handled */ void _; }
    }
  }
}

export function toggleMobileDrawer() {
  const drawerBackdrop = document.getElementById('mobile-drawer-backdrop');
  if (!drawerBackdrop) return;
  if (drawerBackdrop.classList.contains('is-open')) {
    closeMobileDrawer();
  } else {
    openMobileDrawer();
  }
}

if (typeof window !== 'undefined') {
  window.openMobileDrawer = openMobileDrawer;
  window.closeMobileDrawer = closeMobileDrawer;
  window.toggleMobileDrawer = toggleMobileDrawer;
}

function initMobileDrawer() {
  const drawerBackdrop = document.getElementById('mobile-drawer-backdrop');
  const drawerPanel = document.getElementById('storm-mobile-drawer');
  const openBtn = document.getElementById('mobile-menu-toggle-btn');
  const closeBtn = document.getElementById('mobile-drawer-close-btn');

  if (!drawerBackdrop) return;

  if (openBtn) {
    openBtn.onclick = () => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
      }
      toggleMobileDrawer();
    };
  }

  if (closeBtn) {
    closeBtn.onclick = () => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(10); } catch (_) { /* storm-monolith handled */ void _; }
      }
      closeMobileDrawer();
    };
  }

  drawerBackdrop.addEventListener('click', (e) => {
    if (e.target === drawerBackdrop) closeMobileDrawer();
  });

  // Сенсорные жесты: свайп вправо или вниз для закрытия шторки
  if (drawerPanel) {
    let startX = 0;
    let startY = 0;
    let isTracking = false;

    drawerPanel.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        isTracking = true;
      }
    }, { passive: true });

    drawerPanel.addEventListener('touchend', (e) => {
      if (!isTracking || !e.changedTouches.length) return;
      isTracking = false;
      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const diffX = endX - startX;
      const diffY = endY - startY;

      // Свайп влево (или вправо) на 55+ px для закрытия бокового меню
      if (Math.abs(diffX) > 55 && Math.abs(diffY) < 75) {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
        }
        closeMobileDrawer();
      }
    }, { passive: true });
  }

  const bindDrawerItem = (id, targetAction) => {
    const el = document.getElementById(id);
    if (el) {
      el.onclick = () => {
        closeMobileDrawer();
        closePlayerModal();
        targetAction();
      };
    }
  };

  bindDrawerItem('drawer-recommender-btn', () => openNeuralRecommenderModal());
  bindDrawerItem('drawer-calendar-btn', () => openReleaseCalendarModal());
  bindDrawerItem('drawer-remote-btn', () => openRemoteQrModal());
  bindDrawerItem('drawer-rooms-btn', () => {
    if (typeof window.openStormRoomsModal === 'function') {
      window.openStormRoomsModal();
    } else {
      const roomsModal = document.getElementById('rooms-modal');
      if (roomsModal) roomsModal.classList.add('is-open');
    }
  });
  bindDrawerItem('drawer-sync-btn', () => {
    const syncModal = document.getElementById('sync-modal');
    if (syncModal) {
      syncModal.classList.add('is-open');
      renderSyncModalContent(document.getElementById('sync-modal-body'));
    }
  });
  bindDrawerItem('drawer-profile-settings-btn', () => openProfileModal());

  const authBtn = document.getElementById('mobile-drawer-auth-btn');
  if (authBtn) {
    authBtn.onclick = () => {
      closeMobileDrawer({ skipFocusRestore: true });
      closePlayerModal();
      const user = getUser();
      if (user) {
        openProfileModal();
      } else {
        window.openStormAuthModal?.('login');
      }
    };
  }

  // Синхронизация карточек тем в настройках (обработка клика делегирована theme.js)
  const currentTheme = localStorage.getItem('storm_theme') || 'midnight';
  document.querySelectorAll('.drawer-theme-card').forEach(card => {
    const tName = card.dataset.themeName || card.dataset.drawerTheme;
    card.classList.toggle('active', tName === currentTheme);
  });

  // Быстрый выбор языка
  const langSelect = document.getElementById('uset-lang-select');
  if (langSelect) {
    langSelect.value = localStorage.getItem('storm_lang') || 'ru';
    langSelect.onchange = (e) => {
      setLanguage(e.target.value);
    };
  }

  // Полноэкранный режим (единый маршрут Law 77 через StormHyperion)
  const fsBtn = document.getElementById('mobile-drawer-fs-btn');
  if (fsBtn) {
    const syncDrawerFsBtnText = () => {
      const isFs = Boolean(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.documentElement.classList.contains('storm-fullscreen')
      );
      fsBtn.textContent = isFs ? 'Обычный экран' : (t('uset_btn_fullscreen') || 'Во весь экран');
    };
    syncDrawerFsBtnText();
    fsBtn.onclick = () => {
      if (window.StormHyperion && typeof window.StormHyperion.toggleFullscreen === 'function') {
        window.StormHyperion.toggleFullscreen();
      } else if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
      syncDrawerFsBtnText();
    };
    document.addEventListener('fullscreenchange', syncDrawerFsBtnText);
    document.addEventListener('webkitfullscreenchange', syncDrawerFsBtnText);
  }

  // Пилюли таймера сна в шторке
  document.querySelectorAll('.drawer-sleep-pill').forEach(pill => {
    pill.onclick = async () => {
      const minVal = pill.dataset.sleepMin;
      document.querySelectorAll('.drawer-sleep-pill').forEach(p => p.classList.remove('is-active'));
      pill.classList.add('is-active');

      if (minVal === '0') {
        cancelSleepTimer();
        showToast('Таймер сна выключен');
      } else if (minVal === 'end') {
        await setSleepTimer('end');
        showToast('Таймер сна: в конце серии');
      } else {
        const m = parseInt(minVal, 10);
        await setSleepTimer(m);
        showToast(`Таймер сна установлен на ${m} мин`);
      }
      updateDrawerSleepUI();
    };
  });

  const sleepCancelBtn = document.getElementById('drawer-sleep-cancel-btn');
  if (sleepCancelBtn) {
    sleepCancelBtn.onclick = () => {
      cancelSleepTimer();
      document.querySelectorAll('.drawer-sleep-pill').forEach(p => {
        p.classList.toggle('is-active', p.dataset.sleepMin === '0');
      });
      updateDrawerSleepUI();
      showToast('Таймер сна отменён');
    };
  }

  // Очистка локального кэша
  const clearCacheBtn = document.getElementById('mobile-drawer-clear-cache-btn');
  if (clearCacheBtn) {
    clearCacheBtn.onclick = () => {
      try {
        clientTabCache.clear();
        sessionStorage.clear();
        // Удаляем закэшированные временные ключи
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('storm_cache_') || k.startsWith('storm_tmdb_'))) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
        const sizeEl = document.getElementById('mobile-drawer-cache-size');
        if (sizeEl) sizeEl.textContent = 'Очищен (0 КБ)';
        showToast('Кэш каталога и сессий успешно очищен');
      } catch (err) {
        showToast('Ошибка при очистке кэша', 'error');
      }
    };
  }
}

export function updateDrawerSleepUI() {
  const statusWrap = document.getElementById('drawer-sleep-status');
  const statusText = document.getElementById('drawer-sleep-status-text');
  if (!statusWrap || !statusText) return;

  const rem = getSleepTimerRemaining();
  if (rem && rem > 0) {
    statusWrap.style.display = 'flex';
    const mins = Math.floor(rem / 60);
    const secs = rem % 60;
    statusText.textContent = `Осталось: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  } else {
    statusWrap.style.display = 'none';
  }
}
window.updateDrawerSleepUI = updateDrawerSleepUI;

export function updateDrawerCacheSize() {
  const sizeEl = document.getElementById('mobile-drawer-cache-size');
  if (!sizeEl) return;
  try {
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) totalBytes += (localStorage.getItem(k) || '').length * 2;
    }
    const mb = (totalBytes / (1024 * 1024)).toFixed(1);
    sizeEl.textContent = `~${mb} МБ`;
  } catch (_) {
    sizeEl.textContent = 'Оптимизирован';
  }
}

let lastActiveBeforeUnifiedSettings = null;

export function closeUnifiedSettingsModal(options = {}) {
  unregisterEscapeHandler('unified-settings-modal');
  const modal = document.getElementById('storm-unified-settings-modal');
  const wasOpen = Boolean(modal && modal.classList.contains('is-open'));
  if (modal) modal.classList.remove('is-open');
  if (!document.querySelector('.storm-modal-backdrop.is-open')) {
    document.body.classList.remove('modal-open');
  }
  const target = lastActiveBeforeUnifiedSettings;
  lastActiveBeforeUnifiedSettings = null;
  if (wasOpen && !options.skipFocusRestore && target && target.isConnected && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

export function openUnifiedSettingsModal(initialSection = 'catalog') {
  if (initialSection === 'services') initialSection = 'system';
  const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  closeMobileDrawer({ skipFocusRestore: true });
  const overflowMenu = document.getElementById('storm-mobile-overflow-menu');
  if (overflowMenu) overflowMenu.classList.remove('is-open');
  const modal = document.getElementById('storm-unified-settings-modal');
  if (!modal) return;
  if (!modal.classList.contains('is-open') && prevFocused) {
    lastActiveBeforeUnifiedSettings = prevFocused;
  }
  syncUnifiedSettingsUI();
  if (initialSection) {
    modal.querySelectorAll('.storm-settings-nav-btn').forEach(b => {
      b.classList.toggle('is-active', b.dataset.usetTab === initialSection);
    });
    modal.querySelectorAll('.storm-settings-pane').forEach(p => {
      const paneKey = p.dataset.usetPane || p.dataset.usetPanel;
      p.classList.toggle('is-active', paneKey === initialSection);
    });
  }
  const contentEl = modal.querySelector('.storm-settings-content');
  if (contentEl) contentEl.scrollTop = 0;
  modal.classList.add('is-open');
  document.body.classList.add('modal-open');
  registerEscapeHandler('unified-settings-modal', () => {
    if (!modal.classList.contains('is-open')) return false;
    closeUnifiedSettingsModal();
    return true;
  });
}

export function syncUnifiedSettingsUI() {
  const user = getUser();
  const uName = document.getElementById('uset-account-name');
  const uSub = document.getElementById('uset-account-sub');
  const uAvatar = document.getElementById('uset-account-avatar');
  const uLoginBtn = document.getElementById('uset-login-or-profile-btn');
  const uLogoutBtn = document.getElementById('uset-logout-btn');
  const uAdminBtn = document.getElementById('uset-admin-dashboard-btn');
  const overflowAccLabel = document.getElementById('storm-overflow-account-label');

  if (user) {
    const dispName = user.username || user.name || 'Пользователь';
    if (uName) uName.textContent = dispName;
    if (uSub) uSub.textContent = user.email || 'Синхронизация закладок и истории активна';
    if (uAvatar) uAvatar.src = user.avatar || 'assets/avatar_default.svg';
    if (uLoginBtn) uLoginBtn.textContent = 'Открыть профиль';
    if (uLogoutBtn) uLogoutBtn.style.display = 'inline-flex';
    const isAdmin = Boolean(user.is_admin || String(dispName).toLowerCase() === 'reikatari');
    if (uAdminBtn) uAdminBtn.style.display = isAdmin ? 'inline-flex' : 'none';
    if (overflowAccLabel) overflowAccLabel.textContent = dispName;
  } else {
    if (uName) uName.textContent = 'Гость';
    if (uSub) uSub.textContent = 'Войдите для синхронизации закладок и истории между устройствами';
    if (uAvatar) uAvatar.src = 'assets/avatar_default.svg';
    if (uLoginBtn) uLoginBtn.textContent = 'Войти в аккаунт';
    if (uLogoutBtn) uLogoutBtn.style.display = 'none';
    if (uAdminBtn) uAdminBtn.style.display = 'none';
    if (overflowAccLabel) overflowAccLabel.textContent = 'Войти в аккаунт';
  }

  const startTab = localStorage.getItem('storm_mobile_start_tab') || 'new';
  document.querySelectorAll('#uset-start-tab-pills .storm-uset-pill').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.startTab === startTab);
  });

  const layoutKey = getResolvedCatalogLayout();
  document.body.dataset.catalogLayout = layoutKey;
  if (layoutKey.startsWith('grid-')) {
    const cols = layoutKey.replace('grid-', '');
    document.body.dataset.mobileCols = cols;
  } else {
    const defaultNarrowCols = (typeof window !== 'undefined' && window.innerWidth <= 374) ? '2' : '3';
    document.body.dataset.mobileCols = localStorage.getItem('storm_mobile_cols') || defaultNarrowCols;
  }
  document.querySelectorAll('.storm-uset-layout-card[data-layout]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.layout === layoutKey);
  });
  const layoutLabels = {
    'grid-3': 'Сетка: 3 колонки',
    'grid-2': 'Сетка: 2 колонки',
    'grid-4': 'Сетка: 4 колонки',
    'grid-1': 'Крупные (1 колонка)',
    'compact-grid': 'Компактная сетка',
    'compact-list': 'Компактный список',
    'detailed-list': 'Подробный список',
    'table': 'Таблица'
  };
  const overflowColsLabel = document.getElementById('storm-overflow-cols-label');
  if (overflowColsLabel) {
    overflowColsLabel.textContent = layoutLabels[layoutKey] || 'Сетка: 3 колонки';
  }

  const btn4k = document.getElementById('uset-toggle-4k-btn');
  if (btn4k) {
    btn4k.textContent = only4KQuickFilter ? 'Вкл' : 'Выкл';
    btn4k.classList.toggle('storm-btn-primary', Boolean(only4KQuickFilter));
    btn4k.classList.toggle('storm-btn-secondary', !only4KQuickFilter);
  }

  const heroSaved = localStorage.getItem('storm_show_hero');
  const heroOn = heroSaved === null ? !isCleanMobileMode() : heroSaved === '1';
  const btnHero = document.getElementById('uset-toggle-hero-btn');
  if (btnHero) {
    btnHero.textContent = heroOn ? 'Вкл' : 'Выкл';
    btnHero.classList.toggle('storm-btn-primary', Boolean(heroOn));
    btnHero.classList.toggle('storm-btn-secondary', !heroOn);
  }

  const tvOn = document.body.classList.contains('tv-mode') || document.documentElement.getAttribute('data-tv-mode') === 'true';
  const tvUsetBtn = document.getElementById('uset-tv-mode-btn');
  if (tvUsetBtn) {
    tvUsetBtn.textContent = tvOn ? 'Вкл' : 'Выкл';
    tvUsetBtn.classList.toggle('storm-btn-primary', tvOn);
    tvUsetBtn.classList.toggle('storm-btn-secondary', !tvOn);
  }

  const activeLang = localStorage.getItem('storm_lang') || 'auto';
  const langSel = document.getElementById('uset-lang-select');
  if (langSel && langSel.value !== activeLang) {
    langSel.value = activeLang;
  }

  const fontSel = document.getElementById('profile-font-select');
  if (fontSel) {
    const curFont = (typeof getFont === 'function' ? getFont() : localStorage.getItem('storm_font')) || 'Century Gothic';
    if (fontSel.value !== curFont) fontSel.value = curFont;
  }

  const scaleSel = document.getElementById('profile-scale-select');
  if (scaleSel) {
    const curScale = String((typeof getUiScale === 'function' ? getUiScale() : localStorage.getItem('storm_ui_scale')) || '1');
    if (scaleSel.value !== curScale) scaleSel.value = curScale;
  }

  const activeTheme = localStorage.getItem('storm_theme') || 'midnight';
  document.querySelectorAll('.drawer-theme-card').forEach(card => {
    const tName = card.dataset.themeName || card.dataset.drawerTheme;
    const matched = tName === activeTheme;
    card.classList.toggle('active', matched);
    card.classList.toggle('is-active', matched);
  });

  const activeAccent = localStorage.getItem('storm_accent') || 'default';
  document.querySelectorAll('#uset-accent-dots .profile-accent-dot').forEach(dot => {
    const aName = dot.dataset.accentDot || dot.dataset.accent;
    dot.classList.toggle('is-active', aName === activeAccent);
  });

  const ffLabel = document.getElementById('drawer-form-factor-btn');
  if (ffLabel) {
    const ffMap = { auto: 'Авто', mobile: 'Смартфон', desktop: 'ПК', tv: 'Smart TV' };
    const savedFF = localStorage.getItem('storm_form_factor') || 'auto';
    ffLabel.textContent = ffMap[savedFF] || 'Выбрать';
  }

  const statusLbl = document.getElementById('uset-server-status-label');
  if (statusLbl) {
    statusLbl.textContent = window.__STORM_BACKEND_ONLINE__ === false
      ? 'Автономный режим (локальный кэш)'
      : `Подключено: ${window.location.host || 'stormmultimedia.ru'}`;
  }
  bindAndSyncPlayerSettingsControls();
  updateDrawerSleepUI();
  updateDrawerCacheSize();
}

export function initUnifiedMobileAndSettingsUI() {
  if (window.__STORM_UNIFIED_SETTINGS_READY__) return;
  window.__STORM_UNIFIED_SETTINGS_READY__ = true;
  bindAndSyncPlayerSettingsControls();

  // Категории в левом меню
  document.querySelectorAll('.mobile-drawer-cat-btn[data-drawer-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.drawerTab;
      closeMobileDrawer();
      if (target) {
        switchTab(target);
      }
    });
  });

  // Переход из окна профиля в единое окно настроек интерфейса
  document.getElementById('profile-open-unified-settings-btn')?.addEventListener('click', () => {
    closeProfileModal({ skipFocusRestore: true });
    openUnifiedSettingsModal('appearance');
  });

  // Переключатель панели источников, озвучки и серий плеера (единый обработчик для мобильного ландшафта и ПК)
  const landscapeControlsToggle = document.getElementById('cinema-landscape-controls-toggle');
  if (landscapeControlsToggle && !landscapeControlsToggle.dataset.boundControlsToggle) {
    landscapeControlsToggle.dataset.boundControlsToggle = '1';
    landscapeControlsToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const modal = document.getElementById('cinema-modal');
      if (!modal) return;
      const isMobileLandscape = window.innerWidth <= 1024 && window.innerHeight < window.innerWidth;
      if (isMobileLandscape) {
        modal.classList.remove('cinema-controls-collapsed');
        const opened = modal.classList.toggle('landscape-controls-open');
        landscapeControlsToggle.setAttribute('aria-expanded', opened ? 'true' : 'false');
        landscapeControlsToggle.classList.toggle('active', opened);
        window.updateStormTooltipText?.(landscapeControlsToggle, opened ? 'Скрыть выбор источника, озвучки и серий' : 'Показать выбор источника, озвучки и серий');
        showToast(opened ? 'Панель управления показана' : 'Панель управления скрыта', 'info');
      } else {
        const collapsed = modal.classList.toggle('cinema-controls-collapsed');
        landscapeControlsToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        landscapeControlsToggle.classList.toggle('active', collapsed);
        window.updateStormTooltipText?.(landscapeControlsToggle, collapsed ? 'Показать выбор источника, озвучки и серий' : 'Скрыть выбор источника, озвучки и серий');
        showToast(collapsed ? 'Панель управления скрыта' : 'Панель управления показана', 'info');
      }
    });
  }

  const openFilterSheetSafe = () => {
    closeMobileDrawer();
    closeUnifiedSettingsModal();
    if (typeof openFilterSheet === 'function') {
      openFilterSheet();
      return;
    }
    const fModal = document.getElementById('filter-sheet-modal');
    if (fModal) {
      fModal.style.display = 'flex';
      fModal.classList.add('is-open');
    }
  };

  document.getElementById('storm-mobile-filter-quick-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openFilterSheetSafe();
  });

  // Быстрый пикер вида отображения (8 режимов)
  const layoutPickerModal = document.getElementById('storm-layout-picker-modal');
  let _layoutPickerOpener = null;
  const closeLayoutPicker = () => {
    layoutPickerModal?.classList.remove('is-open');
    if (!document.querySelector('.storm-modal-backdrop.is-open')) {
      document.body.classList.remove('modal-open');
    }
    if (typeof window.__invalidateTvFocusableCache === 'function') {
      window.__invalidateTvFocusableCache();
    }
    if (_layoutPickerOpener && typeof _layoutPickerOpener.focus === 'function') {
      try { _layoutPickerOpener.focus(); } catch (_) { /* storm-monolith handled */ void _; }
    }
    _layoutPickerOpener = null;
  };
  const openLayoutPicker = (openerEl = null) => {
    _layoutPickerOpener = openerEl || document.activeElement || null;
    syncUnifiedSettingsUI();
    layoutPickerModal?.classList.add('is-open');
    document.body.classList.add('modal-open');
    if (typeof window.__invalidateTvFocusableCache === 'function') {
      window.__invalidateTvFocusableCache();
    }
    setTimeout(() => {
      const targetCard = layoutPickerModal?.querySelector('.storm-uset-layout-card.is-active')
        || layoutPickerModal?.querySelector('.storm-uset-layout-card');
      if (targetCard && typeof targetCard.focus === 'function') {
        try { targetCard.focus(); } catch (_) { /* storm-monolith handled */ void _; }
      }
    }, 30);
  };
  document.getElementById('storm-mobile-view-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openLayoutPicker(e.currentTarget);
  });
  document.getElementById('tv-quick-view-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openLayoutPicker(e.currentTarget);
  });
  document.getElementById('storm-layout-picker-close')?.addEventListener('click', closeLayoutPicker);
  layoutPickerModal?.addEventListener('click', (e) => {
    if (e.target === layoutPickerModal) closeLayoutPicker();
  });
  layoutPickerModal?.querySelectorAll('.storm-uset-layout-card[data-layout]').forEach(card => {
    card.addEventListener('click', () => {
      const key = card.dataset.layout;
      const isTvNow = document.body.classList.contains('tv-mode');
      applyUnifiedCatalogLayout(key, {
        forceRender: true,
        userInitiated: true,
        forceGrid: isCleanMobileMode() || isTvNow,
        preserveHomeRails: currentTab === 'home' && !isCleanMobileMode() && !isTvNow && String(key || '').startsWith('grid-')
      });
      closeLayoutPicker();
      showToast(card.textContent.trim());
    });
  });

  // Сервисные кнопки левого меню (без зависимости от скрытых десктопных кнопок)
  const bindDrawerAction = (id, fn) => {
    document.getElementById(id)?.addEventListener('click', () => {
      closeMobileDrawer();
      fn();
    });
  };
  bindDrawerAction('drawer-open-rooms-btn', () => {
    if (typeof window.openStormRoomsModal === 'function') window.openStormRoomsModal();
    else document.getElementById('rooms-modal')?.classList.add('is-open');
  });
  bindDrawerAction('drawer-open-recommender-btn', () => openNeuralRecommenderModal());
  bindDrawerAction('drawer-open-calendar-btn', () => openReleaseCalendarModal());
  bindDrawerAction('drawer-open-sync-btn', () => {
    const syncModal = document.getElementById('sync-modal');
    if (syncModal) {
      syncModal.classList.add('is-open');
      renderSyncModalContent(document.getElementById('sync-modal-body'));
    }
  });
  bindDrawerAction('drawer-open-remote-btn', () => openRemoteQrModal());
  bindDrawerAction('drawer-open-family-btn', () => openProfileSwitcherModal());
  bindDrawerAction('drawer-open-formfactor-btn', () => window.openFormFactorModal?.());
  bindDrawerAction('drawer-open-achievements-btn', () => {
    import(`./achievements.js?v=${STORM_ASSET_VER}`).then(m => m.openAchievementsModal?.()).catch(() => {});
  });
  document.getElementById('uset-achievements-btn')?.addEventListener('click', () => {
    closeUnifiedSettingsModal();
    import(`./achievements.js?v=${STORM_ASSET_VER}`).then(m => m.openAchievementsModal?.()).catch(() => {});
  });

  document.getElementById('drawer-open-filters-btn')?.addEventListener('click', openFilterSheetSafe);
  document.getElementById('drawer-open-unified-settings-btn')?.addEventListener('click', () => openUnifiedSettingsModal('catalog'));
  document.getElementById('desktop-unified-settings-btn')?.addEventListener('click', () => openUnifiedSettingsModal('appearance'));

  // Мобильный поиск в верхней панели
  const mSearchBtn = document.getElementById('storm-mobile-search-toggle-btn');
  const searchInput = document.getElementById('global-search-input');
  if (mSearchBtn) {
    mSearchBtn.addEventListener('click', () => {
      const isOpen = document.body.classList.toggle('mobile-search-open');
      document.getElementById('storm-mobile-overflow-menu')?.classList.remove('is-open');
      if (isOpen && searchInput) {
        setTimeout(() => searchInput.focus(), 40);
      }
    });
  }
  document.getElementById('search-clear-btn')?.addEventListener('click', () => {
    if (isCleanMobileMode() && (!searchInput || !searchInput.value)) {
      document.body.classList.remove('mobile-search-open');
    }
  });

  // Мобильное меню 3 точек (Overflow)
  const overflowBtn = document.getElementById('storm-mobile-overflow-btn');
  const overflowMenu = document.getElementById('storm-mobile-overflow-menu');
  if (overflowBtn && overflowMenu) {
    overflowBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      syncUnifiedSettingsUI();
      overflowMenu.classList.toggle('is-open');
    });
    document.addEventListener('click', (e) => {
      if (overflowMenu.classList.contains('is-open') && !overflowMenu.contains(e.target) && e.target !== overflowBtn) {
        overflowMenu.classList.remove('is-open');
      }
    });
    overflowMenu.querySelectorAll('[data-overflow-action]').forEach(item => {
      item.addEventListener('click', () => {
        const act = item.dataset.overflowAction;
        overflowMenu.classList.remove('is-open');
        if (act === 'rooms') {
          if (typeof window.openStormRoomsModal === 'function') window.openStormRoomsModal();
          else document.getElementById('rooms-modal')?.classList.add('is-open');
        } else if (act === 'achievements') {
          import(`./achievements.js?v=${STORM_ASSET_VER}`).then(m => m.openAchievementsModal?.()).catch(() => {});
        } else if (act === 'family') {
          openProfileSwitcherModal();
        } else if (act === 'calendar') {
          openReleaseCalendarModal();
        } else if (act === 'filters') {
          openFilterSheetSafe();
        } else if (act === 'columns') {
          openLayoutPicker();
        } else if (act === 'recommender') {
          openNeuralRecommenderModal();
        } else if (act === 'remote') {
          openRemoteQrModal();
        } else if (act === 'refresh') {
          window.stormRefreshCatalog?.();
          showToast('Каталог обновлён');
        } else if (act === 'account') {
          const u = getUser();
          if (u) {
            openProfileModal();
          } else {
            window.openStormAuthModal?.('login');
          }
        } else if (act === 'settings') {
          openUnifiedSettingsModal('catalog');
        }
      });
    });
  }

  // Навигация внутри единого окна настроек
  const uModal = document.getElementById('storm-unified-settings-modal');
  if (uModal) {
    document.getElementById('storm-unified-settings-close')?.addEventListener('click', closeUnifiedSettingsModal);
    uModal.addEventListener('click', (e) => {
      if (e.target === uModal) closeUnifiedSettingsModal();
    });
    uModal.querySelectorAll('.storm-settings-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.usetTab;
        uModal.querySelectorAll('.storm-settings-nav-btn').forEach(b => b.classList.toggle('is-active', b === btn));
        uModal.querySelectorAll('.storm-settings-pane').forEach(p => {
          const paneKey = p.dataset.usetPane || p.dataset.usetPanel;
          p.classList.toggle('is-active', paneKey === tab);
        });
        const contentEl = uModal.querySelector('.storm-settings-content');
        if (contentEl) contentEl.scrollTop = 0;
      });
    });

    // Вкладка 4: Аккаунт и семья
    document.getElementById('uset-login-or-profile-btn')?.addEventListener('click', () => {
      closeUnifiedSettingsModal({ skipFocusRestore: true });
      const u = getUser();
      if (u) openProfileModal();
      else window.openStormAuthModal?.('login');
    });
    document.getElementById('uset-logout-btn')?.addEventListener('click', async () => {
      try {
        const authMod = await import(`./auth.js?v=${STORM_ASSET_VER}`);
        if (typeof authMod.logout === 'function') await authMod.logout();
      } catch (_) { /* storm-monolith handled */ void _; }
      syncUnifiedSettingsUI();
      updateMobileDrawerUser();
    });
    document.getElementById('uset-family-btn')?.addEventListener('click', () => {
      closeUnifiedSettingsModal();
      openProfileSwitcherModal();
    });
    document.getElementById('uset-sync-btn')?.addEventListener('click', () => {
      closeUnifiedSettingsModal();
      const syncModal = document.getElementById('sync-modal');
      if (syncModal) {
        syncModal.classList.add('is-open');
        renderSyncModalContent(document.getElementById('sync-modal-body'));
      }
    });
    document.getElementById('uset-admin-dashboard-btn')?.addEventListener('click', () => {
      closeUnifiedSettingsModal();
      document.getElementById('admin-dashboard-btn')?.click();
    });

    // Вкладка 1: Вид и каталог
    document.querySelectorAll('#uset-start-tab-pills .storm-uset-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.startTab || 'new';
        localStorage.setItem('storm_mobile_start_tab', st);
        syncUnifiedSettingsUI();
        showToast(`Стартовый раздел: ${MOBILE_SECTION_TITLES[st] || st}`);
      });
    });
    document.querySelectorAll('#uset-grid-cols-pills .storm-uset-layout-card[data-layout]').forEach(btn => {
      btn.addEventListener('click', () => {
        const layout = btn.dataset.layout || 'grid-3';
        const isTvNow = document.body.classList.contains('tv-mode');
        applyUnifiedCatalogLayout(layout, {
          forceRender: true,
          userInitiated: true,
          forceGrid: isCleanMobileMode() || isTvNow,
          preserveHomeRails: currentTab === 'home' && !isCleanMobileMode() && !isTvNow && layout.startsWith('grid-')
        });
        if (typeof window.__invalidateTvFocusableCache === 'function') {
          window.__invalidateTvFocusableCache();
        }
        showToast(btn.textContent.trim());
      });
    });
    document.getElementById('uset-toggle-4k-btn')?.addEventListener('click', () => {
      only4KQuickFilter = !only4KQuickFilter;
      syncUnifiedSettingsUI();
      renderFilteredCatalog();
    });
    document.getElementById('uset-toggle-hero-btn')?.addEventListener('click', () => {
      const cur = localStorage.getItem('storm_show_hero');
      const curOn = cur === null ? !isCleanMobileMode() : cur === '1';
      localStorage.setItem('storm_show_hero', curOn ? '0' : '1');
      applyHeroShowcaseVisibility();
      syncUnifiedSettingsUI();
      showToast(!curOn ? 'Витрина на Главной включена' : 'Витрина на Главной скрыта');
    });
    document.getElementById('uset-open-filters-btn')?.addEventListener('click', openFilterSheetSafe);

    // Вкладка 2: Оформление (Форм-фактор, Smart TV, Язык, Шрифт, Масштаб)
    document.getElementById('uset-tv-mode-btn')?.addEventListener('click', () => {
      closeUnifiedSettingsModal();
      toggleTvMode();
    });
    const fontSelect = document.getElementById('profile-font-select');
    if (fontSelect) {
      fontSelect.addEventListener('change', (e) => {
        setFont(e.target.value);
        showToast(`Шрифт интерфейса: ${e.target.value}`, 'info');
      });
    }
    const scaleSelect = document.getElementById('profile-scale-select');
    if (scaleSelect) {
      scaleSelect.addEventListener('change', (e) => {
        setUiScale(e.target.value);
        const pct = e.target.value === 'auto' ? 'Авто' : `${Math.round(Number(e.target.value) * 100)}%`;
        showToast(`Масштаб интерфейса: ${pct}`, 'info');
      });
    }

    // Закрытие окна настроек при переходе в сервисы
    ['drawer-recommender-btn', 'drawer-calendar-btn', 'drawer-remote-btn', 'drawer-rooms-btn', 'drawer-profile-settings-btn'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', closeUnifiedSettingsModal);
    });

    // Вкладка 5: Проверка обновлений
    document.getElementById('uset-check-updates-btn')?.addEventListener('click', () => {
      closeUnifiedSettingsModal();
      checkForUpdates(true);
    });
  }

  syncUnifiedSettingsUI();
}

export function updateMobileDrawerUser() {
  const user = getUser();
  const usernameEl = document.getElementById('mobile-drawer-username');
  const statusEl = document.getElementById('mobile-drawer-user-status');
  const authBtn = document.getElementById('mobile-drawer-auth-btn');
  const authText = document.getElementById('mobile-drawer-auth-text');
  const avatarEl = document.getElementById('mobile-drawer-avatar');

  if (usernameEl && statusEl) {
    if (user) {
      usernameEl.textContent = user.username || user.name || 'Пользователь';
      statusEl.textContent = user.email || 'Аккаунт активен';
      if (authText) {
        authText.textContent = 'Профиль';
      } else if (authBtn) {
        authBtn.textContent = 'Профиль';
      }
      if (avatarEl && user.avatar) avatarEl.src = user.avatar;
    } else {
      usernameEl.textContent = 'Гость';
      statusEl.textContent = 'Войдите для синхронизации';
      if (authText) {
        authText.textContent = 'Войти';
      } else if (authBtn) {
        authBtn.textContent = 'Войти в аккаунт';
      }
      if (avatarEl) avatarEl.src = 'assets/avatar_default.svg';
    }
  }
  syncUnifiedSettingsUI();
}

if (typeof window !== 'undefined') {
  window.updateMobileDrawerUser = updateMobileDrawerUser;
  window.syncUnifiedSettingsUI = syncUnifiedSettingsUI;
  window.openUnifiedSettingsModal = openUnifiedSettingsModal;
  window.applyUnifiedCatalogLayout = applyUnifiedCatalogLayout;
}

export { startStormApp };

window.stormRefreshCatalog = (opts = {}) => {
  if (!opts?.fromWatchdog) clientTabCache.clear();
  try {
    return loadCurrentTab(opts);
  } catch (err) {
    console.warn('stormRefreshCatalog error:', err);
  }
};

function initCollapsibleLegalFooter() {
  if (typeof window !== 'undefined' && window._stormLegalFooterBound) return;
  if (typeof window !== 'undefined') window._stormLegalFooterBound = true;

  const FOOTER_KEY = 'storm_multimedia_legal_footer_collapsed';
  const legalFooter = document.getElementById('stormLegalFooter');
  const collapsedBar = document.getElementById('stormFooterCollapsedBar');
  const btnCollapse = document.getElementById('btnCollapseLegalFooter');
  const btnExpand = document.getElementById('btnExpandLegalFooter');

  document.querySelectorAll('.storm-legal-footer [data-legal-action]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      const act = el.getAttribute('data-legal-action') || 'privacy';
      if (act === 'cookies' && window.StormCookieConsent && typeof window.StormCookieConsent.openPreferences === 'function') {
        ev.preventDefault();
        window.StormCookieConsent.openPreferences();
      } else if ((act === 'privacy' || act === 'terms') && window.StormLegalFooter && typeof window.StormLegalFooter.openLegalModal === 'function') {
        ev.preventDefault();
        window.StormLegalFooter.openLegalModal(act);
      }
    });
  });

  if (!legalFooter || !collapsedBar) return;

  const setLegalFooterCollapsed = (collapsed, persist, moveFocus = false) => {
    const flag = Boolean(collapsed);
    if (flag) {
      if (moveFocus && btnExpand) {
        collapsedBar.hidden = false;
        btnExpand.focus();
      }
      legalFooter.classList.toggle('is-collapsed', true);
      legalFooter.setAttribute('aria-hidden', 'true');
      collapsedBar.hidden = false;
    } else {
      legalFooter.classList.toggle('is-collapsed', false);
      legalFooter.setAttribute('aria-hidden', 'false');
      if (moveFocus && btnCollapse) {
        btnCollapse.focus();
      }
      collapsedBar.hidden = true;
    }
    if (btnCollapse) btnCollapse.setAttribute('aria-expanded', flag ? 'false' : 'true');
    if (btnExpand) btnExpand.setAttribute('aria-expanded', flag ? 'true' : 'false');
    document.body.classList.toggle('legal-footer-collapsed', flag);
    if (persist) {
      try {
        localStorage.setItem(FOOTER_KEY, flag ? '1' : '0');
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  };

  let initialCollapsed = false;
  try {
    initialCollapsed = localStorage.getItem(FOOTER_KEY) === '1';
  } catch (_) { /* storm-monolith handled */ void _; }
  setLegalFooterCollapsed(initialCollapsed, false, false);

  if (btnCollapse) {
    btnCollapse.addEventListener('click', () => setLegalFooterCollapsed(true, true, true));
  }
  if (btnExpand) {
    btnExpand.addEventListener('click', () => setLegalFooterCollapsed(false, true, true));
  }
}

// =============================================================
// БЕЗОПАСНЫЙ СТАРТ ПРИЛОЖЕНИЯ (ПОСЛЕ ПОЛНОЙ ИНИЦИАЛИЗАЦИИ ВСЕХ МОДУЛЕЙ И ПЕРЕМЕННЫХ)
// =============================================================
function safeBootstrap() {
  try {
    startStormApp();
  } catch (err) {
    console.error('STORM App bootstrap error:', err);
    try {
      loadCurrentTab();
    } catch (_) { /* storm-monolith handled */ void _; }
  }
}

if (typeof window !== 'undefined') {
  window.startStormApp = safeBootstrap;
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(safeBootstrap, 0);
  } else {
    document.addEventListener('DOMContentLoaded', safeBootstrap);
    window.addEventListener('load', safeBootstrap);
  }
}

// ============================================================================
// УНИВЕРСАЛЬНЫЙ КАСТОМНЫЙ СЕЛЕКТОР STORM (ЗАМЕНА СИСТЕМНОГО БЕЛОГО ОКНА ANDROID)
// ============================================================================
export function openStormThemedSelectModal(selectEl) {
  if (!selectEl || !selectEl.options || selectEl.options.length === 0) return;

  let modal = document.getElementById('storm-themed-select-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'storm-themed-select-modal';
    modal.className = 'storm-modal-backdrop';
    document.body.appendChild(modal);
  }

  // Determine exact human title from enclosing settings row, aria-label, or title
  let headerTitle = '';
  const settingsRow = selectEl.closest('.storm-settings-card-row, .form-group');
  if (settingsRow) {
    const titleCandidate = settingsRow.querySelector('.storm-settings-row-info strong, label, strong');
    if (titleCandidate && titleCandidate.textContent) {
      headerTitle = titleCandidate.textContent.replace(/Без рекламы.*$/i, '').trim();
    }
  }
  if (!headerTitle) headerTitle = (selectEl.getAttribute('aria-label') || selectEl.getAttribute('title') || '').trim();
  if (!headerTitle) headerTitle = 'Выберите вариант';

  // Detect live preview mode for customization pickers (DEF-047)
  const sid = String(selectEl.id || '');
  let previewKind = selectEl.dataset.stormPreview || '';
  if (!previewKind) {
    if (sid.includes('font')) previewKind = 'font';
    else if (sid.includes('scale')) previewKind = 'scale';
    else if (sid.includes('lang')) previewKind = 'lang';
    else if (sid.includes('theme')) previewKind = 'theme';
    else if (sid.includes('accent')) previewKind = 'accent';
  }
  const liveMod = (typeof window !== 'undefined' && window.StormLivePreview) ? window.StormLivePreview : null;
  const flagMod = (typeof window !== 'undefined' && window.StormLanguageFlags) ? window.StormLanguageFlags : null;
  const hasPreview = Boolean(previewKind && liveMod);

  const currentVal = selectEl.value;
  const optionsArr = Array.from(selectEl.options);
  let pendingIdx = Math.max(0, optionsArr.findIndex(o => String(o.value) === String(currentVal)));

  const buildOptionInner = (opt) => {
    const labelText = escapeHtml(opt.textContent || opt.label || opt.value);
    if (previewKind === 'font' && liveMod) {
      const fcss = liveMod.getFontMeta(opt.value).css;
      return `<span class="storm-opt-main" style="font-family:${escapeHtml(fcss)};">${labelText}</span><span class="storm-opt-specimen" style="font-family:${escapeHtml(fcss)};">Аа 123</span>`;
    }
    if (previewKind === 'scale') {
      const num = opt.value === 'auto' ? 1 : Math.max(0.75, Math.min(2, parseFloat(opt.value) || 1));
      const pctW = Math.min(100, Math.round((num / 2) * 100));
      return `<span class="storm-opt-main">${labelText}</span><span class="storm-opt-scale-bar"><i style="width:${pctW}%;"></i></span>`;
    }
    if (previewKind === 'lang' && flagMod && typeof flagMod.renderLanguageFlag === 'function') {
      const flagSvg = flagMod.renderLanguageFlag(opt.value, 18);
      const isRtl = opt.value === 'ar' || opt.value === 'ur';
      return `<span class="storm-opt-main storm-opt-lang-row">${flagSvg}<span>${labelText}</span></span>${isRtl ? '<span class="storm-opt-badge">RTL</span>' : ''}`;
    }
    return `<span style="line-height: 1.35;">${labelText}</span>`;
  };

  modal.innerHTML = `
    <div class="storm-modal storm-themed-select-dialog ${hasPreview ? 'has-preview' : ''}" role="dialog" aria-modal="true" aria-label="${escapeHtml(headerTitle)}">
      <div class="storm-modal-header" style="padding: 14px 18px;">
        <h3 class="storm-modal-title" style="font-size: 16px; font-weight: 800;">${escapeHtml(headerTitle)}</h3>
        <button type="button" class="storm-modal-close" id="storm-themed-select-close" aria-label="Закрыть">${_ico('close', 16)}</button>
      </div>
      <div class="storm-themed-select-body ${hasPreview ? 'is-split' : ''}">
        <div class="storm-themed-select-list" role="listbox">
          ${optionsArr.map((opt, idx) => {
            const isAct = idx === pendingIdx;
            return `
              <button type="button" class="storm-themed-select-option ${isAct ? 'active' : ''}" role="option" aria-selected="${isAct ? 'true' : 'false'}" data-opt-idx="${idx}">
                <span class="storm-opt-content">${buildOptionInner(opt)}</span>
                <span class="storm-themed-radio"></span>
              </button>
            `;
          }).join('')}
        </div>
        ${hasPreview ? '<aside class="storm-select-live-stage" id="storm-select-live-preview" aria-live="polite"></aside>' : ''}
      </div>
      <div class="storm-themed-select-footer">
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="storm-themed-select-cancel" style="padding: 7px 16px; border-radius: 6px; font-weight: 700;">Отмена</button>
        ${hasPreview ? '<button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="storm-themed-select-apply" style="padding: 7px 18px; border-radius: 6px; font-weight: 700;">Применить</button>' : ''}
      </div>
    </div>
  `;

  const getBaseState = () => {
    if (typeof window !== 'undefined' && window.StormPrism && typeof window.StormPrism.getActiveAppearanceState === 'function') {
      return window.StormPrism.getActiveAppearanceState();
    }
    return {
      theme: document.documentElement?.getAttribute('data-hyp-theme') || 't03',
      accent: localStorage.getItem('storm_accent') || 'default',
      font: localStorage.getItem('storm_font') || 'Century Gothic',
      scale: localStorage.getItem('storm_ui_scale') || '1',
      lang: localStorage.getItem('storm_lang') || 'ru',
      viewMode: localStorage.getItem('storm_hyp_view') || 'flagship',
      structId: localStorage.getItem('storm_hyp_struct') || 's1',
      iconPack: localStorage.getItem('storm_hyp_icon_pack') || 'prism_crystal_3d'
    };
  };

  const previewHost = modal.querySelector('#storm-select-live-preview');
  const updatePreview = (idx) => {
    const opt = optionsArr[idx];
    if (!hasPreview || !previewHost || !opt) return;
    liveMod.renderFocusedPreview(previewHost, previewKind, opt.value, getBaseState());
  };

  const highlightIdx = (idx) => {
    modal.querySelectorAll('.storm-themed-select-option').forEach((el, i) => {
      const active = i === idx;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  };

  const commitIdx = (idx) => {
    const chosenOpt = optionsArr[idx];
    if (chosenOpt) {
      selectEl.selectedIndex = idx;
      selectEl.value = chosenOpt.value;
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(10); } catch (_) { /* storm-monolith handled */ void _; }
      }
    }
    closeModal();
  };

  const onModalKeyDown = (e) => {
    if (!modal.classList.contains('is-open')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      pendingIdx = (pendingIdx + delta + optionsArr.length) % optionsArr.length;
      highlightIdx(pendingIdx);
      updatePreview(pendingIdx);
      const activeBtn = modal.querySelector(`.storm-themed-select-option[data-opt-idx="${pendingIdx}"]`);
      if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
        activeBtn.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Enter' && hasPreview) {
      e.preventDefault();
      e.stopPropagation();
      commitIdx(pendingIdx);
    }
  };

  const closeModal = () => {
    unregisterEscapeHandler('storm-themed-select-modal');
    modal.removeEventListener('keydown', onModalKeyDown, true);
    modal.__stormCloseModal = null;
    modal.classList.remove('is-open');
  };
  modal.__stormCloseModal = closeModal;

  modal.querySelector('#storm-themed-select-close')?.addEventListener('click', closeModal);
  modal.querySelector('#storm-themed-select-cancel')?.addEventListener('click', closeModal);
  modal.querySelector('#storm-themed-select-apply')?.addEventListener('click', () => commitIdx(pendingIdx));
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };

  modal.querySelectorAll('.storm-themed-select-option').forEach(btn => {
    const idx = parseInt(btn.dataset.optIdx, 10);
    btn.addEventListener('mouseenter', () => {
      if (hasPreview) updatePreview(idx);
    });
    btn.addEventListener('focus', () => {
      if (hasPreview) updatePreview(idx);
    });
    btn.addEventListener('mouseleave', () => {
      if (hasPreview) updatePreview(pendingIdx);
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (hasPreview) {
        pendingIdx = idx;
        highlightIdx(pendingIdx);
        updatePreview(pendingIdx);
      } else {
        commitIdx(idx);
      }
    });
    btn.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      commitIdx(idx);
    });
  });

  if (hasPreview) updatePreview(pendingIdx);
  modal.addEventListener('keydown', onModalKeyDown, true);
  modal.classList.add('is-open');
  registerEscapeHandler('storm-themed-select-modal', () => {
    if (!modal.classList.contains('is-open')) return false;
    closeModal();
    return true;
  });
}

export function bindStormSelectElement(selectEl) {
  if (!selectEl || selectEl.dataset.stormCustomBound === 'true') return;
  selectEl.dataset.stormCustomBound = 'true';
  selectEl.tabIndex = -1;

  // Оборачиваем <select> в .storm-select-shell, чтобы WebView Android никогда не вызывал системный белый попап
  const parent = selectEl.parentNode;
  if (parent && (!parent.classList || !parent.classList.contains('storm-select-shell'))) {
    const shell = document.createElement('div');
    shell.className = 'storm-select-shell';
    if (selectEl.style.minWidth) shell.style.minWidth = selectEl.style.minWidth;
    if (selectEl.style.width) shell.style.width = selectEl.style.width;
    if (selectEl.style.flex) shell.style.flex = selectEl.style.flex;
    parent.insertBefore(shell, selectEl);
    shell.appendChild(selectEl);

    shell.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openStormThemedSelectModal(selectEl);
    });
  }
}

export function initStormCustomSelects() {
  document.querySelectorAll('select.storm-select, select').forEach(bindStormSelectElement);

  if (typeof window === 'undefined' || window.__STORM_SELECT_DELEGATION_BOUND__) return;
  window.__STORM_SELECT_DELEGATION_BOUND__ = true;

  const lazyBindSelect = (e) => {
    const sel = e.target?.closest?.('select.storm-select');
    if (!sel || sel.dataset.stormCustomBound === 'true') return;
    bindStormSelectElement(sel);
    if (e.type === 'mousedown') {
      e.preventDefault();
      e.stopPropagation();
      openStormThemedSelectModal(sel);
    }
  };

  document.addEventListener('mousedown', lazyBindSelect, true);
  document.addEventListener('focusin', lazyBindSelect, true);
}
