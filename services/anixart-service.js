import { getCache, setCache } from '../db.js';
import { resolveCanonicalYear, resolveCanonicalGenres, resolveCanonicalMediaType, normalizeAnimeFranchiseTitle, extractSeasonNumberFromTitle } from './canonical-media-intel.js';
import { classifyMediaQuality, normalizeCanonicalMediaType } from './quality-intel.js';

const ANIXART_API_BASE = 'https://api-s.anixsekai.com';
const ANIXART_UA = 'AnixartApp/9.0 BETA 19-26073118 (Android 9; SDK 28; x86_64; ROG ASUS AI2201_B; ru)';
const ANIXART_TIMEOUT_MS = 8000;

const FilterSortType = {
  SortDateUpdate: 0,
  SortGrade: 1,
  SortYear: 2,
  SortPopular: 3
};

const ReleaseCategory = {
  Series: 1,
  Movie: 2
};

async function anixartRequest(endpointPath, { method = 'GET', body = undefined, apiV2 = false, timeoutMs = ANIXART_TIMEOUT_MS } = {}) {
  const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const url = `${ANIXART_API_BASE}${cleanPath}`;
  const headers = {
    'User-Agent': ANIXART_UA,
    'Accept': 'application/json'
  };
  if (apiV2) {
    headers['API-Version'] = 'v2';
  }
  const init = {
    method,
    headers,
    signal: AbortSignal.timeout(timeoutMs)
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new Error(`AniXart HTTP ${response.status} (${cleanPath})`);
  }
  const text = await response.text();
  if (!text || !text.trim()) {
    throw new Error(`AniXart empty response (${cleanPath})`);
  }
  return JSON.parse(text);
}

/**
 * Преобразование объекта релиза AniXart в единый формат STORM MULTIMEDIA
 */
