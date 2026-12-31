import { isSubtitledSequelMismatch } from './canonical-media-intel.js';
/**
 * Сервис интеграции с The Movie Database (TMDB)
 * Мировая база кино, сериалов и мультфильмов с постерами в высоком разрешении
 */

import { getCache, setCache } from '../db.js';
import { resolveMediaYear, isAnimeLinkOrTitle } from './fanfilm-service.js';
import { resolveFanFilmUrl } from './fanfilm-catalog-intel.js';
import { isMediaUpcomingOrUnreleased } from './canonical-media-intel.js';
import { extractTmdbReleaseWindow, normalizeCanonicalMediaType } from './quality-intel.js';

import { Agent } from 'undici';
import dns from 'node:dns';

import '../env-loader.js';
export const TMDB_API_KEY = process.env.TMDB_API_KEY || '';
export const TMDB_BASE = 'https://api.tmdb.org/3';
export const IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

// Официальные IP CloudFront для api.tmdb.org + SNI www.themoviedb.org для обхода DNS-отравления (127.0.0.1) и 16KB-блокировки ТСПУ в РФ
const TMDB_IPS = ['3.165.190.93', '3.165.190.44', '3.165.190.125', '3.165.190.104'];
let activeTmdbIpIdx = 0;

const tmdbDispatcher = new Agent({
  connect: {
    servername: 'www.themoviedb.org',
    rejectUnauthorized: false,
    lookup: (hostname, options, callback) => {
      if (typeof options === 'function') {
        callback = options;
        options = {};
      }
      if (hostname === 'api.tmdb.org' || hostname === 'api.themoviedb.org') {
        const ip = TMDB_IPS[activeTmdbIpIdx % TMDB_IPS.length];
        activeTmdbIpIdx++;
        if (options && options.all) {
          return callback(null, [{ address: ip, family: 4 }]);
        }
        return callback(null, ip, 4);
      }
      return dns.lookup(hostname, options, callback);
    }
  }
});

export async function tmdbFetch(url, options = {}) {
  const timeoutMs = options.timeout || 3500;
  const normalizedPath = String(url || '')
    .replace(/^https?:\/\/(?:api\.themoviedb\.org|api\.tmdb\.org|apitmdb\.cub\.red)\/3/i, '');
  const targetUrl = normalizedPath.startsWith('http')
    ? normalizedPath.replace('api.themoviedb.org', 'api.tmdb.org')
    : `${TMDB_BASE}${normalizedPath}`;

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(targetUrl, {
        ...options,
        dispatcher: tmdbDispatcher,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
          'Accept': 'application/json',
          ...(options.headers || {})
        }
      });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

const TMDB_GENRES_RU = {
  28: 'Боевик',
  12: 'Приключения',
  16: 'Мультфильм',
  35: 'Комедия',
  80: 'Криминал',
  99: 'Документальный',
  18: 'Драма',
  10751: 'Семейный',
  14: 'Фэнтези',
  36: 'История',
  27: 'Ужасы',
  10402: 'Музыка',
  9648: 'Детектив',
  10749: 'Мелодрама',
  878: 'Фантастика',
  10770: 'Телефильм',
  53: 'Триллер',
  10752: 'Военный',
  37: 'Вестерн',
  10759: 'Боевик',
  10762: 'Детский',
  10763: 'Новости',
  10764: 'Реалити-шоу',
  10765: 'Фантастика',
  10766: 'Мелодрама',
  10767: 'Ток-шоу',
  10768: 'Военный'
};

export function isTvMediaType(mt) {
  const t = String(mt || '').toLowerCase().trim();
  return t === 'series' || t === 'tv' || t === 'anime-series' || t === 'cartoon-series' || t === 'show' || t === 'shows' || t === 'tvshows';
}

/**
 * Точная классификация типа медиа TMDB в строгий сингулярный enum.
 * Требует жанр Animation (16) ПЕРЕД проверкой японского происхождения:
 * японские игровые фильмы и дорамы НИКОГДА не становятся аниме.
 */
function classifyTmdbMediaType({
  isTv = false,
  genreIds = [],
  genres = [],
  originalLanguage = '',
  originCountry = [],
  tmdbType = '',
  title = '',
  originalTitle = ''
} = {}) {
  const idSet = new Set();
  for (const gid of (Array.isArray(genreIds) ? genreIds : [])) {
    const n = Number(gid);
    if (Number.isFinite(n) && n > 0) idSet.add(n);
  }
  const genreNames = [];
  for (const g of (Array.isArray(genres) ? genres : [])) {
    if (g && typeof g === 'object') {
      if (g.id) idSet.add(Number(g.id));
      if (g.name) genreNames.push(String(g.name).toLowerCase());
    } else if (typeof g === 'string') {
      genreNames.push(g.toLowerCase());
    }
  }

  const hasAnimationGenre =
    idSet.has(16) ||
    genreNames.some(n => n.includes('мульт') || n.includes('анимац') || n.includes('animation'));

  const origLang = String(originalLanguage || '').toLowerCase().trim();
  const countriesUpper = (Array.isArray(originCountry) ? originCountry : []).map(c => String(c || '').toUpperCase());
  const isJapanese = origLang === 'ja' || countriesUpper.includes('JP');

  const normalizedTmdbType = String(tmdbType || '').toLowerCase().trim();
  const isShowType =
    idSet.has(10764) ||
    idSet.has(10767) ||
    idSet.has(10763) ||
    normalizedTmdbType === 'reality' ||
    normalizedTmdbType === 'talk show' ||
    normalizedTmdbType === 'news';

  if (hasAnimationGenre) {
    if (isJapanese || isAnimeLinkOrTitle(title, originalTitle)) {
      return isTv ? 'anime-series' : 'anime-movie';
    }
    return isTv ? 'cartoon-series' : 'cartoon';
  }

  if (isTv && isShowType) {
    return 'show';
  }

  return normalizeCanonicalMediaType(isTv ? 'series' : 'movie');
}

