/* ==========================================================================
   STORM MULTIMEDIA - КАЛЕНДАРЬ РЕЛИЗОВ И РАСПИСАНИЕ СЕРИЙ
   Мгновенный SWR + фоновая инкрементальная SSE-синхронизация (без 60с ожидания)
   с переключением недель, фильтрами в памяти, EPG-сеткой и STORM PRISM UI
   ========================================================================== */

import { showToast } from './auth.js?v=2.1.9';
import { stormIcon } from './storm-icons.js?v=2.1.9';

const openPlayerModal = (...args) => (typeof window !== 'undefined' && window.openPlayerModal ? window.openPlayerModal(...args) : console.warn('Player modal not ready'));

const CAL_SESSION_PREFIX = 'storm_cal_session_v2_';
const DEFAULT_TOTAL_SOURCES = 7;

const SOURCE_PRIORITY = {
  lostfilm: 100,
  anilibria: 95,
  shikimori: 85,
  tmdb: 75,
  tvmaze: 70,
  anixart: 65
};

let selectedWeek = 'current'; // 'current' | 'next'
let selectedDay = new Date().getDay(); // 0=ВС, 1=ПН, 2=ВТ...
let userSelectedDayExplicitly = false;
let activeCategoryFilter = 'all'; // 'all' | 'series' | 'anime' | 'movies'
let activeSourceFilter = 'all'; // 'all' | 'lostfilm' | 'anilibria' | 'shikimori' | 'tmdb' | 'tvmaze' | 'anixart'
let currentViewMode = 'list'; // 'list' | 'epg'

