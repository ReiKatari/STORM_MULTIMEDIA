import { isSubtitledSequelMismatch } from './canonical-media-intel.js';
import { classifyMediaQuality, normalizeCanonicalMediaType } from './quality-intel.js';
import https from 'node:https';
import http from 'node:http';
import { getCache, setCache } from '../db.js';

/**
 * Сервис прямой интеграции с базой и мультитрековым Ad-Free балансером Lift (liftw.ws / liftapp.ink)
 * Обеспечивает:
 * - Встроенный обход DNS-блокировок (DoH Cloudflare + закрепленный IP 89.42.231.205 для *.liftw.ws / lateremb.ws)
 * - Доступ к каталогу 88 000+ фильмов, сериалов, мультфильмов и аниме
 * - Извлечение чистых потоков HLS (H.264/AAC), DASH (VP9/Opus) и DASHA (AV1/Opus) вплоть до 4K UHD без рекламы
 * - Полный список студий озвучки (audio.names), субтитров (.vtt), таймкодов пропуска (sections) и превью (preview)
 */

const LIFT_PRIMARY_IP = '89.42.231.205';
let cachedLiftIp = LIFT_PRIMARY_IP;
let lastDnsCheckAt = 0;

const LIFT_DOMAINS = new Set([
  'liftw.ws',
  'api.liftw.ws',
  'embed.liftw.ws',
  'img.liftw.ws',
  'lateremb.ws',
  'liftapp.ink'
]);

const LIFT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Кастомный DNS-lookup для мгновенного соединения с серверами Lift без зависимости от провайдерского DNS
 */
function liftCustomLookup(hostname, options, callback) {
  if ( typeof options === 'function' ) {
    callback = options;
    options = {};
  }
  const cleanHost = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (LIFT_DOMAINS.has(cleanHost) || cleanHost.endsWith('.liftw.ws')) {
    const ip = cachedLiftIp || LIFT_PRIMARY_IP;
    if (options && options.all) {
      return callback(null, [{ address: ip, family: 4 }]);
    }
    return callback(null, ip, 4);
  }
  // Для CDN видеопотоков (*.interkh.com и др.) используем системный DNS или DoH
  import('node:dns').then(dns => {
    dns.lookup(hostname, options || {}, callback);
  }).catch(err => callback(err));
}

const liftHttpsAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30000,
  maxSockets: 64,
  maxFreeSockets: 16,
  rejectUnauthorized: false
});

/**
 * Фоновое обновление IP через Cloudflare DoH при необходимости
 */
export async function refreshLiftDnsIfNeeded(force = false) {
  const now = Date.now();
  if (!force && now - lastDnsCheckAt < 15 * 60 * 1000) {
    return cachedLiftIp;
  }
  lastDnsCheckAt = now;
  try {
    const res = await fetch('https://1.1.1.1/dns-query?name=liftw.ws&type=A', {
      headers: { Accept: 'application/dns-json' },
      signal: AbortSignal.timeout(3000)
    });
    if (res.ok) {
      const data = await res.json();
      const aRecord = Array.isArray(data.Answer)
        ? data.Answer.find(a => a.type === 1 && a.data && !a.data.startsWith('185.151.'))
        : null;
      if (aRecord && aRecord.data) {
        cachedLiftIp = aRecord.data.trim();
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return cachedLiftIp;
}

/**
 * Низкоуровневый HTTP/HTTPS запрос с поддержкой закрепленного IP для *.liftw.ws и защитой от DPI/SNI фильтрации
 */
export function liftRequestRaw(urlStr, options = {}) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlStr);
    } catch (e) {
      return reject(e);
    }

    const isHttps = parsedUrl.protocol === 'https:';
    const isLiftHost = LIFT_DOMAINS.has(parsedUrl.hostname) || parsedUrl.hostname.endsWith('.liftw.ws');
    const timeoutMs = options.timeout || 8000;
    const method = (options.method || 'GET').toUpperCase();
    const bodyBuffer = options.body
      ? (Buffer.isBuffer(options.body) ? options.body : Buffer.from(typeof options.body === 'string' ? options.body : JSON.stringify(options.body)))
      : null;

    const headers = {
      'Host': parsedUrl.host,
      'User-Agent': LIFT_USER_AGENT,
      'Accept': options.accept || 'application/json, text/html, */*',
      'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
      'Origin': options.origin || 'https://liftw.ws',
      'Referer': options.referer || 'https://liftw.ws/',
      'Connection': 'keep-alive',
      ...(options.headers || {})
    };

    if (bodyBuffer) {
      headers['Content-Length'] = bodyBuffer.length;
      if (!headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
    }

    const targetHost = isLiftHost ? (cachedLiftIp || LIFT_PRIMARY_IP) : parsedUrl.hostname;
    const reqOptions = {
      protocol: parsedUrl.protocol,
      hostname: targetHost,
      port: parsedUrl.port || (isHttps ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      headers,
      agent: (isHttps && isLiftHost) ? liftHttpsAgent : undefined,
      servername: isLiftHost ? '' : parsedUrl.hostname,
      rejectUnauthorized: isLiftHost ? false : true,
      timeout: timeoutMs
    };

    const transport = isHttps ? https : http;
    let settled = false;
    const req = transport.request(reqOptions, (res) => {
      // Обработка редиректов (301, 302, 307, 308)
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && (options._redirects || 0) < 4) {
        res.resume();
        const nextUrl = new URL(res.headers.location, urlStr).toString();
        settled = true;
        return resolve(liftRequestRaw(nextUrl, { ...options, _redirects: (options._redirects || 0) + 1 }));
      }

      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        if (settled) return;
        settled = true;
        const buffer = Buffer.concat(chunks);
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          headers: res.headers,
          buffer,
          text: () => buffer.toString('utf8'),
          json: () => JSON.parse(buffer.toString('utf8'))
        });
      });
    });

    const handleFailure = (err) => {
      if (settled) return;
      settled = true;
      if (!options._retried && isLiftHost) {
        return resolve(liftRequestRaw(urlStr, { ...options, _retried: true, timeout: Math.max(timeoutMs, 5500) }));
      }
      reject(err);
    };

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`LIFT_TIMEOUT (${timeoutMs}ms): ${urlStr}`));
    });
    req.on('error', handleFailure);

    if (bodyBuffer) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

export async function liftFetchText(urlStr, timeoutMs = 8000, extraHeaders = {}) {
  const res = await liftRequestRaw(urlStr, { timeout: timeoutMs, headers: extraHeaders });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${urlStr}`);
  return res.text();
}

export async function liftFetchJson(urlStr, timeoutMs = 8000, options = {}) {
  const res = await liftRequestRaw(urlStr, { ...options, timeout: timeoutMs });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${urlStr}`);
  return res.json();
}