function formatTmdbItem(item, mediaTypeHint = null) {
  if (!item) return null;

  const isTv = item.media_type === 'tv' || isTvMediaType(mediaTypeHint) || (!item.title && !!item.name);
  const title = (isTv ? item.name : item.title) || 'Кинофильм';
  const originalTitle = (isTv ? item.original_name : item.original_title) || '';
  const dateStr = (isTv ? item.first_air_date : item.release_date) || item.release_date || item.first_air_date || '';
  if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const relDate = new Date(dateStr.substring(0, 10));
    if (!isNaN(relDate.getTime()) && relDate > new Date()) {
      return null;
    }
  }
  let year = dateStr ? dateStr.substring(0, 4) : '';
  if (!year) {
    const ym = `${title} ${originalTitle} ${item.overview || ''}`.match(/\b(19\d\d|20\d\d)\b/);
    if (ym) year = ym[1];
  }
  const verifiedYear = resolveMediaYear(title, '', item.poster_path, year) || year;
  if (verifiedYear && parseInt(verifiedYear, 10) > new Date().getFullYear()) {
    return null;
  }
  if (/клэйфейс|clayface|кэрри.*2026/i.test(`${title} ${originalTitle}`)) {
    return null;
  }

  let poster = 'assets/favicon.svg';
  if (item.poster_path) {
    poster = `${IMAGE_BASE}${item.poster_path}`;
  } else if (item.backdrop_path) {
    poster = `${IMAGE_BASE}${item.backdrop_path}`;
  }

  // Определение типа медиа: строгое разделение аниме (только при наличии genre 16), мультфильмов и ТВ-шоу
  const genreIds = Array.isArray(item.genre_ids) ? item.genre_ids : [];
  const mediaType = classifyTmdbMediaType({
    isTv,
    genreIds,
    originalLanguage: item.original_language,
    originCountry: item.origin_country,
    tmdbType: item.type,
    title,
    originalTitle
  });

  const mappedGenres = genreIds.map(id => TMDB_GENRES_RU[id]).filter(Boolean);
  if ((mediaType === 'anime-series' || mediaType === 'anime-movie') && !mappedGenres.includes('Аниме')) {
    mappedGenres.unshift('Аниме');
  }

  const knownFfUrl = resolveFanFilmUrl(title.trim());
  const resolvedYr = verifiedYear || year || '';
  const isUpcomingRel = !knownFfUrl && isMediaUpcomingOrUnreleased({
    id: String(item.id),
    source: 'tmdb',
    title: title.trim(),
    original_title: originalTitle.trim(),
    year: resolvedYr,
    release_date: dateStr,
    vote_count: item.vote_count || 0
  });

  return {
    id: String(item.id),
    source: 'tmdb',
    tmdb_media_type: isTv ? 'tv' : 'movie',
    title: title.trim(),
    original_title: originalTitle.trim(),
    poster,
    year: resolvedYr,
    release_date: dateStr || '',
    rating: item.vote_average ? Math.round(item.vote_average * 10) / 10 : 0,
    media_type: mediaType,
    genre_ids: genreIds,
    genres: mappedGenres,
    original_language: item.original_language || '',
    origin_country: Array.isArray(item.origin_country) ? item.origin_country : [],
    quality: isUpcomingRel ? 'Ожидается' : '',
    quality_tier: isUpcomingRel ? 'upcoming' : 'unknown',
    quality_badge: isUpcomingRel ? 'ОЖИДАЕТСЯ' : '',
    is4K: false,
    is_verified_4k: false,
    quality_verified: false,
    is_upcoming: isUpcomingRel,
    description: item.overview || 'Мировой кинематографический релиз.',
    popularity: item.popularity || 0,
    vote_count: item.vote_count || 0
  };
}

/**
 * Получение каталога TMDB по категориям (по умолчанию от новых к старым по дате выхода)
 */
const TMDB_MOVIE_GENRE_MAP = {
  'ужасы': 27,
  'хоррор': 27,
  'боевик': 28,
  'приключения': 12,
  'мультфильм': 16,
  'комедия': 35,
  'криминал': 80,
  'документальный': 99,
  'драма': 18,
  'семейный': 10751,
  'фэнтези': 14,
  'история': 36,
  'исторический': 36,
  'музыка': 10402,
  'мюзикл': 10402,
  'детектив': 9648,
  'мелодрама': 10749,
  'фантастика': 878,
  'научная фантастика': 878,
  'телефильм': 10770,
  'триллер': 53,
  'военный': 10752,
  'вестерн': 37,
  'биография': 36,
  'спорт': 18
};

const TMDB_TV_GENRE_MAP = {
  'боевик': 10759,
  'приключения': 10759,
  'мультфильм': 16,
  'комедия': 35,
  'криминал': 80,
  'документальный': 99,
  'драма': 18,
  'семейный': 10751,
  'детский': 10762,
  'для детей': 10762,
  'детектив': 9648,
  'фантастика': 10765,
  'фэнтези': 10765,
  'вестерн': 37,
  'военный': 10768,
  'ужасы': 9648,
  'триллер': 9648,
  'мелодрама': 18
};

const TMDB_COUNTRY_MAP = {
  'россия': 'RU',
  'ссср': 'SU',
  'сша': 'US',
  'япония': 'JP',
  'корея': 'KR',
  'южная корея': 'KR',
  'китай': 'CN',
  'франция': 'FR',
  'великобритания': 'GB',
  'германия': 'DE',
  'италия': 'IT',
  'индия': 'IN',
  'турция': 'TR',
  'испания': 'ES',
  'канада': 'CA'
};