function formatAnimeRelease(rel) {
  if (!rel) return null;

  // Извлекаем название
  const title = rel.title_ru || rel.title_original || rel.title_alt || rel.title || 'Аниме релиз';
  const origTitle = rel.title_original || rel.title_alt || '';

  // Извлекаем постер: поддерживаем как static.anixart.tv (короткие коды), так и s3.anixmirai.com (UUID с .jpg)
  let rawPoster = '';
  const rawImgField = String(rel.image || rel.poster || '').trim();
  if (rawImgField) {
    if (rawImgField.startsWith('http')) {
      rawPoster = rawImgField;
      if (/\/posters\/[a-z0-9-]+$/i.test(rawPoster) && !/\.(?:jpg|jpeg|png|webp)$/i.test(rawPoster)) {
        rawPoster += '.jpg';
      }
    } else {
      const posterCode = rawImgField.replace(/\.jpg$/i, '').trim();
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(posterCode);
      rawPoster = isUuid
        ? `https://s3.anixmirai.com/posters/${posterCode}.jpg`
        : `https://static.anixart.tv/posters/${posterCode}.jpg`;
    }
  }
  if (!rawPoster && rel.screenshot_images && rel.screenshot_images.length > 0) {
    rawPoster = rel.screenshot_images[0];
  }

  const isMov = rel.category?.id === 2 || rel.category?.name === 'Фильм';
  const cleanTitle = isMov ? title.trim() : (normalizeAnimeFranchiseTitle(title.trim(), true) || title.trim());
  const cleanOrig = isMov ? origTitle.trim() : (normalizeAnimeFranchiseTitle(origTitle.trim(), true) || origTitle.trim());
  const detectedSeason = isMov ? 1 : extractSeasonNumberFromTitle(title, true, origTitle);
  const poster = rawPoster
    ? `/api/media/image-proxy?url=${encodeURIComponent(rawPoster)}&title=${encodeURIComponent(cleanTitle)}&orig=${encodeURIComponent(cleanOrig)}`
    : 'assets/favicon.svg';

  let rawYear = String(rel.year || '').trim();
  if (rawYear === '0') rawYear = '';
  const resolvedYear = resolveCanonicalYear(cleanTitle, '', '', '', rawYear) || rawYear || '';
  const canonicalGenres = resolveCanonicalGenres(cleanTitle, 'anime', rel.description || '', rel.genres);
  const mediaType = normalizeCanonicalMediaType(
    isMov
      ? 'anime-movie'
      : resolveCanonicalMediaType(cleanTitle, '', 'anime-series', canonicalGenres, {
          source: 'anixart',
          episodes_released: rel.episodes_released || 0,
          episodes_total: rel.episodes_total || 0
        })
  );

  const rawStatusName = String(rel.status?.name || '').trim();
  const hasReleasedEpisodes = Number(rel.episodes_released || 0) > 0;
  const parsedAnixYear = parseInt(resolvedYear, 10) || 0;
  const isUpcomingAnix = !hasReleasedEpisodes && Boolean(
    rel.status?.id === 3 ||
    /анонс|ожидается|скоро|anons|upcoming/i.test(rawStatusName) ||
    parsedAnixYear > new Date().getFullYear()
  );

  // Не хардкодим HD 1080p на кинотеатральные аниме-фильмы без подтверждения качества
  const rawQuality = String(rel.quality || '').trim() || (!isMov && hasReleasedEpisodes && !isUpcomingAnix ? '1080p' : '');
  const qualityInfo = classifyMediaQuality({
    rawQuality,
    title: cleanTitle,
    isUpcoming: isUpcomingAnix,
    isSeries: mediaType === 'anime-series',
    mediaType,
    source: 'anixart'
  });

  return {
    id: String(rel.id),
    source: 'anixart',
    title: cleanTitle,
    raw_release_title: title.trim(),
    detected_season: detectedSeason,
    original_title: cleanOrig,
    poster,
    year: resolvedYear,
    rating: typeof rel.grade === 'number' ? Math.round(rel.grade * 10) / 10 : (typeof rel.rating === 'number' ? Math.round(rel.rating / 1000) / 10 : 0),
    media_type: mediaType,
    is_upcoming: isUpcomingAnix,
    raw_quality: rawQuality,
    quality: isUpcomingAnix ? 'Ожидается' : (qualityInfo.quality_badge || ''),
    quality_tier: qualityInfo.quality_tier,
    quality_badge: qualityInfo.quality_badge,
    quality_label: qualityInfo.quality_label,
    is_cam_or_ts: qualityInfo.is_cam_or_ts,
    is_verified_4k: qualityInfo.is_verified_4k,
    is4K: qualityInfo.is_verified_4k,
    quality_verified: qualityInfo.quality_tier !== 'unknown',
    quality_info: qualityInfo,
    status: isUpcomingAnix ? 'Анонс' : (rawStatusName || 'Вышел'),
    category: mediaType === 'anime-movie' ? 'Аниме-фильм' : 'Аниме-сериал',
    episodes_released: rel.episodes_released || 0,
    episodes_total: rel.episodes_total || 0,
    genres: canonicalGenres,
    studio: rel.studio || '',
    description: rel.description || '',
    country: rel.country || 'Япония',
    director: rel.director || '',
    voiceovers_count: rel.voiceovers_count || 0,
    screenshots: rel.screenshot_images || []
  };
}

/**
 * Получение подборок аниме из AniXart
 * Категории: popular, new, anime-movies, anime-series, top-rated
 */
export async function getAnixartDiscover(category = 'popular', page = 0) {
  const pageNum = parseInt(page, 10) || 0;
  const cacheKey = `discover_v3_${category}_page_${pageNum}`;
  const cached = getCache('anixart', cacheKey);
  if (cached) return cached;

  try {
    let res;

    switch (category) {
      case 'new':
        // Сортировка по дате обновления (Новинки)
        res = await anixartRequest(`/filter/${pageNum}`, {
          method: 'POST',
          body: { sort: FilterSortType.SortDateUpdate }
        });
        break;

      case 'anime-movies':
        // Только полнометражные аниме-фильмы
        res = await anixartRequest(`/filter/${pageNum}`, {
          method: 'POST',
          body: {
            category_id: ReleaseCategory.Movie,
            sort: FilterSortType.SortPopular
          }
        });
        break;

      case 'anime-series':
        // Только аниме-сериалы
        res = await anixartRequest(`/filter/${pageNum}`, {
          method: 'POST',
          body: {
            category_id: ReleaseCategory.Series,
            sort: FilterSortType.SortPopular
          }
        });
        break;

      case 'top-rated':
        // По оценке зрителей
        res = await anixartRequest(`/filter/${pageNum}`, {
          method: 'POST',
          body: { sort: FilterSortType.SortGrade }
        });
        break;

      case 'popular':
      default:
        // Популярные онгоинги и сериалы
        res = await anixartRequest(`/discover/watching/${pageNum}`, {
          method: 'POST'
        });
        if (!res?.content || res.content.length === 0) {
          res = await anixartRequest(`/filter/${pageNum}`, {
            method: 'POST',
            body: { sort: FilterSortType.SortPopular }
          });
        }
        break;
    }

    const rawList = res?.content || res?.releases || [];
    const items = rawList.map(formatAnimeRelease).filter(it => it && it.title !== 'Без названия');

    const result = {
      page: pageNum,
      category,
      total_count: res?.total_count || items.length,
      total_pages: res?.total_page_count || 1,
      items
    };

    setCache('anixart', cacheKey, result, 1800); // 30 минут
    return result;
  } catch (err) {
    console.error(`[AniXart] Ошибка получения подборки ${category}:`, err.message);
    return { page: pageNum, category, total_count: 0, total_pages: 0, items: [] };
  }
}

