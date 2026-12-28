/**
 * Универсальный мультиплеерный шлюз Kinobox и прямые стриминговые источники
 * Позволяет воспроизводить фильмы, сериалы, мультфильмы и аниме через агрегаторы плееров:
 * AniXart, AniLibria, Kodik, Lift, Alloha, Collaps, HDRezka, FanFilm4K, Videocdn, Kinobox
 */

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
 * Приоритет источников воспроизведения по типу контента (P0-107):
 * - Аниме: AniXart -> AniLibria HLS -> Kodik -> Kinobox -> Lift 4K -> HDRezka/Alloha/Collaps -> VK/RuTube -> WebTorrent
 * - Кино и сериалы: Lift 4K -> Alloha -> Collaps -> HDRezka -> FanFilm4K (только прямой URL) -> VideoCDN -> Kinobox -> VK/RuTube -> WebTorrent
 */
export function getPlayerPriorityRank(player, { isAnime = false } = {}) {
  if (!player) return 999;
  const id = String(player.id || player.balancer || '').toLowerCase().trim();
  const type = String(player.type || '').toLowerCase().trim();

  if (isAnime) {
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

  if (id === 'lift_adfree' || id === 'lift') return 10;
  if (id === 'alloha_stream' || id === 'alloha') return 20;
  if (id === 'collaps_stream' || id === 'collaps') return 30;
  if (id === 'hdrezka_stream' || id === 'hdrezka') return 40;
  if (id === 'fanfilm4k_uhd' || id === 'fanfilm_4k') return 50;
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
 * Возвращает список реальных рабочих iframe-плееров с кэшированием и строгим таймаутом.
 */
export async function getKinoboxPlayers({ kp_id = '', imdb_id = '', title = '', original_title = '', year = '', timeoutMs = 2400 } = {}) {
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
        normalized.push({
          balancer,
          source: rawType,
          iframeUrl,
          quality: String(entry.quality || '').trim(),
          translations: Array.isArray(entry.translations) ? entry.translations : []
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
      { name: 'Alloha', description: 'Стабильные потоки и высокое качество видео' },
      { name: 'Collaps', description: 'Фильмы и зарубежные сериалы в Full HD и 4K' },
      { name: 'HDRezka', description: 'Официальные студийные переводы и авторские озвучки' },
      { name: 'Kodik', description: 'Огромная база аниме, дорам и сериалов с озвучками' },
      { name: 'Videocdn', description: 'Популярные новинки кинопроката' }
    ]
  };
}

/**
 * Получение расширенного набора плееров с умным приоритетом по типу контента:
 * - Аниме: AniXart (#1) -> AniLibria HLS (#2) -> Kodik (#3) -> Kinobox (#4) -> Lift 4K (#5) -> HDRezka/Alloha/Collaps -> WebTorrent
 * - Кино/Сериалы: Lift 4K (#1) -> Alloha (#2) -> Collaps (#3) -> HDRezka (#4) -> FanFilm4K (direct only, #5) -> VideoCDN (#6) -> Kinobox (#7) -> VK/RuTube (#8) -> WebTorrent (#9)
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
  source,
  fanfilm_4k_url,
  fanfilm_hd_url,
  trailer_url,
  is_upcoming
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
  const isSeries = media_type === 'series' || media_type === 'cartoon-series' || media_type === 'anime-series';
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
  const mediaTypeParam = media_type ? `&media_type=${encodeURIComponent(media_type)}` : '';

  // FanFilm 4K Ultra HD - СТРОГО только при наличии реальной прямой ссылки (никогда do=search)
  let resolvedFanfilmUrl = fanfilm_4k_url ? String(fanfilm_4k_url).replace(/v1[4-6]\.fanfilm4k\.media/gi, 'v17.fanfilm4k.media').trim() : '';
  if (!resolvedFanfilmUrl) {
    const rawId = String(kp_id || '').trim();
    if (source === 'fanfilm4k' && /^\d+$/.test(rawId)) {
      resolvedFanfilmUrl = `https://v17.fanfilm4k.media/${rawId}-.html`;
    }
  }
  const hasDirectFanfilmUrl = Boolean(resolvedFanfilmUrl && !resolvedFanfilmUrl.includes('do=search'));

  // Проверка эксклюзивного отечественного сериала «Ландыши»
  const isLandyshi = (cleanTitle || '').toLowerCase().includes('ландыши') || (rawTitle || '').toLowerCase().includes('ландыши') || (cleanTitle || '').toLowerCase().includes('landyshi');
  const effectiveLiftIdParam = liftIdParam || (isLandyshi ? '&lift_id=79849' : '');

  const kpParam = kp_id && !String(kp_id).startsWith('lift_') ? `&kp_id=${encodeURIComponent(kp_id)}` : '';
  const imdbParam = imdb_id ? `&imdb_id=${encodeURIComponent(imdb_id)}` : '';
  const yearQuery = releaseYear ? `&year=${encodeURIComponent(releaseYear)}` : '';
  const commonParams = `&title=${safeTitle}${origTitleParam}${yearQuery}${effectiveLiftIdParam}${kpParam}${imdbParam}${shikiParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`;

  if (isAnime) {
    // 1. AniXart Stream (#1 приоритет для аниме)
    players.push({
      id: 'anixart_stream',
      name: 'AniXart Stream (Аниме-релизы и фандаб)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'ANIXART',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'AniLibria, StudioBand, AniDub, SHIZA, Jam, DreamCast',
      speed: '⚡ Скоростной поток',
      url: `/api/player/anixart-embed?title=${safeTitle}${origTitleParam}${yearQuery}${anixartIdParam}${shikiParam}${kpParam}${imdbParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`,
      is_recommended: true,
      recommended_badge: '🔥 Рекомендуемый'
    });

    // 2. Kodik Аниме Плеер (#3, после AniLibria HLS если подключен сервером)
    players.push({
      id: 'kodik_direct',
      name: 'Kodik Аниме Плеер (Все озвучки)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'KODIK',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Студийный дубляж и фандаб озвучки',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=kodik${commonParams}`
    });

    // 3. Kinobox Аниме Мультиплеер (#4)
    players.push({
      id: 'kinobox_universal',
      name: 'Kinobox Аниме Мультиплеер (Kodik, Alloha, Collaps)',
      type: 'iframe',
      quality: '1080p FHD / 4K',
      badge: 'KINOBOX',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Мульти-балансер аниме с выбором студии перевода',
      speed: '⚡ Мульти-CDN',
      url: `/api/player/kinobox-embed?balancer=kinobox${commonParams}`
    });

    // 4. Lift 4K Ad-Free (#5 для аниме)
    players.push({
      id: 'lift_adfree',
      name: 'Lift 4K и FHD плеер (Без рекламы - Все озвучки)',
      type: 'iframe',
      quality: '4K UHD / 1080p',
      badge: 'LIFT БЕЗ РЕКЛАМЫ',
      status: 'working',
      status_label: '🟢 Без рекламы',
      audio_info: 'Дубляж, AniLibria, StudioBand + субтитры',
      speed: '💎 Прямой поток 0% рекламы',
      url: `/api/player/lift-embed?title=${safeTitle}${origTitleParam}${yearQuery}${effectiveLiftIdParam}${kpParam}${imdbParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`
    });

    // 5. HDRezka / Alloha / Collaps (#6)
    players.push({
      id: 'hdrezka_stream',
      name: 'HDRezka Anime (Дубляж и многоголосый)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'HDREZKA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Озвучка HDRezka Studio и лучшие аниме-команды',
      speed: '⚡ Скоростной CDN',
      url: `/api/player/kinobox-embed?balancer=hdrezka${commonParams}`
    });

    players.push({
      id: 'alloha_stream',
      name: 'Alloha Anime (Полнометражное и сериалы)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'ALLOHA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Быстрый CDN для аниме-фильмов и онгоингов',
      speed: '⚡ Премиум поток',
      url: `/api/player/kinobox-embed?balancer=alloha${commonParams}`
    });

    players.push({
      id: 'collaps_stream',
      name: 'Collaps Anime (Full HD балансер)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'COLLAPS',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Студийный дубляж и многоголосые озвучки',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=collaps${commonParams}`
    });

    players.push({
      id: 'vk_video_stream',
      name: 'VK Видео Аниме (Фандаб сообщества)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'VK ВИДЕО',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Официальные сообщества озвучки в VK Видео',
      speed: '⚡ Скоростной VK CDN',
      url: `/api/player/vk-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    players.push({
      id: 'rutube_stream',
      name: 'RuTube Аниме (Резервный поток)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'RUTUBE',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Аниме-каналы и переводы на RuTube',
      speed: '⚡ Российский CDN',
      url: `/api/player/rutube-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    // 7. P2P WebTorrent
    players.push({
      id: 'webtorrent',
      name: 'P2P WebTorrent / AniLibria Seed (1080p / 4K)',
      type: 'webtorrent',
      quality: '1080p / 4K',
      badge: 'TORRENT',
      status: 'working',
      status_label: '🟢 P2P Поток',
      audio_info: 'Прямой P2P-стриминг аниме-релизов без потерь качества',
      speed: '🚀 BitTorrent',
      url: 'webtorrent://direct'
    });
  } else {
    // Фильмы, сериалы и мультфильмы
    // 1. Lift 4K Ad-Free (#1 приоритет)
    players.push({
      id: 'lift_adfree',
      name: 'Lift 4K и FHD плеер (Без рекламы - Все озвучки)',
      type: 'iframe',
      quality: '4K UHD / 1080p',
      badge: 'LIFT БЕЗ РЕКЛАМЫ',
      status: 'working',
      status_label: '🟢 Без рекламы',
      audio_info: 'Дубляж, RHS, TVShows, LostFilm, HDRezka, Кубик в Кубе + субтитры',
      speed: '💎 Прямой поток 0% рекламы',
      url: `/api/player/lift-embed?title=${safeTitle}${origTitleParam}${yearQuery}${effectiveLiftIdParam}${kpParam}${imdbParam}${mediaTypeParam}${seriesFlagParam}${episodeParam}`,
      is_recommended: true,
      recommended_badge: '🔥 Без рекламы 4K'
    });

    // 2. Alloha Плеер (#2)
    players.push({
      id: 'alloha_stream',
      name: 'Alloha Плеер (Скоростной CDN новинок)',
      type: 'iframe',
      quality: '1080p FHD / 4K',
      badge: 'ALLOHA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Премьерные релизы 2025-2026 и студийный звук',
      speed: '⚡ Премиум поток',
      url: `/api/player/kinobox-embed?balancer=alloha${commonParams}`
    });

    // 3. Collaps / AllPlay (#3)
    players.push({
      id: 'collaps_stream',
      name: 'Collaps и AllPlay (Full HD и 4K балансер)',
      type: 'iframe',
      quality: '1080p FHD / 4K',
      badge: 'COLLAPS',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Лицензионный дубляж СНГ и многоголосые переводы',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=collaps${commonParams}`
    });

    // 4. HDRezka Studio (#4)
    players.push({
      id: 'hdrezka_stream',
      name: 'HDRezka Studio (Дубляж и авторские озвучки)',
      type: 'iframe',
      quality: '1080p FHD / 4K',
      badge: 'HDREZKA',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Фирменный дубляж HDRezka Studio, RHS, TVShows, Jaskier',
      speed: '⚡ Скоростной CDN',
      url: `/api/player/kinobox-embed?balancer=hdrezka${commonParams}`
    });

    // 5. FanFilm 4K Ultra HD (#5 - ТОЛЬКО если есть прямой URL страницы/потока, никогда do=search)
    if (hasDirectFanfilmUrl && !isLandyshi) {
      const proxiedFanfilmUrl = resolvedFanfilmUrl.startsWith('/api/player/fanfilm-embed')
        ? resolvedFanfilmUrl
        : `/api/player/fanfilm-embed?url=${encodeURIComponent(resolvedFanfilmUrl)}&title=${safeTitle}${yearQuery}${episodeParam}`;
      players.push({
        id: 'fanfilm4k_uhd',
        name: '4K Ultra HD плеер (FanFilm4K)',
        type: 'iframe',
        quality: '4K UHD',
        badge: 'FANFILM 4K',
        status: 'working',
        status_label: '🟢 Онлайн',
        audio_info: 'Многоканальный звук Dolby Digital и 4K Ultra HD',
        speed: '💎 Премиум 4K CDN',
        url: proxiedFanfilmUrl
      });
    }

    // 6. VideoCDN и Lumex (#6)
    players.push({
      id: 'videocdn_stream',
      name: 'VideoCDN и Lumex (Кинопрокат и сериалы)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'VIDEOCDN',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'База кинопроката, сериалов и классики в Full HD',
      speed: '⚡ Мульти-поток',
      url: `/api/player/kinobox-embed?balancer=videocdn${commonParams}`
    });

    // 7. Kinobox Мультиплеер (#7)
    players.push({
      id: 'kinobox_universal',
      name: 'Kinobox Мультиплеер (Alloha, Collaps, HDRezka, Videocdn, Kodik)',
      type: 'iframe',
      quality: '1080p FHD / 4K',
      badge: 'KINOBOX',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Универсальный мультиплеер: автоподбор рабочего балансера',
      speed: '⚡ Мульти-CDN',
      url: `/api/player/kinobox-embed?balancer=kinobox${commonParams}`
    });

    // 8. VK Видео и RuTube (#8)
    players.push({
      id: 'vk_video_stream',
      name: isLandyshi ? 'VK Видео (Официальный плеер)' : 'VK Видео (Фильмы, сериалы и дубляж)',
      type: 'iframe',
      quality: '1080p FHD / 4K',
      badge: 'VK ВИДЕО',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: isLandyshi ? 'Официальный сериал Ландыши на VK Видео со звуком' : 'Официальные релизы и полные фильмы из базы VK Видео',
      speed: '⚡ Скоростной VK CDN',
      url: `/api/player/vk-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    players.push({
      id: 'rutube_stream',
      name: isLandyshi ? 'RuTube (Официальный поток и Wink)' : 'RuTube и Wink (Лицензионный поток)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'RUTUBE',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: isLandyshi ? 'Официальный лицензионный каталог RuTube и Wink' : 'Лицензионные фильмы, сериалы и шоу RuTube / Wink',
      speed: '⚡ Российский CDN',
      url: isLandyshi
        ? 'https://rutube.ru/play/embed/564f31c881b83373bfe0cb26979d44cf?skinColor=00d2ff&autoPlay=0'
        : `/api/player/rutube-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`
    });

    // Дополнительные резервные балансеры
    players.push({
      id: 'kodik_direct',
      name: 'Kodik Плеер (Сериалы, кино и озвучки)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'KODIK',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Большой выбор студийных и авторских озвучек',
      speed: '⚡ Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=kodik${commonParams}`
    });

    players.push({
      id: 'rhs_stream',
      name: 'Red Head Sound и LostFilm (Студийный дубляж)',
      type: 'iframe',
      quality: '1080p FHD / 4K',
      badge: 'RHS / LOSTFILM',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Голоса официального дубляжа Red Head Sound и LostFilm',
      speed: '⚡ Студийный CDN',
      url: `/api/player/kinobox-embed?balancer=rhs${commonParams}`
    });

    players.push({
      id: 'bazon_stream',
      name: 'Bazon и CDNMovies (Резервный 1080p поток)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'BAZON',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Высокая отказоустойчивость для новинок и сериалов',
      speed: '⚡ Резервный CDN',
      url: `/api/player/kinobox-embed?balancer=bazon${commonParams}`
    });

    players.push({
      id: 'vidsrc_player',
      name: 'Vidsrc Cinema (Original и субтитры)',
      type: 'iframe',
      quality: '1080p FHD',
      badge: 'VIDSRC',
      status: 'working',
      status_label: '🟢 Онлайн',
      audio_info: 'Международный поток в оригинале и с субтитрами',
      speed: '⚡ Международный CDN',
      url: `/api/player/kinobox-embed?balancer=vidsrc${commonParams}`
    });

    // 9. P2P WebTorrent / TorrServer (#9)
    players.push({
      id: 'webtorrent',
      name: 'P2P WebTorrent и TorrServer (4K UHD / 1080p)',
      type: 'webtorrent',
      quality: '4K UHD / 1080p',
      badge: 'TORRENT 4K',
      status: 'working',
      status_label: '🟢 P2P Поток',
      audio_info: 'Максимальный битрейт без сжатия напрямую из P2P-сети',
      speed: '🚀 BitTorrent 4K',
      url: 'webtorrent://direct'
    });
  }

  players.sort((a, b) => getPlayerPriorityRank(a, { isAnime }) - getPlayerPriorityRank(b, { isAnime }));

  // Гарантируем, что ровно один рабочий плеер отмечен как рекомендуемый
  players.forEach(p => {
    p.is_recommended = false;
    p.recommended_badge = '';
  });
  const topPlayer = players.find(p => p.status === 'working' && p.id !== 'webtorrent') || players[0];
  if (topPlayer) {
    topPlayer.is_recommended = true;
    topPlayer.recommended_badge = topPlayer.id === 'lift_adfree' ? '🔥 Без рекламы 4K' : '🔥 Рекомендуемый';
  }

  return players;
}