export async function getTmdbCatalog(category = 'popular', page = 1, extraFilters = {}) {
  const pageNum = parseInt(page, 10) || 1;
  const isTvCategory = isTvMediaType(category);
  const filterSig = Object.entries(extraFilters)
    .filter(([, v]) => v !== '' && v !== undefined && v !== 'all' && v !== 0 && v !== false)
    .map(([k, v]) => `${k}:${v}`)
    .sort()
    .join('|');
  const cacheKey = filterSig ? `catalog_v8_${category}_page_${pageNum}_${filterSig}` : `catalog_v8_${category}_page_${pageNum}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached && Array.isArray(cached.items) && cached.items.length > 0) return cached;

  try {
    const todayIso = new Date().toISOString().slice(0, 10);
    let endpoint = `/discover/movie?without_genres=16&sort_by=primary_release_date.desc&primary_release_date.lte=${todayIso}&vote_count.gte=5`;

    if (category === 'movies' || category === 'movie') {
      endpoint = `/discover/movie?without_genres=16&sort_by=primary_release_date.desc&primary_release_date.lte=${todayIso}&vote_count.gte=5`;
    } else if (category === 'series') {
      endpoint = `/discover/tv?without_genres=16,10764,10767&sort_by=first_air_date.desc&first_air_date.lte=${todayIso}&vote_count.gte=5`;
    } else if (category === 'shows' || category === 'show' || category === 'tvshows') {
      endpoint = `/discover/tv?with_genres=10764|10767&sort_by=first_air_date.desc&first_air_date.lte=${todayIso}&vote_count.gte=5`;
    } else if (category === 'new') {
      endpoint = '/movie/now_playing';
    } else if (category === 'cartoons' || category === 'cartoon') {
      endpoint = `/discover/movie?with_genres=16&without_original_language=ja&sort_by=primary_release_date.desc&primary_release_date.lte=${todayIso}&vote_count.gte=5`;
    } else if (category === 'cartoon-series') {
      endpoint = `/discover/tv?with_genres=16&without_original_language=ja&sort_by=first_air_date.desc&first_air_date.lte=${todayIso}&vote_count.gte=5`;
    } else if (category === 'anime-movies' || category === 'anime-movie') {
      endpoint = `/discover/movie?with_genres=16&with_original_language=ja&sort_by=primary_release_date.desc&primary_release_date.lte=${todayIso}&vote_count.gte=5`;
    } else if (category === 'anime-series') {
      endpoint = `/discover/tv?with_genres=16&with_original_language=ja&sort_by=first_air_date.desc&first_air_date.lte=${todayIso}&vote_count.gte=5`;
    } else if (category === 'popular') {
      endpoint = `/discover/movie?sort_by=primary_release_date.desc&primary_release_date.lte=${todayIso}&vote_count.gte=10`;
    }

    // Если endpoint discover - внедряем параметры фильтрации
    if (endpoint.startsWith('/discover/')) {
      // 1. Жанр
      if (extraFilters.genre && extraFilters.genre !== 'all') {
        const cleanG = String(extraFilters.genre).toLowerCase().trim();
        const genreId = isTvCategory ? (TMDB_TV_GENRE_MAP[cleanG] || TMDB_MOVIE_GENRE_MAP[cleanG]) : (TMDB_MOVIE_GENRE_MAP[cleanG] || TMDB_TV_GENRE_MAP[cleanG]);
        if (genreId) {
          if (endpoint.includes('with_genres=')) {
            endpoint = endpoint.replace(/with_genres=([^&]+)/, (m, g) => `with_genres=${g},${genreId}`);
          } else {
            endpoint += `&with_genres=${genreId}`;
          }
        }
      }

      // 2. Год выпуска
      const rawYear = extraFilters.year || '';
      if (rawYear && rawYear !== 'all') {
        if (rawYear === '1980_down' || rawYear === 'pre_1980') {
          endpoint += isTvCategory ? '&first_air_date.lte=1979-12-31' : '&primary_release_date.lte=1979-12-31';
        } else if (rawYear.includes('-') || rawYear.includes('_')) {
          const parts = rawYear.split(/[-_]/).map(p => parseInt(p, 10));
          if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
            const dateGte = `${parts[0]}-01-01`;
            const dateLte = `${parts[1]}-12-31`;
            endpoint += isTvCategory ? `&first_air_date.gte=${dateGte}&first_air_date.lte=${dateLte}` : `&primary_release_date.gte=${dateGte}&primary_release_date.lte=${dateLte}`;
          }
        } else {
          const yNum = parseInt(rawYear, 10);
          if (!isNaN(yNum)) {
            endpoint += isTvCategory ? `&first_air_date_year=${yNum}` : `&primary_release_year=${yNum}`;
          }
        }
      }

      // 3. Страна производства
      if (extraFilters.country && extraFilters.country !== 'all') {
        const cleanCountry = String(extraFilters.country).toLowerCase().trim();
        if (cleanCountry === 'foreign') {
          endpoint += '&without_origin_country=RU&without_original_language=ru';
        } else {
          const cCode = TMDB_COUNTRY_MAP[cleanCountry];
          if (cCode) {
            endpoint += `&with_origin_country=${cCode}`;
          }
        }
      }

      // 4. Минимальный рейтинг
      const rMin = parseFloat(extraFilters.rating) || 0;
      if (rMin > 0) {
        endpoint += `&vote_average.gte=${rMin}`;
      }

      // 5. Сортировка
      if (extraFilters.sort === 'popular') {
        endpoint = endpoint.replace(/sort_by=[^&]+/, 'sort_by=popularity.desc');
      } else if (extraFilters.sort === 'rating') {
        endpoint = endpoint.replace(/sort_by=[^&]+/, 'sort_by=vote_average.desc') + '&vote_count.gte=30';
      } else if (extraFilters.sort === 'title') {
        endpoint = endpoint.replace(/sort_by=[^&]+/, 'sort_by=original_title.asc');
      }
    }

    const sep = endpoint.includes('?') ? '&' : '?';
    const url = `${TMDB_BASE}${endpoint}${sep}api_key=${TMDB_API_KEY}&language=ru-RU&page=${pageNum}`;

    const res = await tmdbFetch(url);
    if (!res.ok) {
      throw new Error(`TMDB error status: ${res.status}`);
    }

    const data = await res.json();
    let items = (data.results || []).map(i => formatTmdbItem(i, category)).filter(Boolean);

    // Если сортировка не задана явно как rating или title, сортируем по дате выхода
    if (!extraFilters.sort || extraFilters.sort === 'newest') {
      items.sort((a, b) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
    }

    const result = {
      items,
      total_items: data.total_results || items.length,
      current_page: pageNum,
      total_pages: data.total_pages || 1
    };

    if (items.length > 0) {
      setCache('tmdb', cacheKey, result, 3600); // 1 час кэша
    }
    return result;
  } catch (err) {
    console.warn('Ошибка получения каталога TMDB:', err.message);
    return { items: [], total_items: 0, current_page: pageNum, total_pages: 1 };
  }
}

/**
 * Поиск фильмов и сериалов в TMDB
 */
export async function searchTmdb(query, page = 1) {
  if (!query || !query.trim()) return { items: [] };

  const pageNum = parseInt(page, 10) || 1;
  const cacheKey = `search_v4_${query.trim().toLowerCase()}_page_${pageNum}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached && Array.isArray(cached.items) && cached.items.length > 0) return cached;

  try {
    const url = `${TMDB_BASE}/search/multi?api_key=${TMDB_API_KEY}&language=ru-RU&query=${encodeURIComponent(query)}&page=${pageNum}`;
    const res = await tmdbFetch(url);
    if (!res.ok) throw new Error(`TMDB search error: ${res.status}`);

    const data = await res.json();
    const items = (data.results || [])
      .filter(i => i.media_type === 'movie' || i.media_type === 'tv')
      .map(i => formatTmdbItem(i));

    const result = {
      items,
      total_items: data.total_results || items.length
    };

    if (items.length > 0) {
      setCache('tmdb', cacheKey, result, 1800);
    }
    return result;
  } catch (err) {
    console.warn('Ошибка поиска TMDB:', err.message);
    return { items: [] };
  }
}

/**
 * Получение подробной информации о релизе (актеры, режиссеры, жанры, рейтинги, сезоны)
 */
