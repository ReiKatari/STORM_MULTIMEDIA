/* ==========================================================================
   STORM MULTIMEDIA - МОДУЛЬ ЗАКЛАДОК, СТАТУСОВ И ПОЛЬЗОВАТЕЛЬСКИХ СПИСКОВ
   ========================================================================== */

import { getToken, showToast } from './auth.js?v=2.1.9';
import { t } from './i18n.js?v=2.1.9';
import { normalizeStatus } from './status-icons.js?v=2.1.9';

let _achModPromise = null;
function trackClientActionLazy(action, meta) {
  (_achModPromise ||= import('./achievements.js?v=2.1.9'))
    .then(m => m.trackClientAction?.(action, meta))
    .catch(() => {});
}

function isWatchHistoryEnabled() {
  try {
    return localStorage.getItem('storm_save_history') !== 'false';
  } catch (_) {
    return true;
  }
}

let memoryBookmarksCache = [];
const bookmarksByIdMap = new Map();
const bookmarksByStrippedIdMap = new Map();
const bookmarksByCanonMap = new Map();
const bookmarksByNormTitleMap = new Map();
const canonTitleMemo = new Map();

function memoizedCanonicalTitle(str) {
  if (!str) return '';
  let res = canonTitleMemo.get(str);
  if (res === undefined) {
    if (canonTitleMemo.size > 2000) canonTitleMemo.clear();
    res = normalizeCanonicalTitleMatch(str);
    canonTitleMemo.set(str, res);
  }
  return res;
}

function rebuildBookmarkIndexes(bookmarks) {
  bookmarksByIdMap.clear();
  bookmarksByStrippedIdMap.clear();
  bookmarksByCanonMap.clear();
  bookmarksByNormTitleMap.clear();
  if (!Array.isArray(bookmarks)) return;
  for (const b of bookmarks) {
    if (!b) continue;
    const bId = String(b.id || b.media_id || '').trim();
    if (bId) {
      bookmarksByIdMap.set(bId, b);
      const bStripped = bId.replace(/^[a-z]+_(?:up_|movie_|tv_|series_)?/i, '');
      if (bStripped && bStripped !== bId) {
        bookmarksByStrippedIdMap.set(bStripped, b);
      }
    }
    const bTitle = String(b.title || '').trim();
    if (bTitle) {
      const bCanon = memoizedCanonicalTitle(bTitle);
      if (bCanon) bookmarksByCanonMap.set(bCanon, b);
      const bNorm = bTitle.toLowerCase().replace(/\u0451/g, '\u0435').replace(/\s*[\(\[][^\)\]]*[\)\]]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, '').trim();
      if (bNorm) bookmarksByNormTitleMap.set(bNorm, b);
      const simpleLow = bTitle.toLowerCase().trim();
      if (simpleLow) bookmarksByNormTitleMap.set(simpleLow, b);
    }
    const bOrig = String(b.original_title || '').trim();
    if (bOrig) {
      const bOrigCanon = memoizedCanonicalTitle(bOrig);
      if (bOrigCanon && !bookmarksByCanonMap.has(bOrigCanon)) {
        bookmarksByCanonMap.set(bOrigCanon, b);
      }
    }
  }
}

export function setMemoryBookmarksCache(bookmarks = []) {
  if (Array.isArray(bookmarks)) {
    memoryBookmarksCache = bookmarks;
    rebuildBookmarkIndexes(bookmarks);
    if (typeof window !== 'undefined') {
      window.__STORM_MEMORY_BOOKMARKS__ = bookmarks;
      window.setMemoryBookmarksCache = setMemoryBookmarksCache;
    }
  }
}

if (typeof window !== 'undefined' && Array.isArray(window.__STORM_MEMORY_BOOKMARKS__)) {
  setMemoryBookmarksCache(window.__STORM_MEMORY_BOOKMARKS__);
} else if (typeof window !== 'undefined' && Array.isArray(window.__STORM_BOOTSTRAP_DATA__?.bookmarks)) {
  setMemoryBookmarksCache(window.__STORM_BOOTSTRAP_DATA__.bookmarks);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storm:db-hydrated', (e) => {
    if (Array.isArray(e.detail?.bookmarks)) {
      setMemoryBookmarksCache(e.detail.bookmarks);
    }
  });
}

export function getMemoryBookmarksCache() {
  return memoryBookmarksCache;
}

export function findBookmarkForMedia(mediaObj) {
  if (!mediaObj) return null;
  const rawId = String(mediaObj.id || mediaObj.media_id || '').trim();
  if (rawId) {
    if (bookmarksByIdMap.has(rawId)) return bookmarksByIdMap.get(rawId);
    const stripped = rawId.replace(/^[a-z]+_(?:up_|movie_|tv_|series_)?/i, '');
    if (stripped && bookmarksByStrippedIdMap.has(stripped)) return bookmarksByStrippedIdMap.get(stripped);
    if (stripped && bookmarksByIdMap.has(stripped)) return bookmarksByIdMap.get(stripped);
  }
  const tmdbRaw = mediaObj.tmdb_id ? String(mediaObj.tmdb_id).replace(/^tmdb_/i, '').trim() : '';
  if (tmdbRaw) {
    if (bookmarksByIdMap.has(`tmdb_${tmdbRaw}`)) return bookmarksByIdMap.get(`tmdb_${tmdbRaw}`);
    if (bookmarksByStrippedIdMap.has(tmdbRaw)) return bookmarksByStrippedIdMap.get(tmdbRaw);
  }
  const titleStr = String(mediaObj.title || mediaObj.name || '').trim();
  if (titleStr) {
    const canon = memoizedCanonicalTitle(titleStr);
    if (canon && bookmarksByCanonMap.has(canon)) return bookmarksByCanonMap.get(canon);
    const norm = titleStr.toLowerCase().replace(/\u0451/g, '\u0435').replace(/\s*[\(\[][^\)\]]*[\)\]]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, '').trim();
    if (norm && bookmarksByNormTitleMap.has(norm)) return bookmarksByNormTitleMap.get(norm);
  }
  const origStr = String(mediaObj.original_title || '').trim();
  if (origStr) {
    const canonO = memoizedCanonicalTitle(origStr);
    if (canonO && bookmarksByCanonMap.has(canonO)) return bookmarksByCanonMap.get(canonO);
  }
  return null;
}