// Простой in-memory кэш с TTL и двухуровневой L2 базой (SQLite / MariaDB)
const liftCache = new Map();
function getCached(key) {
  const entry = liftCache.get(key);
  if (entry) {
    if (Date.now() > entry.expiresAt) {
      liftCache.delete(key);
    } else {
      return entry.value;
    }
  }
  try {
    const l2Val = getCache('lift_l2', key);
    if (l2Val !== null && l2Val !== undefined) {
      liftCache.set(key, { value: l2Val, expiresAt: Date.now() + 30 * 60 * 1000 });
      return l2Val;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return null;
}
function setCached(key, value, ttlMs = 10 * 60 * 1000) {
  if (liftCache.size > 1500) {
    const firstKey = liftCache.keys().next().value;
    if (firstKey) liftCache.delete(firstKey);
  }
  liftCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  if (value) {
    try {
      setCache('lift_l2', key, value, Math.max(600, Math.round((ttlMs || 1800000) / 1000)));
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  return value;
}

/**
 * Преобразование URL постера/аватара Lift в наш прокси, чтобы изображения
 * гарантированно открывались даже если у клиента не резолвится img.liftw.ws
 */
export function normalizeLiftImageUrl(url, title = '', orig = '') {
  if (!url || typeof url !== 'string') {
    if (title) {
      return `/api/media/image-proxy?title=${encodeURIComponent(title)}${orig ? `&orig=${encodeURIComponent(orig)}` : ''}`;
    }
    return '';
  }
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.includes('img.liftw.ws')) {
    const titleParam = title ? `&title=${encodeURIComponent(title)}` : '';
    const origParam = orig ? `&orig=${encodeURIComponent(orig)}` : '';
    return `/api/media/image-proxy?url=${encodeURIComponent(trimmed)}${titleParam}${origParam}`;
  }
  return trimmed;
}

/**
 * Определение типа медиа STORM по числовому типу Lift (1..7)
 * 1=Фильм, 2=Мультфильм, 3=Сериал, 4=ТВ-шоу, 5=Мультсериал, 6=Аниме-фильм, 7=Аниме-сериал
 */
export function mapLiftTypeToStormType(liftType, serialStatus = '') {
  const t = Number(liftType || 0);
  if (t === 2) return normalizeCanonicalMediaType('cartoon');
  if (t === 3) return normalizeCanonicalMediaType('series');
  if (t === 4) return normalizeCanonicalMediaType('show');
  if (t === 5) return normalizeCanonicalMediaType('cartoon-series');
  if (t === 6) return normalizeCanonicalMediaType('anime-movie');
  if (t === 7) return normalizeCanonicalMediaType('anime-series');
  if (serialStatus && String(serialStatus).trim()) return normalizeCanonicalMediaType('series');
  return normalizeCanonicalMediaType('movie');
}

/**
 * Нормализация элемента каталога Lift в единый формат карточки STORM MULTIMEDIA
 */
export function normalizeLiftMediaItem(raw = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const info = raw.info || {};
  const liftId = String(raw.id || info.id || '').trim();
  if (!liftId) return null;

  const title = String(raw.name || info.name || raw.title || 'Без названия').trim();
  const originalTitle = String(raw.origin_name || info.name_eng || '').trim();
  const year = String(raw.year || info.year || '').trim();
  const kpRating = Number(raw.kp_rating || raw.kp || info.kp_rating || info.kp || 0);
  const imdbRating = Number(raw.imdb_rating || raw.imdb || info.imdb_rating || info.imdb || 0);
  const bestRating = kpRating > 0 ? kpRating : imdbRating;
  const mediaType = normalizeCanonicalMediaType(mapLiftTypeToStormType(raw.type, raw.serial_status));
  const isSeries = ['series', 'cartoon-series', 'anime-series', 'show'].includes(mediaType);

  // Сохраняем реальное качество Lift без подмены TS/CAM/720p на 4K/1080p
  const rawQuality = String(raw.quality || raw.quality_name || info.quality || '').trim();
  const qualityInfo = classifyMediaQuality({
    rawQuality,
    title,
    isSeries,
    mediaType,
    source: 'lift'
  });

  const rawPoster = info.poster_big || info.poster || raw.poster || '';
  const poster = normalizeLiftImageUrl(rawPoster, title, originalTitle);

  const genres = Array.isArray(info.genre)
    ? info.genre
    : (typeof info.genre === 'string' ? info.genre.split(',').map(s => s.trim()).filter(Boolean) : []);

  const countries = Array.isArray(info.country)
    ? info.country
    : (typeof info.country === 'string' ? info.country.split(',').map(s => s.trim()).filter(Boolean) : []);

  return {
    id: `lift_${liftId}`,
    lift_id: liftId,
    lift_type: Number(raw.type || 0) || undefined,
    source: 'lift',
    source_ids: { lift: liftId },
    source_badge: 'LIFT - БЕЗ РЕКЛАМЫ',
    title,
    original_title: originalTitle,
    year: year || '',
    poster,
    backdrop: poster,
    rating: bestRating > 0 ? Number(bestRating.toFixed(1)) : 0,
    kp_rating: kpRating > 0 ? Number(kpRating.toFixed(1)) : 0,
    imdb_rating: imdbRating > 0 ? Number(imdbRating.toFixed(1)) : 0,
    rating_kp: kpRating > 0 ? Number(kpRating.toFixed(1)) : 0,
    rating_imdb: imdbRating > 0 ? Number(imdbRating.toFixed(1)) : 0,
    raw_quality: rawQuality,
    quality: qualityInfo.quality_badge || '',
    quality_tier: qualityInfo.quality_tier,
    quality_badge: qualityInfo.quality_badge,
    quality_label: qualityInfo.quality_label,
    quality_rank: qualityInfo.quality_rank,
    source_rip_type: qualityInfo.source_rip_type,
    is_cam_or_ts: qualityInfo.is_cam_or_ts,
    is_verified_4k: qualityInfo.is_verified_4k,
    has_betting_ad_dub: qualityInfo.has_betting_ad_dub,
    quality_verified: qualityInfo.quality_tier !== 'unknown',
    quality_info: qualityInfo,
    is_4k: qualityInfo.is_verified_4k,
    is4K: qualityInfo.is_verified_4k,
    media_type: mediaType,
    is_series: isSeries,
    serial_status: String(raw.serial_status || '').trim(),
    views: Number(raw.views || 0),
    genres,
    countries,
    country: countries.join(', '),
    description: String(info.description || raw.description || '').trim(),
    duration: String(info.time || '').trim(),
    parts: Array.isArray(raw.parts) ? raw.parts : [],
    iframe_uri: raw.iframe_uri || `https://embed.liftw.ws/embed/movie/${liftId}?host=liftw.ws`,
    ad_free: true
  };
}

/**
 * Поиск по базе Lift (88 000+ фильмов и сериалов)
 */
export async function searchLift(query, limit = 24) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];

  const cacheKey = `search:${cleanQuery.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const res = await liftRequestRaw(`https://api.liftw.ws/search?q=${encodeURIComponent(cleanQuery)}`, { timeout: 6000 });
    if (!res.ok) return [];
    const data = res.json();
    const arr = Array.isArray(data) ? data : (data.items || data.results || data.data || []);
    const normalized = arr.map(normalizeLiftMediaItem).filter(Boolean).slice(0, limit);
    return setCached(cacheKey, normalized, 10 * 60 * 1000);
  } catch (err) {
    console.warn('[Lift Search Error]:', err.message);
    return [];
  }
}

/**
 * Получение 4 фирменных подборок с главной страницы Lift:
 * - Популярные зарубежные фильмы (exceptCountry=Россия)
 * - Популярные зарубежные сериалы (exceptCountry=Россия)
 * - Популярные российские фильмы (country=Россия)
 * - Популярные российские сериалы (country=Россия)
 */
export async function getLiftHomeRails(limit = 14) {
  const cacheKey = `home_rails:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const endpoints = {
    foreignFilms: `/list?type=film&last=true&limit=${limit}&exceptCountry=${encodeURIComponent('Россия')}`,
    foreignSeries: `/list?type=serial&last=true&limit=${limit}&exceptCountry=${encodeURIComponent('Россия')}`,
    ruFilms: `/list?type=film&last=true&limit=${limit}&country=${encodeURIComponent('Россия')}`,
    ruSeries: `/list?type=serial&last=true&limit=${limit}&country=${encodeURIComponent('Россия')}`
  };

  const fetchList = async (path) => {
    try {
      const res = await liftRequestRaw(`https://api.liftw.ws${path}`, { timeout: 6500 });
      if (!res.ok) return [];
      const raw = res.json();
      const arr = Array.isArray(raw) ? raw : (raw.items || raw.data || []);
      return arr.map(normalizeLiftMediaItem).filter(Boolean);
    } catch (_) {
      return [];
    }
  };

  const [foreignFilms, foreignSeries, ruFilms, ruSeries] = await Promise.all([
    fetchList(endpoints.foreignFilms),
    fetchList(endpoints.foreignSeries),
    fetchList(endpoints.ruFilms),
    fetchList(endpoints.ruSeries)
  ]);

  const result = { foreignFilms, foreignSeries, ruFilms, ruSeries };
  if (foreignFilms.length || foreignSeries.length || ruFilms.length || ruSeries.length) {
    setCached(cacheKey, result, 15 * 60 * 1000);
  }
  return result;
}

/**
 * Запрос каталога Lift с поддержкой расширенных фильтров (/list/categories)
 */
export async function getLiftCatalog(options = {}) {
  const {
    tab: rawTab,
    category: rawCategory,
    page = 1,
    limit = 24,
    sort = 'popular',
    genre = '',
    country = '',
    exceptCountry = '',
    kpMin = 0,
    kpMax = 10,
    imdbMin = 0,
    imdbMax = 10,
    yearFrom = 1895,
    yearTo = new Date().getFullYear() + 1,
    popular = false
  } = options;
  const tab = rawTab || rawCategory || 'all';

  const tabToCategoryMap = {
    'home': 'all',
    'popular': 'all',
    'new': 'all',
    'all': 'all',
    'movies': 'films',
    'cartoons': 'cartoons',
    'series': 'series',
    'tvshows': 'tvshows',
    'cartoon-series': 'cartoon_series',
    'anime-movies': 'anime_films',
    'anime-series': 'anime_series'
  };

  const categoryParam = tabToCategoryMap[tab] || 'all';
  const sortMap = {
    'newest': 'year',
    'popular': 'popular',
    'rating': 'kp',
    'imdb': 'imdb',
    'year': 'year'
  };
  const liftSort = sortMap[sort] || 'popular';

  const params = new URLSearchParams();
  params.set('category', categoryParam);
  params.set('page', String(Math.max(1, Number(page) || 1)));
  params.set('limit', String(Math.min(50, Math.max(1, Number(limit) || 24))));
  params.set('sort', liftSort);

  if (popular || tab === 'new') {
    params.set('last', 'true');
  }
  if (genre && genre !== 'all') {
    params.set('genre', String(genre));
  }
  if (country && country !== 'all') {
    if (country === 'foreign') {
      params.set('exceptCountry', 'Россия');
    } else {
      params.set('country', String(country));
    }
  }
  if (exceptCountry) {
    params.set('exceptCountry', String(exceptCountry));
  }
  if (Number(kpMin) > 0) params.set('kpMin', String(kpMin));
  if (Number(kpMax) > 0 && Number(kpMax) < 10) params.set('kpMax', String(kpMax));
  if (Number(imdbMin) > 0) params.set('imdbMin', String(imdbMin));
  if (Number(imdbMax) > 0 && Number(imdbMax) < 10) params.set('imdbMax', String(imdbMax));
  if (Number(yearFrom) > 1895) params.set('yearFrom', String(yearFrom));
  if (Number(yearTo) < new Date().getFullYear() + 1) params.set('yearTo', String(yearTo));

  const queryStr = params.toString();
  const cacheKey = `catalog:${queryStr}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const res = await liftRequestRaw(`https://api.liftw.ws/list/categories?${queryStr}`, { timeout: 7000 });
    if (!res.ok) return [];
    const data = res.json();
    const arr = Array.isArray(data) ? data : (data.items || data.results || data.data || []);
    const seenLiftIds = new Set();
    const items = [];
    for (const rawItem of arr) {
      const normalized = normalizeLiftMediaItem(rawItem);
      if (normalized && !seenLiftIds.has(normalized.lift_id)) {
        seenLiftIds.add(normalized.lift_id);
        items.push(normalized);
      }
    }
    return setCached(cacheKey, items, 10 * 60 * 1000);
  } catch (err) {
    console.warn('[Lift Catalog Error]:', err.message);
    return [];
  }
}