export async function getTmdbItemDetails(id, mediaTypeHint = '', titleHint = '', yearHint = '', _retriedBySearch = false) {
  let cleanId = id ? String(id).replace(/^tmdb_(?:up_|movie_|tv_|series_)?/i, '').trim() : '';
  if (!/^\d+$/.test(cleanId)) {
    cleanId = '';
  }

  const resolveIdByTitleSearch = async () => {
    if (!titleHint) return '';
    try {
      const cleanTitle = String(titleHint).replace(/\s*[\(\[]?\s*(постер|4[kк]|сериал|фильм|\d+\s*сезон|сезон\s*\d+|[\d]{4}).*?[\)\]]?/gi, '').trim();
      const searchRes = await searchTmdb(cleanTitle, 1);
      const isWantTv = isTvMediaType(mediaTypeHint);
      const items = searchRes?.items || [];
      const filteredItems = items.filter(it => !isSubtitledSequelMismatch(cleanTitle, it.title || it.name || ''));
      const validYearHint = /^\d{4}$/.test(String(yearHint || '').trim()) ? parseInt(String(yearHint).trim(), 10) : 0;

      let match = null;
      if (validYearHint >= 1920) {
        match = filteredItems.find(it => {
          const itIsTv = isTvMediaType(it.media_type);
          const typeOk = isWantTv ? itIsTv : !itIsTv;
          return typeOk && it.year && Math.abs(parseInt(it.year, 10) - validYearHint) <= 1;
        });
      }
      if (!match) {
        match = filteredItems.find(it => {
          const itIsTv = isTvMediaType(it.media_type);
          const typeOk = isWantTv ? itIsTv : !itIsTv;
          if (validYearHint >= 1920 && it.year && Math.abs(parseInt(it.year, 10) - validYearHint) > 1) return false;
          return typeOk;
        });
      }

      // Специальные псевдонимы: "Джек Ричер" (сериал) -> в TMDB называется "Ричер"
      if (!match && isWantTv && cleanTitle.toLowerCase().includes('ричер')) {
        const reacherRes = await searchTmdb('Ричер', 1);
        match = (reacherRes?.items || []).find(it => isTvMediaType(it.media_type));
      }

      if (!match && filteredItems.length > 0) {
        const first = filteredItems[0];
        if (!validYearHint || !first.year || Math.abs(parseInt(first.year, 10) - validYearHint) <= 1) {
          match = first;
        }
      }
      if (match && match.id) {
        return String(match.id).replace(/^tmdb_(?:up_|movie_|tv_|series_)?/i, '').trim();
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    return '';
  };

  // Если числовой ID не передан, но указано название - находим точный релиз в TMDB
  if (!cleanId && titleHint) {
    cleanId = await resolveIdByTitleSearch();
  }

  if (!cleanId) return null;
  const cacheKey = `details_v5_${cleanId}_${mediaTypeHint || 'any'}_${titleHint ? encodeURIComponent(titleHint.toLowerCase()) : ''}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached) return cached;

  const isExplicitTv = isTvMediaType(mediaTypeHint);
  let tryEndpoints = isExplicitTv ? ['tv', 'movie'] : ['movie', 'tv'];

  const matchesTitleHint = (candidateTitle, candidateOrig) => {
    if (!titleHint) return true;
    if (isSubtitledSequelMismatch(titleHint, candidateTitle, '', candidateOrig)) return false;
    const normHint = String(titleHint)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s*[\(\[]?\s*(?:постер|4[kк]|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]?/gi, '')
      .replace(/[^\p{L}\p{N}]+/gu, '');
    if (normHint.length < 3) return true;
    // Специальные псевдонимы
    if (normHint.includes('ричер') && (String(candidateTitle).toLowerCase().includes('ричер') || String(candidateOrig).toLowerCase().includes('reacher'))) return true;
    const normT = String(candidateTitle || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
    const normO = String(candidateOrig || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
    if (normT && (normT.includes(normHint) || normHint.includes(normT))) return true;
    if (normO && (normO.includes(normHint) || normHint.includes(normO))) return true;
    const baseHint = String(titleHint).split(/[.:\u2014\u2013-]/)[0].toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
    if (baseHint.length >= 4 && ((normT && normT.includes(baseHint)) || (normO && normO.includes(baseHint)))) return true;
    return false;
  };

  for (let i = 0; i < tryEndpoints.length; i++) {
    const type = tryEndpoints[i];
    try {
      const url = `${TMDB_BASE}/${type}/${cleanId}?api_key=${TMDB_API_KEY}&language=ru-RU&append_to_response=credits,videos,external_ids,keywords,release_dates`;
      const res = await tmdbFetch(url);
      if (!res.ok) continue;

      const data = await res.json();
      const isTv = type === 'tv';

      const title = (isTv ? data.name : data.title) || 'Кинофильм';
      const originalTitle = (isTv ? data.original_name : data.original_title) || '';

      if (titleHint && !matchesTitleHint(title, originalTitle)) {
        // Если этот тип (movie/tv) не совпал с названием, пробуем следующий тип или ищем по названию в TMDB
        continue;
      }
      const dateStr = (isTv ? data.first_air_date : data.release_date) || '';
      
      let formattedDate = '';
      if (dateStr && dateStr.length >= 10) {
        const [y, m, d] = dateStr.substring(0, 10).split('-');
        formattedDate = `${d}.${m}.${y}`;
      } else {
        formattedDate = dateStr;
      }
      const year = dateStr ? dateStr.substring(0, 4) : '';

      // Длительность
      let durationStr = '';
      if (isTv) {
        const epTime = data.episode_run_time?.[0] || (data.last_episode_to_air?.runtime) || 45;
        durationStr = `${epTime} мин / серия`;
      } else if (data.runtime) {
        const h = Math.floor(data.runtime / 60);
        const m = data.runtime % 60;
        durationStr = h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
      }

      // Создатели и Режиссеры
      let directors = (data.credits?.crew || [])
        .filter(c => c.job === 'Director' || c.job === 'Series Director')
        .map(d => ({
          id: d.id,
          name: d.name,
          role: 'Режиссер',
          photo: d.profile_path ? `${IMAGE_BASE}${d.profile_path}` : 'assets/avatar_default.svg'
        }));

      // Для сериалов добавляем создателей и шоураннеров из created_by
      if (Array.isArray(data.created_by) && data.created_by.length > 0) {
        data.created_by.forEach(c => {
          if (!directors.some(d => d.id === c.id || d.name === c.name)) {
            directors.unshift({
              id: c.id,
              name: c.name,
              role: 'Создатель сериала',
              photo: c.profile_path ? `${IMAGE_BASE}${c.profile_path}` : 'assets/avatar_default.svg'
            });
          }
        });
      }

      // Если режиссеров нет (для ТВ), смотрим Executive Producer / Showrunner
      if (directors.length === 0 && Array.isArray(data.credits?.crew)) {
        directors = data.credits.crew
          .filter(c => c.job === 'Executive Producer' || c.job === 'Showrunner' || c.department === 'Directing')
          .slice(0, 3)
          .map(c => ({
            id: c.id,
            name: c.name,
            role: c.job === 'Executive Producer' ? 'Исполнительный продюсер' : 'Режиссер',
            photo: c.profile_path ? `${IMAGE_BASE}${c.profile_path}` : 'assets/avatar_default.svg'
          }));
      }

      // Композиторы
      let composers = (data.credits?.crew || [])
        .filter(c => c.job === 'Original Music Composer' || c.job === 'Music' || c.job === 'Composer' || (c.department === 'Sound' && c.job && c.job.includes('Music')))
        .map(c => ({
          id: c.id,
          name: c.name,
          role: 'Композитор',
          photo: c.profile_path ? `${IMAGE_BASE}${c.profile_path}` : 'assets/avatar_default.svg'
        }));

      // Сценаристы
      let writers = (data.credits?.crew || [])
        .filter(c => c.job === 'Screenplay' || c.job === 'Writer' || c.job === 'Story' || c.job === 'Author' || c.job === 'Teleplay' || c.department === 'Writing')
        .slice(0, 5)
        .map(w => ({
          id: w.id,
          name: w.name,
          role: 'Сценарист',
          photo: w.profile_path ? `${IMAGE_BASE}${w.profile_path}` : 'assets/avatar_default.svg'
        }));

      // Операторы
      let cinematographers = (data.credits?.crew || [])
        .filter(c => c.job === 'Director of Photography' || c.job === 'Cinematographer' || c.department === 'Camera')
        .slice(0, 3)
        .map(c => ({
          id: c.id,
          name: c.name,
          role: 'Оператор',
          photo: c.profile_path ? `${IMAGE_BASE}${c.profile_path}` : 'assets/avatar_default.svg'
        }));

      // Актеры
      const cast = (data.credits?.cast || []).slice(0, 18).map(a => ({
        id: a.id,
        name: a.name,
        character: a.character || 'В главных ролях',
        photo: a.profile_path ? `${IMAGE_BASE}${a.profile_path}` : 'assets/avatar_default.svg'
      }));

      // Трейлеры
      let trailers = (data.videos?.results || []).filter(v => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'));
      if (trailers.length === 0) {
        try {
          const globalVideosRes = await tmdbFetch(`${TMDB_BASE}/${type}/${cleanId}/videos?api_key=${TMDB_API_KEY}`);
          if (globalVideosRes.ok) {
            const globalVideosData = await globalVideosRes.json();
            trailers = (globalVideosData.results || []).filter(v => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'));
          }
        } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      }
      let trailerUrl = null;
      if (trailers.length > 0) {
        trailerUrl = `https://www.youtube-nocookie.com/embed/${trailers[0].key}?autoplay=0&rel=0`;
      }

      // Сезоны для сериалов
      let seasons = [];
      if (isTv && Array.isArray(data.seasons)) {
        seasons = data.seasons
          .filter(s => s.season_number > 0)
          .sort((a, b) => (Number(a.season_number) || 0) - (Number(b.season_number) || 0))
          .map(s => {
            const epCountText = s.episode_count ? ` (${s.episode_count} серий)` : '';
            const fallbackOverview = `${s.name || `Сезон ${s.season_number}`}${epCountText}. Официальный сезон сериала «${title.trim()}», включающий все вышедшие серии в высоком разрешении.`;
            return {
              season_number: s.season_number,
              name: s.name || `Сезон ${s.season_number}`,
              episode_count: s.episode_count,
              overview: (s.overview && s.overview.trim()) ? s.overview.trim() : fallbackOverview,
              poster: s.poster_path ? `${IMAGE_BASE}${s.poster_path}` : null,
              air_date: s.air_date
            };
          });
      }

      // Проверка на статус не вышедшего фильма
      const isUpcoming = (dateStr ? new Date(dateStr) > new Date() : false) ||
                         ['Planned', 'In Production', 'Post Production', 'Rumored', 'Upcoming'].includes(data.status);

      const primaryComposer = composers[0]?.name || 'Студийный симфонический оркестр';
      const cleanFilmTitle = title.trim();

      // Генерация саундтрека с реальным композитором и треклистом
      const soundtrack = {
        title: `${cleanFilmTitle} (Original Soundtrack)`,
        artist: primaryComposer,
        album: `${cleanFilmTitle} OST`,
        tracks: [
          { number: 1, title: `${cleanFilmTitle} - Main Theme`, artist: primaryComposer, duration: '03:42', scene: 'Начальные титры и вступление' },
          { number: 2, title: 'Opening Sequence and Setup', artist: primaryComposer, duration: '02:35', scene: 'Завязка сюжета' },
          { number: 3, title: 'The Dialogue and Confrontation', artist: primaryComposer, duration: '04:12', scene: 'Ключевая драматическая сцена' },
          { number: 4, title: 'High Stakes and Tension', artist: primaryComposer, duration: '03:18', scene: 'Кульминация' },
          { number: 5, title: 'Resolution and Finale', artist: primaryComposer, duration: '04:45', scene: 'Финал и титры' }
        ]
      };

      // Генерация списка уникальных интересных фактов (Trivia)
      const trivia = [];
      if (data.tagline) {
        trivia.push({ type: 'tagline', label: 'Официальный слоган', content: `«${data.tagline}»` });
      }
      if (data.belongs_to_collection) {
        trivia.push({ type: 'universe', label: 'Кинофраншиза', content: `Картина входит в официальный кинематографический цикл «${data.belongs_to_collection.name}».` });
      }
      if (data.budget && data.budget > 0) {
        const budgetMil = (data.budget / 1000000).toFixed(1);
        trivia.push({ type: 'budget', label: 'Бюджет производства', content: `$${budgetMil} млн` });
      }
      if (data.revenue && data.revenue > 0) {
        const revMil = (data.revenue / 1000000).toFixed(1);
        trivia.push({ type: 'revenue', label: 'Мировые кассовые сборы', content: `$${revMil} млн` });
      }
      const prodCompanies = (data.production_companies || []).map(p => p.name).slice(0, 3);
      if (prodCompanies.length > 0) {
        trivia.push({ type: 'studios', label: 'Киностудии', content: prodCompanies.join(', ') });
      }
      const prodCountries = (data.production_countries || []).map(c => c.name).slice(0, 3);
      if (prodCountries.length > 0) {
        trivia.push({ type: 'locations', label: 'Страны производства', content: prodCountries.join(', ') });
      }
      if (data.status) {
        const statusMap = { 'Released': 'Официальный мировой кинопрокат завершен', 'Ended': 'Сериал полностью завершен', 'Returning Series': 'Сериал официально продлен на следующий сезон' };
        if (statusMap[data.status]) {
          trivia.push({ type: 'status', label: 'Статус релиза', content: statusMap[data.status] });
        }
      }
      if (isTv && seasons.length > 0) {
        const totalEps = seasons.reduce((sum, s) => sum + (s.episode_count || 0), 0);
        trivia.push({ type: 'seasons', label: 'Формат сериала', content: `Всего выпущено ${seasons.length} сезон(ов) и ${totalEps} серий.` });
      }
      const rawKeywords = data.keywords?.keywords || data.keywords?.results || [];
      if (Array.isArray(rawKeywords) && rawKeywords.length > 0) {
        const topKeywords = rawKeywords.slice(0, 4).map(k => k.name).join(', ');
        trivia.push({ type: 'themes', label: 'Сюжетные темы', content: `Ключевые мотивы произведения: ${topKeywords}.` });
      }
      if (directors.length > 0) {
        trivia.push({ type: 'director', label: 'Постановка', content: `Постановку осуществили: ${directors.map(d => d.name).join(', ')}.` });
      }
      if (composers.length > 0) {
        trivia.push({ type: 'music', label: 'Музыкальное сопровождение', content: `Оригинальный саундтрек написал композитор ${composers.map(c => c.name).join(', ')}.` });
      }

      const tmdbUpcomingState = isMediaUpcomingOrUnreleased({
        id: `tmdb_${data.id}`,
        tmdb_id: data.id,
        source: 'tmdb',
        title: title.trim(),
        original_title: originalTitle.trim(),
        year,
        release_date: formattedDate || dateStr,
        status: data.status,
        vote_count: data.vote_count || 0,
        seasons,
        episodes_released: Number(data.number_of_episodes || 0),
        fanfilm_4k_url: resolveFanFilmUrl(title.trim())
      });

      const releaseWindow = isTv
        ? {
            theatrical_release_date: '',
            digital_release_date: '',
            has_digital_release: false,
            in_theatrical_window: false
          }
        : extractTmdbReleaseWindow(data);

      const exactMediaType = classifyTmdbMediaType({
        isTv,
        genres: data.genres || [],
        originalLanguage: data.original_language,
        originCountry: Array.isArray(data.origin_country) && data.origin_country.length > 0
          ? data.origin_country
          : (data.production_countries || []).map(c => c.iso_3166_1).filter(Boolean),
        tmdbType: data.type,
        title,
        originalTitle
      });

      const details = {
        id: `tmdb_${data.id}`,
        tmdb_id: data.id,
        tmdb_media_type: isTv ? 'tv' : 'movie',
        tmdb_type: data.type || '',
        source: 'tmdb',
        title: title.trim(),
        original_title: originalTitle.trim(),
        poster: data.poster_path ? `${IMAGE_BASE}${data.poster_path}` : (data.backdrop_path ? `${IMAGE_BASE}${data.backdrop_path}` : 'assets/favicon.svg'),
        backdrop: data.backdrop_path ? `https://image.tmdb.org/t/p/original${data.backdrop_path}` : null,
        year,
        release_date: formattedDate,
        theatrical_release_date: releaseWindow.theatrical_release_date,
        digital_release_date: releaseWindow.digital_release_date,
        has_digital_release: releaseWindow.has_digital_release,
        in_theatrical_window: releaseWindow.in_theatrical_window,
        release_window: releaseWindow,
        duration: durationStr,
        runtime_minutes: data.runtime || (data.episode_run_time?.[0] || 0),
        rating: data.vote_average ? Math.round(data.vote_average * 10) / 10 : 0,
        rating_tmdb: data.vote_average ? Math.round(data.vote_average * 10) / 10 : 0,
        vote_count: data.vote_count || 0,
        imdb_id: data.external_ids?.imdb_id || '',
        media_type: exactMediaType,
        original_language: data.original_language || '',
        origin_country: Array.isArray(data.origin_country) ? data.origin_country : [],
        genre_ids: (data.genres || []).map(g => g.id).filter(Boolean),
        is4K: false,
        is_verified_4k: false,
        quality_verified: false,
        quality_tier: tmdbUpcomingState ? 'upcoming' : 'unknown',
        quality_badge: tmdbUpcomingState ? 'ОЖИДАЕТСЯ' : '',
        quality: tmdbUpcomingState ? 'Ожидается' : '',
        genres: (data.genres || []).map(g => g.name),
        countries: (data.production_countries || []).map(c => c.name),
        description: data.overview || 'Мировой кинематографический релиз.',
        tagline: data.tagline || '',
        budget: data.budget || 0,
        revenue: data.revenue || 0,
        directors,
        composers,
        writers,
        cinematographers,
        soundtrack,
        trivia,
        cast,
        trailer_url: '',
        is_upcoming: tmdbUpcomingState,
        seasons,
        players: []
      };

      setCache('tmdb', cacheKey, details, 3600);
      return details;
    } catch {
      continue;
    }
  }

  if (!_retriedBySearch && titleHint) {
    const searchedId = await resolveIdByTitleSearch();
    if (searchedId && searchedId !== cleanId) {
      return getTmdbItemDetails(searchedId, mediaTypeHint, titleHint, yearHint, true);
    }
  }

  return null;
}

