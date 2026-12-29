/**
 * Универсальный мультиплеерный шлюз Kinobox и прямые стриминговые источники
 * Позволяет воспроизводить фильмы, сериалы, мультфильмы и аниме через агрегаторы плееров:
 * AniXart, AniLibria, Kodik, Lift, Alloha, Collaps, HDRezka, FanFilm4K, Videocdn, Kinobox
 */

import {
  classifyMediaQuality,
  scorePlayerSourceCandidate,
  normalizeCanonicalMediaType
} from './quality-intel.js';
import { isBalancerDegraded } from './balancer-health.js';

const KINOBOX_CACHE_TTL_MS = 15 * 60 * 1000;
const KINOBOX_CACHE_MAX_ENTRIES = 400;
const _kinoboxPlayersCache = new Map();

function setKinoboxCache(key, value) {
  if (_kinoboxPlayersCache.has(key)) _kinoboxPlayersCache.delete(key);
  _kinoboxPlayersCache.set(key, { value, ts: Date.now() });
  if (_kinoboxPlayersCache.size > KINOBOX_CACHE_MAX_ENTRIES) {
    const oldest = _kinoboxPlayersCache.keys().next().value;
    if (oldest !== undefined) _kinoboxPlayersCache.delete(oldest);
  }
}

function getKinoboxCache(key) {
  const entry = _kinoboxPlayersCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > KINOBOX_CACHE_TTL_MS) {
    _kinoboxPlayersCache.delete(key);
    return null;
  }
  _kinoboxPlayersCache.delete(key);
  _kinoboxPlayersCache.set(key, entry);
  return entry.value;
}

function normalizeKinoboxBalancerKey(rawType = '') {
  const s = String(rawType || '').toLowerCase().trim();
  if (!s) return 'kinobox';
  if (s.includes('alloha')) return 'alloha';
  if (s.includes('collaps') || s.includes('allplay')) return 'collaps';
  if (s.includes('rezka') || s.includes('hdrezka')) return 'hdrezka';
  if (s.includes('kodik')) return 'kodik';
  if (s.includes('videocdn') || s.includes('lumex') || s.includes('cdnmovies') || s.includes('vibix') || s.includes('turbo') || s.includes('ashdi')) return 'videocdn';
  if (s.includes('bazon')) return 'bazon';
  if (s.includes('vidsrc')) return 'vidsrc';
  return s.replace(/[^a-z0-9_]+/g, '');
}

/**
 * Приоритет источников воспроизведения по типу контента (базовый tie-breaker):
 * - Аниме: AniXart -> AniLibria HLS -> Kodik -> Kinobox -> Lift -> HDRezka/Alloha/Collaps -> VK/RuTube -> WebTorrent
 * - Кино и сериалы: Lift -> FanFilm4K / Alloha / Collaps / HDRezka -> VideoCDN -> Kinobox -> VK/RuTube -> WebTorrent
 */