let activeFetchController = null;
let activeEventSource = null;
let activeStreamWeek = null;
let calendarModalOpen = false;
let modalCloseObserver = null;

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTimeHHMM(ts) {
  const d = ts ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function openLiveTvEpgModal() {
  currentViewMode = 'epg';
  openReleaseCalendarModal();
}

export const POSTER_FALLBACK_SVG = 'assets/favicon.svg';

export function unwrapPosterUrl(url) {
  if (!url) return '';
  if (url.includes('/api/media/image-proxy?')) {
    try {
      const q = url.split('?')[1];
      const params = new URLSearchParams(q);
      const target = params.get('url');
      if (target) return target;
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  return url;
}

const CAL_PROTECTED_TITLES = [
  'кайдзю номер 8', 'кайдзю №8', 'кайдзю № 8', 'kaiju no. 8', 'kaiju no 8',
  'моб психо 100', 'mob psycho 100',
  '86', 'восемьдесят шесть', 'eighty six', 'eighty-six',
  'ранма 1/2', 'ранма ½', 'ranma 1/2', 'ranma ½', '9-1-1',
  'зона 88', 'area 88', 'токио 24-й район', 'гандам 00', 'вавилон 5'
];

export function normalizeCalendarSeriesItem(it) {
  if (!it || !it.title) return it;
  const isMovie = it.media_type === 'movie' || it.media_type === 'anime-movie' || it.episode_title === 'Мировая премьера';
  if (isMovie) return it;

  let rawTitle = String(it.title || '').trim();
  const rawOrig = String(it.original_title || '').trim();
  const combined = `${rawTitle} ${rawOrig}`;
  let detectedSeason = parseInt(it.season, 10) || 1;

  if (detectedSeason <= 1) {
    const mExplicit = combined.match(/(?:\[\s*(?:тв|tv)[\s-]*(\d+)|(?:тв|tv)[\s-](\d+)|(\d+)\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*(\d+)|season\s*(\d+)|(\d+)(?:nd|rd|th)\s*season)/i);
    if (mExplicit) {
      const n = parseInt(mExplicit[1] || mExplicit[2] || mExplicit[3] || mExplicit[4] || mExplicit[5] || mExplicit[6], 10);
      if (n >= 1 && n <= 30) detectedSeason = n;
    } else if (/\bsecond\s+season\b/i.test(combined)) {
      detectedSeason = 2;
    } else if (/\bthird\s+season\b/i.test(combined)) {
      detectedSeason = 3;
    } else if (/\bfourth\s+season\b/i.test(combined)) {
      detectedSeason = 4;
    } else if (/\bfifth\s+season\b/i.test(combined)) {
      detectedSeason = 5;
    } else {
      const mRoman = combined.match(/\b(?:II|III|IV)\b/);
      if (mRoman && /mushoku\s+tensei|реинкарнация\s+безработного/i.test(combined)) {
        const rMap = { II: 2, III: 3, IV: 4 };
        detectedSeason = rMap[mRoman[0]] || detectedSeason;
      }
      const noYear = rawTitle.replace(/\s*[\(\[]\s*(?:19\d\d|20\d\d)\s*[\)\]]/g, '').trim();
      const lowerNoYear = noYear.toLowerCase().replace(/ё/g, 'е');
      if (!CAL_PROTECTED_TITLES.includes(lowerNoYear)) {
        const mSub = noYear.match(/^(.{2,}?)\s+([2-9]|1[0-5])\s*[:.\-\u2013\u2014]\s*(.+)$/);
        const mEnd = noYear.match(/^(.{2,}?)\s+([2-9]|1[0-5])$/);
        const m = mSub || mEnd;
        if (m && !CAL_PROTECTED_TITLES.includes(m[1].trim().toLowerCase().replace(/ё/g, 'е'))) {
          detectedSeason = parseInt(m[2], 10);
        } else {
          const mPart = combined.match(/(?:[:.\-\u2013\u2014/|\s]+)(?:часть|part|cour)\s*([2-9])\b/i);
          if (mPart && detectedSeason <= 1) {
            detectedSeason = parseInt(mPart[1], 10);
          }
        }
      }
    }
  }

  let clean = rawTitle.replace(/\s*[\(\[]\s*(?:19\d\d|20\d\d)\s*[\)\]]/g, '');
  clean = clean.replace(/\s*[\(\[]\s*(?:(?:тв|tv)[\s-]*\d+(?:\s*часть\s*\d+)?|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s*season|(?:second|third|fourth|fifth)\s*season|часть\s*\d+|part\s*\d+|cour\s*\d+)\s*[\)\]]/gi, '');
  for (let pass = 0; pass < 2; pass++) {
    clean = clean.replace(/(?:\s*[:.\-\u2013\u2014/|\u2022]\s*|\s+)(?:(?:тв|tv)[\s-]*\d+|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s+season|(?:second|third|fourth|fifth)\s+season|часть\s*\d+|part\s*(?:\d+|ii|iii|iv)|cour\s*\d+|акт\s*(?:\d+|ii|iii|iv)|act\s*(?:\d+|ii|iii|iv)|продолжение|финал(?:ьный\s*сезон)?|final\s*season)(?:\s*[:.\-\u2013\u2014/|\u2022].*)?$/gi, '');
  }
  clean = clean.replace(/\s*:\s*арка\s+[^:]+$/i, '');
  const lowerClean = clean.toLowerCase().replace(/ё/g, 'е').trim();
  if (!CAL_PROTECTED_TITLES.some(p => lowerClean === p || lowerClean.startsWith(p + ':'))) {
    const mSub = clean.match(/^(.{2,}?)\s+([2-9]|1[0-2])\s*[:.\-\u2013\u2014]\s*(.+)$/i);
    if (mSub && !CAL_PROTECTED_TITLES.includes(mSub[1].trim().toLowerCase().replace(/ё/g, 'е'))) {
      clean = mSub[1].trim();
    }
    const mEnd = clean.match(/^(.{2,}?)\s+([2-9]|1[0-2])$/);
    if (mEnd && !CAL_PROTECTED_TITLES.includes(mEnd[1].trim().toLowerCase().replace(/ё/g, 'е'))) {
      clean = mEnd[1].trim();
    }
  }
  if (/^ао[й]?\s+а(?:си|шито)$/i.test(clean.trim())) {
    clean = 'Аой Ашито';
  }
  clean = clean.replace(/[-\u2013\u2014/|\u2022:.]\s*$/, '').replace(/\s{2,}/g, ' ').trim();

  return {
    ...it,
    title: clean || rawTitle,
    season: detectedSeason
  };
}

export function getCalendarCanonicalKey(rawIt) {
  const it = normalizeCalendarSeriesItem(rawIt);
  if (!it || !it.title) return '';
  const canonicalTitle = String(it.title)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, '');
  if (!canonicalTitle) return '';
  const mediaType = String(it.media_type || 'series').toLowerCase().trim();
  const isMovie = mediaType === 'movie' || mediaType === 'anime-movie' || it.episode_title === 'Мировая премьера';
  const season = isMovie ? 0 : (parseInt(it.season, 10) || 1);
  const episode = isMovie ? 0 : (parseInt(it.episode, 10) || 1);
  const rawDay = it.day_of_week !== undefined ? it.day_of_week : it.day;
  const dayId = (rawDay !== undefined && !Number.isNaN(parseInt(rawDay, 10))) ? parseInt(rawDay, 10) : 1;
  return `${canonicalTitle}|${mediaType}|s${season}|e${episode}|d${dayId}`;
}

export function wrapPosterUrl(url, title = '', orig = '') {
  const origParam = orig ? `&orig=${encodeURIComponent(orig)}` : '';
  if (!url || String(url).includes('missing_original') || String(url).includes('missing_preview') || String(url).includes('favicon.svg')) {
    if (title) return `/api/media/image-proxy?title=${encodeURIComponent(title)}${origParam}&v=2`;
    return POSTER_FALLBACK_SVG;
  }
  if (url.startsWith('data:') || url.startsWith('assets/')) return url;
  const fixedUrl = String(url).replace('shikimori.one/', 'shikimori.io/');

  // Если открыто в офлайн WebView (file:), возвращаем прямой или распакованный URL
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    const unwrapped = unwrapPosterUrl(fixedUrl);
    if (unwrapped.startsWith('http://') || unwrapped.startsWith('https://')) {
      return unwrapped;
    }
    return unwrapPosterUrl(fixedUrl);
  }

  if (fixedUrl.startsWith('/api/media/image-proxy')) {
    let resUrl = fixedUrl;
    if (title && !resUrl.includes('title=')) {
      resUrl += `&title=${encodeURIComponent(title)}`;
    }
    if (orig && !resUrl.includes('orig=')) {
      resUrl += `&orig=${encodeURIComponent(orig)}`;
    }
    if (!resUrl.includes('v=')) {
      resUrl += '&v=2';
    }
    return resUrl;
  }

  return `/api/media/image-proxy?url=${encodeURIComponent(fixedUrl)}${title ? `&title=${encodeURIComponent(title)}` : ''}${origParam}&v=2`;
}

/**
 * Динамический расчет дней недели на основе текущей даты пользователя
 * @param {number} weekOffset 0 для текущей недели, 1 для следующей
 */
export function getWeekDays(weekOffset = 0) {
  const now = new Date();
  const day = now.getDay();
  // В JS 0 = Воскресенье. Пересчитываем так, чтобы понедельник был первым днем (offset 0)
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday + (weekOffset * 7));
  monday.setHours(0, 0, 0, 0);

  const dayNames = [
    { id: 1, name: 'Понедельник', short: 'ПН' },
    { id: 2, name: 'Вторник', short: 'ВТ' },
    { id: 3, name: 'Среда', short: 'СР' },
    { id: 4, name: 'Четверг', short: 'ЧТ' },
    { id: 5, name: 'Пятница', short: 'ПТ' },
    { id: 6, name: 'Суббота', short: 'СБ' },
    { id: 0, name: 'Воскресенье', short: 'ВС' }
  ];

  return dayNames.map((d, i) => {
    const curDate = new Date(monday);
    curDate.setDate(monday.getDate() + i);
    const dateFormatted = `${String(curDate.getDate()).padStart(2, '0')}.${String(curDate.getMonth() + 1).padStart(2, '0')}`;
    const fullDate = `${String(curDate.getDate()).padStart(2, '0')}.${String(curDate.getMonth() + 1).padStart(2, '0')}.${curDate.getFullYear()}`;
    return {
      ...d,
      date: dateFormatted,
      fullDate,
      timestamp: curDate.getTime()
    };
  });
}

function getIsoWeekKey(weekOffset = 0) {
  const days = getWeekDays(weekOffset);
  const monday = days[0];
  const d = new Date(monday.timestamp);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const isoWeek = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(isoWeek).padStart(2, '0')}_${monday.fullDate}`;
}

function createEmptyWeekStore(week) {
  return {
    week,
    weekKey: getIsoWeekKey(week === 'next' ? 1 : 0),
    revision: 0,
    updatedAt: 0,
    items: [],
    itemMap: new Map(),
    sourcesStatus: {},
    sourcesCompleted: 0,
    sourcesTotal: DEFAULT_TOTAL_SOURCES,
    refreshing: false,
    lastError: ''
  };
}

const _weekStores = {
  current: createEmptyWeekStore('current'),
  next: createEmptyWeekStore('next')
};

function getWeekStore(week) {
  const key = week === 'next' ? 'next' : 'current';
  const expectedWeekKey = getIsoWeekKey(key === 'next' ? 1 : 0);
  if (!_weekStores[key] || _weekStores[key].weekKey !== expectedWeekKey) {
    _weekStores[key] = createEmptyWeekStore(key);
  }
  return _weekStores[key];
}

function hydrateWeekStoreFromSession(week) {
  const store = getWeekStore(week);
  if (store.items.length > 0) return store;
  try {
    if (typeof sessionStorage === 'undefined') return store;
    const raw = sessionStorage.getItem(CAL_SESSION_PREFIX + store.week);
    if (!raw) return store;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.weekKey !== store.weekKey || !Array.isArray(parsed.items)) {
      sessionStorage.removeItem(CAL_SESSION_PREFIX + store.week);
      return store;
    }
    mergeItemsIntoStore(store, parsed.items);
    if (Number.isFinite(Number(parsed.revision))) store.revision = Number(parsed.revision);
    if (Number.isFinite(Number(parsed.updatedAt))) store.updatedAt = Number(parsed.updatedAt);
    if (parsed.sourcesStatus && typeof parsed.sourcesStatus === 'object') {
      store.sourcesStatus = { ...parsed.sourcesStatus };
    }
    if (Number.isFinite(Number(parsed.sourcesCompleted))) store.sourcesCompleted = Number(parsed.sourcesCompleted);
    if (Number.isFinite(Number(parsed.sourcesTotal)) && Number(parsed.sourcesTotal) > 0) {
      store.sourcesTotal = Number(parsed.sourcesTotal);
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return store;
}

function persistWeekStoreToSession(store) {
  try {
    if (typeof sessionStorage === 'undefined' || !store) return;
    const payload = {
      weekKey: store.weekKey,
      revision: store.revision,
      updatedAt: store.updatedAt,
      items: store.items,
      sourcesStatus: store.sourcesStatus,
      sourcesCompleted: store.sourcesCompleted,
      sourcesTotal: store.sourcesTotal
    };
    sessionStorage.setItem(CAL_SESSION_PREFIX + store.week, JSON.stringify(payload));
  } catch (_) { /* storm-monolith handled */ void _; }
}

function isRealPoster(url) {
  if (!url || typeof url !== 'string') return false;
  if (url.includes('favicon.svg') || url.includes('missing_original') || url.includes('missing_preview')) return false;
  return true;
}

function mergeTwoItems(existing, incoming) {
  const exPrio = SOURCE_PRIORITY[String(existing.source || '').toLowerCase()] || 50;
  const inPrio = SOURCE_PRIORITY[String(incoming.source || '').toLowerCase()] || 50;
  const primary = inPrio > exPrio ? incoming : existing;
  const secondary = primary === incoming ? existing : incoming;

  const poster = isRealPoster(primary.poster)
    ? primary.poster
    : (isRealPoster(secondary.poster) ? secondary.poster : (primary.poster || secondary.poster || ''));

  return {
    ...secondary,
    ...primary,
    poster,
    original_title: primary.original_title || secondary.original_title || '',
    episode_title: primary.episode_title || secondary.episode_title || '',
    studio: primary.studio || secondary.studio || '',
    quality: primary.quality || secondary.quality || '',
    rating: primary.rating || secondary.rating || '',
    air_time: primary.air_time || secondary.air_time || '',
    release_date: primary.release_date || secondary.release_date || '',
    genres: primary.genres || secondary.genres || '',
    description: primary.description || secondary.description || '',
    is4K: Boolean(primary.is4K || secondary.is4K),
    air_timestamp: primary.air_timestamp || secondary.air_timestamp || 0,
    calKey: existing.calKey || incoming.calKey
  };
}

function mergeItemsIntoStore(store, incomingList, daysConfig = null) {
  if (!Array.isArray(incomingList) || incomingList.length === 0) return false;
  const dayDateMap = {};
  if (Array.isArray(daysConfig)) {
    daysConfig.forEach(d => { dayDateMap[d.id] = d.date; });
  }

  let changed = false;
  for (const rawIt of incomingList) {
    if (!rawIt || !rawIt.title) continue;
    const norm = normalizeCalendarSeriesItem(rawIt);
    const rawDay = norm.day_of_week !== undefined ? norm.day_of_week : norm.day;
    const dayId = (rawDay !== undefined && !Number.isNaN(parseInt(rawDay, 10))) ? parseInt(rawDay, 10) : 1;
    const calKey = getCalendarCanonicalKey({ ...norm, day_of_week: dayId });
    if (!calKey) continue;

    const prepared = {
      ...norm,
      day_of_week: dayId,
      release_date: norm.release_date || dayDateMap[dayId] || '',
      calKey
    };

    const existing = store.itemMap.get(calKey);
    if (!existing) {
      store.itemMap.set(calKey, prepared);
      changed = true;
    } else {
      const merged = mergeTwoItems(existing, prepared);
      if (
        merged.poster !== existing.poster ||
        merged.studio !== existing.studio ||
        merged.episode_title !== existing.episode_title ||
        merged.air_time !== existing.air_time ||
        merged.rating !== existing.rating ||
        merged.quality !== existing.quality ||
        merged.release_date !== existing.release_date
      ) {
        store.itemMap.set(calKey, merged);
        changed = true;
      }
    }
  }

  if (changed) {
    store.items = Array.from(store.itemMap.values()).sort((a, b) => {
      const tsDiff = (Number(a.air_timestamp) || 0) - (Number(b.air_timestamp) || 0);
      if (tsDiff !== 0) return tsDiff;
      return String(a.title || '').localeCompare(String(b.title || ''), 'ru');
    });
  }
  return changed;
}

function updateStoreMetadataFromPayload(store, payload, { isSyncComplete = false } = {}) {
  if (!payload || typeof payload !== 'object') return;
  const rev = Number(payload.revision ?? payload.rev);
  if (Number.isFinite(rev) && rev >= store.revision) {
    store.revision = rev;
  }

  const rawUpdated = payload.updatedAt ?? payload.updated_at;
  if (rawUpdated) {
    const parsedTs = typeof rawUpdated === 'number' ? rawUpdated : Date.parse(rawUpdated);
    if (Number.isFinite(parsedTs) && parsedTs > 0) {
      store.updatedAt = parsedTs;
    }
  } else if (isSyncComplete) {
    store.updatedAt = Date.now();
  }

  const srcStatus = payload.sourcesStatus || payload.sources_status || payload.sources;
  if (srcStatus && typeof srcStatus === 'object' && !Array.isArray(srcStatus)) {
    store.sourcesStatus = { ...store.sourcesStatus, ...srcStatus };
  }
  if (payload.source && typeof payload.source === 'string') {
    store.sourcesStatus[payload.source] = payload.status || 'ok';
  }

  const statusValues = Object.values(store.sourcesStatus);
  const doneFromMap = statusValues.filter(v => {
    const st = typeof v === 'string' ? v.toLowerCase() : String(v?.status || '').toLowerCase();
    return st && st !== 'pending' && st !== 'loading' && st !== 'running' && st !== 'queued';
  }).length;

  const explicitTotal = Number(payload.sourcesTotal ?? payload.sources_total ?? payload.totalSources);
  if (Number.isFinite(explicitTotal) && explicitTotal > 0) {
    store.sourcesTotal = explicitTotal;
  } else if (statusValues.length > 0) {
    store.sourcesTotal = Math.max(statusValues.length, DEFAULT_TOTAL_SOURCES);
  }

  const explicitCompleted = Number(payload.sourcesCompleted ?? payload.sources_completed ?? payload.completedSources);
  if (Number.isFinite(explicitCompleted) && explicitCompleted >= 0) {
    store.sourcesCompleted = Math.min(store.sourcesTotal, explicitCompleted);
  } else if (doneFromMap > 0) {
    store.sourcesCompleted = Math.min(store.sourcesTotal, doneFromMap);
  }

  if (isSyncComplete) {
    store.refreshing = false;
    store.sourcesCompleted = store.sourcesTotal;
    if (!store.updatedAt) store.updatedAt = Date.now();
  } else if (typeof payload.refreshing === 'boolean') {
    store.refreshing = payload.refreshing;
  }
}

function teardownCalendarNetwork() {
  if (activeFetchController) {
    try { activeFetchController.abort(); } catch (_) { /* storm-monolith handled */ void _; }
    activeFetchController = null;
  }
  if (activeEventSource) {
    try { activeEventSource.close(); } catch (_) { /* storm-monolith handled */ void _; }
    activeEventSource = null;
  }
  activeStreamWeek = null;
}

function closeReleaseCalendarModal() {
  calendarModalOpen = false;
  teardownCalendarNetwork();
  const modal = document.getElementById('release-calendar-modal');
  if (modal) modal.classList.remove('is-open');
}

function updateSyncIndicator(store) {
  const pill = document.getElementById('cal-sync-status-pill');
  const dot = document.getElementById('cal-sync-status-dot');
  const textEl = document.getElementById('cal-sync-status-text');
  const refreshBtn = document.getElementById('cal-manual-refresh-btn');

  if (pill && dot && textEl) {
    if (store.refreshing) {
      const done = Math.min(store.sourcesCompleted || 0, store.sourcesTotal || DEFAULT_TOTAL_SOURCES);
      const total = store.sourcesTotal || DEFAULT_TOTAL_SOURCES;
      dot.style.background = 'var(--accent, #00d2ff)';
      dot.style.boxShadow = '0 0 8px var(--accent, #00d2ff)';
      textEl.textContent = `Фоновое обновление: ${done}/${total} источников...`;
      pill.dataset.state = 'syncing';
    } else if (store.updatedAt > 0) {
      const hhmm = formatTimeHHMM(store.updatedAt);
      dot.style.background = '#10b981';
      dot.style.boxShadow = '0 0 6px rgba(16, 185, 129, 0.55)';
      textEl.textContent = `Актуально - обновлено ${hhmm}`;
      pill.dataset.state = 'fresh';
    } else if (store.lastError && store.items.length > 0) {
      dot.style.background = '#f59e0b';
      dot.style.boxShadow = 'none';
      textEl.textContent = `Кэш сессии - обновлено ${formatTimeHHMM(Date.now())}`;
      pill.dataset.state = 'cached';
    } else {
      dot.style.background = 'var(--text-muted)';
      dot.style.boxShadow = 'none';
      textEl.textContent = 'Синхронизация расписания...';
      pill.dataset.state = 'idle';
    }
  }

  if (refreshBtn) {
    refreshBtn.disabled = Boolean(store.refreshing);
    refreshBtn.textContent = store.refreshing ? 'Обновление...' : 'Обновить';
  }
}

export async function openReleaseCalendarModal() {
  selectedWeek = 'current';
  selectedDay = new Date().getDay();
  userSelectedDayExplicitly = false;
  calendarModalOpen = true;

  let modal = document.getElementById('release-calendar-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop';
    modal.id = 'release-calendar-modal';
    modal.innerHTML = `
      <div class="storm-modal release-calendar-modal-dialog">
        <div class="storm-modal-header" style="justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
            <span style="display: inline-flex; align-items: center;">${stormIcon('calendar', 24)}</span>
            <div style="min-width: 0;">
              <h3 style="margin: 0; font-size: 17px; color: var(--hyp-fg, var(--text-primary));">Календарь релизов и расписание серий</h3>
              <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">Выход новых эпизодов и премьер в оригинале и студийном дубляже</div>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <div id="cal-sync-status-pill" class="cal-sync-pill" style="display: inline-flex; align-items: center; gap: 7px; padding: 4px 10px; border-radius: 6px; background: var(--hyp-surf-2, var(--bg-tertiary)); border: 1px solid var(--hyp-border, var(--border-subtle)); font-size: 11.5px; font-weight: 600; color: var(--hyp-fg, var(--text-primary));">
              <span id="cal-sync-status-dot" style="width: 8px; height: 8px; border-radius: 50%; background: var(--accent, #00d2ff); flex-shrink: 0;"></span>
              <span id="cal-sync-status-text">Синхронизация расписания...</span>
            </div>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="cal-manual-refresh-btn" title="Принудительно обновить расписание в фоне" style="border-radius: 6px; font-size: 11.5px; padding: 4px 10px;">
              Обновить
            </button>
            <button type="button" class="storm-modal-close" id="calendar-modal-close-btn" title="Закрыть" aria-label="Закрыть"><svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg></button>
          </div>
        </div>
        <div class="storm-modal-body" id="release-calendar-body" style="padding: 16px 20px 24px;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector('#calendar-modal-close-btn');
    if (closeBtn) closeBtn.onclick = () => closeReleaseCalendarModal();
    modal.onclick = (e) => { if (e.target === modal) closeReleaseCalendarModal(); };

    const manualRefreshBtn = modal.querySelector('#cal-manual-refresh-btn');
    if (manualRefreshBtn) {
      manualRefreshBtn.onclick = () => {
        const bodyEl = document.getElementById('release-calendar-body');
        if (bodyEl) loadAndRenderWeek(bodyEl, { forceRefresh: true });
      };
    }

    if (typeof MutationObserver === 'function') {
      modalCloseObserver = new MutationObserver(() => {
        if (!modal.classList.contains('is-open') && calendarModalOpen) {
          calendarModalOpen = false;
          teardownCalendarNetwork();
        }
      });
      modalCloseObserver.observe(modal, { attributes: true, attributeFilter: ['class'] });
    }
  }

  modal.classList.add('is-open');
  renderCalendarContent(document.getElementById('release-calendar-body'));
}