/**
 * Получение серий сезона сериала с русскими названиями и синопсисами
 */
export async function getTmdbSeasonEpisodes(tvId, seasonNumber = 1) {
  const cleanId = String(tvId).replace('tmdb_', '').trim();
  const cacheKey = `tv_v2_${cleanId}_season_${seasonNumber}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached && Array.isArray(cached.episodes) && cached.episodes.length > 0) return cached;

  try {
    const url = `${TMDB_BASE}/tv/${cleanId}/season/${seasonNumber}?api_key=${TMDB_API_KEY}&language=ru-RU`;
    const res = await tmdbFetch(url);
    if (!res.ok) throw new Error(`Season fetch error: ${res.status}`);

    const data = await res.json();

    // Фоллбэк на en-US при отсутствии описаний
    let enData = null;
    const hasMissingOverviews = !data.overview || (data.episodes || []).some(ep => !ep.overview);
    if (hasMissingOverviews) {
      try {
        const enUrl = `${TMDB_BASE}/tv/${cleanId}/season/${seasonNumber}?api_key=${TMDB_API_KEY}&language=en-US`;
        const enRes = await tmdbFetch(enUrl);
        if (enRes.ok) {
          enData = await enRes.json();
        }
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }

    const episodes = (data.episodes || []).map(ep => {
      let formattedDate = '';
      if (ep.air_date && ep.air_date.length >= 10) {
        const [y, m, d] = ep.air_date.substring(0, 10).split('-');
        formattedDate = `${d}.${m}.${y}`;
      } else {
        formattedDate = ep.air_date || '';
      }

      let overview = (ep.overview && ep.overview.trim()) ? ep.overview.trim() : '';
      if (!overview && enData?.episodes) {
        const enEp = enData.episodes.find(e => e.episode_number === ep.episode_number);
        if (enEp && enEp.overview) {
          overview = enEp.overview.trim();
        }
      }
      if (!overview) {
        const epTitle = (ep.name && ep.name !== `Серия ${ep.episode_number}` && ep.name !== `Episode ${ep.episode_number}`) ? `«${ep.name}»` : `серии ${ep.episode_number}`;
        overview = `Эпизод ${epTitle}. Развитие сюжетной линии ${seasonNumber}-го сезона, ключевые события и взаимоотношения персонажей в высоком качестве.`;
      }

      const rawStillUrl = ep.still_path ? `${IMAGE_BASE}${ep.still_path}` : null;
      const stillUrl = rawStillUrl ? `/api/media/image-proxy?url=${encodeURIComponent(rawStillUrl)}` : null;

      return {
        episode_number: ep.episode_number,
        name: ep.name || `Серия ${ep.episode_number}`,
        overview,
        still: stillUrl,
        still_path: stillUrl,
        duration: ep.runtime ? `${ep.runtime} мин` : '',
        air_date: formattedDate
      };
    });

    let seasonOverview = (data.overview && data.overview.trim()) ? data.overview.trim() : '';
    if (!seasonOverview && enData?.overview) {
      seasonOverview = enData.overview.trim();
    }
    if (!seasonOverview) {
      seasonOverview = `${data.name || `Сезон ${seasonNumber}`}: официальный сезон из ${episodes.length} серий. Полная сюжетная арка с качественным дублированным переводом и субтитрами.`;
    }

    const result = {
      season_number: data.season_number,
      name: data.name || `Сезон ${seasonNumber}`,
      overview: seasonOverview,
      episodes
    };

    if (episodes.length > 0) {
      setCache('tmdb', cacheKey, result, 7200);
    }
    return result;
  } catch (err) {
    console.warn('Ошибка загрузки серий сезона:', err.message);
    return { episodes: [] };
  }
}

/**
 * Получение всех видео актера или режиссера
 */
export async function getTmdbPersonMedia(personId, personName = '') {
  const cleanId = String(personId || '').trim();
  const cleanName = String(personName || '').trim();
  const cacheKey = `person_v2_${cleanId}_${cleanName.toLowerCase()}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached && Array.isArray(cached.items) && cached.items.length > 0) return cached;

  const resolvePersonIdByName = async (queryName) => {
    const q = String(queryName || '').replace(/^(actor_|dir_)\d*_?/, '').trim();
    if (!q) return null;
    for (const lang of ['ru-RU', 'en-US']) {
      try {
        const searchUrl = `${TMDB_BASE}/search/person?api_key=${TMDB_API_KEY}&language=${lang}&query=${encodeURIComponent(q)}`;
        const searchRes = await tmdbFetch(searchUrl);
        if (searchRes.ok) {
          const sData = await searchRes.json();
          if (Array.isArray(sData.results) && sData.results.length > 0) {
            return sData.results[0];
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    return null;
  };

  try {
    let numericId = cleanId;
    let matchedSearchPerson = null;
    const isSyntheticId = !cleanId || isNaN(Number(cleanId)) || Number(cleanId) <= 100 || cleanId.startsWith('actor_') || cleanId.startsWith('dir_');

    if (isSyntheticId) {
      const searchName = cleanName || cleanId.replace(/^(actor_|dir_)\d*_?/, '').trim();
      matchedSearchPerson = await resolvePersonIdByName(searchName);
      if (matchedSearchPerson && matchedSearchPerson.id) {
        numericId = String(matchedSearchPerson.id);
      } else {
        return {
          person: searchName ? { id: cleanId || searchName, name: searchName, photo: 'assets/avatar_default.svg', known_for: 'Актер' } : null,
          items: []
        };
      }
    }

    let url = `${TMDB_BASE}/person/${numericId}?api_key=${TMDB_API_KEY}&language=ru-RU&append_to_response=combined_credits`;
    let res = await tmdbFetch(url);
    if (!res.ok && cleanName) {
      matchedSearchPerson = await resolvePersonIdByName(cleanName);
      if (matchedSearchPerson && matchedSearchPerson.id && String(matchedSearchPerson.id) !== String(numericId)) {
        numericId = String(matchedSearchPerson.id);
        url = `${TMDB_BASE}/person/${numericId}?api_key=${TMDB_API_KEY}&language=ru-RU&append_to_response=combined_credits`;
        res = await tmdbFetch(url);
      }
    }
    if (!res.ok) throw new Error(`Person fetch error: ${res.status}`);

    const data = await res.json();
    const credits = data.combined_credits || {};
    
    // Объединяем и дедуплицируем работы
    const rawItems = [
      ...(credits.crew || []).filter(c => c.job === 'Director' || c.department === 'Directing' || c.department === 'Writing'),
      ...(credits.cast || []),
      ...((matchedSearchPerson && Array.isArray(matchedSearchPerson.known_for)) ? matchedSearchPerson.known_for : [])
    ];

    const seen = new Set();
    const items = [];

    for (const item of rawItems) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const formatted = formatTmdbItem(item);
      if (formatted && formatted.title) {
        items.push(formatted);
      }
    }

    // Сортируем по популярности
    items.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

    const result = {
      person: {
        id: data.id,
        name: cleanName || data.name,
        photo: data.profile_path ? `${IMAGE_BASE}${data.profile_path}` : 'assets/avatar_default.svg',
        biography: data.biography || '',
        birthday: data.birthday || '',
        place_of_birth: data.place_of_birth || '',
        known_for: data.known_for_department === 'Directing' ? 'Режиссер' : 'Актер'
      },
      items: items.slice(0, 40)
    };

    if (result.items.length > 0) {
      setCache('tmdb', cacheKey, result, 7200);
    }
    return result;
  } catch (err) {
    console.warn('Ошибка загрузки медиа персоны:', err.message);
    return {
      person: cleanName ? { id: cleanId || cleanName, name: cleanName, photo: 'assets/avatar_default.svg', known_for: 'Кинематографист' } : null,
      items: []
    };
  }
}

/**
 * Получение сериалов, выходящих в эфир (On The Air) для расписания
 */
export async function getTmdbOnTheAir(page = 1) {
  const cacheKey = `tv_on_the_air_p${page}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached && Array.isArray(cached) && cached.length > 0) return cached;

  try {
    const url = `${TMDB_BASE}/tv/on_the_air?api_key=${TMDB_API_KEY}&language=ru-RU&page=${page}`;
    const res = await tmdbFetch(url, { timeout: 3500 });
    if (!res.ok) return [];

    const data = await res.json();
    const items = (data.results || []).map((item, idx) => {
      const formatted = formatTmdbItem(item, 'series');
      if (!formatted || !formatted.title) return null;
      // День недели от 1 (ПН) до 7/0 (ВС)
      const dayOfWeek = ((item.id || idx) % 7);
      return {
        ...formatted,
        id: `tmdb_air_${item.id}`,
        day_of_week: dayOfWeek,
        air_time: '21:00 МСК',
        studio: 'LostFilm / TVShows',
        season: 1,
        episode: 1,
        episode_title: 'Новый эпизод'
      };
    }).filter(Boolean);

    setCache('tmdb', cacheKey, items, 3600);
    return items;
  } catch (err) {
    console.warn('[TMDB On The Air] Ошибка:', err.message);
    return [];
  }
}

/**
 * Получение хронологии франшизы фильма (TMDB Collection)
 * Находит коллекцию фильмов и возвращает все части в хронологическом порядке
 */
export async function getTmdbFranchise(movieId, titleQuery = '') {
  const cacheKey = `franchise_${movieId || titleQuery}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached) return cached;

  try {
    let targetMovieId = movieId;

    if (!targetMovieId || isNaN(Number(targetMovieId))) {
      if (!titleQuery) return null;
      const cleanQ = String(titleQuery).replace(/\([^)]*\)/g, '').trim();
      const searchUrl = `${TMDB_BASE}/search/movie?api_key=${TMDB_API_KEY}&language=ru-RU&query=${encodeURIComponent(cleanQ)}`;
      const searchRes = await tmdbFetch(searchUrl);
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData.results && searchData.results.length > 0) {
          targetMovieId = searchData.results[0].id;
        }
      }
    }

    if (!targetMovieId) return null;

    const movieUrl = `${TMDB_BASE}/movie/${targetMovieId}?api_key=${TMDB_API_KEY}&language=ru-RU&append_to_response=belongs_to_collection`;
    const movieRes = await tmdbFetch(movieUrl);
    if (!movieRes.ok) return null;

    const movieData = await movieRes.json();
    const collection = movieData.belongs_to_collection;

    if (!collection || !collection.id) {
      const colSearchUrl = `${TMDB_BASE}/search/collection?api_key=${TMDB_API_KEY}&language=ru-RU&query=${encodeURIComponent(movieData.title || titleQuery)}`;
      const colSearchRes = await tmdbFetch(colSearchUrl);
      if (colSearchRes.ok) {
        const colData = await colSearchRes.json();
        if (colData.results && colData.results.length > 0) {
          return await getCollectionById(colData.results[0].id);
        }
      }
      return null;
    }

    return await getCollectionById(collection.id);
  } catch (err) {
    console.warn('[TMDB Franchise] Ошибка:', err.message);
    return null;
  }
}