export function getPlayerPriorityRank(player, { isAnime = false, mediaType = '', isRussian = false } = {}) {
  if (!player) return 999;
  const id = String(player.id || player.balancer || '').toLowerCase().trim();
  const type = String(player.type || '').toLowerCase().trim();
  const normMt = mediaType ? normalizeCanonicalMediaType(mediaType) : (isAnime ? 'anime-series' : 'movie');

  if (isAnime || normMt === 'anime-series' || normMt === 'anime-movie') {
    if (id === 'anixart_stream' || id === 'anixart') return 10;
    if (id === 'anilibria_hls' || id === 'anilibria' || (type === 'hls' && id.includes('anilibria'))) return 20;
    if (id === 'kodik_direct' || id === 'kodik') return 30;
    if (id === 'kinobox_universal' || id === 'kinobox' || id === 'kinobox_all') return 40;
    if (id === 'lift_adfree' || id === 'lift') return 50;
    if (id === 'hdrezka_stream' || id === 'hdrezka') return 60;
    if (id === 'alloha_stream' || id === 'alloha') return 62;
    if (id === 'collaps_stream' || id === 'collaps') return 64;
    if (id === 'shikimori_stream' || id === 'shikimori') return 68;
    if (id === 'vk_video_stream' || id === 'vk_video') return 75;
    if (id === 'rutube_stream' || id === 'rutube') return 78;
    if (id === 'webtorrent' || type === 'webtorrent') return 90;
    return 85;
  }

  if (normMt === 'show') {
    if (id === 'rutube_stream' || id === 'rutube' || id === 'rutube_direct_hls') return 10;
    if (id === 'vk_video_stream' || id === 'vk_video') return 20;
    if (id === 'lift_adfree' || id === 'lift') return 30;
    if (id === 'alloha_stream' || id === 'alloha') return 40;
    if (id === 'collaps_stream' || id === 'collaps') return 50;
    if (id === 'hdrezka_stream' || id === 'hdrezka') return 60;
    if (id === 'kinobox_universal' || id === 'kinobox') return 70;
    return 85;
  }

  if (isRussian) {
    if (id === 'lift_adfree' || id === 'lift') return 10;
    if (id === 'rutube_stream' || id === 'rutube' || id === 'rutube_direct_hls') return 20;
    if (id === 'vk_video_stream' || id === 'vk_video') return 30;
    if (id === 'alloha_stream' || id === 'alloha') return 40;
    if (id === 'collaps_stream' || id === 'collaps') return 50;
    if (id === 'hdrezka_stream' || id === 'hdrezka') return 60;
    return 80;
  }

  if (normMt === 'series' || normMt === 'cartoon-series') {
    if (id === 'lift_adfree' || id === 'lift') return 10;
    if (id === 'hdrezka_stream' || id === 'hdrezka') return 20;
    if (id === 'alloha_stream' || id === 'alloha') return 30;
    if (id === 'collaps_stream' || id === 'collaps') return 40;
    if (id === 'fanfilm4k_uhd' || id === 'fanfilm_4k') return 50;
    if (id === 'videocdn_stream' || id === 'videocdn') return 60;
    if (id === 'kinobox_universal' || id === 'kinobox' || id === 'kinobox_all') return 70;
    if (id === 'vk_video_stream' || id === 'vk_video') return 80;
    if (id === 'rutube_stream' || id === 'rutube' || id === 'rutube_direct_hls') return 82;
    if (id === 'kodik_direct' || id === 'kodik') return 85;
    if (id === 'webtorrent' || type === 'webtorrent') return 95;
    return 90;
  }

  if (id === 'lift_adfree' || id === 'lift') return 10;
  if (id === 'fanfilm4k_uhd' || id === 'fanfilm_4k') return 20;
  if (id === 'alloha_stream' || id === 'alloha') return 30;
  if (id === 'collaps_stream' || id === 'collaps') return 40;
  if (id === 'hdrezka_stream' || id === 'hdrezka') return 50;
  if (id === 'videocdn_stream' || id === 'videocdn') return 60;
  if (id === 'kinobox_universal' || id === 'kinobox' || id === 'kinobox_all') return 70;
  if (id === 'vk_video_stream' || id === 'vk_video') return 80;
  if (id === 'rutube_stream' || id === 'rutube' || id === 'rutube_direct_hls') return 82;
  if (id === 'kodik_direct' || id === 'kodik') return 85;
  if (id === 'rhs_stream' || id === 'rhs') return 86;
  if (id === 'bazon_stream' || id === 'bazon') return 87;
  if (id === 'vidsrc_player' || id === 'vidsrc') return 88;
  if (id === 'webtorrent' || type === 'webtorrent') return 95;
  return 90;
}

/**
 * Живой запрос к API балансеров Kinobox (Alloha / Collaps / HDRezka / VideoCDN / Kodik)
 * Возвращает список реальных рабочих iframe-плееров с сохранением raw_quality, translations и quality_info.
 */
