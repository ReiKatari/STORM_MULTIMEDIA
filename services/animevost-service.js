/**
 * STORM MULTIMEDIA - Сервис интеграции с AnimeVost API (https://api.animetop.info/v1)
 * Прямые российские CDN MP4-потоки без рекламы + точные таймкоды пропуска опенинга и эндинга.
 */

import { getCache, setCache } from '../db.js';
import {
  resolveCanonicalYear,
  resolveCanonicalGenres,
  resolveCanonicalMediaType,
  normalizeAnimeFranchiseTitle,
  isSubtitledSequelMismatch
} from './canonical-media-intel.js';
import { normalizeCanonicalMediaType } from './quality-intel.js';

const ANIMEVOST_API_BASE = 'https://api.animetop.info/v1';
const ANIMEVOST_TIMEOUT_MS = 3500;
const ANIMEVOST_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Быстрый L1 TTL-кэш в памяти
const l1Cache = new Map();
const L1_MAX_ENTRIES = 500;

function getL1(key) {
  const entry = l1Cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    l1Cache.delete(key);
    return null;
  }
  return entry.value;
}

function setL1(key, value, ttlMs = 15 * 60 * 1000) {
  if (l1Cache.size >= L1_MAX_ENTRIES) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey) l1Cache.delete(oldestKey);
  }
  l1Cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

function getCached(key) {
  const mem = getL1(key);
  if (mem !== null) return mem;
  try {
    const l2 = getCache('animevost', key);
    if (l2 !== null && l2 !== undefined) {
      setL1(key, l2, 10 * 60 * 1000);
      return l2;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return null;
}

function setCached(key, value, ttlMs = 15 * 60 * 1000) {
  setL1(key, value, ttlMs);
  try {
    setCache('animevost', key, value, Math.max(300, Math.round(ttlMs / 1000)));
  } catch (_) { /* storm-monolith handled */ void _; }
  return value;
}

function normalizeMediaUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://')) return `https://${trimmed.slice(7)}`;
  return trimmed;
}

function normalizeForMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAnimeVostTitle(rawTitle) {
  const stripped = String(rawTitle || '')
    .replace(/\s*\[[^\]]*\]\s*$/g, '')
    .trim();
  const slashIdx = stripped.indexOf(' / ');
  if (slashIdx > 0) {
    return {
      ruTitle: stripped.slice(0, slashIdx).trim(),
      origTitle: stripped.slice(slashIdx + 3).trim()
    };
  }
  return {
    ruTitle: stripped,
    origTitle: ''
  };
}

function parseEpisodeNumber(rawName, fallbackIdx) {
  const s = String(rawName || '').trim();
  const m = s.match(/(\d+(?:[.,]\d+)?)/);
  if (m) {
    const n = parseFloat(m[1].replace(',', '.'));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallbackIdx + 1;
}

function formatAnimeVostItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const rawTitle = String(raw.title || '').trim();
  if (!rawTitle) return null;

  const { ruTitle, origTitle } = parseAnimeVostTitle(rawTitle);
  const typeLower = String(raw.type || '').toLowerCase();
  const isMovie = typeLower.includes('фильм') || typeLower.includes('полнометраж');

  const cleanTitle = isMovie ? ruTitle : (normalizeAnimeFranchiseTitle(ruTitle, true) || ruTitle);
  const cleanOrig = isMovie ? origTitle : (normalizeAnimeFranchiseTitle(origTitle, true) || origTitle);
  const rawYear = raw.year ? String(raw.year).trim() : '';
  const resolvedYear = resolveCanonicalYear(cleanTitle, '', '', rawYear, rawYear) || rawYear || '';

  const votes = Number(raw.votes || 0);
  const rawRating = Number(raw.rating || 0);
  const computedRating = votes > 0 && rawRating > 0
    ? Number(Math.min(10, Math.max(1, (rawRating / votes) * 2)).toFixed(1))
    : 0;

  const rawGenres = typeof raw.genre === 'string'
    ? raw.genre.split(',').map(g => g.trim()).filter(Boolean)
    : [];
  const genres = resolveCanonicalGenres(cleanTitle, 'anime', raw.description || '', rawGenres);
  const mediaType = normalizeCanonicalMediaType(
    isMovie
      ? 'anime-movie'
      : resolveCanonicalMediaType(cleanTitle, '', 'anime-series', genres, { source: 'animevost', media_type: 'anime-series' })
  );

  return {
    id: String(raw.id),
    animevost_id: String(raw.id),
    source: 'animevost',
    title: cleanTitle,
    raw_title: rawTitle,
    original_title: cleanOrig,
    poster: normalizeMediaUrl(raw.urlImagePreview || '') || 'assets/favicon.svg',
    year: resolvedYear,
    rating: computedRating,
    media_type: mediaType,
    category: mediaType === 'anime-movie' ? 'Аниме-фильм' : 'Аниме-сериал',
    quality: '720p HD',
    is4K: false,
    is_verified_4k: false,
    genres,
    description: String(raw.description || '').trim()
  };
}