export const openReleaseCalendar = openReleaseCalendarModal;

async function renderCalendarContent(container) {
  if (!container) return;

  const currentDayIndex = new Date().getDay();
  selectedDay = currentDayIndex;
  userSelectedDayExplicitly = false;

  const curWeekDays = getWeekDays(0);
  const nxtWeekDays = getWeekDays(1);

  container.innerHTML = `
    <!-- Переключатель недель, режимы и равномерные сетки фильтров -->
    <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px;">
      <div style="display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center;">
        <div class="cal-week-switcher" style="margin-bottom: 0;">
          <button type="button" class="cal-week-btn ${selectedWeek === 'current' ? 'active' : ''}" data-week="current">
            <span class="cal-week-icon" style="display: inline-flex; align-items: center;">${stormIcon('calendar', 14)}</span>
            <span>Текущая неделя (${curWeekDays[0].date} - ${curWeekDays[6].date})</span>
          </button>
          <button type="button" class="cal-week-btn ${selectedWeek === 'next' ? 'active' : ''}" data-week="next">
            <span class="cal-week-icon" style="display: inline-flex; align-items: center;">${stormIcon('skip-next', 14)}</span>
            <span>Следующая неделя (${nxtWeekDays[0].date} - ${nxtWeekDays[6].date})</span>
          </button>
        </div>

        <!-- Режим отображения: Карточки / Сетка EPG -->
        <div class="cal-view-modes" style="display: flex; gap: 6px;">
          <button type="button" class="storm-btn storm-btn-sm ${currentViewMode === 'list' ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="cal-mode-list-btn" title="Отображение в виде карточек" style="border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
            ${stormIcon('calendar', 14)} Карточки
          </button>
          <button type="button" class="storm-btn storm-btn-sm ${currentViewMode === 'epg' ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="cal-mode-epg-btn" title="Сетка телепередач и каналов (EPG Guide)" style="border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
            ${stormIcon('tv', 14)} Сетка эфира (EPG)
          </button>
        </div>
      </div>

      <!-- Равномерные сетки фильтров форматов и студий (100% локальная фильтрация без сетевых запросов) -->
      <div style="display: flex; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px solid var(--hyp-border, var(--border-subtle));">
        <div class="cal-category-filters cal-category-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(115px, 1fr)); gap: 6px;">
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'all' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="all" style="border-radius: 6px; justify-content: center;">Все форматы</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'series' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="series" style="border-radius: 6px; justify-content: center;">Сериалы</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'anime' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="anime" style="border-radius: 6px; justify-content: center;">Аниме</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeCategoryFilter === 'movies' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-filter="movies" style="border-radius: 6px; justify-content: center;">Премьеры</button>
        </div>

        <div class="cal-source-filters cal-source-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 6px;">
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'all' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="all" style="border-radius: 6px; justify-content: center;">Все студии</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'lostfilm' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="lostfilm" title="Расписание зарубежных сериалов LostFilm" style="border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('mic', 13)} LostFilm</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'anilibria' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="anilibria" title="Расписание аниме от AniLibria" style="border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('mic', 13)} AniLibria</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'shikimori' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="shikimori" title="Календарь онгоингов Shikimori" style="border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('sparkle', 13)} Shikimori</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'tmdb' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="tmdb" title="Мировые кинопремьеры и сериалы TMDB" style="border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('film', 13)} TMDB / Кино</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'tvmaze' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="tvmaze" title="Премиальный эфир телеканалов США/UK" style="border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('globe', 13)} TVMaze</button>
          <button type="button" class="storm-btn storm-btn-sm ${activeSourceFilter === 'anixart' ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-source="anixart" title="Релизы и онгоинги AniXart" style="border-radius: 6px; justify-content: center; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('anime', 13)} AniXart / Студии</button>
        </div>
      </div>
    </div>

    <!-- Навигационная панель дней выбранной недели -->
    <div class="cal-days-navbar" id="cal-days-navbar"></div>

    <!-- Контейнер карточек эпизодов или EPG сетки -->
    <div id="calendar-day-items-grid" class="cal-items-grid"></div>
  `;

  // Переключение режимов отображения (100% из памяти без сетевых запросов)
  const modeListBtn = container.querySelector('#cal-mode-list-btn');
  const modeEpgBtn = container.querySelector('#cal-mode-epg-btn');
  if (modeListBtn && modeEpgBtn) {
    modeListBtn.onclick = () => {
      if (currentViewMode === 'list') return;
      currentViewMode = 'list';
      modeListBtn.className = 'storm-btn storm-btn-sm storm-btn-primary';
      modeEpgBtn.className = 'storm-btn storm-btn-sm storm-btn-secondary';
      renderScheduleFromStore(container, selectedWeek);
    };
    modeEpgBtn.onclick = () => {
      if (currentViewMode === 'epg') return;
      currentViewMode = 'epg';
      modeListBtn.className = 'storm-btn storm-btn-sm storm-btn-secondary';
      modeEpgBtn.className = 'storm-btn storm-btn-sm storm-btn-primary';
      renderScheduleFromStore(container, selectedWeek);
    };
  }

  // Переключение недель (отменяет предыдущий fetch и SSE поток)
  const weekBtns = container.querySelectorAll('.cal-week-btn');
  weekBtns.forEach(btn => {
    btn.onclick = () => {
      const nextWeek = btn.dataset.week === 'next' ? 'next' : 'current';
      if (nextWeek === selectedWeek) return;
      selectedWeek = nextWeek;
      userSelectedDayExplicitly = false;
      selectedDay = selectedWeek === 'next' ? 1 : new Date().getDay();
      weekBtns.forEach(b => b.classList.toggle('active', b.dataset.week === selectedWeek));
      loadAndRenderWeek(container, { forceRefresh: false });
    };
  });

  // Фильтрация категорий (100% из памяти без сетевых запросов)
  const filterBtns = container.querySelectorAll('.cal-category-filters button');
  filterBtns.forEach(btn => {
    btn.onclick = () => {
      activeCategoryFilter = btn.dataset.filter;
      filterBtns.forEach(b => {
        b.classList.toggle('storm-btn-primary', b.dataset.filter === activeCategoryFilter);
        b.classList.toggle('storm-btn-secondary', b.dataset.filter !== activeCategoryFilter);
      });
      renderScheduleFromStore(container, selectedWeek);
    };
  });

  // Фильтрация источников и студий (100% из памяти без сетевых запросов)
  const sourceBtns = container.querySelectorAll('.cal-source-filters button');
  sourceBtns.forEach(btn => {
    btn.onclick = () => {
      activeSourceFilter = btn.dataset.source;
      sourceBtns.forEach(b => {
        b.classList.toggle('storm-btn-primary', b.dataset.source === activeSourceFilter);
        b.classList.toggle('storm-btn-secondary', b.dataset.source !== activeSourceFilter);
      });
      renderScheduleFromStore(container, selectedWeek);
    };
  });

  await loadAndRenderWeek(container, { forceRefresh: false });
}