export async function getKinoboxPlayers({
  kp_id = '',
  imdb_id = '',
  title = '',
  original_title = '',
  year = '',
  media_type = '',
  release_window = null,
  timeoutMs = 2400
} = {}) {
  const cleanKp = String(kp_id || '').replace(/^kp_/i, '').trim();
  const numericKp = /^\d{3,10}$/.test(cleanKp) ? cleanKp : '';
  const cleanImdb = /^tt\d{5,10}$/i.test(String(imdb_id || '').trim()) ? String(imdb_id).trim() : '';
  const cleanTitle = String(title || '').replace(/\s*\(\d{4}\)\s*$/i, '').trim();
  const cleanOrig = String(original_title || '').replace(/\s*\(\d{4}\)\s*$/i, '').trim();

  if (!numericKp && !cleanImdb && !cleanTitle && !cleanOrig) {
    return [];
  }

  const cacheKey = `${numericKp}|${cleanImdb}|${cleanTitle.toLowerCase()}|${cleanOrig.toLowerCase()}|${year || ''}`;
  const cached = getKinoboxCache(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams();
  if (numericKp) {
    params.set('kinopoisk', numericKp);
  }
  if (cleanImdb) {
    params.set('imdb', cleanImdb);
  }
  if (!numericKp && !cleanImdb) {
    params.set('title', cleanTitle || cleanOrig);
  } else if (cleanTitle) {
    params.set('title', cleanTitle);
  }

  const endpoints = [
    `https://kinobox.tv/api/players?${params.toString()}`,
    `https://api.kinobox.tv/api/players?${params.toString()}`
  ];

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Referer': 'https://kinobox.tv/',
    'Origin': 'https://kinobox.tv'
  };

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        headers,
        signal: AbortSignal.timeout(Math.max(1200, Math.min(timeoutMs, 3500)))
      });
      if (!res.ok) continue;
      const json = await res.json();
      const rawList = Array.isArray(json)
        ? json
        : (Array.isArray(json?.data) ? json.data : (Array.isArray(json?.players) ? json.players : []));

      const normalized = [];
      for (const entry of rawList) {
        if (!entry || typeof entry !== 'object') continue;
        let iframeUrl = String(entry.iframeUrl || entry.iframe_url || entry.url || '').trim();
        if (!iframeUrl) continue;
        if (iframeUrl.startsWith('//')) iframeUrl = `https:${iframeUrl}`;
        if (!/^https?:\/\//i.test(iframeUrl)) continue;
        if (iframeUrl.includes('do=search')) continue;

        const rawType = String(entry.type || entry.source || entry.name || 'kinobox').trim();
        const balancer = normalizeKinoboxBalancerKey(rawType);
        const rawQuality = String(entry.quality || '').trim();
        const translations = Array.isArray(entry.translations) ? entry.translations : [];
        const qualityInfo = classifyMediaQuality({
          rawQuality,
          title: cleanTitle,
          streamUrl: iframeUrl,
          audioTracks: translations,
          translations,
          releaseWindow: release_window,
          mediaType: media_type || 'movie',
          source: balancer
        });

        normalized.push({
          balancer,
          source: rawType,
          iframeUrl,
          raw_quality: rawQuality,
          quality: qualityInfo.quality_badge || rawQuality,
          translations,
          quality_info: qualityInfo,
          quality_tier: qualityInfo.quality_tier,
          quality_badge: qualityInfo.quality_badge,
          is_cam_or_ts: qualityInfo.is_cam_or_ts,
          is_verified_4k: qualityInfo.is_verified_4k,
          has_betting_ad_dub: qualityInfo.has_betting_ad_dub,
          degraded: isBalancerDegraded(balancer)
        });
      }

      if (normalized.length > 0) {
        setKinoboxCache(cacheKey, normalized);
        return normalized;
      }
    } catch (_) {
      // Переходим к следующему зеркалу при таймауте или сетевой ошибке
    }
  }

  setKinoboxCache(cacheKey, []);
  return [];
}

/**
 * Генерация конфигурации мультиплеера по Kinopoisk ID или названию
 */
