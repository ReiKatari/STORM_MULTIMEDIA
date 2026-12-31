/**
 * STORM MULTIMEDIA 1.9.5 - Single Source of Truth for Media Quality & Type Intelligence
 * Enforces:
 * - Strict singular canonical media_type enum
 * - Word-boundary CAM/TS/Screener detection (zero false positives on "Cats", "Ghostbusters", "отсюда")
 * - Betting-ad CAM dubbing detection (Dragon Money, 1xBet, Azino, etc.)
 * - TMDB theatrical vs digital release window extraction (45-day theatrical-only gate)
 * - Hard verified-4K invariant with codec-aware bitrate floors
 * - Quality-First Media-Type-Aware Composite Source Scoring
 */

export const CANONICAL_MEDIA_TYPES = Object.freeze([
  'movie',
  'series',
  'cartoon',
  'cartoon-series',
  'anime-movie',
  'anime-series',
  'show'
]);

const CANONICAL_MEDIA_TYPE_SET = new Set(CANONICAL_MEDIA_TYPES);

const MEDIA_TYPE_ALIAS_MAP = new Map([
  ['movie', 'movie'],
  ['movies', 'movie'],
  ['film', 'movie'],
  ['films', 'movie'],
  ['фильм', 'movie'],
  ['фильмы', 'movie'],

  ['series', 'series'],
  ['serial', 'series'],
  ['serials', 'series'],
  ['tv', 'series'],
  ['tv-series', 'series'],
  ['tv_series', 'series'],
  ['dorama', 'series'],
  ['сериал', 'series'],
  ['сериалы', 'series'],
  ['дорама', 'series'],

  ['cartoon', 'cartoon'],
  ['cartoons', 'cartoon'],
  ['mult', 'cartoon'],
  ['multfilm', 'cartoon'],
  ['multfilmy', 'cartoon'],
  ['animation', 'cartoon'],
  ['animation-movie', 'cartoon'],
  ['мультфильм', 'cartoon'],
  ['мультфильмы', 'cartoon'],

  ['cartoon-series', 'cartoon-series'],
  ['cartoon_series', 'cartoon-series'],
  ['cartoons-series', 'cartoon-series'],
  ['multserial', 'cartoon-series'],
  ['multserialy', 'cartoon-series'],
  ['мультсериал', 'cartoon-series'],
  ['мультсериалы', 'cartoon-series'],

  ['anime-movie', 'anime-movie'],
  ['anime-movies', 'anime-movie'],
  ['anime_movie', 'anime-movie'],
  ['anime_movies', 'anime-movie'],
  ['anime-film', 'anime-movie'],
  ['anime-films', 'anime-movie'],
  ['anime_film', 'anime-movie'],
  ['anime_films', 'anime-movie'],
  ['аниме-фильм', 'anime-movie'],
  ['аниме-фильмы', 'anime-movie'],

  ['anime-series', 'anime-series'],
  ['anime_series', 'anime-series'],
  ['anime', 'anime-series'],
  ['аниме', 'anime-series'],
  ['аниме-сериал', 'anime-series'],
  ['аниме-сериалы', 'anime-series'],

  ['show', 'show'],
  ['shows', 'show'],
  ['tvshow', 'show'],
  ['tvshows', 'show'],
  ['tv-show', 'show'],
  ['tv-shows', 'show'],
  ['tv_show', 'show'],
  ['tv_shows', 'show'],
  ['reality', 'show'],
  ['talk', 'show'],
  ['talk-show', 'show'],
  ['talk_show', 'show'],
  ['шоу', 'show'],
  ['телешоу', 'show'],
  ['тв-шоу', 'show'],
  ['ток-шоу', 'show'],
  ['реалити-шоу', 'show']
]);

/**
 * Strictly normalize any raw media type string to one of the 7 canonical singular enum values.
 */
export function normalizeCanonicalMediaType(raw, fallback = 'movie') {
  const safeFallback = (() => {
    const fb = String(fallback || 'movie').toLowerCase().trim();
    if (CANONICAL_MEDIA_TYPE_SET.has(fb)) return fb;
    return MEDIA_TYPE_ALIAS_MAP.get(fb) || 'movie';
  })();

  if (raw === null || raw === undefined) return safeFallback;
  const key = String(raw).toLowerCase().trim().replace(/\s+/g, '-');
  if (!key) return safeFallback;
  if (CANONICAL_MEDIA_TYPE_SET.has(key)) return key;
  return MEDIA_TYPE_ALIAS_MAP.get(key) || safeFallback;
}

