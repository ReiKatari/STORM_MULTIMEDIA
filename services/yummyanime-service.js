/**
 * STORM MULTIMEDIA - Сервис интеграции с YummyAnime API (https://api.yani.tv)
 * Быстрый агрегатор без API-ключа с 4 живыми предподписанными балансерами:
 * Alloha, Kodik, CVH, Aksor.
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

const YUMMY_API_BASE = 'https://api.yani.tv';
const YUMMY_TIMEOUT_MS = 3500;
const YUMMY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PLAYER_PRIORITY = ['Alloha', 'Kodik', 'CVH', 'Aksor'];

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
    const l2 = getCache('yummyanime', key);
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
    setCache('yummyanime', key, value, Math.max(300, Math.round(ttlMs / 1000)));
  } catch (_) { /* storm-monolith handled */ void _; }
  return value;
}

async function yummyFetchJson(endpointPath, timeoutMs = YUMMY_TIMEOUT_MS) {
  const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const url = `${YUMMY_API_BASE}${cleanPath}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': YUMMY_UA,
      'Accept': 'application/json',
      'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.7'
    },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`YummyAnime HTTP ${res.status} (${cleanPath})`);
  }
  return await res.json();
}

function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://')) return `https://${trimmed.slice(7)}`;
  return trimmed;
}

function normalizePlayerName(rawPlayer) {
  const s = String(rawPlayer || '').trim();
  const low = s.toLowerCase();
  if (low.includes('alloha')) return 'Alloha';
  if (low.includes('kodik')) return 'Kodik';
  if (low.includes('cvh') || low.includes('cdnvideohub')) return 'CVH';
  if (low.includes('aksor')) return 'Aksor';
  return s.replace(/^плеер\s+/i, '').trim() || 'YummyAnime';
}

function normalizeDubName(rawDub) {
  const s = String(rawDub || '').trim();
  if (!s) return 'Стандарт';
  return s.replace(/^озвучка\s+/i, '').trim() || s;
}

function normalizeForMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatYummyAnimeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const animeId = Number(raw.anime_id || raw.id);
  if (!animeId) return null;

  const rawTitle = String(raw.title || '').trim();
  if (!rawTitle) return null;

  const typeAlias = String(raw.type?.alias || '').toLowerCase();
  const typeName = String(raw.type?.name || '').toLowerCase();
  const isMovie = typeAlias === 'movie' || typeName.includes('фильм');

  const cleanTitle = isMovie ? rawTitle : (normalizeAnimeFranchiseTitle(rawTitle, true) || rawTitle);
  const rawOther = Array.isArray(raw.other_titles) ? String(raw.other_titles[0] || '') : '';
  const cleanOrig = isMovie ? rawOther.trim() : (normalizeAnimeFranchiseTitle(rawOther.trim(), true) || rawOther.trim());

  const posterObj = raw.poster && typeof raw.poster === 'object' ? raw.poster : {};
  const rawPoster = posterObj.fullsize || posterObj.big || posterObj.medium || posterObj.small || '';
  const poster = normalizeUrl(rawPoster) || 'assets/favicon.svg';

  const rawYear = raw.year ? String(raw.year).trim() : '';
  const resolvedYear = resolveCanonicalYear(cleanTitle, '', '', rawYear, rawYear) || rawYear || '';

  const ratingObj = raw.rating && typeof raw.rating === 'object' ? raw.rating : {};
  const rawRating = Number(ratingObj.shikimori_rating || ratingObj.kp_rating || ratingObj.myanimelist_rating || ratingObj.average || 0);
  const rating = rawRating > 0 ? Number(rawRating.toFixed(1)) : 0;

  const genres = resolveCanonicalGenres(cleanTitle, 'anime', raw.description || '', null);
  const mediaType = normalizeCanonicalMediaType(
    isMovie
      ? 'anime-movie'
      : resolveCanonicalMediaType(cleanTitle, '', 'anime-series', genres, { source: 'yummyanime', media_type: 'anime-series' })
  );

  return {
    id: `yummyanime_${animeId}`,
    anime_id: animeId,
    source: 'yummyanime',
    title: cleanTitle,
    raw_release_title: rawTitle,
    original_title: cleanOrig,
    poster,
    year: resolvedYear,
    rating,
    media_type: mediaType,
    category: mediaType === 'anime-movie' ? 'Аниме-фильм' : 'Аниме-сериал',
    quality: '1080p FHD',
    is4K: false,
    is_verified_4k: false,
    genres,
    description: String(raw.description || '').trim(),
    anime_url: raw.anime_url || '',
    remote_ids: raw.remote_ids || null,
    is_ongoing: String(raw.anime_status?.alias || '').toLowerCase() === 'ongoing'
  };
}