export function getKinoboxPlayerConfig(params = {}) {
  const { kp_id, imdb_id, title, query } = params;
  const cleanQ = (title || query || '').trim();
  const kpParam = kp_id ? `&kp_id=${encodeURIComponent(kp_id)}` : '';
  const imdbParam = imdb_id ? `&imdb_id=${encodeURIComponent(imdb_id)}` : '';
  const url = `/api/player/kinobox-embed?balancer=kinobox&title=${encodeURIComponent(cleanQ)}${kpParam}${imdbParam}`;

  return {
    id: 'kinobox_universal',
    name: 'Kinobox Мультиплеер (Kodik, Collaps, Alloha, HDRezka, Videocdn)',
    type: 'kinobox',
    kp_id: kp_id || '',
    imdb_id: imdb_id || '',
    title: title || query || '',
    url,
    sources: [
      { name: 'Alloha', description: 'Стабильные потоки и адаптивное качество видео' },
      { name: 'Collaps', description: 'Фильмы и зарубежные сериалы в адаптивном качестве' },
      { name: 'HDRezka', description: 'Официальные студийные переводы и авторские озвучки' },
      { name: 'Kodik', description: 'Огромная база аниме, дорам и сериалов с озвучками' },
      { name: 'Videocdn', description: 'Популярные новинки кинопроката и сериалы' }
    ]
  };
}

function detectIsRussianContent(countries, originalLanguage) {
  if (String(originalLanguage || '').toLowerCase().trim() === 'ru') return true;
  const cStr = (Array.isArray(countries) ? countries.join(' ') : String(countries || '')).toLowerCase();
  return /росси|russia|ссср|ussr|беларус|казахстан|\bru\b|\bsu\b/i.test(cStr);
}

/**
 * Получение расширенного набора плееров с Quality-First + Media-Type-Aware ранжированием.
 * Generic-карточки НЕ заявляют ложный верифицированный 4K до проверки реального потока.
 */