/**
 * Полнотекстовый поиск аниме в AniXart
 */
export async function searchAnixart(query, page = 0) {
  if (!query || !query.trim()) return { items: [], total_count: 0 };

  const pageNum = parseInt(page, 10) || 0;
  const cleanQuery = query.trim();
  const cacheKey = `search_v3_${cleanQuery.toLowerCase()}_page_${pageNum}`;
  const cached = getCache('anixart', cacheKey);
  if (cached) return cached;

  try {
    const res = await anixartRequest(`/search/releases/${pageNum}`, {
      method: 'POST',
      body: { query: cleanQuery },
      apiV2: true
    });
    const rawList = res?.releases || res?.content || [];
    const items = rawList.map(formatAnimeRelease).filter(Boolean);

    const result = {
      page: pageNum,
      query: cleanQuery,
      total_count: res?.total_count || items.length,
      total_pages: res?.total_page_count || 1,
      items
    };

    setCache('anixart', cacheKey, result, 900); // 15 минут
    return result;
  } catch (err) {
    console.error(`[AniXart] Ошибка поиска по запросу "${cleanQuery}":`, err.message);
    return { page: pageNum, query: cleanQuery, total_count: 0, total_pages: 0, items: [] };
  }
}

/**
 * Получение детальной информации о релизе AniXart и доступных озвучек
 */