/**
 * Поиск аниме в YummyAnime (GET /search?q=...)
 */
export async function searchYummyAnime(query) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];

  const cacheKey = `search_v1_${cleanQuery.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const data = await yummyFetchJson(`/search?q=${encodeURIComponent(cleanQuery)}`, YUMMY_TIMEOUT_MS);
    const list = Array.isArray(data?.response) ? data.response : (Array.isArray(data) ? data : []);
    const items = list.map(formatYummyAnimeItem).filter(Boolean);
    setCached(cacheKey, items, 15 * 60 * 1000);
    return items;
  } catch (err) {
    console.warn(`[YummyAnime] Ошибка поиска "${cleanQuery}":`, err.message);
    return [];
  }
}

/**
 * Каталог аниме YummyAnime для фонового демона синхронизации (GET /anime)
 */
export async function getYummyAnimeCatalog(category = 'popular', page = 1) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limit = 24;
  const offset = (pageNum - 1) * limit;
  const cacheKey = `catalog_v1_${category}_p${pageNum}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  if (category === 'anime-movies') {
    params.set('types', 'movie');
  } else if (category === 'anime-series') {
    params.set('types', 'tv');
  }
  if (category === 'new') {
    params.set('sort', 'year');
  }

  try {
    const data = await yummyFetchJson(`/anime?${params.toString()}`, YUMMY_TIMEOUT_MS);
    const list = Array.isArray(data?.response) ? data.response : (Array.isArray(data) ? data : []);
    const items = list.map(formatYummyAnimeItem).filter(Boolean);
    const result = { page: pageNum, category, total_pages: null, items };
    setCached(cacheKey, result, 15 * 60 * 1000);
    return result;
  } catch (err) {
    console.warn(`[YummyAnime] Ошибка каталога (${category} p${pageNum}):`, err.message);
    return { page: pageNum, category, total_pages: null, items: [] };
  }
}

