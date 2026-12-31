/**
 * STORM MULTIMEDIA - Инкрементальный фоновый демон синхронизации каталога (media_catalog_items)
 * Пошагово обновляет свежие страницы (1..3 каждые 15 мин) и докачивает историю (1..20)
 * из TMDB, Lift, FanFilm4K, AniLibria, AniXart, YummyAnime с таймаутом 3500 мс на провайдер.
 */

import {
  isTrailerMedia,
  resolveCanonicalMediaType,
  resolveCanonicalYear,
  resolveCanonicalGenres,
  normalizeAnimeFranchiseTitle
} from './canonical-media-intel.js';
import { normalizeCanonicalMediaType, sanitizeMediaRating } from './quality-intel.js';

export const PROVIDER_TIMEOUT_MS = 3500;
export const INITIAL_BOOT_DELAY_MS = 3000;
export const SLICE_INTERVAL_MS = 45000;
export const FRESHNESS_INTERVAL_MS = 15 * 60 * 1000;
export const FRESHNESS_MAX_PAGE = 3;
export const BACKFILL_MAX_PAGE = 20;

const DEFAULT_SYNC_SLICES = [
  { category: 'new', provider: 'tmdb' },
  { category: 'popular', provider: 'tmdb' },
  { category: 'movies', provider: 'tmdb' },
  { category: 'series', provider: 'tmdb' },
  { category: 'cartoons', provider: 'tmdb' },
  { category: 'cartoon-series', provider: 'tmdb' },
  { category: 'anime-movies', provider: 'tmdb' },
  { category: 'anime-series', provider: 'tmdb' },
  { category: 'shows', provider: 'tmdb' },
  { category: 'movies', provider: 'lift' },
  { category: 'series', provider: 'lift' },
  { category: 'cartoons', provider: 'lift' },
  { category: 'cartoon-series', provider: 'lift' },
  { category: 'anime-movies', provider: 'lift' },
  { category: 'anime-series', provider: 'lift' },
  { category: 'shows', provider: 'lift' },
  { category: 'movies', provider: 'fanfilm4k' },
  { category: 'series', provider: 'fanfilm4k' },
  { category: 'cartoons', provider: 'fanfilm4k' },
  { category: 'cartoon-series', provider: 'fanfilm4k' },
  { category: 'anime-series', provider: 'anilibria' },
  { category: 'anime-movies', provider: 'anilibria' },
  { category: 'new', provider: 'anilibria' },
  { category: 'anime-series', provider: 'anixart' },
  { category: 'anime-movies', provider: 'anixart' },
  { category: 'anime-series', provider: 'yummyanime' },
  { category: 'anime-movies', provider: 'yummyanime' }
];

const CATEGORY_ALLOWED_MEDIA_TYPES = {
  movies: new Set(['movie']),
  series: new Set(['series']),
  cartoons: new Set(['cartoon']),
  'cartoon-series': new Set(['cartoon-series']),
  'anime-movies': new Set(['anime-movie']),
  'anime-series': new Set(['anime-series']),
  shows: new Set(['show']),
  popular: new Set(['movie', 'series', 'cartoon', 'cartoon-series', 'anime-movie', 'anime-series', 'show']),
  new: new Set(['movie', 'series', 'cartoon', 'cartoon-series', 'anime-movie', 'anime-series', 'show'])
};

let initialTimer = null;
let intervalTimer = null;
let sliceCursor = 0;
let isRunningSlice = false;
let daemonStats = {
  running: false,
  slicesProcessed: 0,
  itemsUpserted: 0,
  lastSliceAt: 0,
  lastSlice: null,
  lastError: null
};

function withStrictTimeout(promise, timeoutMs = PROVIDER_TIMEOUT_MS, label = 'provider') {
  let timer = null;
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`CatalogSync timeout (${timeoutMs}ms) for ${label}`));
    }, timeoutMs);

    Promise.resolve(promise)
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function isValidPosterUrl(poster) {
  if (!poster || typeof poster !== 'string') return false;
  const trimmed = poster.trim();
  if (!trimmed) return false;
  if (trimmed.includes('favicon.svg') || trimmed.includes('no-photo') || trimmed.includes('placeholder')) {
    return false;
  }
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/api/media/image-proxy')
  );
}