export async function getAnixartReleaseDetails(releaseId) {
  const numId = parseInt(releaseId, 10);
  if (!numId) return null;

  const cacheKey = `details_v2_${numId}`;
  const cached = getCache('anixart', cacheKey);
  if (cached) return cached;

  try {
    const releaseRes = await anixartRequest(`/release/${numId}`);
    const rel = releaseRes?.release || releaseRes;
    const baseFormatted = formatAnimeRelease(rel);
    if (!baseFormatted) return null;

    // Получаем озвучки (AniLibria, AniDUB, SovetRomantica, Persona99, Студийная Банда и др.)
    let voiceovers = [];
    try {
      const typesRes = await anixartRequest(`/episode/${numId}`);
      if (typesRes?.types && Array.isArray(typesRes.types)) {
        voiceovers = typesRes.types.map(t => ({
          id: t.id,
          name: t.name,
          icon: t.icon || '',
          episodes_count: t.episodes_count || 0,
          is_sub: !!t.is_sub
        }));
      }
    } catch (e) {
      console.warn(`[AniXart] Не удалось загрузить типы озвучек для ${numId}:`, e.message);
    }

    // Скриншоты
    const screenshots = (rel.screenshots || rel.screenshot_images || []).map(s => {
      if (typeof s === 'string') return s;
      return s.url || s.image || '';
    }).filter(Boolean);

    let seasons = [];
    let seasonIdsMap = {};
    if (baseFormatted.media_type !== 'anime-movie' && baseFormatted.title) {
      try {
        const searchSibs = await searchAnixart(baseFormatted.title, 0);
        const normTarget = baseFormatted.title.toLowerCase().replace(/ё/g, 'е').trim();
        const siblings = (searchSibs?.items || []).filter(it => {
          if (!it || it.media_type === 'anime-movie') return false;
          const itNorm = normalizeAnimeFranchiseTitle(it.title || '', true).toLowerCase().replace(/ё/g, 'е').trim();
          return itNorm === normTarget;
        });
        if (siblings.length > 1) {
          siblings.sort((a, b) => (Number(a.year || 9999) - Number(b.year || 9999)) || (Number(a.id) - Number(b.id)));
          seasons = siblings.map((sib, idx) => {
            const sNum = idx + 1;
            seasonIdsMap[sNum] = String(sib.id);
            return {
              season_number: sNum,
              name: `Сезон ${sNum}`,
              release_id: String(sib.id),
              year: String(sib.year || ''),
              episode_count: Number(sib.episodes_released || sib.episodes_total || 12),
              overview: sib.description || baseFormatted.description
            };
          });
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    const result = {
      ...baseFormatted,
      screenshots,
      voiceovers,
      ...(seasons.length > 1 ? { seasons, anixart_season_ids: seasonIdsMap } : {}),
      kinobox_query: `${baseFormatted.title} ${baseFormatted.year}`.trim()
    };

    setCache('anixart', cacheKey, result, 3600); // 1 час
    return result;
  } catch (err) {
    console.error(`[AniXart] Ошибка получения деталей релиза ${releaseId}:`, err.message);
    return null;
  }
}

/**
 * Получение списка серий конкретной озвучки со ВСЕМИ доступными источниками (Kodik, Libria, Sibnet и др.)
 */
export async function getAnixartEpisodes(releaseId, typeId) {
  const numReleaseId = parseInt(releaseId, 10);
  const numTypeId = parseInt(typeId, 10);
  if (!numReleaseId || !numTypeId) return [];

  const cacheKey = `episodes_v2_${numReleaseId}_${numTypeId}`;
  const cached = getCache('anixart', cacheKey);
  if (cached) return cached;

  try {
    const sourcesRes = await anixartRequest(`/episode/${numReleaseId}/${numTypeId}`);
    const sources = Array.isArray(sourcesRes?.sources) ? sourcesRes.sources : [];
    if (!sources.length) return [];

    const scoreSource = (s) => {
      const name = String(s?.name || '').toLowerCase();
      if (name.includes('kodik')) return 0;
      if (name.includes('libria') || name.includes('anilibria')) return 1;
      if (name.includes('sibnet')) return 2;
      return 3;
    };
    const orderedSources = sources
      .filter(s => s && s.id !== undefined && s.id !== null)
      .slice()
      .sort((a, b) => scoreSource(a) - scoreSource(b))
      .slice(0, 8);

    const settled = await Promise.allSettled(
      orderedSources.map(async (candidateSource) => {
        const episodesRes = await anixartRequest(
          `/episode/${numReleaseId}/${numTypeId}/${candidateSource.id}`,
          { timeoutMs: 4500 }
        );
        const rawEpisodes = Array.isArray(episodesRes?.episodes) ? episodesRes.episodes : [];
        return { source: candidateSource, rawEpisodes };
      })
    );

    const byPosition = new Map();
    for (const outcome of settled) {
      if (outcome.status !== 'fulfilled') continue;
      const { source: candidateSource, rawEpisodes } = outcome.value;
      if (!rawEpisodes || rawEpisodes.length === 0) continue;

      rawEpisodes.forEach((ep, idx) => {
        let finalUrl = String(ep?.url || '').trim();
        if (!finalUrl) return;
        if (finalUrl.startsWith('//')) {
          finalUrl = 'https:' + finalUrl;
        }
        const pos = Number(ep?.position) || (idx + 1);
        const sourceEntry = {
          source_id: candidateSource.id,
          source_name: candidateSource.name || 'AniXart',
          url: finalUrl,
          is_iframe: Boolean(ep?.iframe),
          quality: ep?.quality || 0
        };

        if (!byPosition.has(pos)) {
          byPosition.set(pos, {
            position: pos,
            name: ep?.name || `${pos} серия`,
            url: finalUrl,
            is_iframe: Boolean(ep?.iframe),
            quality: ep?.quality || 0,
            source_name: sourceEntry.source_name,
            sources: [sourceEntry]
          });
        } else {
          const existing = byPosition.get(pos);
          if (!existing.sources.some(s => s.url === finalUrl)) {
            existing.sources.push(sourceEntry);
          }
        }
      });
    }

    const episodes = Array.from(byPosition.values()).sort((a, b) => a.position - b.position);
    if (episodes.length > 0) {
      setCache('anixart', cacheKey, episodes, 1800); // 30 минут
    }
    return episodes;
  } catch (err) {
    console.error(`[AniXart] Ошибка получения серий для ${releaseId} (type ${typeId}):`, err.message);
    return [];
  }
}