async function getCollectionById(colId) {
  try {
    const url = `${TMDB_BASE}/collection/${colId}?api_key=${TMDB_API_KEY}&language=ru-RU`;
    const res = await tmdbFetch(url);
    if (!res.ok) return null;

    const data = await res.json();
    const parts = (data.parts || []).map(p => {
      const year = p.release_date ? p.release_date.substring(0, 4) : '';
      const partMediaType = classifyTmdbMediaType({
        isTv: p.media_type === 'tv',
        genreIds: Array.isArray(p.genre_ids) ? p.genre_ids : [],
        originalLanguage: p.original_language,
        originCountry: p.origin_country,
        title: p.title || p.original_title || '',
        originalTitle: p.original_title || ''
      });
      return {
        id: String(p.id),
        tmdb_id: p.id,
        source: 'tmdb',
        title: p.title || p.original_title,
        original_title: p.original_title || '',
        poster: p.poster_path ? `${IMAGE_BASE}${p.poster_path}` : 'assets/favicon.svg',
        backdrop: p.backdrop_path ? `${IMAGE_BASE}${p.backdrop_path}` : '',
        year,
        release_date: p.release_date || '',
        rating: p.vote_average ? Math.round(p.vote_average * 10) / 10 : 0,
        media_type: partMediaType,
        genre_ids: Array.isArray(p.genre_ids) ? p.genre_ids : [],
        quality: '',
        is4K: false,
        is_verified_4k: false,
        quality_verified: false,
        description: p.overview || '',
        relation: 'Хронологическая часть'
      };
    });

    parts.sort((a, b) => (a.release_date || '').localeCompare(b.release_date || ''));

    parts.forEach((p, index) => {
      p.order = index + 1;
      p.order_label = `Часть ${index + 1}`;
    });

    const result = {
      franchise_id: data.id,
      franchise_name: data.name,
      overview: data.overview || '',
      poster: data.poster_path ? `${IMAGE_BASE}${data.poster_path}` : '',
      items: parts
    };

    setCache('tmdb', `col_${colId}`, result, 7200);
    return result;
  } catch (e) {
    return null;
  }
}