async function animeVostPost(endpointPath, paramsObj, timeoutMs = ANIMEVOST_TIMEOUT_MS) {
  const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const body = new URLSearchParams(paramsObj).toString();
  const res = await fetch(`${ANIMEVOST_API_BASE}${cleanPath}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': ANIMEVOST_UA,
      'Accept': 'application/json'
    },
    body,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`AnimeVost HTTP ${res.status} (${cleanPath})`);
  }
  return await res.json();
}

/**
 * Поиск аниме в AnimeVost (POST /v1/search, form-urlencoded name=...)
 */
export async function searchAnimeVost(query) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];

  const cacheKey = `search_v1_${cleanQuery.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const data = await animeVostPost('/search', { name: cleanQuery }, ANIMEVOST_TIMEOUT_MS);
    const list = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
    const items = list.map(formatAnimeVostItem).filter(Boolean);
    setCached(cacheKey, items, 15 * 60 * 1000);
    return items;
  } catch (err) {
    console.warn(`[AnimeVost] Ошибка поиска "${cleanQuery}":`, err.message);
    return [];
  }
}

function selectBestAnimeVostMatch(candidates, title, originalTitle = '') {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const normTarget = normalizeForMatch(title);
  const normOrig = normalizeForMatch(originalTitle);

  let best = null;
  let bestScore = -999;

  for (const cand of candidates) {
    if (!cand || !cand.id) continue;
    const { ruTitle, origTitle } = parseAnimeVostTitle(cand.raw_title || cand.title);
    if (isSubtitledSequelMismatch(title, ruTitle, originalTitle, origTitle)) {
      continue;
    }

    const cNorm = normalizeForMatch(cand.title);
    const cRuNorm = normalizeForMatch(ruTitle);
    const cOrigNorm = normalizeForMatch(cand.original_title || origTitle);

    let score = 0;
    if (normTarget && (cNorm === normTarget || cRuNorm === normTarget)) {
      score += 120;
    } else if (normOrig && cOrigNorm && cOrigNorm === normOrig) {
      score += 120;
    } else if (normTarget && (cNorm.startsWith(normTarget + ' ') || normTarget.startsWith(cNorm + ' '))) {
      score += 80;
    } else if (normTarget && cNorm.includes(normTarget)) {
      score += 55;
    } else if (normOrig && cOrigNorm && (cOrigNorm.includes(normOrig) || normOrig.includes(cOrigNorm))) {
      score += 55;
    } else {
      const targetWords = normTarget.split(' ').filter(w => w.length >= 3);
      if (targetWords.length > 0) {
        const candSet = new Set(cNorm.split(' '));
        const hits = targetWords.filter(w => candSet.has(w)).length;
        if (hits === targetWords.length) score += 70;
        else if (hits > 0) score += Math.round((hits / targetWords.length) * 40);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return bestScore >= 40 ? best : null;
}

/**
 * Получение плейлиста прямых MP4-потоков и таймкодов OP/ED из AnimeVost (POST /v1/playlist)
 */
export async function getAnimeVostStreams(title, originalTitle = '') {
  const cleanTitle = String(title || '').trim();
  const cleanOrig = String(originalTitle || '').trim();
  if (!cleanTitle && !cleanOrig) return null;

  const cacheKey = `streams_v1_${cleanTitle.toLowerCase()}_${cleanOrig.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== null) return cached || null;

  try {
    let candidates = [];
    if (cleanTitle) {
      candidates = await searchAnimeVost(cleanTitle);
    }
    let best = selectBestAnimeVostMatch(candidates, cleanTitle, cleanOrig);

    if (!best && cleanOrig && cleanOrig.toLowerCase() !== cleanTitle.toLowerCase()) {
      const origCandidates = await searchAnimeVost(cleanOrig);
      best = selectBestAnimeVostMatch(origCandidates, cleanTitle || cleanOrig, cleanOrig);
    }

    if (!best) {
      setL1(cacheKey, false, 5 * 60 * 1000);
      return null;
    }

    const playlistRaw = await animeVostPost('/playlist', { id: String(best.id) }, ANIMEVOST_TIMEOUT_MS);
    const rawList = Array.isArray(playlistRaw)
      ? playlistRaw
      : (Array.isArray(playlistRaw?.data) ? playlistRaw.data : []);
    if (!rawList.length) {
      setL1(cacheKey, false, 5 * 60 * 1000);
      return null;
    }

    const episodes = rawList
      .map((ep, idx) => {
        if (!ep || typeof ep !== 'object') return null;
        const hdUrl = normalizeMediaUrl(ep.hd || '');
        const sdUrl = normalizeMediaUrl(ep.std || ep.sd || '');
        if (!hdUrl && !sdUrl) return null;

        const epNum = parseEpisodeNumber(ep.name, idx);
        const opening = ep.markers && typeof ep.markers === 'object' ? ep.markers.opening : null;
        const ending = ep.markers && typeof ep.markers === 'object' ? ep.markers.ending : null;

        const skipStart = opening && Number.isFinite(Number(opening.start)) ? Number(opening.start) : null;
        const skipEnd = opening && Number.isFinite(Number(opening.end)) ? Number(opening.end) : null;
        const endingStart = ending && Number.isFinite(Number(ending.start)) ? Number(ending.start) : null;
        const endingEnd = ending && Number.isFinite(Number(ending.end)) ? Number(ending.end) : null;

        return {
          episode: epNum,
          name: String(ep.name || `${epNum} серия`).trim(),
          hd_url: hdUrl || sdUrl,
          sd_url: sdUrl || hdUrl,
          skip_start: skipStart,
          skip_end: skipEnd,
          ending_start: endingStart,
          ending_end: endingEnd,
          preview: normalizeMediaUrl(ep.preview || '')
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.episode - b.episode);

    if (episodes.length === 0) {
      setL1(cacheKey, false, 5 * 60 * 1000);
      return null;
    }

    const result = {
      id: String(best.id),
      title: best.title,
      original_title: best.original_title || '',
      year: best.year || '',
      episodes
    };

    return setCached(cacheKey, result, 20 * 60 * 1000);
  } catch (err) {
    console.warn(`[AnimeVost] Ошибка получения плейлиста для "${cleanTitle}":`, err.message);
    return null;
  }
}