function selectBestYummyMatch(candidates, title, originalTitle = '', year = '') {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const normTarget = normalizeForMatch(title);
  const normOrig = normalizeForMatch(originalTitle);
  const targetYear = parseInt(year, 10) || 0;

  let best = null;
  let bestScore = -999;

  for (const cand of candidates) {
    if (!cand || !cand.anime_id) continue;
    const rawCandTitle = cand.raw_release_title || cand.title || '';
    if (isSubtitledSequelMismatch(title, rawCandTitle, originalTitle, cand.original_title)) {
      continue;
    }

    const cNorm = normalizeForMatch(cand.title);
    const cRawNorm = normalizeForMatch(rawCandTitle);
    const cOrigNorm = normalizeForMatch(cand.original_title);

    let score = 0;
    if (normTarget && (cNorm === normTarget || cRawNorm === normTarget)) {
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

    const candYear = parseInt(cand.year, 10) || 0;
    if (targetYear && candYear) {
      const diff = Math.abs(targetYear - candYear);
      if (diff === 0) score += 35;
      else if (diff === 1) score += 15;
      else score -= 25;
    }

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return bestScore >= 40 ? best : null;
}

/**
 * Получение видеопотоков YummyAnime по названию (GET /anime/:id/videos)
 * Группирует потоки по (player, dub) и возвращает нормализованные плееры Alloha / Kodik / CVH / Aksor.
 */
export async function getYummyAnimeStreams(title, originalTitle = '', year = '') {
  const cleanTitle = String(title || '').trim();
  const cleanOrig = String(originalTitle || '').trim();
  const cleanYear = String(year || '').trim();
  if (!cleanTitle && !cleanOrig) return null;

  const cacheKey = `streams_v1_${cleanTitle.toLowerCase()}_${cleanOrig.toLowerCase()}_${cleanYear}`;
  const cached = getCached(cacheKey);
  if (cached !== null) return cached || null;

  try {
    let candidates = [];
    if (cleanTitle) {
      candidates = await searchYummyAnime(cleanTitle);
    }
    let best = selectBestYummyMatch(candidates, cleanTitle, cleanOrig, cleanYear);

    if (!best && cleanOrig && cleanOrig.toLowerCase() !== cleanTitle.toLowerCase()) {
      const origCandidates = await searchYummyAnime(cleanOrig);
      best = selectBestYummyMatch(origCandidates, cleanTitle || cleanOrig, cleanOrig, cleanYear);
    }

    if (!best) {
      setL1(cacheKey, false, 5 * 60 * 1000);
      return null;
    }

    const videosRes = await yummyFetchJson(`/anime/${best.anime_id}/videos`, YUMMY_TIMEOUT_MS);
    const rawVideos = Array.isArray(videosRes?.response) ? videosRes.response : (Array.isArray(videosRes) ? videosRes : []);
    if (!rawVideos.length) {
      setL1(cacheKey, false, 5 * 60 * 1000);
      return null;
    }

    const groupMap = new Map();
    for (const vid of rawVideos) {
      if (!vid || typeof vid !== 'object') continue;
      const iframeUrl = normalizeUrl(vid.iframe_url || vid.url || '');
      if (!iframeUrl) continue;

      const player = normalizePlayerName(vid.data?.player || vid.player || '');
      const dub = normalizeDubName(vid.data?.dubbing || vid.dubbing || '');
      const rawNum = String(vid.number ?? '').trim();
      const parsedEp = parseFloat(rawNum.replace(',', '.'));
      const episodeNum = Number.isFinite(parsedEp) && parsedEp > 0 ? parsedEp : 1;

      const groupKey = `${player}::${dub}`;
      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          player,
          dub,
          episodesByNum: new Map()
        });
      }

      const group = groupMap.get(groupKey);
      const prev = group.episodesByNum.get(episodeNum);
      const curDate = Number(vid.date || 0);
      const curVidId = Number(vid.video_id || 0);
      if (!prev || curDate > prev._date || (curDate === prev._date && curVidId > prev._vidId)) {
        group.episodesByNum.set(episodeNum, {
          episode: episodeNum,
          iframe_url: iframeUrl,
          duration: Number(vid.duration || 0) || null,
          skips: vid.skips && typeof vid.skips === 'object' ? vid.skips : null,
          _date: curDate,
          _vidId: curVidId
        });
      }
    }

    const groups = [];
    for (const g of groupMap.values()) {
      const episodes = Array.from(g.episodesByNum.values())
        .sort((a, b) => a.episode - b.episode)
        .map(({ episode, iframe_url, duration, skips }) => ({
          episode,
          iframe_url,
          ...(duration ? { duration } : {}),
          ...(skips ? { skips } : {})
        }));
      if (episodes.length > 0) {
        groups.push({
          player: g.player,
          dub: g.dub,
          episodes_count: episodes.length,
          episodes
        });
      }
    }

    if (groups.length === 0) {
      setL1(cacheKey, false, 5 * 60 * 1000);
      return null;
    }

    const playerRank = (p) => {
      const idx = PLAYER_PRIORITY.indexOf(p);
      return idx >= 0 ? idx : PLAYER_PRIORITY.length;
    };

    groups.sort((a, b) => {
      const pr = playerRank(a.player) - playerRank(b.player);
      if (pr !== 0) return pr;
      return b.episodes_count - a.episodes_count;
    });

    // Формируем чистые нормализованные записи по каждому плееру (Alloha / Kodik / CVH / Aksor)
    const byPlayer = new Map();
    for (const grp of groups) {
      if (!byPlayer.has(grp.player)) {
        byPlayer.set(grp.player, []);
      }
      byPlayer.get(grp.player).push({
        dub: grp.dub,
        episodes_count: grp.episodes_count,
        episodes: grp.episodes
      });
    }

    const players = Array.from(byPlayer.entries())
      .sort((a, b) => playerRank(a[0]) - playerRank(b[0]))
      .map(([playerName, dubs]) => {
        const bestDub = dubs[0];
        const firstEp = bestDub?.episodes?.[0] || null;
        return {
          id: `yummyanime_${playerName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          player: playerName,
          name: `YummyAnime (${playerName})`,
          type: 'iframe',
          quality: '1080p FHD',
          badge: `YUMMY ${playerName.toUpperCase()}`,
          status: 'working',
          status_label: 'Онлайн',
          default_dub: bestDub?.dub || 'Стандарт',
          url: firstEp?.iframe_url || '',
          episodes_count: bestDub?.episodes_count || 0,
          episodes: bestDub?.episodes || [],
          dubs
        };
      });

    const result = {
      anime_id: best.anime_id,
      title: best.title,
      original_title: best.original_title || '',
      year: best.year || '',
      players,
      groups
    };

    return setCached(cacheKey, result, 20 * 60 * 1000);
  } catch (err) {
    console.warn(`[YummyAnime] Ошибка получения потоков для "${cleanTitle}":`, err.message);
    return null;
  }
}