function openWeekScheduleStream(container, week, { forceRefresh = false } = {}) {
  if (activeEventSource) {
    try { activeEventSource.close(); } catch (_) { /* storm-monolith handled */ void _; }
    activeEventSource = null;
    activeStreamWeek = null;
  }

  if (!calendarModalOpen || week !== selectedWeek) return;
  if (typeof EventSource !== 'function') return;
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') return;

  const store = getWeekStore(week);
  const daysConfig = week === 'next' ? getWeekDays(1) : getWeekDays(0);
  const sseUrl = `/api/media/schedule/stream?week=${encodeURIComponent(week)}&since_rev=${encodeURIComponent(store.revision || 0)}${forceRefresh ? '&refresh=1' : ''}`;

  let es;
  try {
    es = new EventSource(sseUrl);
  } catch (_) {
    return;
  }
  activeEventSource = es;
  activeStreamWeek = week;

  const applySsePayload = (eventType, rawData) => {
    if (activeEventSource !== es || !calendarModalOpen || week !== selectedWeek) {
      try { es.close(); } catch (_) { /* storm-monolith handled */ void _; }
      return;
    }
    let payload = null;
    try {
      payload = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
    } catch (_) {
      return;
    }
    if (!payload || typeof payload !== 'object') return;

    const batchItems = Array.isArray(payload.items)
      ? payload.items
      : (Array.isArray(payload.added) ? payload.added : (Array.isArray(payload.schedule) ? payload.schedule : []));

    const isComplete = eventType === 'sync_complete' || payload.type === 'sync_complete' || payload.complete === true;
    const changed = mergeItemsIntoStore(store, batchItems, daysConfig);
    updateStoreMetadataFromPayload(store, payload, { isSyncComplete: isComplete });
    store.lastError = '';

    if (store.items.length > 0) {
      persistWeekStoreToSession(store);
    }

    if (changed || isComplete || store.items.length > 0) {
      renderScheduleFromStore(container, week);
    }
    updateSyncIndicator(store);

    if (isComplete) {
      try { es.close(); } catch (_) { /* storm-monolith handled */ void _; }
      if (activeEventSource === es) {
        activeEventSource = null;
        activeStreamWeek = null;
      }
    }
  };

  es.addEventListener('snapshot', (ev) => applySsePayload('snapshot', ev.data));
  es.addEventListener('source_batch', (ev) => applySsePayload('source_batch', ev.data));
  es.addEventListener('sync_complete', (ev) => applySsePayload('sync_complete', ev.data));
  es.onmessage = (ev) => {
    try {
      const parsed = JSON.parse(ev.data);
      const evType = parsed?.event || parsed?.type || 'source_batch';
      applySsePayload(evType, parsed);
    } catch (_) { /* storm-monolith handled */ void _; }
  };

  es.onerror = () => {
    try { es.close(); } catch (_) { /* storm-monolith handled */ void _; }
    if (activeEventSource === es) {
      activeEventSource = null;
      activeStreamWeek = null;
    }
    if (!calendarModalOpen || week !== selectedWeek) return;
    store.refreshing = false;
    if (!store.updatedAt && store.items.length > 0) {
      store.updatedAt = Date.now();
    }
    updateSyncIndicator(store);
    if (store.items.length === 0) {
      renderEmptyErrorState(container, daysConfig);
    }
  };
}