/**
 * Детальная информация о фильме/сериале из базы Lift (/info/<id>) + части франшизы (/info/batch)
 */
export async function getLiftDetails(rawId) {
  const liftId = String(rawId || '').replace(/^lift_/, '').trim();
  if (!/^\d+$/.test(liftId)) return null;

  const cacheKey = `info:${liftId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const res = await liftRequestRaw(`https://api.liftw.ws/info/${liftId}`, { timeout: 7000 });
    if (!res.ok) return null;
    const raw = res.json();
    const base = normalizeLiftMediaItem(raw);
    if (!base) return null;

    const info = raw.info || {};
    const people = raw.people || {};

    const cast = Array.isArray(people.actors)
      ? people.actors.map(a => ({
          id: `lift_person_${a.id}`,
          name: a.name || '',
          character: Array.isArray(a.characters) ? a.characters.join(', ') : '',
          profile_path: normalizeLiftImageUrl(a.avatar_url || ''),
          order: Number(a.order || 0)
        }))
      : [];

    const directors = Array.isArray(people.directors)
      ? people.directors.map(d => ({
          id: `lift_person_${d.id}`,
          name: d.name || '',
          job: 'Режиссёр',
          profile_path: normalizeLiftImageUrl(d.avatar_url || '')
        }))
      : [];

    // Сезоны и серии из карты episodes: { "1": [1, 2, 3], "2": [1, 2] }
    const episodesMap = raw.episodes || info.episodes || null;
    const seasons = [];
    if (episodesMap && typeof episodesMap === 'object') {
      const sortedSeasonKeys = Object.keys(episodesMap).sort((a, b) => Number(a) - Number(b));
      for (const sKey of sortedSeasonKeys) {
        const epArr = (Array.isArray(episodesMap[sKey]) ? [...episodesMap[sKey]] : [])
          .sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
        if (epArr.length > 0) {
          seasons.push({
            season_number: Number(sKey),
            season: Number(sKey),
            name: `Сезон ${sKey}`,
            episode_count: epArr.length,
            episodes: epArr.map(eNum => ({
              episode_number: Number(eNum) || eNum,
              episode: String(eNum),
              name: `${eNum} серия`
            }))
          });
        }
      }
    }

    // Если есть части франшизы (parts), подгружаем их через /info/batch
    let franchiseParts = [];
    if (Array.isArray(raw.parts) && raw.parts.length > 1) {
      franchiseParts = await getLiftBatchInfo(raw.parts);
    }

    const detailed = {
      ...base,
      slogan: String(info.slogan || '').trim(),
      age_rating: info.age ? `${info.age}+` : (info.rate_mpaa || ''),
      director: Array.isArray(info.director) ? info.director.join(', ') : String(info.director || ''),
      actors_list: Array.isArray(info.actors) ? info.actors : [],
      actors_dubl: Array.isArray(info.actors_dubl) ? info.actors_dubl : [],
      premier: info.premier_rus || info.premier || '',
      budget: info.budget || '',
      fees_world: info.fees_world || '',
      trivia: Array.isArray(info.trivia) ? info.trivia : [],
      cast,
      directors,
      seasons,
      seasons_count: seasons.length,
      franchise_parts: franchiseParts
    };

    return setCached(cacheKey, detailed, 15 * 60 * 1000);
  } catch (err) {
    console.warn('[Lift Info Error]:', err.message);
    return null;
  }
}

/**
 * Пакетное получение информации о нескольких ID (например, все части франшизы)
 */