export const CAM_OR_TS_REGEX =
  /\b(cam|camrip|cam-?rip|hdcam|hd-?cam|ts|hdts|hd-?ts|telesync|tele-?sync|tc|telecine|tele-?cine|scr|screener|dvdscr|dvd-?scr|r5|wp|workprint|line\s*audio)\b|экранк|камрип|телесинк|звук\s*с\s*(?:ts|тс|cam|кам)|(?<![а-яё])тс(?![а-яё])/i;

const TS_SPECIFIC_REGEX =
  /\b(ts|hdts|hd-?ts|telesync|tele-?sync|tc|telecine|tele-?cine)\b|телесинк|звук\s*с\s*(?:ts|тс)|(?<![а-яё])тс(?![а-яё])/i;

const SCREENER_SPECIFIC_REGEX =
  /\b(scr|screener|dvdscr|dvd-?scr|r5|wp|workprint)\b/i;

export const BETTING_AD_DUB_REGEX =
  /dragon\s*money|1x\s*bet|1\s*win|mel\s*bet|line\s*bet|most\s*bet|pin[\s-]*up|azino|vavada|bet\s*boom|fon\s*bet|winline|pari\s*match|joy\s*casino|vulkan|казино|букмекер|ставки|реклам[аы]\s*(?:бк|казино)/i;

const EXPLICIT_DIGITAL_RIP_REGEX =
  /\b(web[\s-]?dl|web[\s-]?rip|bd[\s-]?rip|bd[\s-]?remux|blu[\s-]?ray|uhd\s*bd|uhd\s*blu[\s-]?ray|hd[\s-]?rip|dvd[\s-]?rip|remux|itunes|nf\s*web|amzn\s*web|dsnp|atvp)\b/i;

const EXPLICIT_4K_REGEX = /\b(2160p|4k|4к|uhd|ultra\s*hd)\b/i;

/**
 * Word-boundary CAM / TS / Telecine / Screener detector.
 */
export function isCamOrTsText(text) {
  if (!text) return false;
  return CAM_OR_TS_REGEX.test(String(text));
}

/**
 * Betting-ad / casino CAM studio dub detector.
 */
export function isBettingAdDubText(text) {
  if (!text) return false;
  return BETTING_AD_DUB_REGEX.test(String(text));
}

function parseIsoDayMs(rawDate) {
  if (!rawDate) return null;
  const s = String(rawDate).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const iso = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const ms = Date.parse(`${iso}T00:00:00Z`);
    return Number.isFinite(ms) ? { iso, ms } : null;
  }
  const dotMatch = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (dotMatch) {
    const iso = `${dotMatch[3]}-${dotMatch[2]}-${dotMatch[1]}`;
    const ms = Date.parse(`${iso}T00:00:00Z`);
    return Number.isFinite(ms) ? { iso, ms } : null;
  }
  return null;
}

/**
 * Extract theatrical vs digital/physical release window from TMDB detail payload.
 * TMDB release_dates types:
 * - 1: Premiere
 * - 2: Theatrical (limited)
 * - 3: Theatrical
 * - 4: Digital
 * - 5: Physical
 * - 6: TV
 */