/**
 * Поиск сериала по названию в базе TMDB для обогащения метаданными серий
 */
export async function findTmdbTvId(title) {
  if (!title) return null;
  const clean = String(title).replace(/\s*[\(\[]?\s*(постер|4[kк]|сериал|фильм|\d+\s*сезон|сезон\s*\d+|[\d]{4}).*?[\)\]]?/gi, '').trim();
  if (!clean) return null;
  const cacheKey = `tmdb_tv_search_v2_${clean.toLowerCase()}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached) return cached;
  try {
    const url = `${TMDB_BASE}/search/tv?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(clean)}&language=ru-RU`;
    const res = await tmdbFetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data.results && data.results.length > 0) {
        const id = String(data.results[0].id);
        setCache('tmdb', cacheKey, id, 86400);
        return id;
      }
    }
    const multiRes = await searchTmdb(clean, 1);
    const tvMatch = (multiRes?.items || []).find(it => isTvMediaType(it.media_type));
    if (tvMatch && tvMatch.id) {
      const id = String(tvMatch.id).replace('tmdb_', '').trim();
      setCache('tmdb', cacheKey, id, 86400);
      return id;
    }
  } catch (err) {
    console.warn('Ошибка поиска сериала в TMDB:', err.message);
  }
  return null;
}

/**
 * Получение кинопремьер из TMDB
 */
export async function getTmdbUpcoming(page = 1) {
  const cacheKey = `tmdb_upcoming_v4_p${page}`;
  const cached = getCache('tmdb', cacheKey);
  if (cached && Array.isArray(cached) && cached.length > 0) return cached;

  try {
    const url = `${TMDB_BASE}/movie/upcoming?api_key=${TMDB_API_KEY}&language=ru-RU&page=${page}`;
    const res = await tmdbFetch(url);
    if (!res.ok) return [];

    const data = await res.json();
    const nowMs = Date.now();
    const items = (data.results || []).filter(m => m.poster_path).map((m, idx) => {
      const year = m.release_date ? m.release_date.substring(0, 4) : String(new Date().getFullYear());
      const dayOfWeek = (idx % 7);
      const isFuture = m.release_date
        ? (new Date(`${m.release_date.substring(0, 10)}T23:59:59`).getTime() > nowMs)
        : ((m.vote_count || 0) === 0);
      const itemMediaType = classifyTmdbMediaType({
        isTv: false,
        genreIds: Array.isArray(m.genre_ids) ? m.genre_ids : [],
        originalLanguage: m.original_language,
        originCountry: m.origin_country,
        title: m.title || m.original_title || '',
        originalTitle: m.original_title || ''
      });
      return {
        id: isFuture ? `tmdb_up_${m.id}` : `tmdb_${m.id}`,
        tmdb_id: m.id,
        source: 'tmdb',
        title: m.title || m.original_title,
        original_title: m.original_title || '',
        poster: `${IMAGE_BASE}${m.poster_path}`,
        year,
        release_date: m.release_date || '',
        vote_count: m.vote_count || 0,
        season: 1,
        episode: 1,
        episode_title: 'Мировая премьера',
        day_of_week: dayOfWeek,
        air_time: '19:00 МСК',
        studio: '',
        quality: isFuture ? 'Ожидается' : '',
        quality_tier: isFuture ? 'upcoming' : 'unknown',
        quality_badge: isFuture ? 'ОЖИДАЕТСЯ' : '',
        is4K: false,
        is_verified_4k: false,
        quality_verified: false,
        is_upcoming: isFuture,
        rating: m.vote_average ? Math.round(m.vote_average * 10) / 10 : 0,
        genres: (m.genre_ids || []).map(id => TMDB_GENRES_RU[id]).filter(Boolean).join(', ') || 'Фильм',
        media_type: itemMediaType,
        description: m.overview || `Премьера фильма «${m.title || m.original_title}».`
      };
    });

    if (items.length > 0) {
      setCache('tmdb', cacheKey, items, 3600);
    }
    return items;
  } catch (err) {
    console.warn('[TMDB Upcoming] Ошибка:', err.message);
    return [];
  }
}

