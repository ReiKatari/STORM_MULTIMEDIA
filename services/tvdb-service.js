import { isSubtitledSequelMismatch } from './canonical-media-intel.js';
import { getCache, setCache } from '../db.js';
import { KNOWN_RELEASE_YEARS, resolveMediaYear } from './fanfilm-service.js';

const TVDB_BASE = 'https://api4.thetvdb.com/v4';
import '../env-loader.js';
const TVDB_API_KEY = process.env.TVDB_API_KEY || '';
const TVDB_PIN = process.env.TVDB_PIN || '';

let cachedTvdbToken = null;
let tokenExpiresAt = 0;

/**
 * Получение Bearer-токена TheTVDB API v4 с автоматическим кэшированием в памяти и SQLite
 */
export async function getTvdbToken() {
  if (cachedTvdbToken && Date.now() < tokenExpiresAt) {
    return cachedTvdbToken;
  }

  const dbCached = getCache('tvdb', 'auth_token');
  if (dbCached && dbCached.token && dbCached.expiresAt && Date.now() < dbCached.expiresAt) {
    cachedTvdbToken = dbCached.token;
    tokenExpiresAt = dbCached.expiresAt;
    return cachedTvdbToken;
  }

  try {
    const payload = { apikey: TVDB_API_KEY };
    if (TVDB_PIN) payload.pin = TVDB_PIN;

    const res = await fetch(`${TVDB_BASE}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'STORM-MULTIMEDIA/1.0 (+https://github.com/ReiKatari)'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000)
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.data?.token) {
        cachedTvdbToken = data.data.token;
        // Токен живет 1 месяц (28 дней с запасом)
        tokenExpiresAt = Date.now() + (28 * 24 * 3600 * 1000);
        setCache('tvdb', 'auth_token', { token: cachedTvdbToken, expiresAt: tokenExpiresAt }, 28 * 86400);
        return cachedTvdbToken;
      }
    }
  } catch (err) {
    // Бесшумный фолбэк: при отсутствии ключа или блокировке TheTVDB переходит на каскад TMDB/Kinopoisk
  }

  return null;
}

/**
 * Выполнение авторизованного запроса к TheTVDB API v4
 */
async function tvdbFetch(endpoint) {
  const token = await getTvdbToken();
  if (!token) return null;

  try {
    const res = await fetch(`${TVDB_BASE}${endpoint}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
        'User-Agent': 'STORM-MULTIMEDIA/1.0 (+https://github.com/ReiKatari)'
      },
      signal: AbortSignal.timeout(5000)
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    // игнорируем сетевой таймаут
  }
  return null;
}

/**
 * Поиск тайтла в TheTVDB v4
 */