async function loadAndRenderWeek(container, { forceRefresh = false } = {}) {
  const week = selectedWeek === 'next' ? 'next' : 'current';
  const daysConfig = week === 'next' ? getWeekDays(1) : getWeekDays(0);

  // Отменяем любой устаревший fetch и SSE поток от предыдущей недели
  teardownCalendarNetwork();

  // 1. Мгновенная отрисовка из кэша памяти / sessionStorage (<10 мс, без блокирующего спиннера)
  const store = hydrateWeekStoreFromSession(week);
  store.refreshing = true;
  store.lastError = '';
  updateSyncIndicator(store);

  if (store.items.length > 0) {
    renderScheduleFromStore(container, week);
  } else {
    renderDaysNavbarInPlace(container, {}, daysConfig);
    const grid = container.querySelector('#calendar-day-items-grid');
    if (grid) {
      grid.className = 'cal-items-grid';
      grid.innerHTML = `
        <div class="cal-loading-placeholder" style="grid-column: 1 / -1; text-align: center; padding: 36px 20px; color: var(--text-muted); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;">
          <div class="storm-spinner" style="width: 32px; height: 32px; border-width: 3px;"></div>
          <div style="font-size: 14px; font-weight: 700; color: var(--hyp-fg, var(--text-primary));">Фоновая загрузка актуального расписания...</div>
          <div style="font-size: 11.5px; color: var(--text-muted);">Карточки появятся мгновенно по мере ответа источников LostFilm, AniLibria, Shikimori, TMDB и TVMaze</div>
        </div>
      `;
    }
  }

  // 2. Быстрый запрос тёплого серверного снапшота (?instant=1) с AbortController
  const controller = new AbortController();
  activeFetchController = controller;
  const fetchUrl = `/api/media/schedule?week=${encodeURIComponent(week)}&instant=1${forceRefresh ? '&refresh=1' : ''}`;

  try {
    const res = await fetch(fetchUrl, { signal: controller.signal });
    if (controller.signal.aborted || !calendarModalOpen || week !== selectedWeek) return;

    if (res.ok) {
      const schedData = await res.json();
      if (controller.signal.aborted || !calendarModalOpen || week !== selectedWeek) return;

      const liveList = Array.isArray(schedData)
        ? schedData
        : (schedData.items || schedData.schedule || []);
      const isLegacyComplete = !Array.isArray(schedData) && typeof schedData.refreshing === 'undefined' && liveList.length > 0;

      mergeItemsIntoStore(store, liveList, daysConfig);
      updateStoreMetadataFromPayload(store, Array.isArray(schedData) ? {} : schedData, {
        isSyncComplete: isLegacyComplete && !forceRefresh
      });
      if (store.items.length > 0) {
        persistWeekStoreToSession(store);
        renderScheduleFromStore(container, week);
      }
      updateSyncIndicator(store);
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
    store.lastError = err?.message || 'Ошибка сети';
    console.warn('[Calendar] Сетевая синхронизация instant snapshot:', store.lastError);
  } finally {
    if (activeFetchController === controller) {
      activeFetchController = null;
    }
  }

  if (!calendarModalOpen || week !== selectedWeek) return;

  // 3. Подключаем живой SSE поток для инкрементальных source_batch и sync_complete
  openWeekScheduleStream(container, week, { forceRefresh });
}

function renderEmptyErrorState(container, daysConfig) {
  renderDaysNavbarInPlace(container, {}, daysConfig);
  const grid = container.querySelector('#calendar-day-items-grid');
  if (grid) {
    grid.className = 'cal-items-grid';
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 48px 20px; color: var(--text-muted); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;">
        <div style="display: inline-flex; align-items: center; justify-content: center;">${stormIcon('radio', 36)}</div>
        <div style="font-size: 15px; font-weight: 700; color: var(--hyp-fg, var(--text-primary));">Не удалось загрузить расписание</div>
        <div style="font-size: 12px; color: var(--text-muted); max-width: 380px;">Проверьте интернет-соединение или повторите синхронизацию</div>
        <button type="button" class="storm-btn storm-btn-primary" id="cal-retry-sync-btn" style="margin-top: 6px; padding: 8px 18px; border-radius: 6px; display: inline-flex; align-items: center; gap: 6px;">
          ${stormIcon('refresh', 15)} Повторить попытку
        </button>
      </div>
    `;
    const retryBtn = grid.querySelector('#cal-retry-sync-btn');
    if (retryBtn) retryBtn.onclick = () => loadAndRenderWeek(container, { forceRefresh: true });
  }
}

function filterScheduleItemsInMemory(allItems) {
  let filteredItems = Array.isArray(allItems) ? allItems : [];

  if (activeSourceFilter !== 'all') {
    filteredItems = filteredItems.filter(it => {
      const studioLow = String(it.studio || '').toLowerCase();
      if (activeSourceFilter === 'lostfilm') return it.source === 'lostfilm' || studioLow.includes('lostfilm');
      if (activeSourceFilter === 'anilibria') return it.source === 'anilibria' || studioLow.includes('anilibria');
      if (activeSourceFilter === 'shikimori') return it.source === 'shikimori' || studioLow.includes('shikimori');
      if (activeSourceFilter === 'tmdb') return it.source === 'tmdb' || studioLow.includes('red head sound') || studioLow.includes('tvshows');
      if (activeSourceFilter === 'tvmaze') return it.source === 'tvmaze';
      if (activeSourceFilter === 'anixart') return it.source === 'anixart' || studioLow.includes('anixart');
      return true;
    });
  }

  if (activeCategoryFilter === 'series') {
    filteredItems = filteredItems.filter(it => it.media_type === 'series' || (it.episode && it.episode > 0 && !String(it.genres || '').includes('Аниме')));
  } else if (activeCategoryFilter === 'anime') {
    filteredItems = filteredItems.filter(it => String(it.media_type || '').includes('anime') || it.source === 'shikimori' || String(it.genres || '').includes('Аниме') || String(it.studio || '').includes('AniLibria'));
  } else if (activeCategoryFilter === 'movies') {
    filteredItems = filteredItems.filter(it => it.media_type === 'movie' || it.media_type === 'anime-movie' || String(it.episode_title || '').includes('премьера') || String(it.genres || '').includes('Кинопремьера') || String(it.episode_title || '').includes('Мировая премьера'));
  }

  return filteredItems;
}

function groupItemsByDay(items, daysConfig) {
  const dayGroups = {};
  daysConfig.forEach(d => { dayGroups[d.id] = []; });
  items.forEach(it => {
    const rawDay = it.day_of_week !== undefined ? it.day_of_week : it.day;
    const dayId = (rawDay !== undefined && !Number.isNaN(parseInt(rawDay, 10))) ? parseInt(rawDay, 10) : 1;
    if (dayGroups[dayId]) {
      dayGroups[dayId].push(it);
    }
  });
  return dayGroups;
}

function renderDaysNavbarInPlace(container, dayGroups, daysConfig) {
  const daysNav = container.querySelector('#cal-days-navbar');
  if (!daysNav) return;

  const currentDayIndex = new Date().getDay();
  const weekSignature = `${selectedWeek}_${daysConfig[0]?.fullDate || ''}`;
  const existingButtons = daysNav.querySelectorAll('.cal-day-pill');

  if (daysNav.dataset.weekSig !== weekSignature || existingButtons.length !== daysConfig.length) {
    daysNav.dataset.weekSig = weekSignature;
    daysNav.innerHTML = daysConfig.map(d => {
      const isToday = selectedWeek === 'current' && d.id === currentDayIndex;
      const isAct = d.id === selectedDay;
      const count = dayGroups[d.id]?.length || 0;
      return `
        <button type="button" class="cal-day-pill ${isAct ? 'active' : ''} ${isToday ? 'is-today' : ''}" data-day="${d.id}">
          <div class="cal-day-pill-content">
            <span class="cal-day-full-name">${d.name} (${d.date})</span>
            <span class="cal-day-short-name">${d.short} ${d.date}</span>
            <span class="cal-day-count-badge">${count}</span>
          </div>
          ${isToday ? '<span class="cal-day-today-tag">Сегодня</span>' : ''}
        </button>
      `;
    }).join('');

    daysNav.querySelectorAll('.cal-day-pill').forEach(btn => {
      btn.onclick = () => {
        selectedDay = parseInt(btn.dataset.day, 10);
        userSelectedDayExplicitly = true;
        renderScheduleFromStore(container, selectedWeek);
      };
    });
    return;
  }

  // Точечное обновление счетчиков и активного дня без перерисовки DOM
  existingButtons.forEach(btn => {
    const dId = parseInt(btn.dataset.day, 10);
    const isToday = selectedWeek === 'current' && dId === currentDayIndex;
    const isAct = dId === selectedDay;
    const count = dayGroups[dId]?.length || 0;
    btn.classList.toggle('active', isAct);
    btn.classList.toggle('is-today', isToday);
    const badge = btn.querySelector('.cal-day-count-badge');
    if (badge && badge.textContent !== String(count)) {
      badge.textContent = String(count);
    }
  });
}

function renderScheduleFromStore(container, week = selectedWeek) {
  const daysNav = container.querySelector('#cal-days-navbar');
  const grid = container.querySelector('#calendar-day-items-grid');
  if (!daysNav || !grid) return;

  const store = getWeekStore(week);
  const daysConfig = week === 'next' ? getWeekDays(1) : getWeekDays(0);
  const filteredItems = filterScheduleItemsInMemory(store.items);
  const dayGroups = groupItemsByDay(filteredItems, daysConfig);
  const currentDayIndex = new Date().getDay();

  // Автовыбор дня только если пользователь не выбирал день вручную
  if (!userSelectedDayExplicitly && (!dayGroups[selectedDay] || dayGroups[selectedDay].length === 0)) {
    if (week === 'current' && dayGroups[currentDayIndex] && dayGroups[currentDayIndex].length > 0) {
      selectedDay = currentDayIndex;
    } else {
      const firstAvailable = daysConfig.find(d => dayGroups[d.id] && dayGroups[d.id].length > 0);
      if (firstAvailable) selectedDay = firstAvailable.id;
    }
  }

  renderDaysNavbarInPlace(container, dayGroups, daysConfig);
  renderActiveDayView(grid, dayGroups[selectedDay] || [], selectedDay, week, store.refreshing);
}

function renderActiveDayView(grid, items, dayId, week, isRefreshing = false) {
  if (currentViewMode === 'epg') {
    grid.className = 'cal-epg-container';
    renderEpgMatrixGuide(grid, items, dayId, week, isRefreshing);
  } else {
    grid.className = 'cal-items-grid';
    patchDayGridInPlace(grid, items, dayId, week, isRefreshing);
  }
}

function openCalendarItemInPlayer(it) {
  if (!it) return;
  openPlayerModal({
    id: it.id,
    title: it.title,
    original_title: it.original_title || '',
    poster: it.poster,
    year: it.year,
    source: it.source || 'fanfilm4k',
    media_type: it.media_type || 'series'
  }, {
    initialSeason: it.season || 1,
    initialEpisode: it.episode || 1
  });
}

function renderEpgMatrixGuide(grid, items, dayId, week, isRefreshing = false) {
  const prevScrollTop = grid.scrollTop;
  const trackScrollMap = new Map();
  grid.querySelectorAll('.epg-matrix-shows-track[data-epg-studio]').forEach(tr => {
    trackScrollMap.set(tr.dataset.epgStudio, tr.scrollLeft);
  });

  if (!items || items.length === 0) {
    if (isRefreshing) return;
    grid.innerHTML = `
      <div style="text-align: center; padding: 48px 20px; color: var(--text-muted);">
        <div style="margin-bottom: 8px; display: inline-flex; align-items: center; justify-content: center;">${stormIcon('tv', 32)}</div>
        <div style="font-size: 14px; font-weight: 600; color: var(--hyp-fg, var(--text-primary));">В этот день трансляций не запланировано</div>
      </div>
    `;
    return;
  }

  const timeSlots = ['17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];
  const studios = ['LostFilm', 'AniLibria', 'Shikimori', 'Red Head Sound', 'TVShows', 'Apple TV+'];

  const itemByKey = new Map();
  items.forEach((it, idx) => {
    const key = it.calKey || getCalendarCanonicalKey(it) || String(it.id || idx);
    itemByKey.set(key, it);
  });

  grid.innerHTML = `
    <div class="epg-matrix-table-wrap">
      <div class="epg-matrix-timeline-header">
        <div class="epg-channel-header-cell">Канал / Студия</div>
        <div class="epg-times-ruler">
          ${timeSlots.map(t => `<div class="epg-time-tick"><span>${t}</span></div>`).join('')}
        </div>
      </div>

      <div class="epg-matrix-channels-body">
        ${studios.map(studio => {
          const studioItems = items.filter(it => (it.studio && it.studio.toLowerCase().includes(studio.toLowerCase())) || (!it.studio && studio === 'LostFilm'));
          return `
            <div class="epg-matrix-row">
              <div class="epg-matrix-channel-info">
                <span class="epg-studio-badge">${escapeHtml(studio)}</span>
              </div>
              <div class="epg-matrix-shows-track" data-epg-studio="${escapeHtml(studio)}">
                ${studioItems.length > 0 ? studioItems.map((it, idx) => {
                  const posterUrl = wrapPosterUrl(it.poster, it.title, it.original_title || '');
                  const calKey = it.calKey || getCalendarCanonicalKey(it) || String(it.id || idx);
                  const ariaLabel = `${it.title} - S${it.season || 1}:E${it.episode || 1} - ${it.air_time || '20:00 МСК'}`;
                  return `
                    <div class="epg-show-card" tabindex="0" role="button" aria-label="${escapeHtml(ariaLabel)}" data-id="${escapeHtml(it.id)}" data-cal-key="${escapeHtml(calKey)}" title="${escapeHtml(it.title)}: ${escapeHtml(it.air_time || '20:00 МСК')}">
                      <img src="${posterUrl}" class="epg-show-thumb" alt="${escapeHtml(it.title)}" onerror="if(!this.dataset.triedDirect && this.src && this.src.includes('/api/media/image-proxy')){ this.dataset.triedDirect='1'; try { const u = new URLSearchParams(this.src.split('?')[1]).get('url'); if(u){ this.src=u; return; } }catch (_) { /* storm-monolith handled */ void _; } } this.onerror=null; this.src='${POSTER_FALLBACK_SVG}';">
                      <div class="epg-show-meta">
                        <div class="epg-show-time">${escapeHtml(it.air_time || '20:00 МСК')}</div>
                        <div class="epg-show-title">${escapeHtml(it.title)}</div>
                        <div class="epg-show-ep">S${it.season || 1}:E${it.episode || 1}</div>
                      </div>
                    </div>
                  `;
                }).join('') : '<div class="epg-no-shows-slot">Нет эфира в этот день</div>'}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  grid.querySelectorAll('.epg-show-card').forEach(card => {
    const activateCard = () => {
      const it = itemByKey.get(card.dataset.calKey) || items.find(x => String(x.id) === String(card.dataset.id));
      openCalendarItemInPlayer(it);
    };
    card.onclick = activateCard;
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        activateCard();
      }
    };
  });

  grid.scrollTop = prevScrollTop;
  grid.querySelectorAll('.epg-matrix-shows-track[data-epg-studio]').forEach(tr => {
    const savedLeft = trackScrollMap.get(tr.dataset.epgStudio);
    if (typeof savedLeft === 'number') tr.scrollLeft = savedLeft;
  });
}

function buildCalendarCardMarkup(it, dayId, week) {
  const currentDayIndex = new Date().getDay();
  const season = it.season || 1;
  const episode = it.episode || 1;
  const is4K = Boolean(it.is4K || it.quality?.includes('4K'));
  const posterUrl = wrapPosterUrl(it.poster, it.title, it.original_title || '');

  let statusIcon = 'calendar';
  let statusText = `${it.release_date || ''} в ${it.air_time || '20:00 МСК'}`;
  let statusClass = 'upcoming';

  if (week === 'current') {
    if (dayId === currentDayIndex) {
      statusIcon = 'dot-error';
      statusText = `Сегодня в ${it.air_time || '20:00 МСК'}`;
      statusClass = 'today';
    } else {
      const normDay = dayId === 0 ? 7 : dayId;
      const normCur = currentDayIndex === 0 ? 7 : currentDayIndex;
      if (normDay < normCur) {
        statusIcon = 'check-circle';
        statusText = 'Вышла на этой неделе';
        statusClass = 'released';
      }
    }
  }

  const isMovie = it.media_type === 'movie' || it.media_type === 'anime-movie' || it.episode_title === 'Мировая премьера';
  const displayTitle = String(it.title || '').replace(/\s*[\u2012-\u2015]\s*/g, ' - ').trim();
  const displayEpTitle = String(it.episode_title || '').replace(/\s*[\u2012-\u2015]\s*/g, ' - ').trim();
  const epBadge = isMovie ? 'Премьера' : `S${season} - E${episode}`;
  const epLabel = isMovie
    ? (it.genres || 'Мировая премьера')
    : `Сезон ${season}, Серия ${episode}${displayEpTitle ? ` - «${escapeHtml(displayEpTitle)}»` : ''}`;
  const isUpcomingFlag = statusClass !== 'released' && (typeof window.isUpcomingMediaItem === 'function' ? window.isUpcomingMediaItem(it) : Boolean(it.is_upcoming));
  const safeTitleAttr = escapeHtml(displayTitle).replace(/'/g, '&#39;');
  const safeOrigAttr = escapeHtml(it.original_title || '').replace(/'/g, '&#39;');

  const sig = `${displayTitle}|${season}|${episode}|${displayEpTitle}|${posterUrl}|${statusClass}|${statusText}|${it.studio || ''}|${it.rating || ''}|${it.quality || ''}|${isUpcomingFlag ? 1 : 0}`;

  const innerHtml = `
    <!-- Постер с обложкой релиза -->
    <div class="cal-poster-wrap">
      <img src="${posterUrl}" class="cal-poster-img" alt="${escapeHtml(displayTitle)}" loading="lazy" onerror="if(!this.dataset.triedFallback){ this.dataset.triedFallback='1'; this.src='/api/media/image-proxy?title=' + encodeURIComponent('${safeTitleAttr}') + '&orig=' + encodeURIComponent('${safeOrigAttr}'); } else { this.onerror=null; this.src='${POSTER_FALLBACK_SVG}'; }">
      <span class="cal-poster-ep-badge">${epBadge}</span>
      ${isUpcomingFlag
        ? '<span class="cal-poster-4k-badge" style="background: #b45309; color: #ffffff; border-radius: 5px;">ОЖИДАЕТСЯ</span>'
        : (is4K || statusClass === 'released' ? '<span class="cal-poster-4k-badge">4K UHD</span>' : '')}
    </div>

    <!-- Информация об эпизоде -->
    <div class="cal-info-wrap">
      <div class="cal-header-zone">
        <h4 class="cal-card-title" title="${escapeHtml(displayTitle)}">${escapeHtml(displayTitle)}</h4>
        <div class="cal-ep-indicator ${statusClass}">
          <span class="cal-ep-name">${epLabel}</span>
          <span class="cal-time-pill" style="display: inline-flex; align-items: center; gap: 4px;">${stormIcon(statusIcon, 12)} ${escapeHtml(statusText)}</span>
        </div>
      </div>

      <!-- Метаданные: Студия, Качество, Рейтинг -->
      <div class="cal-meta-badges">
        <span class="cal-meta-badge cal-badge-year">${escapeHtml(it.year || '2026')}</span>
        ${it.studio ? `<span class="cal-meta-badge ${it.studio.toLowerCase().includes('lostfilm') ? 'cal-badge-lostfilm' : 'cal-badge-studio'}" style="display: inline-flex; align-items: center; gap: 4px;">${stormIcon('mic', 11)} ${escapeHtml(it.studio)}</span>` : ''}
        ${it.rating ? `<span class="cal-meta-badge cal-badge-rating" style="display: inline-flex; align-items: center; gap: 4px;">${stormIcon('star', 11)} ${escapeHtml(it.rating)}</span>` : ''}
        ${it.quality ? `<span class="cal-meta-badge cal-badge-quality">${escapeHtml(it.quality)}</span>` : ''}
      </div>

      <!-- Кнопка запуска -->
      <div class="cal-actions-row">
        <button type="button" class="storm-btn storm-btn-primary cal-watch-btn" data-id="${escapeHtml(it.id)}" style="flex: 1; padding: 6px 12px; font-size: 12px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
          ${stormIcon('play', 12)} ${isMovie ? 'Смотреть фильм' : `Смотреть S${season}:E${episode}`}
        </button>
        <button type="button" class="storm-btn storm-btn-secondary cal-notify-btn" title="Напомнить о выходе" aria-label="Напомнить о выходе" style="padding: 6px 10px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;">
          ${stormIcon('bell', 14)}
        </button>
      </div>
    </div>
  `;

  return { sig, innerHtml };
}

function bindCalendarCardEvents(card, it) {
  const playBtn = card.querySelector('.cal-watch-btn');
  const notifyBtn = card.querySelector('.cal-notify-btn');
  const startWatching = () => openCalendarItemInPlayer(it);

  if (playBtn) playBtn.onclick = (e) => { e.stopPropagation(); startWatching(); };
  if (notifyBtn) {
    notifyBtn.onclick = (e) => {
      e.stopPropagation();
      showToast(`Напоминание для «${it.title}» добавлено`, 'success');
    };
  }
  card.onclick = () => startWatching();
}

function patchDayGridInPlace(grid, items, dayId, week, isRefreshing = false) {
  const prevScrollTop = grid.scrollTop;

  if (!items || items.length === 0) {
    if (isRefreshing && grid.querySelector('.cal-loading-placeholder')) {
      return;
    }
    grid.innerHTML = `
      <div class="cal-empty-state" style="grid-column: 1 / -1; text-align: center; padding: 48px 20px; color: var(--text-muted);">
        <div style="margin-bottom: 8px; display: inline-flex; align-items: center; justify-content: center;">${stormIcon('film', 32)}</div>
        <div style="font-size: 14px; font-weight: 600; color: var(--hyp-fg, var(--text-primary));">В этот день релизов по выбранному фильтру не запланировано</div>
        <div style="font-size: 12px; margin-top: 4px;">Выберите другой день недели или категорию «Все форматы»</div>
      </div>
    `;
    return;
  }

  // Удаляем некарточные заглушки (loading/empty/EPG) при появлении карточек
  Array.from(grid.children).forEach(child => {
    if (!child.classList.contains('cal-card')) {
      child.remove();
    }
  });

  const existingByKey = new Map();
  grid.querySelectorAll(':scope > .cal-card[data-cal-key]').forEach(card => {
    existingByKey.set(card.dataset.calKey, card);
  });

  const desiredKeys = new Set();
  const orderedNodes = [];

  items.forEach((it, idx) => {
    const key = it.calKey || getCalendarCanonicalKey(it) || String(it.id || idx);
    if (desiredKeys.has(key)) return;
    desiredKeys.add(key);

    const { sig, innerHtml } = buildCalendarCardMarkup(it, dayId, week);
    let card = existingByKey.get(key);
    if (!card) {
      card = document.createElement('div');
      card.className = 'cal-card storm-card';
      card.dataset.id = String(it.id || '');
      card.dataset.calKey = key;
      card.dataset.calSig = sig;
      card.innerHTML = innerHtml;
      bindCalendarCardEvents(card, it);
    } else if (card.dataset.calSig !== sig) {
      card.dataset.id = String(it.id || '');
      card.dataset.calSig = sig;
      card.innerHTML = innerHtml;
      bindCalendarCardEvents(card, it);
    } else {
      bindCalendarCardEvents(card, it);
    }
    orderedNodes.push(card);
  });

  // Удаляем карточки, которых больше нет в отфильтрованном наборе
  existingByKey.forEach((card, key) => {
    if (!desiredKeys.has(key)) {
      card.remove();
    }
  });

  // Выравниваем порядок карточек точечно без пересоздания существующих узлов
  orderedNodes.forEach((node, idx) => {
    const currentAtIdx = grid.children[idx];
    if (currentAtIdx !== node) {
      grid.insertBefore(node, currentAtIdx || null);
    }
  });

  grid.scrollTop = prevScrollTop;
}