export function getAvailablePlayers({
  id,
  kp_id,
  imdb_id,
  lift_id,
  anixart_id,
  shikimori_id,
  title,
  original_title,
  year,
  media_type,
  genres,
  countries,
  original_language,
  is_russian,
  source,
  fanfilm_4k_url,
  fanfilm_hd_url,
  trailer_url,
  is_upcoming,
  device_profile,
  quality_map
}) {
  const players = [];

  // Очистка названия: удаляем 4K, 4К, (год), лишние хвосты
  let rawTitle = (title || '').trim();
  rawTitle = rawTitle.replace(/\s*[\(\[]?\s*4[KkКк]\s*(?:Ultra\s*HD|UHD)?\s*[\)\]]?/gi, '');
  rawTitle = rawTitle.replace(/\s*\(\d{4}\)\s*$/i, '').trim();
  const cleanTitle = rawTitle.replace(/[-\u2013\u2014/]\s*$/, '').trim();
  const safeTitle = encodeURIComponent(cleanTitle || rawTitle);
  const safeOrigTitle = original_title ? encodeURIComponent(String(original_title).trim()) : '';
  const releaseYear = year ? String(year).trim() : '';

  const isAnime = media_type === 'anime-movie' || media_type === 'anime-movies' || media_type === 'anime-series' || media_type === 'anime' ||
    source === 'anilibria' || source === 'anixart' || source === 'shikimori' || Boolean(anixart_id) || Boolean(shikimori_id) ||
    (genres && (Array.isArray(genres) ? genres.some(g => String(g).toLowerCase().includes('аним')) : String(genres).toLowerCase().includes('аним')));
  const normalizedMediaType = normalizeCanonicalMediaType(
    media_type || (isAnime ? 'anime-series' : 'movie'),
    isAnime ? 'anime-series' : 'movie'
  );
  const isSeries = normalizedMediaType === 'series' || normalizedMediaType === 'cartoon-series' || normalizedMediaType === 'anime-series' || normalizedMediaType === 'show';
  const isRussian = typeof is_russian === 'boolean' ? is_russian : detectIsRussianContent(countries, original_language);
  const episodeParam = isSeries ? '&season=1&episode=1' : '';

  const resolvedLiftId = lift_id
    ? String(lift_id).replace(/^lift_/i, '').trim()
    : (source === 'lift' && kp_id ? String(kp_id).replace(/^lift_/i, '').trim() : '');
  const liftIdParam = resolvedLiftId && /^\d+$/.test(resolvedLiftId) ? `&lift_id=${encodeURIComponent(resolvedLiftId)}` : '';
  const resolvedAnixartId = anixart_id
    ? String(anixart_id).replace(/^anix_/i, '').trim()
    : (source === 'anixart' && id ? String(id).replace(/^anix_/i, '').trim() : '');
  const anixartIdParam = resolvedAnixartId && /^\d+$/.test(resolvedAnixartId) ? `&anixart_id=${encodeURIComponent(resolvedAnixartId)}` : '';
  const shikiParam = shikimori_id && /^\d+$/.test(String(shikimori_id)) ? `&shikimori_id=${encodeURIComponent(String(shikimori_id))}` : '';
  const origTitleParam = safeOrigTitle ? `&original_title=${safeOrigTitle}` : '';
  const seriesFlagParam = isSeries ? '&is_series=1' : '';
  const mediaTypeParam = normalizedMediaType ? `&media_type=${encodeURIComponent(normalizedMediaType)}` : '';

  // FanFilm 4K - СТРОГО только при наличии реальной прямой ссылки (никогда do=search)
  let resolvedFanfilmUrl = fanfilm_4k_url ? String(fanfilm_4k_url).replace(/v1[4-6]\.fanfilm4k\.media/gi, 'v17.fanfilm4k.media').trim() : '';
  if (!resolvedFanfilmUrl) {
    const rawId = String(kp_id || '').trim();
    if (source === 'fanfilm4k' && /^\d+$/.test(rawId)) {
      resolvedFanfilmUrl = `https://v17.fanfilm4k.media/${rawId}-.html`;
    }
  }
  const hasDirectFanfilmUrl = Boolean(resolvedFanfilmUrl && !resolvedFanfilmUrl.includes('do=search'));

  const isLandyshi = (cleanTitle || '').toLowerCase().includes('ландыши') || (rawTitle || '').toLowerCase().includes('ландыши') || (cleanTitle || '').toLowerCase().includes('landyshi');
  const effectiveLiftIdParam = liftIdParam || (isLandyshi ? '&lift_id=79849' : '');

  const kpParam = kp_id && !String(kp_id).startsWith('lift_') ? `&kp_id=${encodeURIComponent(kp_id)}` : '';
  const imdbParam = imdb_id ? `&imdb_id=${encodeURIComponent(imdb_id)}` : '';
  const yearQuery = releaseYear ? `&year=${encodeURIComponent(releaseYear)}` : '';
  const commonParams = `&title=${safeTitle}${origTitleParam}${yearQuery}${effectiveLiftIdParam}${kpParam}${imdbParam}${shikiParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`;

  const baseUnverifiedMeta = {
    raw_quality: '',
    translations: [],
    quality_verified: false,
    is_verified_4k: false,
    is_cam_or_ts: false,
    quality_tier: 'unknown',
    quality_badge: '',
    quality_info: null
  };

  if (isAnime) {
    players.push({
      ...baseUnverifiedMeta,
      id: 'anixart_stream',
      balancer: 'anixart',
      name: 'AniXart Stream (Аниме-релизы и фандаб)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'ANIXART',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'AniLibria, StudioBand, AniDub, SHIZA, Jam, DreamCast',
      speed: '⚡ Скоростной поток',
      url: `/api/player/anixart-embed?title=${safeTitle}${origTitleParam}${yearQuery}${anixartIdParam}${shikiParam}${kpParam}${imdbParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'kodik_direct',
      balancer: 'kodik',
      name: 'Kodik Аниме Плеер (Все озвучки)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'KODIK',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Студийный дубляж и фандаб озвучки',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=kodik${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'kinobox_universal',
      balancer: 'kinobox',
      name: 'Kinobox Аниме Мультиплеер (Kodik, Alloha, Collaps)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'KINOBOX',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Мульти-балансер аниме с выбором студии перевода',
      speed: '⚡ Мульти-CDN',
      url: `/api/player/kinobox-embed?balancer=kinobox${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'lift_adfree',
      balancer: 'lift',
      name: 'Lift Плеер (Без рекламы - Все озвучки)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'LIFT БЕЗ РЕКЛАМЫ',
      status: 'working',
      status_label: '🟢 Без рекламы',
      audio_info: 'Дубляж, AniLibria, StudioBand + субтитры',
      speed: '💎 Прямой поток 0% рекламы',
      url: `/api/player/lift-embed?title=${safeTitle}${origTitleParam}${yearQuery}${effectiveLiftIdParam}${kpParam}${imdbParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'hdrezka_stream',
      balancer: 'hdrezka',
      name: 'HDRezka Anime (Дубляж и многоголосый)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'HDREZKA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Озвучка HDRezka Studio и лучшие аниме-команды',
      speed: '⚡ Скоростной CDN',
      url: `/api/player/kinobox-embed?balancer=hdrezka${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'alloha_stream',
      balancer: 'alloha',
      name: 'Alloha Anime (Полнометражное и сериалы)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'ALLOHA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Быстрый CDN для аниме-фильмов и онгоингов',
      speed: '⚡ Премиум поток',
      url: `/api/player/kinobox-embed?balancer=alloha${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'collaps_stream',
      balancer: 'collaps',
      name: 'Collaps Anime (Full HD балансер)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'COLLAPS',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Студийный дубляж и многоголосые озвучки',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=collaps${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'vk_video_stream',
      balancer: 'vk',
      name: 'VK Видео Аниме (Фандаб сообщества)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'VK ВИДЕО',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Официальные сообщества озвучки в VK Видео',
      speed: '⚡ Скоростной VK CDN',
      url: `/api/player/vk-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'rutube_stream',
      balancer: 'rutube',
      name: 'RuTube Аниме (Резервный поток)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'RUTUBE',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Аниме-каналы и переводы на RuTube',
      speed: '⚡ Российский CDN',
      url: `/api/player/rutube-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'webtorrent',
      balancer: 'webtorrent',
      name: 'P2P WebTorrent / AniLibria Seed (Адаптивно)',
      type: 'webtorrent',
      quality: 'P2P (FHD / 4K)',
      badge: 'TORRENT',
      status: 'working',
      status_label: '🟢 P2P Поток',
      audio_info: 'Прямой P2P-стриминг аниме-релизов без потерь качества',
      speed: '🚀 BitTorrent',
      url: 'webtorrent://direct'
    });
  } else {
    players.push({
      ...baseUnverifiedMeta,
      id: 'lift_adfree',
      balancer: 'lift',
      name: 'Lift Плеер (Без рекламы - Все озвучки)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'LIFT БЕЗ РЕКЛАМЫ',
      status: 'working',
      status_label: '🟢 Без рекламы',
      audio_info: 'Дубляж, RHS, TVShows, LostFilm, HDRezka, Кубик в Кубе + субтитры',
      speed: '💎 Прямой поток 0% рекламы',
      url: `/api/player/lift-embed?title=${safeTitle}${origTitleParam}${yearQuery}${effectiveLiftIdParam}${kpParam}${imdbParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'alloha_stream',
      balancer: 'alloha',
      name: 'Alloha Плеер (Скоростной CDN новинок)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'ALLOHA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Премьерные релизы и студийный звук',
      speed: '⚡ Премиум поток',
      url: `/api/player/kinobox-embed?balancer=alloha${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'collaps_stream',
      balancer: 'collaps',
      name: 'Collaps и AllPlay (Адаптивный балансер)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'COLLAPS',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Лицензионный дубляж СНГ и многоголосые переводы',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=collaps${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'hdrezka_stream',
      balancer: 'hdrezka',
      name: 'HDRezka Studio (Дубляж и авторские озвучки)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'HDREZKA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Фирменный дубляж HDRezka Studio, RHS, TVShows, Jaskier',
      speed: '⚡ Скоростной CDN',
      url: `/api/player/kinobox-embed?balancer=hdrezka${commonParams}`
    });

    if (hasDirectFanfilmUrl && !isLandyshi) {
      const proxiedFanfilmUrl = resolvedFanfilmUrl.startsWith('/api/player/fanfilm-embed')
        ? resolvedFanfilmUrl
        : `/api/player/fanfilm-embed?url=${encodeURIComponent(resolvedFanfilmUrl)}&title=${safeTitle}${yearQuery}${episodeParam}`;
      players.push({
        ...baseUnverifiedMeta,
        id: 'fanfilm4k_uhd',
        balancer: 'fanfilm4k',
        name: 'FanFilm Плеер (Адаптивный поток)',
        type: 'iframe',
        quality: 'Адаптивно (FHD / 4K)',
        badge: 'FANFILM',
        status: 'working',
        status_label: '🟢 Онлайн',
        audio_info: 'Многоканальный звук и адаптивное качество',
        speed: '💎 Прямой CDN',
        url: proxiedFanfilmUrl
      });
    }

    players.push({
      ...baseUnverifiedMeta,
      id: 'videocdn_stream',
      balancer: 'videocdn',
      name: 'VideoCDN и Lumex (Кинопрокат и сериалы)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'VIDEOCDN',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'База кинопроката, сериалов и классики',
      speed: '⚡ Мульти-поток',
      url: `/api/player/kinobox-embed?balancer=videocdn${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'kinobox_universal',
      balancer: 'kinobox',
      name: 'Kinobox Мультиплеер (Alloha, Collaps, HDRezka, Videocdn, Kodik)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'KINOBOX',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Универсальный мультиплеер: автоподбор рабочего балансера',
      speed: '⚡ Мульти-CDN',
      url: `/api/player/kinobox-embed?balancer=kinobox${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'vk_video_stream',
      balancer: 'vk',
      name: isLandyshi ? 'VK Видео (Официальный плеер)' : 'VK Видео (Фильмы, сериалы и дубляж)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'VK ВИДЕО',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: isLandyshi ? 'Официальный сериал Ландыши на VK Видео со звуком' : 'Официальные релизы и полные фильмы из базы VK Видео',
      speed: '⚡ Скоростной VK CDN',
      url: `/api/player/vk-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'rutube_stream',
      balancer: 'rutube',
      name: isLandyshi ? 'RuTube (Официальный поток и Wink)' : 'RuTube и Wink (Лицензионный поток)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'RUTUBE',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: isLandyshi ? 'Официальный лицензионный каталог RuTube и Wink' : 'Лицензионные фильмы, сериалы и шоу RuTube / Wink',
      speed: '⚡ Российский CDN',
      url: isLandyshi
        ? 'https://rutube.ru/play/embed/564f31c881b83373bfe0cb26979d44cf?skinColor=00d2ff&autoPlay=0'
        : `/api/player/rutube-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'kodik_direct',
      balancer: 'kodik',
      name: 'Kodik Плеер (Сериалы, кино и озвучки)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'KODIK',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Большой выбор студийных и авторских озвучек',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=kodik${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'rhs_stream',
      balancer: 'rhs',
      name: 'Red Head Sound и LostFilm (Студийный дубляж)',
      type: 'iframe',
      quality: 'Адаптивно (FHD / 4K)',
      badge: 'RHS / LOSTFILM',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Голоса официального дубляжа Red Head Sound и LostFilm',
      speed: '⚡ Студийный CDN',
      url: `/api/player/kinobox-embed?balancer=rhs${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'bazon_stream',
      balancer: 'bazon',
      name: 'Bazon и CDNMovies (Резервный поток)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'BAZON',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Высокая отказоустойчивость для новинок и сериалов',
      speed: '⚡ Резервный CDN',
      url: `/api/player/kinobox-embed?balancer=bazon${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'vidsrc_player',
      balancer: 'vidsrc',
      name: 'Vidsrc Cinema (Original и субтитры)',
      type: 'iframe',
      quality: 'Адаптивно (HD / FHD)',
      badge: 'VIDSRC',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Международный поток в оригинале и с субтитрами',
      speed: '⚡ Международный CDN',
      url: `/api/player/kinobox-embed?balancer=vidsrc${commonParams}`
    });

    players.push({
      ...baseUnverifiedMeta,
      id: 'webtorrent',
      balancer: 'webtorrent',
      name: 'P2P WebTorrent и TorrServer (Адаптивно)',
      type: 'webtorrent',
      quality: 'P2P (FHD / 4K)',
      badge: 'TORRENT',
      status: 'working',
      status_label: '🟢 P2P Поток',
      audio_info: 'Максимальный битрейт без сжатия напрямую из P2P-сети',
      speed: '🚀 BitTorrent',
      url: 'webtorrent://direct'
    });
  }

  // Обогащаем статусом здоровья и композитным Quality-First рейтингом
  for (const p of players) {
    const qOverride = quality_map && typeof quality_map === 'object' ? (quality_map[p.id] || quality_map[p.balancer] || null) : null;
    if (qOverride && typeof qOverride === 'object') {
      p.quality_info = qOverride;
      p.quality_tier = qOverride.quality_tier || 'unknown';
      p.quality_badge = qOverride.quality_badge || '';
      p.is_verified_4k = Boolean(qOverride.is_verified_4k);
      p.is_cam_or_ts = Boolean(qOverride.is_cam_or_ts);
      p.quality_verified = p.quality_tier !== 'unknown';
      if (qOverride.quality_badge) {
        p.quality = qOverride.quality_badge;
      }
    }
    const degraded = isBalancerDegraded(p.id) || isBalancerDegraded(p.balancer);
    p.degraded = degraded;
    p.composite_score = scorePlayerSourceCandidate({
      id: p.id,
      balancer: p.balancer || p.id,
      available: p.status !== 'unavailable',
      qualityInfo: p.quality_info || null,
      mediaType: normalizedMediaType,
      isRussian,
      isDegraded: degraded,
      deviceProfile: device_profile || null
    });
  }

  players.sort((a, b) => {
    const diff = (b.composite_score || 0) - (a.composite_score || 0);
    if (diff !== 0) return diff;
    return getPlayerPriorityRank(a, { isAnime, mediaType: normalizedMediaType, isRussian }) -
           getPlayerPriorityRank(b, { isAnime, mediaType: normalizedMediaType, isRussian });
  });

  // Ровно один рабочий не-webtorrent плеер отмечается рекомендуемым (без ложного 4K-бейджа)
  players.forEach(p => {
    p.is_recommended = false;
    p.recommended_badge = '';
  });
  const topPlayer = players.find(p => p.status === 'working' && !p.is_cam_or_ts && p.id !== 'webtorrent') ||
                    players.find(p => p.status === 'working' && p.id !== 'webtorrent') ||
                    players[0];
  if (topPlayer) {
    topPlayer.is_recommended = true;
    if (topPlayer.is_verified_4k) {
      topPlayer.recommended_badge = topPlayer.id === 'lift_adfree' ? '🔥 Без рекламы 4K' : '🔥 4K Рекомендуемый';
    } else if (topPlayer.is_cam_or_ts) {
      topPlayer.recommended_badge = '⚠ Экранка (CAM/TS)';
    } else {
      topPlayer.recommended_badge = topPlayer.id === 'lift_adfree' ? '🔥 Без рекламы' : '🔥 Рекомендуемый';
    }
  }

  return players;
}