export async function getLiftBatchInfo(ids = []) {
  const cleanIds = Array.from(new Set(
    (Array.isArray(ids) ? ids : []).map(id => String(id || '').replace(/^lift_/, '').trim()).filter(id => /^\d+$/.test(id))
  )).slice(0, 50);

  if (!cleanIds.length) return [];

  const cacheKey = `batch:${cleanIds.join(',')}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  try {
    const res = await liftRequestRaw('https://api.liftw.ws/info/batch', {
      method: 'POST',
      body: { ids: cleanIds },
      timeout: 6500
    });
    if (!res.ok) return [];
    const data = res.json();
    const arr = Array.isArray(data) ? data : (data.items || data.results || []);
    const normalized = arr.map(normalizeLiftMediaItem).filter(Boolean);
    return setCached(cacheKey, normalized, 20 * 60 * 1000);
  } catch (_) {
    return [];
  }
}

/**
 * Интеллектуальный поиск соответствующего ID в базе Lift для любого фильма/сериала
 */
export async function resolveLiftMatch({ lift_id, title, original_title, year, is_series }) {
  if (lift_id) {
    const cleanId = String(lift_id).replace(/^lift_/, '').trim();
    if (/^\d+$/.test(cleanId)) return cleanId;
  }

  const rawTitle = String(title || '').replace(/\s*[\(\[]?\s*4[KkКк]\s*(?:Ultra\s*HD|UHD)?\s*[\)\]]?/gi, '').replace(/\s*\(\d{4}\)\s*$/i, '').trim();
  const rawOrig = String(original_title || '').replace(/\s*\(\d{4}\)\s*$/i, '').trim();
  if (!rawTitle && !rawOrig) return null;

  const cacheKey = `match_v7:${rawTitle.toLowerCase()}:${rawOrig.toLowerCase()}:${year || ''}:${Boolean(is_series)}`;
  const cached = getCached(cacheKey);
  if (cached !== null) return cached || null;

  const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').replace(/\s+/g, ' ').trim();
  const hasAllWords = (haystack, needle) => {
    if (!haystack || !needle) return false;
    const hSet = new Set(haystack.split(' ').filter(Boolean));
    const nWords = needle.split(' ').filter(w => w.length >= 2);
    if (!nWords.length) return false;
    return nWords.every(w => hSet.has(w));
  };

  const splitSubtitleRegex = /[:.]|\s+[\u2014\u2013-]\s+/;
  const targetTitle = norm(rawTitle);
  const targetOrig = norm(rawOrig);
  const basePart = rawTitle ? rawTitle.split(splitSubtitleRegex)[0].trim() : '';
  const targetBase = (basePart && basePart.length >= 4 && basePart.toLowerCase() !== rawTitle.toLowerCase()) ? norm(basePart) : '';
  const GENERIC_SUB_WORDS = new Set(['фильм', 'сериал', 'сезон', 'часть', 'movie', 'season', 'part', 'тв', 'tv', 'аниме', 'история', 'арка', 'глава', 'hen', 'arc']);
  const baseWordsSet = new Set((targetBase || '').split(' ').filter(Boolean));
  const subtitleWords = targetBase
    ? targetTitle.split(' ').filter(w => w.length >= 3 && !baseWordsSet.has(w) && !GENERIC_SUB_WORDS.has(w) && !/^\d+$/.test(w))
    : [];
  const targetYear = parseInt(year, 10) || 0;

  const searchPromises = [];
  if (rawTitle) searchPromises.push(searchLift(rawTitle, 15));
  if (rawOrig && rawOrig.toLowerCase() !== rawTitle.toLowerCase()) {
    searchPromises.push(searchLift(rawOrig, 15));
  }
  if (basePart && basePart.length >= 4 && basePart.toLowerCase() !== rawTitle.toLowerCase()) {
    searchPromises.push(searchLift(basePart, 10));
  }

  const searchBatches = await Promise.all(searchPromises);
  const candidates = [];
  const seenIds = new Set();
  for (const batch of searchBatches) {
    if (!Array.isArray(batch)) continue;
    for (const item of batch) {
      if (item && item.lift_id && !seenIds.has(item.lift_id)) {
        seenIds.add(item.lift_id);
        candidates.push(item);
      }
    }
  }

  if (!candidates.length) {
    setCached(cacheKey, '', 10 * 60 * 1000);
    return null;
  }

  let bestItem = null;
  let bestScore = -999;

  const hasExactYearAndTitleCandidate = targetYear > 0 && candidates.some(it => {
    const cy = parseInt(it.year, 10) || 0;
    const ct = norm(it.title);
    const co = norm(it.original_title);
    return cy === targetYear && ((targetTitle && ct === targetTitle) || (targetOrig && co === targetOrig));
  });

  for (const item of candidates) {
    // 0. Строгая проверка на расхождение базового названия и подзаголовка сиквела/спин-оффа
    if (isSubtitledSequelMismatch(rawTitle, item.title, rawOrig, item.original_title)) {
      continue;
    }
    // 0.1. Строгая проверка типа медиа: фильм не может соответствовать сериалу и наоборот
    if (is_series !== undefined) {
      if (Boolean(is_series) && !item.is_series) continue;
      if (!Boolean(is_series) && item.is_series) continue;
    }
    let titleScore = 0;
    const cTitle = norm(item.title);
    const cOrig = norm(item.original_title);
    const cBase = norm(String(item.title || '').split(splitSubtitleRegex)[0]);
    const cYear = parseInt(item.year, 10) || 0;
    const candidateMatchesSubtitle = subtitleWords.length === 0 || subtitleWords.every(sw => cTitle.split(' ').includes(sw));
    const candHasSubtitle = splitSubtitleRegex.test(String(item.title || ''));
    const extraCandWords = (targetTitle && cTitle.startsWith(targetTitle + ' '))
      ? cTitle.slice(targetTitle.length).trim().split(' ').filter(Boolean)
      : [];
    const onlyGenericExtraWords = extraCandWords.length > 0 && extraCandWords.every(w => GENERIC_SUB_WORDS.has(w));

    if (!is_series && !targetBase && cTitle !== targetTitle && (!targetOrig || cOrig !== targetOrig)) {
      if (candHasSubtitle || !onlyGenericExtraWords) {
        continue;
      }
    }

    if (targetTitle && cTitle === targetTitle) {
      titleScore = Math.max(titleScore, 135);
    } else if (targetTitle && cTitle && (Boolean(targetBase) || Boolean(is_series) || onlyGenericExtraWords) && hasAllWords(cTitle, targetTitle) && (cBase === targetBase || cTitle.startsWith((targetBase || targetTitle) + ' '))) {
      titleScore = Math.max(titleScore, 128);
    } else if (targetTitle && cTitle && Boolean(is_series) && subtitleWords.length === 0 && targetTitle.split(' ').length >= 2 && (cTitle.startsWith(targetTitle + ' ') || (cBase === targetTitle && cBase.split(' ').length >= 2))) {
      titleScore = Math.max(titleScore, 90);
    } else if (targetBase && cBase && candidateMatchesSubtitle && targetBase.split(' ').length >= 2 && targetBase === cBase) {
      titleScore = Math.max(titleScore, 85);
    }

    if (targetOrig && cOrig && cOrig === targetOrig) {
      titleScore = Math.max(titleScore, 140);
    } else if (targetOrig && cOrig && (Boolean(targetBase) || Boolean(is_series)) && targetOrig.length >= 5 && (cOrig.startsWith(targetOrig + ' ') || (hasAllWords(cOrig, targetOrig) && Math.abs(cOrig.length - targetOrig.length) <= 12))) {
      titleScore = Math.max(titleScore, 95);
    }

    if (titleScore < 85) continue;

    if (targetYear && cYear) {
      const diff = Math.abs(targetYear - cYear);
      if (hasExactYearAndTitleCandidate && diff > 0) continue;
      if (diff > 1) continue;
    }

    let score = titleScore;
    if (targetYear && cYear) {
      const diff = Math.abs(targetYear - cYear);
      if (diff === 0) score += 60;
      else if (diff === 1) score += 30;
      else if (diff === 2) score += 5;
      else score -= 40;
    }

    if (is_series !== undefined) {
      if (Boolean(item.is_series) === Boolean(is_series)) score += 25;
      else score -= 35;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  if (bestItem && bestScore >= 115) {
    return setCached(cacheKey, bestItem.lift_id, 30 * 60 * 1000);
  }
  setCached(cacheKey, '', 10 * 60 * 1000);
  return null;
}

/**
 * Алгоритм обфускации URL /x-en-x/ из cdn.js балансера Lift
 */
const CIPHER_FROM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CIPHER_TO   = 'DlChEXitLONYRkFjAsnBbymWzSHMqKPgQZpvwerofJTVdIuUcxaG';

export function buildLiftCdnCipherUrl(rawStreamUrl, unixTime) {
  try {
    const u = new URL(rawStreamUrl);
    const ts = Number(unixTime) || Math.floor(Date.now() / 1000);
    const n = Math.round(ts / 3600);
    const b64 = Buffer.from(`${n}/${u.pathname}${u.search}`).toString('base64');
    let ciphered = '';
    for (let i = 0; i < b64.length; i++) {
      const idx = CIPHER_FROM.indexOf(b64[i]);
      ciphered += idx > -1 ? CIPHER_TO[idx] : b64[i];
    }
    return `${u.origin}/x-en-x/${ciphered}`;
  } catch (_) {
    return rawStreamUrl;
  }
}

/**
 * Извлечение полной конфигурации потоков (HLS, DASH VP9, DASHA AV1, озвучки, субтитры,
 * таймкоды пропуска интро/титров и превью) со страницы embed.liftw.ws/embed/movie/<id>
 */
export async function extractLiftStreamData(liftId, { season = '', episode = '', userAgent = '' } = {}) {
  const cleanId = String(liftId || '').replace(/^lift_/, '').trim();
  if (!/^\d+$/.test(cleanId)) return null;

  const epParams = season
    ? `&season=${encodeURIComponent(season)}&episode=${encodeURIComponent(episode || '1')}`
    : '';
  const embedUrl = `https://embed.liftw.ws/embed/movie/${cleanId}?host=liftw.ws${epParams}`;

  try {
    const reqHeaders = {
      'Sec-Fetch-Dest': 'iframe',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'same-site'
    };
    if (userAgent) {
      reqHeaders['User-Agent'] = userAgent;
    }
    const res = await liftRequestRaw(embedUrl, {
      referer: 'https://liftw.ws/',
      headers: reqHeaders,
      timeout: 8000
    });

    if (!res.ok) return null;
    const html = res.text();
    if (!html || html.includes('К сожалению, видео недоступно') || !html.includes('makePlayer(')) {
      return null;
    }

    // 1. Извлекаем unixTime и динамический hex-токен подписи потока
    const unixMatch = html.match(/unixTime\s*=\s*(\d+)/);
    const unixTime = unixMatch ? Number(unixMatch[1]) : Math.floor(Date.now() / 1000);

    const tokenAfterLol = html.match(/lol\s*=\s*['"][^'"]*['"]\s*,\s*[a-zA-Z0-9_]+\s*=\s*["']([a-f0-9]{6,})["']/);
    const varMatches = [...html.matchAll(/\b([a-f0-9]{6,})\s*=\s*["']([a-f0-9]{6,})["']/g)];
    const streamToken = tokenAfterLol ? tokenAfterLol[1] : (varMatches.length ? varMatches[varMatches.length - 1][2] : '');

    // 2. Извлекаем глобальный preview (WebP раскадровку на таймлайне)
    const previewMatch = html.match(/preview:\s*(\{[^}]+\})/);
    let defaultPreview = null;
    if (previewMatch) {
      try {
        // Приводим JS-объект к валидному JSON
        const jsonLike = previewMatch[1]
          .replace(/([,{]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":');
        defaultPreview = JSON.parse(jsonLike);
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    // 3. Извлекаем блок <script data-name="mk"> с вызовом makePlayer({...})
    const mkStart = html.indexOf('<script data-name="mk">');
    const mkSegment = mkStart > -1 ? html.slice(mkStart) : html;

    const appendToken = (u) => {
      if (!u || typeof u !== 'string') return '';
      return streamToken ? `${u}&${streamToken}` : u;
    };

    // Проверяем, сериал ли это (наличие playlist: { ... seasons: [...] })
    const seasonsIdx = mkSegment.indexOf('seasons:');
    if (seasonsIdx > -1) {
      const bracketStart = mkSegment.indexOf('[', seasonsIdx);
      if (bracketStart > -1) {
        let depth = 0;
        let inStr = false;
        let escape = false;
        let bracketEnd = -1;
        for (let i = bracketStart; i < mkSegment.length; i++) {
          const ch = mkSegment[i];
          if (escape) {
            escape = false;
            continue;
          }
          if (ch === '\\') {
            escape = true;
            continue;
          }
          if (ch === '"') {
            inStr = !inStr;
            continue;
          }
          if (!inStr) {
            if (ch === '[') depth++;
            else if (ch === ']') {
              depth--;
              if (depth === 0) {
                bracketEnd = i;
                break;
              }
            }
          }
        }

        if (bracketEnd > bracketStart) {
          const rawSeasonsJson = mkSegment.slice(bracketStart, bracketEnd + 1);
          const parsedSeasons = JSON.parse(rawSeasonsJson);

          const normalizedSeasons = parsedSeasons.map(s => ({
            season: Number(s.season),
            blocked: Boolean(s.blocked),
            episodes: (Array.isArray(s.episodes) ? [...s.episodes] : [])
              .sort((a, b) => (parseFloat(a.episode) || 0) - (parseFloat(b.episode) || 0))
              .map(ep => {
                const epAudio = ep.audio || { names: ['Русская озвучка'], order: [0] };
                return {
                  episode: String(ep.episode),
                  id: ep.id,
                  videoKey: ep.videoKey,
                  title: ep.title || `Серия ${ep.episode}`,
                  duration: Number(ep.duration || 0),
                  hls: appendToken(ep.hls),
                  dash: appendToken(ep.dash),
                  dasha: appendToken(ep.dasha),
                  audio: epAudio,
                  audioNames: Array.isArray(epAudio.names) ? epAudio.names : ['Русская озвучка'],
                  cc: Array.isArray(ep.cc) ? ep.cc : [],
                  sections: Array.isArray(ep.sections) ? ep.sections : [],
                  preview: ep.preview || defaultPreview
                };
              })
          })).sort((a, b) => (Number(a.season) || 0) - (Number(b.season) || 0));

          const targetSeasonNum = Number(season) || (normalizedSeasons[0] && normalizedSeasons[0].season) || 1;
          const activeSeasonObj = normalizedSeasons.find(s => s.season === targetSeasonNum) || normalizedSeasons[0];
          const targetEpStr = String(episode || '1');
          const activeEpObj = (activeSeasonObj && activeSeasonObj.episodes.find(e => e.episode === targetEpStr)) ||
                              (activeSeasonObj && activeSeasonObj.episodes[0]) || null;

          return {
            lift_id: cleanId,
            kind: 'series',
            isSeries: true,
            unixTime,
            streamToken,
            embedUrl,
            rawHtml: html,
            activeSeason: activeSeasonObj ? activeSeasonObj.season : 1,
            activeEpisode: activeEpObj ? activeEpObj.episode : '1',
            source: activeEpObj || null,
            hlsStreamUrl: activeEpObj?.hls || '',
            dashStreamUrl: activeEpObj?.dash || activeEpObj?.dasha || '',
            audioTracks: activeEpObj?.audioNames || ['Русская озвучка'],
            subtitles: activeEpObj?.cc || [],
            sections: activeEpObj?.sections || [],
            seasons: normalizedSeasons
          };
        }
      }
    }

    // Одиночный фильм: извлекаем hls, dash, dasha, audio, cc, sections
    const hlsMatch = mkSegment.match(/hls:\s*"([^"]+)"/);
    const dashMatch = mkSegment.match(/dash:\s*"([^"]+)"/);
    const dashaMatch = mkSegment.match(/dasha:\s*"([^"]+)"/);
    const audioMatch = mkSegment.match(/audio:\s*(\{[^\n\r]+\})/);
    const ccMatch = mkSegment.match(/cc:\s*(\[[^\n\r]*\])/);
    const sectionsMatch = mkSegment.match(/sections:\s*(\[[^\n\r]*\])/);
    const titleMatch = mkSegment.match(/title:\s*"([^"]+)"/);
    const videoKeyMatch = mkSegment.match(/var\s+videoKey\s*=\s*(\d+)/);

    let audio = { names: ['Дубляж'], order: [0] };
    if (audioMatch) {
      try { audio = JSON.parse(audioMatch[1]); } catch (_) { /* storm-monolith handled */ void _; }
    }
    let cc = [];
    if (ccMatch) {
      try { cc = JSON.parse(ccMatch[1]); } catch (_) { /* storm-monolith handled */ void _; }
    }
    let sections = [];
    if (sectionsMatch) {
      try { sections = JSON.parse(sectionsMatch[1]); } catch (_) { /* storm-monolith handled */ void _; }
    }

    const movieSource = {
      title: titleMatch ? titleMatch[1] : '',
      videoKey: videoKeyMatch ? Number(videoKeyMatch[1]) : 0,
      hls: hlsMatch ? appendToken(hlsMatch[1]) : '',
      dash: dashMatch ? appendToken(dashMatch[1]) : '',
      dasha: dashaMatch ? appendToken(dashaMatch[1]) : '',
      audio,
      cc,
      sections,
      preview: defaultPreview
    };

    return {
      lift_id: cleanId,
      kind: 'movie',
      isSeries: false,
      unixTime,
      streamToken,
      embedUrl,
      rawHtml: html,
      source: movieSource,
      hlsStreamUrl: movieSource.hls || '',
      dashStreamUrl: movieSource.dash || movieSource.dasha || '',
      audioTracks: Array.isArray(audio.names) ? audio.names : ['Дубляж'],
      subtitles: cc,
      sections,
      seasons: []
    };
  } catch (err) {
    console.warn('[Lift Stream Extract Error]:', err.message);
    return null;
  }
}

const CODEC_ALIAS_MAP = {
  hls: 'hls',
  av1: 'av1',
  av01: 'av1',
  hevc: 'hevc',
  h265: 'hevc',
  'h.265': 'hevc',
  x265: 'hevc',
  hev1: 'hevc',
  hvc1: 'hevc',
  vp9: 'vp9',
  vp09: 'vp9',
  avc: 'avc',
  avc1: 'avc',
  avc3: 'avc',
  h264: 'avc',
  'h.264': 'avc',
  x264: 'avc'
};

export function resolveClientCodecCapabilities({
  userAgent = '',
  preferCodecs = '',
  noDv,
  maxAvcFps,
  tv,
  isTv
} = {}) {
  const ua = String(userAgent || '');
  const isAndroidWebView = /;\s*wv\)/i.test(ua);
  const isExplicitTv = tv === true || tv === 1 || String(tv || '').toLowerCase() === '1' || String(tv || '').toLowerCase() === 'true' || isTv === true;
  const isAndroidTv = isExplicitTv || isAndroidWebView || /AndroidTV|Android\s*TV|AFT[A-Z0-9]|Kickpi|KP1|S905Y4|Amlogic|GoogleTV|BRAVIA/i.test(ua);

  const rawList = Array.isArray(preferCodecs)
    ? preferCodecs
    : String(preferCodecs || '').split(',');
  const normalizedCodecs = [];
  for (const item of rawList) {
    const key = CODEC_ALIAS_MAP[String(item || '').trim().toLowerCase()];
    if (key && !normalizedCodecs.includes(key)) {
      normalizedCodecs.push(key);
    }
  }
  const effectivePreferCodecs = normalizedCodecs.length > 0
    ? normalizedCodecs
    : (isAndroidTv ? ['av1', 'hevc', 'vp9', 'avc'] : ['av1', 'hevc', 'vp9', 'avc']);

  let effectiveNoDv = isAndroidTv;
  if (noDv === true || noDv === 1 || String(noDv || '').toLowerCase() === '1' || String(noDv || '').toLowerCase() === 'true') {
    effectiveNoDv = true;
  } else if (noDv === false || noDv === 0 || String(noDv || '').toLowerCase() === '0' || String(noDv || '').toLowerCase() === 'false') {
    effectiveNoDv = false;
  }

  const parsedAvcFps = Number(maxAvcFps);
  const effectiveMaxAvcFps = (Number.isFinite(parsedAvcFps) && parsedAvcFps > 0)
    ? parsedAvcFps
    : (isAndroidTv ? 30 : 0);

  return {
    isAndroidTv,
    isAndroidWebView,
    preferCodecs: effectivePreferCodecs,
    noDv: effectiveNoDv,
    maxAvcFps: effectiveMaxAvcFps
  };
}

function parseManifestFrameRate(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const frac = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round((num / den) * 1000) / 1000;
    }
  }
  const val = Number(s);
  if (Number.isFinite(val) && val > 0 && val <= 240) {
    return Math.round(val * 1000) / 1000;
  }
  return null;
}

export function classifyManifestCodec(rawCodecs = '', protocol = 'hls', rawHint = '', rawFrameRate = '') {
  const codecText = String(rawCodecs || '');
  const hintText = String(rawHint || '');
  const combined = `${codecText} ${hintText}`;

  const isDolbyVision = /\b(dvhe|dvh1|dva1|dvav|dav1)\b|dolby[\s._-]*vision|(?:^|[\s._\-\[\(/])(?:dovi|dv)(?:$|[\s._\-\]\)/&])/i.test(combined);

  let videoCodec = null;
  let codecKey = 'avc';
  if (/\b(av01|av1|dav1)\b/i.test(combined)) {
    videoCodec = 'AV1';
    codecKey = 'av1';
  } else if (/\b(hvc1|hev1|hevc|h\.?265|x265|dvhe|dvh1)\b/i.test(combined)) {
    videoCodec = 'HEVC';
    codecKey = 'hevc';
  } else if (/\b(vp09|vp9)\b/i.test(combined)) {
    videoCodec = 'VP9';
    codecKey = 'vp9';
  } else if (/\b(avc1|avc3|h\.?264|x264|dva1|dvav)\b/i.test(combined)) {
    videoCodec = 'H.264';
    codecKey = 'avc';
  } else if (protocol === 'dasha') {
    videoCodec = 'AV1';
    codecKey = 'av1';
  } else if (protocol === 'dash') {
    videoCodec = 'VP9';
    codecKey = 'vp9';
  } else {
    videoCodec = 'H.264';
    codecKey = 'avc';
  }

  let hdrFormat = 'SDR';
  if (/hdr\s*10\s*(?:\+|plus)|smpte2094/i.test(combined)) {
    hdrFormat = isDolbyVision ? 'Dolby Vision + HDR10+' : 'HDR10+';
  } else if (/video-range=pq|smpte2084|\bhdr\s*10\b/i.test(combined)) {
    hdrFormat = isDolbyVision ? 'Dolby Vision + HDR10' : 'HDR10';
  } else if (/video-range=hlg|arib-std-b67|\bhlg\b/i.test(combined)) {
    hdrFormat = isDolbyVision ? 'Dolby Vision + HLG' : 'HLG';
  } else if (isDolbyVision) {
    hdrFormat = 'Dolby Vision';
  }

  let audioCodec = null;
  if (/ec-3[^\s,"]*joc|dolby[\s._-]*atmos|\batmos\b/i.test(combined)) {
    audioCodec = 'Dolby Atmos';
  } else if (/\b(ec-3|eac3|e-ac-3|dd\+)\b/i.test(combined)) {
    audioCodec = 'E-AC-3';
  } else if (/\b(ac-3|ac3|dd5\.?1)\b/i.test(combined)) {
    audioCodec = 'AC-3';
  } else if (/\b(dtsc|dtse|dtsh|dtsl|dts)\b/i.test(combined)) {
    audioCodec = 'DTS';
  } else if (/\bopus\b/i.test(combined)) {
    audioCodec = 'Opus';
  } else if (/\bmp4a\b|\baac\b/i.test(combined)) {
    audioCodec = 'AAC';
  }

  const fps = parseManifestFrameRate(rawFrameRate);

  return {
    codecKey,
    codec_meta: {
      videoCodec,
      hdrFormat,
      isDolbyVision,
      audioCodec,
      fps
    }
  };
}

function scoreStreamCandidate(cand, caps) {
  const preferList = Array.isArray(caps?.preferCodecs) && caps.preferCodecs.length > 0
    ? caps.preferCodecs
    : ['av1', 'hevc', 'vp9', 'avc'];
  const codecKey = cand.codecKey || 'avc';
  const height = Number(cand.height || 0);
  const fps = Number(cand.codec_meta?.fps || 0);
  const isDv = Boolean(cand.codec_meta?.isDolbyVision);
  const isDvOnly = Boolean(cand.isDolbyVisionOnly || (isDv && cand.codec_meta?.hdrFormat === 'Dolby Vision'));

  let score = 0;
  if (preferList[0] === 'hls' && (cand.protocol === 'hls' || cand.kind === 'hls' || cand.manifestKind === 'hls')) {
    score += 750;
  }
  const prefIdx = preferList.indexOf(codecKey);
  if (prefIdx !== -1) {
    score += (preferList.length - prefIdx) * 120;
  }

  // Kickpi KP1 / Android TV 4K@60 preference: AV1 / HEVC / VP9 ahead of H.264
  if (height >= 2160) {
    if (codecKey === 'av1') score += 160;
    else if (codecKey === 'hevc') score += 140;
    else if (codecKey === 'vp9') score += 120;
    else if (codecKey === 'avc') score -= 180;
  }
  if (fps >= 50) {
    if (codecKey === 'av1' || codecKey === 'hevc' || codecKey === 'vp9') {
      score += 90;
    }
  }
  if (caps?.maxAvcFps > 0 && codecKey === 'avc' && height >= 2160) {
    if (fps > caps.maxAvcFps || fps === 0) {
      score -= 400;
    }
  }
  if (caps?.noDv && isDvOnly) {
    score -= 10000;
  } else if (caps?.noDv && isDv) {
    score -= 250;
  }
  if (cand.isFastEdge) score += 25;
  return score;
}

export function orderLiftManifests(manifestEntries = [], capabilities = {}) {
  const caps = capabilities && capabilities.preferCodecs
    ? capabilities
    : resolveClientCodecCapabilities(capabilities);
  const filtered = (Array.isArray(manifestEntries) ? manifestEntries : []).filter((entry) => {
    if (!entry || !entry.url) return false;
    if (caps.noDv && entry.isDolbyVisionOnly) return false;
    return true;
  });

  return filtered
    .map((entry) => ({
      ...entry,
      _score: scoreStreamCandidate(entry, caps)
    }))
    .sort((a, b) => b._score - a._score)
    .map(({ _score, ...rest }) => rest);
}

/**
 * Парсинг реальных видео-качеств (360p..4K) и аудиодорожек из HLS (master.m3u8) и DASH (.mpd)
 * для модального окна выбора качества и озвучки перед скачиванием или просмотром
 */
export async function getLiftDownloadAndStreamOptions(liftId, opts = {}) {
  let effectiveLiftId = liftId;
  let effectiveOpts = opts || {};
  if (liftId && typeof liftId === 'object') {
    effectiveOpts = liftId;
    effectiveLiftId = liftId.liftId || liftId.lift_id || '';
  }

  const {
    season = '',
    episode = '',
    userAgent = '',
    preferCodecs = '',
    noDv,
    maxAvcFps
  } = effectiveOpts;

  const caps = resolveClientCodecCapabilities({
    userAgent,
    preferCodecs,
    noDv,
    maxAvcFps
  });

  const data = await extractLiftStreamData(effectiveLiftId, { season, episode, userAgent });
  if (!data || !data.source) return null;

  const src = data.source;
  const audioNames = (src.audio && Array.isArray(src.audio.names)) ? src.audio.names : ['Русская озвучка'];

  const candidatesByHeight = new Map();
  const audioTracks = audioNames.map((name, idx) => ({
    id: idx + 1,
    track: idx,
    name,
    title: name,
    language: /eng|orig|kor|jap|jpn/i.test(name) ? 'en' : 'ru',
    hlsUri: '',
    selected: idx === 0
  }));

  const cipheredHls = src.hls ? buildLiftCdnCipherUrl(src.hls, data.unixTime) : '';
  const cipheredDash = src.dash ? buildLiftCdnCipherUrl(src.dash, data.unixTime) : '';
  const cipheredDasha = src.dasha ? buildLiftCdnCipherUrl(src.dasha, data.unixTime) : '';
  const cdnHeaders = userAgent ? { 'User-Agent': userAgent } : {};

  const pushCandidate = (stdHeight, candidate) => {
    if (caps.noDv && candidate.isDolbyVisionOnly) return;
    if (!candidatesByHeight.has(stdHeight)) {
      candidatesByHeight.set(stdHeight, []);
    }
    candidatesByHeight.get(stdHeight).push(candidate);
  };

  const manifestStats = {
    hls: { found: false, nonDvCount: 0, dvOnlyCount: 0, maxWidth: 0, maxHeight: 0, maxBandwidth: 0, maxFps: 0, sampleMeta: null, codecKey: 'avc' },
    dash: { found: false, nonDvCount: 0, dvOnlyCount: 0, maxWidth: 0, maxHeight: 0, maxBandwidth: 0, maxFps: 0, sampleMeta: null, codecKey: 'vp9' },
    dasha: { found: false, nonDvCount: 0, dvOnlyCount: 0, maxWidth: 0, maxHeight: 0, maxBandwidth: 0, maxFps: 0, sampleMeta: null, codecKey: 'av1' }
  };

  const parseDashManifest = async (manifestUrl, kind) => {
    if (!manifestUrl) return;
    try {
      const mpdRes = await liftRequestRaw(manifestUrl, {
        origin: 'https://embed.liftw.ws',
        referer: 'https://embed.liftw.ws/',
        headers: cdnHeaders,
        timeout: 4500
      });
      if (!mpdRes.ok) return;
      const mpd = mpdRes.text();
      if (!mpd.includes('<Representation')) return;

      const stat = manifestStats[kind];
      stat.found = true;
      const mpdHdrHint = [
        /smpte2094|hdr10\+/i.test(mpd) ? 'HDR10+' : '',
        /smpte2084|transfercharacteristics[^>]*value="16"/i.test(mpd) ? 'HDR10' : '',
        /arib-std-b67|transfercharacteristics[^>]*value="18"/i.test(mpd) ? 'HLG' : '',
        /dolby[\s._-]*vision|dvhe|dvh1|dav1/i.test(mpd) ? 'Dolby Vision' : ''
      ].filter(Boolean).join(' ');

      const repRegex = /<Representation[^>]+>/g;
      let m;
      while ((m = repRegex.exec(mpd)) !== null) {
        const tag = m[0];
        const wMatch = tag.match(/\bwidth="(\d+)"/);
        const hMatch = tag.match(/\bheight="(\d+)"/);
        const bwMatch = tag.match(/\bbandwidth="(\d+)"/);
        const codecMatch = tag.match(/codecs="([^"]+)"/);
        const fpsMatch = tag.match(/frameRate="([^"]+)"/);
        if (wMatch && hMatch) {
          const width = Number(wMatch[1]);
          const height = Number(hMatch[1]);
          const stdHeight = normalizeStandardHeight(width, height);
          const classified = classifyManifestCodec(
            codecMatch ? codecMatch[1] : '',
            kind,
            `${manifestUrl} ${mpdHdrHint}`,
            fpsMatch ? fpsMatch[1] : ''
          );
          const isDvOnly = classified.codec_meta.isDolbyVision && classified.codec_meta.hdrFormat === 'Dolby Vision';
          if (isDvOnly) stat.dvOnlyCount++;
          else stat.nonDvCount++;

          const bwVal = bwMatch ? Number(bwMatch[1]) : 0;
          if (bwVal > stat.maxBandwidth) stat.maxBandwidth = bwVal;
          if (width > stat.maxWidth) stat.maxWidth = width;

          if (stdHeight >= stat.maxHeight) {
            stat.maxHeight = stdHeight;
            stat.maxFps = Math.max(stat.maxFps, Number(classified.codec_meta.fps || 0));
            stat.sampleMeta = classified.codec_meta;
            stat.codecKey = classified.codecKey;
          }

          pushCandidate(stdHeight, {
            height: stdHeight,
            resolution: `${width}x${height}`,
            rawResolution: `${width}x${height}`,
            label: qualityTitleByHeight(stdHeight),
            codec: `${classified.codec_meta.videoCodec} (${kind === 'dasha' ? 'DASH AV1' : 'DASH'})`,
            codecKey: classified.codecKey,
            codec_meta: classified.codec_meta,
            isDolbyVisionOnly: isDvOnly,
            bandwidth: bwMatch ? Number(bwMatch[1]) : 0,
            protocol: 'dash',
            manifestKind: kind,
            is_4k: stdHeight >= 2160,
            isFastEdge: manifestUrl.includes('x-bc.interkh.com'),
            url: manifestUrl,
            hlsUrl: cipheredHls || '',
            dashUrl: cipheredDash || manifestUrl,
            dashaUrl: cipheredDasha || ''
          });
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  };

  // Парсим HLS master.m3u8, DASH (.mpd) и DASH AV1 (dasha .mpd) параллельно через шифрованный /x-en-x/ шлюз CDN
  await Promise.all([
    (async () => {
      if (!cipheredHls) return;
      try {
        const hlsRes = await liftRequestRaw(cipheredHls, {
          origin: 'https://embed.liftw.ws',
          referer: 'https://embed.liftw.ws/',
          headers: cdnHeaders,
          timeout: 4500
        });
        if (hlsRes.ok) {
          const m3u8 = hlsRes.text();
          if (m3u8.includes('#EXTM3U')) {
            const stat = manifestStats.hls;
            stat.found = true;
            const lines = m3u8.split(/\r?\n/);

            // Предпочитаем стабильный узел x-bc.interkh.com (failover-audio-0) для прямого воспроизведения в VLC / IINA / PotPlayer
            let audioPrimaryIdx = 0;
            let audioFailoverIdx = 0;
            for (const line of lines) {
              if (line.startsWith('#EXT-X-MEDIA:TYPE=AUDIO')) {
                const uriMatch = line.match(/URI="([^"]+)"/);
                if (!uriMatch) continue;
                const resolvedAudioUri = uriMatch[1].startsWith('http') ? uriMatch[1] : new URL(uriMatch[1], cipheredHls).toString();
                if (line.includes('GROUP-ID="failover-audio-0"') && audioTracks[audioFailoverIdx]) {
                  audioTracks[audioFailoverIdx].hlsUri = resolvedAudioUri;
                  audioFailoverIdx++;
                } else if (line.includes('GROUP-ID="audio0"') && audioTracks[audioPrimaryIdx]) {
                  if (!audioTracks[audioPrimaryIdx].hlsUri) {
                    audioTracks[audioPrimaryIdx].hlsUri = resolvedAudioUri;
                  }
                  audioPrimaryIdx++;
                }
              }
            }

            for (let i = 0; i < lines.length; i++) {
              const line = lines[i];
              if (line.startsWith('#EXT-X-STREAM-INF:')) {
                const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/);
                const bwMatch = line.match(/BANDWIDTH=(\d+)/);
                const codecsMatch = line.match(/CODECS="([^"]+)"/);
                const fpsMatch = line.match(/FRAME-RATE=([\d.]+)/);
                const videoRangeMatch = line.match(/VIDEO-RANGE=([A-Z0-9_-]+)/i);
                const rawNext = (lines[i + 1] || '').trim();
                const streamUrl = rawNext.startsWith('http') ? rawNext : (rawNext ? new URL(rawNext, cipheredHls).toString() : '');
                if (resMatch && streamUrl) {
                  const width = Number(resMatch[1]);
                  const height = Number(resMatch[2]);
                  const stdHeight = normalizeStandardHeight(width, height);
                  const isFastEdge = streamUrl.includes('x-bc.interkh.com');
                  const rangeHint = videoRangeMatch ? `VIDEO-RANGE=${videoRangeMatch[1]}` : '';
                  const classified = classifyManifestCodec(
                    codecsMatch ? codecsMatch[1] : '',
                    'hls',
                    `${streamUrl} ${rangeHint}`,
                    fpsMatch ? fpsMatch[1] : ''
                  );
                  const isDvOnly = classified.codec_meta.isDolbyVision && classified.codec_meta.hdrFormat === 'Dolby Vision';
                  if (isDvOnly) stat.dvOnlyCount++;
                  else stat.nonDvCount++;

                  const bwVal = bwMatch ? Number(bwMatch[1]) : 0;
                  if (bwVal > stat.maxBandwidth) stat.maxBandwidth = bwVal;
                  if (width > stat.maxWidth) stat.maxWidth = width;

                  if (stdHeight >= stat.maxHeight) {
                    stat.maxHeight = stdHeight;
                    stat.maxFps = Math.max(stat.maxFps, Number(classified.codec_meta.fps || 0));
                    stat.sampleMeta = classified.codec_meta;
                    stat.codecKey = classified.codecKey;
                  }

                  pushCandidate(stdHeight, {
                    height: stdHeight,
                    resolution: `${width}x${height}`,
                    rawResolution: `${width}x${height}`,
                    label: qualityTitleByHeight(stdHeight),
                    codec: `${classified.codec_meta.videoCodec} (HLS)`,
                    codecKey: classified.codecKey,
                    codec_meta: classified.codec_meta,
                    isDolbyVisionOnly: isDvOnly,
                    bandwidth: bwMatch ? Number(bwMatch[1]) : 0,
                    protocol: 'hls',
                    manifestKind: 'hls',
                    is_4k: stdHeight >= 2160,
                    isFastEdge,
                    url: streamUrl,
                    hlsUrl: streamUrl,
                    dashUrl: cipheredDash || cipheredDasha || '',
                    dashaUrl: cipheredDasha || ''
                  });
                }
              }
            }
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    })(),
    parseDashManifest(cipheredDash, 'dash'),
    cipheredDasha && cipheredDasha !== cipheredDash
      ? parseDashManifest(cipheredDasha, 'dasha')
      : Promise.resolve()
  ]);

  const qualitiesMap = new Map();
  for (const [stdHeight, list] of candidatesByHeight.entries()) {
    const sorted = [...list].sort((a, b) => scoreStreamCandidate(b, caps) - scoreStreamCandidate(a, caps));
    const best = sorted[0];
    if (!best) continue;
    const bestHls = sorted.find(c => c.protocol === 'hls');
    const bestDash = sorted.find(c => c.manifestKind === 'dash');
    const bestDasha = sorted.find(c => c.manifestKind === 'dasha');
    const codecBadges = Array.from(new Set(sorted.map(c => c.codec).filter(Boolean)));
    const maxBandwidth = sorted.reduce((acc, c) => Math.max(acc, Number(c.bandwidth || 0)), 0);

    qualitiesMap.set(stdHeight, {
      height: best.height,
      resolution: best.resolution,
      rawResolution: best.rawResolution,
      label: best.label,
      codec: codecBadges.length > 1 ? codecBadges.join(' + ') : best.codec,
      primaryCodec: best.codec_meta?.videoCodec || 'H.264',
      codec_meta: best.codec_meta,
      bandwidth: maxBandwidth,
      protocol: best.protocol,
      manifestKind: best.manifestKind,
      is_4k: best.is_4k,
      url: best.url,
      hlsUrl: bestHls?.hlsUrl || cipheredHls || '',
      dashUrl: bestDash?.url || cipheredDash || bestDasha?.url || cipheredDasha || '',
      dashaUrl: bestDasha?.url || cipheredDasha || ''
    });
  }

  const rawManifests = [];
  if (cipheredDasha || src.dasha) {
    const dashaUrl = cipheredDasha || src.dasha;
    const st = manifestStats.dasha;
    const fallbackClass = classifyManifestCodec('', 'dasha', dashaUrl);
    const meta = st.sampleMeta || fallbackClass.codec_meta;
    const isDvOnly = (st.dvOnlyCount > 0 && st.nonDvCount === 0) || (meta.isDolbyVision && meta.hdrFormat === 'Dolby Vision');
    rawManifests.push({
      kind: 'dasha',
      protocol: 'dash',
      codec: meta.videoCodec || 'AV1',
      codecKey: st.codecKey || 'av1',
      width: st.maxWidth || 0,
      height: st.maxHeight || 0,
      maxBandwidth: st.maxBandwidth || 0,
      parsed: Boolean(st.found),
      url: dashaUrl,
      isDolbyVisionOnly: isDvOnly,
      codec_meta: meta
    });
  }
  if (cipheredDash || src.dash) {
    const dashUrlVal = cipheredDash || src.dash;
    const st = manifestStats.dash;
    const fallbackClass = classifyManifestCodec('', 'dash', dashUrlVal);
    const meta = st.sampleMeta || fallbackClass.codec_meta;
    const isDvOnly = (st.dvOnlyCount > 0 && st.nonDvCount === 0) || (meta.isDolbyVision && meta.hdrFormat === 'Dolby Vision');
    rawManifests.push({
      kind: 'dash',
      protocol: 'dash',
      codec: meta.videoCodec || 'VP9',
      codecKey: st.codecKey || 'vp9',
      width: st.maxWidth || 0,
      height: st.maxHeight || 0,
      maxBandwidth: st.maxBandwidth || 0,
      parsed: Boolean(st.found),
      url: dashUrlVal,
      isDolbyVisionOnly: isDvOnly,
      codec_meta: meta
    });
  }
  if (cipheredHls || src.hls) {
    const hlsUrlVal = cipheredHls || src.hls;
    const st = manifestStats.hls;
    const fallbackClass = classifyManifestCodec('', 'hls', hlsUrlVal);
    const meta = st.sampleMeta || fallbackClass.codec_meta;
    const isDvOnly = (st.dvOnlyCount > 0 && st.nonDvCount === 0) || (meta.isDolbyVision && meta.hdrFormat === 'Dolby Vision');
    rawManifests.push({
      kind: 'hls',
      protocol: 'hls',
      codec: meta.videoCodec || 'H.264',
      codecKey: st.codecKey || 'avc',
      width: st.maxWidth || 0,
      height: st.maxHeight || 0,
      maxBandwidth: st.maxBandwidth || 0,
      parsed: Boolean(st.found),
      url: hlsUrlVal,
      isDolbyVisionOnly: isDvOnly,
      codec_meta: meta
    });
  }

  const orderedManifests = orderLiftManifests(rawManifests, caps);
  const preferredManifest = orderedManifests[0] || null;

  const parsedStatsList = [manifestStats.dasha, manifestStats.dash, manifestStats.hls].filter(s => s.found);
  const maxParsedHeight = parsedStatsList.reduce((acc, s) => Math.max(acc, Number(s.maxHeight || 0)), 0);
  const maxParsedWidth = parsedStatsList.reduce((acc, s) => Math.max(acc, Number(s.maxWidth || 0)), 0);
  const maxParsedBandwidth = parsedStatsList.reduce((acc, s) => Math.max(acc, Number(s.maxBandwidth || 0)), 0);
  const bestParsedStat = parsedStatsList.sort((a, b) => (b.maxHeight - a.maxHeight) || (b.maxBandwidth - a.maxBandwidth))[0] || null;
  const bestParsedCodec = bestParsedStat?.sampleMeta?.videoCodec || bestParsedStat?.codecKey || '';

  const streamQualityInfo = classifyMediaQuality({
    rawQuality: '',
    title: src.title || '',
    streamUrl: preferredManifest?.url || cipheredHls || cipheredDash || cipheredDasha || '',
    audioTracks: audioNames,
    maxWidth: maxParsedWidth,
    maxHeight: maxParsedHeight,
    maxBandwidth: maxParsedBandwidth,
    codec: bestParsedCodec,
    isSeries: Boolean(data.isSeries),
    mediaType: data.isSeries ? 'series' : 'movie',
    source: 'lift'
  });

  if (qualitiesMap.size === 0 && (preferredManifest?.url || cipheredHls || cipheredDash || cipheredDasha)) {
    const baseStream = preferredManifest?.url || cipheredDasha || cipheredDash || cipheredHls;
    const baseProto = preferredManifest?.protocol || (cipheredDasha || cipheredDash ? 'dash' : 'hls');
    const baseMeta = preferredManifest?.codec_meta || {
      videoCodec: baseProto === 'dash' ? 'AV1' : 'H.264',
      hdrFormat: 'SDR',
      isDolbyVision: false,
      audioCodec: null,
      fps: null
    };
    qualitiesMap.set(1080, {
      height: 1080,
      resolution: '1920x1080',
      rawResolution: '1920x1080',
      label: 'Full HD (1080p)',
      codec: `${baseMeta.videoCodec || 'H.264'} (${baseProto.toUpperCase()})`,
      primaryCodec: baseMeta.videoCodec || 'H.264',
      codec_meta: baseMeta,
      bandwidth: 6800000,
      protocol: baseProto,
      is_4k: false,
      url: baseStream,
      hlsUrl: cipheredHls || baseStream,
      dashUrl: cipheredDash || cipheredDasha || '',
      dashaUrl: cipheredDasha || ''
    });
    qualitiesMap.set(720, {
      height: 720,
      resolution: '1280x720',
      rawResolution: '1280x720',
      label: 'HD (720p)',
      codec: 'H.264 (HLS)',
      primaryCodec: 'H.264',
      codec_meta: { videoCodec: 'H.264', hdrFormat: 'SDR', isDolbyVision: false, audioCodec: null, fps: null },
      bandwidth: 3400000,
      protocol: 'hls',
      is_4k: false,
      url: cipheredHls || baseStream,
      hlsUrl: cipheredHls || baseStream,
      dashUrl: cipheredDash || cipheredDasha || '',
      dashaUrl: cipheredDasha || ''
    });
  }

  const videoQualities = Array.from(qualitiesMap.values()).sort((a, b) => b.height - a.height);
  if (videoQualities.length > 0) {
    videoQualities[0].selected = true;
  }

  // Нормализуем субтитры (.vtt), чтобы всегда были и name/label, и url/src
  const normalizedSubtitles = (Array.isArray(src.cc) ? src.cc : []).map((sub, idx) => {
    const rawUrl = String(sub.url || sub.src || '').trim();
    const fullUrl = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl;
    const label = String(sub.name || sub.label || `Субтитры #${idx + 1}`).trim();
    const lang = /рус|rus|ru/i.test(label) ? 'ru' : (/укр|ukr|uk/i.test(label) ? 'uk' : 'en');
    return {
      id: idx + 1,
      name: label,
      label,
      url: fullUrl,
      src: fullUrl,
      lang
    };
  }).filter(s => Boolean(s.url));

  const effectiveDashUrl = orderedManifests.find(m => m.kind === 'dasha')?.url ||
    orderedManifests.find(m => m.kind === 'dash')?.url ||
    cipheredDash || cipheredDasha || src.dash || src.dasha;
  const effectiveHlsUrl = orderedManifests.find(m => m.kind === 'hls')?.url || cipheredHls || src.hls;

  return {
    ok: true,
    lift_id: data.lift_id,
    kind: data.kind,
    activeSeason: data.activeSeason || null,
    activeEpisode: data.activeEpisode || null,
    hlsUrl: effectiveHlsUrl,
    dashUrl: effectiveDashUrl,
    hlsMasterUrl: effectiveHlsUrl,
    dashManifestUrl: orderedManifests.find(m => m.kind === 'dash')?.url || cipheredDash || src.dash,
    dashaManifestUrl: orderedManifests.find(m => m.kind === 'dasha')?.url || cipheredDasha || src.dasha,
    manifests: orderedManifests,
    preferredManifest,
    clientCapabilities: caps,
    maxWidth: maxParsedWidth,
    maxHeight: maxParsedHeight,
    maxBandwidth: maxParsedBandwidth,
    primaryCodec: bestParsedCodec,
    quality_info: streamQualityInfo,
    quality_tier: streamQualityInfo.quality_tier,
    quality_badge: streamQualityInfo.quality_badge,
    is_verified_4k: streamQualityInfo.is_verified_4k,
    is_cam_or_ts: streamQualityInfo.is_cam_or_ts,
    has_betting_ad_dub: streamQualityInfo.has_betting_ad_dub,
    qualities: videoQualities,
    videoQualities,
    voiceovers: audioTracks,
    audioTracks,
    subtitles: normalizedSubtitles,
    sections: Array.isArray(src.seasons) ? [] : (src.sections || []),
    preview: src.preview || null,
    thumbnailsVtt: src.preview?.src || '',
    seasons: (data.seasons || []).map(s => ({
      season: s.season,
      episodes: s.episodes.map(e => e.episode)
    }))
  };
}

function normalizeStandardHeight(width, height) {
  const maxDim = Math.max(Number(width) || 0, Number(height) || 0);
  if (maxDim >= 3200 || height >= 1800) return 2160;
  if (maxDim >= 2400 || height >= 1300) return 1440;
  if (maxDim >= 1750 || height >= 950) return 1080;
  if (maxDim >= 1150 || height >= 640) return 720;
  if (maxDim >= 800 || height >= 440) return 480;
  return 360;
}

function qualityTitleByHeight(height) {
  const h = Number(height || 0);
  if (h >= 2160) return '4K Ultra HD (2160p)';
  if (h >= 1440) return 'QHD 2K (1440p)';
  if (h >= 1080) return 'Full HD (1080p)';
  if (h >= 720) return 'HD (720p)';
  if (h >= 480) return 'SD (480p)';
  return `${h}p`;
}