function normalizeDedupKey(title, mediaType, year) {
  const normT = String(title || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${normT}|${mediaType || 'movie'}|${year || ''}`;
}

export function normalizeAndFilterSyncedItems(rawItems, category, providerName) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return [];

  const allowedTypes = CATEGORY_ALLOWED_MEDIA_TYPES[category] || CATEGORY_ALLOWED_MEDIA_TYPES.popular;
  const currentYear = new Date().getFullYear();
  const seenKeys = new Set();
  const seenIds = new Set();
  const cleanItems = [];

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const rawTitle = String(raw.title || raw.name || '').trim();
    if (!rawTitle) continue;

    if (isTrailerMedia(raw)) continue;

    const poster = String(raw.poster || raw.poster_url || '').trim();
    if (!isValidPosterUrl(poster)) continue;

    const mediaType = normalizeCanonicalMediaType(
      resolveCanonicalMediaType(
        rawTitle,
        raw.link || raw.url || '',
        category,
        raw.genres || '',
        raw
      ),
      'movie'
    );

    if (!allowedTypes.has(mediaType)) continue;

    const isSeriesType = mediaType === 'series' || mediaType === 'anime-series' || mediaType === 'cartoon-series';
    const title = isSeriesType ? (normalizeAnimeFranchiseTitle(rawTitle, true) || rawTitle) : rawTitle;
    const rawOrig = String(raw.original_title || raw.original_name || '').trim();
    const originalTitle = isSeriesType ? (normalizeAnimeFranchiseTitle(rawOrig, true) || rawOrig) : rawOrig;

    const year = resolveCanonicalYear(
      title,
      raw.link || raw.url || '',
      poster,
      raw.release_date || raw.first_air_date || raw.premiere || '',
      raw.year || ''
    ) || String(raw.year || '').trim();

    if (category === 'new') {
      const yrNum = parseInt(year, 10) || 0;
      if (yrNum > 0 && yrNum < currentYear - 1) continue;
    }

    const genres = resolveCanonicalGenres(title, category, raw.description || raw.overview || '', raw.genres || null);
    const source = String(raw.source || providerName || 'catalog').trim();
    const id = String(raw.id || `${source}_${normalizeDedupKey(title, mediaType, year)}`).trim();

    const idKey = `${source}:${id}`;
    const dedupKey = normalizeDedupKey(title, mediaType, year);
    if (seenIds.has(idKey) || seenKeys.has(dedupKey)) continue;
    seenIds.add(idKey);
    seenKeys.add(dedupKey);

    const isSeriesMedia = ['series', 'cartoon-series', 'anime-series', 'show'].includes(mediaType);
    const rating = sanitizeMediaRating(raw.rating ?? raw.vote_average, {
      source,
      isSeries: isSeriesMedia,
      allowExactTen: source !== 'fanfilm4k'
    });

    cleanItems.push({
      ...raw,
      id,
      source,
      category,
      title,
      original_title: originalTitle,
      poster,
      year,
      rating,
      media_type: mediaType,
      genres,
      description: String(raw.description || raw.overview || '').trim(),
      updated_at: Date.now()
    });
  }

  return cleanItems;
}

function buildDefaultProviders() {
  const fetchers = {
    async tmdb(category, page) {
      const mod = await import('./tmdb-service.js');
      if (typeof mod.getTmdbCatalog === 'function') {
        const res = await mod.getTmdbCatalog(category, page);
        return Array.isArray(res) ? res : (res?.items || []);
      }
      if (typeof mod.discoverTmdb === 'function') {
        const res = await mod.discoverTmdb(category, page);
        return Array.isArray(res) ? res : (res?.items || []);
      }
      return [];
    },
    async lift(category, page) {
      const mod = await import('./lift-service.js');
      const tab = category === 'shows' ? 'tvshows' : category;
      const res = await mod.getLiftCatalog({ tab, page, limit: 24 });
      return Array.isArray(res) ? res : (res?.items || []);
    },
    async fanfilm4k(category, page) {
      const mod = await import('./fanfilm-service.js');
      const res = await mod.getFanFilmCatalog(category, page);
      return Array.isArray(res) ? res : (res?.items || []);
    },
    async anilibria(category, page) {
      const mod = await import('./anilibria-service.js');
      const res = await mod.getAniLibriaCatalog(category, page);
      return Array.isArray(res) ? res : (res?.items || []);
    },
    async anixart(category, page) {
      const mod = await import('./anixart-service.js');
      const res = await mod.getAnixartDiscover(category, Math.max(0, page - 1));
      return Array.isArray(res) ? res : (res?.items || []);
    },
    async yummyanime(category, page) {
      const mod = await import('./yummyanime-service.js');
      const res = await mod.getYummyAnimeCatalog(category, page);
      return Array.isArray(res) ? res : (res?.items || []);
    }
  };
  return fetchers;
}

function resolveProviderFn(providers, providerName) {
  if (!providers || typeof providers !== 'object') return null;
  const entry = providers[providerName];
  if (typeof entry === 'function') return entry;
  if (entry && typeof entry.fetchCatalog === 'function') return entry.fetchCatalog;
  if (entry && typeof entry.fetch === 'function') return entry.fetch;
  return null;
}

function computeNextPagePlan(state, now = Date.now()) {
  const lastFreshAt = Number(state?.last_fresh_at ?? state?.lastFreshAt ?? 0);
  const currentFreshPage = Number(state?.freshness_page ?? state?.freshPage ?? 0);
  const currentBackfillPage = Number(state?.backfill_page ?? state?.backfillPage ?? 0);

  const inActiveFreshCycle = currentFreshPage >= 1 && currentFreshPage < FRESHNESS_MAX_PAGE;
  const freshnessDue = !inActiveFreshCycle && (!lastFreshAt || (now - lastFreshAt >= FRESHNESS_INTERVAL_MS));

  if (inActiveFreshCycle || freshnessDue) {
    const pageToFetch = inActiveFreshCycle ? (currentFreshPage + 1) : 1;
    const completesFresh = pageToFetch >= FRESHNESS_MAX_PAGE;
    return {
      mode: 'freshness',
      page: pageToFetch,
      nextFreshPage: completesFresh ? 0 : pageToFetch,
      nextLastFreshAt: completesFresh ? now : lastFreshAt,
      nextBackfillPage: currentBackfillPage
    };
  }

  const nextBackfill = currentBackfillPage >= BACKFILL_MAX_PAGE ? 1 : (currentBackfillPage + 1);
  return {
    mode: 'backfill',
    page: nextBackfill,
    nextFreshPage: 0,
    nextLastFreshAt: lastFreshAt,
    nextBackfillPage: nextBackfill
  };
}

export async function runCatalogSyncSlice({
  db,
  providers,
  category,
  provider,
  logger = console,
  timeoutMs = PROVIDER_TIMEOUT_MS
}) {
  const providerFn = resolveProviderFn(providers, provider);
  if (!providerFn) {
    return { ok: false, skipped: true, reason: 'missing_provider', category, provider, upserted: 0 };
  }

  let syncState = null;
  if (db && typeof db.getCatalogSyncState === 'function') {
    try {
      syncState = await Promise.resolve(db.getCatalogSyncState(category, provider));
    } catch (_) {
      syncState = null;
    }
  }

  const now = Date.now();
  const plan = computeNextPagePlan(syncState, now);

  let rawResult = null;
  try {
    rawResult = await withStrictTimeout(
      providerFn(category, plan.page),
      timeoutMs,
      `${provider}:${category}:p${plan.page}`
    );
  } catch (err) {
    daemonStats.lastError = err.message;
    logger?.warn?.(`[CatalogSyncDaemon] Ошибка провайдера ${provider} (${category} p${plan.page}):`, err.message);
    if (db && typeof db.updateCatalogSyncState === 'function') {
      try {
        await Promise.resolve(db.updateCatalogSyncState(category, provider, {
          category,
          provider,
          last_page: plan.page,
          freshness_page: plan.nextFreshPage,
          backfill_page: plan.nextBackfillPage,
          last_fresh_at: plan.nextLastFreshAt,
          last_synced_at: now,
          last_error: err.message
        }));
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    return { ok: false, category, provider, page: plan.page, mode: plan.mode, upserted: 0, error: err.message };
  }

  const rawItems = Array.isArray(rawResult) ? rawResult : (rawResult?.items || []);
  const cleanItems = normalizeAndFilterSyncedItems(rawItems, category, provider);

  let upserted = 0;
  if (cleanItems.length > 0 && db && typeof db.upsertCatalogItems === 'function') {
    try {
      const res = await Promise.resolve(db.upsertCatalogItems(cleanItems));
      upserted = typeof res === 'number' ? res : (Number(res?.changes || res?.upserted) || cleanItems.length);
    } catch (err) {
      daemonStats.lastError = err.message;
      logger?.warn?.(`[CatalogSyncDaemon] Ошибка записи в БД (${provider}:${category}):`, err.message);
    }
  }

  const effectiveBackfillPage = (plan.mode === 'backfill' && rawItems.length === 0 && plan.page > FRESHNESS_MAX_PAGE)
    ? 0
    : plan.nextBackfillPage;

  if (db && typeof db.updateCatalogSyncState === 'function') {
    try {
      await Promise.resolve(db.updateCatalogSyncState(category, provider, {
        category,
        provider,
        last_page: plan.page,
        freshness_page: plan.nextFreshPage,
        backfill_page: effectiveBackfillPage,
        last_fresh_at: plan.nextLastFreshAt,
        last_synced_at: now,
        items_synced: upserted,
        last_error: null
      }));
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  daemonStats.slicesProcessed += 1;
  daemonStats.itemsUpserted += upserted;
  daemonStats.lastSliceAt = now;
  daemonStats.lastSlice = { category, provider, page: plan.page, mode: plan.mode, upserted };

  return { ok: true, category, provider, page: plan.page, mode: plan.mode, upserted, fetched: rawItems.length };
}

export function stopCatalogSyncDaemon() {
  if (initialTimer) {
    clearTimeout(initialTimer);
    initialTimer = null;
  }
  if (intervalTimer) {
    clearInterval(intervalTimer);
    intervalTimer = null;
  }
  daemonStats.running = false;
}

export function getCatalogSyncDaemonStatus() {
  return { ...daemonStats };
}

function buildActiveSlices(providers) {
  const providerKeys = Object.keys(providers || {});
  if (providerKeys.length === 0) return [];
  const filtered = DEFAULT_SYNC_SLICES.filter(s => providerKeys.includes(s.provider));
  if (filtered.length > 0) return filtered;

  // Если переданы кастомные имена провайдеров (например, в тестах), строим матрицу для них
  const categories = ['movies', 'series', 'cartoons', 'cartoon-series', 'anime-movies', 'anime-series', 'shows', 'new', 'popular'];
  const customSlices = [];
  for (const p of providerKeys) {
    const entry = providers[p];
    const cats = Array.isArray(entry?.categories) && entry.categories.length > 0 ? entry.categories : categories;
    for (const c of cats) {
      customSlices.push({ category: c, provider: p });
    }
  }
  return customSlices;
}

/**
 * Запуск фонового инкрементального демона синхронизации каталога.
 * При isTestRuntime === true возвращает no-op без запуска таймеров.
 */
export function startCatalogSyncDaemon({ db, providers, logger = console, isTestRuntime = false } = {}) {
  if (isTestRuntime) {
    return {
      started: false,
      reason: 'test_runtime',
      stop: () => {},
      getStatus: getCatalogSyncDaemonStatus
    };
  }

  stopCatalogSyncDaemon();

  const resolvedProviders = providers || buildDefaultProviders();
  const slices = buildActiveSlices(resolvedProviders);
  if (slices.length === 0) {
    return {
      started: false,
      reason: 'no_providers',
      stop: () => {},
      getStatus: getCatalogSyncDaemonStatus
    };
  }

  let dbRef = db || null;
  const ensureDb = async () => {
    if (dbRef) return dbRef;
    try {
      dbRef = await import('../db.js');
    } catch (_) {
      dbRef = null;
    }
    return dbRef;
  };

  const runNextSlice = async () => {
    if (isRunningSlice) return { ok: false, skipped: true, reason: 'in_flight' };
    isRunningSlice = true;
    try {
      const targetDb = await ensureDb();
      const slice = slices[sliceCursor % slices.length];
      sliceCursor = (sliceCursor + 1) % slices.length;
      return await runCatalogSyncSlice({
        db: targetDb,
        providers: resolvedProviders,
        category: slice.category,
        provider: slice.provider,
        logger
      });
    } finally {
      isRunningSlice = false;
    }
  };

  daemonStats.running = true;

  initialTimer = setTimeout(() => {
    runNextSlice().catch((err) => {
      logger?.warn?.('[CatalogSyncDaemon] Ошибка первичного тика:', err.message);
    });
  }, INITIAL_BOOT_DELAY_MS);
  if (typeof initialTimer.unref === 'function') initialTimer.unref();

  intervalTimer = setInterval(() => {
    runNextSlice().catch((err) => {
      logger?.warn?.('[CatalogSyncDaemon] Ошибка планового тика:', err.message);
    });
  }, SLICE_INTERVAL_MS);
  if (typeof intervalTimer.unref === 'function') intervalTimer.unref();

  return {
    started: true,
    stop: stopCatalogSyncDaemon,
    runNextSlice,
    getStatus: getCatalogSyncDaemonStatus
  };
}