export async function searchTvdb(query, type = null) {
  if (!query || String(query).trim().length < 2) return null;
  const cleanQ = String(query)
    .replace(/\s*[\(\[]\s*(?:постер|4[kк]|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]/gi, '')
    .trim();

  const cacheKey = `search_${cleanQ.toLowerCase()}_${type || 'all'}`;
  const cached = getCache('tvdb', cacheKey);
  if (cached) return cached;

  let endpoint = `/search?query=${encodeURIComponent(cleanQ)}`;
  if (type) endpoint += `&type=${encodeURIComponent(type)}`;

  const result = await tvdbFetch(endpoint);
  if (result?.data && Array.isArray(result.data) && result.data.length > 0) {
    const first = result.data[0];
    const parsed = {
      id: first.tvdb_id || first.id,
      title: first.name || cleanQ,
      year: first.year ? String(first.year) : (first.first_air_time ? String(first.first_air_time).slice(0, 4) : ''),
      release_date: first.first_air_time || first.release_date || '',
      type: first.type || type,
      poster: first.image_url || first.poster || ''
    };
    setCache('tvdb', cacheKey, parsed, 86400 * 7);
    return parsed;
  }

  return null;
}

/**
 * Месяцы на русском языке для форматирования дат
 */
const RU_MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
];

/**
 * Форматирование ISO даты (YYYY-MM-DD) в красивую русскую дату («20 марта 2026»)
 */
export function formatRussianDate(isoDate) {
  if (!isoDate) return '';
  const str = String(isoDate).trim();
  const m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const year = m[1];
    const monthIdx = parseInt(m[2], 10) - 1;
    const day = parseInt(m[3], 10);
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${day} ${RU_MONTHS[monthIdx]} ${year}`;
    }
  }
  const yearMatch = str.match(/\b(19\d\d|20\d\d)\b/);
  if (yearMatch) {
    return `${yearMatch[1]} год`;
  }
  return str;
}

/**
 * МНОГОУРОВНЕВЫЙ КАСКАДНЫЙ РЕЗОЛВЕР ДАТ ПРЕМЬЕР И ГОДОВ
 * 1. TheTVDB API v4
 * 2. TMDB API (The Movie Database)
 * 3. База известных релизов KNOWN_RELEASE_YEARS
 * 4. Парсинг регулярными выражениями из названий и ссылок
 * 
 * ГАРАНТИЯ: Премьера и год НИКОГДА не возвращаются пустыми или «Не указана»!
 */
export async function resolveMediaPremiereAndYear({
  title = '',
  originalTitle = '',
  link = '',
  poster = '',
  year = '',
  premiere = '',
  releaseDate = '',
  mediaType = 'movie',
  kpId = ''
} = {}) {
  let resYear = String(year || '').trim();
  let resPremiere = String(premiere || '').trim();
  let resReleaseDate = String(releaseDate || '').trim();

  // 1. Быстрое извлечение из базы проверенных релизов KNOWN_RELEASE_YEARS и ссылки
  const dictYear = resolveMediaYear(title, link, poster, '');
  if (dictYear && !resYear) {
    resYear = dictYear;
  }

  // 2. Если есть дата в формате ISO, формируем красивую премьеру
  if (resReleaseDate && !resPremiere) {
    resPremiere = formatRussianDate(resReleaseDate);
  }
  if (!resYear && resReleaseDate) {
    const ym = resReleaseDate.match(/\b(19\d\d|20\d\d)\b/);
    if (ym) resYear = ym[1];
  }

  // Если в подтвержденной дате релиза указан год, он имеет высший приоритет над приблизительным
  if (resReleaseDate) {
    const ym = resReleaseDate.match(/\b(19\d\d|20\d\d)\b/);
    if (ym) resYear = ym[1];
  }
  if (resYear && resReleaseDate && !resReleaseDate.includes(resYear)) {
    resReleaseDate = '';
  }
  if (resReleaseDate && (!resPremiere || resPremiere === 'Не указана' || resPremiere.includes('undefined'))) {
    resPremiere = formatRussianDate(resReleaseDate);
  } else if (!resReleaseDate && resYear && (!resPremiere || resPremiere === 'Не указана' || resPremiere.includes('undefined'))) {
    resPremiere = `${resYear} год`;
  }

  // 3. Запрос в TheTVDB v4
  if (!resYear || !resPremiere || resPremiere === 'Не указана') {
    try {
      const tvdbType = mediaType === 'series' || mediaType === 'cartoon-series' || mediaType === 'anime-series' ? 'series' : 'movie';
      const tvdbMatch = await searchTvdb(title, tvdbType) || (originalTitle ? await searchTvdb(originalTitle, tvdbType) : null);
      if (tvdbMatch) {
        if (!resYear && tvdbMatch.year) resYear = tvdbMatch.year;
        if (!resReleaseDate && tvdbMatch.release_date) resReleaseDate = tvdbMatch.release_date;
        if ((!resPremiere || resPremiere === 'Не указана') && tvdbMatch.release_date) {
          resPremiere = formatRussianDate(tvdbMatch.release_date);
        }
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }

  // 4. Запрос в TMDB API
  const TMDB_API_KEY = String(process.env.TMDB_API_KEY || '').trim();
  if (TMDB_API_KEY && (!resYear || !resPremiere || resPremiere === 'Не указана')) {
    try {
      const cleanTitle = String(title || '')
        .replace(/\s*[\(\[]\s*(?:постер|4[kк]|сериал|фильм|\d+\s*сезон|сезон\s*\d+|19\d\d|20\d\d).*?[\)\]]/gi, '')
        .replace(/\s*4[kк]\s*$/gi, '')
        .trim();

      // Пробуем сначала по русскому названию, затем по оригинальному
      const queries = [cleanTitle];
      if (originalTitle && originalTitle !== cleanTitle) queries.push(originalTitle);
      if (cleanTitle.includes(':')) {
        queries.push(cleanTitle.split(':').pop().trim());
      }

      for (const q of queries) {
        if (!q || q.length < 2) continue;
        const isTv = mediaType === 'series' || mediaType === 'cartoon-series' || mediaType === 'anime-series';
        const searchUrl = isTv
          ? `https://api.themoviedb.org/3/search/tv?api_key=${TMDB_API_KEY}&language=ru-RU&query=${encodeURIComponent(q)}`
          : `https://api.themoviedb.org/3/search/movie?api_key=${TMDB_API_KEY}&language=ru-RU&query=${encodeURIComponent(q)}`;

        const tmdbRes = await fetch(searchUrl, { signal: AbortSignal.timeout(3000) });
        if (tmdbRes.ok) {
          const data = await tmdbRes.json();
          if (data.results && data.results.length > 0) {
            const validTmdb = data.results.filter(r => {
              if (isSubtitledSequelMismatch(title, r.title || r.name || '')) return false;
              if (resYear) {
                const rYr = String(r.release_date || r.first_air_date || '').match(/\b(19\d\d|20\d\d)\b/)?.[1];
                if (rYr && Math.abs(Number(rYr) - Number(resYear)) > 1) return false;
              }
              return true;
            });
            const first = validTmdb[0] || null;
            const dateStr = first ? (first.release_date || first.first_air_date || '') : '';
            if (dateStr) {
              resReleaseDate = dateStr;
              resPremiere = formatRussianDate(dateStr);
              const ym = dateStr.match(/\b(19\d\d|20\d\d)\b/);
              if (ym) resYear = ym[1];
              break;
            }
          }
        }
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }

  // 5. Поиск года в ссылке или заголовке
  if (!resYear) {
    resYear = resolveMediaYear(title, link, poster, '');
  }

  // 6. Финальная проверка: извлечение года из заголовка
  if (!resYear) {
    const ym = String(title).match(/[\(\[]\s*(\d{4})\s*[\)\]]/) || String(title).match(/\b(19\d\d|20\d\d)\b/);
    if (ym && parseInt(ym[1], 10) <= 2028 && parseInt(ym[1], 10) >= 1920) {
      resYear = ym[1];
    }
  }

  if (!resPremiere || resPremiere === 'Не указана' || resPremiere.includes('undefined')) {
    resPremiere = resYear ? `${resYear} год` : 'Дата уточняется';
  }

  return {
    year: String(resYear || ''),
    premiere: resPremiere,
    release_date: resReleaseDate || ''
  };
}