export function extractTmdbReleaseWindow(tmdbData, nowDate = new Date()) {
  const empty = {
    theatrical_release_date: '',
    digital_release_date: '',
    has_digital_release: false,
    in_theatrical_window: false
  };
  if (!tmdbData || typeof tmdbData !== 'object') return empty;

  const nowMs = nowDate instanceof Date ? nowDate.getTime() : Date.now();
  const results = Array.isArray(tmdbData.release_dates?.results)
    ? tmdbData.release_dates.results
    : [];

  let earliestTheatrical = null;
  let earliestPremiere = null;
  let earliestDigital = null;

  for (const countryEntry of results) {
    const list = Array.isArray(countryEntry?.release_dates) ? countryEntry.release_dates : [];
    for (const rel of list) {
      const parsed = parseIsoDayMs(rel?.release_date);
      if (!parsed) continue;
      const t = Number(rel?.type || 0);
      if (t === 2 || t === 3) {
        if (!earliestTheatrical || parsed.ms < earliestTheatrical.ms) {
          earliestTheatrical = parsed;
        }
      } else if (t === 1) {
        if (!earliestPremiere || parsed.ms < earliestPremiere.ms) {
          earliestPremiere = parsed;
        }
      } else if (t === 4 || t === 5 || t === 6) {
        if (!earliestDigital || parsed.ms < earliestDigital.ms) {
          earliestDigital = parsed;
        }
      }
    }
  }

  if (!earliestTheatrical) {
    const fallbackTheatrical = parseIsoDayMs(tmdbData.release_date);
    if (fallbackTheatrical) {
      earliestTheatrical = fallbackTheatrical;
    } else if (earliestPremiere) {
      earliestTheatrical = earliestPremiere;
    }
  }

  const theatricalIso = earliestTheatrical ? earliestTheatrical.iso : '';
  const digitalIso = earliestDigital ? earliestDigital.iso : '';
  const hasDigitalRelease = Boolean(earliestDigital && earliestDigital.ms <= nowMs);

  let inTheatricalWindow = false;
  if (earliestTheatrical && !hasDigitalRelease) {
    const daysSinceTheatrical = (nowMs - earliestTheatrical.ms) / 86400000;
    if (daysSinceTheatrical >= 0 && daysSinceTheatrical <= 45) {
      inTheatricalWindow = true;
    }
  }

  return {
    theatrical_release_date: theatricalIso,
    digital_release_date: digitalIso,
    has_digital_release: hasDigitalRelease,
    in_theatrical_window: inTheatricalWindow
  };
}

function collectTrackSignals(audioTracks, translations) {
  const names = [];
  const qualities = [];
  let hasTrackUhd = false;

  const ingest = (list) => {
    if (!Array.isArray(list)) return;
    for (const entry of list) {
      if (!entry) continue;
      if (typeof entry === 'string') {
        const s = entry.trim();
        if (s) names.push(s);
      } else if (typeof entry === 'object') {
        const n = String(entry.translation || entry.name || entry.title || entry.voice || '').trim();
        if (n) names.push(n);
        const q = String(entry.quality || entry.raw_quality || '').trim();
        if (q) qualities.push(q);
        if (entry.uhd === 1 || entry.uhd === true || entry.is_uhd === true) {
          hasTrackUhd = true;
        }
      }
    }
  };

  ingest(audioTracks);
  ingest(translations);

  return { names, qualities, hasTrackUhd };
}

function parseHeightFromText(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  if (/\b2160p?\b|\b4k\b|\b4к\b|\buhd\b|ultra\s*hd/i.test(s)) return 2160;
  if (/\b1440p?\b|\b2k\b|\bqhd\b/i.test(s)) return 1440;
  if (/\b1080p?\b|\bfhd\b|full\s*hd/i.test(s)) return 1080;
  if (/\b720p?\b/i.test(s)) return 720;
  if (/\b480p?\b|\bdvdrip\b|\bsd\b/i.test(s)) return 480;
  if (/\b360p?\b/i.test(s)) return 360;
  if (EXPLICIT_DIGITAL_RIP_REGEX.test(s)) return 1080;
  if (/\bhd\b/i.test(s)) return 720;
  return 0;
}

function normalizeWidthToHeight(width) {
  const w = Number(width) || 0;
  if (w >= 3200) return 2160;
  if (w >= 2400) return 1440;
  if (w >= 1750) return 1080;
  if (w >= 1150) return 720;
  if (w >= 640) return 480;
  if (w > 0) return 360;
  return 0;
}

function detectSourceRipType(text, isCamOrTs, hasDigitalFallback) {
  const s = String(text || '');
  if (isCamOrTs) {
    if (TS_SPECIFIC_REGEX.test(s)) {
      return /\b(tc|telecine|tele-?cine)\b/i.test(s) ? 'telecine' : 'ts';
    }
    if (SCREENER_SPECIFIC_REGEX.test(s)) return 'screener';
    return 'cam';
  }
  if (/\b(bd[\s-]?remux|remux)\b/i.test(s)) return 'remux';
  if (/\b(uhd\s*bd|uhd\s*blu[\s-]?ray|blu[\s-]?ray|bd[\s-]?rip)\b/i.test(s)) return 'bdrip';
  if (/\bweb[\s-]?dl\b/i.test(s)) return 'web_dl';
  if (/\bweb[\s-]?rip\b/i.test(s)) return 'webrip';
  if (/\bhd[\s-]?rip\b/i.test(s)) return 'hdrip';
  if (/\bdvd[\s-]?rip\b/i.test(s)) return 'dvdrip';
  if (hasDigitalFallback) return 'digital';
  return 'unknown';
}