export function normalizeSeriesTitleStorageKey(title = '') {
  return String(title || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s*[\(\[]\s*(?:постер|4[kк]|uhd|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]/gi, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

export function getSeriesCompletedMeta(mediaId, title = '') {
  try {
    if (mediaId) {
      const raw = localStorage.getItem(`storm_series_completed_meta_${mediaId}`);
      if (raw) return JSON.parse(raw);
    }
    const tKey = normalizeSeriesTitleStorageKey(title);
    if (tKey) {
      const rawByTitle = localStorage.getItem(`storm_series_completed_meta_title_${tKey}`);
      if (rawByTitle) return JSON.parse(rawByTitle);
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  return null;
}

export function saveSeriesCompletedMeta(mediaId, meta = {}, title = '') {
  try {
    const toSave = {
      maxSeason: Number(meta.maxSeason) || 1,
      maxEpisode: Number(meta.maxEpisode) || 1,
      totalEpisodes: Number(meta.totalEpisodes) || 0,
      completedAt: meta.completedAt || Date.now()
    };
    const serialized = JSON.stringify(toSave);
    if (mediaId) {
      localStorage.setItem(`storm_series_completed_meta_${mediaId}`, serialized);
    }
    const tKey = normalizeSeriesTitleStorageKey(title);
    if (tKey) {
      localStorage.setItem(`storm_series_completed_meta_title_${tKey}`, serialized);
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

export function getWatchedEpisodesSummary(mediaId, title = '') {
  let highestSeason = 1;
  let highestEpisode = 0;
  let totalWatchedCount = 0;
  const watchedMap = new Map();
  const tKey = normalizeSeriesTitleStorageKey(title);

  try {
    for (let s = 1; s <= 30; s++) {
      const mergedSet = new Set();
      const rawId = mediaId ? (localStorage.getItem(`storm_watched_eps_${mediaId}_s${s}`) || (s === 1 ? localStorage.getItem(`storm_watched_eps_${mediaId}`) : null)) : null;
      const rawTitle = tKey ? localStorage.getItem(`storm_watched_eps_title_${tKey}_s${s}`) : null;
      for (const raw of [rawId, rawTitle]) {
        if (!raw) continue;
        try {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.map(Number).filter(n => !isNaN(n) && n > 0).forEach(n => mergedSet.add(n));
          }
        } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      }
      if (mergedSet.size > 0) {
        const numArr = Array.from(mergedSet);
        highestSeason = Math.max(highestSeason, s);
        const maxEp = Math.max(...numArr);
        if (s >= highestSeason) {
          highestEpisode = Math.max(highestEpisode, maxEp);
        }
        totalWatchedCount += numArr.length;
        watchedMap.set(s, mergedSet);
      }
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

  return { highestSeason, highestEpisode, totalWatchedCount, watchedMap };
}

const localWatchedEditTsMap = (typeof window !== 'undefined'
  ? (window.__STORM_WATCHED_EP_LOCAL_TS__ = window.__STORM_WATCHED_EP_LOCAL_TS__ || {})
  : {});

export function hydrateBookmarkWatchedEpisodesToLocal(bookmark) {
  if (!bookmark || typeof bookmark !== 'object') return;
  try {
    const bId = String(bookmark.media_id || bookmark.id || '').trim();
    const rawTitle = String(bookmark.title || bookmark.original_title || '').trim();
    const normTitle = rawTitle.toLowerCase().replace(/\s*[\(\[]?\s*(?:4[kк]|uhd|сериал|фильм|\d+\s*сезон).*?[\)\]]?/gi, ' ').trim();
    const tKey = normalizeSeriesTitleStorageKey(rawTitle);
    const normSt = normalizeStatus(bookmark.status || bookmark.user_status || '');

    const lastLocalTs = Math.max(
      Number(bId && localWatchedEditTsMap[bId]) || 0,
      Number(tKey && localWatchedEditTsMap[tKey]) || 0
    );
    const nowMs = Date.now();
    const skipStatusOverwrite = lastLocalTs > 0 && (nowMs - lastLocalTs) < 20000;

    if (!skipStatusOverwrite && normSt && normSt !== 'none') {
      if (bId) localStorage.setItem(`storm_status_${bId}`, normSt);
      if (normTitle) localStorage.setItem(`storm_status_title_${normTitle}`, normSt);
    }

    if (!bookmark.watched_episodes_json || bookmark.watched_episodes_json === '{}') return;
    const parsed = typeof bookmark.watched_episodes_json === 'string'
      ? JSON.parse(bookmark.watched_episodes_json)
      : bookmark.watched_episodes_json;
    if (!parsed || typeof parsed !== 'object') return;

    const serverUpdatedAt = Number(parsed.updated_at || bookmark.updated_at || 0);
    if (lastLocalTs > 0 && (nowMs - lastLocalTs) < 20000 && (!serverUpdatedAt || serverUpdatedAt <= lastLocalTs)) {
      return;
    }

    if (parsed.seasons && typeof parsed.seasons === 'object') {
      const preferServerReplace = serverUpdatedAt > 0 && lastLocalTs > 0 && serverUpdatedAt > lastLocalTs;
      for (const [sStr, epArr] of Object.entries(parsed.seasons)) {
        const sNum = Number(sStr) || 1;
        if (!Array.isArray(epArr)) continue;
        const mergedSet = new Set(epArr.map(Number).filter(n => Number.isFinite(n) && n > 0));
        if (!preferServerReplace) {
          const existingRawId = bId ? (localStorage.getItem(`storm_watched_eps_${bId}_s${sNum}`) || (sNum === 1 ? localStorage.getItem(`storm_watched_eps_${bId}`) : null)) : null;
          const existingRawTitle = tKey ? localStorage.getItem(`storm_watched_eps_title_${tKey}_s${sNum}`) : null;
          for (const rawEx of [existingRawId, existingRawTitle]) {
            if (!rawEx) continue;
            try {
              const exArr = JSON.parse(rawEx);
              if (Array.isArray(exArr)) {
                exArr.map(Number).filter(n => Number.isFinite(n) && n > 0).forEach(n => mergedSet.add(n));
              }
            } catch (_) { /* storm-monolith handled */ void _; }
          }
        }
        const cleanEps = Array.from(mergedSet).sort((a, b) => a - b);
        const jsonStr = JSON.stringify(cleanEps);
        if (bId) {
          localStorage.setItem(`storm_watched_eps_${bId}_s${sNum}`, jsonStr);
          if (sNum === 1) localStorage.setItem(`storm_watched_eps_${bId}`, jsonStr);
        }
        if (tKey) {
          localStorage.setItem(`storm_watched_eps_title_${tKey}_s${sNum}`, jsonStr);
        }
      }
    }

    if (parsed.season_statuses && typeof parsed.season_statuses === 'object') {
      for (const [sStr, stVal] of Object.entries(parsed.season_statuses)) {
        const sNum = Number(sStr) || 1;
        if (!stVal) continue;
        if (bId) localStorage.setItem(`storm_season_status_${bId}_s${sNum}`, String(stVal));
        if (tKey) localStorage.setItem(`storm_season_status_title_${tKey}_s${sNum}`, String(stVal));
      }
    }

    if (parsed.completed_meta && typeof parsed.completed_meta === 'object') {
      saveSeriesCompletedMeta(bId, parsed.completed_meta, rawTitle);
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

export function serializeLocalWatchedEpisodesForMedia(mediaId, title = '', seasonsHint = []) {
  const bId = String(mediaId || '').trim();
  const tKey = normalizeSeriesTitleStorageKey(title);
  const seasonsObj = {};
  const seasonStatusesObj = {};
  let totalWatched = 0;
  let totalExpected = 0;

  if (Array.isArray(seasonsHint) && seasonsHint.length > 0) {
    seasonsHint.forEach(s => {
      const cnt = Number(s.episode_count || s.episodes_count || (Array.isArray(s.episodes) ? s.episodes.length : 0)) || 0;
      totalExpected += cnt;
    });
  }

  for (let s = 1; s <= 30; s++) {
    const merged = new Set();
    const rawId = bId ? (localStorage.getItem(`storm_watched_eps_${bId}_s${s}`) || (s === 1 ? localStorage.getItem(`storm_watched_eps_${bId}`) : null)) : null;
    const rawTitle = tKey ? localStorage.getItem(`storm_watched_eps_title_${tKey}_s${s}`) : null;
    for (const raw of [rawId, rawTitle]) {
      if (!raw) continue;
      try {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          arr.map(Number).filter(n => Number.isFinite(n) && n > 0).forEach(n => merged.add(n));
        }
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }
    if (merged.size > 0) {
      const sorted = Array.from(merged).sort((a, b) => a - b);
      seasonsObj[String(s)] = sorted;
      totalWatched += sorted.length;
    }
    const stVal = (bId ? localStorage.getItem(`storm_season_status_${bId}_s${s}`) : null) ||
                  (tKey ? localStorage.getItem(`storm_season_status_title_${tKey}_s${s}`) : null);
    if (stVal) {
      seasonStatusesObj[String(s)] = stVal;
    }
  }

  const completedMeta = getSeriesCompletedMeta(bId, title);
  return {
    payload: {
      seasons: seasonsObj,
      season_statuses: seasonStatusesObj,
      completed_meta: completedMeta || null
    },
    episodes_watched: totalWatched,
    total_episodes: totalExpected || Number(completedMeta?.totalEpisodes) || 0
  };
}

let _episodeSyncTimer = null;
let pendingEpisodeSyncTask = null;

function patchBookmarkWatchedInCaches(mediaId, title, serialized, statusToSend, extraBookmark = null) {
  try {
    const canonT = normalizeCanonicalTitleMatch(title || '');
    const tLow = String(title || '').trim().toLowerCase();
    const watchedJsonStr = JSON.stringify(serialized.payload);
    const patchArr = (arr) => {
      if (!Array.isArray(arr)) return arr;
      let matched = false;
      const next = arr.map(it => {
        if (!it) return it;
        const itId = String(it.media_id || it.id || '').trim();
        const itTitle = String(it.title || '').trim().toLowerCase();
        const itCanon = normalizeCanonicalTitleMatch(it.title || '');
        if ((mediaId && itId === mediaId) || (canonT && itCanon && itCanon === canonT) || (tLow && itTitle === tLow)) {
          matched = true;
          return {
            ...it,
            ...(extraBookmark && typeof extraBookmark === 'object' ? extraBookmark : {}),
            status: statusToSend || it.status,
            user_status: statusToSend || it.user_status,
            episodes_watched: serialized.episodes_watched,
            total_episodes: serialized.total_episodes || it.total_episodes || 0,
            watched_episodes_json: watchedJsonStr,
            updated_at: Date.now()
          };
        }
        return it;
      });
      if (!matched && extraBookmark && typeof extraBookmark === 'object') {
        next.unshift({
          ...extraBookmark,
          watched_episodes_json: watchedJsonStr
        });
      }
      return next;
    };

    if (Array.isArray(memoryBookmarksCache)) {
      setMemoryBookmarksCache(patchArr(memoryBookmarksCache));
    }
    if (typeof window !== 'undefined' && window.__STORM_BOOTSTRAP_DATA__ && Array.isArray(window.__STORM_BOOTSTRAP_DATA__.bookmarks)) {
      window.__STORM_BOOTSTRAP_DATA__.bookmarks = patchArr(window.__STORM_BOOTSTRAP_DATA__.bookmarks);
    }
    const localList = getLocalBookmarksList();
    if (Array.isArray(localList) && localList.length > 0) {
      saveLocalBookmarksList(patchArr(localList));
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}

function flushPendingEpisodeSync() {
  if (!pendingEpisodeSyncTask) return;
  if (_episodeSyncTimer) {
    clearTimeout(_episodeSyncTimer);
    _episodeSyncTimer = null;
  }
  const task = pendingEpisodeSyncTask;
  pendingEpisodeSyncTask = null;
  try {
    fetch('/api/bookmarks/episodes', {
      method: 'POST',
      headers: buildAuthHeaders(true),
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify(task.body)
    })
      .then(r => (r.ok ? r.json() : null))
      .then(saved => {
        const savedBm = (saved && saved.bookmark && typeof saved.bookmark === 'object') ? saved.bookmark : saved;
        if (savedBm && typeof savedBm === 'object') {
          patchBookmarkWatchedInCaches(task.mediaId, task.title, task.serialized, task.statusToSend, savedBm);
        }
      })
      .catch(() => {});
  } catch (_) { /* storm-monolith handled */ void _; }
}

if (typeof window !== 'undefined' && !window.__STORM_EP_SYNC_UNLOAD_BOUND__) {
  window.__STORM_EP_SYNC_UNLOAD_BOUND__ = true;
  window.addEventListener('pagehide', flushPendingEpisodeSync);
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingEpisodeSync();
  });
}

export function syncWatchedEpisodesToServer(mediaData, overrideStatus = null, immediate = false) {
  if (!mediaData) return;
  const mediaId = String(mediaData.id || mediaData.media_id || '').trim();
  const title = String(mediaData.title || '').trim();
  if (!mediaId && !title) return;

  const seasonsArr = Array.isArray(mediaData.seasons) ? mediaData.seasons : [];
  const serialized = serializeLocalWatchedEpisodesForMedia(mediaId, title, seasonsArr);
  const nowTs = Date.now();
  serialized.payload.updated_at = nowTs;
  const tKey = normalizeSeriesTitleStorageKey(title);
  if (mediaId) localWatchedEditTsMap[mediaId] = nowTs;
  if (tKey) localWatchedEditTsMap[tKey] = nowTs;
  const statusToSend = overrideStatus
    ? normalizeStatus(overrideStatus)
    : (mediaData.user_status ? normalizeStatus(mediaData.user_status) : null);

  if (typeof window !== 'undefined') window.__STORM_BOOKMARKS_DIRTY__ = true;
  patchBookmarkWatchedInCaches(mediaId, title, serialized, statusToSend);

  const activeToken = getToken();
  if (!activeToken || activeToken.startsWith('offline_') || activeToken.startsWith('guest_')) return;

  pendingEpisodeSyncTask = {
    mediaId,
    title,
    serialized,
    statusToSend,
    body: {
      media_id: mediaId,
      source: mediaData.source || 'tmdb',
      title,
      original_title: mediaData.original_title || '',
      poster_url: mediaData.poster || mediaData.poster_url || '',
      media_type: mediaData.media_type || 'series',
      year: mediaData.year || '',
      status: statusToSend,
      episodes_watched: serialized.episodes_watched,
      total_episodes: serialized.total_episodes || Number(mediaData.total_episodes) || 0,
      watched_episodes_json: serialized.payload
    }
  };

  if (immediate) {
    flushPendingEpisodeSync();
  } else {
    if (_episodeSyncTimer) clearTimeout(_episodeSyncTimer);
    _episodeSyncTimer = setTimeout(flushPendingEpisodeSync, 220);
  }
}

if (typeof window !== 'undefined') {
  window.__stormNormalizeSeriesTitleKey = normalizeSeriesTitleStorageKey;
  window.__stormHydrateBookmarkEpisodes = hydrateBookmarkWatchedEpisodesToLocal;
  window.__stormSerializeWatchedEpisodes = serializeLocalWatchedEpisodesForMedia;
  window.__stormSyncWatchedEpisodesToServer = syncWatchedEpisodesToServer;
  window.__stormFindBookmarkForMedia = findBookmarkForMedia;
}

export function checkSeriesHasNewEpisodes(item) {
  if (!item) return null;
  const mediaId = String(item.id || item.media_id || '');
  if (!mediaId) return null;

  const mType = (typeof detectClientMediaType === 'function' ? detectClientMediaType(item) : null) || item.media_type || '';
  const isSeries = mType === 'series' || mType === 'anime-series' || mType === 'cartoon-series' ||
                   (Array.isArray(item.seasons) && item.seasons.length > 0) ||
                   Boolean(item.season || item.episode) ||
                   (item.title && /(?:сериал|сезон|серия)/i.test(item.title));

  if (!isSeries) return null;

  const summary = getWatchedEpisodesSummary(mediaId, item.title || item.original_title || '');
  const meta = getSeriesCompletedMeta(mediaId, item.title || item.original_title || '');

  const baselineSeason = Math.max(summary.highestSeason, meta?.maxSeason || 1);
  const baselineEpisode = meta?.maxSeason && meta.maxSeason > summary.highestSeason
    ? (meta.maxEpisode || 1)
    : Math.max(summary.highestEpisode, meta?.maxEpisode || 0);

  // 1. Проверка по массиву сезонов в item.seasons
  if (Array.isArray(item.seasons) && item.seasons.length > 0) {
    for (const s of item.seasons) {
      const sNum = Number(s.season || s.season_number || 0);
      const epCount = Number(s.episode_count || s.episodes_count || (Array.isArray(s.episodes) ? s.episodes.length : 0));
      if (sNum > baselineSeason && (epCount > 0 || !s.episode_count)) {
        return {
          hasNew: true,
          nextSeason: sNum,
          nextEpisode: 1,
          reason: 'new_season'
        };
      }
      if (sNum === baselineSeason && epCount > baselineEpisode && baselineEpisode > 0) {
        return {
          hasNew: true,
          nextSeason: sNum,
          nextEpisode: baselineEpisode + 1,
          reason: 'new_episode'
        };
      }
    }
  }

  // 2. Проверка по общему количеству серий
  const totalInItem = Number(item.total_episodes || item.episodes_count || 0);
  const metaTotal = Number(meta?.totalEpisodes || 0);
  if (totalInItem > 0) {
    if (metaTotal > 0 && totalInItem > metaTotal) {
      return {
        hasNew: true,
        nextSeason: baselineSeason,
        nextEpisode: baselineEpisode + 1,
        reason: 'total_increased'
      };
    }
    if (summary.totalWatchedCount > 0 && totalInItem > summary.totalWatchedCount) {
      return {
        hasNew: true,
        nextSeason: baselineSeason,
        nextEpisode: baselineEpisode + 1,
        reason: 'total_increased'
      };
    }
  }

  // 3. Проверка по номеру последней известной серии
  const lastEp = Number(item.last_episode || 0);
  if (lastEp > 0 && baselineEpisode > 0 && lastEp > baselineEpisode) {
    return {
      hasNew: true,
      nextSeason: baselineSeason,
      nextEpisode: baselineEpisode + 1,
      reason: 'last_episode_increased'
    };
  }

  return null;
}

export function autoTransitionSeriesToWatching(item, nextSeason = 1, nextEpisode = 1) {
  if (!item) return;
  const mediaId = String(item.id || item.media_id || '');
  if (!mediaId) return;
  const rawTitle = String(item.title || item.original_title || '').trim();
  const normTitle = rawTitle.toLowerCase().replace(/\s*[\(\[]?\s*(?:4[kк]|uhd|сериал|фильм|\d+\s*сезон).*?[\)\]]?/gi, ' ').trim();

  try {
    localStorage.setItem(`storm_status_${mediaId}`, 'watching');
    if (normTitle) {
      localStorage.setItem(`storm_status_title_${normTitle}`, 'watching');
    }
    syncLocalBookmarkItem(item, 'watching');
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

  // Добавляем или обновляем карточку в Continue Watching со следующей непросмотренной серией (если история включена)
  if (isWatchHistoryEnabled()) {
    try {
      const list = getLocalContinueWatching();
      const existingIdx = list.findIndex(it =>
        (it.media_id === mediaId && it.source === (item.source || 'all')) ||
        (it.title && item.title && it.title.trim().toLowerCase() === item.title.trim().toLowerCase())
      );

      const mType = (typeof detectClientMediaType === 'function' ? detectClientMediaType(item) : null) || item.media_type || 'series';
      const entry = {
        media_id: mediaId,
        source: item.source || 'all',
        title: item.title || '',
        poster: item.poster || item.poster_url || '',
        poster_url: item.poster || item.poster_url || '',
        media_type: mType,
        year: item.year || '',
        season: nextSeason,
        episode: nextEpisode,
        total_episodes: item.total_episodes || item.episodes_count || 10,
        duration_seconds: 2700,
        time_seconds: 0,
        progress_percent: 0,
        status: 'watching',
        user_status: 'watching',
        next_up: `С${nextSeason} - Э${nextEpisode}`,
        has_new_episodes: true,
        updated_at: Date.now()
      };

      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...entry };
      } else {
        list.unshift(entry);
      }
      localStorage.setItem('storm_continue_watching', JSON.stringify(list.slice(0, 30)));
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }

  const token = getToken();
  if (token) {
    fetch('/api/bookmarks/set', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        media_id: mediaId,
        source: item.source || 'all',
        title: item.title,
        original_title: item.original_title || '',
        poster_url: item.poster || item.poster_url || '',
        media_type: item.media_type || 'series',
        year: item.year || '',
        status: 'watching'
      })
    }).catch(() => {});
  }

  window.dispatchEvent(new CustomEvent('storm:series-status-changed', {
    detail: { mediaId, status: 'watching', nextSeason, nextEpisode, hasNewEpisodes: true }
  }));
  window.dispatchEvent(new CustomEvent('storm:continue-watching-updated', {
    detail: { mediaId, hasNewEpisodes: true }
  }));
}

export function normalizeCanonicalTitleMatch(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s*[\(\[]\s*(?:4[kк]|uhd|hd|1080p|сериал|фильм|\d+\s*сезон|19\d\d|20\d\d).*?[\)\]]/gi, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function resolveMediaUserStatus(item) {
  if (!item) return null;
  const directStatus = item.user_status || item.bookmark_status;
  if (directStatus && directStatus !== 'none') return normalizeStatus(directStatus);
  if (item.status && ['completed', 'watched', 'watching', 'planned', 'plan', 'favorite', 'on_hold', 'hold', 'dropped', 'wont_watch', 'wontwatch', 'abandoned'].includes(item.status)) {
    return normalizeStatus(item.status);
  }

  const id = String(item.id || item.media_id || '');
  const strippedId = id.replace(/^[a-z]+_(?:up_|movie_|tv_|series_)?/i, '');
  const rawTitle = String(item.title || '').trim();
  const origTitle = String(item.original_title || '').trim();
  const normTitle = rawTitle.toLowerCase().replace(/ё/g, 'е').replace(/\s*[\(\[]?\s*(?:4[kк]|uhd|сериал|фильм|\d+\s*сезон).*?[\)\]]?/gi, ' ').trim();
  const canonTitle = normalizeCanonicalTitleMatch(rawTitle);
  const canonOrig = normalizeCanonicalTitleMatch(origTitle);

  // 1. Быстрый поиск: O(1) доступ в хеш-индексах предзагруженной базы закладок
  if (bookmarksByIdMap.size > 0 || bookmarksByCanonMap.size > 0 || bookmarksByNormTitleMap.size > 0) {
    let match = null;
    if (id && bookmarksByIdMap.has(id)) {
      match = bookmarksByIdMap.get(id);
    } else if (strippedId && bookmarksByStrippedIdMap.has(strippedId)) {
      match = bookmarksByStrippedIdMap.get(strippedId);
    } else if (canonTitle && bookmarksByCanonMap.has(canonTitle)) {
      match = bookmarksByCanonMap.get(canonTitle);
    } else if (canonOrig && bookmarksByCanonMap.has(canonOrig)) {
      match = bookmarksByCanonMap.get(canonOrig);
    } else if (normTitle && bookmarksByNormTitleMap.has(normTitle)) {
      match = bookmarksByNormTitleMap.get(normTitle);
    }
    if (match?.status && match.status !== 'none') {
      const serverSt = normalizeStatus(match.status || match.user_status || '');
      if (serverSt && serverSt !== 'none') {
        return serverSt;
      }
    }
  }

  // 2. Проверка канонического названия в localStorage (название первично по отношению к разным ID источников)
  let resolved = null;
  if (canonTitle || normTitle) {
    const s = (canonTitle && localStorage.getItem(`storm_status_canon_${canonTitle}`)) ||
              (normTitle && localStorage.getItem(`storm_status_title_${normTitle}`)) ||
              (rawTitle && localStorage.getItem(`storm_status_title_${rawTitle.toLowerCase()}`)) ||
              (canonOrig && localStorage.getItem(`storm_status_canon_${canonOrig}`));
    if (s && s !== 'none') resolved = s;
  }

  // 3. Проверка по конкретному ID / strippedId в localStorage
  if (!resolved && id) {
    const s = localStorage.getItem(`storm_status_${id}`) || (strippedId ? localStorage.getItem(`storm_status_${strippedId}`) : null);
    if (s && s !== 'none') resolved = s;
  }

  if (resolved) {
    resolved = normalizeStatus(resolved);
  }

  // Модель Emby и Plex:
  // Если статус сериала был «Просмотрено» (completed), но у релиза обнаружен новый сезон или новая серия -
  // статус АВТОМАТИЧЕСКИ переключается на «Смотрю» (watching)
  if (resolved === 'completed') {
    const newEpInfo = checkSeriesHasNewEpisodes(item);
    if (newEpInfo && newEpInfo.hasNew) {
      autoTransitionSeriesToWatching(item, newEpInfo.nextSeason, newEpInfo.nextEpisode);
      return 'watching';
    }
  }

  return resolved;
}

export function getLocalBookmarksList() {
  try {
    const raw = localStorage.getItem('storm_local_bookmarks');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  return [];
}

export function saveLocalBookmarksList(list) {
  try {
    if (Array.isArray(list)) {
      localStorage.setItem('storm_local_bookmarks', JSON.stringify(list));
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

export function syncLocalBookmarkItem(mediaData, status) {
  if (!mediaData) return;
  const list = getLocalBookmarksList();
  const mediaId = String(mediaData.id || mediaData.media_id || '');
  const normTitle = String(mediaData.title || '').trim().toLowerCase();

  let filtered = list.filter(it => {
    const itId = String(it.id || it.media_id || '');
    const itTitle = String(it.title || '').trim().toLowerCase();
    if (mediaId && itId === mediaId) return false;
    if (normTitle && itTitle === normTitle) return false;
    return true;
  });

  if (status && status !== 'none') {
    const mType = (typeof detectClientMediaType === 'function' ? detectClientMediaType(mediaData) : null) || mediaData.media_type || 'movie';
    const mYear = mediaData.year || (typeof detectClientYear === 'function' ? detectClientYear(mediaData) : '') || '';
    filtered.unshift({
      id: mediaId,
      media_id: mediaId,
      source: mediaData.source || 'all',
      title: mediaData.title || '',
      original_title: mediaData.original_title || '',
      poster: mediaData.poster || mediaData.poster_url || '',
      poster_url: mediaData.poster || mediaData.poster_url || '',
      media_type: mType,
      year: mYear,
      status: status,
      user_status: status,
      progress_percent: mediaData.progress_percent || 0,
      episodes_watched: mediaData.episodes_watched || 0,
      total_episodes: mediaData.total_episodes || 0,
      updated_at: Date.now()
    });
  }
  saveLocalBookmarksList(filtered);
}

function syncMemoryAndBootstrapBookmarks(mediaData, status) {
  if (!mediaData) return;
  const mediaId = String(mediaData.id || mediaData.media_id || '').trim();
  const normTitle = String(mediaData.title || '').trim().toLowerCase();
  const canonTitle = normalizeCanonicalTitleMatch(mediaData.title || '');
  const mType = (typeof detectClientMediaType === 'function' ? detectClientMediaType(mediaData) : null) || mediaData.media_type || 'movie';
  const mYear = mediaData.year || (typeof detectClientYear === 'function' ? detectClientYear(mediaData) : '') || '';

  const applyMutation = (arr) => {
    const base = Array.isArray(arr) ? arr : [];
    let existingWatchedJson = mediaData.watched_episodes_json || null;
    const filtered = base.filter(it => {
      if (!it) return false;
      const itId = String(it.id || it.media_id || '').trim();
      const itTitle = String(it.title || '').trim().toLowerCase();
      const itCanon = normalizeCanonicalTitleMatch(it.title || '');
      const isMatch = (mediaId && itId === mediaId) || (canonTitle && itCanon && itCanon === canonTitle) || (normTitle && itTitle === normTitle);
      if (isMatch) {
        if (!existingWatchedJson && it.watched_episodes_json && it.watched_episodes_json !== '{}') {
          existingWatchedJson = it.watched_episodes_json;
        }
        return false;
      }
      return true;
    });
    if (status && status !== 'none' && status !== 'not_started') {
      filtered.unshift({
        id: mediaId,
        media_id: mediaId,
        source: mediaData.source || 'all',
        title: mediaData.title || '',
        original_title: mediaData.original_title || '',
        poster: mediaData.poster || mediaData.poster_url || '',
        poster_url: mediaData.poster || mediaData.poster_url || '',
        media_type: mType,
        year: mYear,
        status,
        user_status: status,
        is_favorite: (status === 'favorite' || mediaData.is_favorite === 1 || mediaData.is_favorite === true) ? 1 : (mediaData.is_favorite ? 1 : 0),
        progress_percent: mediaData.progress_percent || 0,
        episodes_watched: mediaData.episodes_watched || 0,
        total_episodes: mediaData.total_episodes || 0,
        watched_episodes_json: existingWatchedJson || '{}',
        updated_at: Date.now()
      });
    }
    return filtered;
  };

  setMemoryBookmarksCache(applyMutation(memoryBookmarksCache));
  if (typeof window !== 'undefined') {
    window.__STORM_BOOKMARKS_DIRTY__ = true;
    if (window.__STORM_BOOTSTRAP_DATA__ && Array.isArray(window.__STORM_BOOTSTRAP_DATA__.bookmarks)) {
      window.__STORM_BOOTSTRAP_DATA__.bookmarks = applyMutation(window.__STORM_BOOTSTRAP_DATA__.bookmarks);
    }
  }
}

const DB_CLEAN_REVISION = '2026-10-25-security-isolation-v3';
export function checkAndApplyClientPurge() {
  const prevSuppress = typeof window !== 'undefined' ? window.__STORM_SUPPRESS_DB_SYNC__ : false;
  if (typeof window !== 'undefined') window.__STORM_SUPPRESS_DB_SYNC__ = true;
  try {
    if (localStorage.getItem('storm_purge_rev') !== DB_CLEAN_REVISION) {
      localStorage.setItem('storm_purge_rev', DB_CLEAN_REVISION);
      const activeTok = String(getToken() || localStorage.getItem('storm_token') || '').trim();
      const isRealAuth = Boolean(activeTok && !activeTok.startsWith('guest_') && !activeTok.startsWith('offline_'));
      if (!isRealAuth) {
        localStorage.removeItem('storm_local_bookmarks');
        localStorage.removeItem('storm_continue_watching');
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('storm_status_') || k.startsWith('storm_watched_') || k.startsWith('storm_season_status_'))) {
            toRemove.push(k);
          }
        }
        toRemove.forEach(k => localStorage.removeItem(k));
        saveLocalBookmarksList([]);
        setMemoryBookmarksCache([]);
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; } finally {
    if (typeof window !== 'undefined') window.__STORM_SUPPRESS_DB_SYNC__ = prevSuppress;
  }
}
checkAndApplyClientPurge();

function buildAuthHeaders(json = false) {
  const headers = {};
  if (json) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function fetchUserBookmarks(status = null, type = null) {
  let serverBookmarks = [];
  let serverAnswered = false;
  let fetchedLiveFromServer = false;
  const activeToken = getToken();

  // 1. Запрос к серверу (только для авторизованного пользователя)
  if (activeToken && !activeToken.startsWith('offline_') && !activeToken.startsWith('guest_')) {
  if (!status && !type && window.__STORM_BOOTSTRAP_DATA__ && Array.isArray(window.__STORM_BOOTSTRAP_DATA__.bookmarks) && window.__STORM_BOOTSTRAP_DATA__.bookmarks.length > 0 && !window.__STORM_BOOKMARKS_DIRTY__) {
    serverBookmarks = window.__STORM_BOOTSTRAP_DATA__.bookmarks;
    serverAnswered = true;
  } else {
  try {
    let url = '/api/bookmarks';
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (type) params.append('type', type);
    if (params.toString()) url += `?${params.toString()}`;

    const res = await fetch(url, {
      headers: buildAuthHeaders(false),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(4000)
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        serverBookmarks = data;
        serverAnswered = true;
        fetchedLiveFromServer = true;
      }
    }
  } catch (err) {
    console.warn('Серверные закладки недоступны, используем локальный кэш:', err.message);
  }
  }
  }

  const localBookmarks = getLocalBookmarksList();

  // 2. Синхронизируем серверные закладки и статусы в локальный кэш и гидрируем просмотренные серии
  const mergedMap = new Map();
  for (const b of serverBookmarks) {
    if (!b) continue;
    hydrateBookmarkWatchedEpisodesToLocal(b);
    const bId = String(b.media_id || b.id || '').trim();
    const bNormStatus = normalizeStatus(b.status || b.user_status || '');
    const bTitleLow = String(b.title || '').trim().toLowerCase().replace(/ё/g, 'е');
    const bCanon = normalizeCanonicalTitleMatch(b.title || '');
    const bOrigCanon = normalizeCanonicalTitleMatch(b.original_title || '');
    try {
      if (bNormStatus && bNormStatus !== 'none') {
        if (bId) localStorage.setItem(`storm_status_${bId}`, bNormStatus);
        if (bTitleLow) localStorage.setItem(`storm_status_title_${bTitleLow}`, bNormStatus);
        if (bCanon) localStorage.setItem(`storm_status_canon_${bCanon}`, bNormStatus);
        if (bOrigCanon) localStorage.setItem(`storm_status_canon_${bOrigCanon}`, bNormStatus);
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    const key = bCanon || bTitleLow || `${b.source || ''}_${bId}`;
    if (key) mergedMap.set(key, b);
  }

  if (!serverAnswered) {
    for (const lb of localBookmarks) {
      if (!lb) continue;
      const lbCanon = normalizeCanonicalTitleMatch(lb.title || '');
      const key = lbCanon || (lb.title ? String(lb.title).toLowerCase().trim() : '') || `${lb.source || ''}_${lb.media_id || lb.id || ''}`;
      if (key && !mergedMap.has(key)) {
        mergedMap.set(key, lb);
      }
    }
  }

  const allCombined = Array.from(mergedMap.values());
  if (!status && !type && serverAnswered) {
    saveLocalBookmarksList(allCombined);
    if (fetchedLiveFromServer && typeof window !== 'undefined') {
      if (window.__STORM_BOOTSTRAP_DATA__) {
        window.__STORM_BOOTSTRAP_DATA__.bookmarks = allCombined;
      }
      window.__STORM_BOOKMARKS_DIRTY__ = false;
    }
  }

  // Кэш памяти ВСЕГДА хранит ВСЕ закладки, а не отфильтрованный срез!
  if ((!status && !type && serverAnswered) || memoryBookmarksCache.length === 0) {
    setMemoryBookmarksCache(allCombined);
  }

  let filtered = allCombined;
  if (status) {
    const normQuery = normalizeStatus(status);
    if (normQuery === 'favorite') {
      filtered = filtered.filter(b => normalizeStatus(b.status) === 'favorite' || normalizeStatus(b.user_status) === 'favorite' || b.is_favorite === 1 || b.is_favorite === true);
    } else {
      filtered = filtered.filter(b => normalizeStatus(b.status) === normQuery || normalizeStatus(b.user_status) === normQuery);
    }
  }
  if (type) {
    filtered = filtered.filter(b => b.media_type === type);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('storm:dynamic-state-sync', { detail: { bookmarksCount: allCombined.length } }));
  }
  return filtered;
}

export function normalizeContinueTitleKey(title = '') {
  return String(title || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s*[\(\[][^\)\]]*[\)\]]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

let dismissedContinueCacheSet = null;

function getDismissedContinueSet() {
  if (dismissedContinueCacheSet) return dismissedContinueCacheSet;
  dismissedContinueCacheSet = new Set();
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('storm_dismissed_continue_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            if (!entry) continue;
            if (entry.id) dismissedContinueCacheSet.add(`id:${entry.id}`);
            if (entry.tKey) dismissedContinueCacheSet.add(`title:${entry.tKey}`);
          }
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return dismissedContinueCacheSet;
}

export function isDismissedFromContinueWatching(mediaId, title = '') {
  try {
    const set = getDismissedContinueSet();
    const cleanId = String(mediaId || '').trim();
    if (cleanId && set.has(`id:${cleanId}`)) return true;
    const tKey = normalizeContinueTitleKey(title);
    if (tKey && set.has(`title:${tKey}`)) return true;
    return false;
  } catch {
    return false;
  }
}

export function setDismissedFromContinueWatching(mediaId, title = '', dismissed = true) {
  try {
    const cleanId = String(mediaId || '').trim();
    const tKey = normalizeContinueTitleKey(title);
    if (!cleanId && !tKey) return;
    const set = getDismissedContinueSet();
    if (dismissed) {
      if (cleanId) set.add(`id:${cleanId}`);
      if (tKey) set.add(`title:${tKey}`);
    } else {
      if (cleanId) set.delete(`id:${cleanId}`);
      if (tKey) set.delete(`title:${tKey}`);
    }

    let list = [];
    try {
      const raw = localStorage.getItem('storm_dismissed_continue_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    list = list.filter(entry => {
      if (!entry) return false;
      if (cleanId && entry.id && String(entry.id) === cleanId) return false;
      if (tKey && entry.tKey && entry.tKey === tKey) return false;
      return true;
    });
    if (dismissed) {
      list.unshift({ id: cleanId, tKey, ts: Date.now() });
      list = list.slice(0, 120);
    }
    localStorage.setItem('storm_dismissed_continue_v1', JSON.stringify(list));
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

export function removeFromLocalContinueWatching(mediaId, title = '', source = '') {
  try {
    const cleanTitle = String(title || '').trim().toLowerCase();
    const tKey = normalizeContinueTitleKey(title);
    const cleanId = String(mediaId || '').trim();

    setDismissedFromContinueWatching(cleanId, title, true);
    if (typeof window !== 'undefined') {
      window.__STORM_CW_DIRTY__ = true;
      if (window.__STORM_BOOTSTRAP_DATA__ && Array.isArray(window.__STORM_BOOTSTRAP_DATA__.continueWatching)) {
        window.__STORM_BOOTSTRAP_DATA__.continueWatching = window.__STORM_BOOTSTRAP_DATA__.continueWatching.filter(it => {
          if (!it) return false;
          const itId = String(it.media_id || it.id || '').trim();
          const itTitle = String(it.title || '').trim().toLowerCase();
          const itKey = normalizeContinueTitleKey(it.title || '');
          if (cleanId && itId === cleanId) return false;
          if (tKey && itKey && itKey === tKey) return false;
          if (cleanTitle && (itTitle === cleanTitle || itTitle.includes(cleanTitle) || cleanTitle.includes(itTitle))) return false;
          return true;
        });
      }
    }
    if (typeof window !== 'undefined' && typeof window.cancelStormWatchProgressQueue === 'function') {
      try { window.cancelStormWatchProgressQueue(cleanId, title); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }
    if (cleanId) {
      try {
        localStorage.removeItem(`storm_resume_state_${cleanId}`);
        localStorage.removeItem(`storm_real_watchtime_${cleanId}`);
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }
    if (tKey) {
      try { localStorage.removeItem(`storm_resume_state_title_${tKey}`); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }

    const raw = localStorage.getItem('storm_continue_watching');
    if (raw) {
      let list = JSON.parse(raw);
      if (Array.isArray(list)) {
        const filtered = list.filter(it => {
          if (!it) return false;
          const itId = String(it.media_id || it.id || '').trim();
          const itTitle = String(it.title || '').trim().toLowerCase();
          const itKey = normalizeContinueTitleKey(it.title || '');
          if (cleanId && itId === cleanId) return false;
          if (tKey && itKey && itKey === tKey) return false;
          if (cleanTitle && (itTitle === cleanTitle || itTitle.includes(cleanTitle) || cleanTitle.includes(itTitle))) return false;
          return true;
        });
        localStorage.setItem('storm_continue_watching', JSON.stringify(filtered));
      }
    }

    fetch('/api/media/continue-watching/remove', {
      method: 'POST',
      headers: buildAuthHeaders(true),
      credentials: 'same-origin',
      body: JSON.stringify({ media_id: cleanId, source: source || '', title: title || '' })
    }).catch(() => {});

    window.dispatchEvent(new CustomEvent('storm:continue-watching-updated', { detail: { mediaId: cleanId, title, removed: true } }));
  } catch (e) {
    console.error('Ошибка удаления из продолжать просмотр:', e);
  }
}

export function markAllSeriesSeasonsAndEpisodes(media, newStatus = 'completed') {
  if (!media || !(media.id || media.media_id)) return;
  const mediaId = String(media.id || media.media_id);
  const rawTitle = String(media.title || '').trim();
  const normTitle = rawTitle.toLowerCase();
  const tKey = normalizeSeriesTitleStorageKey(rawTitle);

  try {
    localStorage.setItem(`storm_status_${mediaId}`, newStatus);
    if (normTitle) {
      localStorage.setItem(`storm_status_title_${normTitle}`, newStatus);
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

  let defaultCount = 10;
  if (normTitle.includes('дандадан') || normTitle.includes('dandadan') || normTitle.includes('аниме')) {
    defaultCount = 12;
  } else if (normTitle.includes('укрытие') || normTitle.includes('бункер') || normTitle.includes('silo')) {
    defaultCount = 10;
  }

  const hasExactSeasons = Array.isArray(media.seasons) && media.seasons.length > 0;
  const seasons = hasExactSeasons
    ? media.seasons
    : Array.from({ length: 3 }, (_, i) => ({ season_number: i + 1, episode_count: defaultCount }));

  let maxSeasonNum = 1;
  let maxEpisodeNum = 1;
  let totalEpCount = 0;

  const applyForSeasons = (seasonsArr) => {
    maxSeasonNum = 1;
    maxEpisodeNum = 1;
    totalEpCount = 0;
    seasonsArr.forEach(s => {
      const sNum = Number(s.season || s.season_number) || 1;
      const count = Number(s.episode_count || s.episodes_count || (s.episodes ? s.episodes.length : defaultCount)) || defaultCount;
      maxSeasonNum = Math.max(maxSeasonNum, sNum);
      maxEpisodeNum = Math.max(maxEpisodeNum, count);
      totalEpCount += count;
      const sKey = `storm_watched_eps_${mediaId}_s${sNum}`;
      const statusKey = `storm_season_status_${mediaId}_s${sNum}`;

      try {
        if (newStatus === 'completed') {
          localStorage.setItem(statusKey, 'completed');
          if (tKey) localStorage.setItem(`storm_season_status_title_${tKey}_s${sNum}`, 'completed');
          const eps = Array.from({ length: count }, (_, i) => i + 1);
          const epsJson = JSON.stringify(eps);
          localStorage.setItem(sKey, epsJson);
          if (sNum === 1) localStorage.setItem(`storm_watched_eps_${mediaId}`, epsJson);
          if (tKey) localStorage.setItem(`storm_watched_eps_title_${tKey}_s${sNum}`, epsJson);
        } else if (newStatus === 'planned') {
          localStorage.removeItem(statusKey);
          localStorage.removeItem(sKey);
          if (sNum === 1) localStorage.removeItem(`storm_watched_eps_${mediaId}`);
          if (tKey) {
            localStorage.removeItem(`storm_season_status_title_${tKey}_s${sNum}`);
            localStorage.removeItem(`storm_watched_eps_title_${tKey}_s${sNum}`);
          }
        }
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });

    if (newStatus === 'completed') {
      saveSeriesCompletedMeta(mediaId, {
        maxSeason: maxSeasonNum,
        maxEpisode: maxEpisodeNum,
        totalEpisodes: totalEpCount,
        completedAt: Date.now()
      }, rawTitle);
    }
  };

  applyForSeasons(seasons);

  // Если сериал помечен с карточки каталога без загруженного списка сезонов - уточняем точные сезоны/серии на сервере
  if (!hasExactSeasons && newStatus === 'completed' && rawTitle) {
    fetch(`/api/media/item?title=${encodeURIComponent(rawTitle)}&source=tmdb&media_type=series`, {
      headers: buildAuthHeaders(false),
      credentials: 'same-origin'
    })
      .then(r => (r.ok ? r.json() : null))
      .then(itemData => {
        if (itemData && Array.isArray(itemData.seasons) && itemData.seasons.length > 0) {
          applyForSeasons(itemData.seasons);
          syncWatchedEpisodesToServer({ ...media, seasons: itemData.seasons, user_status: 'completed' }, 'completed', true);
        }
      })
      .catch(() => {});
  }

  if (newStatus === 'completed' || newStatus === 'dropped' || newStatus === 'wont_watch') {
    removeFromLocalContinueWatching(mediaId, media.title, media.source || '');
  }

  window.dispatchEvent(new CustomEvent('storm:series-status-changed', {
    detail: { mediaId, status: newStatus }
  }));
}

export async function saveBookmarkStatus(mediaData, status) {
  if (!mediaData) return null;
  const normStatus = normalizeStatus(status);
  const mediaId = String(mediaData.id || mediaData.media_id || '');
  const normTitle = String(mediaData.title || '').trim().toLowerCase();

  // Всегда локально сохраняем статус в localStorage (включая канонический ключ названия) для мгновенного отклика
  try {
    if (mediaId) {
      localStorage.setItem(`storm_status_${mediaId}`, normStatus);
    }
    if (normTitle) {
      localStorage.setItem(`storm_status_title_${normTitle}`, normStatus);
    }
    const canonT = normalizeCanonicalTitleMatch(mediaData.title || '');
    const canonO = normalizeCanonicalTitleMatch(mediaData.original_title || '');
    if (canonT) localStorage.setItem(`storm_status_canon_${canonT}`, normStatus);
    if (canonO) localStorage.setItem(`storm_status_canon_${canonO}`, normStatus);
    syncLocalBookmarkItem(mediaData, normStatus);
    syncMemoryAndBootstrapBookmarks(mediaData, normStatus);
    if (normStatus && normStatus !== 'none' && normStatus !== 'not_started') {
      const bList = getLocalBookmarksList();
      trackClientActionLazy('add_bookmark', { total_bookmarks: bList.length });
      trackClientActionLazy('update_status', { status: normStatus });
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

  // Если статус завершен/брошен/не буду - немедленно удаляем из Продолжить просмотр
  if (normStatus === 'completed' || normStatus === 'dropped' || normStatus === 'wont_watch') {
    removeFromLocalContinueWatching(mediaId, mediaData.title, mediaData.source || '');
  }

  // Если это сериал и статус «Просмотрено», каскадно помечаем все сезоны и серии
  const mType = detectClientMediaType(mediaData);
  const isSeries = mType === 'series' || mType === 'anime-series' || mType === 'cartoon-series';
  if (isSeries && normStatus === 'completed') {
    markAllSeriesSeasonsAndEpisodes(mediaData, 'completed');
  }

  if (!status || status === 'none' || normStatus === 'not_started') {
    return await deleteBookmark(mediaData.id, mediaData.source, mediaData.title);
  }

  try {
    const serializedEpInfo = isSeries
      ? serializeLocalWatchedEpisodesForMedia(mediaId, mediaData.title || '', Array.isArray(mediaData.seasons) ? mediaData.seasons : [])
      : null;
    const shouldIncludeWatchedJson = Boolean(serializedEpInfo && (serializedEpInfo.episodes_watched > 0 || normStatus === 'completed'));
    const res = await fetch('/api/bookmarks/set', {
      method: 'POST',
      headers: buildAuthHeaders(true),
      credentials: 'same-origin',
      body: JSON.stringify({
        media_id: mediaData.id,
        source: mediaData.source,
        title: mediaData.title,
        original_title: mediaData.original_title || '',
        poster_url: mediaData.poster || mediaData.poster_url || '',
        media_type: mediaData.media_type || mType || 'movie',
        year: mediaData.year || detectClientYear(mediaData) || '',
        status: normStatus,
        episodes_watched: shouldIncludeWatchedJson ? serializedEpInfo.episodes_watched : (mediaData.episodes_watched || 0),
        total_episodes: serializedEpInfo ? (serializedEpInfo.total_episodes || mediaData.total_episodes || 0) : (mediaData.total_episodes || 0),
        watched_episodes_json: shouldIncludeWatchedJson ? serializedEpInfo.payload : undefined,
        is_favorite: (normStatus === 'favorite' || mediaData.is_favorite === 1 || mediaData.is_favorite === true) ? 1 : (mediaData.is_favorite ? 1 : 0)
      })
    });

    if (!res.ok) {
      showToast(t('msg_bookmark_saved'), 'success');
      window.dispatchEvent(new CustomEvent('storm:bookmarks-updated', { detail: { mediaData, status: normStatus } }));
      return { status: normStatus, localOnly: true };
    }
    const updated = await res.json();
    if (updated && (updated.media_id || updated.id)) {
      syncMemoryAndBootstrapBookmarks({ ...mediaData, ...updated }, normStatus);
    }
    showToast(t('msg_bookmark_saved'), 'success');
    window.dispatchEvent(new CustomEvent('storm:bookmarks-updated', { detail: { mediaData, status: normStatus } }));
    return updated;
  } catch (err) {
    showToast(t('msg_bookmark_saved'), 'success');
    window.dispatchEvent(new CustomEvent('storm:bookmarks-updated', { detail: { mediaData, status: normStatus } }));
    return { status: normStatus, localOnly: true };
  }
}

export async function deleteBookmark(mediaId, source, title = '') {
  const normTitle = String(title || '').trim().toLowerCase();
  const canonT = normalizeCanonicalTitleMatch(title || '');
  try {
    if (mediaId) localStorage.removeItem(`storm_status_${mediaId}`);
    if (normTitle) localStorage.removeItem(`storm_status_title_${normTitle}`);
    if (canonT) localStorage.removeItem(`storm_status_canon_${canonT}`);
    syncLocalBookmarkItem({ id: mediaId, title }, 'none');
    syncMemoryAndBootstrapBookmarks({ id: mediaId, source, title }, 'none');
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

  try {
    const res = await fetch('/api/bookmarks/remove', {
      method: 'DELETE',
      headers: buildAuthHeaders(true),
      credentials: 'same-origin',
      body: JSON.stringify({ media_id: mediaId, source, title })
    });
    showToast('Удалено из закладок', 'info');
    window.dispatchEvent(new CustomEvent('storm:bookmarks-updated', { detail: { mediaId, source, title, deleted: true } }));
    return { success: true, deleted: true };
  } catch (err) {
    showToast('Удалено из закладок', 'info');
    window.dispatchEvent(new CustomEvent('storm:bookmarks-updated', { detail: { mediaId, source, title, deleted: true } }));
    return { success: true, deleted: true };
  }
}

// -------------------------------------------------------------
// ЛОКАЛЬНАЯ И СЕРВЕРНАЯ ИСТОРИЯ ПРОСМОТРА (CONTINUE WATCHING)
// -------------------------------------------------------------

export function detectClientMediaType(item) {
  if (!item) return 'movie';
  const rawTitle = String(item.title || item.name || '').trim();
  const t = rawTitle
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, '')
    .replace(/\s*[\(\[]\s*(?:постер|4[kк]|uhd|fhd|hd|1080p|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cat = String(item.category || '').toLowerCase();
  const link = String(item.link || item.url || item.fanfilm_4k_url || '').toLowerCase();
  const src = String(item.source || item.provider || '').toLowerCase();
  const yearMatch = String(item.year || item.release_date || item.premiere || rawTitle).match(/\b(19\d\d|20\d\d)\b/);
  const itemYear = yearMatch ? parseInt(yearMatch[1], 10) : 0;

  const matchesExactOrPrefix = (titleNorm, entry, exactOnlySet) => {
    const cleanEntry = entry.replace(/ё/g, 'е');
    if (titleNorm === cleanEntry) return true;
    if (exactOnlySet && exactOnlySet.has(cleanEntry)) return false;
    if (!cleanEntry.includes(' ') && cleanEntry.length <= 6) return false;
    return (
      titleNorm.startsWith(cleanEntry + ':') ||
      titleNorm.startsWith(cleanEntry + ' -') ||
      titleNorm.startsWith(cleanEntry + ' ')
    );
  };

  // 1. Известные анимационные фильмы (Вырождение, Вендетта и др.) - строгое сопоставление без ловушек подстрок (up, coco)
  const exactOnlyAnimatedMovies = new Set([
    'up', 'вверх', 'coco', 'шрек', 'shrek', 'валли', 'wall-e', 'валл-и', 'рататуй', 'ratatouille', 'моана', 'moana'
  ]);
  const knownAnimatedMovies = [
    'обитель зла: вендетта', 'обитель зла вендетта', 'resident evil: vendetta',
    'обитель зла: вырождение', 'обитель зла вырождение', 'resident evil: degeneration',
    'обитель зла: проклятие', 'обитель зла проклятие', 'resident evil: damnation',
    'обитель зла: остров смерти', 'обитель зла остров смерти', 'resident evil: death island',
    'человек-паук: через вселенные', 'spider-man: into the spider-verse',
    'человек-паук: паутина вселенных', 'spider-man: across the spider-verse',
    'кот в сапогах: последнее желание', 'кот в сапогах', 'puss in boots',
    'головоломка 2', 'головоломка', 'inside out',
    'дикий робот', 'the wild robot', 'зверополис 2', 'зверополис', 'zootopia',
    'кунг-фу панда 4', 'кунг-фу панда', 'kung fu panda',
    'как приручить дракона', 'how to train your dragon',
    'шрек', 'shrek', 'ледниковый период', 'ice age', 'гадкий я 4', 'гадкий я', 'despicable me',
    'тайна коко', 'coco', 'валли', 'wall-e', 'валл-и', 'вверх', 'up', 'рататуй', 'ratatouille'
  ];

  // 0. Обитель зла (художественные фильмы 2026, 2002, Последняя глава, Мутация и др. - строго movie, НЕ сериал)
  if (t === 'обитель зла' || t === 'resident evil' ||
      (t.startsWith('обитель зла') && !t.includes('сериал') && !t.includes('бесконечная тьма') && !t.includes('сезон'))) {
    const hasRealMultiEp = Array.isArray(item?.seasons) && item.seasons.length > 0 && Array.isArray(item.seasons[0]?.episodes) && item.seasons[0].episodes.length > 1;
    if (!hasRealMultiEp && (!item?.total_episodes || Number(item.total_episodes) <= 1)) {
      return knownAnimatedMovies.some(m => matchesExactOrPrefix(t, m, exactOnlyAnimatedMovies)) ? 'cartoon' : 'movie';
    }
  }

  // Монстр Амазонки / Берегись Боюны (Beware Boiuna, 2026) - строго художественный фильм (movie)
  if (t === 'монстр амазонки' || t.startsWith('монстр амазонки') ||
      t === 'берегись боюны' || t.startsWith('берегись боюны') ||
      t === 'beware boiuna' || t.startsWith('beware boiuna') ||
      t === 'beware the boiuna' || t.startsWith('beware the boiuna')) {
    return 'movie';
  }

  // Дюна и Уличный боец (2026) - строго художественные фильмы
  if (t === 'дюна' || t.startsWith('дюна:') || t.startsWith('дюна ') || t.includes('дюна: часть') || t.includes('дюна часть') ||
      t === 'уличный боец' || t.startsWith('уличный боец ') || t === 'street fighter' || t.startsWith('street fighter ')) {
    return 'movie';
  }

  // Кэрри (2026) - сериал Prime Video; классические фильмы Carrie (1976/2002/2013) и другие тайтлы остаются movie
  if (t === 'кэрри' || t === 'carrie') {
    const isCarrieSeries = itemYear >= 2025 ||
      (!itemYear && (item.media_type === 'series' || item.type === 'tv' || cat.includes('series') || link.includes('serial')));
    if (isCarrieSeries) return 'series';
  }

  if (knownAnimatedMovies.some(m => matchesExactOrPrefix(t, m, exactOnlyAnimatedMovies))) {
    return 'cartoon';
  }

  // 2. Известные мультсериалы (Рик и Морти, Симпсоны, Гриффины, Аркейн -> строго 'cartoon-series', без ловушки primal -> Primal Fear)
  const exactOnlyCartoonSeries = new Set([
    'primal', 'первобытный', 'arcane', 'аркейн', 'invincible', 'неуязвимый',
    'spongebob', 'смешарики', 'фиксики', 'футурама', 'futurama', 'симпсоны', 'гриффины'
  ]);
  const knownCartoonSeries = [
    'рик и морти', 'rick and morty',
    'гриффины', 'family guy',
    'симпсоны', 'the simpsons',
    'южный парк', 'south park',
    'футурама', 'futurama',
    'гравити фолз', 'gravity falls',
    'время приключений', 'adventure time',
    'войны клонов', 'the clone wars',
    'человек-паук 1994', 'бэтмен 1992',
    'аватар: легенда об аанге', 'легенда об аанге', 'легенда о корре',
    'неуязвимый', 'invincible',
    'любовь, смерть и роботы', 'любовь смерть и роботы', 'love, death & robots',
    'губка боб', 'spongebob', 'первобытный', 'primal',
    'смешарики', 'фиксики', 'маша и медведь', 'аркейн', 'arcane'
  ];
  if (t === 'аркейн' || t === 'arcane' || t.startsWith('аркейн:') || t.startsWith('arcane:')) {
    return 'cartoon-series';
  }
  if (knownCartoonSeries.some(s => matchesExactOrPrefix(t, s, exactOnlyCartoonSeries))) {
    return 'cartoon-series';
  }

  // Аниме
  const origLow = String(item.original_title || item.original_name || '').toLowerCase().replace(/ё/g, 'е');
  if (src === 'anilibria' || src === 'anixart' || src === 'shikimori' ||
      cat.includes('anime') || link.includes('anime') ||
      item.media_type === 'anime-movie' || item.media_type === 'anime-movies' || item.media_type === 'anime-series' ||
      t.includes('перерождении в слизь') || t.includes('перерождение в слизь') || origLow.includes('tensei shitara slime') || origLow.includes('tensura nikki') ||
      t.includes('перекуре за супермаркетом') || t.includes('дандадан') || t.includes('клинок, рассекающий') ||
      t.includes('атака титанов') || t.includes('поднятие уровня') || t.includes('магическая битва') ||
      t.includes('персонажи в клетке') || t.includes('кафе из другого мира')) {
    const isPromoSpec = /\bmovie\b.*\bspecials?\b/i.test(origLow) || /спецвыпуск/i.test(t);
    if (!isPromoSpec && (
        t.includes('фильм') || t.includes('movie') || origLow.includes('movie') || origLow.includes('gekijouban') ||
        t.includes('резе') || t.includes('reze') || t.includes('алые узы') || t.includes('слезы синего моря') ||
        origLow.includes('guren no kizuna') || origLow.includes('soukai no namida') ||
        cat === 'anime-movies' || cat === 'anime-movie' || cat === 'аниме-фильм' ||
        item.media_type === 'anime-movie' || item.media_type === 'anime-movies' || item.kind === 'movie' || item.is_movie)) {
      return 'anime-movie';
    }
    return 'anime-series';
  }

  // Мультфильмы
  if (cat.includes('cartoon') || link.includes('mult') || t.includes('мульт')) {
    const hasEp = (parseInt(item.total_episodes, 10) > 1) || (parseInt(item.episode, 10) > 1) || link.includes('serial');
    return hasEp ? 'cartoon-series' : 'cartoon';
  }

  if (item.media_type === 'series' || item.type === 'series' || item.type === 'tv' || item.isSeries || cat === 'series' || cat === 'serial') {
    return 'series';
  }

  // Известные сериалы (строгое точное совпадение для коротких/двусмысленных названий: побег, dark, lost, from, 24, carrie и др.)
  const exactOnlySeries = new Set([
    'побег', 'dark', 'тьма', 'lost', 'from', 'извне', '24', 'carrie', 'кэрри',
    'forever', 'вечность', 'arrow', 'стрела', 'heroes', 'герои', 'suits',
    'shield', 'щит', 'bridge', 'мост', 'homeland', 'родина', 'friends', 'друзья',
    'office', 'офис', 'след', 'метод', 'кухня', 'мажор', 'новичок', 'бункер',
    'укрытие', 'медведь', 'корона', 'клиника', 'триггер', 'фишер', 'голяк',
    'основание', 'флэш', 'готэм', 'сотня', 'безумцы', 'наследие', 'миллиарды',
    'наследники', 'первородные', 'универ', 'глухарь', 'невский', 'эпидемия',
    'интерны', 'чернобыль', 'разделение', 'монстр', 'монстры', 'monster', 'monsters',
    'silo', 'grimm', 'fargo', 'ozark', 'luther', 'gotham', 'scrubs', 'reacher', 'ричер',
    'андор', 'локи', 'шерлок', 'ведьмак', 'пацаны', 'сегун', 'shogun', 'фоллаут',
    'fallout', 'пингвин', 'джентльмены', 'викинги', 'vikings', 'люцифер', 'lucifer',
    'эйфория', 'euphoria', 'ганнибал', 'hannibal', 'бесстыжие', 'shameless', 'ривердейл',
    'riverdale', 'уэнсдэй', 'уэнсдей', 'wednesday', 'миротворец', 'мандалорец',
    'спартак', 'spartacus', 'декстер', 'dexter', 'brassic', 'foundation', 'mobland',
    'californication', 'smallville', 'supernatural', 'billions', 'succession',
    'legacies', 'severance', 'yellowstone', 'сопрано', 'прослушка', 'фарго', 'гримм', 'лютер', 'менталист', 'mentalist'
  ]);
  const knownSeries = [
    'мистер робот', 'mr. robot', 'mr robot',
    'ходячие мертвецы', 'the walking dead',
    'остаться в живых', 'lost',
    'спартак', 'спартак: кровь и песок', 'spartacus',
    'новичок', 'the rookie',
    'извне', 'from',
    'декстер', 'dexter', 'декстер: первородный грех', 'dexter: original sin', 'декстер: новая кровь', 'dexter: new blood',
    'медленные лошади', 'slow horses',
    'йеллоустоун', 'yellowstone',
    'мэр кингстауна', 'mayor of kingstown',
    'кобра кай', 'cobra kai',
    'сопрано', 'клан сопрано', 'the sopranos',
    'прослушка', 'the wire',
    'игра в кальмара', 'squid game',
    'секретные материалы', 'the x-files',
    'персонажи в клетке',
    'кафе из другого мира',
    'джек ричер', 'ричер', 'reacher',
    'стюарт блум не смог спасти вселенную', 'стюарт блум',
    'укрытие', 'бункер', 'silo', 'разделение', 'severance',
    'игра престолов', 'дом дракона', 'house of the dragon', 'пацаны', 'the boys', 'поколение ви', 'gen v',
    'очень странные дела', 'stranger things', 'кольца власти', 'сегун', 'shogun',
    'фоллаут', 'fallout', 'пингвин', 'the penguin', 'джентльмены', 'the gentlemen',
    'одни из нас', 'the last of us', 'мандалорец', 'андор', 'локи', 'ведьмак', 'the witcher',
    'чернобыль', 'во все тяжкие', 'breaking bad', 'лучше звоните солу', 'better call saul', 'медведь', 'the bear', 'шерлок',
    'доктор хаус', 'острые козырьки', 'peaky blinders', 'настоящий детектив', 'фарго', 'мир дикого запада', 'тьма', 'dark',
    'темная материя', 'dark matter',
    'черное зеркало', 'black mirror', 'сверхъестественное', 'supernatural', 'викинги', 'vikings',
    'слово пацана', 'вампиры средней полосы', 'триггер', 'метод', 'мажор',
    'кухня', 'интерны', 'эпидемия', 'фишер', 'корона', 'the crown', 'уэнсдэй', 'уэнсдей', 'wednesday', 'миротворец',
    'бумажный дом', 'money heist', 'озарк', 'ozark', 'академия амбрелла', 'the umbrella academy',
    'ганнибал', 'hannibal', 'гримм', 'grimm', 'бесстыжие', 'shameless', 'ривердейл', 'riverdale', 'эйфория', 'euphoria',
    'друзья', 'friends', 'офис', 'the office', 'клиника', 'scrubs', 'универ', 'реальные пацаны', 'след', 'глухарь', 'невский',
    'король талсы', 'tulsa king', 'основание', 'foundation',
    'целую, китти', 'целую китти', 'xo, kitty', 'xo kitty',
    'голяк', 'brassic',
    'рыцарь семи королевств', 'a knight of the seven kingdoms',
    'сорвиголова: рожденный заново', 'daredevil: born again',
    'гангстерленд', 'mobland',
    'белый лотос', 'the white lotus',
    'монстры', 'монстр', 'монстр: история джеффри дамера', 'монстры: история', 'монстры: история лайла и эрика менендес', 'monsters', 'monster: the jeffrey dahmer story', 'monsters: the lyle and erik menendez story',
    'менталист', 'the mentalist', 'mentalist',
    'дневники вампира', 'the vampire diaries', 'vampire diaries', 'первородные', 'the originals', 'наследие', 'legacies',
    'побег', 'побег из тюрьмы', 'prison break',
    'анатомия страсти', "grey's anatomy", 'greys anatomy',
    'форс-мажоры', 'suits', 'миллиарды', 'billions', 'наследники', 'succession',
    'черный список', 'the blacklist', 'карточный домик', 'house of cards',
    'вечность', 'forever', 'как я встретил вашу маму', 'how i met your mother',
    'американская история ужасов', 'american horror story', 'американская история преступлений', 'american crime story',
    'большая маленькая ложь', 'big little lies', 'молодой папа', 'the young pope', 'новый папа', 'the new pope',
    'сыны анархии', 'sons of anarchy', 'щит', 'the shield', 'блудливая калифорния', 'californication',
    'безумцы', 'mad men', 'родина', 'homeland', '24 часа', '24', 'герои', 'heroes', 'сотня', 'the 100',
    'стрела', 'arrow', 'флэш', 'the flash', 'готэм', 'gotham', 'тайны смолвиля', 'smallville',
    'доктор кто', 'doctor who', 'лютер', 'luther', 'мост', 'the bridge'
  ];

  // Защита от мультфильмов со словом монстр/монстры
  const isMonsterCartoonOrMovie = [
    'корпорация монстров', 'университет монстров', 'монстры на каникулах',
    'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
  ].some(m => t === m || t.startsWith(m + ' ') || t.startsWith(m + ':'));

  if (!isMonsterCartoonOrMovie) {
    if (t === 'монстры' || t.startsWith('монстры:') ||
        t === 'монстр' || t.startsWith('монстр:') ||
        t === 'monsters' || t.startsWith('monsters:') || t === 'monster' || t.startsWith('monster:') ||
        link.includes('monstr-istorija') || link.includes('menendez') || link.includes('dahmer')) {
      return 'series';
    }
  }

  if (t === 'менталист' || t === 'mentalist' || t === 'the mentalist' || link.includes('mentalist')) {
    return 'series';
  }
  if (t.startsWith('дневники вампира') || t.startsWith('the vampire diaries') || t.startsWith('vampire diaries') || link.includes('dnevniki-vampira')) {
    return 'series';
  }

  if (knownSeries.some(s => matchesExactOrPrefix(t, s, exactOnlySeries))) {
    return 'series';
  }

  // Если это явный фильм - не считаем его сериалом из-за season: 1 или episode: 1
  const isExplicitMovie = (item.media_type === 'movie' || item.type === 'movie' || cat === 'фильм' || cat === 'movie' || item.category === 'Фильм');
  if (isExplicitMovie) {
    if ((parseInt(item.total_episodes, 10) || 0) <= 1 && (parseInt(item.season, 10) || 0) <= 1 && (!Array.isArray(item.seasons) || item.seasons.length <= 1)) {
      return 'movie';
    }
  }

  const ep = parseInt(item.episode, 10) || 0;
  const totalEp = parseInt(item.total_episodes, 10) || parseInt(item.episodes_total, 10) || 0;
  const season = parseInt(item.season, 10) || 0;
  if (ep > 1 || totalEp > 1 || season > 1 || (Array.isArray(item.seasons) && item.seasons.length > 1) || (Array.isArray(item.episodes) && item.episodes.length > 1)) {
    return 'series';
  }

  if (link.includes('serial') || link.includes('fan-serials') || cat.includes('series') || cat.includes('сериал') || t.includes('сериал') || t.includes('сезон') || /сезон\s*\d+/i.test(t)) {
    return 'series';
  }

  return item.media_type || 'movie';
}

export function detectClientYear(item) {
  if (!item) return '';
  const rawTitle = String(item.title || item.name || '');
  const t = rawTitle
    .toLowerCase()
    .replace(/[«»"'`]/g, '')
    .replace(/[:\u2014\u2013-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const knownYears = {
    // 2026
    'уличный боец': '2026',
    'street fighter': '2026',
    'история о перекуре за супермаркетом': '2026',
    'super no ura de yani suu futari': '2026',
    'человек паук новый день': '2026',
    'spider man brand new day': '2026',
    'проект конец света': '2026',
    'закулисье реальности': '2026',
    'хитрый койот': '2026',
    'миньоны и монстры': '2026',
    'бэтмен падение рыцаря': '2026',
    'аватар аанг последний маг воздуха': '2026',
    'легенда об аанге': '2026',
    'прыгуны': '2026',
    'робоцып спецвыпуск adult swim': '2026',
    'goat мечтай по крупному': '2026',
    'история игрушек 5': '2026',
    'одиссея': '2026',
    'мандалорец и грогу': '2026',
    'мстители судный день': '2026',
    'бэтмен часть 2': '2026',
    'бэтмен 2': '2026',

    // 2025
    'аватар 3 пламя и пепел': '2025',
    'аватар пламя и пепел': '2025',
    'аватар 3': '2025',
    'хищник планета смерти': '2025',
    'планета смерти': '2025',
    'стюарт блум не смог спасти вселенную': '2025',
    'обитель зла мутация': '2025',
    'дандадан 2': '2025',
    'dandadan 2': '2025',
    'человек бензопила фильм история резе': '2025',
    'человек бензопила история резе': '2025',
    'история резе': '2025',
    'зверополис 2': '2025',
    'мэйдэй': '2025',
    'mayday': '2025',
    'супермен': '2025',
    'микки 17': '2025',
    '28 лет спустя': '2025',
    'балерина': '2025',
    'иллюзия обмана 3': '2025',
    'франкенштейн': '2025',
    'дракула': '2025',
    'обезьяна': '2025',

    // 2024
    'персонажи в клетке': '2024',
    'дандадан': '2024',
    'dandadan': '2024',
    'укрытие 2 сезон': '2024',
    'сёгун': '2024',
    'сегун': '2024',
    'shogun': '2024',
    'фоллаут': '2024',
    'fallout': '2024',
    'пингвин': '2024',
    'the penguin': '2024',
    'джентльмены': '2024',
    'the gentlemen': '2024',
    'дюна часть вторая': '2024',
    'дэдпул и росомаха': '2024',
    'гладиатор 2': '2024',
    'дикий робот': '2024',
    'головоломка 2': '2024',
    'кунг фу панда 4': '2024',
    'падение империи': '2024',
    'субстанция': '2024',
    'ужасающий 3': '2024',
    'джокер безумие на двоих': '2024',
    'тихое место день первый': '2024',
    'чужой ромул': '2024',
    'соник 3 в кино': '2024',
    'муфаса король лев': '2024',
    'носферату': '2024',
    'веном последний танец': '2024',
    'битлджус битлджус': '2024',
    'фуриоса хроники безумного макса': '2024',
    'гадкий я 4': '2024',
    'мастер и маргарита': '2024',
    'майор гром игра': '2024',
    'сто лет тому вперед': '2024',
    'сто лет тому вперёд': '2024',
    'холоп 2': '2024',

    // 2023
    'я не киллер': '2023',
    'hit man': '2023',
    'пассажир': '2023',
    'the passenger': '2023',
    'укрытие': '2023',
    'бункер': '2023',
    'silo': '2023',
    'поколение ви': '2023',
    'одни из нас': '2023',
    'the last of us': '2023',
    'оппенгеймер': '2023',
    'чебурашка': '2023',
    'по щучьему велению': '2023',
    'вызов': '2023',
    'кентавр': '2023',
    'поехавшая': '2023',
    'праведник': '2023',
    'снегирь': '2023',

    // 2022 и классика
    'джек ричер': '2022',
    'ричер': '2022',
    'reacher': '2022',
    'разделение': '2022',
    'severance': '2022',
    'дом дракона': '2022',
    'властелин колец кольца власти': '2022',
    'аватар 2 путь воды': '2022',
    'аватар 2': '2022',
    'аватар путь воды': '2022',
    'avatar the way of water': '2022',
    'avatar 2': '2022',
    'кот в сапогах 2': '2022',
    'скуби ду шалость или сладость': '2022',
    'звёздные войны видения': '2021',
    'звездные войны видения': '2021',
    'star wars visions': '2021',
    'дюна': '2021',
    'локи': '2021',
    'пацаны': '2019',
    'мандалорец': '2019',
    'ведьмак': '2019',
    'чернобыль': '2019',
    'кафе из другого мира': '2017',
    'isekai shokudou': '2017',
    'очень странные дела': '2016',
    'изгой один': '2016',
    'angry birds в кино': '2016',
    'мистер робот': '2015',
    'mr robot': '2015',
    'слуга народа': '2015',
    'интерстеллар': '2014',
    'игра престолов': '2011',
    'кот в сапогах': '2011',
    'тачки 2': '2011',
    'ходячие мертвецы': '2010',
    'the walking dead': '2010',
    'спартак кровь и песок': '2010',
    'спартак': '2010',
    'spartacus': '2010',
    'начало': '2010',
    'аватар': '2009',
    'тёмный рыцарь': '2008',
    'темный рыцарь': '2008',
    'тачки': '2006',
    'остаться в живых': '2004',
    'lost': '2004',
    'суперсемейка': '2004'
  };

  const exactOnlyYearRoots = new Set([
    'lost', 'аватар', 'дюна', 'тачки', 'начало', 'одиссея', 'спартак',
    'ричер', 'укрытие', 'бункер', 'пассажир', 'фоллаут', 'fallout', 'супермен',
    'дракула', 'франкенштейн', 'обезьяна', 'балерина', 'носферату', 'локи', 'пацаны'
  ]);
  const sortedEntries = Object.entries(knownYears).sort((a, b) => b[0].length - a[0].length);
  for (const [k, y] of sortedEntries) {
    if (exactOnlyYearRoots.has(k)) {
      if (t === k) return y;
      continue;
    }
    if (t === k || t.startsWith(k + ' ')) return y;
  }

  if (item.premiere) {
    const ym = String(item.premiere).match(/\b(19\d\d|20\d\d)\b/);
    if (ym) return ym[1];
  }
  if (item.release_date) {
    const ym = String(item.release_date).match(/\b(19\d\d|20\d\d)\b/);
    if (ym) return ym[1];
  }

  const bm = rawTitle.match(/[\(\[]\s*(\d{4})\s*[\)\]]/);
  if (bm && parseInt(bm[1], 10) >= 1920 && parseInt(bm[1], 10) <= 2030) return bm[1];

  const linkStr = String(item.link || item.url || item.fanfilm_4k_url || '');
  if (linkStr) {
    const lm = linkStr.match(/(?:-|_|\/|\b)(19\d\d|20\d\d)(?:\.html|\/|$)/);
    if (lm && parseInt(lm[1], 10) >= 1920 && parseInt(lm[1], 10) <= 2030) return lm[1];
  }

  if (item.year) {
    const ym = String(item.year).match(/\b(19\d\d|20\d\d)\b/);
    if (ym && ym[1] !== '2024') return ym[1];
    if (ym && ym[1] === '2024' && (t.includes('перекур') || t.includes('дандадан 2'))) return '2026';
    if (ym) return ym[1];
  }

  return '';
}

const FULL_WATCH_HISTORY_STORAGE_KEY = 'storm_full_watch_history_v1';

export function qualifiesForContinueWatching(item) {
  if (!item || (!item.media_id && !item.id) || !item.title) return false;
  if (isDismissedFromContinueWatching(item.media_id || item.id, item.title)) return false;

  const t = String(item.title || '').trim().toLowerCase();
  if (!t || t.includes('fanfilm4k') || t.includes('фан4к -') || t.includes('4к uhd бесплатно')) return false;
  if (t.includes('старик из деревни') || t.includes('святым мечом') || t.includes('katainaka')) return false;

  const excludedStatuses = ['completed', 'dropped', 'wont_watch'];
  const idStr = String(item.media_id || item.id || '').trim();
  let localStatus = '';
  try {
    localStatus = String(
      (idStr ? localStorage.getItem(`storm_status_${idStr}`) : '') ||
      localStorage.getItem(`storm_status_title_${t}`) ||
      ''
    ).toLowerCase().trim();
  } catch (_) { /* storm-monolith handled */ void _; }
  if (excludedStatuses.includes(localStatus)) return false;

  const itemStatuses = [item.bookmark_status, item.user_status, item.status]
    .map(s => String(s || '').toLowerCase().trim());
  if (itemStatuses.some(s => excludedStatuses.includes(s))) return false;

  const cleanType = detectClientMediaType(item) || String(item.media_type || 'movie').toLowerCase().trim();
  const isMovie = cleanType === 'movie' || cleanType === 'cartoon' || cleanType === 'anime-movie';
  const isSeries = !isMovie && (
    cleanType === 'series' ||
    cleanType === 'anime-series' ||
    cleanType === 'cartoon-series' ||
    cleanType === 'tv' ||
    Boolean(item.is_series) ||
    Boolean(item.is_next_episode) ||
    (parseInt(item.season, 10) || 1) > 1 ||
    (parseInt(item.episode, 10) || 1) > 1
  );

  const pct = typeof item.progress_percent === 'number' ? item.progress_percent : Number(item.progress_percent || 0);
  const sec = Number(item.time_seconds ?? item.last_time_seconds ?? 0);
  const realSec = Number(item.real_watched_seconds ?? sec);

  if (isMovie) {
    return realSec >= 600 && sec >= 600 && pct < 90;
  }

  if (isSeries) {
    const isNextEp = Boolean(item.is_next_episode || item.is_synthesized);
    const isWatching = itemStatuses.includes('watching') || localStatus === 'watching';
    return (isNextEp && (realSec >= 600 || isWatching)) || (realSec >= 600 && sec >= 600);
  }

  return realSec >= 600 && sec >= 600 && pct < 90;
}

if (typeof window !== 'undefined') {
  window.qualifiesForContinueWatching = qualifiesForContinueWatching;
}

export function getLocalContinueWatching() {
  try {
    const raw = localStorage.getItem('storm_continue_watching');
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];

    let hasChanges = false;
    const seenTitleKeys = new Set();
    const sanitized = list.filter(item => {
      if (!qualifiesForContinueWatching(item)) {
        hasChanges = true;
        return false;
      }
      const tKey = normalizeContinueTitleKey(item.title);
      if (tKey) {
        if (seenTitleKeys.has(tKey)) {
          hasChanges = true;
          return false;
        }
        seenTitleKeys.add(tKey);
      }
      return true;
    }).map(item => {
      const cleanType = detectClientMediaType(item);
      const cleanYr = detectClientYear(item);
      const s = parseInt(item.season, 10) || 1;
      const ep = parseInt(item.episode, 10) || 1;
      const isMovie = cleanType === 'movie' || cleanType === 'cartoon' || cleanType === 'anime-movie';
      const isSeries = !isMovie && (Boolean(item.is_series) || cleanType === 'series' || cleanType === 'anime-series' || cleanType === 'cartoon-series' || cleanType === 'tv' || s > 1 || ep > 1);
      const isNext = !isMovie && Boolean(item.is_next_episode || item.time_seconds === 0 || item.progress_percent === 0);
      const nextUpText = isSeries ? (item.next_up_badge || item.next_up || (isNext ? `След.: С${s} - Э${ep}` : `С${s} - Э${ep}`)) : '';
      return {
        ...item,
        media_type: cleanType,
        year: cleanYr || item.year,
        season: isMovie ? 1 : s,
        episode: isMovie ? 1 : ep,
        is_series: isSeries,
        is_next_episode: isNext,
        next_up: nextUpText,
        next_up_badge: nextUpText
      };
    });

    if (hasChanges || sanitized.length !== list.length) {
      localStorage.setItem('storm_continue_watching', JSON.stringify(sanitized));
    }

    return sanitized;
  } catch {
    return [];
  }
}

export function saveLocalWatchProgress(data) {
  if (!data || !data.media_id) return;
  if (!isWatchHistoryEnabled()) return;
  const cleanTitle = String(data.title || '').trim();
  const tNorm = cleanTitle.toLowerCase();
  if (!cleanTitle || cleanTitle.includes('FANFILM4K') || cleanTitle.includes('ФАН4К -') || cleanTitle.includes('4К UHD бесплатно')) return;
  if (tNorm.includes('старик из деревни') || tNorm.includes('святым мечом') || tNorm.includes('katainaka')) return;

  let pct = typeof data.progress_percent === 'number' ? data.progress_percent : 0;
  let sec = typeof data.time_seconds === 'number' ? data.time_seconds : 0;
  const dur = typeof data.duration_seconds === 'number' ? data.duration_seconds : 0;
  if ((pct <= 0 || isNaN(pct)) && sec > 0 && dur > 0) {
    pct = Math.min(100, Math.round((sec / dur) * 100));
  }
  let ep = parseInt(data.episode, 10) || 1;
  let s = parseInt(data.season, 10) || 1;
  const totalEp = parseInt(data.total_episodes, 10) || 0;

  const cleanMediaType = detectClientMediaType(data);
  const cleanYear = detectClientYear(data) || data.year || '';
  const isMovie = cleanMediaType === 'movie' || cleanMediaType === 'cartoon' || cleanMediaType === 'anime-movie';
  const isSeries = !isMovie && (cleanMediaType === 'series' || cleanMediaType === 'anime-series' || cleanMediaType === 'cartoon-series' || cleanMediaType === 'tv' || s > 1 || ep > 1);

  // Расчет общего прогресса по всем сезонам сериала
  let seriesOverallPercent = pct;
  if (isSeries) {
    const isReacher = tNorm.includes('джек ричер') || tNorm.includes('ричер') || tNorm.includes('reacher');
    if (isReacher) {
      const totalReacherEps = 32;
      const epsWatched = ((s - 1) * 8) + (ep - 1);
      if (s >= 4 && ep >= 7) {
        seriesOverallPercent = 96;
      } else {
        seriesOverallPercent = Math.min(99, Math.max(1, Math.round(((epsWatched + (pct / 100)) / totalReacherEps) * 100)));
      }
    } else if (s > 1 || totalEp > 1) {
      const epsPerSeason = totalEp > 0 ? totalEp : 8;
      const totalSeasons = data.total_seasons || Math.max(s, 1);
      const totalAllEpisodes = totalSeasons * epsPerSeason;
      const epsWatched = ((s - 1) * epsPerSeason) + (ep - 1) + (pct / 100);
      seriesOverallPercent = Math.min(99, Math.max(1, Math.round((epsWatched / totalAllEpisodes) * 100)));
    }
  }

  // Плекс и Эмби модель прогресса просмотра:
  let isNextEpTransition = false;
  if (pct >= 90) {
    if (isSeries) {
      try {
        const wId = String(data.media_id || data.id || '').trim();
        const tKey = normalizeSeriesTitleStorageKey(cleanTitle);
        const sKey = `storm_watched_eps_${wId}_s${s}`;
        const existingRaw = (wId ? (localStorage.getItem(sKey) || (s === 1 ? localStorage.getItem(`storm_watched_eps_${wId}`) : null)) : null) ||
                            (tKey ? localStorage.getItem(`storm_watched_eps_title_${tKey}_s${s}`) : null);
        let watchedArr = [];
        if (existingRaw) {
          try {
            const parsedArr = JSON.parse(existingRaw);
            if (Array.isArray(parsedArr)) {
              watchedArr = parsedArr.map(Number).filter(n => Number.isFinite(n) && n > 0);
            }
          } catch (_) { /* storm-monolith handled */ void _; }
        }
        if (!watchedArr.includes(ep)) {
          watchedArr.push(ep);
          watchedArr.sort((a, b) => a - b);
        }
        const epsJson = JSON.stringify(watchedArr);
        if (wId) {
          localStorage.setItem(sKey, epsJson);
          if (s === 1) localStorage.setItem(`storm_watched_eps_${wId}`, epsJson);
        }
        if (tKey) {
          localStorage.setItem(`storm_watched_eps_title_${tKey}_s${s}`, epsJson);
        }
      } catch (_) { /* storm-monolith handled */ void _; }

      const totalSeasons = Number(data.total_seasons || 1);
      const hasNextInSeason = totalEp > 0 && ep < totalEp;
      const hasNextSeason = totalSeasons > s || data.has_next_season;

      // Если есть следующая серия или сезон, переводим Next Up на следующую серию с 0%
      if (hasNextInSeason) {
        ep = ep + 1;
        pct = 0;
        sec = 0;
        isNextEpTransition = true;
      } else if (hasNextSeason || data.has_next_episode) {
        s = s + 1;
        ep = 1;
        pct = 0;
        sec = 0;
        isNextEpTransition = true;
      } else {
        // Действительно все вышедшие сезоны и серии завершены
        try {
          localStorage.setItem(`storm_status_${data.media_id}`, 'completed');
          localStorage.setItem(`storm_status_title_${cleanTitle.toLowerCase()}`, 'completed');
          const list = getLocalContinueWatching().filter(it => it.media_id !== String(data.media_id) && it.title?.toLowerCase() !== cleanTitle.toLowerCase());
          localStorage.setItem('storm_continue_watching', JSON.stringify(list));
          if (typeof window !== 'undefined') window.__STORM_CW_DIRTY__ = true;
          window.dispatchEvent(new CustomEvent('storm:continue-watching-updated', { detail: { media_id: data.media_id, completed: true } }));
        } catch (_) { /* storm-monolith handled */ void _; }
        return;
      }
    } else {
      // Фильм полностью просмотрен - переносим в completed и очищаем из Continue Watching
      try {
        localStorage.setItem(`storm_status_${data.media_id}`, 'completed');
        localStorage.setItem(`storm_status_title_${cleanTitle.toLowerCase()}`, 'completed');
        const list = getLocalContinueWatching().filter(it => it.media_id !== String(data.media_id) && it.title?.toLowerCase() !== cleanTitle.toLowerCase());
        localStorage.setItem('storm_continue_watching', JSON.stringify(list));
        if (typeof window !== 'undefined') window.__STORM_CW_DIRTY__ = true;
        window.dispatchEvent(new CustomEvent('storm:continue-watching-updated', { detail: { media_id: data.media_id, completed: true } }));
      } catch (_) { /* storm-monolith handled */ void _; }
      return;
    }
  }

  const rawRealSec = typeof data.real_watched_seconds === 'number' ? data.real_watched_seconds : (data.time_seconds || 0);
  const realSec = isNextEpTransition ? Math.max(rawRealSec, 600) : rawRealSec;
  if (!isSeries && (realSec < 600 || sec < 600)) return;
  if (isSeries && !isNextEpTransition && !data.is_next_episode && !data.is_synthesized && (data.user_status !== 'watching') && (realSec < 600 || sec < 600)) return;

  try {
    setDismissedFromContinueWatching(data.media_id, cleanTitle, false);
    const list = getLocalContinueWatching();
    const now = Date.now();
    const isNextFlag = Boolean(isNextEpTransition || data.is_next_episode);
    const nextUpText = isSeries ? (isNextFlag ? `След.: С${s} - Э${ep}` : `С${s} - Э${ep}`) : '';

    const newEntry = {
      media_id: String(data.media_id),
      source: data.source || 'tmdb',
      title: cleanTitle,
      original_title: data.original_title || '',
      poster_url: data.poster_url || data.poster || '',
      poster: data.poster_url || data.poster || '',
      media_type: cleanMediaType,
      year: cleanYear,
      season: isMovie ? 1 : s,
      episode: isMovie ? 1 : ep,
      total_episodes: isMovie ? 1 : (totalEp || 1),
      duration_seconds: data.duration_seconds || 7200,
      time_seconds: sec,
      real_watched_seconds: realSec,
      progress_percent: isSeries ? seriesOverallPercent : pct,
      episode_progress_percent: pct,
      series_progress_percent: seriesOverallPercent,
      status: data.status || data.user_status || null,
      user_status: data.user_status || data.status || null,
      is_series: isSeries,
      is_next_episode: isNextFlag,
      next_up: nextUpText,
      next_up_badge: nextUpText,
      updated_at: now
    };

    const existingIdx = list.findIndex(it =>
      (it.media_id === newEntry.media_id && it.source === newEntry.source) ||
      (it.title && newEntry.title && it.title.trim().toLowerCase() === newEntry.title.trim().toLowerCase())
    );

    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...newEntry, updated_at: now };
    } else {
      list.unshift(newEntry);
    }

    const trimmed = list.slice(0, 30);
    localStorage.setItem('storm_continue_watching', JSON.stringify(trimmed));
    if (typeof window !== 'undefined') window.__STORM_CW_DIRTY__ = true;
    window.dispatchEvent(new CustomEvent('storm:continue-watching-updated', { detail: newEntry }));
  } catch (e) {
    console.error('Ошибка сохранения локального прогресса:', e);
  }
}

export async function syncWatchProgress(data) {
  if (!data) return;
  if (!isWatchHistoryEnabled()) return;
  const realSec = Number(data.real_watched_seconds || 0);
  const timeSec = Number(data.time_seconds ?? data.progress_seconds ?? 0);
  const pct = Number(data.progress_percent || 0);
  const isSeries = Boolean(data.is_series || (data.season && data.season > 1) || (data.episode && data.episode > 1) || data.is_next_episode || data.has_next_episode);
  if (!isSeries && (realSec < 600 || timeSec < 600) && pct < 90) return;
  if (isSeries && !data.is_next_episode && !data.has_next_episode && (realSec < 600 && timeSec < 600) && pct < 90) return;
  if (typeof window !== 'undefined') window.__STORM_CW_DIRTY__ = true;
  // Всегда сохраняем локально, гарантируя фиксацию для гостей и локального режима
  saveLocalWatchProgress(data);

  try {
    await fetch('/api/media/progress', {
      method: 'POST',
      headers: buildAuthHeaders(true),
      credentials: 'same-origin',
      body: JSON.stringify(data)
    });
  } catch (e) {
    // Бесшумное логирование прогресса
  }
}

export async function fetchContinueWatching() {
  const activeToken = getToken();

  // Если пользователь не авторизован (нет серверного токена), не показываем чужой или старый кэш
  if (!activeToken || activeToken.startsWith('offline_')) {
    return [];
  }
  if (activeToken.startsWith('guest_')) {
    return getLocalContinueWatching();
  }

  let serverItems = [];
  let serverAnswered = false;
  let fetchedCwLive = false;
  if (window.__STORM_BOOTSTRAP_DATA__ && Array.isArray(window.__STORM_BOOTSTRAP_DATA__.continueWatching) && !window.__STORM_CW_DIRTY__) {
    serverItems = window.__STORM_BOOTSTRAP_DATA__.continueWatching;
    serverAnswered = true;
  } else {
  try {
    const res = await fetch('/api/media/continue-watching', {
      headers: buildAuthHeaders(false),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(4000)
    });
    if (res.ok) {
      const parsed = await res.json();
      if (Array.isArray(parsed)) {
        serverItems = parsed;
        serverAnswered = true;
        fetchedCwLive = true;
      }
    } else if (res.status === 401 || res.status === 403) {
      try { localStorage.removeItem('storm_continue_watching'); } catch (_) { /* storm-monolith handled */ void _; }
      return [];
    }
  } catch (err) {
    // При временном сетевом сбое используем только локальный кэш текущего владельца
  }
  }

  const mergedMap = new Map();
  if (serverAnswered) {
    for (const item of serverItems) {
      if (!item) continue;
      const key = normalizeContinueTitleKey(item.title) || `${item.source}_${item.media_id}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, item);
      }
    }
  } else {
    const localItems = getLocalContinueWatching();
    for (const item of localItems) {
      if (!item) continue;
      const key = normalizeContinueTitleKey(item.title) || `${item.source}_${item.media_id}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, item);
      }
    }
  }

  const result = Array.from(mergedMap.values()).filter(item => qualifiesForContinueWatching(item)).map(item => {
    const s = parseInt(item.season, 10) || 1;
    const ep = parseInt(item.episode, 10) || 1;
    const cleanType = detectClientMediaType(item);
    const isMovie = cleanType === 'movie' || cleanType === 'cartoon' || cleanType === 'anime-movie';
    const isSeries = !isMovie && (item.is_series || cleanType === 'series' || cleanType === 'anime-series' || cleanType === 'cartoon-series' || cleanType === 'tv' || s > 1 || ep > 1);
    const isNext = !isMovie && (Boolean(item.is_next_episode) || item.time_seconds === 0 || item.progress_percent === 0);
    const nextUpText = isMovie ? '' : (item.next_up_badge || item.next_up || (isNext ? `След.: С${s} - Э${ep}` : `С${s} - Э${ep}`));
    const timeSec = Number(item.time_seconds ?? item.last_time_seconds ?? 0);
    const realSec = Number(item.real_watched_seconds ?? timeSec);
    return {
      ...item,
      id: item.media_id || item.id,
      media_id: item.media_id || item.id,
      poster: item.poster_url || item.poster || '',
      poster_url: item.poster_url || item.poster || '',
      media_type: cleanType,
      year: detectClientYear(item) || item.year || '',
      time_seconds: timeSec,
      real_watched_seconds: realSec,
      duration_seconds: Number(item.duration_seconds || 0),
      progress_percent: typeof item.progress_percent === 'number' ? Math.round(item.progress_percent) : 0,
      user_status: item.bookmark_status || item.user_status || (item.status && item.status !== 'watching' ? item.status : item.bookmark_status) || null,
      season: isMovie ? 1 : s,
      episode: isMovie ? 1 : ep,
      is_series: isSeries,
      is_next_episode: isNext,
      next_up: nextUpText,
      next_up_badge: nextUpText
    };
  });
  result.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
  if (serverAnswered) {
    try {
      localStorage.setItem('storm_continue_watching', JSON.stringify(result.slice(0, 30)));
    } catch (_) { /* storm-monolith handled */ void _; }
    if (fetchedCwLive && typeof window !== 'undefined') {
      if (window.__STORM_BOOTSTRAP_DATA__) {
        window.__STORM_BOOTSTRAP_DATA__.continueWatching = result.slice(0, 30);
      }
      window.__STORM_CW_DIRTY__ = false;
    }
  }
  return result;
}

// -------------------------------------------------------------
// ПОЛНАЯ ИСТОРИЯ ПРОСМОТРОВ (БД + ЛОКАЛЬНЫЙ ЖУРНАЛ)
// -------------------------------------------------------------

function parseHistoryTimestamp(item) {
  const candidates = [item?.viewed_at, item?.updated_at, item?.watched_at, item?.created_at];
  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;
    if (typeof val === 'number' && Number.isFinite(val)) return val < 1e12 ? val * 1000 : val;
    const str = String(val).trim();
    if (/^\d{10,16}$/.test(str)) {
      const n = Number(str);
      return n < 1e12 ? n * 1000 : n;
    }
    const parsed = Date.parse(str);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

export async function fetchWatchHistory() {
  let localItems = [];
  try {
    const raw = localStorage.getItem(FULL_WATCH_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) localItems = parsed;
  } catch (_) { /* storm-monolith handled */ void _; }

  let serverItems = [];
  const activeToken = getToken();
  if (activeToken && !activeToken.startsWith('offline_') && !activeToken.startsWith('guest_')) {
    try {
      const res = await fetch('/api/media/history', {
        headers: buildAuthHeaders(false),
        credentials: 'same-origin',
        signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(5000) : undefined
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) serverItems = data;
        else if (Array.isArray(data?.items)) serverItems = data.items;
        else if (Array.isArray(data?.history)) serverItems = data.history;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  const combined = [...serverItems, ...localItems]
    .filter(h => h && (h.media_id || h.id) && h.title)
    .map(h => {
      const tStr = String(h.title || '').trim();
      const idStr = String(h.media_id || h.id).trim();
      return {
        ...h,
        id: idStr,
        media_id: idStr,
        source: h.source || 'tmdb',
        title: tStr,
        original_title: h.original_title || '',
        poster: h.poster_url || h.poster || '',
        poster_url: h.poster_url || h.poster || '',
        media_type: detectClientMediaType(h) || h.media_type || 'movie',
        year: detectClientYear(h) || h.year || '',
        season: parseInt(h.season, 10) || 1,
        episode: parseInt(h.episode, 10) || 1,
        progress_percent: typeof h.progress_percent === 'number' ? Math.round(h.progress_percent) : 0,
        user_status: h.user_status || h.bookmark_status || null,
        viewed_at: parseHistoryTimestamp(h)
      };
    })
    .filter(h => {
      const tLow = h.title.toLowerCase();
      return Boolean(h.title) && !tLow.includes('fanfilm4k') && !tLow.includes('фан4к -') && !tLow.includes('4к uhd бесплатно');
    });

  combined.sort((a, b) => (b.viewed_at || 0) - (a.viewed_at || 0));

  const deduped = [];
  const seenIds = new Set();
  const seenTitles = new Set();
  for (const h of combined) {
    const idKey = String(h.media_id || h.id).trim();
    const titleKey = normalizeContinueTitleKey(h.title);
    if ((idKey && seenIds.has(idKey)) || (titleKey && seenTitles.has(titleKey))) continue;
    if (idKey) seenIds.add(idKey);
    if (titleKey) seenTitles.add(titleKey);
    deduped.push(h);
  }
  return deduped;
}

export async function clearAllWatchHistory() {
  try {
    localStorage.removeItem(FULL_WATCH_HISTORY_STORAGE_KEY);
  } catch (_) { /* storm-monolith handled */ void _; }
  const activeToken = getToken();
  if (activeToken && !activeToken.startsWith('offline_') && !activeToken.startsWith('guest_')) {
    try {
      await fetch('/api/media/history', {
        method: 'DELETE',
        headers: buildAuthHeaders(false),
        credentials: 'same-origin'
      });
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('storm:watch-history-cleared'));
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return true;
}

if (typeof window !== 'undefined') {
  window.fetchWatchHistory = fetchWatchHistory;
  window.clearAllWatchHistory = clearAllWatchHistory;
}

// -------------------------------------------------------------
// ПОЛЬЗОВАТЕЛЬСКИЕ КОЛЛЕКЦИИ И СПИСКИ
// -------------------------------------------------------------

function isLocalCustomListId(listId) {
  return typeof listId === 'string' && listId.startsWith('local_');
}

function readLocalCustomLists() {
  try {
    const raw = localStorage.getItem('storm_custom_lists');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function writeLocalCustomLists(lists) {
  try {
    localStorage.setItem('storm_custom_lists', JSON.stringify(Array.isArray(lists) ? lists : []));
  } catch (_) { /* storm-monolith handled */ void _; }
}

function normalizeCustomListRecord(list) {
  if (!list || typeof list !== 'object') return list;
  const items = Array.isArray(list.items) ? list.items : [];
  const previews = Array.isArray(list.previews) && list.previews.length > 0
    ? list.previews
    : items.slice(0, 4).map(it => ({
      poster_url: it.poster_url || it.poster || '',
      title: it.title || ''
    }));
  const count = typeof list.items_count === 'number'
    ? Math.max(list.items_count, items.length)
    : items.length;
  return {
    ...list,
    items,
    items_count: count,
    previews
  };
}

export async function fetchCustomLists() {
  const localLists = readLocalCustomLists().map(normalizeCustomListRecord);
  const activeToken = getToken();
  if (!activeToken || activeToken.startsWith('offline_') || activeToken.startsWith('guest_')) {
    return localLists;
  }

  try {
    const res = await fetch('/api/custom-lists', {
      headers: buildAuthHeaders(false),
      credentials: 'same-origin'
    });
    if (!res.ok) return localLists;
    const serverLists = await res.json();
    const listArr = Array.isArray(serverLists) ? serverLists.map(normalizeCustomListRecord) : [];
    const seenIds = new Set(listArr.map(l => String(l.id)));
    const localOnly = localLists.filter(l => isLocalCustomListId(l.id) && !seenIds.has(String(l.id)));
    return [...listArr, ...localOnly];
  } catch (err) {
    return localLists;
  }
}

export async function createCustomCollection(title, description = '', color = '#00d2ff') {
  const activeToken = getToken();
  const canUseServer = Boolean(activeToken && !activeToken.startsWith('offline_') && !activeToken.startsWith('guest_'));

  if (canUseServer) {
    try {
      const res = await fetch('/api/custom-lists/create', {
        method: 'POST',
        headers: buildAuthHeaders(true),
        credentials: 'same-origin',
        body: JSON.stringify({ title, description, color })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Ошибка создания списка');
      }
      const newList = normalizeCustomListRecord(await res.json());
      try {
        const localLists = readLocalCustomLists();
        localLists.unshift(newList);
        writeLocalCustomLists(localLists);
        trackClientActionLazy('create_list', { total_lists: localLists.length });
      } catch (_) { /* storm-monolith handled */ void _; }
      showToast(t('msg_list_created'), 'success');
      return newList;
    } catch (err) {
      // Фолбэк на локальную коллекцию ниже
    }
  }

  try {
    const localLists = readLocalCustomLists();
    const fallbackList = normalizeCustomListRecord({
      id: 'local_' + Date.now(),
      title: String(title || 'Моя коллекция').trim(),
      description: String(description || '').trim(),
      color,
      items: [],
      items_count: 0,
      previews: [],
      created_at: Date.now()
    });
    const nextLists = [fallbackList, ...localLists];
    writeLocalCustomLists(nextLists);
    trackClientActionLazy('create_list', { total_lists: nextLists.length });
    showToast(t('msg_list_created'), 'success');
    return fallbackList;
  } catch (_) {
    showToast('Ошибка создания списка', 'warning');
    return null;
  }
}

export async function addItemToCollection(listId, item) {
  if (!listId || !item) return false;
  const mediaId = String(item.id || item.media_id || '').trim();
  const normalizedItem = {
    media_id: mediaId,
    id: mediaId,
    source: item.source || 'tmdb',
    title: item.title || '',
    original_title: item.original_title || '',
    poster_url: item.poster_url || item.poster || '',
    poster: item.poster || item.poster_url || '',
    media_type: item.media_type || 'movie',
    year: item.year || '',
    rating: item.rating || ''
  };

  if (isLocalCustomListId(listId)) {
    const localLists = readLocalCustomLists();
    const idx = localLists.findIndex(l => String(l.id) === String(listId));
    if (idx < 0) {
      showToast('Коллекция не найдена', 'warning');
      return false;
    }
    const target = normalizeCustomListRecord(localLists[idx]);
    const exists = target.items.some(x => String(x.media_id || x.id) === mediaId);
    if (!exists) {
      target.items.unshift(normalizedItem);
    }
    target.items_count = target.items.length;
    target.previews = target.items.slice(0, 4).map(it => ({
      poster_url: it.poster_url || it.poster || '',
      title: it.title || ''
    }));
    localLists[idx] = target;
    writeLocalCustomLists(localLists);
    showToast(t('msg_added_to_list'), 'success');
    return true;
  }

  try {
    const res = await fetch(`/api/custom-lists/${encodeURIComponent(listId)}/items`, {
      method: 'POST',
      headers: buildAuthHeaders(true),
      credentials: 'same-origin',
      body: JSON.stringify({
        media_id: normalizedItem.media_id,
        source: normalizedItem.source,
        title: normalizedItem.title,
        poster_url: normalizedItem.poster_url,
        media_type: normalizedItem.media_type,
        year: normalizedItem.year,
        rating: normalizedItem.rating
      })
    });

    if (res.ok) {
      showToast(t('msg_added_to_list'), 'success');
      return true;
    } else {
      const errJson = await res.json().catch(() => ({}));
      showToast(errJson.error || 'Ошибка добавления в список', 'warning');
      return false;
    }
  } catch (err) {
    showToast(err.message || 'Ошибка добавления в список', 'error');
    return false;
  }
}

export async function removeItemFromCollection(listId, mediaId, source = '') {
  if (!listId || !mediaId) return false;
  const targetMediaId = String(mediaId).trim();

  if (isLocalCustomListId(listId)) {
    const localLists = readLocalCustomLists();
    const idx = localLists.findIndex(l => String(l.id) === String(listId));
    if (idx >= 0) {
      const target = normalizeCustomListRecord(localLists[idx]);
      target.items = target.items.filter(x => String(x.media_id || x.id) !== targetMediaId);
      target.items_count = target.items.length;
      target.previews = target.items.slice(0, 4).map(it => ({
        poster_url: it.poster_url || it.poster || '',
        title: it.title || ''
      }));
      localLists[idx] = target;
      writeLocalCustomLists(localLists);
    }
    showToast('Удалено из коллекции', 'info');
    return true;
  }

  try {
    const srcQuery = source ? `?source=${encodeURIComponent(source)}` : '';
    const res = await fetch(`/api/custom-lists/${encodeURIComponent(listId)}/items/${encodeURIComponent(targetMediaId)}${srcQuery}`, {
      method: 'DELETE',
      headers: buildAuthHeaders(false),
      credentials: 'same-origin'
    });
    if (res.ok) {
      showToast('Удалено из коллекции', 'info');
      return true;
    }
    showToast('Ошибка при удалении', 'error');
    return false;
  } catch (err) {
    showToast('Ошибка при удалении', 'error');
    return false;
  }
}

export async function fetchCustomListDetails(listId) {
  if (!listId) return null;
  if (isLocalCustomListId(listId)) {
    const found = readLocalCustomLists().find(l => String(l.id) === String(listId));
    return found ? normalizeCustomListRecord(found) : null;
  }
  try {
    const res = await fetch(`/api/custom-lists/${encodeURIComponent(listId)}`, {
      headers: buildAuthHeaders(false),
      credentials: 'same-origin'
    });
    if (!res.ok) {
      const fallback = readLocalCustomLists().find(l => String(l.id) === String(listId));
      return fallback ? normalizeCustomListRecord(fallback) : null;
    }
    return normalizeCustomListRecord(await res.json());
  } catch (err) {
    const fallback = readLocalCustomLists().find(l => String(l.id) === String(listId));
    return fallback ? normalizeCustomListRecord(fallback) : null;
  }
}

export async function deleteCustomListApi(listId) {
  if (!listId) return false;
  const localLists = readLocalCustomLists();
  const nextLocal = localLists.filter(l => String(l.id) !== String(listId));
  if (nextLocal.length !== localLists.length) {
    writeLocalCustomLists(nextLocal);
  }
  if (isLocalCustomListId(listId)) {
    showToast('Коллекция удалена', 'info');
    return true;
  }
  try {
    const res = await fetch(`/api/custom-lists/${encodeURIComponent(listId)}`, {
      method: 'DELETE',
      headers: buildAuthHeaders(false),
      credentials: 'same-origin'
    });
    if (res.ok) {
      showToast('Коллекция удалена', 'info');
      return true;
    }
  } catch (err) { /* storm-monolith handled */ void err; }
  return false;
}