/**
 * Single source of truth media quality classifier.
 * Never fabricates 4K on CAM/TS, betting-ad-only dubs, theatrical-only windows, or low-bitrate upscales.
 */
export function classifyMediaQuality({
  rawQuality = '',
  title = '',
  streamUrl = '',
  audioTracks = [],
  translations = [],
  maxWidth = 0,
  maxHeight = 0,
  maxBandwidth = 0,
  codec = '',
  uhdFlag = false,
  releaseWindow = null,
  isUpcoming = false,
  isSeries = false,
  mediaType = '',
  source = ''
} = {}) {
  const rawQ = String(rawQuality || '').trim();
  const titleStr = String(title || '').trim();
  // Strip HLS MPEG-TS .ts file extension so transport segments never false-trigger Telesync
  const cleanUrl = String(streamUrl || '')
    .replace(/\.ts(?=$|[?#])/gi, '')
    .trim();

  const { names: trackNames, qualities: trackQualities, hasTrackUhd } = collectTrackSignals(audioTracks, translations);

  const normalizedType = normalizeCanonicalMediaType(mediaType || (isSeries ? 'series' : 'movie'), isSeries ? 'series' : 'movie');
  const isEpisodic = Boolean(isSeries) || ['series', 'cartoon-series', 'anime-series', 'show'].includes(normalizedType);

  const qualityTextCombined = [rawQ, ...trackQualities].filter(Boolean).join(' ');
  const fullCamCheckText = [rawQ, titleStr, cleanUrl, ...trackQualities, ...trackNames].filter(Boolean).join(' ');

  const rawQualCam = isCamOrTsText(rawQ);
  const titleCam = isCamOrTsText(titleStr);
  const urlCam = isCamOrTsText(cleanUrl);
  const tracksAllCam = trackQualities.length > 0 && trackQualities.every(q => isCamOrTsText(q));
  const trackNamesAllCam = trackQualities.length === 0 && trackNames.length > 0 && trackNames.every(n => isCamOrTsText(n));
  const trackQualHasDigital = trackQualities.some(q => EXPLICIT_DIGITAL_RIP_REGEX.test(q) && !isCamOrTsText(q));

  const hasBettingAdDub =
    isBettingAdDubText(rawQ) ||
    isBettingAdDubText(titleStr) ||
    trackNames.some(n => isBettingAdDubText(n));

  const hasCleanDigitalDub = trackNames.some((n) => {
    const clean = String(n || '').trim();
    if (!clean) return false;
    if (/^(неизвестно|unknown|n\/a|-)$/i.test(clean)) return false;
    if (isBettingAdDubText(clean)) return false;
    if (isCamOrTsText(clean)) return false;
    return true;
  });

  const explicitlyDigitalRip =
    (EXPLICIT_DIGITAL_RIP_REGEX.test(rawQ) && !rawQualCam) ||
    trackQualHasDigital;

  const inTheatricalWindow = Boolean(!isEpisodic && releaseWindow && releaseWindow.in_theatrical_window === true);

  let isCamOrTs = Boolean(
    rawQualCam ||
    titleCam ||
    urlCam ||
    tracksAllCam ||
    trackNamesAllCam
  );

  // Betting-ad dub without clean digital dub during theatrical window is guaranteed CAM/TS
  if (!isCamOrTs && hasBettingAdDub && !hasCleanDigitalDub && inTheatricalWindow) {
    isCamOrTs = true;
  }

  const w = Number(maxWidth) || 0;
  const hDirect = Number(maxHeight) || 0;
  const bw = Number(maxBandwidth) || 0;

  if (isUpcoming && !isCamOrTs && hDirect === 0 && w === 0 && !explicitlyDigitalRip && !rawQ) {
    return {
      quality_tier: 'upcoming',
      source_rip_type: 'upcoming',
      is_cam_or_ts: false,
      is_verified_4k: false,
      has_betting_ad_dub: false,
      has_clean_digital_dub: false,
      quality_badge: 'ОЖИДАЕТСЯ',
      quality_label: 'ОЖИДАЕТСЯ',
      max_height: 0,
      quality_rank: 0,
      warning: ''
    };
  }

  const isTs = TS_SPECIFIC_REGEX.test(fullCamCheckText);

  if (isCamOrTs) {
    const badge = isTs ? 'TS / Экранка' : 'CAM / Экранка';
    return {
      quality_tier: 'cam_ts',
      source_rip_type: detectSourceRipType(fullCamCheckText, true, false),
      is_cam_or_ts: true,
      is_verified_4k: false,
      has_betting_ad_dub: hasBettingAdDub,
      has_clean_digital_dub: hasCleanDigitalDub,
      quality_badge: badge,
      quality_label: badge,
      max_height: hDirect > 0 ? Math.min(hDirect, 720) : 0,
      quality_rank: (hasBettingAdDub && !hasCleanDigitalDub) ? 10 : 20,
      warning: (hasBettingAdDub && !hasCleanDigitalDub)
        ? 'Экранная копия (CAM/TS) с рекламной озвучкой'
        : 'Экранная копия (CAM/TS), ожидается цифровой релиз'
    };
  }

  let effectiveHeight = hDirect;
  if (effectiveHeight <= 0 && w > 0) {
    effectiveHeight = normalizeWidthToHeight(w);
  }
  if (effectiveHeight <= 0) {
    effectiveHeight = parseHeightFromText(qualityTextCombined);
  }
  if (effectiveHeight <= 0 && (uhdFlag === true || hasTrackUhd)) {
    effectiveHeight = 2160;
  }

  const explicitly4kDigital =
    (EXPLICIT_4K_REGEX.test(rawQ) || trackQualities.some(q => EXPLICIT_4K_REGEX.test(q))) &&
    !isCamOrTs;

  const codecStr = String(codec || '').toLowerCase();
  const isAv1OrVp9 = /\b(av1|av01|vp9|vp09)\b/i.test(codecStr);
  const min4kBitrate = isAv1OrVp9 ? 3500000 : 6000000;
  const passesBitrateFloor = !(bw > 0 && (effectiveHeight >= 1800 || w >= 3200)) || (bw >= min4kBitrate);

  const has4kSignal = Boolean(
    uhdFlag === true ||
    hasTrackUhd ||
    effectiveHeight >= 1800 ||
    w >= 3200 ||
    (explicitly4kDigital && !isCamOrTs)
  );

  const blockedByTheatricalWindow = Boolean(inTheatricalWindow && !explicitlyDigitalRip);
  const blockedByBettingDub = Boolean(hasBettingAdDub && !hasCleanDigitalDub);

  const isVerified4k = Boolean(
    !isCamOrTs &&
    !blockedByBettingDub &&
    !blockedByTheatricalWindow &&
    has4kSignal &&
    passesBitrateFloor
  );

  const sourceRipType = detectSourceRipType(
    qualityTextCombined,
    false,
    Boolean(effectiveHeight >= 720 || isVerified4k || explicitly4kDigital)
  );

  if (isVerified4k) {
    return {
      quality_tier: '4k_uhd',
      source_rip_type: sourceRipType,
      is_cam_or_ts: false,
      is_verified_4k: true,
      has_betting_ad_dub: hasBettingAdDub,
      has_clean_digital_dub: hasCleanDigitalDub,
      quality_badge: '4K UHD',
      quality_label: '4K UHD',
      max_height: effectiveHeight >= 1800 ? effectiveHeight : 2160,
      quality_rank: 100,
      warning: ''
    };
  }

  // If 4K signal was downgraded due to low bitrate, betting dub, or theatrical window, cap tier at 1080p FHD
  if (has4kSignal) {
    let warning = '';
    if (!passesBitrateFloor) {
      warning = 'Битрейт потока ниже порога 4K UHD - классифицировано как 1080p FHD';
    } else if (blockedByTheatricalWindow) {
      warning = 'Идёт кинопрокат - цифровой релиз 4K ещё не подтверждён';
    } else if (blockedByBettingDub) {
      warning = 'Обнаружена рекламная озвучка без чистого цифрового дубляжа';
    }
    return {
      quality_tier: '1080p_fhd',
      source_rip_type: sourceRipType,
      is_cam_or_ts: false,
      is_verified_4k: false,
      has_betting_ad_dub: hasBettingAdDub,
      has_clean_digital_dub: hasCleanDigitalDub,
      quality_badge: '1080p FHD',
      quality_label: '1080p FHD',
      max_height: 1080,
      quality_rank: 75,
      warning
    };
  }

  if (effectiveHeight >= 1300 || w >= 2400) {
    return {
      quality_tier: '2k_qhd',
      source_rip_type: sourceRipType,
      is_cam_or_ts: false,
      is_verified_4k: false,
      has_betting_ad_dub: hasBettingAdDub,
      has_clean_digital_dub: hasCleanDigitalDub,
      quality_badge: '2K QHD',
      quality_label: '2K QHD',
      max_height: effectiveHeight || 1440,
      quality_rank: 85,
      warning: ''
    };
  }

  if (effectiveHeight >= 950 || w >= 1750) {
    return {
      quality_tier: '1080p_fhd',
      source_rip_type: sourceRipType,
      is_cam_or_ts: false,
      is_verified_4k: false,
      has_betting_ad_dub: hasBettingAdDub,
      has_clean_digital_dub: hasCleanDigitalDub,
      quality_badge: '1080p FHD',
      quality_label: '1080p FHD',
      max_height: effectiveHeight || 1080,
      quality_rank: 75,
      warning: blockedByTheatricalWindow ? 'Идёт кинопрокат - качество может быть предварительным' : ''
    };
  }

  if (effectiveHeight >= 640 || w >= 1150) {
    return {
      quality_tier: '720p_hd',
      source_rip_type: sourceRipType,
      is_cam_or_ts: false,
      is_verified_4k: false,
      has_betting_ad_dub: hasBettingAdDub,
      has_clean_digital_dub: hasCleanDigitalDub,
      quality_badge: '720p HD',
      quality_label: '720p HD',
      max_height: effectiveHeight || 720,
      quality_rank: 60,
      warning: ''
    };
  }

  if (effectiveHeight >= 360 || w >= 640) {
    return {
      quality_tier: '480p_sd',
      source_rip_type: sourceRipType,
      is_cam_or_ts: false,
      is_verified_4k: false,
      has_betting_ad_dub: hasBettingAdDub,
      has_clean_digital_dub: hasCleanDigitalDub,
      quality_badge: '480p SD',
      quality_label: '480p SD',
      max_height: effectiveHeight || 480,
      quality_rank: 40,
      warning: ''
    };
  }

  return {
    quality_tier: 'unknown',
    source_rip_type: sourceRipType,
    is_cam_or_ts: false,
    is_verified_4k: false,
    has_betting_ad_dub: hasBettingAdDub,
    has_clean_digital_dub: hasCleanDigitalDub,
    quality_badge: '',
    quality_label: '',
    max_height: effectiveHeight || 0,
    quality_rank: 0,
    warning: blockedByTheatricalWindow ? 'Идёт кинопрокат - цифровой релиз ещё не вышел' : ''
  };
}

function normalizeSourceScoringKey(id = '', balancer = '') {
  const s = `${id || ''} ${balancer || ''}`.toLowerCase().trim();
  if (s.includes('anixart')) return 'anixart';
  if (s.includes('anilibria')) return 'anilibria';
  if (s.includes('kodik')) return 'kodik';
  if (s.includes('lift')) return 'lift';
  if (s.includes('fanfilm')) return 'fanfilm4k';
  if (s.includes('alloha')) return 'alloha';
  if (s.includes('collaps') || s.includes('allplay')) return 'collaps';
  if (s.includes('rezka') || s.includes('hdrezka')) return 'hdrezka';
  if (s.includes('videocdn') || s.includes('lumex')) return 'videocdn';
  if (s.includes('kinobox')) return 'kinobox';
  if (s.includes('rutube')) return 'rutube';
  if (s.includes('vk_video') || s.includes('vkvideo') || /\bvk\b/.test(s)) return 'vk';
  if (s.includes('webtorrent') || s.includes('torrent')) return 'webtorrent';
  if (s.includes('rhs')) return 'rhs';
  if (s.includes('bazon')) return 'bazon';
  if (s.includes('vidsrc')) return 'vidsrc';
  return String(id || balancer || 'other').toLowerCase().trim();
}

const TIE_BREAKERS = {
  anime: {
    anixart: 90,
    anilibria: 80,
    kodik: 70,
    kinobox: 60,
    lift: 50,
    hdrezka: 40,
    alloha: 35,
    collaps: 30,
    vk: 20,
    rutube: 15,
    webtorrent: 10
  },
  foreign_movie: {
    lift: 90,
    fanfilm4k: 80,
    alloha: 70,
    collaps: 60,
    hdrezka: 50,
    videocdn: 40,
    kinobox: 35,
    vk: 25,
    rutube: 20,
    kodik: 15,
    rhs: 14,
    bazon: 12,
    vidsrc: 11,
    webtorrent: 10
  },
  foreign_series: {
    lift: 90,
    hdrezka: 80,
    alloha: 70,
    collaps: 60,
    fanfilm4k: 50,
    videocdn: 40,
    kinobox: 35,
    vk: 25,
    rutube: 20,
    kodik: 15,
    rhs: 14,
    bazon: 12,
    vidsrc: 11,
    webtorrent: 10
  },
  russian: {
    lift: 90,
    rutube: 80,
    vk: 70,
    alloha: 60,
    collaps: 50,
    hdrezka: 45,
    kinobox: 35,
    videocdn: 30,
    fanfilm4k: 25,
    kodik: 15,
    webtorrent: 10
  },
  show: {
    rutube: 90,
    vk: 80,
    lift: 70,
    alloha: 60,
    collaps: 50,
    hdrezka: 45,
    kinobox: 35,
    videocdn: 30,
    fanfilm4k: 20,
    kodik: 15,
    webtorrent: 10
  }
};

/**
 * Quality-First Media-Type-Aware Composite Source Scoring.
 *
 * Quality Tiers:
 * - Tier 1 (verified 4K UHD):        +1000
 * - Tier 2 (verified 1080p / 2K):    +850
 * - Tier 3 (720p HD):                +700
 * - Tier 4 (unverified working):     +500
 * - Tier 5 (480p SD):                +100
 * - Tier 6 (CAM/TS clean):           -500
 * - Tier 7 (CAM/TS + betting dub):   -900
 * - Degraded balancer penalty:       -200
 * - Unavailable source:              -10000
 */
export function scorePlayerSourceCandidate({
  id = '',
  balancer = '',
  available = true,
  qualityInfo = null,
  mediaType = 'movie',
  isRussian = false,
  isDegraded = false,
  deviceProfile = null
} = {}) {
  if (available === false) {
    return -10000;
  }

  const key = normalizeSourceScoringKey(id, balancer);
  const qi = qualityInfo && typeof qualityInfo === 'object' ? qualityInfo : null;

  // 1. Quality-First Base Tier
  let score = 500; // Tier 4: unverified working
  if (qi) {
    if (qi.is_cam_or_ts || qi.quality_tier === 'cam_ts') {
      score = (qi.has_betting_ad_dub && !qi.has_clean_digital_dub) ? -900 : -500;
    } else if (qi.is_verified_4k || qi.quality_tier === '4k_uhd') {
      score = 1000;
    } else if (qi.quality_tier === '2k_qhd' || qi.quality_tier === '1080p_fhd') {
      score = 850;
    } else if (qi.quality_tier === '720p_hd') {
      score = 700;
    } else if (qi.quality_tier === '480p_sd') {
      score = 100;
    } else {
      score = 500;
    }
  }

  // 2. Degraded balancer penalty
  if (typeof isDegraded === 'number' && isDegraded > 0) {
    score -= isDegraded;
  } else if (isDegraded === true) {
    score -= 200;
  }

  // 3. Media-type-aware tie-breakers (within 0..90 so quality tier always dominates)
  const mt = normalizeCanonicalMediaType(mediaType, 'movie');
  let table = TIE_BREAKERS.foreign_movie;
  if (mt === 'anime-series' || mt === 'anime-movie') {
    table = TIE_BREAKERS.anime;
  } else if (mt === 'show') {
    table = TIE_BREAKERS.show;
  } else if (isRussian === true) {
    table = TIE_BREAKERS.russian;
  } else if (mt === 'series' || mt === 'cartoon-series') {
    table = TIE_BREAKERS.foreign_series;
  }
  score += Number(table[key] || 5);

  // 4. Device capability bonuses/penalties (DV / AV1 / WebTorrent)
  if (deviceProfile && typeof deviceProfile === 'object') {
    if ((deviceProfile.prefersAv1 || deviceProfile.isAndroidTv) && key === 'lift') {
      score += 15;
    }
    if (deviceProfile.noDv && qi && qi.is_dolby_vision_only) {
      score -= 300;
    }
    if (deviceProfile.supportsDolbyVision && qi && qi.is_dolby_vision) {
      score += 20;
    }
    if (deviceProfile.hasTorrServer && key === 'webtorrent') {
      score += 25;
    } else if (deviceProfile.isLowRamTv && key === 'webtorrent') {
      score -= 40;
    }
  }

  return score;
}

/**
 * Sanitize raw media ratings across all providers (strict 0..10 scale).
 * NEVER clamps invalid values > 10 (years like 2026 or episode counts like 14/12/1718) to 10.0.
 */
export function sanitizeMediaRating(rawVal, opts = {}) {
  const { source = '', isSeries = false, allowExactTen = true } = opts || {};
  if (rawVal === null || rawVal === undefined || rawVal === '') return 0;

  if (typeof rawVal === 'string') {
    const trimmed = rawVal.trim();
    if (!trimmed) return 0;
    if (/(?:сери|сезон|год|\bep\.?\b|episode|season|4k|uhd|fhd|hd|cam|\bts\b|\d+\s*[-\u2013]\s*\d+)/i.test(trimmed)) {
      return 0;
    }
    const normalizedStr = trimmed.replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(normalizedStr)) {
      return 0;
    }
    rawVal = Number(normalizedStr);
  }

  const n = Number(rawVal);
  if (!Number.isFinite(n) || n <= 0 || n > 10) return 0;
  if (n >= 1900) return 0;

  const srcLow = String(source || '').trim().toLowerCase();
  if (srcLow === 'fanfilm4k') {
    if (n >= 10) return 0;
    if (isSeries && Number.isInteger(n)) return 0;
  }

  if (!allowExactTen && n >= 10) return 0;
  return Number(n.toFixed(1));
}

const QUALITY_TIER_RANK_MAP = Object.freeze({
  '4k_uhd': 100,
  '2k_qhd': 85,
  '1080p_fhd': 75,
  '720p_hd': 60,
  '480p_sd': 40,
  'cam_ts': 10,
  'upcoming': 0,
  'unknown': 0
});

/**
 * Normalize legacy or provider-specific quality_tier values into the canonical enum.
 */
export function normalizeQualityTier(
  rawTier,
  { qualityBadge = '', isVerified4k = false, isCamOrTs = false, isUpcoming = false } = {}
) {
  if (isUpcoming) return 'upcoming';
  const tierLow = String(rawTier || '').trim().toLowerCase();
  const badgeStr = String(qualityBadge || '').trim();

  if (
    isCamOrTs ||
    /^(cam|ts|cam_ts|camrip|telesync)$/i.test(tierLow) ||
    (badgeStr && isCamOrTsText(badgeStr))
  ) {
    return 'cam_ts';
  }
  if (isVerified4k) return '4k_uhd';

  if (tierLow === '4k_uhd' || tierLow === '4k' || tierLow === '2160p' || tierLow === 'uhd') return '4k_uhd';
  if (tierLow === '2k_qhd' || tierLow === '2k' || tierLow === '1440p' || tierLow === 'qhd') return '2k_qhd';
  if (
    tierLow === '1080p_fhd' ||
    tierLow === '1080p' ||
    tierLow === 'fhd' ||
    tierLow === 'fullhd' ||
    tierLow === 'full_hd' ||
    tierLow === 'full hd'
  ) {
    return '1080p_fhd';
  }
  if (tierLow === '720p_hd' || tierLow === '720p' || tierLow === 'hd') return '720p_hd';
  if (tierLow === '480p_sd' || tierLow === '480p' || tierLow === 'sd') return '480p_sd';
  if (tierLow === 'upcoming') return 'upcoming';

  if (badgeStr) {
    if (/\b(1440p?|2k|qhd)\b/i.test(badgeStr)) return '2k_qhd';
    if (/\b(1080p?|fhd)\b|full\s*hd|\b(web[\s-]?dl|web[\s-]?rip|bd[\s-]?rip|blu[\s-]?ray|remux)\b/i.test(badgeStr)) {
      return '1080p_fhd';
    }
    if (/\b720p?\b/i.test(badgeStr)) return '720p_hd';
    if (/\b480p?\b|\bdvdrip\b/i.test(badgeStr)) return '480p_sd';
  }

  return 'unknown';
}

export function getQualityTierRank(tier) {
  const norm = normalizeQualityTier(tier);
  return QUALITY_TIER_RANK_MAP[norm] ?? 0;
}

export function getCanonicalQualityBadge(tier, fallbackBadge = '') {
  const norm = normalizeQualityTier(tier, { qualityBadge: fallbackBadge });
  if (norm === '4k_uhd') return '4K UHD';
  if (norm === '2k_qhd') return '2K QHD';
  if (norm === '1080p_fhd') return 'Full HD';
  if (norm === '720p_hd') return '720p HD';
  if (norm === '480p_sd') return '480p SD';
  if (norm === 'upcoming') return 'ОЖИДАЕТСЯ';
  if (norm === 'cam_ts') return String(fallbackBadge || '').trim() || 'CAM / Экранка';
  return '';
}
