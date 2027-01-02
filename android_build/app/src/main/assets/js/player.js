/* ==========================================================================
   STORM MULTIMEDIA - КИНОТЕАТРАЛЬНЫЙ МОДАЛЬНЫЙ ПЛЕЕР (CINEMA MODAL)
   Поддержка 4K FanFilm4K, AniLibria HLS, AniXart, Kinobox, WebTorrent,
   Ambilight эффекта, пропуска интро/аутро, PiP, субтитров и совместного просмотра
   ========================================================================== */

import { saveBookmarkStatus, deleteBookmark, syncWatchProgress, fetchCustomLists, addItemToCollection, createCustomCollection, detectClientMediaType, detectClientYear, resolveMediaUserStatus, saveSeriesCompletedMeta } from './bookmarks.js?v=2.1.9';
import { getUser, showToast } from './auth.js?v=2.1.9';
import { t } from './i18n.js?v=2.1.9';
import { trackClientAction } from './achievements.js?v=2.1.9';
import { renderReviewsSection } from './reviews.js?v=2.1.9';
import { attachPlayerToRoom, detachPlayerFromRoom, handleIframeSyncTelemetry, isApplyingRemoteWatchSync, isUserHost, createWatchRoom, joinWatchRoom, leaveWatchRoom, getActiveRoom, broadcastEpisodeSync, broadcastMediaChange, openOrFocusWatchRoomPanel } from './watch-together.js?v=2.1.9';
import { initSubtitlesManager, renderSubtitlesControls } from './subtitles-manager.js?v=2.1.9';
import { initSmartSkip, renderChaptersOnTrack, setSmartSkipIntervals } from './smart-skip.js?v=2.1.9';
import { getSmartLightsConfig, sendSmartLightsFrame, renderSmartLightsSettings } from './smart-lights.js?v=2.1.9';
import { saveMediaForOffline } from './offline-storage.js?v=2.1.9';
import { renderTorrServerSettings } from './torrserver-client.js?v=2.1.9';
import { applyProVideoSettings, initProAudioEngine, initVideoUpscalerShaders, stopVideoUpscalerShaders, teardownProMediaEngine, renderProVideoPanel, renderProAudioPanel, setProAudioNightMode, getProAudioNightMode, applyProAudioSettings, getStormNativeDeviceProfile, isAudioPassthroughEnabled, hasActiveProAudioDsp, getVideoUpscalerShader, isLowPowerGpuDevice } from './pro-media-engine.js?v=2.1.9';
import { getStatusIconSvg, getStatusLabel, STATUS_LIST } from './status-icons.js?v=2.1.9';
import { stormIcon, stripLeadingEmoji, getGenreIconSvg, getCountryIconSvg, getSourceIconSvg } from './storm-icons.js?v=2.1.9';
import { mountCleanViewOverlay, toggleCleanViewModal, initAdSkipper, applyMaskSettings } from './ad-shield.js?v=2.1.9';
import { resolveFanFilmUrl } from './fanfilm-catalog-intel.js?v=2.1.9';

const _ico = (name, size = 15, cls = '') => {
  const fn = typeof stormIcon === 'function'
    ? stormIcon
    : (typeof window !== 'undefined' ? (window.stormIcon || window.StormIcons?.stormIcon) : null);
  return typeof fn === 'function' ? fn(name, size, cls) : '';
};

const _genreIco = (name, size = 14) => {
  const fn = typeof getGenreIconSvg === 'function'
    ? getGenreIconSvg
    : (typeof window !== 'undefined' ? window.StormIcons?.getGenreIconSvg : null);
  return typeof fn === 'function' ? fn(name, size) : _ico('film', size);
};

const _countryIco = (idOrName, size = 14) => {
  const fn = typeof getCountryIconSvg === 'function'
    ? getCountryIconSvg
    : (typeof window !== 'undefined' ? window.StormIcons?.getCountryIconSvg : null);
  return typeof fn === 'function' ? fn(idOrName, size) : _ico('globe', size);
};

const _stripIco = (text) => {
  const fn = typeof stripLeadingEmoji === 'function'
    ? stripLeadingEmoji
    : (typeof window !== 'undefined' ? window.StormIcons?.stripLeadingEmoji : null);
  return typeof fn === 'function' ? fn(text) : String(text || '').trim();
};

const renderPlayerStatusBadgeHtml = (rawLabel, kind = 'live') => {
  const cleanLabel = _stripIco(rawLabel || (kind === 'error' ? 'Недоступен' : (kind === 'warn' ? 'Скоро' : 'Онлайн'))) || 'Онлайн';
  const dotName = kind === 'error' ? 'dot-error' : (kind === 'warn' ? 'dot-warn' : 'dot-live');
  return `<span style="display:inline-flex;align-items:center;gap:5px;">${_ico(dotName, 10)} <span>${escapeHtml(cleanLabel)}</span></span>`;
};

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatSeconds(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

// ============================================================================
// HONEST QUALITY INTEL & CLIENT HELPERS (STORM MULTIMEDIA 1.9.7)
// ============================================================================
const CLIENT_CAM_OR_TS_REGEX =
  /\b(cam|camrip|cam-?rip|hdcam|hd-?cam|ts|hdts|hd-?ts|telesync|tele-?sync|tc|telecine|tele-?cine|scr|screener|dvdscr|dvd-?scr|r5|wp|workprint|line\s*audio)\b|экранк|камрип|телесинк|звук\s*с\s*(?:ts|тс|cam|кам)|(?<![а-яё])тс(?![а-яё])/i;

const CLIENT_TS_SPECIFIC_REGEX =
  /\b(ts|hdts|hd-?ts|telesync|tele-?sync|tc|telecine|tele-?cine)\b|телесинк|звук\s*с\s*(?:ts|тс)|(?<![а-яё])тс(?![а-яё])/i;

const CLIENT_BETTING_AD_DUB_REGEX =
  /dragon\s*money|1x\s*bet|1\s*win|mel\s*bet|line\s*bet|most\s*bet|pin[\s-]*up|azino|vavada|bet\s*boom|fon\s*bet|winline|pari\s*match|joy\s*casino|vulkan|казино|букмекер|ставки|реклам[аы]\s*(?:бк|казино)/i;

let activeLiftStreamMeta = null;
let activeStudioDrawerApi = null;
let _activeRuTubeShieldCleanup = null;
let _activeJogTimeTrackerTimer = null;

function stopActiveJogTracking() {
  if (_activeJogTimeTrackerTimer) {
    clearInterval(_activeJogTimeTrackerTimer);
    _activeJogTimeTrackerTimer = null;
  }
}

function teardownActiveRuTubeShield() {
  if (typeof _activeRuTubeShieldCleanup === 'function') {
    try { _activeRuTubeShieldCleanup(); } catch (err) { void err; }
    _activeRuTubeShieldCleanup = null;
  }
}

function isCamOrTsClient(text) {
  if (!text) return false;
  const cleaned = String(text).replace(/\.ts(?=$|[?#])/gi, '').trim();
  if (!cleaned) return false;
  return CLIENT_CAM_OR_TS_REGEX.test(cleaned);
}

function isBettingAdDubClient(text) {
  if (!text) return false;
  return CLIENT_BETTING_AD_DUB_REGEX.test(String(text));
}

function parseClientHeightFromText(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  if (/\b2160p?\b|\b4k\b|\b4к\b|\buhd\b|ultra\s*hd/i.test(s)) return 2160;
  if (/\b1440p?\b|\b2k\b|\bqhd\b/i.test(s)) return 1440;
  if (/\b1080p?\b|\bfhd\b|full\s*hd/i.test(s)) return 1080;
  if (/\b720p?\b/i.test(s)) return 720;
  if (/\b480p?\b|\bdvdrip\b|\bsd\b/i.test(s)) return 480;
  if (/\b360p?\b/i.test(s)) return 360;
  return 0;
}

function formatPlayerQualityState(meta = {}) {
  const src = meta && typeof meta === 'object' ? meta : {};
  const media = src.media || null;
  const player = src.player || null;
  const streamMeta = src.streamMeta || null;

  const isUpcoming = Boolean(src.isUpcoming === true || src.is_upcoming === true);
  if (isUpcoming) {
    return {
      tier: 'upcoming',
      badgeClass: 'storm-badge storm-badge-upcoming',
      badgeStyle: 'background:rgba(245,158,11,0.20);border:1px solid #f59e0b;color:#f59e0b;font-weight:800;text-transform:uppercase;border-radius:6px;',
      label: 'ОЖИДАЕТСЯ',
      isUpcoming: true,
      isCamOrTs: false,
      isVerified4k: false,
      showBadge: true
    };
  }

  const rawTextParts = [
    src.activeQuality,
    src.quality_badge,
    src.quality,
    streamMeta?.activeQuality,
    player?.quality_badge,
    player?.quality,
    media?.quality_badge,
    media?.quality
  ].filter(Boolean).map(v => String(v).trim());
  const combinedText = rawTextParts.join(' ');

  const isCamOrTs = Boolean(
    src.is_cam_or_ts === true ||
    src.quality_tier === 'cam_ts' ||
    streamMeta?.is_cam_or_ts === true ||
    player?.is_cam_or_ts === true ||
    player?.quality_tier === 'cam_ts' ||
    media?.is_cam_or_ts === true ||
    media?.quality_tier === 'cam_ts' ||
    isCamOrTsClient(src.activeQuality) ||
    isCamOrTsClient(src.quality_badge) ||
    isCamOrTsClient(src.quality) ||
    isCamOrTsClient(streamMeta?.activeQuality) ||
    isCamOrTsClient(player?.quality_badge) ||
    isCamOrTsClient(player?.quality) ||
    isCamOrTsClient(media?.quality_badge) ||
    isCamOrTsClient(media?.quality)
  );

  if (isCamOrTs) {
    const isTs = CLIENT_TS_SPECIFIC_REGEX.test(combinedText);
    return {
      tier: 'cam_ts',
      badgeClass: 'storm-badge storm-badge-cam',
      badgeStyle: 'background:rgba(245,158,11,0.22);border:1px solid #f59e0b;color:#fbbf24;font-weight:800;border-radius:6px;',
      label: isTs ? 'TS / Экранка' : 'CAM / Экранка',
      isUpcoming: false,
      isCamOrTs: true,
      isVerified4k: false,
      showBadge: true
    };
  }

  const measuredW = Number(src.measuredWidth || src.videoWidth || streamMeta?.videoWidth || 0);
  const measuredH = Number(src.measuredHeight || src.videoHeight || streamMeta?.videoHeight || 0);
  const activeQualH = parseClientHeightFromText(src.activeQuality || streamMeta?.activeQuality || '');

  const explicitTier = String(
    src.quality_tier ||
    streamMeta?.quality_tier ||
    player?.quality_tier ||
    media?.quality_tier ||
    ''
  ).toLowerCase().trim();

  const explicitVerified4k = Boolean(
    src.is_verified_4k === true ||
    streamMeta?.is_verified_4k === true ||
    player?.is_verified_4k === true ||
    media?.is_verified_4k === true ||
    explicitTier === '4k_uhd' ||
    measuredH >= 1800 ||
    measuredW >= 3200 ||
    activeQualH >= 2160
  );

  if (explicitVerified4k) {
    return {
      tier: '4k_uhd',
      badgeClass: 'storm-badge storm-badge-4k',
      badgeStyle: '',
      label: '4K UHD',
      isUpcoming: false,
      isCamOrTs: false,
      isVerified4k: true,
      showBadge: true
    };
  }

  const primaryQualityStr = String(
    src.activeQuality ||
    src.quality_badge ||
    src.quality ||
    streamMeta?.activeQuality ||
    player?.quality_badge ||
    player?.quality ||
    media?.quality_badge ||
    media?.quality ||
    ''
  ).trim();
  const parsedH = Math.max(measuredH, activeQualH, parseClientHeightFromText(primaryQualityStr));

  if (measuredH >= 1300 || measuredW >= 2400 || explicitTier === '2k_qhd' || parsedH === 1440) {
    return {
      tier: '2k_qhd',
      badgeClass: 'storm-badge storm-badge-hd',
      badgeStyle: '',
      label: '2K QHD',
      isUpcoming: false,
      isCamOrTs: false,
      isVerified4k: false,
      showBadge: true
    };
  }

  if (measuredH >= 950 || measuredW >= 1750 || explicitTier === '1080p_fhd' || parsedH === 1080) {
    return {
      tier: '1080p_fhd',
      badgeClass: 'storm-badge storm-badge-hd',
      badgeStyle: '',
      label: '1080p FHD',
      isUpcoming: false,
      isCamOrTs: false,
      isVerified4k: false,
      showBadge: true
    };
  }

  if (measuredH >= 640 || measuredW >= 1150 || explicitTier === '720p_hd' || parsedH === 720) {
    return {
      tier: '720p_hd',
      badgeClass: 'storm-badge storm-badge-hd',
      badgeStyle: '',
      label: '720p HD',
      isUpcoming: false,
      isCamOrTs: false,
      isVerified4k: false,
      showBadge: true
    };
  }

  if (measuredH >= 360 || measuredW >= 640 || explicitTier === '480p_sd' || parsedH === 480) {
    return {
      tier: '480p_sd',
      badgeClass: 'storm-badge',
      badgeStyle: '',
      label: '480p SD',
      isUpcoming: false,
      isCamOrTs: false,
      isVerified4k: false,
      showBadge: true
    };
  }

  return {
    tier: 'unknown',
    badgeClass: 'storm-badge',
    badgeStyle: '',
    label: '',
    isUpcoming: false,
    isCamOrTs: false,
    isVerified4k: false,
    showBadge: false
  };
}

function isWatchHistoryEnabled() {
  try {
    return localStorage.getItem('storm_save_history') !== 'false';
  } catch (_) {
    return true;
  }
}

function isLowPowerAmbilightDevice() {
  if (isLowRamTvDevice()) return true;
  try {
    if (typeof document !== 'undefined') {
      if (document.documentElement?.getAttribute('data-low-power-pref') === 'true') return true;
      if (document.body?.getAttribute('data-low-power-pref') === 'true') return true;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return false;
}

function unwrapProxyStreamUrl(rawUrl) {
  let out = String(rawUrl || '').trim();
  if (!out) return '';
  const proxyPrefixes = [
    '/api/player/adblock-proxy',
    '/api/player/vpn-proxy',
    '/api/player/hls-vpn-proxy',
    '/api/stream/chunk-proxy'
  ];
  for (let depth = 0; depth < 3; depth++) {
    const matched = proxyPrefixes.some(p => out.includes(p));
    if (!matched) break;
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
      const parsed = new URL(out, origin);
      const inner = parsed.searchParams.get('url');
      if (inner && inner !== out) {
        out = inner;
      } else {
        break;
      }
    } catch (_) {
      break;
    }
  }
  return out;
}

function setQueryParam(rawUrl, key, value) {
  if (typeof rawUrl !== 'string' || !rawUrl) return rawUrl;
  const encKey = encodeURIComponent(key);
  const encVal = encodeURIComponent(String(value));
  const re = new RegExp(`([?&])${encKey}=[^&]*`, 'i');
  if (re.test(rawUrl)) {
    return rawUrl.replace(re, `$1${encKey}=${encVal}`);
  }
  return rawUrl + (rawUrl.includes('?') ? '&' : '?') + `${encKey}=${encVal}`;
}

function removeQueryParam(rawUrl, key) {
  if (typeof rawUrl !== 'string' || !rawUrl) return rawUrl;
  const encKey = encodeURIComponent(key);
  let out = rawUrl.replace(new RegExp(`([?&])${encKey}=[^&]*(&?)`, 'ig'), (_, sep, tail) => {
    if (sep === '?') return tail ? '?' : '';
    return tail ? '&' : '';
  });
  out = out.replace(/[?&]$/, '');
  return out;
}

function renderCamQualityInfoBanner(show, customMessage = '') {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('player-cam-quality-banner');
  if (!show) {
    if (existing) existing.style.display = 'none';
    return;
  }
  const msg = customMessage || 'Театральная запись (Экранка / CAM) - цифровой релиз 4K/FHD ещё ожидается';
  if (existing) {
    const textEl = existing.querySelector('.cam-banner-text');
    if (textEl) textEl.textContent = msg;
    existing.style.display = 'flex';
    return;
  }
  const fallbackBar = document.getElementById('player-fallback-bar');
  const playerContainer = document.getElementById('cinema-player-container');
  const mountParent = fallbackBar?.parentElement || playerContainer?.parentElement;
  if (!mountParent) return;

  const banner = document.createElement('div');
  banner.id = 'player-cam-quality-banner';
  banner.setAttribute('role', 'status');
  banner.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 12px;margin:6px 0;border-radius:8px;background:color-mix(in srgb, var(--ico-amber, #f59e0b) 16%, var(--hyp-surf, var(--bg-secondary)));border:1px solid color-mix(in srgb, var(--ico-amber, #f59e0b) 50%, var(--hyp-border, rgba(245,158,11,0.45)));color:var(--hyp-fg, var(--text-primary));font-size:12px;font-weight:700;line-height:1.35;';
  banner.innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:8px;min-width:0;">
      <svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="warning" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 2.8 21.6 19.8a1.4 1.4 0 0 1-1.2 2H3.6a1.4 1.4 0 0 1-1.2-2L12 2.8Z" fill="var(--ico-amber, #fbbf24)"/><path d="M12 2.8 21.6 19.8a1.4 1.4 0 0 1-1.2 2H12V2.8Z" fill="var(--ico-orange, #fb923c)" fill-opacity="0.42"/><rect x="10.7" y="8.8" width="2.6" height="6.2" rx="1.3" fill="#0f172a"/><circle cx="12" cy="17.8" r="1.4" fill="#0f172a"/></svg>
      <span class="cam-banner-text">${escapeHtml(msg)}</span>
    </span>
    <button type="button" class="storm-btn storm-btn-sm" id="player-cam-banner-dismiss" title="Скрыть уведомление" style="padding:2px 7px;min-width:auto;font-size:11px;line-height:1;">OK</button>
  `;
  const dismissBtn = banner.querySelector('#player-cam-banner-dismiss');
  if (dismissBtn) {
    dismissBtn.onclick = (e) => {
      e.stopPropagation();
      banner.style.display = 'none';
    };
  }
  if (fallbackBar && fallbackBar.parentElement === mountParent) {
    mountParent.insertBefore(banner, fallbackBar);
  } else {
    mountParent.appendChild(banner);
  }
}

function getStudioDockIconSvg(name, size = 16) {
  const s = Number(size) || 16;
  const map = {
    video: 'sliders', audio: 'volume', ambilight: 'sparkle', 'night-audio': 'moon',
    subtitles: 'chat', cleanview: 'shield', franchise: 'layers', xray: 'search',
    bookmarks: 'bookmark', 'cast-tv': 'cast', airing: 'bell', 'direct-stream': 'bolt',
    'vpn-bypass': 'shield', adblock: 'ban', room: 'users', torrserver: 'magnet',
    offline: 'download', close: 'close'
  };
  const key = map[name] || 'close';
  if (typeof window !== 'undefined' && typeof window.stormIcon === 'function') {
    return window.stormIcon(key, s);
  }
  switch (name) {
    case 'video':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="sliders" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.5" y="3.2" width="19" height="17.6" rx="3.4" fill="#0f172a" fill-opacity="0.55" stroke="var(--ico-indigo, #818cf8)" stroke-width="1.2"/><path d="M6.8 6.5v11M12 6.5v11M17.2 6.5v11" stroke="var(--ico-sky, #38bdf8)" stroke-width="2" stroke-linecap="round"/><circle cx="6.8" cy="14" r="2.5" fill="var(--ico-amber, #fbbf24)" stroke="#ffffff" stroke-width="0.9"/><circle cx="12" cy="9.4" r="2.5" fill="var(--ico-pink, #f472b6)" stroke="#ffffff" stroke-width="0.9"/><circle cx="17.2" cy="13.2" r="2.5" fill="var(--ico-emerald, #34d399)" stroke="#ffffff" stroke-width="0.9"/></svg>`;
    case 'audio':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="volume" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M3 9h4l5.2-4.6v15.2L7 15H3a1.5 1.5 0 0 1-1.5-1.5v-3A1.5 1.5 0 0 1 3 9Z" fill="var(--ico-sky, #38bdf8)"/><path d="M7 9l5.2-4.6V12H7V9Z" fill="#ffffff" fill-opacity="0.28"/><path d="M15.4 8.6a4.8 4.8 0 0 1 0 6.8" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2.2" stroke-linecap="round"/><path d="M18.4 5.8a8.6 8.6 0 0 1 0 12.4" stroke="var(--ico-emerald, #34d399)" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    case 'ambilight':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="sparkle" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M11 2.8 13.3 9l6.2 2.3-6.2 2.3L11 19.8 8.7 13.6 2.5 11.3 8.7 9 11 2.8Z" fill="var(--ico-pink, #f472b6)"/><path d="M11 2.8 13.3 9l6.2 2.3L11 11.3V2.8Z" fill="var(--ico-amber, #fbbf24)" fill-opacity="0.78"/><path d="M18.2 14.8l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1 1-2.4Z" fill="var(--ico-cyan, #22d3ee)"/><circle cx="11" cy="11.3" r="1.7" fill="#ffffff" fill-opacity="0.88"/></svg>`;
    case 'night-audio':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="moon" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M18.6 14.8A8.2 8.2 0 0 1 9.2 5.4a8.2 8.2 0 1 0 9.4 9.4Z" fill="var(--ico-indigo, #818cf8)"/><circle cx="17.2" cy="6.6" r="1.4" fill="var(--ico-amber, #fbbf24)"/><circle cx="14.2" cy="9.6" r="1" fill="var(--ico-cyan, #22d3ee)"/></svg>`;
    case 'subtitles':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="chat" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M4.5 4.2h15a2.5 2.5 0 0 1 2.5 2.5v8.8a2.5 2.5 0 0 1-2.5 2.5H9.2L4 21.4V18a2 2 0 0 1-2-2V6.7a2.5 2.5 0 0 1 2.5-2.5Z" fill="var(--ico-sky, #38bdf8)"/><path d="M12 4.2h7.5A2.5 2.5 0 0 1 22 6.7v8.8a2.5 2.5 0 0 1-2.5 2.5H12V4.2Z" fill="#0f172a" fill-opacity="0.14"/><circle cx="8" cy="11.1" r="1.5" fill="#ffffff"/><circle cx="12" cy="11.1" r="1.5" fill="var(--ico-amber, #fbbf24)"/><circle cx="16" cy="11.1" r="1.5" fill="#ffffff"/></svg>`;
    case 'cleanview':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="shield" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 2.2 4 5.5v6c0 5.2 3.4 9.4 8 10.8 4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="var(--ico-emerald, #34d399)"/><path d="M12 2.2v20.1c4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="#0f172a" fill-opacity="0.18"/><path d="M12 2.2 4 5.5v1.8L12 4l8 3.3V5.5L12 2.2Z" fill="var(--ico-amber, #fbbf24)"/><path d="m8.3 12.1 2.6 2.6 5.1-5.3" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'franchise':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="layers" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="m12 13.8 9.2-4.6v2.2L12 16l-9.2-4.6V9.2l9.2 4.6Z" fill="var(--ico-teal, #2dd4bf)"/><path d="m12 17.8 9.2-4.6v2.2L12 20l-9.2-4.6v-2.2l9.2 4.6Z" fill="var(--ico-emerald, #34d399)"/><path d="m12 10.6 9.2-4.5L12 2 2.8 6.1 12 10.6Z" fill="var(--ico-violet, #c084fc)"/><path d="m12 10.6 9.2-4.5L12 2v8.6Z" fill="#0f172a" fill-opacity="0.22"/><path d="m12 14.4 9.2-4.5-2.6-1.3L12 11.9 5.4 8.6 2.8 9.9 12 14.4Z" fill="var(--ico-sky, #38bdf8)"/></svg>`;
    case 'xray':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="search" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="m14.8 14.8 6.4 6.4-2.2 2.2-6.4-6.4 2.2-2.2Z" fill="var(--ico-orange, #fb923c)"/><circle cx="10.4" cy="10.4" r="7.4" fill="var(--ico-sky, #38bdf8)"/><circle cx="10.4" cy="10.4" r="5" fill="#ffffff" fill-opacity="0.88"/><path d="M7.6 8.2a3.6 3.6 0 0 1 4.6-1.1" stroke="var(--ico-cyan, #22d3ee)" stroke-width="1.7" stroke-linecap="round"/></svg>`;
    case 'bookmarks':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="bookmark" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M5.5 3.8A2 2 0 0 1 7.5 2h9a2 2 0 0 1 2 1.8V21l-6.5-4.2L5.5 21V3.8Z" fill="var(--ico-violet, #c084fc)"/><path d="M12 2h4.5a2 2 0 0 1 2 1.8V21L12 16.8V2Z" fill="#0f172a" fill-opacity="0.18"/><path d="M12 5.4l1.1 2.2 2.4.4-1.8 1.7.4 2.4-2.1-1.2-2.1 1.2.4-2.4-1.8-1.7 2.4-.4L12 5.4Z" fill="var(--ico-amber, #fbbf24)"/></svg>`;
    case 'cast-tv':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="cast" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.2" y="4.2" width="19.6" height="15.6" rx="3" fill="var(--ico-sky, #38bdf8)"/><path d="M12 4.2h6.8a3 3 0 0 1 3 3v9.6a3 3 0 0 1-3 3H12V4.2Z" fill="#0f172a" fill-opacity="0.18"/><rect x="4" y="6" width="16" height="12" rx="1.8" fill="#0f172a" fill-opacity="0.5"/><path d="M4.2 15.2a3.2 3.2 0 0 1 3.2 3.2" stroke="var(--ico-amber, #fbbf24)" stroke-width="2.1" stroke-linecap="round"/><path d="M4.2 11.4a7 7 0 0 1 7 7" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2.1" stroke-linecap="round"/><circle cx="4.8" cy="17.8" r="1.3" fill="var(--ico-emerald, #34d399)"/></svg>`;
    case 'airing':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="bell" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6Z" fill="var(--ico-amber, #fbbf24)"/><path d="M12 3a6 6 0 0 1 6 6v4l2 3h-8V3Z" fill="var(--ico-orange, #fb923c)" fill-opacity="0.4"/><path d="M9.4 6.2a3.2 3.2 0 0 0-1.6 3v2.4" stroke="#ffffff" stroke-opacity="0.58" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="18.6" r="2.5" fill="var(--ico-orange, #fb923c)"/></svg>`;
    case 'direct-stream':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="bolt" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M13.6 2 4.2 13.4h6.4L9.2 22l10.6-12h-6.4L13.6 2Z" fill="var(--ico-amber, #fbbf24)"/><path d="M13.6 2l-.2 8h6.4L9.2 22l1.4-8.6" fill="var(--ico-orange, #fb923c)" fill-opacity="0.48"/><path d="M12.2 4.8 6.8 12h3.4l2-7.2Z" fill="#ffffff" fill-opacity="0.52"/></svg>`;
    case 'vpn-bypass':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="shield" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M12 2.2 4 5.5v6c0 5.2 3.4 9.4 8 10.8 4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="var(--ico-emerald, #34d399)"/><path d="M12 2.2v20.1c4.6-1.4 8-5.6 8-10.8v-6L12 2.2Z" fill="#0f172a" fill-opacity="0.18"/><path d="M12 2.2 4 5.5v1.8L12 4l8 3.3V5.5L12 2.2Z" fill="var(--ico-amber, #fbbf24)"/><path d="m8.3 12.1 2.6 2.6 5.1-5.3" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'adblock':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="ban" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-rose, #fb7185)" fill-opacity="0.24" stroke="var(--ico-rose, #fb7185)" stroke-width="2.6"/><path d="M5.6 5.6l12.8 12.8" stroke="var(--ico-rose, #fb7185)" stroke-width="2.8" stroke-linecap="round"/></svg>`;
    case 'room':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="users" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="16.4" cy="8.8" r="3" fill="var(--ico-cyan, #22d3ee)"/><path d="M14.2 19.6c0-3 2-5.2 4.6-5.2 1.8 0 3 1.2 3 3.2v2h-7.6Z" fill="var(--ico-cyan, #22d3ee)"/><circle cx="9.6" cy="8.2" r="3.8" fill="var(--ico-indigo, #818cf8)"/><path d="M2.6 19.8c0-3.8 3.1-6.4 7-6.4s7 2.6 7 6.4H2.6Z" fill="var(--ico-indigo, #818cf8)"/><path d="M9.6 13.4c3.9 0 7 2.6 7 6.4H9.6v-6.4Z" fill="#0f172a" fill-opacity="0.18"/></svg>`;
    case 'torrserver':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="magnet" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M5.5 4.5v7a6.5 6.5 0 0 0 13 0v-7" fill="none" stroke="var(--ico-rose, #fb7185)" stroke-width="4.4" stroke-linecap="butt"/><rect x="3.3" y="3.5" width="4.4" height="3.8" rx="0.9" fill="#ffffff" fill-opacity="0.92"/><rect x="16.3" y="3.5" width="4.4" height="3.8" rx="0.9" fill="var(--ico-cyan, #22d3ee)"/></svg>`;
    case 'offline':
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="download" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="3" y="15.8" width="18" height="5" rx="2" fill="var(--ico-indigo, #818cf8)"/><rect x="4.5" y="16.8" width="15" height="1.2" rx="0.6" fill="#ffffff" fill-opacity="0.32"/><circle cx="17.8" cy="18.3" r="1" fill="var(--ico-emerald, #34d399)"/><path d="M9.6 3.4h4.8v6.8h3.4L12 16l-5.8-5.8h3.4V3.4Z" fill="var(--ico-emerald, #34d399)"/><path d="M12 3.4h2.4v6.8h3.4L12 16V3.4Z" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.55"/></svg>`;
    case 'close':
    default:
      return `<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="close" data-storm-pack="sculpted_toy_hd" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="var(--ico-rose, #fb7185)" fill-opacity="0.22"/><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6" stroke="var(--ico-rose, #fb7185)" stroke-width="3" stroke-linecap="round"/><path d="M7.2 7.2l9.6 9.6" stroke="var(--ico-amber, #fbbf24)" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/></svg>`;
  }
}

function appendLiftPlaybackParams(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.includes('/api/player/lift-embed')) return rawUrl;
  let out = rawUrl;
  if (!/[?&]autoplay=/i.test(out)) {
    out += (out.includes('?') ? '&' : '?') + 'autoplay=1';
  } else {
    out = out.replace(/([?&])autoplay=0\b/i, '$1autoplay=1');
  }
  const isTv = typeof document !== 'undefined' && document.body && document.body.classList.contains('tv-mode');
  if (isTv && !/[?&]tv=/i.test(out)) {
    out += '&tv=1';
  }
  return out;
}

const SINGLETON_BALANCER_KEYS = new Set([
  'lift_adfree', 'kinobox_universal', 'hdrezka_stream', 'collaps_stream',
  'alloha_stream', 'kodik_direct', 'videocdn_stream', 'rhs_stream',
  'bazon_stream', 'anixart_stream', 'anilibria_hls', 'animevost_mp4',
  'vidsrc_player', 'vidlink_player', 'fanfilm4k_uhd', 'webtorrent'
]);

function canonicalizePlayerDedupUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  try {
    const u = new URL(str, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    const cleanParams = new URLSearchParams();
    const ignoreKeys = new Set(['autoplay', 'autoPlay', 'tv', 't', '_', 'ts', 'rnd']);
    const keys = Array.from(u.searchParams.keys()).sort();
    for (const k of keys) {
      if (ignoreKeys.has(k)) continue;
      cleanParams.set(k, u.searchParams.get(k) || '');
    }
    const qs = cleanParams.toString();
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}${qs ? '?' + qs : ''}`.toLowerCase();
  } catch (_) {
    return str.toLowerCase();
  }
}

function deduplicatePlayerSources(players = []) {
  const seenPairs = new Set();
  const seenSingleton = new Map();
  const deduped = [];
  for (const p of (players || [])) {
    if (!p || !p.url) continue;
    const normId = normalizeSourcePriorityKey(p.id || p.balancer || p.name || '');
    const cleanUrl = canonicalizePlayerDedupUrl(p.url);
    const pairKey = `${normId}::${cleanUrl}`;
    if (seenPairs.has(pairKey)) continue;
    if (normId && SINGLETON_BALANCER_KEYS.has(normId) && seenSingleton.has(normId)) {
      const existingIdx = seenSingleton.get(normId);
      const existing = deduped[existingIdx];
      if (existing && p.verified_working && !existing.verified_working) {
        deduped[existingIdx] = { ...existing, ...p };
      }
      continue;
    }
    seenPairs.add(pairKey);
    if (normId && SINGLETON_BALANCER_KEYS.has(normId)) {
      seenSingleton.set(normId, deduped.length);
    }
    deduped.push(p);
  }
  return deduped;
}

let currentMedia = null;
let currentPlayers = [];
let currentActivePlayer = null;
let currentVoiceoverId = null;
let currentEpisodes = [];
let currentEpisodeIndex = 1;
let currentProgressPercent = 0;
let iframeWatchInterval = null;
let currentWatchTimeSeconds = 0;
let hasCinemaHistoryEntry = false;
let isClosingCinemaViaHistoryBack = false;
let activeIframeIsLift = false;
let activeResumePromptState = null;
let isResumePromptPending = false;
let pendingResumeSeekSeconds = 0;
let pendingResumeSeekUntil = 0;
let pendingResumeSeekTimer = null;
let lastResumeSnapshotSyncAt = 0;

// ==========================================
// KICKPI KP1 / ANDROID TV 12-14 NATIVE BRIDGE, AFR & MEDIASESSION (P0-202, P0-203, P0-204, P2-203)
// ==========================================
const STANDARD_VIDEO_FRAME_RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
let activeNativeAfrFps = 0;
let afrRvfcHandle = null;
let afrRvfcVideo = null;
let manifestReportedAfrForVideo = false;

function getAndroidBridge() {
  if (typeof window === 'undefined') return null;
  return window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid || null;
}

function isLowRamTvDevice() {
  try {
    const profile = getStormNativeDeviceProfile();
    return Boolean(
      profile?.isLowRam ||
      profile?.isTv ||
      (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 2)
    );
  } catch (_) {
    return Boolean(
      (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 2) ||
      (typeof document !== 'undefined' && document.body && (document.body.classList.contains('tv-mode') || document.body.classList.contains('storm-low-ram-tv')))
    );
  }
}

function snapToStandardFrameRate(rawFps) {
  const fps = Number(rawFps);
  if (!Number.isFinite(fps) || fps < 20 || fps > 65) return null;
  let best = null;
  let minDiff = Infinity;
  for (let i = 0; i < STANDARD_VIDEO_FRAME_RATES.length; i++) {
    const candidate = STANDARD_VIDEO_FRAME_RATES[i];
    const diff = Math.abs(fps - candidate);
    if (diff < minDiff) {
      minDiff = diff;
      best = candidate;
    }
  }
  return minDiff <= 0.65 ? best : null;
}

function extractHlsLevelFps(level) {
  if (!level) return null;
  const raw = level.frameRate || level.attrs?.['FRAME-RATE'] || level.attrs?.FRAME_RATE || null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function applyNativeAutoFrameRate(fps) {
  try {
    if (localStorage.getItem('storm_afr_enabled') === 'false') return false;
  } catch (_) { /* storm-monolith handled */ void _; }

  const snapped = snapToStandardFrameRate(fps);
  if (!snapped) return false;
  if (Math.abs(activeNativeAfrFps - snapped) < 0.001) return true;

  const bridge = getAndroidBridge();
  if (bridge && typeof bridge.setPlaybackFrameRate === 'function') {
    try {
      bridge.setPlaybackFrameRate(snapped);
      activeNativeAfrFps = snapped;
      return true;
    } catch (_) {
      return false;
    }
  }
  return false;
}

function cancelVideoFrameRateProbe() {
  if (afrRvfcHandle !== null && afrRvfcVideo && typeof afrRvfcVideo.cancelVideoFrameCallback === 'function') {
    try {
      afrRvfcVideo.cancelVideoFrameCallback(afrRvfcHandle);
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  afrRvfcHandle = null;
  afrRvfcVideo = null;
}

export function resetNativeAutoFrameRate() {
  cancelVideoFrameRateProbe();
  activeNativeAfrFps = 0;
  manifestReportedAfrForVideo = false;
  const bridge = getAndroidBridge();
  if (bridge && typeof bridge.resetDisplayFrameRate === 'function') {
    try {
      bridge.resetDisplayFrameRate();
    } catch (_) { /* storm-monolith handled */ void _; }
  }
}

function startVideoFrameRateProbe(video) {
  cancelVideoFrameRateProbe();
  if (!video || typeof video.requestVideoFrameCallback !== 'function') return;
  try {
    if (localStorage.getItem('storm_afr_enabled') === 'false') return;
  } catch (_) { /* storm-monolith handled */ void _; }
  if (manifestReportedAfrForVideo && activeNativeAfrFps > 0) return;

  const deltas = [];
  let prevMediaTime = null;
  let prevPresentedFrames = null;
  let attempts = 0;
  const maxAttempts = 28;
  afrRvfcVideo = video;

  const onFrame = (_now, metadata) => {
    afrRvfcHandle = null;
    if (afrRvfcVideo !== video || !video.isConnected || video.ended) return;
    if (manifestReportedAfrForVideo && activeNativeAfrFps > 0) return;

    attempts++;
    if (metadata && Number.isFinite(metadata.mediaTime) && Number.isFinite(metadata.presentedFrames)) {
      if (prevMediaTime !== null && prevPresentedFrames !== null) {
        const frameSteps = metadata.presentedFrames - prevPresentedFrames;
        const dt = metadata.mediaTime - prevMediaTime;
        if (frameSteps > 0 && dt > 0) {
          const perFrameDt = dt / frameSteps;
          if (perFrameDt >= 0.012 && perFrameDt <= 0.06) {
            deltas.push(perFrameDt);
          }
        }
      }
      prevMediaTime = metadata.mediaTime;
      prevPresentedFrames = metadata.presentedFrames;
    }

    if (deltas.length >= 12) {
      const sorted = deltas.slice().sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const medianDelta = sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) / 2
        : sorted[mid];
      if (medianDelta > 0) {
        const measuredFps = 1 / medianDelta;
        applyNativeAutoFrameRate(measuredFps);
      }
      return;
    }

    if (attempts < maxAttempts && !video.paused && !video.ended) {
      afrRvfcHandle = video.requestVideoFrameCallback(onFrame);
    }
  };

  afrRvfcHandle = video.requestVideoFrameCallback(onFrame);
}

function syncAndroidMediaSession(video = null, forcePlaying = null) {
  const bridge = getAndroidBridge();
  if (!bridge || typeof bridge.updateMediaSession !== 'function') return;
  try {
    const title = cleanVideoTitle(currentMedia?.title || document.getElementById('cinema-modal-title')?.textContent || 'STORM MULTIMEDIA');
    const isSeries = currentMedia ? checkIfMediaIsSeries(currentMedia) : false;
    const season = Math.max(1, parseInt(quickBarActiveSeason || activeTrackingSeason || currentMedia?.season || 1, 10) || 1);
    const episode = Math.max(1, parseInt(quickBarActiveEpisode || activeTrackingEpisode || currentEpisodeIndex || currentMedia?.episode || 1, 10) || 1);
    const subtitleParts = [];
    if (isSeries) {
      subtitleParts.push(`Сезон ${season}, Серия ${episode}`);
    } else if (currentMedia?.year) {
      subtitleParts.push(String(currentMedia.year));
    }
    if (currentActivePlayer?.quality) {
      subtitleParts.push(String(currentActivePlayer.quality));
    }
    const subtitle = subtitleParts.join(' - ') || 'STORM MULTIMEDIA';

    const v = video || document.getElementById('storm-video-player');
    const isPlaying = forcePlaying !== null
      ? Boolean(forcePlaying)
      : Boolean(v ? (!v.paused && !v.ended) : Boolean(currentActivePlayer));
    const posMs = v && Number.isFinite(v.currentTime)
      ? Math.max(0, Math.round(v.currentTime * 1000))
      : Math.max(0, Math.round((currentWatchTimeSeconds || 0) * 1000));
    const durMs = v && Number.isFinite(v.duration) && v.duration > 0
      ? Math.round(v.duration * 1000)
      : 0;

    bridge.updateMediaSession(String(title), String(subtitle), Boolean(isPlaying), Number(posMs), Number(durMs));
  } catch (_) { /* storm-monolith handled */ void _; }
}

function isDolbyVisionSourceOrRelease(item) {
  if (!item) return false;
  if (item.codec_meta && item.codec_meta.dolbyVision === true) return true;
  const text = `${item.title || ''} ${item.name || ''} ${item.quality || ''} ${item.codec || ''} ${item.badge || ''} ${item.videoCodec || ''}`;
  return /dolby\s*vision|\bdvh1\b|\bdvhe\b|\bdv\b/i.test(text);
}

function isPreferredKp1CodecOrHdr(item) {
  if (!item) return false;
  if (item.codec_meta && (item.codec_meta.av1 || item.codec_meta.hevc || item.codec_meta.hdr10Plus || item.codec_meta.hdr10)) {
    return true;
  }
  const text = `${item.title || ''} ${item.name || ''} ${item.quality || ''} ${item.codec || ''} ${item.videoCodec || ''}`;
  return /\bav01\b|\bav1\b|\bhvc1\b|\bhev1\b|\bhevc\b|h\.?265|\bvp09\b|\bvp9\b|hdr10\+?/i.test(text);
}

function formatResumeTimecode(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeResumeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

function saveMediaResumeSnapshot(override = {}) {
  if (!isWatchHistoryEnabled()) return;
  if (!currentMedia || !currentMedia.id) return;
  const mediaId = String(override.media_id || currentMedia.id || activeTrackingMediaId || '').trim();
  const cleanT = cleanVideoTitle(override.title || currentMedia.title || '');
  if (!mediaId || !cleanT) return;

  const isSeries = Boolean(
    override.is_series !== undefined
      ? override.is_series
      : checkIfMediaIsSeries(currentMedia)
  );
  const season = Math.max(1, parseInt(override.season ?? quickBarActiveSeason ?? activeTrackingSeason ?? currentMedia.season ?? 1, 10) || 1);
  const episode = Math.max(1, parseInt(override.episode ?? quickBarActiveEpisode ?? activeTrackingEpisode ?? currentEpisodeIndex ?? currentMedia.episode ?? 1, 10) || 1);

  const videoEl = document.querySelector('#cinema-player-wrapper video, .cinema-video-element');
  const rawSec = override.time_seconds !== undefined
    ? Number(override.time_seconds)
    : (videoEl && !isNaN(videoEl.currentTime) && videoEl.currentTime > 0
        ? videoEl.currentTime
        : (currentWatchTimeSeconds > 0 ? currentWatchTimeSeconds : activeTrackingWatchedSeconds));
  const timeSeconds = Math.max(0, Math.round(Number(rawSec) || 0));

  const rawDur = override.duration_seconds !== undefined
    ? Number(override.duration_seconds)
    : (videoEl && !isNaN(videoEl.duration) && isFinite(videoEl.duration) && videoEl.duration > 30
        ? videoEl.duration
        : (activeTrackingDurationSeconds > 30 ? activeTrackingDurationSeconds : (isSeries ? 1440 : 5400)));
  const durationSeconds = Math.max(60, Math.round(Number(rawDur) || (isSeries ? 1440 : 5400)));

  // Не перезаписываем существующую точку остановки, пока плашка «Продолжить?» открыта и пользователь еще не начал активный просмотр
  if (isResumePromptPending && !override.forceSave && timeSeconds < 20) {
    return;
  }

  // Сохраняем только если есть реальный прогресс (>= 10 сек) или выбран сезон/серия > 1
  if (!override.forceSave && timeSeconds < 10 && (!isSeries || (season <= 1 && episode <= 1))) {
    return;
  }

  // Если старый снимок на той же серии имел большее время, а сейчас 0 сек без явного переключения серии - не затираем время
  const titleKey = normalizeResumeTitleKey(cleanT);
  try {
    const prevRaw = localStorage.getItem(`storm_resume_state_${mediaId}`) || (titleKey ? localStorage.getItem(`storm_resume_state_title_${titleKey}`) : null);
    if (prevRaw && timeSeconds < 10 && !override.resetTime) {
      const prev = JSON.parse(prevRaw);
      if (prev && Number(prev.season) === season && Number(prev.episode) === episode && Number(prev.time_seconds) >= 10) {
        return;
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const now = Date.now();
  const pct = durationSeconds > 0 ? Math.min(100, Math.round((timeSeconds / durationSeconds) * 100)) : 0;
  const realWatchedSeconds = override.resetTime
    ? 0
    : Math.max(0, Math.round(Number(override.real_watched_seconds ?? activeRealWatchedSeconds) || 0));

  const snapshot = {
    media_id: mediaId,
    source: currentMedia.source || 'tmdb',
    title: cleanT,
    poster_url: currentMedia.poster || currentMedia.poster_url || '',
    media_type: currentMedia.media_type || (isSeries ? 'series' : 'movie'),
    year: currentMedia.year || '',
    is_series: isSeries,
    season,
    episode,
    time_seconds: timeSeconds,
    real_watched_seconds: realWatchedSeconds,
    duration_seconds: durationSeconds,
    progress_percent: pct,
    timecode: formatResumeTimecode(timeSeconds),
    updated_at: now
  };

  try {
    if (realWatchedSeconds >= 600 && timeSeconds >= 600) {
      localStorage.setItem(`storm_resume_state_${mediaId}`, JSON.stringify(snapshot));
      if (titleKey) {
        localStorage.setItem(`storm_resume_state_title_${titleKey}`, JSON.stringify(snapshot));
      }
    }
    if (isSeries && timeSeconds >= 5) {
      localStorage.setItem(`storm_ep_watchtime_${mediaId}_s${season}_e${episode}`, String(timeSeconds));
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  if ((realWatchedSeconds >= 600 && timeSeconds >= 600) || pct >= 90) {
    if (override.forceSync || (now - lastResumeSnapshotSyncAt >= 10000)) {
      lastResumeSnapshotSyncAt = now;
      const seasonsList = (quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0)
        ? quickBarSeriesData.seasons
        : (Array.isArray(currentMedia?.seasons) ? currentMedia.seasons : []);

      const normalizedSeasons = seasonsList
        .map((sObj, idx) => {
          const sNum = Number(sObj?.season ?? sObj?.season_number) || (idx + 1);
          const epsArr = Array.isArray(sObj?.episodes) ? sObj.episodes : [];
          const epCount = epsArr.length || Number(sObj?.episode_count ?? sObj?.episodes_count) || 0;
          return { season: sNum, episodes: epsArr, count: epCount };
        })
        .sort((a, b) => a.season - b.season);

      const activeSeasonMeta = normalizedSeasons.find(sObj => sObj.season === season);
      const totalEp = (activeSeasonMeta && activeSeasonMeta.count > 0)
        ? activeSeasonMeta.count
        : ((Array.isArray(currentEpisodes) && currentEpisodes.length > 0) ? currentEpisodes.length : (Number(currentMedia?.total_episodes) || 1));

      const maxSeasonFromList = normalizedSeasons.length > 0
        ? Math.max(...normalizedSeasons.map(sObj => sObj.season), normalizedSeasons.length)
        : 0;
      const totalSeasons = Math.max(1, maxSeasonFromList, Number(currentMedia?.total_seasons) || 0, season);

      const hasNextInSeason = Boolean(isSeries && totalEp > 0 && episode < totalEp);
      const nextSeasonObj = isSeries ? normalizedSeasons.find(sObj => sObj.season > season) : null;
      const hasNextSeason = Boolean(isSeries && (nextSeasonObj || totalSeasons > season));

      let nextSeasonNum = season;
      let nextEpisodeNum = episode;
      let hasNext = false;

      if (hasNextInSeason) {
        nextSeasonNum = season;
        nextEpisodeNum = episode + 1;
        hasNext = true;
      } else if (hasNextSeason) {
        nextSeasonNum = nextSeasonObj ? nextSeasonObj.season : (season + 1);
        const firstNextEp = nextSeasonObj?.episodes?.[0];
        nextEpisodeNum = Number(firstNextEp?.episode ?? firstNextEp?.episode_number ?? firstNextEp?.ordinal ?? firstNextEp?.position) || 1;
        hasNext = true;
      }

      const isFinalEpisode = Boolean(isSeries && !hasNext);

      try {
        if (pct >= 90 && isSeries && hasNext) {
          syncWatchProgress({
            media_id: mediaId,
            source: snapshot.source,
            title: cleanT,
            poster_url: snapshot.poster_url,
            media_type: snapshot.media_type,
            year: snapshot.year,
            season: nextSeasonNum,
            episode: nextEpisodeNum,
            completed_season: season,
            completed_episode: episode,
            total_episodes: totalEp,
            total_seasons: totalSeasons,
            duration_seconds: durationSeconds,
            time_seconds: 0,
            real_watched_seconds: realWatchedSeconds,
            progress_percent: 0,
            is_series: true,
            is_next_episode: true,
            has_next_episode: true,
            is_final_episode: false
          });
        } else {
          syncWatchProgress({
            media_id: mediaId,
            source: snapshot.source,
            title: cleanT,
            poster_url: snapshot.poster_url,
            media_type: snapshot.media_type,
            year: snapshot.year,
            season,
            episode,
            total_episodes: totalEp,
            total_seasons: totalSeasons,
            duration_seconds: durationSeconds,
            time_seconds: timeSeconds,
            real_watched_seconds: realWatchedSeconds,
            progress_percent: pct,
            is_series: isSeries,
            has_next_episode: Boolean(isSeries && hasNext),
            is_final_episode: isFinalEpisode
          });
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  }
}

function analyzeSeriesWatchState(mediaObj, detailsObj = null) {
  const merged = { ...(mediaObj || {}), ...(detailsObj || {}) };
  const mediaId = String(merged.id || merged.media_id || '').trim();
  if (!mediaId) return null;

  let rawSeasons = [];
  if (detailsObj && Array.isArray(detailsObj.seasons) && detailsObj.seasons.length > 0) {
    rawSeasons = detailsObj.seasons;
  } else if (typeof quickBarSeriesData !== 'undefined' && quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0) {
    rawSeasons = quickBarSeriesData.seasons;
  } else if (Array.isArray(merged.seasons) && merged.seasons.length > 0) {
    rawSeasons = merged.seasons;
  }

  const seasonMap = new Map();
  rawSeasons.forEach((s, idx) => {
    const sNum = Number(s.season_number || s.season) || (idx + 1);
    const epsArr = Array.isArray(s.episodes) ? s.episodes : [];
    const count = epsArr.length || Number(s.episode_count || s.episodes_count) || 0;
    if (sNum > 0) {
      seasonMap.set(sNum, {
        season: sNum,
        total: count,
        epNumbers: epsArr.length > 0
          ? epsArr.map((e, i) => Number(e.episode || e.episode_number || e.ordinal || e.position) || (i + 1)).sort((a, b) => a - b)
          : Array.from({ length: count }, (_, i) => i + 1)
      });
    }
  });

  // Дополняем сезонами из localStorage, если список сезонов с сервера еще загружается
  for (let s = 1; s <= 25; s++) {
    try {
      const rawW = localStorage.getItem(`storm_watched_eps_${mediaId}_s${s}`) || (s === 1 ? localStorage.getItem(`storm_watched_eps_${mediaId}`) : null);
      const expSt = localStorage.getItem(`storm_season_status_${mediaId}_s${s}`);
      if (rawW || expSt) {
        const parsed = rawW ? JSON.parse(rawW) : [];
        const maxWatched = Array.isArray(parsed) && parsed.length > 0 ? Math.max(...parsed.map(Number).filter(Boolean)) : 0;
        if (!seasonMap.has(s)) {
          const cnt = Math.max(maxWatched, 1);
          seasonMap.set(s, {
            season: s,
            total: cnt,
            epNumbers: Array.from({ length: cnt }, (_, i) => i + 1),
            fromLocalStorageOnly: true
          });
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  const sortedSeasons = Array.from(seasonMap.values()).sort((a, b) => a.season - b.season);
  if (sortedSeasons.length === 0) return null;

  let totalWatchedCount = 0;
  let totalAvailableCount = 0;
  let lastWatchedSeason = 1;
  let lastWatchedEpisode = 1;
  let firstUnwatchedAfterStart = null;
  let hasAnyWatched = false;

  for (const sInfo of sortedSeasons) {
    const sNum = sInfo.season;
    const watchedSet = getWatchedEpisodes(mediaId, sNum);
    const explicitSt = getSeasonExplicitStatus(mediaId, sNum);
    const isSeasonExplicitlyCompleted = explicitSt === 'completed';
    const epNums = sInfo.epNumbers.length > 0 ? sInfo.epNumbers : [1];

    totalAvailableCount += epNums.length;

    for (const epNum of epNums) {
      const isEpDone = isSeasonExplicitlyCompleted || watchedSet.has(epNum);
      if (isEpDone) {
        hasAnyWatched = true;
        totalWatchedCount++;
        if (sNum > lastWatchedSeason || (sNum === lastWatchedSeason && epNum >= lastWatchedEpisode)) {
          lastWatchedSeason = sNum;
          lastWatchedEpisode = epNum;
        }
      }
    }
  }

  // Находим первую непросмотренную серию, идущую ПОСЛЕ первой просмотренной (или в следующем сезоне)
  if (hasAnyWatched) {
    for (const sInfo of sortedSeasons) {
      const sNum = sInfo.season;
      const watchedSet = getWatchedEpisodes(mediaId, sNum);
      const isSeasonExplicitlyCompleted = getSeasonExplicitStatus(mediaId, sNum) === 'completed';
      if (isSeasonExplicitlyCompleted) continue;

      const epNums = sInfo.epNumbers;
      // Если весь сезон уже просмотрен по количеству серий
      if (sInfo.total > 0 && watchedSet.size >= sInfo.total) continue;

      for (const epNum of epNums) {
        if (!watchedSet.has(epNum)) {
          firstUnwatchedAfterStart = { season: sNum, episode: epNum };
          break;
        }
      }
      if (firstUnwatchedAfterStart) break;
    }
  }

  const allAvailableWatched = hasAnyWatched && totalAvailableCount > 0 && totalWatchedCount >= totalAvailableCount && !firstUnwatchedAfterStart;

  return {
    hasAnyWatched,
    allAvailableWatched,
    totalWatchedCount,
    totalAvailableCount,
    lastWatchedSeason,
    lastWatchedEpisode,
    firstUnwatchedAfterStart,
    sortedSeasons
  };
}

function isSeriesEpisodeAlreadyCompleted(mediaId, seasonNum, episodeNum, timeSec = 0, durSec = 0) {
  if (!mediaId) return false;
  const sNum = Math.max(1, Number(seasonNum) || 1);
  const eNum = Math.max(1, Number(episodeNum) || 1);
  try {
    if (getSeasonExplicitStatus(mediaId, sNum) === 'completed') return true;
    const watchedSet = getWatchedEpisodes(mediaId, sNum);
    if (watchedSet.has(eNum)) return true;
  } catch (_) { /* storm-monolith handled */ void _; }
  if (durSec > 60 && (timeSec / durSec) >= 0.90) return true;
  return false;
}

export function resolveMediaResumeState(mediaItem, details = null, options = {}) {
  if (!mediaItem && !details) return null;
  const merged = { ...(mediaItem || {}), ...(details || {}) };
  const mediaId = String(merged.id || merged.media_id || '').trim();
  const cleanT = cleanVideoTitle(merged.title || mediaItem?.title || '');
  const titleKey = normalizeResumeTitleKey(cleanT);
  const isSeries = checkIfMediaIsSeries(merged);

  if (isSeries && mediaId) {
    const seriesAnalysis = analyzeSeriesWatchState(merged, details);
    // Если ВСЕ вышедшие сезоны и серии уже отмечены просмотренными - ничего не пишем!
    if (seriesAnalysis && seriesAnalysis.allAvailableWatched) {
      return null;
    }
  }

  const candidates = [];

  // 1. Локальный высокоточный снимок точки остановки
  try {
    const rawById = mediaId ? localStorage.getItem(`storm_resume_state_${mediaId}`) : null;
    if (rawById) {
      const parsed = JSON.parse(rawById);
      if (parsed) candidates.push({ ...parsed, priority: 4 });
    }
    const rawByTitle = titleKey ? localStorage.getItem(`storm_resume_state_title_${titleKey}`) : null;
    if (rawByTitle) {
      const parsed = JSON.parse(rawByTitle);
      if (parsed) candidates.push({ ...parsed, priority: 3 });
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  // 2. Список «Продолжить просмотр» (storm_continue_watching)
  try {
    const rawCW = localStorage.getItem('storm_continue_watching');
    if (rawCW) {
      const list = JSON.parse(rawCW);
      if (Array.isArray(list)) {
        const match = list.find(it => {
          if (!it) return false;
          if (mediaId && String(it.media_id || it.id) === mediaId) return true;
          const itKey = normalizeResumeTitleKey(it.title);
          return Boolean(titleKey && itKey && itKey === titleKey);
        });
        if (match) {
          candidates.push({
            season: parseInt(match.season, 10) || 1,
            episode: parseInt(match.episode, 10) || 1,
            time_seconds: parseInt(match.time_seconds, 10) || 0,
            duration_seconds: parseInt(match.duration_seconds, 10) || 0,
            updated_at: Number(match.updated_at) || 0,
            priority: 2
          });
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  // 3. Серверная запись прогресса из watch_history (details.user_watch_progress)
  if (details && details.user_watch_progress) {
    const wp = details.user_watch_progress;
    candidates.push({
      season: parseInt(wp.season, 10) || 1,
      episode: parseInt(wp.episode, 10) || 1,
      time_seconds: parseInt(wp.time_seconds, 10) || 0,
      duration_seconds: parseInt(wp.duration_seconds, 10) || 0,
      updated_at: Number(wp.updated_at) || 0,
      priority: 2
    });
  }

  // 4. Прямые поля карточки (например при клике из рейла «Продолжить просмотр»)
  if (mediaItem && (mediaItem.time_seconds || mediaItem.season > 1 || mediaItem.episode > 1)) {
    candidates.push({
      season: parseInt(mediaItem.season, 10) || 1,
      episode: parseInt(mediaItem.episode, 10) || 1,
      time_seconds: parseInt(mediaItem.time_seconds, 10) || 0,
      duration_seconds: parseInt(mediaItem.duration_seconds, 10) || 0,
      updated_at: Number(mediaItem.updated_at) || 1,
      priority: 1
    });
  }

  if (isSeries && mediaId) {
    const seriesAnalysis = analyzeSeriesWatchState(merged, details);
    // Отбрасываем кандидатов, которые указывают на УЖЕ ПРОСМОТРЕННЫЕ серии или финальные титры (>= 90%)
    const validUnfinishedCandidates = candidates.filter(c => {
      const s = Math.max(1, parseInt(c.season, 10) || 1);
      const e = Math.max(1, parseInt(c.episode, 10) || 1);
      const t = Math.max(0, Math.round(Number(c.time_seconds) || 0));
      const d = Math.max(0, Math.round(Number(c.duration_seconds) || 1440));
      return !isSeriesEpisodeAlreadyCompleted(mediaId, s, e, t, d);
    });

    if (validUnfinishedCandidates.length > 0) {
      validUnfinishedCandidates.sort((a, b) => {
        const sa = (Number(a.season) || 1) * 1000 + (Number(a.episode) || 1);
        const sb = (Number(b.season) || 1) * 1000 + (Number(b.episode) || 1);
        if (sb !== sa) return sb - sa;
        const ua = Number(a.updated_at) || 0;
        const ub = Number(b.updated_at) || 0;
        if (Math.abs(ub - ua) > 1000) return ub - ua;
        return (Number(b.time_seconds) || 0) - (Number(a.time_seconds) || 0);
      });
      const bestUnfinished = validUnfinishedCandidates[0];
      let sNum = Math.max(1, parseInt(bestUnfinished.season, 10) || 1);
      let eNum = Math.max(1, parseInt(bestUnfinished.episode, 10) || 1);
      // Если по истории просмотров пользователь уже ушел дальше (например, 1 сезон полностью закрыт, а кандидат старый с 1 сезона),
      // используем актуальную непросмотренную серию из seriesAnalysis
      if (seriesAnalysis && seriesAnalysis.firstUnwatchedAfterStart) {
        const nextRank = seriesAnalysis.firstUnwatchedAfterStart.season * 1000 + seriesAnalysis.firstUnwatchedAfterStart.episode;
        const candRank = sNum * 1000 + eNum;
        if (nextRank > candRank) {
          sNum = seriesAnalysis.firstUnwatchedAfterStart.season;
          eNum = seriesAnalysis.firstUnwatchedAfterStart.episode;
        }
      }
      let tSec = Math.max(0, Math.round(Number(bestUnfinished.time_seconds) || 0));
      try {
        const savedEpTime = parseInt(localStorage.getItem(`storm_ep_watchtime_${mediaId}_s${sNum}_e${eNum}`) || '0', 10);
        if (savedEpTime > 0 && savedEpTime < 1300) tSec = savedEpTime;
        else if (sNum !== Number(bestUnfinished.season) || eNum !== Number(bestUnfinished.episode)) tSec = savedEpTime || 0;
      } catch (_) { /* storm-monolith handled */ void _; }
      const dSec = Math.max(60, Math.round(Number(bestUnfinished.duration_seconds) || 1440));
      if (sNum <= 1 && eNum <= 1 && tSec < 10 && (!seriesAnalysis || !seriesAnalysis.hasAnyWatched)) {
        return null;
      }
      return {
        isSeries: true,
        season: sNum,
        episode: eNum,
        timeSeconds: tSec,
        durationSeconds: dSec,
        isAtEpisodeStart: tSec < 10,
        timecode: formatResumeTimecode(tSec),
        updatedAt: Number(bestUnfinished.updated_at) || Date.now()
      };
    }

    // Если все кандидаты из истории указывали на уже просмотренные серии, проверяем: есть ли следующая непросмотренная серия (например, вышла 5 серия 2 сезона)
    if (seriesAnalysis && seriesAnalysis.hasAnyWatched && seriesAnalysis.firstUnwatchedAfterStart) {
      const nextS = seriesAnalysis.firstUnwatchedAfterStart.season;
      const nextE = seriesAnalysis.firstUnwatchedAfterStart.episode;
      let epSec = 0;
      try {
        epSec = parseInt(localStorage.getItem(`storm_ep_watchtime_${mediaId}_s${nextS}_e${nextE}`) || '0', 10) || 0;
      } catch (_) { /* storm-monolith handled */ void _; }
      return {
        isSeries: true,
        season: nextS,
        episode: nextE,
        timeSeconds: epSec,
        durationSeconds: 1440,
        isAtEpisodeStart: epSec < 10,
        timecode: formatResumeTimecode(epSec),
        updatedAt: Date.now()
      };
    }

    // Все серии просмотрены или просмотр еще не начинался
    return null;
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const ua = Number(a.updated_at) || 0;
    const ub = Number(b.updated_at) || 0;
    if (Math.abs(ub - ua) > 1000) return ub - ua;
    return (Number(b.time_seconds) || 0) - (Number(a.time_seconds) || 0);
  });

  const best = candidates[0];
  const season = Math.max(1, parseInt(best.season, 10) || 1);
  const episode = Math.max(1, parseInt(best.episode, 10) || 1);
  const timeSeconds = Math.max(0, Math.round(Number(best.time_seconds) || 0));
  const durationSeconds = Math.max(0, Math.round(Number(best.duration_seconds) || 0));

  if (timeSeconds < 15) return null;
  if (durationSeconds > 60 && (timeSeconds / durationSeconds) >= 0.92) return null;
  if (merged.user_status === 'completed') return null;

  return {
    isSeries: false,
    season,
    episode,
    timeSeconds,
    durationSeconds,
    isAtEpisodeStart: false,
    timecode: formatResumeTimecode(timeSeconds),
    updatedAt: Number(best.updated_at) || Date.now()
  };
}

export function seekPlayerToSeconds(totalSeconds, silent = false) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const tcStr = formatResumeTimecode(sec);

  const video = document.querySelector('#cinema-player-wrapper video, .cinema-video-element');
  if (video) {
    try {
      video.currentTime = sec;
      video.play().catch(() => {});
      if (!silent) showToast(`Перемотка на ${tcStr}`, 'info');
      return true;
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  const iframe = document.querySelector('#cinema-player-wrapper iframe, .cinema-player-iframe');
  if (iframe && iframe.contentWindow) {
    try {
      iframe.contentWindow.postMessage({ type: 'STORM_SEEK_TO', time: sec }, '*');
      iframe.contentWindow.postMessage({ event: 'seek', time: sec }, '*');
      iframe.contentWindow.postMessage({ api: 'seek', time: sec }, '*');
      iframe.contentWindow.postMessage({ type: 'seek', value: sec }, '*');
      iframe.contentWindow.postMessage(JSON.stringify({ type: 'STORM_SEEK_TO', time: sec }), '*');
      if (!silent) showToast(`Перемотка на ${tcStr}`, 'info');
      return true;
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  return false;
}

function startPendingResumeSeekLoop(targetSeconds) {
  if (pendingResumeSeekTimer) {
    clearInterval(pendingResumeSeekTimer);
    pendingResumeSeekTimer = null;
  }
  const sec = Math.max(0, Math.round(Number(targetSeconds) || 0));
  if (sec <= 0) {
    pendingResumeSeekSeconds = 0;
    return;
  }
  pendingResumeSeekSeconds = sec;
  pendingResumeSeekUntil = Date.now() + 14000;

  seekPlayerToSeconds(sec, true);

  let attempts = 0;
  pendingResumeSeekTimer = setInterval(() => {
    attempts++;
    if (!pendingResumeSeekSeconds || Date.now() > pendingResumeSeekUntil || attempts > 20) {
      clearInterval(pendingResumeSeekTimer);
      pendingResumeSeekTimer = null;
      return;
    }
    const video = document.querySelector('#cinema-player-wrapper video, .cinema-video-element');
    if (video && video.readyState >= 1) {
      if (Math.abs((video.currentTime || 0) - pendingResumeSeekSeconds) > 4) {
        try {
          video.currentTime = pendingResumeSeekSeconds;
          video.play().catch(() => {});
        } catch (_) { /* storm-monolith handled */ void _; }
      } else {
        pendingResumeSeekSeconds = 0;
        clearInterval(pendingResumeSeekTimer);
        pendingResumeSeekTimer = null;
        return;
      }
    } else {
      seekPlayerToSeconds(pendingResumeSeekSeconds, true);
    }
  }, 550);
}

function hideResumePromptBanner() {
  const banner = document.getElementById('player-resume-prompt-banner');
  if (banner) {
    banner.style.display = 'none';
  }
}

function renderResumePromptBanner(resumeState) {
  const banner = document.getElementById('player-resume-prompt-banner');
  const textEl = document.getElementById('player-resume-prompt-text');
  const confirmBtn = document.getElementById('player-resume-confirm-btn');
  const restartBtn = document.getElementById('player-resume-restart-btn');
  const closeBtn = document.getElementById('player-resume-close-btn');

  if (!banner || !textEl || !resumeState) return;

  if (resumeState.isSeries) {
    if (resumeState.isAtEpisodeStart || resumeState.timeSeconds < 10) {
      textEl.innerHTML = `Вы остановились на <strong>начале ${resumeState.episode} серии ${resumeState.season} сезона</strong>. Продолжить?`;
    } else {
      textEl.innerHTML = `Вы остановились на <strong>${resumeState.season} сезоне</strong>, <strong>${resumeState.episode} серии</strong>, на времени <strong>${resumeState.timecode}</strong>. Продолжить?`;
    }
  } else {
    textEl.innerHTML = `Вы остановились на времени <strong>${resumeState.timecode}</strong>. Продолжить?`;
  }

  banner.style.display = 'flex';

  if (confirmBtn) {
    confirmBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isResumePromptPending = false;
      hideResumePromptBanner();

      if (resumeState.isSeries) {
        const curS = Number(quickBarActiveSeason || 1);
        const curE = Number(quickBarActiveEpisode || currentEpisodeIndex || 1);
        if (curS !== resumeState.season || curE !== resumeState.episode) {
          playEpisodeByNumber(resumeState.episode, resumeState.season);
          renderSeriesSeasons(currentMedia, resumeState.season, resumeState.episode);
        } else {
          // Убеждаемся, что плеер переключен на нужную серию
          playEpisodeByNumber(resumeState.episode, resumeState.season);
        }
        if (resumeState.timeSeconds > 0) {
          startPendingResumeSeekLoop(resumeState.timeSeconds);
        }
        showToast(`Продолжаем: ${resumeState.season} сезон, ${resumeState.episode} серия с ${resumeState.timecode}`, 'success');
      } else {
        if (resumeState.timeSeconds > 0) {
          startPendingResumeSeekLoop(resumeState.timeSeconds);
        }
        showToast(`Продолжаем просмотр с ${resumeState.timecode}`, 'success');
      }
    };
  }

  if (restartBtn) {
    restartBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isResumePromptPending = false;
      pendingResumeSeekSeconds = 0;
      if (pendingResumeSeekTimer) {
        clearInterval(pendingResumeSeekTimer);
        pendingResumeSeekTimer = null;
      }
      hideResumePromptBanner();

      if (resumeState.isSeries) {
        playEpisodeByNumber(1, 1);
        renderSeriesSeasons(currentMedia, 1, 1);
      }
      seekPlayerToSeconds(0, true);
      saveMediaResumeSnapshot({
        season: 1,
        episode: 1,
        time_seconds: 0,
        forceSave: true,
        resetTime: true
      });
      showToast('Воспроизведение с самого начала', 'info');
    };
  }

  if (closeBtn) {
    closeBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isResumePromptPending = false;
      hideResumePromptBanner();
    };
  }
}

function replaceIframeSrcNoHistory(iframe, newUrl) {
  if (!iframe || !newUrl) return;
  try {
    // В полноэкранном режиме ни в коем случае не отсоединяем iframe от DOM, чтобы браузер не сбрасывал Fullscreen!
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement);
    if (isFs) {
      iframe.src = newUrl;
      return iframe;
    }
    const parent = iframe.parentNode;
    if (parent) {
      const fresh = iframe.cloneNode(false);
      fresh.src = newUrl;
      parent.replaceChild(fresh, iframe);
      return fresh;
    }
    if (iframe.contentWindow && iframe.contentWindow.location) {
      iframe.contentWindow.location.replace(newUrl);
      return iframe;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  iframe.src = newUrl;
  return iframe;
}

// Ночной звук (Web Audio Compressor)
let audioCtx = null;
let audioSourceNode = null;
let compressorNode = null;
let nightAudioModeEnabled = localStorage.getItem('storm_night_audio') === 'true';
let xrayVisible = false;

// Сессия попыток источников для предотвращения бесконечного зацикливания
const failedSourcesSession = new Set();
const triedSourcesForCurrentMedia = new Set();
let lastUserManualSelectionTime = 0;
let lastAutoSwitchMessageAt = 0;
let mediaOpenSequence = 0;
let currentMediaSessionToken = 0;
let activeWorkingSourceMap = new Map();

export function isAnimeMediaItem(item) {
  if (!item || typeof item !== 'object') return false;
  const mt = String(item.media_type || item.type || '').toLowerCase().trim();
  if (mt === 'anime' || mt === 'anime-series' || mt === 'anime-movie' || mt.includes('anime')) {
    return true;
  }
  const src = String(item.source || '').toLowerCase().trim();
  if (src === 'anixart' || src === 'anilibria' || src === 'shikimori') {
    return true;
  }
  const cat = String(item.category || '').toLowerCase();
  if (cat.includes('аниме') || cat.includes('anime')) {
    return true;
  }
  const genres = item.genres;
  let hasAnimationMarker = false;
  if (Array.isArray(genres)) {
    for (const g of genres) {
      const id = typeof g === 'object' && g ? Number(g.id || 0) : Number(g || 0);
      const name = typeof g === 'string' ? g : (g?.name || g?.title || '');
      const low = String(name).toLowerCase();
      if (low.includes('аниме') || low.includes('anime')) return true;
      if (id === 16 || low.includes('анимац') || low.includes('мультфильм') || low.includes('animation')) {
        hasAnimationMarker = true;
      }
    }
  } else if (typeof genres === 'string') {
    const low = genres.toLowerCase();
    if (low.includes('аниме') || low.includes('anime')) return true;
    if (low.includes('анимац') || low.includes('мультфильм') || low.includes('animation')) {
      hasAnimationMarker = true;
    }
  }
  if (Array.isArray(item.genre_ids) && item.genre_ids.map(Number).includes(16)) {
    hasAnimationMarker = true;
  }
  // Never misclassify live-action Japanese/Chinese/Korean films: require explicit animation marker before CJK origin
  if (hasAnimationMarker) {
    const origLang = String(item.original_language || '').toLowerCase().trim();
    const rawCountries = Array.isArray(item.countries)
      ? item.countries.map(c => (typeof c === 'string' ? c : (c?.iso_3166_1 || c?.name || ''))).join(' ')
      : String(item.countries || item.country || '');
    const countriesLow = rawCountries.toLowerCase();
    if (origLang === 'ja' || /\bjp\b|япони|japan/i.test(countriesLow)) {
      return true;
    }
  }
  return false;
}

function isFanFilmHostUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const s = rawUrl.toLowerCase();
  return (
    s.includes('stravers') ||
    s.includes('fanfilm4k') ||
    s.includes('fanfilm') ||
    s.includes('transfusion') ||
    s.includes('standoffyc') ||
    s.includes('allplay')
  );
}

export function isDirectFanFilmUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/do=search/i.test(trimmed)) return false;
  if (/fanfilm4k\.media\/?$/i.test(trimmed)) return false;
  return (
    trimmed.startsWith('/api/player/fanfilm-embed') ||
    /stravers\.live/i.test(trimmed) ||
    /transfusion|standoffyc|allplay/i.test(trimmed) ||
    /fanfilm4k\.media\/\d+/i.test(trimmed) ||
    /fanfilm4k\.media\/[a-z0-9_-]+\/\d+/i.test(trimmed)
  );
}

export function isMediaItemGenuinelyReleased(media = currentMedia) {
  if (!media || typeof media !== 'object') return false;
  const currentYear = new Date().getFullYear();
  const yearCandidate = media.year || (typeof detectClientYear === 'function' ? detectClientYear(media) : '');
  const yearMatch = String(yearCandidate || '').match(/\b(19\d\d|20\d\d)\b/);
  const parsedYear = yearMatch ? parseInt(yearMatch[1], 10) : NaN;
  if (Number.isFinite(parsedYear) && parsedYear >= 1900 && parsedYear <= currentYear) {
    return true;
  }
  if (Number(media.episodes_released || 0) > 0) {
    return true;
  }
  if (Array.isArray(media.seasons) && media.seasons.length > 0) {
    return true;
  }
  if (Array.isArray(media.episodes) && media.episodes.length > 0) {
    return true;
  }
  const src = String(media.source || '').toLowerCase().trim();
  if (['anilibria', 'anixart', 'shikimori'].includes(src)) {
    return true;
  }
  if (quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0) {
    return true;
  }
  if (typeof document !== 'undefined') {
    const hasQuickSeason = Boolean(document.querySelector('#quick-season-list .quick-dropdown-item'));
    const hasQuickEp = Boolean(document.querySelector('#quick-episode-list .quick-dropdown-item'));
    if (hasQuickSeason || hasQuickEp) {
      return true;
    }
  }
  return false;
}

export function syncPlayerStatusIndicators(input = {}) {
  const opts = typeof input === 'string' ? { state: input } : (input || {});
  const state = opts.state || 'auto';
  const player = opts.player || currentActivePlayer;
  const genuinelyReleased = isMediaItemGenuinelyReleased(currentMedia);
  const quickBarEl = typeof document !== 'undefined' ? document.getElementById('player-series-quick-bar') : null;
  const hasActiveSeriesSelectors = Boolean(
    (quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0) ||
    (quickBarEl && quickBarEl.style.display !== 'none' && (
      document.querySelector('#quick-season-list .quick-dropdown-item') ||
      document.querySelector('#quick-episode-list .quick-dropdown-item')
    ))
  );

  let isUpcoming = false;
  if (state === 'upcoming' || opts.isUpcoming === true) {
    isUpcoming = !genuinelyReleased && !hasActiveSeriesSelectors;
  } else if (state === 'playing' || state === 'switching' || state === 'ready' || state === 'trailer') {
    isUpcoming = false;
  } else {
    isUpcoming = Boolean(currentMedia?.is_upcoming) && !genuinelyReleased && !hasActiveSeriesSelectors;
  }

  const sideBadge = typeof document !== 'undefined' ? document.getElementById('cinema-side-quality-badge') : null;
  const inpBadge = typeof document !== 'undefined' ? document.getElementById('inplayer-badge') : null;
  const telText = typeof document !== 'undefined' ? document.getElementById('telemetry-text') : null;
  const curQuality = typeof document !== 'undefined' ? document.getElementById('player-current-quality') : null;

  const qState = formatPlayerQualityState({
    media: currentMedia,
    player,
    streamMeta: activeLiftStreamMeta,
    isUpcoming,
    quality: opts.quality,
    activeQuality: opts.activeQuality,
    measuredWidth: opts.measuredWidth,
    measuredHeight: opts.measuredHeight,
    is_cam_or_ts: opts.is_cam_or_ts,
    is_verified_4k: opts.is_verified_4k
  });

  if (qState.isUpcoming) {
    if (sideBadge) {
      sideBadge.className = qState.badgeClass;
      sideBadge.setAttribute('style', qState.badgeStyle);
      sideBadge.textContent = qState.label;
    }
    if (inpBadge) {
      inpBadge.innerHTML = `${_ico('clock', 12)} <span>ОЖИДАЕТСЯ</span>`;
    }
    if (telText) {
      telText.textContent = 'Ожидается цифровой релиз';
    }
    if (curQuality) {
      curQuality.textContent = 'ОЖИДАЕТСЯ';
    }
    return;
  }

  const displayQuality = qState.label || '';

  if (sideBadge) {
    if (qState.showBadge && displayQuality) {
      sideBadge.className = qState.badgeClass;
      if (qState.badgeStyle) {
        sideBadge.setAttribute('style', qState.badgeStyle);
      } else {
        sideBadge.removeAttribute('style');
      }
      sideBadge.textContent = displayQuality;
    } else {
      sideBadge.className = 'storm-badge';
      sideBadge.style.display = 'none';
      sideBadge.textContent = '';
    }
  }

  if (inpBadge) {
    const isSeries = quickBarSeriesData?.type !== 'movie' && checkIfMediaIsSeries(currentMedia);
    if (opts.inplayerBadgeText) {
      inpBadge.textContent = opts.inplayerBadgeText;
    } else if (qState.isCamOrTs && !isSeries) {
      inpBadge.textContent = displayQuality;
    } else if (isSeries) {
      const seriesLabel = (quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0)
        ? `С${quickBarActiveSeason || 1} - Э${quickBarActiveEpisode || 1}`
        : `Серия ${currentEpisodeIndex || 1}`;
      inpBadge.innerHTML = `${_ico('tv', 12)} <span>${escapeHtml(qState.isCamOrTs ? `${seriesLabel} (${displayQuality})` : seriesLabel)}</span>`;
    } else {
      inpBadge.innerHTML = displayQuality ? escapeHtml(displayQuality) : `${_ico('film', 12)} <span>Фильм</span>`;
    }
  }

  if (telText) {
    if (opts.telemetryText) {
      telText.textContent = opts.telemetryText;
    } else if (state === 'switching') {
      telText.textContent = 'Подбор рабочего источника...';
    } else if (state === 'trailer') {
      telText.textContent = 'Трейлер - Поток активен';
    } else {
      const sourceModeLabel = player?.id === 'lift_adfree' ? 'Без рекламы' : 'Прямой поток';
      telText.textContent = displayQuality
        ? `${displayQuality} - ${sourceModeLabel} - OK`
        : `${sourceModeLabel} - OK`;
    }
  }

  if (curQuality) {
    curQuality.textContent = displayQuality || 'Auto';
  }
}

function normalizeSourcePriorityKey(playerId) {
  const pid = String(playerId || '').toLowerCase().trim();
  if (pid.startsWith('anixart_src_')) return pid;
  if (pid === 'anixart_stream' || pid === 'anixart' || pid.startsWith('anixart_')) return 'anixart_stream';
  if (pid === 'anilibria_hls' || pid.includes('anilibria')) return 'anilibria_hls';
  if (pid.startsWith('yummyanime_')) return pid;
  if (pid.includes('yummyanime')) return 'yummyanime_stream';
  if (pid === 'animevost_mp4' || pid.includes('animevost')) return 'animevost_mp4';
  if (pid === 'kodik_direct' || pid === 'kodik' || pid === 'kodik_player' || pid.includes('kodik')) return 'kodik_direct';
  if (pid === 'kinobox_universal' || pid === 'kinobox' || pid === 'kinobox_all' || pid.includes('kinobox')) return 'kinobox_universal';
  if (pid === 'lift_adfree' || pid === 'lift' || pid.includes('lift')) return 'lift_adfree';
  if (pid === 'alloha_stream' || pid.includes('alloha')) return 'alloha_stream';
  if (pid === 'collaps_stream' || pid.includes('collaps')) return 'collaps_stream';
  if (pid === 'hdrezka_stream' || pid.includes('hdrezka')) return 'hdrezka_stream';
  if (pid === 'fanfilm4k_uhd' || pid === 'fanfilm_4k' || pid === 'fanfilm4k' || pid.includes('fanfilm')) return 'fanfilm4k_uhd';
  if (pid === 'videocdn_stream' || pid.includes('videocdn')) return 'videocdn_stream';
  if (pid === 'rhs_stream' || pid.includes('rhs') || pid.includes('lostfilm')) return 'rhs_stream';
  if (pid === 'bazon_stream' || pid.includes('bazon')) return 'bazon_stream';
  if (pid === 'vk_video_stream' || pid === 'vk_video' || pid.includes('vk_video')) return 'vk_video_stream';
  if (pid === 'rutube_direct_hls') return 'rutube_direct_hls';
  if (pid === 'rutube_stream' || pid === 'rutube' || pid.includes('rutube')) return 'rutube_stream';
  if (pid === 'shikimori_stream' || pid.includes('shikimori')) return 'shikimori_stream';
  if (pid === 'vidlink_player' || pid.includes('vidlink')) return 'vidlink_player';
  if (pid === 'vidsrc_player' || pid.includes('vidsrc')) return 'vidsrc_player';
  if (pid === 'webtorrent' || pid.includes('torrent')) return 'webtorrent';
  return pid;
}

const ANIME_PRIORITY_ORDER = [
  'anixart_stream',
  'anilibria_hls',
  'yummyanime_alloha',
  'yummyanime_kodik',
  'yummyanime_cvh',
  'yummyanime_aksor',
  'yummyanime_stream',
  'animevost_mp4',
  'kodik_direct',
  'kinobox_universal',
  'lift_adfree',
  'alloha_stream',
  'collaps_stream',
  'hdrezka_stream',
  'shikimori_stream',
  'videocdn_stream',
  'rhs_stream',
  'bazon_stream',
  'vk_video_stream',
  'rutube_direct_hls',
  'rutube_stream',
  'vidlink_player',
  'vidsrc_player',
  'fanfilm4k_uhd',
  'webtorrent'
];

const MOVIE_SERIES_PRIORITY_ORDER = [
  'lift_adfree',
  'alloha_stream',
  'collaps_stream',
  'hdrezka_stream',
  'fanfilm4k_uhd',
  'videocdn_stream',
  'kinobox_universal',
  'kodik_direct',
  'rhs_stream',
  'bazon_stream',
  'vk_video_stream',
  'rutube_direct_hls',
  'rutube_stream',
  'vidlink_player',
  'vidsrc_player',
  'webtorrent'
];

function getSourcePriorityRank(player, mediaItem = currentMedia) {
  if (!player) return 999;
  const key = normalizeSourcePriorityKey(player.id);
  if (key === 'fanfilm4k_uhd' && !isDirectFanFilmUrl(player.url)) {
    return 950;
  }
  const order = isAnimeMediaItem(mediaItem) ? ANIME_PRIORITY_ORDER : MOVIE_SERIES_PRIORITY_ORDER;
  if (key.startsWith('anixart_src_')) return 1;
  if (key.startsWith('yummyanime_')) {
    const yIdx = order.indexOf(key);
    return yIdx >= 0 ? yIdx : order.indexOf('yummyanime_stream');
  }
  const idx = order.indexOf(key);
  return idx >= 0 ? idx : 500;
}

function getShortPlayerDisplayName(player) {
  if (!player) return 'Резерв';
  const key = normalizeSourcePriorityKey(player.id);
  if (key.startsWith('anixart_src_')) return player.badge || player.name || 'AniXart';
  if (key.startsWith('yummyanime_')) return player.badge || player.name || 'YummyAnime';
  const map = {
    anixart_stream: 'AniXart',
    anilibria_hls: 'AniLibria',
    yummyanime_stream: 'YummyAnime',
    animevost_mp4: 'AnimeVost MP4',
    kodik_direct: 'Kodik',
    kinobox_universal: 'Kinobox',
    lift_adfree: 'Lift',
    alloha_stream: 'Alloha',
    collaps_stream: 'Collaps',
    hdrezka_stream: 'HDRezka',
    fanfilm4k_uhd: 'FanFilm',
    videocdn_stream: 'VideoCDN',
    rhs_stream: 'RHS / LostFilm',
    bazon_stream: 'Bazon',
    vk_video_stream: 'VK Видео',
    rutube_direct_hls: 'RuTube HLS',
    rutube_stream: 'RuTube',
    shikimori_stream: 'Shikimori',
    vidlink_player: 'Vidlink.pro',
    vidsrc_player: 'Vidsrc',
    webtorrent: 'WebTorrent'
  };
  return map[key] || player.badge || player.name || 'Резерв';
}

function computeClientQualityFirstScore(player, blockDolbyVision, lowRamTv) {
  if (!player) return -10000;
  if (player.status === 'broken' || player.status_label?.includes('Недоступен') || player.precheck_unavailable) {
    return -10000;
  }
  const hasBackendScore = typeof player.score === 'number' && Number.isFinite(player.score);
  let score;
  if (hasBackendScore) {
    score = player.score;
  } else {
    const isCam = Boolean(
      player.is_cam_or_ts === true ||
      player.quality_tier === 'cam_ts' ||
      isCamOrTsClient(player.quality_badge || player.quality || '')
    );
    const hasBetDub = Boolean(player.has_betting_ad_dub === true);
    if (isCam) {
      score = hasBetDub ? -900 : -500;
    } else if (player.is_verified_4k === true || player.quality_tier === '4k_uhd') {
      score = 1000;
    } else if (player.quality_tier === '2k_qhd' || player.quality_tier === '1080p_fhd') {
      score = 850;
    } else if (player.quality_tier === '720p_hd') {
      score = 700;
    } else if (player.quality_tier === '480p_sd') {
      score = 100;
    } else {
      score = player.verified_working ? 550 : 500;
    }
    if (player.degraded) {
      score -= 200;
    }
  }
  if (blockDolbyVision && isDolbyVisionSourceOrRelease(player)) {
    score -= 300;
  }
  if (lowRamTv && normalizeSourcePriorityKey(player.id) === 'webtorrent') {
    score -= 40;
  }
  return score;
}

function sortPlayersByContentPriority(players, mediaItem = currentMedia) {
  const isWorking = p => p && p.status !== 'broken' && !p.status_label?.includes('Недоступен');
  const prefPlayerId = getPreferredDefaultPlayerId(mediaItem);
  const deviceProfile = getStormNativeDeviceProfile();
  const blockDolbyVision = deviceProfile?.video?.dolbyVision === false;
  const lowRamTv = isLowRamTvDevice();
  return [...(players || [])].sort((a, b) => {
    const aWork = isWorking(a);
    const bWork = isWorking(b);
    if (aWork && !bWork) return -1;
    if (!aWork && bWork) return 1;

    const aUnavail = Boolean(a.precheck_unavailable);
    const bUnavail = Boolean(b.precheck_unavailable);
    if (aUnavail !== bUnavail) return aUnavail ? 1 : -1;

    // P0-709: Quality-First backend/client score ALWAYS dominates (verified 4K/1080p/720p ALWAYS beats CAM/TS)
    const aScore = computeClientQualityFirstScore(a, blockDolbyVision, lowRamTv);
    const bScore = computeClientQualityFirstScore(b, blockDolbyVision, lowRamTv);
    const aCam = Boolean(a.is_cam_or_ts || a.quality_tier === 'cam_ts');
    const bCam = Boolean(b.is_cam_or_ts || b.quality_tier === 'cam_ts');
    if (aCam !== bCam) return aCam ? 1 : -1;
    if (aScore !== bScore) return bScore - aScore;

    const aVerified = Boolean(a.verified_working) && !a.precheck_unavailable;
    const bVerified = Boolean(b.verified_working) && !b.precheck_unavailable;
    if (aVerified && !bVerified) return -1;
    if (!aVerified && bVerified) return 1;

    const aRank = getSourcePriorityRank(a, mediaItem);
    const bRank = getSourcePriorityRank(b, mediaItem);
    const aPref = aWork && !aCam && matchesPreferredPlayer(a, prefPlayerId);
    const bPref = bWork && !bCam && matchesPreferredPlayer(b, prefPlayerId);
    if (aPref && !bPref && aRank < 900) return -1;
    if (!aPref && bPref && bRank < 900) return 1;

    return aRank - bRank;
  });
}

function pickBestInitialPlayer(players, mediaItem = currentMedia, options = {}) {
  const list = Array.isArray(players) ? players : [];
  if (list.length === 0) return null;
  if (options.initialPlayer) {
    const exact = list.find(p => p && p.id === options.initialPlayer && p.url);
    if (exact) return exact;
  }
  const isPlayable = p => p && p.status !== 'broken' && !p.status_label?.includes('Недоступен') && p.url && !p.is_trailer && p.id !== 'webtorrent' && !(normalizeSourcePriorityKey(p.id) === 'fanfilm4k_uhd' && !isDirectFanFilmUrl(p.url));
  const candidates = sortPlayersByContentPriority(list.filter(isPlayable), mediaItem);
  return candidates[0] || list.find(p => p && p.url && !p.is_trailer) || list[0];
}

function pickNextAnimeFallbackPlayer(excludeIds = []) {
  const excluded = new Set((excludeIds || []).map(id => normalizeSourcePriorityKey(id)));
  const isPlayable = p => {
    if (!p || !p.url || p.is_trailer || p.id === 'webtorrent') return false;
    if (p.status === 'broken' || p.status_label?.includes('Недоступен')) return false;
    const k = normalizeSourcePriorityKey(p.id);
    if (excluded.has(k) || failedSourcesSession.has(p.id)) return false;
    if (k === 'fanfilm4k_uhd' && !isDirectFanFilmUrl(p.url)) return false;
    return true;
  };
  const pool = (currentPlayers || []).filter(isPlayable);
  if (pool.length === 0) return null;
  const fallbackOrder = ['anilibria_hls', 'yummyanime_alloha', 'yummyanime_kodik', 'yummyanime_cvh', 'yummyanime_aksor', 'animevost_mp4', 'kodik_direct', 'kinobox_universal', 'lift_adfree', 'alloha_stream', 'collaps_stream', 'hdrezka_stream'];
  for (const key of fallbackOrder) {
    const match = pool.find(p => normalizeSourcePriorityKey(p.id) === key);
    if (match) return match;
  }
  return pool[0];
}

async function resolveWorkingSourcesPreflight(mediaItem, cleanTitle) {
  if (!mediaItem || !cleanTitle) return [];
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2400);
  try {
    const isAnime = isAnimeMediaItem(mediaItem);
    const isSeries = checkIfMediaIsSeries(mediaItem);
    const rawLiftId = mediaItem.lift_id || (String(mediaItem.id || '').startsWith('lift_') ? String(mediaItem.id).replace(/^lift_/i, '') : '');
    const rawAnixartId = mediaItem.anixart_id || mediaItem.anixart_release_id || (String(mediaItem.source || '').toLowerCase() === 'anixart' ? String(mediaItem.id || '').replace(/^anixart_/i, '') : '');
    const rawShikimoriId = mediaItem.shikimori_id || (String(mediaItem.source || '').toLowerCase() === 'shikimori' ? String(mediaItem.id || '').replace(/^shiki_/i, '') : '');
    const rawFanfilmUrl = mediaItem.fanfilm_4k_url || (String(mediaItem.source || '').toLowerCase() === 'fanfilm4k' ? (mediaItem.link || mediaItem.url || '') : '');
    const rawCountries = Array.isArray(mediaItem.countries)
      ? mediaItem.countries.map(c => (typeof c === 'string' ? c : (c?.iso_3166_1 || c?.name || ''))).filter(Boolean).join(',')
      : String(mediaItem.countries || mediaItem.country || '');
    const resolvedMediaType = String(mediaItem.media_type || mediaItem.type || (isAnime ? (isSeries ? 'anime-series' : 'anime-movie') : (isSeries ? 'series' : 'movie')));

    const params = new URLSearchParams({
      title: cleanTitle,
      original_title: String(mediaItem.original_title || ''),
      year: String(mediaItem.year || detectClientYear(mediaItem) || ''),
      media_type: resolvedMediaType,
      source: String(mediaItem.source || ''),
      kp_id: String(mediaItem.kp_id || mediaItem.kinopoisk_id || ''),
      imdb_id: String(mediaItem.imdb_id || ''),
      lift_id: String(rawLiftId || ''),
      anixart_id: String(rawAnixartId || ''),
      shikimori_id: String(rawShikimoriId || ''),
      fanfilm_4k_url: String(rawFanfilmUrl || ''),
      release_date: String(mediaItem.release_date || mediaItem.first_air_date || ''),
      countries: rawCountries,
      original_language: String(mediaItem.original_language || ''),
      is_anime: isAnime ? '1' : '0',
      is_series: isSeries ? '1' : '0'
    });
    const res = await fetch(`/api/player/resolve-working-sources?${params.toString()}`, {
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!res.ok) return [];
    const data = await res.json();
    const rawList = Array.isArray(data)
      ? data
      : (Array.isArray(data?.sources) ? data.sources : (Array.isArray(data?.players) ? data.players : (Array.isArray(data?.working) ? data.working : [])));
    return rawList.filter(Boolean);
  } catch (_) {
    clearTimeout(timeoutId);
    return [];
  }
}

function applyPreflightWorkingSources(players, preflightSources, mediaItem = currentMedia) {
  if (!Array.isArray(players) || !Array.isArray(preflightSources) || preflightSources.length === 0) {
    return players;
  }
  activeWorkingSourceMap = new Map();
  preflightSources.forEach((srcItem, idx) => {
    const rawId = srcItem.id || srcItem.source || srcItem.playerId || srcItem.balancer || '';
    if (!rawId) return;
    const key = normalizeSourcePriorityKey(rawId);
    const isAvail = srcItem.available === true || srcItem.working === true || srcItem.ok === true || srcItem.status === 'working';
    const isExplicitlyUnavailable = srcItem.available === false || srcItem.working === false || srcItem.status === 'broken' || srcItem.status === 'unavailable';
    const verifiedUrl = typeof srcItem.url === 'string' && srcItem.url.trim() && !/do=search/i.test(srcItem.url) ? srcItem.url.trim() : '';
    activeWorkingSourceMap.set(key, {
      available: isAvail,
      unavailable: isExplicitlyUnavailable,
      url: verifiedUrl,
      order: idx,
      quality_tier: srcItem.quality_tier || '',
      quality_badge: srcItem.quality_badge || '',
      quality: srcItem.quality_badge || srcItem.quality || '',
      is_cam_or_ts: typeof srcItem.is_cam_or_ts === 'boolean' ? srcItem.is_cam_or_ts : undefined,
      is_verified_4k: typeof srcItem.is_verified_4k === 'boolean' ? srcItem.is_verified_4k : undefined,
      has_betting_ad_dub: typeof srcItem.has_betting_ad_dub === 'boolean' ? srcItem.has_betting_ad_dub : undefined,
      score: typeof srcItem.score === 'number' && Number.isFinite(srcItem.score) ? srcItem.score : undefined,
      degraded: typeof srcItem.degraded === 'boolean' ? srcItem.degraded : undefined,
      warning: srcItem.warning || ''
    });
  });

  players.forEach(p => {
    if (!p) return;
    const key = normalizeSourcePriorityKey(p.id);
    const info = activeWorkingSourceMap.get(key);
    if (!info) return;
    if (info.quality_tier) p.quality_tier = info.quality_tier;
    if (info.quality_badge) {
      p.quality_badge = info.quality_badge;
      p.quality = info.quality_badge;
    } else if (info.quality) {
      p.quality = info.quality;
    }
    if (typeof info.is_cam_or_ts === 'boolean') p.is_cam_or_ts = info.is_cam_or_ts;
    if (typeof info.is_verified_4k === 'boolean') p.is_verified_4k = info.is_verified_4k;
    if (typeof info.has_betting_ad_dub === 'boolean') p.has_betting_ad_dub = info.has_betting_ad_dub;
    if (typeof info.score === 'number') p.score = info.score;
    if (typeof info.degraded === 'boolean') p.degraded = info.degraded;
    if (info.warning) p.warning = info.warning;

    if (info.available) {
      p.verified_working = true;
      p.precheck_unavailable = false;
      if (info.url && (key !== 'fanfilm4k_uhd' || isDirectFanFilmUrl(info.url))) {
        p.url = info.url;
      }
    } else if (info.unavailable) {
      p.verified_working = false;
      p.precheck_unavailable = true;
    }
  });

  return sortPlayersByContentPriority(players, mediaItem);
}

function handleSwitchNextSourceMessage(data) {
  const now = Date.now();
  if (now - lastAutoSwitchMessageAt < 350) return;
  const reason = String(data?.reason || '');
  const isUserInitiated = data?.user_initiated === true;
  const isAutoNoStream = data?.user_initiated === false || reason === 'SOURCE_NO_STREAM' || reason === 'PLAYER_NOT_FOUND' || reason === 'FANFILM_MANUAL_SWITCH';
  const bypassCooldown = isUserInitiated || isAutoNoStream;

  if (!bypassCooldown && (now - lastUserManualSelectionTime < 15000)) {
    console.warn('[Player] Игнорируем авто-переключение источника: плеер выбран пользователем вручную');
    return;
  }

  lastAutoSwitchMessageAt = now;
  console.warn('[Player] Переключение на следующий нетестированный источник:', reason || 'AUTO_FALLBACK');
  switchToNextSource(true, { bypassCooldown, reason });
}

// Фильтрация спама сторонних WebTorrent трекеров и внутренних ошибок плееров в консоли
const _origConsoleError = console.error;
console.error = function(...args) {
  const msg = String(args[0] || '');
  if (msg.includes('WebSocket') || msg.includes('tracker') || msg.includes('Forward to player') || msg.includes('change file error') || msg.includes('ERR_BLOCKED_BY_CLIENT') || msg.includes('imasdk')) {
    return;
  }
  return _origConsoleError.apply(console, args);
};

// Ambilight конфигурация и пресеты (P0-205: на ТВ и устройствах с 2 ГБ ОЗУ / Mali-G31 по умолчанию ВЫКЛ)
function resolveAmbilightEnabled() {
  const saved = localStorage.getItem('storm_ambilight');
  if (isLowRamTvDevice()) {
    return saved === 'true';
  }
  return saved !== 'false';
}

let ambilightEnabled = resolveAmbilightEnabled();

export function isAmbilightEnabled() {
  ambilightEnabled = resolveAmbilightEnabled();
  return ambilightEnabled;
}

let _isDispatchingAmbilightSetting = false;

export function setAmbilightEnabled(val, { dispatch = true } = {}) {
  ambilightEnabled = Boolean(val);
  try {
    localStorage.setItem('storm_ambilight', ambilightEnabled ? 'true' : 'false');
  } catch (_) { /* storm-monolith handled */ void _; }
  const profileToggle = document.getElementById('profile-ambilight-toggle');
  if (profileToggle && profileToggle.checked !== ambilightEnabled) {
    profileToggle.checked = ambilightEnabled;
  }
  const studioTab = document.getElementById('studio-tab-ambilight');
  if (studioTab) studioTab.classList.toggle('active-glow', ambilightEnabled);
  const masterBtn = document.getElementById('ambilight-master-toggle-btn');
  if (masterBtn) {
    masterBtn.className = `storm-btn storm-btn-sm ${ambilightEnabled ? 'storm-btn-primary' : 'storm-btn-secondary'}`;
    masterBtn.innerHTML = ambilightEnabled
      ? `${_ico('dot-live', 10)} <span>Включен</span>`
      : `${_ico('dot-idle', 10)} <span>Выключен</span>`;
  }

  const aura = document.getElementById('player-ambilight-aura');
  if (ambilightEnabled) {
    trackClientAction('use_ambilight');
    const video = document.getElementById('storm-video-player');
    startAmbilightLoop(video);
  } else {
    stopAmbilight();
    if (aura) {
      aura.classList.remove('active');
      aura.style.opacity = '0';
      aura.style.boxShadow = 'none';
      aura.style.background = 'none';
    }
  }

  if (dispatch && typeof window !== 'undefined' && !_isDispatchingAmbilightSetting) {
    _isDispatchingAmbilightSetting = true;
    try {
      window.dispatchEvent(new CustomEvent('storm:setting-changed', {
        detail: { key: 'ambilight', value: ambilightEnabled, source: 'player' }
      }));
    } finally {
      _isDispatchingAmbilightSetting = false;
    }
  }
}
let ambilightCanvas = null;
let ambilightCtx = null;
let ambilightRaf = null;
let ambilightTimer = null;

let ambilightSettings = {
  mode: 'auto', // 'auto', 'preset', 'custom'
  color: '#00f0ff',
  intensity: 85,
  blur: 90
};

try {
  const savedSettings = localStorage.getItem('storm_ambilight_settings');
  if (savedSettings) {
    ambilightSettings = { ...ambilightSettings, ...JSON.parse(savedSettings) };
  }
} catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

const AMBILIGHT_PRESETS = [
  { id: 'cyan', name: 'Неоновый циан', color: '#00f0ff' },
  { id: 'purple', name: 'Аметистовая ночь', color: '#a855f7' },
  { id: 'gold', name: 'Имперское золото', color: '#f59e0b' },
  { id: 'emerald', name: 'Матричный изумруд', color: '#00ff66' },
  { id: 'pink', name: 'Неон Найт-Сити', color: '#ff007f' },
  { id: 'blue', name: 'Глубокий ультрамарин', color: '#0284c7' },
  { id: 'sunset', name: 'Закатный янтарь', color: '#ff6b4a' },
  { id: 'cinema', name: 'Белый кинозал', color: '#e2e8f0' }
];

// Skip Intro и Outro
let skipIntervals = null;
let vpnBypassEnabled = localStorage.getItem('storm_vpn_bypass') === 'true';
export let adblockEnabled = localStorage.getItem('storm_adblock_enabled') !== 'false';

export function isAdblockEnabled() {
  adblockEnabled = localStorage.getItem('storm_adblock_enabled') !== 'false';
  return adblockEnabled;
}

let _isDispatchingAdblockSetting = false;

export function setAdblockEnabled(val, { reload = true, dispatch = true } = {}) {
  adblockEnabled = Boolean(val);
  try {
    localStorage.setItem('storm_adblock_enabled', adblockEnabled ? 'true' : 'false');
    const rawClean = localStorage.getItem('storm_cleanview_settings');
    const cleanObj = rawClean ? JSON.parse(rawClean) : {};
    cleanObj.adblockEnabled = adblockEnabled;
    cleanObj.adSkipperEnabled = adblockEnabled;
    localStorage.setItem('storm_cleanview_settings', JSON.stringify(cleanObj));
  } catch (_) { /* storm-monolith handled */ void _; }

  const studioAdToggle = document.getElementById('toggle-adblock');
  if (studioAdToggle && studioAdToggle.checked !== adblockEnabled) {
    studioAdToggle.checked = adblockEnabled;
  }
  const profileAdToggle = document.getElementById('profile-adblock-toggle');
  if (profileAdToggle && profileAdToggle.checked !== adblockEnabled) {
    profileAdToggle.checked = adblockEnabled;
  }
  const cleanviewSkipToggle = document.getElementById('cleanview-ad-skipper-toggle');
  if (cleanviewSkipToggle && cleanviewSkipToggle.checked !== adblockEnabled) {
    cleanviewSkipToggle.checked = adblockEnabled;
  }
  const adblockChipSub = document.getElementById('adblock-chip-sub');
  if (adblockChipSub) {
    adblockChipSub.textContent = adblockEnabled ? 'Активна (Zero Ads)' : 'Выключена';
  }

  if (dispatch && typeof window !== 'undefined' && !_isDispatchingAdblockSetting) {
    _isDispatchingAdblockSetting = true;
    try {
      window.dispatchEvent(new CustomEvent('storm:setting-changed', {
        detail: { key: 'adblock', value: adblockEnabled, source: 'player' }
      }));
    } finally {
      _isDispatchingAdblockSetting = false;
    }
  }

  if (reload) {
    const cinemaModal = document.getElementById('cinema-modal');
    if (cinemaModal && cinemaModal.classList.contains('is-open') && currentActivePlayer?.url && !currentActivePlayer.url.includes('.m3u8')) {
      playStreamUrl(currentActivePlayer.url);
    }
  }
}

if (typeof window !== 'undefined' && !window._stormPlayerSettingListenerAttached) {
  window._stormPlayerSettingListenerAttached = true;
  window.addEventListener('storm:setting-changed', (e) => {
    const key = e?.detail?.key;
    if (!key || e?.detail?.source === 'player') return;
    if (key === 'adblock' && !_isDispatchingAdblockSetting) {
      setAdblockEnabled(Boolean(e.detail.value), { reload: true, dispatch: false });
    } else if (key === 'ambilight' && !_isDispatchingAmbilightSetting) {
      setAmbilightEnabled(Boolean(e.detail.value), { dispatch: false });
    }
  });
}

// Однократная миграция плеера по умолчанию на «Lift 4K и FHD (Без рекламы - Все озвучки)» (lift_adfree)
try {
  if (!localStorage.getItem('storm_default_player_v42_migrated')) {
    localStorage.setItem('storm_default_player', 'lift_adfree');
    localStorage.setItem('storm_default_player_v42_migrated', '1');
  }
} catch (_) { /* storm-monolith handled */ void _; }

export function isAutoNextEnabled() {
  return localStorage.getItem('storm_autonext_enabled') !== 'false';
}

export function setAutoNextEnabled(val) {
  const enabled = Boolean(val);
  try {
    localStorage.setItem('storm_autonext_enabled', enabled ? 'true' : 'false');
  } catch (_) { /* storm-monolith handled */ void _; }
  const toggleEl = document.getElementById('profile-autonext-toggle');
  if (toggleEl && toggleEl.checked !== enabled) {
    toggleEl.checked = enabled;
  }
}

export function getPreferredDefaultPlayerId(mediaItem = currentMedia) {
  const saved = String(localStorage.getItem('storm_default_player') || '').trim();
  const isManualPref = localStorage.getItem('storm_default_player_manual') === '1';

  if (isAnimeMediaItem(mediaItem)) {
    const animeFriendly = ['anixart_stream', 'anilibria_hls', 'kodik_direct', 'kinobox_universal', 'kinobox'];
    if (saved && animeFriendly.includes(saved)) {
      return saved;
    }
    if (isManualPref && saved && saved !== 'auto' && saved !== 'lift_adfree') {
      return saved;
    }
    return 'anixart_stream';
  }

  if (saved && saved !== 'auto' && !['anixart_stream', 'anilibria_hls'].includes(saved)) {
    return saved;
  }
  return 'lift_adfree';
}

export function matchesPreferredPlayer(player, preferredId = getPreferredDefaultPlayerId(currentMedia)) {
  if (!player || !preferredId) return false;
  const pid = String(player.id || '').toLowerCase();
  const pref = String(preferredId || '').toLowerCase();
  if (pid === pref) return true;
  if (pref === 'anixart_stream') return pid === 'anixart' || pid.startsWith('anixart_');
  if (pref === 'anilibria_hls') return pid === 'anilibria' || pid.includes('anilibria');
  if (pref === 'lift_adfree') return pid === 'lift' || pid.includes('lift');
  if (pref === 'alloha_stream') return pid === 'alloha' || pid.includes('alloha');
  if (pref === 'collaps_stream') return pid === 'collaps' || pid.includes('collaps');
  if (pref === 'hdrezka_stream') return pid === 'hdrezka' || pid.includes('hdrezka');
  if (pref === 'videocdn_stream') return pid === 'videocdn' || pid.includes('videocdn');
  if (pref === 'fanfilm4k_uhd') return pid === 'fanfilm_4k' || pid === 'fanfilm4k' || pid.includes('fanfilm');
  if (pref === 'kinobox_universal' || pref === 'kinobox' || pref === 'kinobox_all') return pid === 'kinobox' || pid === 'kinobox_all' || pid.includes('kinobox');
  if (pref === 'kodik_direct') return pid === 'kodik_player' || pid === 'kodik' || pid.includes('kodik');
  if (pref === 'vk_video_stream' || pref === 'vk_video') return pid === 'vk_video' || pid.includes('vk_video');
  if (pref === 'rutube_direct_hls' || pref === 'rutube') return pid === 'rutube_stream' || pid === 'rutube' || pid.includes('rutube');
  return false;
}

export function setPreferredDefaultPlayerId(playerId) {
  const cleanId = String(playerId || 'lift_adfree').trim();
  localStorage.setItem('storm_default_player', cleanId);
  localStorage.setItem('storm_default_player_manual', '1');
  localStorage.setItem('storm_default_player_v42_migrated', '1');
  const sel = document.getElementById('profile-default-player-select');
  if (sel && sel.value !== cleanId) sel.value = cleanId;

  const cinemaModal = document.getElementById('cinema-modal');
  if (cinemaModal && cinemaModal.classList.contains('is-open') && Array.isArray(currentPlayers) && currentPlayers.length > 0) {
    renderPlayerSources(currentPlayers);
    const target = currentPlayers.find(p => matchesPreferredPlayer(p, cleanId) && p.status !== 'broken' && p.url);
    if (target && (!currentActivePlayer || currentActivePlayer.id !== target.id)) {
      selectPlayer(target, true);
      updatePlayerTriggerInfo(target);
    }
  }
}

export function getSafePersonPhotoUrl(photo) {
  if (!photo || photo === 'assets/avatar_default.svg' || photo === 'assets/favicon.svg' || photo.startsWith('assets/')) {
    return 'assets/avatar_default.svg';
  }
  if (typeof window !== 'undefined' && typeof window.__stormGetSafePosterUrl === 'function') {
    return window.__stormGetSafePosterUrl(photo, '');
  }
  if (photo.startsWith('/api/media/image-proxy')) return photo;
  return `/api/media/image-proxy?url=${encodeURIComponent(photo)}`;
}

function setStormButtonTooltip(el, text) {
  if (!el) return;
  const clean = String(text || '').trim();
  if (clean) {
    el.setAttribute('data-storm-tooltip', clean);
    el.setAttribute('aria-label', clean);
  } else {
    el.removeAttribute('data-storm-tooltip');
  }
  if (el.hasAttribute('title')) {
    el.removeAttribute('title');
  }
  if (typeof window !== 'undefined' && typeof window.updateStormTooltipText === 'function') {
    try { window.updateStormTooltipText(el, clean); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

function buildLibriaFallbackMirrorUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
  const trimmed = rawUrl.trim();
  if (/^https?:\/\/cache-[a-z0-9-]+\.libria\.fun\//i.test(trimmed)) {
    return trimmed.replace(/^https?:\/\/cache-[a-z0-9-]+\.libria\.fun\//i, 'https://cache.libria.fun/');
  }
  return '';
}

function buildAniLibriaStreamUrl(epObj) {
  if (!epObj || typeof epObj !== 'object') return { url: '', directFallbackUrl: '' };
  const h1080 = String(epObj.hls_1080 || '').trim();
  const h720 = String(epObj.hls_720 || '').trim();
  const h480 = String(epObj.hls_480 || '').trim();
  const directFallbackUrl = h1080 || h720 || h480;
  const availableCount = [h1080, h720, h480].filter(Boolean).length;
  if (availableCount >= 2) {
    const qs = new URLSearchParams();
    if (h1080) qs.set('hls1080', h1080);
    if (h720) qs.set('hls720', h720);
    if (h480) qs.set('hls480', h480);
    return {
      url: `/api/player/anilibria-master.m3u8?${qs.toString()}`,
      directFallbackUrl
    };
  }
  return { url: directFallbackUrl, directFallbackUrl };
}

function applyEpisodeSkipIntervalsIfPresent(epObj, labelPrefix = 'Опенинг') {
  if (!epObj || typeof epObj !== 'object') return false;
  const skipStart = Number(epObj.skip_start ?? epObj.opening?.start ?? epObj.opening?.from ?? epObj.op?.start);
  const skipEnd = Number(epObj.skip_end ?? epObj.opening?.stop ?? epObj.opening?.end ?? epObj.op?.end);
  const edStart = Number(epObj.ending_start ?? epObj.ending?.start ?? epObj.ending?.from ?? epObj.ed?.start);
  const edEnd = Number(epObj.ending_end ?? epObj.ending?.stop ?? epObj.ending?.end ?? epObj.ed?.end);
  const hasIntro = Number.isFinite(skipStart) && Number.isFinite(skipEnd) && skipEnd > skipStart && skipStart >= 0;
  const hasOutro = Number.isFinite(edStart) && Number.isFinite(edEnd) && edEnd > edStart && edStart >= 0;
  if (!hasIntro && !hasOutro) return false;
  skipIntervals = {
    found: true,
    op: hasIntro ? { start: skipStart, end: skipEnd, label: `${labelPrefix} (Интро)` } : null,
    ed: hasOutro ? { start: edStart, end: edEnd, label: 'Финальные титры (Эндинг)' } : null
  };
  setSmartSkipIntervals({
    verified: true,
    intro: skipIntervals.op,
    outro: skipIntervals.ed
  });
  return true;
}

export function getSafeCleanStreamUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  let streamUrl = rawUrl.trim();
  if (streamUrl.startsWith('//')) {
    streamUrl = 'https:' + streamUrl;
  }
  if (streamUrl.includes('v16.fanfilm4k.media')) {
    streamUrl = streamUrl.replace('v16.fanfilm4k.media', 'v17.fanfilm4k.media');
  }
  // P0-1305: Keep fast Russian CDN cache-rfn.libria.fun intact (never force rewrite to cache.libria.fun)
  const isInternalAutoplayEmbed = /\/api\/player\/(?:lift-embed|anixart-embed|kinobox-embed|anilibria-master\.m3u8)\b/i.test(streamUrl);
  if (!isInternalAutoplayEmbed) {
    streamUrl = streamUrl.replace(/([?&])(autoplay|autoPlay)=1\b/g, '$1$2=0');
  }

  const currentAdblock = isAdblockEnabled();
  const directStream = isForceDirectStream();
  vpnBypassEnabled = localStorage.getItem('storm_vpn_bypass') === 'true';

  // P0-801: Прямой поток (Force Direct Stream) - разворачиваем прокси и передаем direct=1 на Lift
  if (directStream) {
    streamUrl = unwrapProxyStreamUrl(streamUrl);
    if (streamUrl.includes('/api/player/lift-embed')) {
      streamUrl = removeQueryParam(streamUrl, 'vpn_bypass');
      streamUrl = setQueryParam(streamUrl, 'direct', '1');
      if (!currentAdblock) {
        streamUrl = setQueryParam(streamUrl, 'adblock', '0');
      } else {
        streamUrl = removeQueryParam(streamUrl, 'adblock');
      }
    }
    return streamUrl;
  }

  // P0-802: Обработка .m3u8 / HLS потоков с независимым Обходом VPN
  if (streamUrl.startsWith('/api/player/anilibria-master.m3u8') || streamUrl.startsWith('/api/stream/chunk-proxy')) {
    return streamUrl;
  }
  const unwrappedBase = unwrapProxyStreamUrl(streamUrl);
  if (unwrappedBase.includes('.m3u8') || streamUrl.includes('/api/player/hls-vpn-proxy')) {
    if (vpnBypassEnabled) {
      if (streamUrl.includes('/api/player/hls-vpn-proxy')) return streamUrl;
      return `/api/player/hls-vpn-proxy?url=${encodeURIComponent(unwrappedBase)}`;
    }
    return unwrappedBase;
  }

  // P0-802 & P0-805: Lift embed поддерживает &vpn_bypass=1 и &adblock=0 независимо
  if (streamUrl.includes('/api/player/lift-embed')) {
    streamUrl = removeQueryParam(streamUrl, 'direct');
    if (vpnBypassEnabled) {
      streamUrl = setQueryParam(streamUrl, 'vpn_bypass', '1');
    } else {
      streamUrl = removeQueryParam(streamUrl, 'vpn_bypass');
    }
    if (!currentAdblock) {
      streamUrl = setQueryParam(streamUrl, 'adblock', '0');
    } else {
      streamUrl = removeQueryParam(streamUrl, 'adblock');
    }
    return streamUrl;
  }

  // Разворачиваем adblock-proxy если AdBlock выключен
  if (!currentAdblock && streamUrl.includes('/api/player/adblock-proxy')) {
    streamUrl = unwrapProxyStreamUrl(streamUrl);
  }

  // Если включен Обход VPN для внешнего HTML-эмбеда - маршрутизируем через /api/player/vpn-proxy (независимо от AdBlock!)
  if (vpnBypassEnabled && !streamUrl.startsWith('/api/')) {
    const adblockParam = currentAdblock ? '' : '&adblock=0';
    return `/api/player/vpn-proxy?url=${encodeURIComponent(streamUrl)}&vpn_bypass=1${adblockParam}`;
  }

  // Если это внутренний /api/player/* шлюз - пробрасываем vpn_bypass и adblock флаги
  if (streamUrl.startsWith('/api/player/')) {
    if (vpnBypassEnabled) {
      streamUrl = setQueryParam(streamUrl, 'vpn_bypass', '1');
    } else {
      streamUrl = removeQueryParam(streamUrl, 'vpn_bypass');
    }
    if (!currentAdblock) {
      streamUrl = setQueryParam(streamUrl, 'adblock', '0');
    } else {
      streamUrl = removeQueryParam(streamUrl, 'adblock');
    }
    return streamUrl;
  }

  // Стандартный AdBlock для внешних эмбедов (при выключенном Direct Stream и VPN Bypass)
  if (currentAdblock) {
    if (!streamUrl.startsWith('/api/')) {
      if (isFanFilmHostUrl(streamUrl)) {
        const titleParam = currentMedia?.title ? `&title=${encodeURIComponent(currentMedia.title)}` : '';
        const yearParam = currentMedia?.year ? `&year=${encodeURIComponent(currentMedia.year)}` : '';
        const kpVal = currentMedia?.kp_id || currentMedia?.kinopoisk_id || '';
        const kpParam = kpVal ? `&kp_id=${encodeURIComponent(kpVal)}` : '';
        streamUrl = `/api/player/fanfilm-embed?url=${encodeURIComponent(streamUrl)}${titleParam}${yearParam}${kpParam}`;
      } else if (streamUrl.includes('kodik') || streamUrl.includes('rezka') || streamUrl.includes('lostfilm') || streamUrl.includes('anixart')) {
        const fbTitle = currentMedia?.title ? `&fallback_title=${encodeURIComponent(currentMedia.title)}` : '';
        const fbYear = currentMedia?.year ? `&fallback_year=${encodeURIComponent(currentMedia.year)}` : '';
        streamUrl = `/api/player/kodik-embed?url=${encodeURIComponent(streamUrl)}${fbTitle}${fbYear}`;
      } else if (streamUrl.includes('rutube.ru')) {
        const ruIdMatch = streamUrl.match(/\/embed\/([a-f0-9]{32})/i);
        if (ruIdMatch) {
          streamUrl = `/api/player/rutube-embed/${ruIdMatch[1]}`;
        } else {
          streamUrl = `/api/player/adblock-proxy?url=${encodeURIComponent(streamUrl)}`;
        }
      } else if (
        !streamUrl.includes('vkvideo.ru') &&
        !streamUrl.includes('vk.com') &&
        !streamUrl.includes('youtube') &&
        !streamUrl.includes('vidlink.pro') &&
        !streamUrl.includes('cdnvideohub') &&
        !streamUrl.includes('alloha') &&
        !streamUrl.includes('aksor') &&
        !streamUrl.includes('sibnet')
      ) {
        streamUrl = `/api/player/adblock-proxy?url=${encodeURIComponent(streamUrl)}`;
      }
    }
  } else {
    streamUrl = unwrapProxyStreamUrl(streamUrl);
  }

  return streamUrl;
}

// WebTorrent
let torrentClient = null;

function getSourceName(item) {
  const map = {
    lift: 'Lift 4K',
    fanfilm4k: 'FanFilm4K',
    tmdb: 'TMDB',
    anixart: 'AniXart',
    anilibria: 'AniLibria',
    shikimori: 'Shikimori',
    kodik: 'Kodik',
    hdrezka: 'HDRezka',
    collaps: 'Collaps',
    alloha: 'Alloha TV',
    videocdn: 'VideoCDN',
    ashdi: 'Ashdi',
    vidlink: 'Vidlink.pro',
    vidsrc: 'Vidsrc',
    yummyanime: 'YummyAnime',
    kinobaza: 'Kinobaza',
    kinogo: 'Kinogo',
    webtorrent: 'WebTorrent',
    rutracker: 'RuTracker',
    nnmclub: 'NNM-Club',
    rutor: 'Rutor',
    lostfilm: 'LostFilm',
    redheadsound: 'Red Head Sound',
    animevost: 'Animevost',
    rutube: 'RuTube',
    vkvideo: 'VK Видео'
  };
  return map[item?.source] || (item?.source || 'STORM').toUpperCase();
}

let lastFsToggleTime = 0;

export function setCinemaFullscreen(enable) {
  const now = Date.now();
  if (now - lastFsToggleTime < 350) return;
  lastFsToggleTime = now;

  const video = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
  const videoBox = document.querySelector('.player-video-box');
  const modal = document.getElementById('cinema-modal');
  const fsBtn = document.getElementById('cinema-header-fullscreen-btn');

  const currentlyFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || (modal && modal.classList.contains('is-fullscreen')));

  if (!enable) {
    if (currentlyFs) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.mozCancelFullScreen) {
        document.mozCancelFullScreen();
      }
      if (fsBtn) delete fsBtn.dataset.manualCssFs;
      if (modal) modal.classList.remove('is-fullscreen');
      if (videoBox) videoBox.classList.remove('is-fullscreen');
    }
  } else {
    // 0. Выходим из Mini-PiP перед входом в полноэкранный режим
    if (modal && modal.classList.contains('is-mini-pip')) {
      modal.classList.remove('is-mini-pip');
      document.body.classList.add('cinema-open');
      const pipBtn = document.getElementById('player-pip-btn');
      if (pipBtn) {
        pipBtn.classList.remove('active');
        setStormButtonTooltip(pipBtn, 'Картинка в картинке (PiP)');
      }
    }

    // 1. Для iOS Safari нативных HTML5 <video>
    if (video && typeof video.webkitEnterFullscreen === 'function' && !document.fullscreenElement) {
      try {
        video.webkitEnterFullscreen();
        return;
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    // 2. Стандартный Fullscreen API и CSS fallback
    const target = modal;
    const req = target?.requestFullscreen || target?.webkitRequestFullscreen || target?.mozRequestFullScreen;
    if (req) {
      req.call(target).then(() => {
        if (modal) modal.classList.add('is-fullscreen');
        if (videoBox) videoBox.classList.add('is-fullscreen');
      }).catch(() => {
        if (fsBtn) fsBtn.dataset.manualCssFs = 'true';
        if (modal) modal.classList.add('is-fullscreen');
        if (videoBox) videoBox.classList.add('is-fullscreen');
      });
    } else if (modal) {
      if (fsBtn) fsBtn.dataset.manualCssFs = 'true';
      modal.classList.add('is-fullscreen');
      if (videoBox) videoBox.classList.add('is-fullscreen');
    }
  }

  setTimeout(() => {
    if (fsBtn && modal) {
      const activeFs = !!(document.fullscreenElement || document.webkitFullscreenElement || modal.classList.contains('is-fullscreen'));
      fsBtn.innerHTML = activeFs ? FS_EXIT_SVG : FS_EXPAND_SVG;
      setStormButtonTooltip(fsBtn, activeFs ? 'Выйти из полноэкранного режима (F / Esc)' : 'Развернуть на весь экран (F)');
    }
  }, 100);
}

export function toggleCinemaFullscreen() {
  const modal = document.getElementById('cinema-modal');
  const currentlyFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || (modal && modal.classList.contains('is-fullscreen')));
  setCinemaFullscreen(!currentlyFs);
}

const FS_EXPAND_SVG = '<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="expand" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="#0f172a" fill-opacity="0.45" stroke="var(--ico-indigo, #818cf8)" stroke-width="1.3"/><path d="M6 10V6h4M18 10V6h-4M6 14v4h4M18 14v4h-4" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><rect x="9.6" y="9.6" width="4.8" height="4.8" rx="1.2" fill="var(--ico-amber, #fbbf24)"/></svg>';
const FS_EXIT_SVG = '<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="minimize" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="4" fill="#0f172a" fill-opacity="0.45" stroke="var(--ico-indigo, #818cf8)" stroke-width="1.3"/><path d="M9.5 5.5v4h-4M14.5 5.5v4h4M9.5 18.5v-4h-4M14.5 18.5v-4h4" stroke="var(--ico-sky, #38bdf8)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2" fill="var(--ico-amber, #fbbf24)"/></svg>';
const LOCK_OPEN_SVG = '<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="unlock" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M7.8 10.5V7.6a4.2 4.2 0 0 1 8.2-1.1" stroke="var(--ico-amber, #fbbf24)" stroke-width="2.6" stroke-linecap="round"/><rect x="4.4" y="10" width="15.2" height="11.2" rx="2.8" fill="var(--ico-emerald, #34d399)"/><path d="M12 10h4.8a2.8 2.8 0 0 1 2.8 2.8v5.6a2.8 2.8 0 0 1-2.8 2.8H12V10Z" fill="#0f172a" fill-opacity="0.18"/><rect x="4.4" y="10" width="15.2" height="2.4" rx="1.2" fill="#ffffff" fill-opacity="0.28"/><circle cx="12" cy="14.8" r="1.8" fill="#ffffff"/><path d="M12 16.2v2.4" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round"/></svg>';
const LOCK_CLOSED_SVG = '<svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="lock" data-storm-pack="sculpted_toy_hd" width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M7.8 10.5V7.8a4.2 4.2 0 1 1 8.4 0v2.7" stroke="var(--ico-amber, #fbbf24)" stroke-width="2.6" stroke-linecap="round"/><rect x="4.4" y="10" width="15.2" height="11.2" rx="2.8" fill="var(--ico-indigo, #818cf8)"/><path d="M12 10h4.8a2.8 2.8 0 0 1 2.8 2.8v5.6a2.8 2.8 0 0 1-2.8 2.8H12V10Z" fill="#0f172a" fill-opacity="0.2"/><rect x="4.4" y="10" width="15.2" height="2.4" rx="1.2" fill="#ffffff" fill-opacity="0.28"/><circle cx="12" cy="14.8" r="1.8" fill="var(--ico-amber, #fbbf24)"/><path d="M12 16.2v2.4" stroke="var(--ico-amber, #fbbf24)" stroke-width="1.9" stroke-linecap="round"/></svg>';

function sortSeasonsAndEpisodes(seasonsArr) {
  if (!Array.isArray(seasonsArr)) return [];
  seasonsArr.forEach(s => {
    if (s && Array.isArray(s.episodes)) {
      s.episodes.sort((a, b) => (Number(a.episode ?? a.episode_number ?? a.ordinal ?? a.position ?? 0) || 0) - (Number(b.episode ?? b.episode_number ?? b.ordinal ?? b.position ?? 0) || 0));
    }
  });
  seasonsArr.sort((a, b) => (Number(a.season ?? a.season_number ?? 0) || 0) - (Number(b.season ?? b.season_number ?? 0) || 0));
  return seasonsArr;
}

function formatCleanEpisodeTitle(epNum, rawName) {
  const num = Number(epNum) || 1;
  const raw = String(rawName || '').trim();
  if (!raw) return `Серия ${num}`;
  const lower = raw.toLowerCase().replace(/ё/g, 'е').trim();
  const isGeneric = new RegExp(`^(?:серия|эпизод|episode|ep\\.?)[\\s#:№-]*0*${num}$|^0*${num}[\\s-]*(?:серия|эпизод|episode|ep\\.?)$`, 'i').test(lower);
  if (isGeneric) return `Серия ${num}`;
  const stripped = raw.replace(new RegExp(`^(?:(?:серия|эпизод|episode|ep\\.?)[\\s#:№-]*0*${num}|0*${num}[\\s-]*(?:серия|эпизод|episode|ep\\.?))[\\s:.-]*`, 'i'), '').trim();
  if (!stripped || new RegExp(`^(?:серия|эпизод|episode|ep\\.?)[\\s#:№-]*0*${num}$|^0*${num}[\\s-]*(?:серия|эпизод|episode|ep\\.?)$`, 'i').test(stripped.toLowerCase().replace(/ё/g, 'е'))) {
    return `Серия ${num}`;
  }
  return `${num} серия: ${stripped}`;
}

function syncInPlayerDrawerState(overlay) {
  if (!overlay) overlay = document.getElementById('storm-inplayer-overlay');
  if (!overlay) return;
  const voiceSheet = overlay.querySelector('#player-inplayer-voice-sheet');
  const epSheet = overlay.querySelector('#player-inplayer-episodes-sheet');
  const jogWidget = overlay.querySelector('#inplayer-jog-dial-widget');
  const isVoiceOpen = !!(voiceSheet && voiceSheet.classList.contains('is-open') && voiceSheet.style.display !== 'none');
  const isEpOpen = !!(epSheet && epSheet.classList.contains('is-open') && epSheet.style.display !== 'none');
  const isJogOpen = !!(jogWidget && jogWidget.style.display !== 'none');
  overlay.classList.toggle('has-open-drawer', isVoiceOpen || isEpOpen);
  overlay.classList.toggle('has-open-jog', isJogOpen);
}

let fullscreenInitialized = false;
export function attachCinemaDblClick(el) {
  if (!el || el.dataset?.hasDblClickListener) return;
  el.dataset.hasDblClickListener = 'true';
  el.addEventListener('dblclick', (e) => {
    if (e.target.closest('button, input, select, a, .storm-skip-btn, .storm-btn, .studio-tab-btn, .player-studio-dock, .player-studio-drawer, .xray-header, .xray-tab-content, .player-series-quick-bar, .inplayer-ctrl-btn, .quick-dropdown-menu')) {
      return;
    }
    toggleCinemaFullscreen();
  });
}

function initFullscreenControls() {
  const fsBtn = document.getElementById('cinema-header-fullscreen-btn');
  if (fsBtn && !fsBtn.dataset.hasFsListener) {
    fsBtn.dataset.hasFsListener = 'true';
    fsBtn.onclick = (e) => {
      e.stopPropagation();
      toggleCinemaFullscreen();
    };
  }

  attachCinemaDblClick(document.getElementById('cinema-player-wrapper'));
  attachCinemaDblClick(document.getElementById('cinema-player-container'));
  attachCinemaDblClick(document.querySelector('.cinema-main-column'));

  if (fullscreenInitialized) return;
  fullscreenInitialized = true;

  const updateFsIcon = () => {
    const modal = document.getElementById('cinema-modal');
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || (modal && modal.classList.contains('is-fullscreen')));
    const btn = document.getElementById('cinema-header-fullscreen-btn');
    if (btn) {
      btn.innerHTML = isFs ? FS_EXIT_SVG : FS_EXPAND_SVG;
      setStormButtonTooltip(btn, isFs ? 'Выйти из полноэкранного режима (F / Esc)' : 'Развернуть на весь экран (F)');
    }
    const isNativeFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement);
    if (!isNativeFs && modal && !btn?.dataset?.manualCssFs) {
      modal.classList.remove('is-fullscreen');
    }
  };

  document.addEventListener('fullscreenchange', updateFsIcon);
  document.addEventListener('webkitfullscreenchange', updateFsIcon);
  document.addEventListener('mozfullscreenchange', updateFsIcon);

  // Обработка сообщений от встроенных и сторонних плееров (Kodik, PlayerJS, Allplay, FanFilm и др.)
  window.addEventListener('message', (event) => {
    if (!event || !event.data) return;
    try {
      let data = event.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      }

      // 1. Примитивные строки
      if (data === 'fullscreen' || data === 'toggle_fullscreen' || data === 'dblclick') {
        toggleCinemaFullscreen();
        return;
      }
      if (data === 'enterfullscreen' || data === 'enter_fullscreen') {
        setCinemaFullscreen(true);
        return;
      }
      if (data === 'exitfullscreen' || data === 'exit_fullscreen') {
        setCinemaFullscreen(false);
        return;
      }
      if (data === 'pip' || data === 'pictureinpicture' || data === 'toggle_pip') {
        toggleAdvancedPiP();
        return;
      }

      // 2. Объектные сообщения от Kodik, Playerjs, Allplay, FanFilm и др.
      if (typeof data === 'object' && data) {
        if (data.type === 'STORM_SWITCH_NEXT_SOURCE' || data.type === 'STORM_PLAYER_FALLBACK') {
          handleSwitchNextSourceMessage(data);
        }
        if (data.type === 'STORM_SELECT_PLAYER_ID' && data.playerId) {
          const targetP = Array.isArray(currentPlayers)
            ? currentPlayers.find(p => p.id === data.playerId || p.type === data.playerId)
            : null;
          if (targetP) {
            selectPlayer(targetP, true);
          } else {
            showToast('Выбранный источник недоступен для данного релиза', 'info');
          }
        }
        if (data.type === 'STORM_IFRAME_ACTIVITY') {
          showInPlayerControls();
        }
        if (data.type === 'STORM_IFRAME_TIME' || data.type === 'STORM_IFRAME_STATE') {
          if (typeof handleIframeSyncTelemetry === 'function') {
            handleIframeSyncTelemetry(data);
          }
          if (data.type === 'STORM_IFRAME_STATE') {
            const st = String(data.state || '').toLowerCase();
            if (data.error || st === 'error') {
              iframePlaybackState = 'error';
            } else if (data.paused === true || data.playing === false || st === 'paused' || st === 'ended') {
              iframePlaybackState = 'paused';
            } else if (data.playing === true || data.paused === false || st === 'playing') {
              iframePlaybackState = 'playing';
              if (isResumePromptPending) {
                hideResumePromptBanner();
                isResumePromptPending = false;
              }
            }
          }
        }
        if (data.type === 'STORM_IFRAME_TIME' && typeof data.currentTime === 'number') {
          if (data.currentTime > 0 && Math.abs(data.currentTime - lastIframeProgressTime) > 0.15) {
            lastIframeProgressTime = data.currentTime;
            lastIframeProgressAt = Date.now();
            iframePlaybackState = 'playing';
            if (isResumePromptPending) {
              hideResumePromptBanner();
              isResumePromptPending = false;
            }
          }
          if (pendingResumeSeekSeconds > 0 && Date.now() < pendingResumeSeekUntil) {
            if (Math.abs(data.currentTime - pendingResumeSeekSeconds) > 5) {
              seekPlayerToSeconds(pendingResumeSeekSeconds, true);
            } else {
              pendingResumeSeekSeconds = 0;
              if (pendingResumeSeekTimer) {
                clearInterval(pendingResumeSeekTimer);
                pendingResumeSeekTimer = null;
              }
            }
          }
          currentWatchTimeSeconds = Math.round(data.currentTime);
          window.currentWatchProgressSec = data.currentTime;
          if (data.duration && isFinite(data.duration) && data.duration > 30) {
            activeTrackingDurationSeconds = Math.round(data.duration);
          }
          if (currentWatchTimeSeconds >= 5 && !pendingResumeSeekSeconds) {
            activeTrackingWatchedSeconds = currentWatchTimeSeconds;
            if (currentWatchTimeSeconds % 15 === 0) {
              saveMediaResumeSnapshot({
                time_seconds: currentWatchTimeSeconds,
                duration_seconds: activeTrackingDurationSeconds
              });
            }
          }
        }
        if (data.type === 'STORM_LIFT_STREAM_META') {
          activeIframeIsLift = true;
          const vW = Number(data.videoWidth || 0);
          const vH = Number(data.videoHeight || 0);
          const availQ = Array.isArray(data.availableQualities) ? data.availableQualities.map(String) : [];
          const actQ = String(data.activeQuality || '').trim();
          const metaTracks = Array.isArray(data.audioTracks) ? data.audioTracks : [];
          const metaTrackText = metaTracks.map(tr => (typeof tr === 'string' ? tr : (tr?.name || tr?.title || ''))).join(' ');
          const allTracksCam = metaTracks.length > 0 && metaTracks.every(tr => {
            const tn = typeof tr === 'string' ? tr : `${tr?.name || ''} ${tr?.quality || ''}`;
            return isCamOrTsClient(tn) || isBettingAdDubClient(tn);
          });
          const metaIsCam = Boolean(
            data.is_cam_or_ts === true ||
            isCamOrTsClient(actQ) ||
            availQ.some(q => isCamOrTsClient(q)) ||
            allTracksCam ||
            currentActivePlayer?.is_cam_or_ts === true
          );
          const metaIsVerified4k = Boolean(
            !metaIsCam &&
            (vH >= 1800 || vW >= 3200 || parseClientHeightFromText(actQ) >= 2160 || data.is_verified_4k === true)
          );
          activeLiftStreamMeta = {
            videoWidth: vW,
            videoHeight: vH,
            availableQualities: availQ,
            activeQuality: actQ,
            audioTracks: metaTracks,
            is_cam_or_ts: metaIsCam,
            is_verified_4k: metaIsVerified4k,
            updatedAt: Date.now()
          };
          const resolvedQState = formatPlayerQualityState({
            media: currentMedia,
            player: currentActivePlayer,
            streamMeta: activeLiftStreamMeta,
            measuredWidth: vW,
            measuredHeight: vH,
            activeQuality: actQ,
            is_cam_or_ts: metaIsCam,
            is_verified_4k: metaIsVerified4k
          });
          if (currentActivePlayer) {
            currentActivePlayer.is_cam_or_ts = resolvedQState.isCamOrTs;
            currentActivePlayer.is_verified_4k = resolvedQState.isVerified4k;
            currentActivePlayer.quality_tier = resolvedQState.tier;
            if (resolvedQState.label) {
              currentActivePlayer.quality_badge = resolvedQState.label;
              currentActivePlayer.quality = resolvedQState.label;
            }
          }
          if (currentMedia) {
            currentMedia.stream_verified = true;
            currentMedia.is_upcoming = false;
            currentMedia.is_cam_or_ts = resolvedQState.isCamOrTs;
            currentMedia.is_verified_4k = resolvedQState.isVerified4k;
            currentMedia.quality_tier = resolvedQState.tier;
            if (resolvedQState.label) {
              currentMedia.quality_badge = resolvedQState.label;
              currentMedia.quality = resolvedQState.label;
            }
          }
          syncPlayerStatusIndicators({
            state: 'playing',
            player: currentActivePlayer,
            measuredWidth: vW,
            measuredHeight: vH,
            activeQuality: actQ,
            is_cam_or_ts: resolvedQState.isCamOrTs,
            is_verified_4k: resolvedQState.isVerified4k
          });
          renderCamQualityInfoBanner(resolvedQState.isCamOrTs);
        }
        if (data.type === 'STORM_LIFT_AUDIO_TRACKS' && Array.isArray(data.tracks) && data.tracks.length > 0) {
          activeIframeIsLift = true;
          const liftTracks = data.tracks.map((rawTrack, idx) => {
            const isObj = rawTrack && typeof rawTrack === 'object';
            const trName = isObj ? String(rawTrack.name || rawTrack.translation || rawTrack.title || `Дорожка ${idx + 1}`) : String(rawTrack);
            const trQualRaw = isObj ? String(rawTrack.quality || rawTrack.quality_badge || '') : '';
            const trIsCam = Boolean(
              (isObj && (rawTrack.is_cam_or_ts === true || rawTrack.quality_tier === 'cam_ts')) ||
              isCamOrTsClient(trName) ||
              isCamOrTsClient(trQualRaw) ||
              isBettingAdDubClient(trName) ||
              activeLiftStreamMeta?.is_cam_or_ts === true ||
              currentActivePlayer?.is_cam_or_ts === true
            );
            const trIsVerified4k = Boolean(
              !trIsCam &&
              (
                (isObj && rawTrack.is_verified_4k === true) ||
                activeLiftStreamMeta?.is_verified_4k === true ||
                (currentActivePlayer?.is_verified_4k === true && !currentActivePlayer?.is_cam_or_ts)
              )
            );
            const trQualLabel = trIsCam
              ? (CLIENT_TS_SPECIFIC_REGEX.test(`${trName} ${trQualRaw}`) ? 'TS / Экранка' : 'CAM / Экранка')
              : (trIsVerified4k ? '4K UHD' : (trQualRaw && !/4k|uhd/i.test(trQualRaw) ? trQualRaw : (activeLiftStreamMeta?.activeQuality || '')));
            return {
              id: isObj && rawTrack.id ? String(rawTrack.id) : `lift_vo_${idx}`,
              name: trName,
              quality: trQualLabel,
              is_cam_or_ts: trIsCam,
              is_verified_4k: trIsVerified4k,
              is_uhd: trIsVerified4k
            };
          });
          if (currentMedia) {
            currentMedia.realAudioTracks = liftTracks;
            currentMedia.stream_verified = true;
            currentMedia.is_upcoming = false;
            if (liftTracks.length > 0 && liftTracks.every(tr => tr.is_cam_or_ts)) {
              currentMedia.is_cam_or_ts = true;
              currentMedia.is_verified_4k = false;
              currentMedia.quality_tier = 'cam_ts';
              renderCamQualityInfoBanner(true);
            }
            if (typeof window.unmarkMediaIdAsUpcoming === 'function') {
              window.unmarkMediaIdAsUpcoming(currentMedia.id || currentMedia.tmdb_id);
            }
            syncPlayerStatusIndicators({ state: 'playing', player: currentActivePlayer });
          }

          if (!quickBarSeriesData || !Array.isArray(quickBarSeriesData.seasons) || quickBarSeriesData.seasons.length === 0) {
            const isSer = checkIfMediaIsSeries(currentMedia);
            quickBarSeriesData = {
              success: true,
              type: isSer ? 'series' : 'movie',
              source: 'lift',
              seasons: [{
                season: quickBarActiveSeason || 1,
                name: isSer ? `Сезон ${quickBarActiveSeason || 1}` : 'Фильм',
                episodes_count: 1,
                episodes: [{
                  episode: quickBarActiveEpisode || 1,
                  name: isSer ? `${quickBarActiveEpisode || 1} серия` : 'Фильм',
                  translations: liftTracks
                }]
              }]
            };
            const qbEl = document.getElementById('player-series-quick-bar');
            const cmEl = document.getElementById('cinema-modal');
            if (qbEl) qbEl.style.display = 'flex';
            if (cmEl) cmEl.classList.add('has-series-bar');
            adjustCinemaModalScale();
            setupQuickBarOutsideListeners();
          } else {
            const activeSNumSync = Number(quickBarActiveSeason) || Number(quickBarSeriesData.seasons[0]?.season) || 1;
            const activeENumSync = Number(quickBarActiveEpisode) || 1;
            quickBarSeriesData.seasons.forEach(s => {
              if (!Array.isArray(s.episodes)) return;
              const isActSeason = Number(s.season) === activeSNumSync;
              s.episodes.forEach(ep => {
                const isActEp = isActSeason && Number(ep.episode) === activeENumSync;
                const curLen = Array.isArray(ep.translations) ? ep.translations.length : 0;
                if (isActEp) {
                  if (!quickBarSeriesData.isAnime || curLen === 0 || liftTracks.length >= curLen) {
                    ep.translations = liftTracks;
                  }
                } else if (curLen === 0 || (!quickBarSeriesData.isAnime && isActSeason && curLen < liftTracks.length)) {
                  ep.translations = liftTracks;
                }
              });
            });
          }

          const sObjSync = quickBarSeriesData.seasons.find(s => Number(s.season) === Number(quickBarActiveSeason)) || quickBarSeriesData.seasons[0];
          const epObjSync = sObjSync?.episodes?.find(e => Number(e.episode) === Number(quickBarActiveEpisode)) || sObjSync?.episodes?.[0];
          const transListSync = epObjSync?.translations || liftTracks;

          // Если QuickBar уже выбрал другую озвучку до инициализации плеера, повторно отправляем ее в iframe
          const selectedTrackSync = transListSync.find(t => String(t.id) === String(quickBarActiveTranslationId));
          if (selectedTrackSync && data.active && String(selectedTrackSync.name).toLowerCase() !== String(data.active).toLowerCase()) {
            const selIdx = transListSync.indexOf(selectedTrackSync);
            try {
              const curIframe = document.querySelector('.cinema-player-iframe');
              curIframe?.contentWindow?.postMessage({ type: 'STORM_SET_AUDIO', name: selectedTrackSync.name, index: selIdx >= 0 ? selIdx : 0 }, '*');
              curIframe?.contentWindow?.postMessage({ req: 'setting set', key: 'sound', value: selectedTrackSync.name }, '*');
            } catch (_) { /* storm-monolith handled */ void _; }
          } else if (data.active) {
            const matchedActive = transListSync.find(t => String(t.name).toLowerCase() === String(data.active).toLowerCase());
            if (matchedActive) quickBarActiveTranslationId = matchedActive.id;
          } else if (!quickBarActiveTranslationId && transListSync[0]) {
            const prefMatch = findPreferredVoiceoverMatch(transListSync) || transListSync[0];
            quickBarActiveTranslationId = prefMatch.id;
          }

          renderQuickBarDropdowns();
          const voiceSheetOpen = document.getElementById('player-inplayer-voice-sheet');
          if (voiceSheetOpen && voiceSheetOpen.classList.contains('is-open')) {
            renderInPlayerVoiceSheet(voiceSheetOpen);
          }
        }
        if (data.type === 'STORM_LIFT_PREF_CHANGED') {
          activeIframeIsLift = true;
          if (data.audioTitle) {
            const audioStr = String(data.audioTitle);
            savePreferredVoiceover(audioStr);
            const voiceValEl = document.getElementById('quick-voiceover-val');
            if (voiceValEl) {
              voiceValEl.textContent = audioStr;
              voiceValEl.title = audioStr;
            }
            if (quickBarSeriesData?.seasons) {
              const sObjPref = quickBarSeriesData.seasons.find(s => Number(s.season) === Number(quickBarActiveSeason)) || quickBarSeriesData.seasons[0];
              const epObjPref = sObjPref?.episodes?.find(e => Number(e.episode) === Number(quickBarActiveEpisode)) || sObjPref?.episodes?.[0];
              const matchedPref = (epObjPref?.translations || []).find(t => String(t.name).toLowerCase() === audioStr.toLowerCase());
              if (matchedPref && String(quickBarActiveTranslationId) !== String(matchedPref.id)) {
                quickBarActiveTranslationId = matchedPref.id;
                renderQuickBarDropdowns();
              }
            }
          }
        }
        if (data.type === 'STORM_PREMIERE_PLACEHOLDER_LOADED') {
          const fbBanner = document.getElementById('player-fallback-banner');
          if (fbBanner) fbBanner.style.display = 'none';

          // P0-105: Никогда не помечаем уже вышедший релиз как «ОЖИДАЕТСЯ» - сразу переключаемся на рабочий источник
          if (isMediaItemGenuinelyReleased(currentMedia)) {
            if (currentMedia) {
              currentMedia.is_upcoming = false;
              if (/ожидает/i.test(String(currentMedia.quality || ''))) {
                currentMedia.quality = currentMedia.is_verified_4k && !currentMedia.is_cam_or_ts ? '4K UHD' : '';
              }
            }
            syncPlayerStatusIndicators({ state: 'switching', player: currentActivePlayer });
            switchToNextSource(true, { bypassCooldown: true, reason: 'PREMIERE_PLACEHOLDER_IGNORED' });
            return;
          }

          if (currentMedia) {
            const userSt = String(currentMedia.user_status || '').toLowerCase().trim();
            const alreadyWatched = ['completed', 'watching', 'on_hold', 'dropped'].includes(userSt) || Number(currentMedia.progress_percent || 0) > 0;
            if (!alreadyWatched) {
              currentMedia.stream_verified = false;
              currentMedia.is_upcoming = true;
              currentMedia.is4K = false;
              currentMedia.quality = 'Ожидается';
              if (typeof window.markMediaIdAsUpcoming === 'function') {
                window.markMediaIdAsUpcoming(currentMedia.id || currentMedia.tmdb_id);
              }
            }
          }
          syncPlayerStatusIndicators({ state: 'upcoming' });
        }
        if (data.type === 'STORM_BOOKMARK_PLANNED' && currentMedia) {
          currentMedia.user_status = 'planned';
          try { localStorage.setItem(`storm_status_${currentMedia.id}`, 'planned'); } catch (_) { /* storm-monolith handled */ void _; }
          renderStatusButtons('planned');
          saveBookmarkStatus(currentMedia, 'planned')
            .then(() => showToast('Добавлено в список «В планах»', 'success'))
            .catch(() => showToast('Сохранено локально в список «В планах»', 'info'));
        }
        if (data.type === 'STORM_SPEED_CHANGED') {
          const sp = parseFloat(data.speed);
          if (sp && !isNaN(sp)) {
            localStorage.setItem('storm_playback_speed', String(sp));
            updateInPlayerSpeedDisplay(sp);
          }
        }

        // Kodik Player API
        if (data.key === 'kodik_player_api' && data.value) {
          const val = data.value;
          if (val.action === 'enter_fullscreen' || val.event === 'enter_fullscreen') {
            setCinemaFullscreen(true);
          } else if (val.action === 'exit_fullscreen' || val.event === 'exit_fullscreen') {
            setCinemaFullscreen(false);
          } else if (val.action === 'fullscreen' || val.event === 'fullscreen') {
            toggleCinemaFullscreen();
          }
        }

        // Плееры Playerjs, Plyr, Allplay, FanFilm
        if (data.action === 'enter_fullscreen' || data.event === 'enterfullscreen' || data.event === 'enter_fullscreen') {
          setCinemaFullscreen(true);
        } else if (data.action === 'exit_fullscreen' || data.event === 'exitfullscreen' || data.event === 'exit_fullscreen') {
          setCinemaFullscreen(false);
        } else if (
          data.event === 'fullscreen' || data.event === 'toggle_fullscreen' || data.event === 'fullscreen_toggle' ||
          data.event === 'dblclick' || data.action === 'fullscreen' || data.action === 'toggle_fullscreen' ||
          data.type === 'STORM_FULLSCREEN_TOGGLE' || data.type === 'fullscreen' || data.type === 'toggle_fullscreen'
        ) {
          toggleCinemaFullscreen();
        }

        if (data.event === 'pip' || data.event === 'pictureinpicture' || data.action === 'pip' || data.type === 'pip' || data.type === 'STORM_PIP') {
          toggleAdvancedPiP();
        }

        if (data.type === 'STORM_MOUSE_MOVE' || data.type === 'STORM_USER_ACTIVITY' || data.event === 'mousemove') {
          showInPlayerControls();
        }

        // Отслеживание состояния воспроизведения iframe (play / pause / error) для точного трекера времени
        const rawEv = String(data.event || data.action || data.value?.event || data.value?.action || '').toLowerCase();
        if (data.key === 'kodik_player_play' || rawEv === 'play' || rawEv === 'playing') {
          iframePlaybackState = 'playing';
          if (isResumePromptPending) {
            hideResumePromptBanner();
            isResumePromptPending = false;
          }
        } else if (data.key === 'kodik_player_pause' || rawEv === 'pause' || rawEv === 'paused') {
          iframePlaybackState = 'paused';
        } else if (rawEv === 'error' || data.type === 'STORM_PLAYER_ERROR') {
          iframePlaybackState = 'error';
        }

        // Автопереключение серий от встроенных плееров (Kodik, Playerjs, Allplay, FanFilm)
        const isEndedAction =
          data === 'ended' || data === 'finish' || data === 'complete' ||
          data?.event === 'ended' || data?.event === 'finish' || data?.event === 'complete' ||
          data?.action === 'ended' || data?.action === 'finish' ||
          data?.type === 'ended' || data?.type === 'STORM_EPISODE_ENDED' ||
          data?.key === 'kodik_player_video_ended' ||
          (data?.key === 'kodik_player_api' && (data.value?.event === 'video_ended' || data.value?.action === 'ended' || data.value?.event === 'ended'));

        if (isEndedAction) {
          iframePlaybackState = 'paused';
          if (currentMedia?.id && checkIfMediaIsSeries(currentMedia)) {
            const endedS = Math.max(1, Number(quickBarActiveSeason || activeTrackingSeason || currentMedia?.season || 1));
            const endedE = Math.max(1, Number(quickBarActiveEpisode || activeTrackingEpisode || currentEpisodeIndex || currentMedia?.episode || 1));
            const endedDur = Math.max(60, Math.round(activeTrackingDurationSeconds || 1440));
            markEpisodeWatched(currentMedia.id, endedS, endedE, true);
            saveMediaResumeSnapshot({
              season: endedS,
              episode: endedE,
              time_seconds: endedDur,
              duration_seconds: endedDur,
              progress_percent: 100,
              forceSync: true
            });
          }
          if (isAutoNextEnabled() && checkIfMediaIsSeries(currentMedia) && !window._lastEndedAutoSwitchTime) {
            window._lastEndedAutoSwitchTime = Date.now();
            setTimeout(() => { window._lastEndedAutoSwitchTime = 0; }, 6000);
            showToast('Серия завершена. Запуск следующей серии...', 'info');
            setTimeout(() => {
              playInPlayerNextEpisode();
            }, 1000);
            return;
          }
        }

        let streamDuration = data.duration ?? data.total ?? data.val ?? data.value?.duration ?? data.data?.duration ?? data.data?.total;
        if (data.key === 'kodik_player_time_update' || data.key === 'kodik_player_duration_update') {
          streamDuration = data.value?.duration || streamDuration;
        }
        if (streamDuration) {
          if (typeof streamDuration === 'number' && streamDuration > 30) {
            updateSidebarDuration(streamDuration);
          } else if (typeof streamDuration === 'string' && streamDuration.trim()) {
            updateSidebarDuration(streamDuration.trim());
          }
        }

        const curTime = data.time ?? data.position ?? data.value?.time ?? data.data?.time;
        if (typeof curTime === 'number' && curTime > 0 && Math.abs(curTime - lastIframeProgressTime) > 0.15) {
          lastIframeProgressTime = curTime;
          lastIframeProgressAt = Date.now();
          iframePlaybackState = 'playing';
          if (isResumePromptPending) {
            hideResumePromptBanner();
            isResumePromptPending = false;
          }
        }
        if (curTime && streamDuration && typeof curTime === 'number' && typeof streamDuration === 'number') {
          if (isAutoNextEnabled() && streamDuration > 60 && curTime >= streamDuration - 1.5 && !window._lastEndedAutoSwitchTime) {
            if (checkIfMediaIsSeries(currentMedia)) {
              window._lastEndedAutoSwitchTime = Date.now();
              setTimeout(() => { window._lastEndedAutoSwitchTime = 0; }, 6000);
              const endedS = Math.max(1, Number(quickBarActiveSeason || activeTrackingSeason || currentMedia?.season || 1));
              const endedE = Math.max(1, Number(quickBarActiveEpisode || activeTrackingEpisode || currentEpisodeIndex || currentMedia?.episode || 1));
              markEpisodeWatched(currentMedia.id, endedS, endedE, true);
              saveMediaResumeSnapshot({
                season: endedS,
                episode: endedE,
                time_seconds: Math.round(streamDuration),
                duration_seconds: Math.round(streamDuration),
                progress_percent: 100,
                forceSync: true
              });
              showToast('Серия завершена. Запуск следующей серии...', 'info');
              setTimeout(() => {
                playInPlayerNextEpisode();
              }, 1000);
            }
          }
        }
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  });

  document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('cinema-modal');
    if (!modal || !modal.classList.contains('is-open')) return;

    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable)) {
      return;
    }

    if (isPlayerScreenLocked) return;

    const k = e.key;
    if (k === 'Escape') {
      const overlay = document.getElementById('storm-inplayer-overlay');
      const vSheet = overlay?.querySelector('#player-inplayer-voice-sheet');
      const eSheet = overlay?.querySelector('#player-inplayer-episodes-sheet');
      const jWidget = overlay?.querySelector('#inplayer-jog-dial-widget');
      if (vSheet && vSheet.classList.contains('is-open')) {
        e.preventDefault();
        e.stopPropagation();
        vSheet.classList.remove('is-open');
        vSheet.style.display = 'none';
        overlay.querySelector('#inplayer-voice-btn')?.classList.remove('active');
        syncInPlayerDrawerState(overlay);
        return;
      }
      if (eSheet && eSheet.classList.contains('is-open')) {
        e.preventDefault();
        e.stopPropagation();
        toggleInPlayerEpisodesSheet(overlay, false);
        return;
      }
      if (jWidget && jWidget.style.display !== 'none') {
        e.preventDefault();
        e.stopPropagation();
        jWidget.style.display = 'none';
        overlay.querySelector('#inplayer-jog-btn')?.classList.remove('active');
        syncInPlayerDrawerState(overlay);
        return;
      }
      if (modal.classList.contains('is-focus-mode')) {
        e.preventDefault();
        e.stopPropagation();
        modal.classList.remove('is-focus-mode');
        document.documentElement.classList.remove('cinema-focus-active');
        document.body.classList.remove('cinema-focus-active');
        overlay?.querySelector('#inplayer-focus-btn')?.classList.remove('active');
        adjustCinemaModalScale();
        requestAnimationFrame(adjustCinemaModalScale);
        showToast('Режим фокуса выключен', 'info');
        return;
      }
    }

    // В ТВ-режиме пространственный движок D-Pad (gamepad-tv.js) сам управляет стрелками (перемотка на видео vs переход к панели плеера)
    if (document.body.classList.contains('tv-mode') && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown')) {
      return;
    }

    // Снимаем фокус с кнопок и ссылок, чтобы стрелки не переключали меню
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === ' ' || k === 'ArrowUp' || k === 'ArrowDown') {
      if (activeEl && activeEl !== document.body && typeof activeEl.blur === 'function') {
        activeEl.blur();
      }
    }

    // 1. Полноэкранный режим: F / А
    if (k === 'f' || k === 'F' || k === 'а' || k === 'А') {
      e.preventDefault();
      e.stopPropagation();
      toggleCinemaFullscreen();
      return;
    }

    // 2. Перемотка назад (-10с): Стрелка влево / J / О
    if (k === 'ArrowLeft' || k === 'j' || k === 'J' || k === 'о' || k === 'О') {
      e.preventDefault();
      e.stopPropagation();
      triggerDoubleTapRipple(document.getElementById('player-tap-indicator-left'), false);
      return;
    }

    // 3. Перемотка вперед (+10с): Стрелка вправо / L / Д
    if (k === 'ArrowRight' || k === 'l' || k === 'L' || k === 'д' || k === 'Д') {
      e.preventDefault();
      e.stopPropagation();
      triggerDoubleTapRipple(document.getElementById('player-tap-indicator-right'), true);
      return;
    }

    // 4. Пауза и воспроизведение: Пробел / K / Л
    if (k === ' ' || k === 'k' || k === 'K' || k === 'л' || k === 'Л') {
      e.preventDefault();
      e.stopPropagation();
      togglePlayerPlayPause();
      return;
    }

    // 5. Громкость: Стрелка вверх / вниз
    if (k === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      adjustPlayerVolume(0.1);
      return;
    }
    if (k === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      adjustPlayerVolume(-0.1);
      return;
    }

    // 6. Без звука: M / Ь
    if (k === 'm' || k === 'M' || k === 'ь' || k === 'Ь') {
      e.preventDefault();
      e.stopPropagation();
      togglePlayerMute();
      return;
    }
  }, true);
}

// -------------------------------------------------------------
// МОБИЛЬНЫЙ ТАЙМЕР СНА (SLEEP TIMER)
// -------------------------------------------------------------
let sleepTimerRemainingSeconds = 0;
let sleepTimerIntervalId = null;
let sleepTimerTargetMode = null; // number or 'end'

export function setSleepTimer(minutesOrMode) {
  cancelSleepTimer();
  if (!minutesOrMode || minutesOrMode === 0 || minutesOrMode === '0') {
    return;
  }

  sleepTimerTargetMode = minutesOrMode;
  if (minutesOrMode === 'end') {
    const video = document.querySelector('#cinema-player-wrapper video');
    if (video && video.duration && isFinite(video.duration) && video.duration > 30) {
      sleepTimerRemainingSeconds = Math.max(60, Math.round(video.duration - video.currentTime));
    } else if (activeTrackingDurationSeconds > 0) {
      sleepTimerRemainingSeconds = Math.max(60, Math.round(activeTrackingDurationSeconds - (activeTrackingWatchedSeconds || 0)));
    } else {
      sleepTimerRemainingSeconds = 45 * 60;
    }
  } else {
    const mins = parseInt(minutesOrMode, 10) || 15;
    sleepTimerRemainingSeconds = mins * 60;
  }

  updateSleepTimerUI();

  sleepTimerIntervalId = setInterval(() => {
    sleepTimerRemainingSeconds--;
    if (sleepTimerRemainingSeconds <= 30 && sleepTimerRemainingSeconds > 0) {
      const video = document.querySelector('#cinema-player-wrapper video');
      if (video && video.volume > 0.05) {
        try { video.volume = Math.max(0, video.volume - 0.03); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      }
    }

    if (sleepTimerRemainingSeconds <= 0) {
      cancelSleepTimer();
      pauseCurrentPlayback();
      showToast('Таймер сна сработал. Воспроизведение остановлено.');
    } else {
      updateSleepTimerUI();
    }
  }, 1000);
}

export function cancelSleepTimer() {
  if (sleepTimerIntervalId) {
    clearInterval(sleepTimerIntervalId);
    sleepTimerIntervalId = null;
  }
  sleepTimerRemainingSeconds = 0;
  sleepTimerTargetMode = null;
  updateSleepTimerUI();
}

export function getSleepTimerRemaining() {
  return sleepTimerRemainingSeconds;
}

function updateSleepTimerUI() {
  const sleepBtn = document.getElementById('player-sleep-btn');
  if (sleepBtn) {
    if (sleepTimerRemainingSeconds > 0) {
      const mins = Math.floor(sleepTimerRemainingSeconds / 60);
      const secs = sleepTimerRemainingSeconds % 60;
      sleepBtn.classList.add('active');
      setStormButtonTooltip(sleepBtn, `Таймер сна активен: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    } else {
      sleepBtn.classList.remove('active');
      setStormButtonTooltip(sleepBtn, 'Таймер сна');
    }
  }

  // Обновляем отображение в мобильной шторке, если функция доступна
  if (typeof window.updateDrawerSleepUI === 'function') {
    window.updateDrawerSleepUI();
  }
}

export function togglePlayerPlayPause() {
  const video = document.querySelector('#cinema-player-wrapper video');
  if (video) {
    if (video.paused) {
      video.play().catch(() => {});
      showToast('Воспроизведение', 'info');
    } else {
      video.pause();
      showToast('Пауза', 'info');
    }
    return;
  }

  const toggleMsgs = [
    { event: 'toggle' },
    { api: 'toggle' },
    { action: 'toggle' },
    { method: 'toggle' },
    { key: 'kodik_player_api', value: { action: 'toggle' } }
  ];
  document.querySelectorAll('#cinema-player-wrapper iframe, .cinema-player-iframe').forEach(iframe => {
    toggleMsgs.forEach(msg => {
      try {
        iframe.contentWindow?.postMessage(msg, '*');
        iframe.contentWindow?.postMessage(JSON.stringify(msg), '*');
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });
  });
}

export function adjustPlayerVolume(delta) {
  const video = document.querySelector('#cinema-player-wrapper video');
  if (video) {
    video.volume = Math.max(0, Math.min(1, video.volume + delta));
    const pct = Math.round(video.volume * 100);
    showToast(`Громкость: ${pct}%`, 'info');
    return;
  }
  const volMsgs = [
    { event: 'volume', val: delta > 0 ? '+10' : '-10' },
    { action: 'volume', delta }
  ];
  document.querySelectorAll('#cinema-player-wrapper iframe, .cinema-player-iframe').forEach(iframe => {
    volMsgs.forEach(msg => {
      try {
        iframe.contentWindow?.postMessage(msg, '*');
        iframe.contentWindow?.postMessage(JSON.stringify(msg), '*');
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });
  });
}

export function togglePlayerMute() {
  const video = document.querySelector('#cinema-player-wrapper video');
  if (video) {
    video.muted = !video.muted;
    showToast(video.muted ? 'Звук выключен' : 'Звук включен', 'info');
    return;
  }
  const muteMsgs = [
    { event: 'mute' },
    { action: 'mute' }
  ];
  document.querySelectorAll('#cinema-player-wrapper iframe, .cinema-player-iframe').forEach(iframe => {
    muteMsgs.forEach(msg => {
      try {
        iframe.contentWindow?.postMessage(msg, '*');
        iframe.contentWindow?.postMessage(JSON.stringify(msg), '*');
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });
  });
}

export function triggerDoubleTapRipple(indicatorEl, isForward) {
  if (indicatorEl) {
    indicatorEl.classList.remove('is-active');
    void indicatorEl.offsetWidth;
    indicatorEl.classList.add('is-active');
    setTimeout(() => indicatorEl.classList.remove('is-active'), 500);
  }
  sendSeekDelta(isForward ? 10 : -10);
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try { navigator.vibrate([10, 30, 10]); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

function pauseCurrentPlayback() {
  const video = document.querySelector('#cinema-player-wrapper video');
  if (video) {
    try { video.pause(); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }
  const pauseMsgs = [
    { event: 'pause' },
    { api: 'pause' },
    { action: 'pause' },
    { method: 'pause' },
    { key: 'kodik_player_api', value: { action: 'pause' } }
  ];
  document.querySelectorAll('#cinema-player-wrapper iframe, .cinema-player-iframe').forEach(iframe => {
    pauseMsgs.forEach(msg => {
      try {
        iframe.contentWindow?.postMessage(msg, '*');
        iframe.contentWindow?.postMessage(JSON.stringify(msg), '*');
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });
  });
}

export function sendSeekDelta(secondsDelta) {
  const video = document.querySelector('#cinema-player-wrapper video');
  if (video) {
    try {
      video.currentTime = Math.max(0, Math.min(video.duration || Infinity, video.currentTime + secondsDelta));
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }

  const seekMsgs = [
    { type: 'STORM_SEEK_DELTA', delta: secondsDelta, val: secondsDelta },
    { event: 'seek', val: secondsDelta, delta: secondsDelta, value: secondsDelta > 0 ? '+10' : '-10' },
    { api: 'seek', val: secondsDelta },
    { api: 'seekDelta', val: secondsDelta },
    { method: 'seek', delta: secondsDelta },
    { action: 'seek', delta: secondsDelta },
    { key: 'kodik_player_api', value: { action: 'seek', delta: secondsDelta } }
  ];
  document.querySelectorAll('#cinema-player-wrapper iframe, .cinema-player-iframe').forEach(iframe => {
    const src = String(iframe.getAttribute('src') || '');
    if (src.includes('/api/player/lift-embed') || src.includes('/api/player/adblock-proxy') || src.includes('liftw.ws')) {
      try {
        iframe.contentWindow?.postMessage({ type: 'STORM_SEEK_DELTA', delta: secondsDelta }, '*');
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      return;
    }
    seekMsgs.forEach(msg => {
      try {
        iframe.contentWindow?.postMessage(msg, '*');
        iframe.contentWindow?.postMessage(JSON.stringify(msg), '*');
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });
  });
}

// -------------------------------------------------------------
// ИНИЦИАЛИЗАЦИЯ СЕНСОРНЫХ ЖЕСТОВ И МОБИЛЬНЫХ ЭЛЕМЕНТОВ УПРАВЛЕНИЯ
// -------------------------------------------------------------
let currentAspectRatioMode = '16:9';
let isPlayerScreenLocked = false;
let _isDispatchingPlayerAspectEvent = false;

function normalizeAspectRatioMode(raw) {
  const v = String(raw || '').toLowerCase().trim();
  if (v === '21:9' || v === 'fill') return '21:9';
  if (v === 'fit' || v === 'original') return 'fit';
  return '16:9';
}

function getAspectRatioTooltip(mode) {
  if (mode === 'fit') return 'Масштаб видео: Заполнить (Fit 1.08x)';
  if (mode === '21:9') return 'Масштаб видео: Киноэкран 21:9 (Fill 1.33x)';
  return 'Масштаб видео: Стандарт 16:9';
}

function applyAspectRatioMode(rawMode, { persist = true, notify = true, toast = false } = {}) {
  const mode = normalizeAspectRatioMode(rawMode);
  currentAspectRatioMode = mode;
  const playerContainer = document.getElementById('cinema-player-container');
  const aspectBtn = document.getElementById('player-aspect-btn');

  // Снимаем конфликтующий inline transform от Pro Video
  const activeVideoEl = document.getElementById('storm-video-player');
  const activeIframeEl = document.querySelector('.cinema-player-iframe');
  if (activeVideoEl) activeVideoEl.style.transform = '';
  if (activeIframeEl) activeIframeEl.style.transform = '';

  if (playerContainer) {
    playerContainer.classList.remove('aspect-fit', 'aspect-fill', 'aspect-original');
    if (mode === 'fit') {
      playerContainer.classList.add('aspect-fit');
    } else if (mode === '21:9') {
      playerContainer.classList.add('aspect-fill');
    }
  }

  if (aspectBtn) {
    aspectBtn.classList.toggle('active', mode !== '16:9');
    setStormButtonTooltip(aspectBtn, getAspectRatioTooltip(mode));
  }

  if (persist) {
    try { localStorage.setItem('storm_aspect_ratio_mode', mode); } catch (_) { /* storm-monolith handled */ void _; }
  }

  if (toast) {
    if (mode === 'fit') showToast('Масштаб: Заполнить экран (Fit 1.08x)');
    else if (mode === '21:9') showToast('Масштаб: Киноэкран 21:9 (Fill 1.33x)');
    else showToast('Масштаб: Стандартный 16:9');
  }

  if (notify && typeof window !== 'undefined' && !_isDispatchingPlayerAspectEvent) {
    _isDispatchingPlayerAspectEvent = true;
    try {
      window.dispatchEvent(new CustomEvent('storm:aspect-ratio-changed', {
        detail: { mode, aspectRatio: mode, source: 'player' }
      }));
    } finally {
      _isDispatchingPlayerAspectEvent = false;
    }
  }
}

function syncWatchRoomQuickBtnState() {
  const roomQuickBtn = document.getElementById('player-room-quick-btn');
  if (!roomQuickBtn) return;
  const active = Boolean(typeof getActiveRoom === 'function' && getActiveRoom());
  roomQuickBtn.classList.toggle('active', active);
  setStormButtonTooltip(roomQuickBtn, active ? 'Кинозал активен: открыть или свернуть чат' : 'Совместный просмотр (Кинозал)');
}

if (typeof window !== 'undefined' && !window._stormPlayerAspectListenerAttached) {
  window._stormPlayerAspectListenerAttached = true;
  window.addEventListener('storm:aspect-ratio-changed', (e) => {
    if (_isDispatchingPlayerAspectEvent || !e?.detail || e.detail.source === 'player') return;
    const ar = normalizeAspectRatioMode(e.detail.aspectRatio || e.detail.mode || '16:9');
    applyAspectRatioMode(ar, { persist: true, notify: false, toast: false });
  });
  window.addEventListener('storm:watch-room-changed', syncWatchRoomQuickBtnState);
}

export function applySavedAspectRatioMode() {
  const savedMode = localStorage.getItem('storm_aspect_ratio_mode') || '16:9';
  applyAspectRatioMode(savedMode, { persist: false, notify: false, toast: false });
}

function initMobilePlayerControls() {
  const modal = document.getElementById('cinema-modal');
  if (!modal) return;

  // 0. Защитная привязка кнопки закрытия кинозала (дедупликация через dataset.boundClose)
  const closeBtn = modal.querySelector('.storm-modal-close');
  if (closeBtn && !closeBtn.dataset.boundClose) {
    closeBtn.dataset.boundClose = 'true';
    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closePlayerModal();
    });
  }

  // 1. Кнопка масштабирования (Aspect Ratio: 16:9 -> fit -> 21:9 -> 16:9)
  const aspectBtn = document.getElementById('player-aspect-btn');
  const playerContainer = document.getElementById('cinema-player-container');
  if (aspectBtn && !aspectBtn.dataset.hasListener) {
    aspectBtn.dataset.hasListener = 'true';
    aspectBtn.onclick = (e) => {
      e.stopPropagation();
      if (!playerContainer) return;
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(12); } catch (_) { /* storm-monolith handled */ void _; }
      }
      const nextMode = currentAspectRatioMode === '16:9'
        ? 'fit'
        : (currentAspectRatioMode === 'fit' ? '21:9' : '16:9');
      applyAspectRatioMode(nextMode, { persist: true, notify: true, toast: true });
    };
  }
  applySavedAspectRatioMode();

  // 2. Кнопка «Картинка в картинке» (PiP)
  const pipBtn = document.getElementById('player-pip-btn');
  if (pipBtn && !pipBtn.dataset.hasListener) {
    pipBtn.dataset.hasListener = 'true';
    pipBtn.onclick = async (e) => {
      e.stopPropagation();
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
      }
      await toggleAdvancedPiP();
      const isPip = Boolean(modal.classList.contains('is-mini-pip') || document.pictureInPictureElement);
      pipBtn.classList.toggle('active', isPip);
      setStormButtonTooltip(pipBtn, isPip ? 'Развернуть из мини-плеера (PiP)' : 'Картинка в картинке (PiP)');
    };
  }

  // 2.1. Быстрая кнопка «Совместный просмотр (Кинозал)» в шапке плеера
  const roomQuickBtn = document.getElementById('player-room-quick-btn');
  if (roomQuickBtn && !roomQuickBtn.dataset.hasListener) {
    roomQuickBtn.dataset.hasListener = 'true';
    roomQuickBtn.onclick = (e) => {
      e.stopPropagation();
      if (modal.classList.contains('is-mini-pip')) {
        modal.classList.remove('is-mini-pip');
        document.body.classList.add('cinema-open');
        const pBtn = document.getElementById('player-pip-btn');
        if (pBtn) {
          pBtn.classList.remove('active');
          setStormButtonTooltip(pBtn, 'Картинка в картинке (PiP)');
        }
      }
      const active = typeof getActiveRoom === 'function' ? getActiveRoom() : null;
      syncWatchRoomQuickBtnState();
      if (active) {
        const sb = document.getElementById('watch-together-sidebar');
        if (sb && sb.style.display !== 'none' && typeof window.toggleWatchRoomMinimize === 'function') {
          window.toggleWatchRoomMinimize(true);
        } else if (typeof openOrFocusWatchRoomPanel === 'function') {
          openOrFocusWatchRoomPanel();
        } else if (typeof window.toggleWatchRoomMinimize === 'function') {
          window.toggleWatchRoomMinimize(false);
        }
        return;
      }
      openWatchRoomStudioDrawer();
    };
  }
  syncWatchRoomQuickBtnState();

  // 3. Кнопка таймера сна в шапке плеера
  const sleepBtn = document.getElementById('player-sleep-btn');
  if (sleepBtn && !sleepBtn.dataset.hasListener) {
    sleepBtn.dataset.hasListener = 'true';
    sleepBtn.onclick = (e) => {
      e.stopPropagation();
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
      }

      if (!sleepTimerRemainingSeconds || sleepTimerRemainingSeconds === 0) {
        setSleepTimer(15);
        showToast('Таймер сна установлен на 15 мин');
      } else if (sleepTimerTargetMode === 15) {
        setSleepTimer(30);
        showToast('Таймер сна установлен на 30 мин');
      } else if (sleepTimerTargetMode === 30) {
        setSleepTimer(45);
        showToast('Таймер сна установлен на 45 мин');
      } else if (sleepTimerTargetMode === 45) {
        setSleepTimer(60);
        showToast('Таймер сна установлен на 60 мин');
      } else if (sleepTimerTargetMode === 60) {
        setSleepTimer('end');
        showToast('Таймер сна: в конце серии');
      } else {
        cancelSleepTimer();
        showToast('Таймер сна выключен');
      }
    };
  }

  // 4. Блокировка экрана (Screen Lock)
  const lockBtn = document.getElementById('player-screen-lock-btn');
  const lockOverlay = document.getElementById('player-screen-locked-overlay');
  const unlockBtn = document.getElementById('player-unlock-btn');

  let unlockBtnTimer = null;
  const showUnlockBtnBriefly = () => {
    if (!unlockBtn) return;
    unlockBtn.classList.remove('is-hidden');
    if (unlockBtnTimer) clearTimeout(unlockBtnTimer);
    unlockBtnTimer = setTimeout(() => {
      if (isPlayerScreenLocked) {
        unlockBtn.classList.add('is-hidden');
      }
    }, 2800);
  };

  const setScreenLock = (locked) => {
    isPlayerScreenLocked = locked;
    if (lockOverlay) {
      lockOverlay.style.display = locked ? 'flex' : 'none';
      if (locked) {
        showUnlockBtnBriefly();
      }
    }
    if (unlockBtn) {
      unlockBtn.classList.remove('is-holding');
      const uLabel = unlockBtn.querySelector('.unlock-label');
      if (uLabel) uLabel.textContent = 'Удерживайте 1 сек или двойной клик';
    }
    if (lockBtn) {
      lockBtn.classList.toggle('active', locked);
      lockBtn.innerHTML = locked ? LOCK_CLOSED_SVG : LOCK_OPEN_SVG;
      setStormButtonTooltip(lockBtn, locked ? 'Экран заблокирован (нажмите чтобы разблокировать)' : 'Блокировка экрана от случайных нажатий');
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(locked ? [20, 50, 20] : 15); } catch (_) { /* storm-monolith handled */ void _; }
    }
    showToast(locked ? 'Экран заблокирован от случайных нажатий' : 'Экран разблокирован');
  };

  if (lockBtn && !lockBtn.dataset.hasListener) {
    lockBtn.dataset.hasListener = 'true';
    lockBtn.onclick = (e) => {
      e.stopPropagation();
      setScreenLock(!isPlayerScreenLocked);
    };
  }

  if (lockOverlay && !lockOverlay.dataset.hasListener) {
    lockOverlay.dataset.hasListener = 'true';
    lockOverlay.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!e.target.closest('#player-unlock-btn')) {
        showUnlockBtnBriefly();
      }
    });
    lockOverlay.addEventListener('touchstart', (e) => {
      if (!e.target.closest('#player-unlock-btn')) {
        showUnlockBtnBriefly();
      }
    }, { passive: true });
  }

  if (unlockBtn && !unlockBtn.dataset.hasListener) {
    unlockBtn.dataset.hasListener = 'true';
    let unlockTimer = null;
    const uLabel = unlockBtn.querySelector('.unlock-label');
    const resetHoldVisual = () => {
      unlockBtn.classList.remove('is-holding');
      if (uLabel) uLabel.textContent = 'Удерживайте 1 сек или двойной клик';
    };
    const startUnlock = (e) => {
      if (e) e.stopPropagation();
      if (unlockTimer) clearTimeout(unlockTimer);
      if (unlockBtnTimer) clearTimeout(unlockBtnTimer);
      unlockBtn.classList.remove('is-hidden');
      unlockBtn.classList.add('is-holding');
      if (uLabel) uLabel.textContent = 'Удерживайте для разблокировки...';
      unlockTimer = setTimeout(() => {
        unlockTimer = null;
        resetHoldVisual();
        setScreenLock(false);
      }, 1000);
    };
    const cancelUnlock = () => {
      if (unlockTimer) {
        clearTimeout(unlockTimer);
        unlockTimer = null;
      }
      resetHoldVisual();
      if (isPlayerScreenLocked) showUnlockBtnBriefly();
    };

    if (window.PointerEvent) {
      unlockBtn.addEventListener('pointerdown', startUnlock);
      unlockBtn.addEventListener('pointerup', cancelUnlock);
      unlockBtn.addEventListener('pointerleave', cancelUnlock);
      unlockBtn.addEventListener('pointercancel', cancelUnlock);
    } else {
      unlockBtn.addEventListener('mousedown', startUnlock);
      unlockBtn.addEventListener('mouseup', cancelUnlock);
      unlockBtn.addEventListener('mouseleave', cancelUnlock);
      unlockBtn.addEventListener('touchstart', startUnlock, { passive: true });
      unlockBtn.addEventListener('touchend', cancelUnlock, { passive: true });
      unlockBtn.addEventListener('touchcancel', cancelUnlock, { passive: true });
    }
    unlockBtn.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (unlockTimer) {
        clearTimeout(unlockTimer);
        unlockTimer = null;
      }
      resetHoldVisual();
      setScreenLock(false);
    });
    unlockBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      showUnlockBtnBriefly();
    };
  }

  // 5. Двойной тап для перемотки назад/вперед (±10с) и одиночный для паузы/воспроизведения
  const tapLeft = document.getElementById('player-tap-left');
  const tapRight = document.getElementById('player-tap-right');
  const indicatorLeft = document.getElementById('player-tap-indicator-left');
  const indicatorRight = document.getElementById('player-tap-indicator-right');

  const bindDoubleTap = (zoneEl, indicatorEl, isForward) => {
    if (!zoneEl || zoneEl.dataset.hasListener) return;
    zoneEl.dataset.hasListener = 'true';
    let lastTapTime = 0;

    const handleTap = (e) => {
      if (isPlayerScreenLocked) return;
      const now = Date.now();
      const timeDiff = now - lastTapTime;

      if (timeDiff > 40 && timeDiff < 360) {
        // Двойной тап: перематываем на 10 сек
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        triggerDoubleTapRipple(indicatorEl, isForward);
        lastTapTime = 0;
      } else {
        lastTapTime = now;
      }
    };

    zoneEl.addEventListener('click', (e) => {
      if (e.target.closest('.storm-inplayer-overlay') || 
          e.target.closest('.inplayer-ctrl-btn') || 
          e.target.closest('.player-inplayer-episodes-sheet') || 
          e.target.closest('.player-inplayer-voice-sheet') || 
          e.target.closest('.inplayer-jog-dial-widget') ||
          (e.clientY && e.clientY < 60)) {
        return;
      }
      handleTap(e);
    });
    zoneEl.addEventListener('touchend', (e) => {
      if (e.target.closest('.storm-inplayer-overlay') || 
          e.target.closest('.inplayer-ctrl-btn') || 
          e.target.closest('.player-inplayer-episodes-sheet') || 
          e.target.closest('.player-inplayer-voice-sheet') || 
          e.target.closest('.inplayer-jog-dial-widget') ||
          (e.changedTouches?.[0] && e.changedTouches[0].clientY < 60)) {
        return;
      }
      const now = Date.now();
      if (now - lastTapTime < 360) {
        if (e.cancelable) e.preventDefault();
      }
      handleTap(e);
    }, { passive: false });
  };

  bindDoubleTap(tapLeft, indicatorLeft, false);
  bindDoubleTap(tapRight, indicatorRight, true);

  // Центр плеера: одиночный клик переключает Воспроизведение / Пауза
  const playerWrapper = document.getElementById('cinema-player-wrapper');
  if (playerWrapper && !playerWrapper.dataset.hasTapListener) {
    playerWrapper.dataset.hasTapListener = 'true';
    playerWrapper.addEventListener('click', (e) => {
      if (isPlayerScreenLocked) return;
      if (e.target.closest('.player-tap-zone') || 
          e.target.closest('#player-screen-locked-overlay') || 
          e.target.closest('.storm-inplayer-overlay') ||
          e.target.closest('.inplayer-ctrl-btn') ||
          e.target.closest('#player-xray-panel')) {
        return;
      }
      // На мобильных устройствах при клике по видео не перебиваем нативные контролы
      if (e.target.tagName === 'VIDEO' && (window.innerWidth <= 768 || e.target.hasAttribute('controls'))) {
        return;
      }
      togglePlayerPlayPause();
    });
  }

  // 6. Свайп вниз для закрытия плеера на смартфонах
  const dragHandle = document.getElementById('cinema-modal-drag-handle');
  const headerEl = modal.querySelector('.storm-modal-header');
  [dragHandle, headerEl].forEach(el => {
    if (!el || el.dataset.hasSwipeListener) return;
    el.dataset.hasSwipeListener = 'true';
    let startY = 0;
    let isDragging = false;

    el.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        startY = e.touches[0].clientY;
        isDragging = true;
      }
    }, { passive: true });

    el.addEventListener('touchend', (e) => {
      if (!isDragging || !e.changedTouches.length) return;
      isDragging = false;
      const diffY = e.changedTouches[0].clientY - startY;
      if (diffY > 80) {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(15); } catch (_) { /* storm-monolith handled */ void _; }
        }
        closePlayerModal();
      }
    }, { passive: true });
  });
}

/**
 * Определение отечественного контента (Россия, СССР, RuTube, VK Видео)
 */
export function isDomesticContent(item = {}, cleanTitle = '') {
  const t = (cleanTitle || item.title || '').toLowerCase();
  const c = Array.isArray(item.countries) ? item.countries.join(' ').toLowerCase() : String(item.countries || '').toLowerCase();
  const g = Array.isArray(item.genres) ? item.genres.join(' ').toLowerCase() : String(item.genres || '').toLowerCase();
  const cat = String(item.category || '').toLowerCase();
  const src = String(item.source || '').toLowerCase();
  const id = String(item.id || '').toLowerCase();

  if (src === 'rutube' || src === 'vkvideo' || id.startsWith('rutube_') || id.startsWith('vk_')) return true;
  if (id.includes('landyshi') || t.includes('ландыши')) return true;
  if (c.includes('росси') || c.includes('ссср') || c.includes('russia') || c.includes('рф')) return true;
  if (cat.includes('российск') || g.includes('российск')) return true;

  return false;
}

export function buildUniversalPlayerSuite(mediaItem = {}, cleanTitle = '') {
  const title = cleanTitle || cleanVideoTitle(mediaItem.title || 'Видео');
  const safeTitle = encodeURIComponent(title);
  const origTitleParam = mediaItem.original_title ? `&original_title=${encodeURIComponent(mediaItem.original_title)}` : '';
  const year = String(mediaItem.year || detectClientYear(mediaItem) || '').trim();
  const yearQuery = year ? `&year=${encodeURIComponent(year)}` : '';
  const kpId = mediaItem.kp_id || '';
  const imdbId = mediaItem.imdb_id || '';
  const kpParam = kpId ? `&kp_id=${encodeURIComponent(kpId)}` : '';
  const imdbParam = imdbId ? `&imdb_id=${encodeURIComponent(imdbId)}` : '';
  const mediaType = mediaItem.media_type || mediaItem.type || 'movie';
  const isSeries = mediaType === 'series' || mediaType === 'cartoon-series' || mediaType === 'anime-series';
  const isAnime = isAnimeMediaItem(mediaItem);
  const episodeParam = isSeries ? '&season=1&episode=1' : '';
  const shikiId = mediaItem.shikimori_id || (String(mediaItem.source || '').toLowerCase() === 'shikimori' ? String(mediaItem.id || '').replace(/^shiki_/i, '') : '');
  const shikiParam = shikiId ? `&shikimori_id=${encodeURIComponent(shikiId)}` : '';
  const anixartId = mediaItem.anixart_release_id || (String(mediaItem.source || '').toLowerCase() === 'anixart' ? String(mediaItem.id || '').replace(/^anixart_/i, '') : '');
  const anixartIdParam = anixartId ? `&anixart_id=${encodeURIComponent(anixartId)}` : '';
  const rawRuId = mediaItem.rutube_id || (String(mediaItem.id || '').startsWith('rutube_') ? String(mediaItem.id).replace('rutube_', '') : null);
  const isLandyshiItem = mediaItem.id === 'rutube_landyshi' || title.toLowerCase().includes('ландыши') || rawRuId === '564f31c881b83373bfe0cb26979d44cf';

  const suite = [];

  // 1. 4K Ultra HD Плеер (FanFilm4K) - только при наличии реального прямого URL (НИКОГДА do=search!)
  let rawDirect4kUrl = '';
  const candidate4kUrls = [
    mediaItem.fanfilm_4k_url,
    resolveFanFilmUrl(title),
    (String(mediaItem.source || '').toLowerCase() === 'fanfilm4k' || String(mediaItem.id || '').startsWith('fanfilm'))
      ? (mediaItem.link || mediaItem.url)
      : ''
  ];
  for (const cand of candidate4kUrls) {
    if (!cand || typeof cand !== 'string') continue;
    const upgraded = cand.trim().replace('v16.fanfilm4k.media', 'v17.fanfilm4k.media');
    if (isDirectFanFilmUrl(upgraded)) {
      rawDirect4kUrl = upgraded;
      break;
    }
  }
  if (!rawDirect4kUrl && String(mediaItem.id || '').startsWith('fanfilm')) {
    const rawId = String(mediaItem.id || '').replace(/^fanfilm_?/, '');
    if (/^\d+$/.test(rawId)) {
      rawDirect4kUrl = `https://v17.fanfilm4k.media/${rawId}-.html`;
    }
  }
  const effective4kUrl = rawDirect4kUrl
    ? (rawDirect4kUrl.startsWith('/api/player/fanfilm-embed')
        ? rawDirect4kUrl
        : `/api/player/fanfilm-embed?url=${encodeURIComponent(rawDirect4kUrl)}&title=${safeTitle}${yearQuery}${kpParam}${episodeParam}`)
    : '';

  const rawLiftId = mediaItem.lift_id || (String(mediaItem.id || '').startsWith('lift_') ? String(mediaItem.id).replace(/^lift_/i, '') : (isLandyshiItem ? '79849' : ''));
  const suiteMediaQ = formatPlayerQualityState({ media: mediaItem });
  const honestDefaultQuality = suiteMediaQ.isCamOrTs ? suiteMediaQ.label : (suiteMediaQ.isVerified4k ? '4K UHD' : (suiteMediaQ.label || 'HD / Auto'));
  const liftPlayerEntry = {
    id: 'lift_adfree',
    name: 'Lift плеер (Без рекламы - Все озвучки)',
    type: 'iframe',
    quality: honestDefaultQuality,
    quality_tier: suiteMediaQ.tier,
    is_cam_or_ts: suiteMediaQ.isCamOrTs,
    is_verified_4k: suiteMediaQ.isVerified4k,
    badge: 'LIFT БЕЗ РЕКЛАМЫ',
    status: 'working',
    status_label: 'Без рекламы',
    audio_info: 'Прямой поток VP9/AV1/H.264, все озвучки СНГ (RHS, Дубляж, TVShows, HDRezka, LostFilm) + субтитры и превью таймлайна',
    speed: 'Прямой CDN без рекламы',
    url: appendLiftPlaybackParams(`/api/player/lift-embed?title=${safeTitle}&original_title=${encodeURIComponent(mediaItem.original_title || '')}${yearQuery}${kpParam}${imdbParam}&lift_id=${encodeURIComponent(rawLiftId)}&is_series=${isSeries ? '1' : '0'}${episodeParam}`),
    is_recommended: !isAnime,
    recommended_badge: !isAnime ? 'Без рекламы' : ''
  };

  suite.push(liftPlayerEntry);

  if (effective4kUrl && !isLandyshiItem) {
    suite.push({
      id: 'fanfilm4k_uhd',
      name: 'FanFilm Плеер (HD / UHD)',
      type: 'iframe',
      quality: suiteMediaQ.isCamOrTs ? suiteMediaQ.label : (suiteMediaQ.isVerified4k ? '4K UHD' : '1080p / Auto'),
      quality_tier: suiteMediaQ.isCamOrTs ? 'cam_ts' : (suiteMediaQ.isVerified4k ? '4k_uhd' : 'unknown'),
      is_cam_or_ts: suiteMediaQ.isCamOrTs,
      is_verified_4k: suiteMediaQ.isVerified4k && !suiteMediaQ.isCamOrTs,
      badge: 'FANFILM',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Многоканальный звук и высокий битрейт потока',
      speed: 'Премиум CDN',
      url: effective4kUrl,
      is_recommended: false,
      recommended_badge: ''
    });
  }

  // 2. Kinobox Мультиплеер (Alloha, Collaps, Kodik, HDRezka, Videocdn)
  if (!isLandyshiItem) {
    suite.push({
      id: 'kinobox_universal',
      name: 'Kinobox Мультиплеер (Alloha, Collaps, Kodik, HDRezka, Videocdn)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'KINOBOX',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Универсальный мультиплеер: автоподбор рабочего балансера',
      speed: 'Мульти-CDN',
      url: `/api/player/kinobox-embed?balancer=kinobox&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
    });

    // 3. HDRezka Studio
    suite.push({
      id: 'hdrezka_stream',
      name: 'HDRezka Studio (Дубляж и авторские озвучки)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'HDREZKA',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Фирменный дубляж HDRezka Studio, RHS, TVShows, Jaskier',
      speed: 'Скоростной CDN',
      url: `/api/player/kinobox-embed?balancer=hdrezka&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
    });

    // 4. Collaps и AllPlay
    suite.push({
      id: 'collaps_stream',
      name: 'Collaps и AllPlay (Балансер HD / FHD)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'COLLAPS',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Лицензионный дубляж СНГ и многоголосые переводы',
      speed: 'Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=collaps&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
    });

    // 5. Alloha Плеер
    suite.push({
      id: 'alloha_stream',
      name: 'Alloha Плеер (Скоростной CDN новинок)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'ALLOHA',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Премьерные релизы 2025-2026 и студийный звук',
      speed: 'Премиум поток',
      url: `/api/player/kinobox-embed?balancer=alloha&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
    });

    // 6. Kodik Плеер (через серверный шлюз с автоподбором)
    suite.push({
      id: 'kodik_direct',
      name: isAnime ? 'Kodik Аниме Плеер (Все озвучки)' : 'Kodik Плеер (Сериалы, кино и озвучки)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'KODIK',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Большой выбор студийных и авторских озвучек',
      speed: 'Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=kodik&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`,
      is_recommended: isAnime && !effective4kUrl && mediaItem?.source !== 'anixart' && mediaItem?.source !== 'anilibria'
    });

    // 7. VideoCDN и Lumex
    suite.push({
      id: 'videocdn_stream',
      name: 'VideoCDN и Lumex (Кинопрокат и сериалы)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'VIDEOCDN',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'База кинопроката, сериалов и классики',
      speed: 'Мульти-поток',
      url: `/api/player/kinobox-embed?balancer=videocdn&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
    });

    // 8. Red Head Sound и LostFilm
    suite.push({
      id: 'rhs_stream',
      name: 'Red Head Sound и LostFilm (Студийный дубляж)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'RHS / LOSTFILM',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Голоса официального дубляжа Red Head Sound и LostFilm',
      speed: 'Студийный CDN',
      url: `/api/player/kinobox-embed?balancer=rhs&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
    });

    // 9. Bazon и CDNMovies
    suite.push({
      id: 'bazon_stream',
      name: 'Bazon и CDNMovies (Резервный поток)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'BAZON',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Высокая отказоустойчивость для новинок и сериалов',
      speed: 'Резервный CDN',
      url: `/api/player/kinobox-embed?balancer=bazon&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
    });
  }

  // 10. VK Видео (Официальный плеер / Автопоиск реального потока)
  let vkEmbed = '';
  if (isLandyshiItem) {
    vkEmbed = `/api/player/vk-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`;
  } else if (mediaItem.vk_embed_url && !mediaItem.vk_embed_url.includes('456244337')) {
    vkEmbed = mediaItem.vk_embed_url;
  } else if (mediaItem.owner_id && mediaItem.video_id) {
    vkEmbed = `https://vk.com/video_ext.php?oid=${mediaItem.owner_id}&id=${mediaItem.video_id}&hd=2&autoplay=0`;
  } else if (String(mediaItem.id || '').startsWith('vk_')) {
    const vkM = String(mediaItem.id).match(/vk_(-?\d+)_(\d+)/);
    if (vkM) {
      vkEmbed = `https://vk.com/video_ext.php?oid=${vkM[1]}&id=${vkM[2]}&hd=2&autoplay=0`;
    }
  } else if (mediaItem.vk_url) {
    const vkM = mediaItem.vk_url.match(/video(-?\d+)_(\d+)/);
    if (vkM) {
      vkEmbed = `https://vk.com/video_ext.php?oid=${vkM[1]}&id=${vkM[2]}&hd=2&autoplay=0`;
    }
  } else if (mediaItem.embed_url && (mediaItem.embed_url.includes('oid=') || mediaItem.embed_url.includes('video-'))) {
    vkEmbed = mediaItem.embed_url;
  } else if (safeTitle) {
    vkEmbed = `/api/player/vk-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`;
  }

  if (vkEmbed && (vkEmbed.includes('vkvideo.ru') || vkEmbed.includes('vk.com'))) {
    vkEmbed = vkEmbed.replace(/([?&])autoplay=1\b/g, '$1autoplay=0');
    if (!vkEmbed.includes('js_api=')) vkEmbed += (vkEmbed.includes('?') ? '&' : '?') + 'js_api=1';
    if (!vkEmbed.includes('muted=')) vkEmbed += '&muted=0&mute=0';
  }

  if (vkEmbed) {
    const isVkRecommended = isLandyshiItem;
    suite.push({
      id: 'vk_video_stream',
      name: isLandyshiItem ? 'VK Видео (Официальный плеер)' : 'VK Видео (Фильмы, сериалы и дубляж)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'VK ВИДЕО',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: isLandyshiItem ? 'Официальный сериал Ландыши на платформе VK Видео со звуком' : 'Официальные релизы и полные фильмы из базы VK Видео',
      speed: 'Скоростной VK CDN',
      url: vkEmbed,
      is_recommended: isVkRecommended,
      recommended_badge: isVkRecommended ? 'Рекомендуемый' : ''
    });
  }

  // 11. RuTube HLS и RuTube Embed (Официальный лицензионный поток / автопоиск)
  const effectiveRuId = (rawRuId && /^[a-f0-9]{32}$/i.test(rawRuId))
    ? rawRuId
    : (mediaItem.rutube_id && /^[a-f0-9]{32}$/i.test(mediaItem.rutube_id)
      ? mediaItem.rutube_id
      : (mediaItem.embed_url ? (mediaItem.embed_url.match(/\/embed\/([a-f0-9]{32})/i)?.[1] || '') : ''));

  if (effectiveRuId) {
    suite.push({
      id: 'rutube_direct_hls',
      name: 'RuTube HLS (Прямой поток без рекламы)',
      type: 'hls',
      quality: 'HD / Auto',
      badge: 'RUTUBE HLS',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Официальный прямой поток STORM: без рекламы и плашек',
      speed: 'Быстрый российский CDN',
      url: `/api/media/rutube-m3u8?id=${effectiveRuId}`,
      is_recommended: isLandyshiItem,
      recommended_badge: isLandyshiItem ? 'Рекомендуемый' : ''
    });
  }

  let rutubeEmbed = '';
  if (effectiveRuId) {
    rutubeEmbed = `/api/player/rutube-embed/${effectiveRuId}`;
  } else if (mediaItem.embed_url && mediaItem.embed_url.includes('rutube.ru/play/embed/')) {
    const mId = mediaItem.embed_url.match(/\/embed\/([a-f0-9]{32})/i);
    rutubeEmbed = mId ? `/api/player/rutube-embed/${mId[1]}` : mediaItem.embed_url;
  } else if (safeTitle) {
    rutubeEmbed = `/api/player/rutube-search-embed?title=${safeTitle}${origTitleParam}${yearQuery}${episodeParam}`;
  }

  if (rutubeEmbed) {
    suite.push({
      id: 'rutube_stream',
      name: 'RuTube и Wink (Лицензионный поток)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'RUTUBE',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Лицензионные фильмы, сериалы и шоу RuTube / Wink',
      speed: 'Быстрый российский CDN',
      url: rutubeEmbed,
      is_recommended: false
    });
  }

  // 12. Vidlink.pro & Vidsrc Cinema (Original и субтитры для зарубежных фильмов, сериалов и аниме)
  if (!isLandyshiItem) {
    const rawTmdbCandidate = mediaItem.tmdb_id ||
      (String(mediaItem.source || '').toLowerCase() === 'tmdb' ? String(mediaItem.id || '').replace(/^tmdb_(?:movie_|tv_|up_)?/i, '') : '');
    const numericTmdbId = /^\d+$/.test(String(rawTmdbCandidate || '').trim()) ? String(rawTmdbCandidate).trim() : '';
    const isRussianOrig = String(mediaItem.original_language || '').toLowerCase() === 'ru';

    if (numericTmdbId && !isRussianOrig) {
      const vidlinkUrl = isSeries
        ? `https://vidlink.pro/tv/${encodeURIComponent(numericTmdbId)}/1/1?autoplay=false`
        : `https://vidlink.pro/movie/${encodeURIComponent(numericTmdbId)}?autoplay=false`;
      suite.push({
        id: 'vidlink_player',
        name: 'Vidlink.pro Cinema (FHD / 4K Original и субтитры)',
        type: 'iframe',
        quality: '1080p / Auto',
        badge: 'VIDLINK',
        status: 'working',
        status_label: 'Онлайн',
        audio_info: 'Быстрый зарубежный поток (Original, EN/RU субтитры)',
        speed: 'Международный CDN',
        tmdb_id: numericTmdbId,
        url: vidlinkUrl
      });
    }

    if (!isRussianOrig) {
      suite.push({
        id: 'vidsrc_player',
        name: 'Vidsrc Cinema (Original и субтитры)',
        type: 'iframe',
        quality: 'HD / Auto',
        badge: 'VIDSRC',
        status: 'working',
        status_label: 'Онлайн',
        audio_info: 'Международный поток в оригинале и с субтитрами',
        speed: 'Международный CDN',
        url: `/api/player/kinobox-embed?balancer=vidsrc&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${episodeParam}`
      });
    }
  }

  // 13. AniXart Stream и Shikimori (для аниме - приоритет #1)
  if (isAnime) {
    suite.push({
      id: 'anixart_stream',
      name: 'AniXart Stream (Аниме-релизы и фандаб)',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'ANIXART',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'AniLibria, StudioBand, AniDub, SHIZA, Jam, DreamCast',
      speed: 'Скоростной поток',
      url: `/api/player/anixart-embed?title=${safeTitle}${origTitleParam}${yearQuery}${shikiParam}${anixartIdParam}${episodeParam}`,
      is_recommended: true,
      recommended_badge: 'Аниме #1'
    });

    suite.push({
      id: 'shikimori_stream',
      name: 'Shikimori и AnimeGO Плеер',
      type: 'iframe',
      quality: 'HD / Auto',
      badge: 'SHIKIMORI',
      status: 'working',
      status_label: 'Онлайн',
      audio_info: 'Оригинальные субтитры и студийный дубляж',
      speed: 'Быстрый поток',
      url: `/api/player/kinobox-embed?balancer=kodik&title=${safeTitle}${origTitleParam}${yearQuery}${kpParam}${imdbParam}${shikiParam}${episodeParam}`
    });
  }

  // 14. P2P WebTorrent и TorrServer (Торрент-стриминг для всех релизов)
  suite.push({
    id: 'webtorrent',
    name: 'P2P WebTorrent и TorrServer',
    type: 'webtorrent',
    url: 'webtorrent://direct',
    badge: 'TORRENT P2P',
    quality: 'P2P / Auto',
    status: 'working',
    status_label: 'P2P Поток',
    audio_info: 'Максимальный битрейт без сжатия напрямую из P2P-сети',
    speed: 'BitTorrent P2P'
  });

  const sortedSuite = sortPlayersByContentPriority(suite, mediaItem);
  if (!sortedSuite.some(p => p.is_recommended) && sortedSuite.length > 0) {
    sortedSuite[0].is_recommended = true;
  }

  return sortedSuite;
}

/**
 * ДИНАМИЧЕСКИЙ АВТОМАСШТАБ КИНОТЕАТРАЛЬНОГО ПЛЕЕРА
 * Автоматически рассчитывает точные размеры экрана и доступную высоту,
 * чтобы консоль плеера (Шапка + Серии + Видеоплеер + Аварийная полоса + Поле выбора плеера)
 * на 100% умещалась в пределах одного экрана без вертикального скролла
 * при любых разрешениях экрана (4K, 2K, 1080p, 720p), размерах окон и DPI-масштабах (100%-200%).
 */
export function adjustCinemaModalScale() {
  const modal = document.getElementById('cinema-modal');
  if (!modal || !modal.classList.contains('is-open')) return;
  if (modal.classList.contains('is-fullscreen') || modal.classList.contains('is-mini-pip')) return;

  const vh = window.innerHeight || document.documentElement.clientHeight;
  const vw = window.innerWidth || document.documentElement.clientWidth;
  if (!vh || vh <= 0) return;

  if (modal.classList.contains('is-focus-mode')) {
    const focusH = Math.max(320, vh - 52);
    const focusW = Math.min(Math.round(vw * 0.96), Math.round(focusH * (16 / 9)));
    modal.style.setProperty('--cinema-player-max-h', `${focusH}px`);
    modal.style.setProperty('--cinema-player-max-w', `${focusW}px`);
    return;
  }

  // На смартфонах и компактных экранах фиксируем плеер по ширине экрана и соотношению 16:9
  if (vw <= 768) {
    const mobilePlayerW = Math.min(vw, 768);
    const mobilePlayerH = Math.round(mobilePlayerW * (9 / 16));
    modal.style.setProperty('--cinema-player-max-h', `${mobilePlayerH}px`);
    modal.style.setProperty('--cinema-player-max-w', '100%');
    modal.style.setProperty('--cinema-poster-max-h', '180px');
    modal.style.setProperty('--cinema-side-max-h', 'none');
    return;
  }

  const headerEl = modal.querySelector('.storm-modal-header');
  const headerH = (headerEl && headerEl.offsetHeight > 0) ? headerEl.offsetHeight : 40;

  const quickBar = document.getElementById('player-series-quick-bar');
  const isQuickBarVisible = quickBar && quickBar.style.display !== 'none' && !quickBar.hidden && quickBar.offsetHeight > 0;
  const quickBarH = isQuickBarVisible ? (quickBar.offsetHeight + 6) : 0;
  modal.classList.toggle('has-series-bar', isQuickBarVisible);

  const fallbackBar = document.getElementById('player-fallback-bar');
  const fallbackH = (fallbackBar && fallbackBar.offsetHeight > 0) ? (fallbackBar.offsetHeight + 8) : 38;

  const selectorWrap = document.getElementById('player-selector-dropdown-wrap');
  const selectorH = (selectorWrap && selectorWrap.offsetHeight > 0) ? (selectorWrap.offsetHeight + 8) : 46;

  // Отступы storm-modal-body (top: 8px, bottom: 14px) + буфер безопасности для теней/границ (14px)
  const verticalPaddingAndBuffer = 36;

  const totalNonPlayerH = headerH + quickBarH + fallbackH + selectorH + verticalPaddingAndBuffer;

  // Рассчитываем доступную высоту для видеоплеера
  const availablePlayerH = Math.max(200, Math.floor(vh - totalNonPlayerH));
  const availablePlayerW = Math.round(availablePlayerH * (16 / 9));

  // Высота постера и максимальная высота правой колонки
  const posterH = Math.max(120, Math.min(240, Math.round(vh * 0.23)));
  const sideColH = Math.max(240, Math.floor(vh - (headerH + 20)));

  modal.style.setProperty('--cinema-player-max-h', `${availablePlayerH}px`);
  modal.style.setProperty('--cinema-player-max-w', `${availablePlayerW}px`);
  modal.style.setProperty('--cinema-poster-max-h', `${posterH}px`);
  modal.style.setProperty('--cinema-side-max-h', `${sideColH}px`);
}

if (typeof window !== 'undefined') {
  let _resizeScaleRaf = null;
  window.addEventListener('resize', () => {
    if (_resizeScaleRaf) return;
    _resizeScaleRaf = requestAnimationFrame(() => {
      _resizeScaleRaf = null;
      const modal = document.getElementById('cinema-modal');
      if (modal && modal.classList.contains('is-open')) {
        adjustCinemaModalScale();
      }
    });
  }, { passive: true });
  window.addEventListener('orientationchange', () => {
    const modal = document.getElementById('cinema-modal');
    if (modal && modal.classList.contains('is-open')) {
      setTimeout(adjustCinemaModalScale, 80);
    }
  }, { passive: true });
}

// ============================================================================
// ОПТИМИЗАЦИЯ 2: HOVER INTENT PREFETCHING (220 ms) & INSTANT PLAYER OPEN
// ============================================================================
export const prefetchedItemDetailsCache = new Map();
export const inFlightItemDetailsPromises = new Map();
let liftPreconnectInjected = false;

function getPrefetchCacheLimit() {
  return isLowPowerAmbilightDevice() ? 6 : 15;
}

function setPrefetchedItemDetails(key, data) {
  if (!key || !data) return;
  if (prefetchedItemDetailsCache.has(key)) {
    prefetchedItemDetailsCache.delete(key);
  }
  const limit = getPrefetchCacheLimit();
  while (prefetchedItemDetailsCache.size >= limit) {
    const oldestKey = prefetchedItemDetailsCache.keys().next().value;
    if (oldestKey === undefined) break;
    prefetchedItemDetailsCache.delete(oldestKey);
  }
  prefetchedItemDetailsCache.set(key, { time: Date.now(), data });
}

if (typeof window !== 'undefined' && !window._stormPlayerMemoryTrimAttached) {
  window._stormPlayerMemoryTrimAttached = true;
  window.addEventListener('storm:memory-trim', () => {
    prefetchedItemDetailsCache.clear();
    inFlightItemDetailsPromises.clear();
  });
}

export function ensureLiftPreconnect() {
  if (liftPreconnectInjected || typeof document === 'undefined') return;
  liftPreconnectInjected = true;
  try {
    if (!document.querySelector('link[rel="preconnect"][href*="embed.liftw.ws"]')) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = 'https://embed.liftw.ws';
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function buildMediaItemUrl(mediaItem) {
  if (!mediaItem) return '';
  const cleanTitle = cleanVideoTitle(mediaItem.title || '');
  const mediaType = detectClientMediaType(mediaItem) || mediaItem.media_type || mediaItem.type || '';
  const fanfilmUrl = mediaItem.fanfilm_4k_url || (mediaItem.source === 'fanfilm4k' ? (mediaItem.link || mediaItem.url || '') : '');
  const yr = detectClientYear(mediaItem) || mediaItem.year || '';
  return `/api/media/item?id=${encodeURIComponent(mediaItem.id || '')}&source=${encodeURIComponent(mediaItem.source || '')}&url=${encodeURIComponent(mediaItem.link || '')}&title=${encodeURIComponent(cleanTitle)}&year=${encodeURIComponent(yr)}&poster=${encodeURIComponent(mediaItem.poster || '')}&media_type=${encodeURIComponent(mediaType)}&fanfilm_4k_url=${encodeURIComponent(fanfilmUrl)}&rutube_id=${encodeURIComponent(mediaItem.rutube_id || '')}&embed_url=${encodeURIComponent(mediaItem.embed_url || '')}`;
}

export async function prefetchMediaItemDetails(mediaItem) {
  if (!mediaItem || !mediaItem.id) return null;
  ensureLiftPreconnect();
  const itemUrl = buildMediaItemUrl(mediaItem);
  if (!itemUrl) return null;

  const cached = prefetchedItemDetailsCache.get(itemUrl);
  if (cached && (Date.now() - cached.time < 10 * 60 * 1000)) {
    prefetchedItemDetailsCache.delete(itemUrl);
    prefetchedItemDetailsCache.set(itemUrl, cached);
    return cached.data;
  }
  if (inFlightItemDetailsPromises.has(itemUrl)) {
    return inFlightItemDetailsPromises.get(itemUrl);
  }

  const p = (async () => {
    try {
      const headers = {};
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('storm_token') : null;
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(itemUrl, {
        headers,
        priority: 'low'
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data) {
        setPrefetchedItemDetails(itemUrl, data);
      }
      return data;
    } catch (_) {
      return null;
    } finally {
      inFlightItemDetailsPromises.delete(itemUrl);
    }
  })();

  inFlightItemDetailsPromises.set(itemUrl, p);
  return p;
}

if (typeof window !== 'undefined') {
  window.prefetchStormMediaItem = prefetchMediaItemDetails;
}

export async function openPlayerModal(mediaItem, options = {}) {
  const cleanTitle = cleanVideoTitle(mediaItem?.title || '');
  const detectedType = detectClientMediaType(mediaItem);
  let initialYr = detectClientYear(mediaItem) || mediaItem?.year || '';
  if (!initialYr) {
    const ym = String(mediaItem?.title || '').match(/\b(19\d\d|20\d\d)\b/);
    if (ym && parseInt(ym[1], 10) >= 1950 && parseInt(ym[1], 10) <= 2030 && ym[1] !== '2049') {
      initialYr = ym[1];
    } else if (mediaItem?.release_date) {
      const rm = String(mediaItem.release_date).match(/\b(19\d\d|20\d\d)\b/);
      if (rm) initialYr = rm[1];
    }
  }
  currentMedia = { ...mediaItem, title: cleanTitle, media_type: detectedType || mediaItem?.media_type || 'movie', year: initialYr || mediaItem?.year || '' };
  activeLiftStreamMeta = null;
  renderCamQualityInfoBanner(false);
  try {
    sessionStorage.setItem('storm_active_cinema_media', JSON.stringify(currentMedia));
    if (isWatchHistoryEnabled() && typeof window.recordStormWatchHistoryItem === 'function') {
      window.recordStormWatchHistoryItem(currentMedia);
    }
  } catch (e) { /* storm-monolith handled */ void e; }
  try {
    const activeWtRoom = typeof getActiveRoom === 'function' ? getActiveRoom() : null;
    if (!options?.fromWatchRoom && activeWtRoom && typeof isUserHost === 'function' && isUserHost() && typeof broadcastMediaChange === 'function') {
      const roomMediaId = String(activeWtRoom.media?.id || activeWtRoom.mediaId || '');
      if (currentMedia?.id && String(currentMedia.id) !== roomMediaId) {
        broadcastMediaChange(currentMedia);
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  quickBarSeriesData = null;
  quickBarActiveTranslationId = null;
  lastUserSeasonSelectAt = 0;
  quickBarInitSeq++;
  seriesRenderSeq++;
  activeIframeIsLift = false;
  currentEpisodes = [];
  currentEpisodeIndex = 1;
  failedSourcesSession.clear();
  triedSourcesForCurrentMedia.clear();
  activeWorkingSourceMap = new Map();
  lastAutoSwitchMessageAt = 0;
  const openSessionToken = ++mediaOpenSequence;
  currentMediaSessionToken = openSessionToken;
  clearFranchiseOrderSection();
  toggleInPlayerEpisodesSheet(null, false);

  const modal = document.getElementById('cinema-modal');
  if (!modal) return;

  // Закрываем мобильное меню и очищаем всплывающие подсказки
  const drawer = document.getElementById('mobile-drawer-backdrop');
  if (drawer) drawer.classList.remove('is-open');
  document.body.classList.remove('quick-dropdown-active', 'player-dropdown-active');
  document.querySelectorAll('.media-hover-preview-popup').forEach(p => p.remove());
  // Проверяем ночной просмотр (между 02:00 и 05:00)
  const currentHour = new Date().getHours();
  if (currentHour >= 2 && currentHour < 5) {
    trackClientAction('night_watch');
  }

  // Сброс состояния плеера
  const iframeContainer = document.getElementById('cinema-player-wrapper');
  iframeContainer.innerHTML = '<div style="display:flex;height:100%;align-items:center;justify-content:center;color:var(--text-muted);gap:10px;"><div class="storm-spinner"></div><span>Загрузка видеоплеера...</span></div>';

  const castCarouselEl = document.getElementById('cinema-cast-and-crew-container');
  if (castCarouselEl) {
    castCarouselEl.style.display = 'none';
    castCarouselEl.innerHTML = '';
  }
  document.getElementById('cinema-modal-title').textContent = cleanTitle;
  document.getElementById('cinema-modal-year').textContent = mediaItem.year || '';
  document.getElementById('cinema-modal-desc').textContent = mediaItem.description || '';

  // Восстанавливаем сохраненный прогресс просмотра
  const savedPercent = mediaItem.progress_percent || 0;
  currentProgressPercent = savedPercent;
  const progressSlider = document.getElementById('player-progress-slider');
  const progressLabel = document.getElementById('player-progress-label');
  if (progressSlider) progressSlider.value = savedPercent;
  if (progressLabel) progressLabel.textContent = `${savedPercent}%`;

  initProgressSlider();
  initFullscreenControls();
  initMobilePlayerControls();

  // Определяем сохраненную точку остановки (сезон, серия, точное время) и показываем интерактивную подсказку «Продолжить?»
  const initialResumeState = resolveMediaResumeState(currentMedia, null, options);
  if (initialResumeState) {
    activeResumePromptState = initialResumeState;
    isResumePromptPending = true;
    renderResumePromptBanner(initialResumeState);
    if (!options.initialSeason && initialResumeState.season) options.initialSeason = initialResumeState.season;
    if (!options.initialEpisode && initialResumeState.episode) options.initialEpisode = initialResumeState.episode;
  } else {
    activeResumePromptState = null;
    isResumePromptPending = false;
    hideResumePromptBanner();
    if (!options.initialSeason || !options.initialEpisode) {
      const resumeInfo = resolveLastUnfinishedEpisode(mediaItem);
      if (resumeInfo) {
        if (!options.initialSeason && resumeInfo.season) options.initialSeason = resumeInfo.season;
        if (!options.initialEpisode && resumeInfo.episode) options.initialEpisode = resumeInfo.episode;
      }
    }
  }

  const wasAlreadyOpen = modal.classList.contains('is-open') || document.body.classList.contains('cinema-open');

  // Открываем модальное окно
  modal.classList.add('is-open');
  document.body.classList.add('cinema-open');
  syncAndroidMediaSession(null, false);

  // Обновляем URL и стек истории браузера (pushState при открытии, чтобы кнопка «Назад» закрывала плеер, а не сайт)
  updatePlayerUrl(mediaItem, options.initialSeason, options.initialEpisode, null, { isOpeningModal: !wasAlreadyOpen });

  if (typeof window.updateTvHudContext === 'function') {
    window.updateTvHudContext('player');
  }

  // Инициализируем универсальную панель серий для сериалов сразу
  if (checkIfMediaIsSeries(currentMedia)) {
    initUniversalSeriesQuickBar(options.initialSeason || 1, options.initialEpisode || 1);
  } else {
    quickBarSeriesData = null;
    const quickBar = document.getElementById('player-series-quick-bar');
    if (quickBar) quickBar.style.display = 'none';
    modal.classList.remove('has-series-bar');
    // Для фильмов запускаем трекер просмотра сразу (работает для HTML5 Video и Iframe)
    startInvisibleEpisodeWatchTracker(currentMedia, 1, 1);
  }

  // Мгновенный сброс скролла на 0, чтобы плеер открывался на весь экран сверху без необходимости пролистывать
  const resetCinemaScroll = () => {
    modal.scrollTop = 0;
    const dialog = modal.querySelector('.cinema-modal-dialog');
    if (dialog) dialog.scrollTop = 0;
    const modalBody = modal.querySelector('.storm-modal-body');
    if (modalBody) modalBody.scrollTop = 0;
    window.scrollTo(0, 0);
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  };
  resetCinemaScroll();
  requestAnimationFrame(resetCinemaScroll);
  setTimeout(resetCinemaScroll, 50);
  setTimeout(resetCinemaScroll, 200);

  // Автомасштабирование плеера под точные размеры окна
  adjustCinemaModalScale();
  requestAnimationFrame(adjustCinemaModalScale);
  setTimeout(adjustCinemaModalScale, 60);
  setTimeout(adjustCinemaModalScale, 220);
  setTimeout(adjustCinemaModalScale, 500);

  applyAmbientBackdropGlow(mediaItem);

  // Немедленно инициализируем селекторы и кнопки, чтобы они были интерактивны СРАЗУ
  const cachedStatus = mediaItem.user_status || localStorage.getItem(`storm_status_${mediaItem.id}`) || null;
  renderDetailedMediaInfo(currentMedia);
  renderStatusButtons(cachedStatus);
  renderCustomListsSelector();
  renderPlayerUtilityButtons();
  renderFranchiseOrder(mediaItem);

  // Инициализируем плавающую кнопку аварийного переключения
  const fallbackBtn = document.getElementById('player-fallback-btn');
  if (fallbackBtn) {
    fallbackBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const preferredNextId = fallbackBtn.dataset.nextPlayerId || '';
      switchToNextSource(true, { bypassCooldown: true, preferredNextId, reason: 'USER_FALLBACK_BTN' });
    };
  }

  // ГАРАНТИЯ ИСТОЧНИКОВ: Создаем полный универсальный набор онлайн-плееров сразу!
  // Никакой источник никогда не пропадает, даже при задержке сети или таймауте
    const fallbackSuite = deduplicatePlayerSources(buildUniversalPlayerSuite(currentMedia, cleanTitle));
    currentPlayers = [...fallbackSuite];
  renderPlayerSources(currentPlayers);

  // Определяем стартовый рекомендуемый плеер с учетом типа контента (Аниме: AniXart #1; Фильмы/Сериалы: Lift 4K #1)
  const isDomestic = isDomesticContent(mediaItem, cleanTitle);
  const isAnimeInitial = isAnimeMediaItem(currentMedia);
  const initialChoice = pickBestInitialPlayer(currentPlayers, currentMedia, options);

  currentActivePlayer = initialChoice || {
    badge: (mediaItem.source || 'ПЛЕЕР').toUpperCase(),
    name: `${cleanTitle || 'Основной поток'} (${getSourceName(mediaItem)})`,
    quality: '1080p FHD',
    status: 'working',
    status_label: 'Онлайн'
  };
  updatePlayerTriggerInfo(currentActivePlayer);
  requestScreenWakeLock();

  let initialStartedPlayerId = null;
  let initialStartedPlayerUrl = null;
  const isInitialItemUpcoming = !isMediaItemGenuinelyReleased(currentMedia) && Boolean(mediaItem.is_upcoming || mediaItem.status === 'Анонс' || mediaItem.quality === 'Ожидается' || String(mediaItem.id || '').startsWith('tmdb_up_'));
  if (!isInitialItemUpcoming && initialChoice && initialChoice.url && mediaItem.source !== 'anilibria' && mediaItem.source !== 'anixart') {
    initialStartedPlayerId = initialChoice.id;
    initialStartedPlayerUrl = initialChoice.url;
    selectPlayer(initialChoice);
  }

  // Параллельный pre-flight запрос рабочих источников (таймаут <= 1600ms, не блокирует UI)
  const preflightWorkingPromise = resolveWorkingSourcesPreflight(currentMedia, cleanTitle);

  try {
    // Получаем детальные данные с сервера с быстрым таймаутом 4500мс
    const controller = new AbortController();
    const fetchTimeout = setTimeout(() => controller.abort(), 4500);

    const mediaType = detectClientMediaType(mediaItem) || mediaItem.media_type || mediaItem.type || '';
    const fanfilmUrl = mediaItem.fanfilm_4k_url || (mediaItem.source === 'fanfilm4k' ? (mediaItem.link || mediaItem.url || '') : '');
    const itemUrl = `/api/media/item?id=${encodeURIComponent(mediaItem.id)}&source=${mediaItem.source}&url=${encodeURIComponent(mediaItem.link || '')}&title=${encodeURIComponent(cleanTitle)}&year=${encodeURIComponent(currentMedia?.year || detectClientYear(mediaItem) || mediaItem.year || '')}&poster=${encodeURIComponent(mediaItem.poster || '')}&media_type=${encodeURIComponent(mediaType)}&fanfilm_4k_url=${encodeURIComponent(fanfilmUrl)}&rutube_id=${encodeURIComponent(mediaItem.rutube_id || '')}&embed_url=${encodeURIComponent(mediaItem.embed_url || '')}`;
    
    let details = null;
    const prefetched = prefetchedItemDetailsCache.get(itemUrl);
    if (prefetched && (Date.now() - prefetched.time < 10 * 60 * 1000) && prefetched.data) {
      prefetchedItemDetailsCache.delete(itemUrl);
      prefetchedItemDetailsCache.set(itemUrl, prefetched);
      details = typeof structuredClone === 'function' ? structuredClone(prefetched.data) : JSON.parse(JSON.stringify(prefetched.data));
    } else if (inFlightItemDetailsPromises.has(itemUrl)) {
      try {
        const inFlightData = await inFlightItemDetailsPromises.get(itemUrl);
        if (inFlightData) {
          details = typeof structuredClone === 'function' ? structuredClone(inFlightData) : JSON.parse(JSON.stringify(inFlightData));
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    if (!details) {
      try {
        const headers = {};
        const token = localStorage.getItem('storm_token');
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(itemUrl, { headers, signal: controller.signal });
        clearTimeout(fetchTimeout);
        if (res.ok) {
          details = await res.json();
          if (details) {
            setPrefetchedItemDetails(itemUrl, details);
          }
        }
      } catch {
        clearTimeout(fetchTimeout);
      }
    } else {
      clearTimeout(fetchTimeout);
    }

    const preflightSources = await preflightWorkingPromise;
    if (currentMediaSessionToken !== openSessionToken) return;

    if (!details) {
      details = {
        ...mediaItem,
        players: fallbackSuite
      };
    }

    currentMedia = { ...mediaItem, ...details, title: cleanVideoTitle(details?.title || mediaItem?.title || '') };
    const preResolvedStatus = details?.user_bookmark?.status || currentMedia.user_status || cachedStatus || resolveMediaUserStatus(currentMedia) || null;
    if (preResolvedStatus) {
      currentMedia.user_status = preResolvedStatus;
      localStorage.setItem(`storm_status_${mediaItem.id}`, preResolvedStatus);
    }
    ensureCompletedSeriesEpisodesHydrated(currentMedia);
    const enrichedResumeState = resolveMediaResumeState(currentMedia, details, options);
    if (enrichedResumeState) {
      activeResumePromptState = enrichedResumeState;
      isResumePromptPending = true;
      renderResumePromptBanner(enrichedResumeState);
      options.initialSeason = enrichedResumeState.season;
      options.initialEpisode = enrichedResumeState.episode;
    } else {
      activeResumePromptState = null;
      isResumePromptPending = false;
      hideResumePromptBanner();
      const urlHasExplicitSeason = new URLSearchParams(window.location.search).has('season');
      if (!urlHasExplicitSeason) {
        const seriesState = analyzeSeriesWatchState(currentMedia, details);
        if (seriesState && seriesState.allAvailableWatched) {
          options.initialSeason = seriesState.lastWatchedSeason || 1;
          options.initialEpisode = seriesState.lastWatchedEpisode || 1;
        }
      }
    }
    const modalTitleEl = document.getElementById('cinema-modal-title');
    if (modalTitleEl && currentMedia.title) {
      modalTitleEl.textContent = currentMedia.title;
    }
    const inplayerNameEl = document.getElementById('inplayer-series-name');
    if (inplayerNameEl && currentMedia.title) {
      inplayerNameEl.textContent = currentMedia.title;
    }
    try {
      const urlObj = new URL(window.location.href);
      if (urlObj.searchParams.has('media') && currentMedia.title) {
        urlObj.searchParams.set('title', currentMedia.title);
        window.history.replaceState(window.history.state, '', urlObj.pathname + urlObj.search);
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    try {
      sessionStorage.setItem('storm_active_cinema_media', JSON.stringify(currentMedia));
    } catch (e) { /* storm-monolith handled */ void e; }

    // Инициализируем универсальную панель серий с обновленными метаданными
    if (checkIfMediaIsSeries(currentMedia)) {
      initUniversalSeriesQuickBar(options.initialSeason || 1, options.initialEpisode || 1);
    } else {
      quickBarSeriesData = null;
      const quickBar = document.getElementById('player-series-quick-bar');
      if (quickBar) quickBar.style.display = 'none';
      if (modal) modal.classList.remove('has-series-bar');
      updateInPlayerEpisodeInfo();
    }

    // ОБЪЕДИНЕНИЕ СЕРВЕРНЫХ И УНИВЕРСАЛЬНЫХ ПЛЕЕРОВ:
    // Для отечественного контента жестко фильтруем LostFilm и RHS, а для FanFilm4K запрещаем raw do=search
    const mergedPlayers = [];
    const isDetailsStrictlyUpcoming = !isMediaItemGenuinelyReleased(currentMedia) && Boolean((details.is_upcoming || details.status === 'Анонс') && (!Array.isArray(details.players) || details.players.length === 0));
    if (Array.isArray(details.players) && details.players.length > 0) {
      details.players.forEach(dp => {
        if (!dp || !dp.url) return;
        if (isDomestic && (dp.id === 'lostfilm_player' || dp.id === 'rhs_player')) return;
        if (normalizeSourcePriorityKey(dp.id) === 'fanfilm4k_uhd' && !isDirectFanFilmUrl(dp.url)) return;
        mergedPlayers.push(dp);
      });
    }
    if (!isDetailsStrictlyUpcoming) {
      const enrichedFallbackSuite = buildUniversalPlayerSuite(currentMedia, currentMedia.title);
      enrichedFallbackSuite.forEach(fp => {
        if (!fp || !fp.url) return;
        if (isDomestic && (fp.id === 'lostfilm_player' || fp.id === 'rhs_player')) return;
        mergedPlayers.push(fp);
      });
    }

    currentPlayers = deduplicatePlayerSources(applyPreflightWorkingSources(deduplicatePlayerSources(mergedPlayers), preflightSources, currentMedia));

    // Обновляем описание и рендерим галерею кадров / скриншотов
    if (details.description) {
      document.getElementById('cinema-modal-desc').textContent = details.description;
    }
    renderScreenshotsGallery(mediaItem, details);

    // Отображаем подробную информацию в боковой колонке (даты, рейтинги, режиссеры, актеры)
    renderDetailedMediaInfo(currentMedia);
    try {
      const genresArr = Array.isArray(currentMedia.genres) ? currentMedia.genres : [];
      genresArr.forEach(g => {
        const gName = typeof g === 'string' ? g : (g?.name || '');
        if (gName) trackClientAction('watch_genre', { genre: gName });
      });
      if (currentMedia.source === 'anilibria') {
        trackClientAction('anime_anilibria');
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    // Порядок просмотра и хронология франшизы (фильмы, сериалы, аниме)
    renderFranchiseOrder(currentMedia);

    const isAnimeResolved = isAnimeInitial || isAnimeMediaItem(currentMedia);
    const hasNativeAnixartVoiceovers = Array.isArray(details.voiceovers) && details.voiceovers.length > 0;
    const hasNativeAniLibriaEpisodes = Array.isArray(details.episodes) && details.episodes.length > 0 && details.episodes.some(ep => ep && (ep.hls_1080 || ep.hls_720 || ep.hls_480));

    // Отображаем селектор сезонов и серий для сериалов (для нативного AniXart/AniLibria настраивается ниже)
    if (!hasNativeAnixartVoiceovers && !hasNativeAniLibriaEpisodes) {
      renderSeriesSeasons(currentMedia, options.initialSeason, options.initialEpisode);
    }

    renderPlayerSources(currentPlayers);
    const effectiveStatus = details?.user_bookmark?.status || currentMedia.user_status || cachedStatus || resolveMediaUserStatus(currentMedia) || null;
    if (effectiveStatus) {
      currentMedia.user_status = effectiveStatus;
      localStorage.setItem(`storm_status_${mediaItem.id}`, effectiveStatus);
    }
    if (checkIfMediaIsSeries(currentMedia)) {
      ensureCompletedSeriesEpisodesHydrated(currentMedia);
      renderQuickBarDropdowns();
    }
    renderStatusButtons(effectiveStatus);
    renderCustomListsSelector();
    renderPlayerUtilityButtons();

    // Загружаем таймкоды пропуска заставок
    loadSkipTimes(mediaItem.id, 1);

    // Для ЛЮБОГО аниме (tmdb, shikimori, lift, fanfilm, anilibria, anixart) приоритезируем AniXart -> AniLibria -> YummyAnime -> AnimeVost -> Kodik
    if (isAnimeResolved && hasNativeAnixartVoiceovers) {
      renderAnixartControls(details, options);
      hydrateFastAnimeSources(currentMedia, openSessionToken, options, { skipAnixart: true });
    } else if (isAnimeResolved && hasNativeAniLibriaEpisodes) {
      renderAniLibriaControls(details, options);
      hydrateFastAnimeSources(currentMedia, openSessionToken, options, { skipAnixart: false });
    } else if (mediaItem.source === 'anixart') {
      renderAnixartControls(details, options);
      hydrateFastAnimeSources(currentMedia, openSessionToken, options, { skipAnixart: true });
    } else {
      const anixartCtrls = document.getElementById('anixart-controls-container');
      if (anixartCtrls) anixartCtrls.style.display = 'none';
      if (currentPlayers.length > 0) {
        const detectedUpcoming = !isMediaItemGenuinelyReleased(currentMedia) && (
          typeof window.isUpcomingMediaItem === 'function'
            ? window.isUpcomingMediaItem(currentMedia)
            : Boolean(currentMedia?.is_upcoming)
        );
        currentMedia.is_upcoming = detectedUpcoming;
        if (detectedUpcoming) {
          currentMedia.is4K = false;
          currentMedia.quality = 'ОЖИДАЕТСЯ';
        }
        const defaultPlayer = pickBestInitialPlayer(currentPlayers, currentMedia, options);

        // Для любого аниме из tmdb/shikimori/lift/fanfilm/anilibria подгружаем AniXart, YummyAnime и AnimeVost в фоне
        if (isAnimeResolved) {
          hydrateFastAnimeSources(currentMedia, openSessionToken, options, { skipAnixart: false });
        }

        // P0-709: Авто-апгрейд с CAM/TS на подтвержденный цифровой HD/4K источник и честный баннер если все источники CAM/TS
        const activeMatchedInPreflight = currentActivePlayer
          ? currentPlayers.find(p => p && p.id === currentActivePlayer.id)
          : null;
        if (activeMatchedInPreflight && currentActivePlayer) {
          Object.assign(currentActivePlayer, activeMatchedInPreflight);
        }
        const activeIsCam = Boolean(
          currentActivePlayer?.is_cam_or_ts ||
          currentActivePlayer?.quality_tier === 'cam_ts' ||
          isCamOrTsClient(currentActivePlayer?.quality_badge || currentActivePlayer?.quality || '')
        );
        const verifiedDigitalSources = currentPlayers.filter(p => (
          p &&
          p.url &&
          p.id !== 'webtorrent' &&
          !p.is_trailer &&
          p.status !== 'broken' &&
          !p.precheck_unavailable &&
          !p.is_cam_or_ts &&
          p.quality_tier !== 'cam_ts' &&
          !isCamOrTsClient(p.quality_badge || p.quality || '') &&
          (p.verified_working || p.is_verified_4k || ['4k_uhd', '2k_qhd', '1080p_fhd', '720p_hd'].includes(p.quality_tier) || (typeof p.score === 'number' && p.score >= 700))
        ));
        const availableNonTorrentSources = currentPlayers.filter(p => p && p.url && p.id !== 'webtorrent' && !p.is_trailer && p.status !== 'broken' && !p.precheck_unavailable);
        const allSourcesCam = availableNonTorrentSources.length > 0 && availableNonTorrentSources.every(p => (
          p.is_cam_or_ts || p.quality_tier === 'cam_ts' || isCamOrTsClient(p.quality_badge || p.quality || '')
        ));

        const patchUrlSeasonEp = (rawUrl) => {
          if (!rawUrl || typeof rawUrl !== 'string' || !lastUserSeasonSelectAt || !quickBarActiveSeason) return rawUrl;
          let patched = rawUrl;
          const sVal = String(quickBarActiveSeason);
          const eVal = String(quickBarActiveEpisode || 1);
          if (/([?&])season=\d+/i.test(patched)) patched = patched.replace(/([?&])season=\d+/gi, `$1season=${sVal}`);
          else if (patched.includes('/api/player/')) patched += (patched.includes('?') ? '&' : '?') + `season=${sVal}`;
          if (/([?&])episode=\d+/i.test(patched)) patched = patched.replace(/([?&])episode=\d+/gi, `$1episode=${eVal}`);
          else if (patched.includes('/api/player/')) patched += (patched.includes('?') ? '&' : '?') + `episode=${eVal}`;
          return patched;
        };

        if (activeIsCam && verifiedDigitalSources.length > 0 && (Date.now() - lastUserManualSelectionTime > 10000)) {
          const upgradedSource = verifiedDigitalSources[0];
          if (lastUserSeasonSelectAt > 0 && upgradedSource.url) upgradedSource.url = patchUrlSeasonEp(upgradedSource.url);
          selectPlayer(upgradedSource, false);
          renderCamQualityInfoBanner(false);
          showToast(`Найден цифровой источник (${upgradedSource.quality_badge || upgradedSource.quality || 'HD'}): ${upgradedSource.name}`, 'success');
        } else if (defaultPlayer && (Date.now() - lastUserManualSelectionTime >= 15000) && (!initialStartedPlayerId || defaultPlayer.id !== initialStartedPlayerId || defaultPlayer.url !== initialStartedPlayerUrl)) {
          if (lastUserSeasonSelectAt > 0 && defaultPlayer.url) defaultPlayer.url = patchUrlSeasonEp(defaultPlayer.url);
          selectPlayer(defaultPlayer);
          renderCamQualityInfoBanner(Boolean(allSourcesCam || defaultPlayer.is_cam_or_ts || defaultPlayer.quality_tier === 'cam_ts'));
        } else {
          syncPlayerStatusIndicators({ state: currentActivePlayer?.is_upcoming ? 'upcoming' : 'playing', player: currentActivePlayer });
          renderCamQualityInfoBanner(Boolean(allSourcesCam || activeIsCam));
        }
      } else {
        const isUpcomingMedia = !isMediaItemGenuinelyReleased(currentMedia) && Boolean(
          currentMedia.is_upcoming ||
          String(currentMedia.id || '').startsWith('tmdb_up_') ||
          (currentMedia.status && ['planned', 'in production', 'post production', 'rumored', 'upcoming'].includes(String(currentMedia.status).toLowerCase()))
        );
        selectPlayer({
          is_upcoming: isUpcomingMedia,
          upcoming_notice: isUpcomingMedia
            ? `Официальная премьера «${cleanVideoTitle(currentMedia?.title || 'Фильм')}» ожидается в ${currentMedia?.year || 'скоро'} году. Цифровой релиз и 4K стримы появятся сразу после выхода в прокат.`
            : `Стриминговые потоки для «${cleanVideoTitle(currentMedia?.title || 'Фильм')}» обновляются. Вы можете запустить просмотр через P2P WebTorrent.`
        });
      }
    }

    // Рендерим секцию «В ролях и создатели» в стиле Luno (горизонтальная карусель, фото w500, роли)
    renderCastAndCrewCarousel(currentMedia);

    // Рендерим секцию рецензий со спойлер-блоками и WYSIWYG
    const reviewsContainer = document.getElementById('cinema-reviews-container');
    if (reviewsContainer) {
      renderReviewsSection(reviewsContainer, currentMedia);
    }

    // Инициализация мобильных жестов сенсорного экрана (двойной тап перемотки, свайпы)
    const playerWrapper = document.getElementById('cinema-player-wrapper');
    if (playerWrapper) {
      initPlayerTouchGestures(playerWrapper);
    }
  } catch (err) {
    console.error('Ошибка модального окна плеера:', err);
    if (currentPlayers.length > 0) {
      selectPlayer(currentPlayers[0]);
    } else {
      iframeContainer.innerHTML = '<div style="display:flex;height:100%;align-items:center;justify-content:center;color:var(--text-muted);font-weight:600;">Плеер временно недоступен для данного релиза</div>';
    }
  }
}

export function closePlayerModal(options = {}) {
  const fromPopState = Boolean(options && options.fromPopState);
  clearFranchiseOrderSection();
  const modal = document.getElementById('cinema-modal');
  if (modal) {
    const wasOpen = modal.classList.contains('is-open') || document.body.classList.contains('cinema-open');
    if (!wasOpen && !hasCinemaHistoryEntry && !fromPopState) {
      if (window.location.search.includes('media=')) {
        clearPlayerUrl();
      }
      return;
    }

    if (typeof _activeHlsTeardown === 'function') {
      try { _activeHlsTeardown(); } catch (_) { /* storm-monolith handled */ void _; }
      _activeHlsTeardown = null;
    }
    if (window._stormHls) {
      try { window._stormHls.destroy(); } catch (_) { /* storm-monolith handled */ void _; }
      window._stormHls = null;
    }
    iframePlaybackState = 'unknown';
    lastIframeProgressTime = -1;

    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
    modal.classList.remove('is-open', 'is-fullscreen', 'is-mini-pip', 'is-focus-mode', 'has-series-bar');
    document.documentElement.classList.remove('cinema-focus-active');
    document.body.classList.remove('cinema-focus-active', 'cinema-open');
    if (typeof window.updateTvHudContext === 'function') {
      window.updateTvHudContext();
    }
    const fBtn = document.getElementById('inplayer-focus-btn');
    if (fBtn) fBtn.classList.remove('active');
    if (typeof detachPlayerFromRoom === 'function') {
      detachPlayerFromRoom();
    }
    activeLiftStreamMeta = null;
    renderCamQualityInfoBanner(false);
    stopAmbilight();
    stopActiveJogTracking();
    teardownActiveRuTubeShield();
    if (typeof teardownProMediaEngine === 'function') {
      try { teardownProMediaEngine(); } catch (err) { void err; }
    }
    resetNativeAutoFrameRate();
    syncAndroidMediaSession(null, false);
    releaseScreenWakeLock();

    if (fromPopState) {
      hasCinemaHistoryEntry = false;
      clearPlayerUrl();
    } else if (hasCinemaHistoryEntry && window.history.state && window.history.state.stormModal === 'cinema') {
      hasCinemaHistoryEntry = false;
      isClosingCinemaViaHistoryBack = true;
      try {
        window.history.back();
      } catch (_) {
        isClosingCinemaViaHistoryBack = false;
        clearPlayerUrl();
      }
      setTimeout(() => {
        if (isClosingCinemaViaHistoryBack) {
          isClosingCinemaViaHistoryBack = false;
        }
        if (window.location.search.includes('media=')) {
          clearPlayerUrl();
        }
      }, 180);
    } else {
      hasCinemaHistoryEntry = false;
      clearPlayerUrl();
    }
    try {
      sessionStorage.removeItem('storm_active_cinema_media');
    } catch (e) { /* storm-monolith handled */ void e; }
    dismissUpNextCountdownCard(false);
    if (statsForNerdsInterval) {
      clearInterval(statsForNerdsInterval);
      statsForNerdsInterval = null;
    }
    isStatsForNerdsVisible = false;
    const statsOverlay = document.getElementById('storm-nerd-stats-overlay');
    if (statsOverlay) statsOverlay.remove();

    // Сброс мобильных состояний (блокировка экрана, соотношение сторон, PiP, панели)
    modal.classList.remove('cinema-controls-collapsed', 'landscape-controls-open');
    const controlsToggleBtn = document.getElementById('cinema-landscape-controls-toggle');
    if (controlsToggleBtn) {
      controlsToggleBtn.classList.remove('active');
      controlsToggleBtn.setAttribute('aria-expanded', 'false');
    }
    const lockOverlay = document.getElementById('player-screen-locked-overlay');
    if (lockOverlay) lockOverlay.style.display = 'none';
    const lockBtn = document.getElementById('player-screen-lock-btn');
    if (lockBtn) {
      lockBtn.classList.remove('active');
      lockBtn.innerHTML = LOCK_OPEN_SVG;
      setStormButtonTooltip(lockBtn, 'Блокировка экрана от случайных нажатий');
    }
    const pipBtn = document.getElementById('player-pip-btn');
    if (pipBtn) {
      pipBtn.classList.remove('active');
      setStormButtonTooltip(pipBtn, 'Картинка в картинке (PiP)');
    }
    currentAspectRatioMode = '16:9';
    const aspectBtn = document.getElementById('player-aspect-btn');
    if (aspectBtn) {
      aspectBtn.classList.remove('active');
      setStormButtonTooltip(aspectBtn, getAspectRatioTooltip('16:9'));
    }
    const playerContainer = document.getElementById('cinema-player-container');
    if (playerContainer) playerContainer.classList.remove('aspect-fit', 'aspect-fill', 'aspect-original');

    const jogWidget = document.getElementById('inplayer-jog-dial-widget');
    if (jogWidget) jogWidget.style.display = 'none';
    const jogBtn = document.getElementById('inplayer-jog-btn');
    if (jogBtn) jogBtn.classList.remove('active');
    isPlayerScreenLocked = false;

    saveMediaResumeSnapshot({ forceSync: true });
    hideResumePromptBanner();
    try {
      window.dispatchEvent(new CustomEvent('storm:dynamic-state-sync'));
      window.dispatchEvent(new CustomEvent('storm:continue-watching-updated'));
    } catch (_) { /* storm-monolith handled */ void _; }
    isResumePromptPending = false;
    activeResumePromptState = null;
    pendingResumeSeekSeconds = 0;
    if (pendingResumeSeekTimer) {
      clearInterval(pendingResumeSeekTimer);
      pendingResumeSeekTimer = null;
    }

    stopInvisibleEpisodeWatchTracker();

    if (iframeWatchInterval) {
      clearInterval(iframeWatchInterval);
      iframeWatchInterval = null;
    }
    currentWatchTimeSeconds = 0;

    const iframeContainer = document.getElementById('cinema-player-wrapper');
    if (iframeContainer) iframeContainer.innerHTML = '';

    const quickBar = document.getElementById('player-series-quick-bar');
    if (quickBar) quickBar.style.display = 'none';

    const studioBackdrop = document.getElementById('player-studio-modal-backdrop');
    if (studioBackdrop) studioBackdrop.style.display = 'none';

    quickBarSeriesData = null;
    currentEpisodes = [];
    currentEpisodeIndex = 1;
    clearFranchiseOrderSection();
    toggleInPlayerEpisodesSheet(null, false);

    document.body.classList.remove('player-dropdown-active', 'quick-dropdown-active');

    if (torrentClient) {
      try {
        torrentClient.destroy();
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      torrentClient = null;
    }

    const personModal = document.getElementById('person-modal');
    if (personModal) personModal.classList.remove('is-open');

    const cvPanel = document.getElementById('storm-cleanview-panel');
    if (cvPanel) cvPanel.classList.remove('is-open');
  }
}

function renderPlayerSources(players) {
  const dropdown = document.getElementById('player-source-dropdown');
  const trigger = document.getElementById('player-source-trigger');
  const menu = document.getElementById('player-source-menu');
  const list = document.getElementById('player-source-list');
  const curBadge = document.getElementById('player-current-badge');
  const curName = document.getElementById('player-current-name');
  const curQuality = document.getElementById('player-current-quality');
  const curStatus = document.getElementById('player-current-status');

  if (!dropdown || !list) return;

  let validPlayers = (players || []).filter(p => {
    if (!p || !p.url) return false;
    if (p.url.includes('kinobox.tv') || p.url.includes('delivembd.ws')) return false;
    if (p.is_trailer || p.id === 'official_trailer' || p.id === 'official_trailer_fallback') return false;
    if (/трейлер|тизер|trailer|teaser/i.test(p.name || '') || /трейлер|тизер|trailer|teaser/i.test(p.badge || '')) return false;
    return true;
  });

  // Привязываем кнопку «Скачать 4K / FHD» в панели под плеером
  const underPlayerDlBtn = document.getElementById('under-player-lift-download-btn');
  if (underPlayerDlBtn) {
    underPlayerDlBtn.onclick = (e) => {
      e.stopPropagation();
      openLiftDownloadModal();
    };
  }

  // Умный приоритет источников по типу контента (Аниме: AniXart #1; Фильмы/Сериалы: Lift 4K #1) + Pre-flight буст
  const isWorking = p => p && p.status !== 'broken' && !p.status_label?.includes('Недоступен');
  validPlayers = validPlayers.filter(p => !(normalizeSourcePriorityKey(p.id) === 'fanfilm4k_uhd' && !isDirectFanFilmUrl(p.url)));
  // Скрываем пустые/нерабочие Kinobox-заглушки, если есть хотя бы один живой источник
  const hasHealthyNonStub = validPlayers.some(p => (
    p && !p.precheck_unavailable && !p.empty_stub && p.status !== 'broken' && !p.isUnavailable && p.id !== 'webtorrent'
  ));
  if (hasHealthyNonStub) {
    validPlayers = validPlayers.filter(p => {
      const isKinoboxStub = typeof p.url === 'string' && p.url.includes('/api/player/kinobox-embed');
      if (!isKinoboxStub) return true;
      return !(p.precheck_unavailable || p.empty_stub || p.status === 'broken' || p.isUnavailable);
    });
  }
  validPlayers = deduplicatePlayerSources(validPlayers);
  validPlayers = sortPlayersByContentPriority(validPlayers, currentMedia);

  if (validPlayers.length === 0 && !currentMedia?.is_upcoming) {
    const suite = buildUniversalPlayerSuite(currentMedia, currentMedia?.title || '');
    validPlayers = suite.filter(p => p && p.url && !p.is_trailer);
  }

  currentPlayers = validPlayers;

  if (validPlayers.length === 0) {
    if (curName) curName.textContent = 'Премьера ожидается';
    if (curBadge) curBadge.textContent = 'РЕЛИЗ';
    if (curQuality) curQuality.textContent = '-';
    if (curStatus) curStatus.innerHTML = renderPlayerStatusBadgeHtml('Скоро', 'warn');
    list.innerHTML = '<div style="padding: 12px; color: var(--text-muted); font-size: 13px; text-align: center;">Цифровой релиз фильма еще не состоялся</div>';
    return;
  }

  // Заполняем выпадающий список стилизованными элементами
  const recommendedPlayer = validPlayers.find(p => p.is_recommended && isWorking(p)) || validPlayers.find(isWorking) || validPlayers[0];
  const defaultPlayer = currentActivePlayer ? (validPlayers.find(p => p.id === currentActivePlayer.id) || recommendedPlayer) : recommendedPlayer;

  const deviceProfile = getStormNativeDeviceProfile();
  const blockDolbyVision = deviceProfile?.video?.dolbyVision === false;

  list.innerHTML = validPlayers.map((p, idx) => {
    const isAct = defaultPlayer ? defaultPlayer.id === p.id : idx === 0;
    const isDown = p.status === 'broken' || Boolean(p.isUnavailable) || String(p.status_label || '').toLowerCase().includes('недоступен');
    const isDvIncompatible = blockDolbyVision && isDolbyVisionSourceOrRelease(p);
    const isKp1Optimal = !isDvIncompatible && isPreferredKp1CodecOrHdr(p);
    const recBadge = (p.is_recommended && !isDown && !isDvIncompatible)
      ? `<span class="storm-badge" style="display:inline-flex;align-items:center;gap:4px;background:linear-gradient(135deg,#f59e0b,#ef4444);color:#fff;font-weight:800;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:auto;flex-shrink:0;">${_ico('flame', 11)} Рекомендуемый</span>`
      : (isDvIncompatible
          ? `<span class="storm-badge" style="background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.5);color:#fca5a5;font-weight:700;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:auto;flex-shrink:0;">DV не поддерживается</span>`
          : (isKp1Optimal && isLowRamTvDevice()
              ? `<span class="storm-badge" style="background:rgba(16,185,129,0.2);border:1px solid rgba(16,185,129,0.5);color:#6ee7b7;font-weight:700;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:auto;flex-shrink:0;">AV1 / HEVC / HDR10+</span>`
              : ''));
    const badgeKey = p.badge ? p.badge.toLowerCase().replace(/[^a-z0-9]/g, '') : 'default';
    const pQualityState = formatPlayerQualityState({ player: p });
    const pIsCam = pQualityState.isCamOrTs;
    const pIs4k = pQualityState.isVerified4k && !pIsCam;
    const pQualText = pQualityState.label || p.quality || 'Auto';
    const pQualPillStyle = pIsCam ? ' style="background:rgba(245,158,11,0.22);border:1px solid #f59e0b;color:#fbbf24;"' : '';
    const pQualPillClass = pIsCam ? 'pill-cam' : (pIs4k ? 'pill-4k' : 'pill-fhd');
    const degradedTag = p.degraded
      ? '<span class="storm-badge" style="background:rgba(245,158,11,0.16);border:1px solid rgba(245,158,11,0.45);color:#fbbf24;font-weight:700;padding:1px 5px;border-radius:4px;font-size:10px;margin-left:4px;">Нестабильный</span>'
      : '';

    return `
      <div class="player-dropdown-item ${isAct ? 'active' : ''}" data-idx="${idx}">
        <div class="player-item-main">
          <div class="player-item-title-row">
            <span class="player-source-badge badge-${badgeKey}">${p.badge || 'ПЛЕЕР'}</span>
            <span class="player-item-name" title="${p.name}">${p.name}</span>
            ${recBadge}${degradedTag}
          </div>
          <div class="player-item-sub-row">
            <span class="player-item-quality-pill ${pQualPillClass}"${pQualPillStyle}>${escapeHtml(pQualText)}</span>
            <span class="player-item-dot">-</span>
            <span class="player-item-audio">${p.audio_info || 'Оригинал / дубляж'}</span>
          </div>
        </div>
        <div class="player-item-aside">
          <span class="player-item-status ${isDown ? 'status-down' : 'status-live'}">${renderPlayerStatusBadgeHtml(p.status_label || (isDown ? 'Недоступен' : 'Онлайн'), isDown ? 'error' : 'live')}</span>
          ${isAct ? '<span class="player-item-check">✓</span>' : ''}
        </div>
      </div>
    `;
  }).join('');

  // Обновляем плашку выбранного плеера
  if (currentActivePlayer) {
    updatePlayerTriggerInfo(currentActivePlayer);
  } else if (defaultPlayer) {
    updatePlayerTriggerInfo(defaultPlayer);
  }

  // Клик по пункту выпадающего списка
  list.querySelectorAll('.player-dropdown-item').forEach(itemEl => {
    itemEl.onclick = (e) => {
      e.stopPropagation();
      const idx = parseInt(itemEl.dataset.idx, 10);
      const player = validPlayers[idx];
      if (player) {
        lastUserManualSelectionTime = Date.now();
        list.querySelectorAll('.player-dropdown-item').forEach(el => el.classList.remove('active'));
        itemEl.classList.add('active');
        updatePlayerTriggerInfo(player);
        menu.style.display = 'none';
        dropdown.classList.remove('is-open');
        document.body.classList.remove('player-dropdown-active');
        selectPlayer(player, true);
      }
    };
  });

  // Открытие / закрытие выпадающего списка выбора плеера
  if (trigger) {
    trigger.onclick = (e) => {
      e.stopPropagation();
      const isOpen = menu.style.display === 'block';
      if (!isOpen) {
        closeOtherQuickDropdowns(null);

        // Динамический расчет направления: по умолчанию вверх над видео, если не влезает - от верхнего края вниз
        const triggerRect = trigger.getBoundingClientRect();
        const spaceAbove = triggerRect.top;
        const spaceBelow = window.innerHeight - triggerRect.bottom;

        // Показываем вверх, если сверху достаточно места (>= 180px) или больше чем снизу
        if (spaceAbove >= 180 || spaceAbove >= spaceBelow) {
          menu.classList.remove('open-down');
          menu.classList.add('open-up');
          menu.style.top = 'auto';
          menu.style.bottom = 'calc(100% + 8px)';
          menu.style.maxHeight = `${Math.min(460, Math.max(160, spaceAbove - 24))}px`;
        } else {
          menu.classList.remove('open-up');
          menu.classList.add('open-down');
          menu.style.bottom = 'auto';
          menu.style.top = 'calc(100% + 8px)';
          menu.style.maxHeight = `${Math.min(460, Math.max(160, spaceBelow - 24))}px`;
        }

        menu.style.display = 'block';
        dropdown.classList.add('is-open');
        document.body.classList.add('player-dropdown-active');
      } else {
        menu.style.display = 'none';
        dropdown.classList.remove('is-open');
        document.body.classList.remove('player-dropdown-active');
      }
    };
  }

  // Закрытие при клике вне селектора
  if (!dropdown.dataset.hasOutsideListener) {
    dropdown.dataset.hasOutsideListener = 'true';
    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target)) {
        menu.style.display = 'none';
        dropdown.classList.remove('is-open');
        document.body.classList.remove('player-dropdown-active');
      }
    });
  }

  adjustCinemaModalScale();
}

export function updateFallbackButton(player = currentActivePlayer) {
  const fallbackBtn = document.getElementById('player-fallback-btn');
  const fallbackBar = document.getElementById('player-fallback-bar');
  if (!fallbackBtn) return;

  const activeKey = normalizeSourcePriorityKey(player?.id || '');
  const isAnime = isAnimeMediaItem(currentMedia);

  const alternatives = (currentPlayers || []).filter(p => {
    if (!p || !p.url || p.is_trailer || p.id === 'webtorrent') return false;
    if (p.status === 'broken' || p.status_label?.includes('Недоступен')) return false;
    const key = normalizeSourcePriorityKey(p.id);
    if (key === activeKey || p.id === player?.id) return false;
    if (key === 'fanfilm4k_uhd' && (!isDirectFanFilmUrl(p.url) || isAnime)) return false;
    return true;
  });

  if (alternatives.length === 0) {
    if (fallbackBar) fallbackBar.style.display = 'none';
    fallbackBtn.style.display = 'none';
    delete fallbackBtn.dataset.nextPlayerId;
    return;
  }

  // Сортируем альтернативы: нетестированные первыми, затем по приоритету контента
  const sortedAlts = sortPlayersByContentPriority(alternatives, currentMedia).sort((a, b) => {
    const aTried = triedSourcesForCurrentMedia.has(a.id) || failedSourcesSession.has(a.id);
    const bTried = triedSourcesForCurrentMedia.has(b.id) || failedSourcesSession.has(b.id);
    if (aTried !== bTried) return aTried ? 1 : -1;
    return 0;
  });

  const nextCandidate = sortedAlts[0] || null;
  if (!nextCandidate) {
    if (fallbackBar) fallbackBar.style.display = 'none';
    fallbackBtn.style.display = 'none';
    delete fallbackBtn.dataset.nextPlayerId;
    return;
  }

  if (fallbackBar) fallbackBar.style.display = 'flex';
  fallbackBtn.style.display = 'inline-flex';
  fallbackBtn.dataset.nextPlayerId = nextCandidate.id;

  const labelEl = fallbackBtn.querySelector('.player-fallback-btn-label');
  if (labelEl) {
    const shortName = getShortPlayerDisplayName(nextCandidate);
    labelEl.textContent = `Переключить на ${shortName}`;
    fallbackBtn.title = `Переключить на резервный плеер: ${nextCandidate.name}`;
  }
}

function updatePlayerTriggerInfo(player) {
  if (!player) return;
  const curBadge = document.getElementById('player-current-badge');
  const curName = document.getElementById('player-current-name');
  const curQuality = document.getElementById('player-current-quality');
  const curStatus = document.getElementById('player-current-status');

  if (curBadge) {
    if (player.is_recommended) {
      curBadge.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px;">${player.badge || 'ПЛЕЕР'} <span style="display:inline-flex;align-items:center;gap:3px;background:linear-gradient(135deg,#f59e0b,#ef4444);padding:1px 5px;border-radius:3px;font-size:9px;color:#fff;font-weight:800;">${_ico('flame', 10)} ТОП</span></span>`;
    } else {
      curBadge.textContent = player.badge || 'ПЛЕЕР';
    }
  }
  if (curName) curName.textContent = player.name || 'Плеер';
  if (curQuality) curQuality.textContent = player.quality || '1080p FHD';
  if (curStatus) {
    const isErr = player.status === 'broken' || Boolean(player.isUnavailable) || String(player.status_label || '').toLowerCase().includes('недоступен');
    curStatus.innerHTML = renderPlayerStatusBadgeHtml(player.status_label || (isErr ? 'Недоступен' : 'Онлайн'), isErr ? 'error' : 'live');
  }

  updateFallbackButton(player);
  syncPlayerStatusIndicators({ state: player.is_upcoming ? 'upcoming' : 'playing', player });
}

function selectPlayer(player, isUserManual = false) {
  if (!player) return;

  if (isUserManual) {
    lastUserManualSelectionTime = Date.now();
  }

  // Восстанавливаем работоспособность плеера при явном выборе пользователем
  player.status = 'working';
  player.isUnavailable = false;
  if (player.status_label && String(player.status_label).toLowerCase().includes('недоступен')) {
    player.status_label = 'Онлайн';
  }
  if (failedSourcesSession && player.id) {
    failedSourcesSession.delete(player.id);
  }
  if (player.id) {
    triedSourcesForCurrentMedia.add(player.id);
  }

  const prevPlayerId = currentActivePlayer?.id || null;
  currentActivePlayer = player;
  activeLiftStreamMeta = null;
  const nextIsLift = Boolean(player.id === 'lift_adfree' || (typeof player.url === 'string' && player.url.includes('/api/player/lift-embed')));
  activeIframeIsLift = nextIsLift;
  if (prevPlayerId && prevPlayerId !== player.id) {
    if (currentMedia) currentMedia.realAudioTracks = [];
    quickBarActiveTranslationId = null;
    if (!nextIsLift && !isFanFilmHostUrl(player.url || '') && !quickBarSeriesData?.isAnime && Array.isArray(quickBarSeriesData?.seasons)) {
      let strippedAny = false;
      quickBarSeriesData.seasons.forEach(s => {
        if (Array.isArray(s.episodes)) {
          s.episodes.forEach(ep => {
            if (Array.isArray(ep.translations) && ep.translations.some(t => String(t?.id || '').startsWith('lift_vo_'))) {
              ep.translations = ep.translations.filter(t => !String(t?.id || '').startsWith('lift_vo_'));
              strippedAny = true;
            }
          });
        }
      });
      if (strippedAny) renderQuickBarDropdowns();
    }
  }
  renderCamQualityInfoBanner(Boolean(player.is_cam_or_ts || player.quality_tier === 'cam_ts' || isCamOrTsClient(player.quality_badge || player.quality || '')));
  updatePlayerTriggerInfo(player);

  // Синхронизируем активный элемент в выпадающем списке выбора плееров
  const list = document.getElementById('player-source-list');
  if (list && player?.id) {
    list.querySelectorAll('.player-dropdown-item').forEach(el => {
      const idx = parseInt(el.dataset.idx, 10);
      const p = currentPlayers ? currentPlayers[idx] : null;
      el.classList.toggle('active', Boolean(p && p.id === player.id));
    });
  }

  const container = document.getElementById('cinema-player-wrapper');
  if (!container) return;

  if (player.url === 'webtorrent://direct') {
    syncPlayerStatusIndicators({ state: 'playing', player });
    renderWebTorrentPlayer();
    return;
  }

  // Если ссылки нет или релиз не вышел, отображаем статус ожидаемой премьеры
  const genuinelyReleased = isMediaItemGenuinelyReleased(currentMedia);
  if (!player || !player.url || (player.is_upcoming && !genuinelyReleased)) {
    const title = cleanVideoTitle(currentMedia?.title || 'Фильм');
    const year = currentMedia?.year || '2026';
    const notice = player?.upcoming_notice || `Официальная премьера «${title}» ожидается в ${year} году. Цифровой релиз и 4K стримы появятся сразу после выхода в прокат.`;
    syncPlayerStatusIndicators({ state: player?.is_upcoming && !genuinelyReleased ? 'upcoming' : 'playing', player });

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;min-height:480px;text-align:center;padding:36px 20px;background:var(--hyp-surf, var(--bg-secondary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:8px;color:var(--hyp-fg, var(--text-primary));gap:16px;">
        <div style="display:inline-flex;line-height:1;">${_ico('film', 48)}</div>
        <div style="font-size:22px;font-weight:800;color:var(--accent, #00d2ff);letter-spacing:0.3px;">Официальная цифровая премьера еще не состоялась</div>
        <div style="max-width:540px;font-size:14px;line-height:1.6;color:var(--text-muted);">${notice}</div>
        <div style="display:flex;gap:12px;margin-top:8px;flex-wrap:wrap;justify-content:center;">
          ${currentMedia?.trailer_url ? `<button type="button" class="storm-btn storm-btn-primary" onclick="window.playTrailerDirectly && window.playTrailerDirectly()" style="border-radius:6px;padding:10px 20px;font-size:14px;font-weight:700;cursor:pointer;">${_ico('play', 14)} Смотреть трейлер</button>` : ''}
          <button type="button" class="storm-btn ${currentMedia?.trailer_url ? 'storm-btn-secondary' : 'storm-btn-primary'}" id="player-notice-add-planned-btn" style="padding:10px 20px;font-weight:700;border-radius:6px;">
            ${_ico('pin', 14)} Добавить в «Буду смотреть»
          </button>
          ${(currentMedia?.releases?.length > 0 || currentMedia?.torrent_hash) ? `<button type="button" class="storm-btn storm-btn-secondary" id="player-notice-webtorrent-btn" style="padding:10px 20px;border-radius:6px;">${_ico('magnet', 14)} Запустить в P2P WebTorrent</button>` : ''}
        </div>
      </div>
    `;

    const addPlannedBtn = container.querySelector('#player-notice-add-planned-btn');
    if (addPlannedBtn) {
      addPlannedBtn.onclick = async () => {
        if (currentMedia) {
          await saveBookmarkStatus(currentMedia, 'planned');
          addPlannedBtn.innerHTML = `${_ico('check', 14)} Добавлено в «В планах»`;
          addPlannedBtn.classList.remove('storm-btn-primary');
          addPlannedBtn.classList.add('storm-btn-secondary');
        }
      };
    }

    const wtBtn = container.querySelector('#player-notice-webtorrent-btn');
    if (wtBtn) {
      wtBtn.onclick = () => {
        renderWebTorrentPlayer();
      };
    }
    return;
  }

  syncPlayerStatusIndicators({ state: 'playing', player });
  syncAndroidMediaSession(null, true);

  // Специализированный запуск AnimeVost Direct MP4 с таймкодами OP/ED
  if (player.id === 'animevost_mp4') {
    const epNum = Math.max(1, Number(quickBarActiveEpisode || currentEpisodeIndex || 1));
    const avEps = Array.isArray(player.episodes) ? player.episodes : [];
    const matchedEp = avEps.find(e => Number(e.episode ?? e.number ?? e.ordinal) === epNum) || avEps[epNum - 1] || avEps[0] || null;
    const rawMp4 = String(matchedEp?.url || matchedEp?.mp4_hd || matchedEp?.hd || matchedEp?.mp4_sd || matchedEp?.sd || player.url || '').trim();
    const proxiedMp4 = rawMp4.startsWith('/api/stream/chunk-proxy')
      ? rawMp4
      : (rawMp4.startsWith('http') ? `/api/stream/chunk-proxy?url=${encodeURIComponent(rawMp4)}` : rawMp4);
    playStreamUrl(proxiedMp4, {
      isDirectMp4: true,
      skipStart: matchedEp?.skip_start ?? player.skip_start,
      skipEnd: matchedEp?.skip_end ?? player.skip_end,
      endingStart: matchedEp?.ending_start ?? player.ending_start,
      endingEnd: matchedEp?.ending_end ?? player.ending_end
    });
    return;
  }

  // Переключение на конкретный источник AniXart (Kodik / Libria / Sibnet)
  if (player.id && String(player.id).startsWith('anixart_src_') && player.anixartReleaseId && player.anixartSourceId !== undefined) {
    switchAnixartSource(player.anixartReleaseId, player.anixartVoiceoverId || currentVoiceoverId, player.anixartSourceId, player.anixartSourceName || player.name);
    return;
  }

  playStreamUrl(player.url, {
    directFallbackUrl: player.directFallbackUrl || '',
    skipStart: player.skip_start,
    skipEnd: player.skip_end
  });
}

export function switchToNextSource(preferWorking = true, opts = {}) {
  const bypassCooldown = Boolean(opts?.bypassCooldown || preferWorking);
  if (!bypassCooldown && Date.now() - lastUserManualSelectionTime < 15000) {
    console.warn('[Player] Игнорируем авто-переключение источника: пользователь недавно вручную выбрал плеер');
    return;
  }

  const failedPlayerId = currentActivePlayer ? currentActivePlayer.id : null;
  const failedKey = normalizeSourcePriorityKey(failedPlayerId || '');
  if (failedPlayerId) {
    failedSourcesSession.add(failedPlayerId);
    triedSourcesForCurrentMedia.add(failedPlayerId);
    if (opts?.reason !== 'USER_FALLBACK_BTN' && failedPlayerId !== 'fanfilm4k_uhd' && failedPlayerId !== 'kinobox_universal') {
      currentActivePlayer.status = 'broken';
      currentActivePlayer.isUnavailable = true;
      currentActivePlayer.status_label = 'Недоступен';
      currentActivePlayer.is_recommended = false;
    }
  }

  // Обновляем список плееров в выпадающем меню UI
  if (currentPlayers) {
    renderPlayerSources(currentPlayers);
  }

  if (!currentPlayers || currentPlayers.length <= 1) {
    stopPlayerFallbackLoop();
    return;
  }

  const isUntestedWorking = p => {
    if (!p || !p.url || p.is_trailer || p.id === 'webtorrent') return false;
    if (p.id === failedPlayerId || normalizeSourcePriorityKey(p.id) === failedKey) return false;
    if (p.status === 'broken' || p.status_label?.includes('Недоступен')) return false;
    if (failedSourcesSession.has(p.id) || triedSourcesForCurrentMedia.has(p.id)) return false;
    if (normalizeSourcePriorityKey(p.id) === 'fanfilm4k_uhd' && !isDirectFanFilmUrl(p.url)) return false;
    return true;
  };

  let nextPlayer = null;
  if (opts?.preferredNextId) {
    const requested = currentPlayers.find(p => p && p.id === opts.preferredNextId && p.url && p.id !== failedPlayerId && p.status !== 'broken');
    if (requested) nextPlayer = requested;
  }
  if (!nextPlayer) {
    const candidates = sortPlayersByContentPriority(currentPlayers.filter(isUntestedWorking), currentMedia);
    nextPlayer = candidates[0] || null;
  }

  if (nextPlayer) {
    selectPlayer(nextPlayer, opts?.reason === 'USER_FALLBACK_BTN');
    updatePlayerTriggerInfo(nextPlayer);
    const list = document.getElementById('player-source-list');
    if (list) {
      list.querySelectorAll('.player-dropdown-item').forEach((el) => {
        const idx = parseInt(el.dataset.idx, 10);
        const p = currentPlayers ? currentPlayers[idx] : null;
        el.classList.toggle('active', Boolean(p && p.id === nextPlayer.id));
      });
    }
    showToast(`Источник переключен: ${nextPlayer.name}`, 'info');
  } else {
    // Все нетестированные источники исчерпаны - останавливаем цикл без бесконечного зацикливания
    stopPlayerFallbackLoop();
  }
}

if (typeof window !== 'undefined') {
  window.playTrailerDirectly = function() {
    if (currentMedia?.trailer_url) {
      playStreamUrl(currentMedia.trailer_url);
      const curBadge = document.getElementById('player-current-badge');
      if (curBadge) curBadge.textContent = 'ТРЕЙЛЕР';
      const curName = document.getElementById('player-current-name');
      if (curName) curName.textContent = 'Официальный трейлер';
      syncPlayerStatusIndicators({ state: 'trailer', quality: '1080p FHD' });
      showToast('Воспроизведение официального трейлера', 'info');
    } else {
      showToast('Официальный трейлер недоступен', 'warning');
    }
  };

  window.addMediaToWatchlist = function(id) {
    if (currentMedia) {
      currentMedia.user_status = 'planned';
      try { localStorage.setItem(`storm_status_${currentMedia.id}`, 'planned'); } catch (_) { /* storm-monolith handled */ void _; }
      renderStatusButtons('planned');
      saveBookmarkStatus(currentMedia, 'planned').catch(() => {});
    }
    showToast('Добавлено в список «В планах»', 'success');
  };

  window.retryPlayerSources = function() {
    failedSourcesSession.clear();
    triedSourcesForCurrentMedia.clear();
    if (currentPlayers && currentPlayers.length > 0) {
      currentPlayers.forEach(p => {
        if (p.status === 'broken') {
          p.status = 'working';
          p.isUnavailable = false;
          p.status_label = 'Онлайн';
        }
      });
      switchToNextSource(true, { bypassCooldown: true, reason: 'USER_RETRY' });
    }
  };
}

export function stopPlayerFallbackLoop() {
  const container = document.getElementById('cinema-player-wrapper');
  if (!container) return;

  const cleanTitle = cleanVideoTitle(currentMedia?.title || 'Кинорелиз');
  const yearText = currentMedia?.year || '';

  // Однократный резервный мульти-балансер (если еще не пробовали), иначе безопасный экран без бесконечного цикла
  if (!triedSourcesForCurrentMedia.has('__kinobox_final_fallback__') && !triedSourcesForCurrentMedia.has('kinobox_universal')) {
    triedSourcesForCurrentMedia.add('__kinobox_final_fallback__');
    const fallbackEmbedUrl = `/api/player/kinobox-embed?balancer=auto&fallback_mode=1&title=${encodeURIComponent(cleanTitle)}&year=${encodeURIComponent(yearText)}&kp_id=${encodeURIComponent(currentMedia?.kp_id || '')}&imdb_id=${encodeURIComponent(currentMedia?.imdb_id || '')}`;
    container.innerHTML = `
      <div class="player-video-box" style="position:relative;width:100%;height:100%;">
        <div id="player-ambilight-aura" class="ambilight-aura"></div>
        <iframe class="cinema-player-iframe" src="${fallbackEmbedUrl}" referrerpolicy="no-referrer-when-downgrade" allow="fullscreen *; picture-in-picture *; encrypted-media *" scrolling="no" style="position:relative;z-index:5;pointer-events:auto;width:100%;height:100%;border:none;border-radius:8px;"></iframe>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="player-video-box" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;min-height:360px;text-align:center;padding:30px;background:var(--hyp-surf, var(--bg-secondary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:8px;color:var(--hyp-fg, var(--text-primary));gap:14px;">
      <div style="display:inline-flex;">${_ico('film', 40)}</div>
      <div style="font-size:17px;font-weight:800;color:var(--hyp-fg, var(--text-primary));">Не удалось автоматически подобрать поток для «${escapeHtml(cleanTitle)}»</div>
      <div style="max-width:520px;font-size:13px;line-height:1.55;color:var(--text-muted);">Все автоматические источники уже проверены. Выберите плеер вручную из списка ниже, повторите проверку или запустите P2P WebTorrent.</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
        <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" onclick="window.retryPlayerSources && window.retryPlayerSources()" style="border-radius:6px;">${_ico('refresh', 14)} Повторить подбор</button>
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="fallback-open-webtorrent-btn" style="border-radius:6px;">${_ico('magnet', 14)} P2P WebTorrent</button>
      </div>
    </div>
  `;
  const wtBtn = container.querySelector('#fallback-open-webtorrent-btn');
  if (wtBtn) {
    wtBtn.onclick = () => renderWebTorrentPlayer();
  }
}

/* ==========================================================================
   УМНЫЙ ВЫБОР ОЗВУЧКИ (SMART VOICEOVER PREFERENCE & AUTO-MATCHING)
   ========================================================================== */
const KNOWN_STUDIO_ALIASES = [
  { key: 'lostfilm', patterns: ['lostfilm', 'лостфильм', 'lost film'] },
  { key: 'redheadsound', patterns: ['red head sound', 'redheadsound', 'ред хед саунд', 'редхедсаунд', 'rhs', 'рхс'] },
  { key: 'hdrezka', patterns: ['hdrezka', 'rezka', 'хдрезка', 'резка', 'hd rezka'] },
  { key: 'kubik', patterns: ['кубик в кубе', 'кубик', 'kubik v kube', 'kubik'] },
  { key: 'anilibria', patterns: ['anilibria', 'анилибрия'] },
  { key: 'studioband', patterns: ['studio band', 'studioband', 'студийная банда', 'студия банда'] },
  { key: 'dreamcast', patterns: ['dream cast', 'dreamcast', 'дримкаст'] },
  { key: 'aniplash', patterns: ['aniplash', 'аниплэш', 'аниплеш'] },
  { key: 'shikimori', patterns: ['shikimori', 'шикимори'] },
  { key: 'shiza', patterns: ['shiza project', 'shiza', 'шиза проджект', 'шиза'] },
  { key: 'dubbing', patterns: ['дублированный', 'дубляж', 'полный дубляж', 'профессиональный дублированный', 'дублирование', 'dubbing'] },
  { key: 'pifagor', patterns: ['пифагор', 'мостфильм', 'невафильм'] },
  { key: 'tvshows', patterns: ['tvshows', 'твшоус', 'твшоу'] },
  { key: 'newstudio', patterns: ['newstudio', 'ньюстудио'] },
  { key: 'kuraj', patterns: ['кураж-бамбей', 'кураж бамбей', 'кураж', 'kuraj bambey'] },
  { key: 'flarrow', patterns: ['flarrow films', 'flarrow', 'флэрроу', 'флэроу'] },
  { key: 'coldfilm', patterns: ['coldfilm', 'колдфильм'] },
  { key: 'baibako', patterns: ['baibako', 'байбако'] },
  { key: 'alexfilm', patterns: ['alexfilm', 'алексфильм'] },
  { key: 'profdub', patterns: ['профессиональный многоголосый', 'проф. многоголосый'] }
];

export function getPreferredVoiceover() {
  try {
    return localStorage.getItem('storm_smart_preferred_voiceover') || '';
  } catch {
    return '';
  }
}

export function savePreferredVoiceover(name) {
  if (!name || typeof name !== 'string') return;
  const cleanName = name
    .replace(/\s*[\(\[]?\s*(4[kк]|uhd|fhd|1080p|720p|серия|сезон|\d+)\s*[\)\]]?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanName || cleanName.length < 2) return;

  try {
    localStorage.setItem('storm_smart_preferred_voiceover', cleanName);
    localStorage.setItem('storm_smart_preferred_voiceover_raw', name);
  } catch (err) {
    console.warn('Не удалось сохранить умную озвучку:', err);
  }
}

export function findPreferredVoiceoverMatch(translations) {
  if (!Array.isArray(translations) || translations.length === 0) return null;
  const preferred = getPreferredVoiceover();
  if (!preferred) return null;

  const cleanPref = preferred.toLowerCase().trim();
  const prefNorm = cleanPref.replace(/[^a-zа-я0-9]/gi, '');

  let matchedStudioKey = null;
  for (const item of KNOWN_STUDIO_ALIASES) {
    if (item.patterns.some(p => cleanPref.includes(p) || p.includes(cleanPref))) {
      matchedStudioKey = item.key;
      break;
    }
  }

  const prefTokens = cleanPref
    .split(/[\s,.\-\_\(\)\[\]\/\\]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 4 && !['сезон', 'серия', 'серии', 'звук', 'дубляж'].includes(t));

  let bestMatch = null;
  let bestScore = 0;

  for (const trans of translations) {
    const name = (trans.name || '').trim();
    if (!name) continue;
    const lowerName = name.toLowerCase();
    const transNorm = lowerName.replace(/[^a-zа-я0-9]/gi, '');

    let score = 0;

    if (transNorm === prefNorm) {
      score = 100;
    } else if (matchedStudioKey) {
      const studioObj = KNOWN_STUDIO_ALIASES.find(s => s.key === matchedStudioKey);
      if (studioObj && studioObj.patterns.some(p => lowerName.includes(p))) {
        score = 90;
      }
    }

    if (score === 0) {
      if (lowerName.includes(cleanPref) || cleanPref.includes(lowerName)) {
        score = 80;
      } else {
        for (const token of prefTokens) {
          if (lowerName.includes(token)) {
            score = Math.max(score, 70);
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = trans;
    }
  }

  return bestScore >= 70 ? bestMatch : null;
}

/* ==========================================================================
   СТИЛИЗОВАННАЯ ПАНЕЛЬ СЕРИАЛОВ И ФИЛЬМОВ (СЕЗОНЫ, СЕРИИ И СТУДИЙНАЯ ОЗВУЧКА)
   ========================================================================== */
let quickBarSeriesData = null;
let quickBarActiveSeason = 1;
let quickBarActiveEpisode = 1;
let quickBarActiveTranslationId = null;
let quickBarBaseUrl = null;
let quickBarInitSeq = 0;
let seriesRenderSeq = 0;
let lastUserSeasonSelectAt = 0;

async function initSeriesQuickBar(playerUrl) {
  const quickBar = document.getElementById('player-series-quick-bar');
  if (!quickBar) return;

  const myInitSeq = ++quickBarInitSeq;
  const initMediaId = currentMedia?.id;
  quickBarBaseUrl = playerUrl;
  try {
    const curMediaId = currentMedia?.id || '';
    const mediaTitle = currentMedia?.title || currentMedia?.name || '';
    const mediaTmdbId = currentMedia?.tmdb_id || '';
    const res = await fetch(`/api/player/series-options?url=${encodeURIComponent(playerUrl)}&title=${encodeURIComponent(mediaTitle)}&mediaId=${encodeURIComponent(curMediaId)}&tmdbId=${encodeURIComponent(mediaTmdbId)}`);
    if (myInitSeq !== quickBarInitSeq || currentMedia?.id !== initMediaId) return;
    if (!res.ok) {
      if (checkIfMediaIsSeries(currentMedia)) {
        initUniversalSeriesQuickBar(quickBarActiveSeason, quickBarActiveEpisode);
        return;
      }
      quickBar.style.display = 'none';
      adjustCinemaModalScale();
      return;
    }
    const data = await res.json();
    if (myInitSeq !== quickBarInitSeq || currentMedia?.id !== initMediaId) return;
    if (!data.success || !data.seasons || data.seasons.length === 0) {
      if (checkIfMediaIsSeries(currentMedia)) {
        initUniversalSeriesQuickBar(quickBarActiveSeason, quickBarActiveEpisode);
        return;
      }
      quickBar.style.display = 'none';
      adjustCinemaModalScale();
      return;
    }

    sortSeasonsAndEpisodes(data.seasons);
    quickBarSeriesData = data;
    quickBar.style.display = 'flex';
    const modal = document.getElementById('cinema-modal');
    if (modal) modal.classList.add('has-series-bar');
    adjustCinemaModalScale();
    requestAnimationFrame(adjustCinemaModalScale);

    const urlSeasonMatch = String(playerUrl || '').match(/[?&]season=(\d+)/i);
    const urlEpMatch = String(playerUrl || '').match(/[?&]episode=(\d+)/i);
    const explicitUrlSeason = urlSeasonMatch ? parseInt(urlSeasonMatch[1], 10) : null;
    const explicitUrlEp = urlEpMatch ? parseInt(urlEpMatch[1], 10) : null;
    const keepCurrentSeason = quickBarActiveSeason && data.seasons.some(s => Number(s.season) === Number(quickBarActiveSeason))
      ? Number(quickBarActiveSeason)
      : null;

    quickBarActiveSeason = (lastUserSeasonSelectAt > 0 && keepCurrentSeason)
      ? keepCurrentSeason
      : (explicitUrlSeason || keepCurrentSeason || Number(data.seasons[0]?.season) || 1);
    quickBarActiveEpisode = (lastUserSeasonSelectAt > 0 && quickBarActiveEpisode && Number.isFinite(Number(quickBarActiveEpisode)))
      ? Number(quickBarActiveEpisode)
      : (explicitUrlEp || (quickBarActiveEpisode && Number.isFinite(Number(quickBarActiveEpisode)) ? Number(quickBarActiveEpisode) : 1));
    quickBarActiveTranslationId = data.active?.id_translation || null;

    // Умный выбор озвучки: проверяем любимую студию пользователя
    const currentSeasonObj = data.seasons.find(s => s.season === quickBarActiveSeason) || data.seasons[0];
    const currentEpisodeObj = currentSeasonObj?.episodes?.find(e => e.episode === quickBarActiveEpisode) || currentSeasonObj?.episodes?.[0];
    const availableTranslations = currentEpisodeObj?.translations || [];

    const matchedTrans = findPreferredVoiceoverMatch(availableTranslations);
    let autoVoiceMatched = false;
    if (matchedTrans && String(matchedTrans.id) !== String(quickBarActiveTranslationId)) {
      quickBarActiveTranslationId = matchedTrans.id;
      if (data.active) data.active.id_translation = matchedTrans.id;
      autoVoiceMatched = true;
    }

    // Синхронизируем список сезонов и гидрируем просмотренные серии ДО отрисовки выпадающего списка QuickBar
    if (data.type !== 'movie' && data.seasons && data.seasons.length > 0) {
      if (currentMedia) {
        const existingMediaType = String(currentMedia.media_type || '').toLowerCase().trim();
        if (!['anime-series', 'cartoon-series', 'show'].includes(existingMediaType)) {
          if (existingMediaType === 'anime-movie' || isAnimeMediaItem(currentMedia)) {
            currentMedia.media_type = 'anime-series';
            if (!currentMedia.category) currentMedia.category = 'Аниме-сериал';
          } else if (existingMediaType === 'cartoon') {
            currentMedia.media_type = 'cartoon-series';
            if (!currentMedia.category) currentMedia.category = 'Мультсериал';
          } else {
            currentMedia.media_type = 'series';
            if (!currentMedia.category) currentMedia.category = 'Сериал';
          }
        }
        if (!currentMedia.seasons || currentMedia.seasons.length < data.seasons.length) {
          currentMedia.seasons = data.seasons.map(s => ({
            season_number: s.season,
            name: s.name || `Сезон ${s.season}`,
            episode_count: s.episodes?.length || s.episodes_count || 8,
            overview: ''
          }));
        }
        ensureCompletedSeriesEpisodesHydrated(currentMedia, data.seasons);
      }
    }

    renderQuickBarDropdowns();
    setupQuickBarOutsideListeners();

    if (autoVoiceMatched && !(data.type !== 'movie' && (quickBarActiveSeason > 1 || quickBarActiveEpisode > 1))) {
      updateQuickIframeSrc({ voiceOnly: true });
    } else if (autoVoiceMatched || (data.type !== 'movie' && (quickBarActiveSeason > 1 || quickBarActiveEpisode > 1))) {
      updateQuickIframeSrc();
    }
    if (autoVoiceMatched && matchedTrans) {
      showToast(`Умный выбор озвучки: ${matchedTrans.name}`, 'info');
    }

    // Синхронизируем список сезонов и серий только для реальных сериалов (не для фильмов)
    if (data.type !== 'movie' && data.seasons && data.seasons.length > 0) {
      const recheckedResume = resolveMediaResumeState(currentMedia, { seasons: data.seasons });
      if (recheckedResume) {
        activeResumePromptState = recheckedResume;
        isResumePromptPending = true;
        renderResumePromptBanner(recheckedResume);
      } else {
        activeResumePromptState = null;
        isResumePromptPending = false;
        hideResumePromptBanner();
      }
      renderSeriesSeasons(currentMedia, quickBarActiveSeason, quickBarActiveEpisode);

      // Обновляем оверлей плеера и делаем кнопки выбора серий и сезонов доступными
      const overlay = document.getElementById('storm-inplayer-overlay');
      if (overlay) {
        const epBtn = overlay.querySelector('#inplayer-episodes-btn');
        const bottomBar = overlay.querySelector('#inplayer-bottom-bar');
        const epSheet = overlay.querySelector('#player-inplayer-episodes-sheet');
        if (epBtn) epBtn.style.display = '';
        if (bottomBar) bottomBar.style.display = '';
        if (epSheet) epSheet.style.display = '';
        updateInPlayerEpisodeInfo();
      }
    } else if (data.type === 'movie') {
      const seasonsContainer = document.getElementById('series-seasons-container');
      if (seasonsContainer) seasonsContainer.style.display = 'none';
      const overlay = document.getElementById('storm-inplayer-overlay');
      if (overlay) {
        const epBtn = overlay.querySelector('#inplayer-episodes-btn');
        const bottomBar = overlay.querySelector('#inplayer-bottom-bar');
        const epSheet = overlay.querySelector('#player-inplayer-episodes-sheet');
        if (epBtn) epBtn.style.setProperty('display', 'none', 'important');
        if (bottomBar) bottomBar.style.setProperty('display', 'none', 'important');
        if (epSheet) epSheet.style.display = 'none';
        updateInPlayerEpisodeInfo();
      }
    }
  } catch (err) {
    console.warn('Ошибка быстрой панели серий:', err);
    if (checkIfMediaIsSeries(currentMedia)) {
      initUniversalSeriesQuickBar(quickBarActiveSeason, quickBarActiveEpisode);
      return;
    }
    quickBar.style.display = 'none';
    adjustCinemaModalScale();
  }
}

export function initUniversalSeriesQuickBar(initialSeason = 1, initialEpisode = 1) {
  const quickBar = document.getElementById('player-series-quick-bar');
  if (!quickBar) return;

  if (!checkIfMediaIsSeries(currentMedia)) {
    quickBar.style.display = 'none';
    adjustCinemaModalScale();
    return;
  }

  // Нормализуем seasons если это число (например, seasons: 2)
  if (typeof currentMedia?.seasons === 'number') {
    const numSeasons = currentMedia.seasons;
    currentMedia.seasons = Array.from({ length: numSeasons }, (_, i) => ({
      season_number: i + 1,
      name: `Сезон ${i + 1}`,
      episode_count: 8,
      overview: ''
    }));
  }

  let seasonsList = [];
  if (Array.isArray(currentMedia?.seasons) && currentMedia.seasons.length > 0) {
    seasonsList = currentMedia.seasons.map(s => {
      const sNum = Number(s.season_number || s.season || 1);
      const epCount = Number(s.episode_count || s.episodes_count || (Array.isArray(s.episodes) ? s.episodes.length : 8));
      let eps = [];
      if (Array.isArray(s.episodes) && s.episodes.length > 0) {
        eps = s.episodes.map(e => ({
          episode: Number(e.episode_number || e.ordinal || e.episode || 1),
          name: formatCleanEpisodeTitle(e.episode_number || e.ordinal || e.episode || 1, e.name || e.title),
          overview: e.overview || '',
          embed_url: e.embed_url || '',
          rutube_id: e.rutube_id || '',
          translations: []
        }));
      } else {
        eps = Array.from({ length: epCount }, (_, i) => ({
          episode: i + 1,
          name: `${i + 1} серия`,
          overview: '',
          translations: []
        }));
      }
      return {
        season: sNum,
        name: s.name || `Сезон ${sNum}`,
        episodes_count: eps.length,
        episodes: eps
      };
    });
  } else if (Array.isArray(currentMedia?.episodes) && currentMedia.episodes.length > 0) {
    const eps = currentMedia.episodes.map(e => ({
      episode: Number(e.episode_number || e.ordinal || e.episode || 1),
      name: formatCleanEpisodeTitle(e.episode_number || e.ordinal || e.episode || 1, e.name || e.title),
      overview: e.overview || '',
      embed_url: e.embed_url || '',
      rutube_id: e.rutube_id || '',
      translations: []
    }));
    seasonsList = [{
      season: 1,
      name: 'Сезон 1',
      episodes_count: eps.length,
      episodes: eps
    }];
  } else {
    // Дефолтный сезон с 8 сериями для любого сериала
    seasonsList = [{
      season: 1,
      name: 'Сезон 1',
      episodes_count: 8,
      episodes: Array.from({ length: 8 }, (_, i) => ({
        episode: i + 1,
        name: `${i + 1} серия`,
        overview: '',
        translations: []
      }))
    }];
  }

  sortSeasonsAndEpisodes(seasonsList);
  const sVal = Number(initialSeason) || (seasonsList[0] ? Number(seasonsList[0].season) : 1) || 1;
  const epVal = Number(initialEpisode) || 1;

  quickBarSeriesData = {
    success: true,
    type: 'series',
    seasons: seasonsList,
    active: {
      season: sVal,
      episode: epVal,
      id_translation: null
    }
  };

  quickBarActiveSeason = sVal;
  quickBarActiveEpisode = epVal;
  quickBarActiveTranslationId = null;

  ensureCompletedSeriesEpisodesHydrated(currentMedia, seasonsList);

  quickBar.style.display = 'flex';
  const modal = document.getElementById('cinema-modal');
  if (modal) modal.classList.add('has-series-bar');
  adjustCinemaModalScale();
  requestAnimationFrame(adjustCinemaModalScale);

  renderQuickBarDropdowns();
  setupQuickBarOutsideListeners();

  // Обновляем оверлей плеера и делаем кнопки выбора серий и сезонов доступными
  const overlay = document.getElementById('storm-inplayer-overlay');
  if (overlay) {
    const epBtn = overlay.querySelector('#inplayer-episodes-btn');
    const bottomBar = overlay.querySelector('#inplayer-bottom-bar');
    const epSheet = overlay.querySelector('#player-inplayer-episodes-sheet');
    if (epBtn) epBtn.style.display = '';
    if (bottomBar) bottomBar.style.display = '';
    if (epSheet) epSheet.style.display = '';
    updateInPlayerEpisodeInfo();
  }

  // Обновляем нижнюю сетку сезонов и серий
  renderSeriesSeasons(currentMedia, quickBarActiveSeason, quickBarActiveEpisode);
}

function getOrCreateQuickStatusPortal() {
  let portal = document.getElementById('quick-status-floating-portal');
  if (!portal) {
    portal = document.createElement('div');
    portal.id = 'quick-status-floating-portal';
    portal.className = 'quick-status-floating-portal';
    portal.style.display = 'none';
    document.body.appendChild(portal);

    document.addEventListener('click', (e) => {
      if (!portal.contains(e.target) && !e.target.closest('.quick-status-custom-trigger')) {
        portal.style.display = 'none';
        portal.dataset.currentSeason = '';
        document.querySelectorAll('.quick-status-custom-dropdown.is-open').forEach(d => d.classList.remove('is-open'));
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        portal.style.display = 'none';
        portal.dataset.currentSeason = '';
        document.querySelectorAll('.quick-status-custom-dropdown.is-open').forEach(d => d.classList.remove('is-open'));
      }
    });
  }
  return portal;
}

function renderQuickBarDropdowns() {
  if (!quickBarSeriesData || !quickBarSeriesData.seasons) return;
  sortSeasonsAndEpisodes(quickBarSeriesData.seasons);

  const currentSeasonObj = quickBarSeriesData.seasons.find(s => s.season === quickBarActiveSeason) || quickBarSeriesData.seasons[0];
  if (!currentSeasonObj) return;

  const currentEpisodeObj = currentSeasonObj.episodes.find(e => e.episode === quickBarActiveEpisode) || currentSeasonObj.episodes[0];
  const translations = currentEpisodeObj?.translations || [];
  const curMediaId = currentMedia?.id;
  const isMovie = quickBarSeriesData.type === 'movie';

  // 1. Сезон
  const seasonVal = document.getElementById('quick-season-val');
  const seasonList = document.getElementById('quick-season-list');
  const seasonDropdown = document.getElementById('quick-season-dropdown');
  const seasonTrigger = document.getElementById('quick-season-trigger');
  const seasonMenu = document.getElementById('quick-season-menu');

  if (seasonDropdown) {
    seasonDropdown.style.display = isMovie ? 'none' : '';
  }

  // Расчет статуса активного сезона для кнопки-триггера
  const totalInCurSeason = currentSeasonObj.episodes_count || (currentSeasonObj.episodes ? currentSeasonObj.episodes.length : 0);
  const rawWatchedInCur = curMediaId ? getWatchedEpisodes(curMediaId, quickBarActiveSeason) : new Set();
  const validWatchedInCur = Array.from(rawWatchedInCur).filter(n => Number(n) >= 1 && (totalInCurSeason <= 0 || Number(n) <= totalInCurSeason));
  const watchedInCurSeason = totalInCurSeason > 0 ? Math.min(validWatchedInCur.length, totalInCurSeason) : validWatchedInCur.length;
  let curSeasonIconHtml = _ico('tv', 15);
  if (totalInCurSeason > 0 && watchedInCurSeason >= totalInCurSeason) {
    curSeasonIconHtml = getStatusIconSvg('completed', { size: 15, animated: false });
  } else if (watchedInCurSeason > 0) {
    curSeasonIconHtml = _ico('clock', 15);
  }

  const seasonIconEl = seasonTrigger ? seasonTrigger.querySelector('.quick-dropdown-icon') : null;
  if (seasonIconEl) {
    seasonIconEl.innerHTML = curSeasonIconHtml;
  }
  if (seasonVal) {
    let displaySeasonName = currentSeasonObj.name || `Сезон ${quickBarActiveSeason}`;
    const cleanMediaTitle = (currentMedia?.title || '').trim().toLowerCase();
    const cleanMediaOrig = (currentMedia?.original_title || '').trim().toLowerCase();
    const isDup = displaySeasonName.toLowerCase() === cleanMediaTitle ||
                  (cleanMediaTitle.length > 8 && displaySeasonName.toLowerCase().startsWith(cleanMediaTitle)) ||
                  (cleanMediaOrig && cleanMediaOrig.length > 8 && displaySeasonName.toLowerCase().startsWith(cleanMediaOrig));
    if (isDup) {
      displaySeasonName = `Сезон ${quickBarActiveSeason}`;
    }
    seasonVal.textContent = displaySeasonName;
    seasonVal.title = displaySeasonName;
  }

  if (seasonList) {
    seasonList.innerHTML = quickBarSeriesData.seasons.map(s => {
      const isAct = s.season === quickBarActiveSeason;
      const totalEp = s.episodes_count || (s.episodes ? s.episodes.length : 0) || 10;
      const watchedSet = curMediaId ? getWatchedEpisodes(curMediaId, s.season) : new Set();
      const validWatched = Array.from(watchedSet).filter(n => Number(n) >= 1 && Number(n) <= totalEp);
      const watchedCount = Math.min(validWatched.length, totalEp);

      let sDisplayName = s.name || `Сезон ${s.season}`;
      const cleanMediaTitle = (currentMedia?.title || '').trim().toLowerCase();
      const cleanMediaOrig = (currentMedia?.original_title || '').trim().toLowerCase();
      if (sDisplayName.toLowerCase() === cleanMediaTitle ||
          (cleanMediaTitle.length > 8 && sDisplayName.toLowerCase().startsWith(cleanMediaTitle)) ||
          (cleanMediaOrig && cleanMediaOrig.length > 8 && sDisplayName.toLowerCase().startsWith(cleanMediaOrig))) {
        sDisplayName = `Сезон ${s.season}`;
      }

      const sStatusInfo = curMediaId ? getSeasonStatusInfo(curMediaId, s.season, totalEp, s.episodes) : { status: 'planned' };
      const curSeasonStatus = sStatusInfo.status;
      const isAllWatched = curSeasonStatus === 'completed' || (totalEp > 0 && watchedCount >= totalEp);
      const effectiveStatus = isAllWatched ? 'completed' : (curSeasonStatus || 'not_started');
      const curStatusSvg = getStatusIconSvg(effectiveStatus, { size: 15, animated: true });

      return `
        <div class="quick-dropdown-item ${isAct ? 'active' : ''}" data-season="${s.season}">
          <div class="quick-item-left" style="display: flex; align-items: flex-start; gap: 8px; flex: 1; min-width: 0;">
            <span class="quick-item-title quick-season-title" title="${escapeHtml(sDisplayName)}">${escapeHtml(sDisplayName)}</span>
          </div>
          <div class="quick-item-right" style="display: flex; align-items: center; gap: 6px; margin-left: auto; flex-shrink: 0;">
            <span class="quick-count-badge" title="Просмотрено ${watchedCount} из ${totalEp} серий">${watchedCount}/${totalEp}</span>
            <div class="quick-status-custom-dropdown" data-season="${s.season}" data-current-status="${effectiveStatus}">
              <button type="button" class="quick-status-custom-trigger" title="Статус сезона: ${getStatusLabel(effectiveStatus)}">
                ${curStatusSvg}
                <span class="quick-status-arrow">▼</span>
              </button>
            </div>
            <button type="button" class="quick-season-watch-toggle ${isAllWatched ? 'active' : ''}" data-toggle-season="${s.season}" title="${isAllWatched ? 'Снять отметку со всего сезона' : 'Отметить весь сезон просмотренным'}">
              ${isAllWatched ? '✕' : '✓'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    if (seasonMenu && !seasonMenu.dataset.hasScrollListener) {
      seasonMenu.dataset.hasScrollListener = 'true';
      seasonMenu.addEventListener('scroll', () => {
        const p = document.getElementById('quick-status-floating-portal');
        if (p) {
          p.style.display = 'none';
          p.dataset.currentSeason = '';
        }
        document.querySelectorAll('.quick-status-custom-dropdown.is-open').forEach(d => d.classList.remove('is-open'));
      }, { passive: true });
    }

    seasonList.querySelectorAll('.quick-dropdown-item').forEach(item => {
      item.onclick = (e) => {
        if (e.target.closest('.quick-status-custom-dropdown') || e.target.closest('.quick-season-watch-toggle')) {
          return;
        }
        e.stopPropagation();
        const sNum = parseInt(item.dataset.season, 10);
        selectQuickSeason(sNum);
        if (seasonMenu) seasonMenu.style.display = 'none';
        if (seasonDropdown) seasonDropdown.classList.remove('is-open');
        closeOtherQuickDropdowns(null);
      };
    });

    seasonList.querySelectorAll('.quick-status-custom-dropdown').forEach(dd => {
      const trigger = dd.querySelector('.quick-status-custom-trigger');
      const sNum = parseInt(dd.dataset.season, 10);
      const curStat = dd.dataset.currentStatus || 'not_started';

      if (trigger) {
        trigger.onclick = (e) => {
          e.stopPropagation();
          const portal = getOrCreateQuickStatusPortal();
          const wasOpenForThis = portal.style.display === 'flex' && portal.dataset.currentSeason === String(sNum);

          document.querySelectorAll('.quick-status-custom-dropdown.is-open').forEach(other => {
            other.classList.remove('is-open');
          });

          if (wasOpenForThis) {
            portal.style.display = 'none';
            portal.dataset.currentSeason = '';
            return;
          }

          dd.classList.add('is-open');
          portal.dataset.currentSeason = String(sNum);
          portal.innerHTML = STATUS_LIST.map(st => `
            <button type="button" class="quick-status-option ${st.id === curStat ? 'active' : ''}" data-status="${st.id}">
              ${getStatusIconSvg(st.id, { size: 14, animated: false })}
              <span>${st.label}</span>
            </button>
          `).join('');

          portal.style.display = 'flex';
          portal.style.visibility = 'hidden';

          const rect = trigger.getBoundingClientRect();
          const portalRect = portal.getBoundingClientRect();
          const portalWidth = portalRect.width || 170;
          const portalHeight = portalRect.height || 215;

          const spaceBelow = window.innerHeight - rect.bottom;
          let topPos = 0;
          if (spaceBelow < portalHeight + 10 && rect.top > portalHeight + 10) {
            topPos = rect.top - portalHeight - 4;
          } else {
            topPos = rect.bottom + 4;
          }

          let leftPos = rect.right - portalWidth;
          if (leftPos < 10) leftPos = 10;
          if (leftPos + portalWidth > window.innerWidth - 10) {
            leftPos = window.innerWidth - portalWidth - 10;
          }

          portal.style.top = `${Math.round(topPos)}px`;
          portal.style.left = `${Math.round(leftPos)}px`;
          portal.style.visibility = 'visible';

          portal.querySelectorAll('.quick-status-option').forEach(opt => {
            opt.onclick = async (optEvent) => {
              optEvent.stopPropagation();
              const newStat = opt.dataset.status;
              portal.style.display = 'none';
              portal.dataset.currentSeason = '';
              dd.classList.remove('is-open');

              const targetSeason = quickBarSeriesData.seasons.find(x => x.season === sNum);
              applySeasonStatus(curMediaId, sNum, newStat, targetSeason?.episodes || []);
              if (newStat === 'completed') {
                showToast(`Сезон ${sNum}: все серии отмечены как просмотренные`, 'success');
              } else {
                showToast(`Сезон ${sNum}: статус обновлен`, 'info');
              }
              await syncOverallSeriesProgress(currentMedia);
              renderQuickBarDropdowns();
            };
          });
        };
      }
    });

    seasonList.querySelectorAll('.quick-season-watch-toggle').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const sNum = parseInt(btn.dataset.toggleSeason, 10);
        const targetSeason = quickBarSeriesData.seasons.find(x => x.season === sNum);
        const total = targetSeason?.episodes_count || (targetSeason?.episodes ? targetSeason.episodes.length : 0);
        const marked = toggleAllSeasonEpisodesWatched(curMediaId, sNum, total, targetSeason?.episodes || []);
        showToast(marked ? `Сезон ${sNum}: все серии отмечены как просмотренные` : `Отметка снята с сезона ${sNum}`, 'info');
        await syncOverallSeriesProgress(currentMedia);
        renderQuickBarDropdowns();
      };
    });
  }

  if (seasonTrigger && !seasonTrigger.dataset.hasListener) {
    seasonTrigger.dataset.hasListener = 'true';
    seasonTrigger.onclick = (e) => {
      e.stopPropagation();
      closeOtherQuickDropdowns('quick-season-dropdown');
      const isOpen = seasonMenu.style.display === 'block';
      seasonMenu.style.display = isOpen ? 'none' : 'block';
      seasonDropdown.classList.toggle('is-open', !isOpen);
      document.body.classList.toggle('quick-dropdown-active', !isOpen);
    };
  }

  // 2. Серия
  const epVal = document.getElementById('quick-episode-val');
  const epList = document.getElementById('quick-episode-list');
  const epDropdown = document.getElementById('quick-episode-dropdown');
  const epTrigger = document.getElementById('quick-episode-trigger');
  const epMenu = document.getElementById('quick-episode-menu');

  if (epDropdown) {
    epDropdown.style.display = isMovie ? 'none' : '';
  }

  const curEpWatched = curMediaId ? getWatchedEpisodes(curMediaId, quickBarActiveSeason, currentMedia?.title || '').has(quickBarActiveEpisode) : false;
  const epIconEl = epTrigger ? epTrigger.querySelector('.quick-dropdown-icon') : null;
  if (epIconEl) {
    epIconEl.innerHTML = _ico('film', 15);
  }
  if (epVal) {
    epVal.textContent = currentEpisodeObj ? currentEpisodeObj.name : `${quickBarActiveEpisode} серия`;
  }

  if (epList) {
    const watchedEpisodes = curMediaId ? getWatchedEpisodes(curMediaId, quickBarActiveSeason, currentMedia?.title || '') : new Set();

    epList.innerHTML = currentSeasonObj.episodes.map(ep => {
      const isWatched = watchedEpisodes.has(ep.episode);
      const isAct = ep.episode === quickBarActiveEpisode;

      let statusIconBadge = '';
      if (isAct && isWatched) {
        statusIconBadge = `<span class="quick-ep-status-icon is-current-watched" title="Текущая воспроизводимая серия (Просмотрено)">${getStatusIconSvg('completed', { size: 14, animated: true })}</span>`;
      } else if (isAct) {
        statusIconBadge = `<span class="quick-ep-status-icon is-current" title="Текущая воспроизводимая серия">${getStatusIconSvg('watching', { size: 14, animated: true })}</span>`;
      } else if (isWatched) {
        statusIconBadge = `<span class="quick-ep-status-icon is-watched" title="Просмотрено">${getStatusIconSvg('completed', { size: 14, animated: false })}</span>`;
      } else {
        statusIconBadge = `<span class="quick-ep-status-icon is-unwatched" title="Не начата">${getStatusIconSvg('not_started', { size: 13, animated: false })}</span>`;
      }

      return `
        <div class="quick-dropdown-item ${isAct ? 'active' : ''}" data-episode="${ep.episode}" title="${ep.overview ? ep.overview.replace(/"/g, '&quot;') : ''}">
          <div class="quick-item-left" style="min-width: 0; flex: 1;">
            <span class="quick-item-title quick-episode-title" title="${escapeHtml(ep.name)}">${ep.name}</span>
          </div>
          <div class="quick-item-right" style="display: flex; align-items: center; gap: 6px; flex-shrink: 0; margin-left: 10px;">
            ${statusIconBadge}
            <button type="button" class="quick-ep-watch-toggle ${isWatched ? 'active' : ''}" data-toggle-ep="${ep.episode}" title="${isWatched ? 'Отметить непросмотренной' : 'Отметить просмотренной'}">
              ${isWatched ? '✕' : '✓'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    epList.querySelectorAll('.quick-dropdown-item').forEach(item => {
      item.onclick = (e) => {
        if (e.target.closest('.quick-ep-watch-toggle')) return;
        e.stopPropagation();
        const epNum = parseInt(item.dataset.episode, 10);
        selectQuickEpisode(epNum);
        if (epMenu) epMenu.style.display = 'none';
        if (epDropdown) epDropdown.classList.remove('is-open');
        closeOtherQuickDropdowns(null);
      };
    });

    epList.querySelectorAll('.quick-ep-watch-toggle').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const epNum = parseInt(btn.dataset.toggleEp, 10);
        if (curMediaId) {
          const isNowWatched = toggleEpisodeWatched(curMediaId, quickBarActiveSeason, epNum);

          // Проверяем, завершен ли весь сезон
          const currentWatched = getWatchedEpisodes(curMediaId, quickBarActiveSeason);
          const totalEp = currentSeasonObj.episodes_count || (currentSeasonObj.episodes ? currentSeasonObj.episodes.length : 0);
          if (totalEp > 0 && currentWatched.size >= totalEp) {
            setSeasonExplicitStatus(curMediaId, quickBarActiveSeason, 'completed');
          } else if (!isNowWatched && getSeasonExplicitStatus(curMediaId, quickBarActiveSeason) === 'completed') {
            setSeasonExplicitStatus(curMediaId, quickBarActiveSeason, 'watching');
          }

          await syncOverallSeriesProgress(currentMedia);
          renderQuickBarDropdowns();
          showToast(`Серия ${epNum}: ${isNowWatched ? 'отмечена просмотренной' : 'отметка снята'}`, 'info');
        }
      };
    });
  }

  if (epTrigger && !epTrigger.dataset.hasListener) {
    epTrigger.dataset.hasListener = 'true';
    epTrigger.onclick = (e) => {
      e.stopPropagation();
      closeOtherQuickDropdowns('quick-episode-dropdown');
      const isOpen = epMenu.style.display === 'block';
      epMenu.style.display = isOpen ? 'none' : 'block';
      epDropdown.classList.toggle('is-open', !isOpen);
      document.body.classList.toggle('quick-dropdown-active', !isOpen);
      const quickBar = document.getElementById('player-series-quick-bar');
      if (quickBar) quickBar.classList.toggle('has-open-dropdown', !isOpen);
    };
  }

  // 3. Озвучка
  const voiceVal = document.getElementById('quick-voiceover-val');
  const voiceBadge = document.getElementById('quick-voiceover-badge');
  const voiceList = document.getElementById('quick-voiceover-list');
  const voiceDropdown = document.getElementById('quick-voiceover-dropdown');
  const voiceTrigger = document.getElementById('quick-voiceover-trigger');
  const voiceMenu = document.getElementById('quick-voiceover-menu');

  if (voiceDropdown) {
    voiceDropdown.style.display = translations.length > 0 ? '' : 'none';
  }

  let activeTrans = translations.find(t => String(t.id) === String(quickBarActiveTranslationId));
  if (!activeTrans && translations.length > 0) {
    activeTrans = findPreferredVoiceoverMatch(translations) || translations[0];
    if (activeTrans) quickBarActiveTranslationId = activeTrans.id;
  }
  if (activeTrans) {
    quickBarActiveTranslationId = activeTrans.id;
    if (voiceVal) {
      voiceVal.textContent = activeTrans.name;
      voiceVal.title = activeTrans.name;
    }
    if (voiceBadge) {
      const actIsCam = Boolean(
        activeTrans.is_cam_or_ts === true ||
        isCamOrTsClient(activeTrans.name) ||
        isCamOrTsClient(activeTrans.quality) ||
        isBettingAdDubClient(activeTrans.name)
      );
      const actIsVerified4k = Boolean(activeTrans.is_verified_4k === true && !actIsCam);
      if (actIsCam) {
        voiceBadge.style.display = 'inline-block';
        voiceBadge.style.background = 'rgba(245,158,11,0.22)';
        voiceBadge.style.borderColor = '#f59e0b';
        voiceBadge.style.color = '#fbbf24';
        voiceBadge.textContent = CLIENT_TS_SPECIFIC_REGEX.test(`${activeTrans.name} ${activeTrans.quality || ''}`) ? 'TS / Экранка' : 'CAM / Экранка';
      } else if (actIsVerified4k) {
        voiceBadge.style.display = 'inline-block';
        voiceBadge.style.background = '';
        voiceBadge.style.borderColor = '';
        voiceBadge.style.color = '';
        voiceBadge.textContent = '4K UHD';
      } else {
        voiceBadge.style.display = 'none';
        voiceBadge.textContent = '';
      }
    }
  }

  if (voiceList) {
    voiceList.innerHTML = translations.map(t => {
      const isAct = String(t.id) === String(quickBarActiveTranslationId);
      const tIsCam = Boolean(
        t.is_cam_or_ts === true ||
        isCamOrTsClient(t.name) ||
        isCamOrTsClient(t.quality) ||
        isBettingAdDubClient(t.name)
      );
      const tIsVerified4k = Boolean(t.is_verified_4k === true && !tIsCam);
      let pillHtml = '';
      if (tIsCam) {
        const camLbl = CLIENT_TS_SPECIFIC_REGEX.test(`${t.name} ${t.quality || ''}`) ? 'TS / Экранка' : 'CAM / Экранка';
        pillHtml = `<span class="cam-pill" style="background:rgba(245,158,11,0.22);border:1px solid #f59e0b;color:#fbbf24;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:800;">${camLbl}</span>`;
      } else if (tIsVerified4k) {
        pillHtml = '<span class="uhd-pill">4K UHD</span>';
      } else if (t.quality && !/4k|uhd/i.test(String(t.quality))) {
        pillHtml = `<span class="fhd-pill">${escapeHtml(t.quality)}</span>`;
      }
      return `
        <div class="quick-dropdown-item ${isAct ? 'active' : ''}" data-trans-id="${escapeHtml(String(t.id))}" title="${escapeHtml(t.name)}">
          <span class="quick-voice-title">${escapeHtml(t.name)}</span>
          ${pillHtml}
        </div>
      `;
    }).join('');

    voiceList.querySelectorAll('.quick-dropdown-item').forEach(item => {
      item.onclick = (e) => {
        e.stopPropagation();
        const rawId = item.dataset.transId ?? '';
        const tId = /^\d+$/.test(rawId) ? Number(rawId) : rawId;
        selectQuickVoiceover(tId);
        if (voiceMenu) voiceMenu.style.display = 'none';
        if (voiceDropdown) voiceDropdown.classList.remove('is-open');
        closeOtherQuickDropdowns(null);
      };
    });
  }

  if (voiceTrigger && !voiceTrigger.dataset.hasListener) {
    voiceTrigger.dataset.hasListener = 'true';
    voiceTrigger.onclick = (e) => {
      e.stopPropagation();
      closeOtherQuickDropdowns('quick-voiceover-dropdown');
      const isOpen = voiceMenu.style.display === 'block';
      voiceMenu.style.display = isOpen ? 'none' : 'block';
      voiceDropdown.classList.toggle('is-open', !isOpen);
      document.body.classList.toggle('quick-dropdown-active', !isOpen);
      const quickBar = document.getElementById('player-series-quick-bar');
      if (quickBar) quickBar.classList.toggle('has-open-dropdown', !isOpen);
    };
  }

  // 4. Барабан серий и сезонов (3D Wheel Picker)
  const wheelBtn = document.getElementById('quick-wheel-picker-btn');
  if (wheelBtn) {
    wheelBtn.style.display = isMovie ? 'none' : '';
    wheelBtn.onclick = (e) => {
      e.stopPropagation();
      closeOtherQuickDropdowns(null);
      openSeriesWheelModal();
    };
  }

  // 5. Прямое скачивание и выбор потока 4K / FHD (Lift CDN)
  const dlBtn = document.getElementById('quick-lift-download-btn');
  if (dlBtn) {
    dlBtn.style.display = 'none';
    dlBtn.onclick = (e) => {
      e.stopPropagation();
      closeOtherQuickDropdowns(null);
      openLiftDownloadModal();
    };
  }

  updateInPlayerEpisodeInfo();
}

/* ==========================================================================
   3D БАРАБАН ВЫБОРА СЕЗОНА И СЕРИИ (WHEEL PICKER) И ОКНО СКАЧИВАНИЯ LIFT 4K
   ========================================================================== */
let tempWheelSeason = 1;
let tempWheelEpisode = 1;

export function openSeriesWheelModal() {
  const modal = document.getElementById('series-wheel-modal');
  const seasonScroll = document.getElementById('wheel-season-scroll');
  const epScroll = document.getElementById('wheel-episode-scroll');
  const summaryEl = document.getElementById('wheel-selected-summary');
  const applyBtn = document.getElementById('series-wheel-apply-btn');
  const closeBtn = document.getElementById('close-series-wheel-modal');
  if (!modal || !seasonScroll || !epScroll) return;

  const seasons = (quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0)
    ? quickBarSeriesData.seasons
    : [{ season: 1, name: 'Сезон 1', episodes: Array.from({ length: 8 }, (_, i) => ({ episode: i + 1, name: `${i + 1} серия` })) }];
  sortSeasonsAndEpisodes(seasons);

  tempWheelSeason = quickBarActiveSeason || seasons[0].season || 1;
  tempWheelEpisode = quickBarActiveEpisode || 1;

  const updateWheelSummary = () => {
    const sObj = seasons.find(s => Number(s.season) === Number(tempWheelSeason)) || seasons[0];
    const epObj = (sObj?.episodes || []).find(e => Number(e.episode) === Number(tempWheelEpisode));
    if (summaryEl) {
      summaryEl.textContent = `Сезон ${tempWheelSeason} - ${epObj?.name || `Серия ${tempWheelEpisode}`}`;
    }
  };

  const renderWheelEpisodes = (seasonNum) => {
    const sObj = seasons.find(s => Number(s.season) === Number(seasonNum)) || seasons[0];
    const eps = (sObj && Array.isArray(sObj.episodes) && sObj.episodes.length > 0)
      ? sObj.episodes
      : Array.from({ length: sObj?.episodes_count || 8 }, (_, i) => ({ episode: i + 1, name: `${i + 1} серия` }));

    if (!eps.some(e => Number(e.episode) === Number(tempWheelEpisode))) {
      tempWheelEpisode = eps[0]?.episode || 1;
    }

    const watchedSet = currentMedia?.id ? getWatchedEpisodes(currentMedia.id, seasonNum) : new Set();

    epScroll.innerHTML = eps.map(ep => {
      const isAct = Number(ep.episode) === Number(tempWheelEpisode);
      const isW = watchedSet.has(Number(ep.episode));
      return `
        <button type="button" class="wheel-picker-item ${isAct ? 'active' : ''} ${isW ? 'watched' : ''}" data-wheel-ep="${ep.episode}">
          <span class="wheel-item-num">${ep.episode} серия</span>
          <span class="wheel-item-sub">${escapeHtml(ep.name && ep.name !== `${ep.episode} серия` ? ep.name : (isW ? '✓ Просмотрено' : 'HD / 4K'))}</span>
        </button>
      `;
    }).join('');

    epScroll.querySelectorAll('.wheel-picker-item').forEach(btn => {
      btn.onclick = () => {
        tempWheelEpisode = parseInt(btn.dataset.wheelEp, 10) || 1;
        epScroll.querySelectorAll('.wheel-picker-item').forEach(b => b.classList.toggle('active', b === btn));
        btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        updateWheelSummary();
      };
    });

    requestAnimationFrame(() => {
      const actEl = epScroll.querySelector('.wheel-picker-item.active');
      if (actEl) actEl.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
  };

  seasonScroll.innerHTML = seasons.map(s => {
    const isAct = Number(s.season) === Number(tempWheelSeason);
    const epCount = s.episodes_count || (s.episodes ? s.episodes.length : 0);
    return `
      <button type="button" class="wheel-picker-item ${isAct ? 'active' : ''}" data-wheel-season="${s.season}">
        <span class="wheel-item-num">Сезон ${s.season}</span>
        <span class="wheel-item-sub">${epCount ? `${epCount} сер.` : ''}</span>
      </button>
    `;
  }).join('');

  seasonScroll.querySelectorAll('.wheel-picker-item').forEach(btn => {
    btn.onclick = () => {
      tempWheelSeason = parseInt(btn.dataset.wheelSeason, 10) || 1;
      seasonScroll.querySelectorAll('.wheel-picker-item').forEach(b => b.classList.toggle('active', b === btn));
      btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      renderWheelEpisodes(tempWheelSeason);
      updateWheelSummary();
    };
  });

  renderWheelEpisodes(tempWheelSeason);
  updateWheelSummary();
  modal.style.display = 'flex';

  requestAnimationFrame(() => {
    const actS = seasonScroll.querySelector('.wheel-picker-item.active');
    if (actS) actS.scrollIntoView({ behavior: 'instant', block: 'center' });
  });

  const wheelCloseBtn = closeBtn || document.getElementById('series-wheel-close-btn');
  const cancelBtn = document.getElementById('series-wheel-cancel-btn');
  if (wheelCloseBtn) {
    wheelCloseBtn.onclick = () => { modal.style.display = 'none'; };
  }
  if (cancelBtn) {
    cancelBtn.onclick = () => { modal.style.display = 'none'; };
  }
  modal.onclick = (e) => {
    if (e.target === modal) modal.style.display = 'none';
  };
  if (applyBtn) {
    applyBtn.onclick = async () => {
      modal.style.display = 'none';
      if (Number(tempWheelSeason) !== Number(quickBarActiveSeason)) {
        await selectQuickSeason(tempWheelSeason);
      }
      selectQuickEpisode(tempWheelEpisode);
    };
  }
}

export async function openLiftDownloadModal() {
  const modal = document.getElementById('lift-download-modal');
  const subtitleEl = document.getElementById('lift-download-subtitle');
  const externalBar = document.getElementById('lift-download-external-bar');
  const qualitiesGrid = document.getElementById('lift-download-qualities-grid');
  const voicesList = document.getElementById('lift-download-voiceovers-list');
  const subsRow = document.getElementById('lift-download-subtitles-row');
  const subsList = document.getElementById('lift-download-subtitles-list');
  const closeBtn = document.getElementById('close-lift-download-modal') || document.getElementById('lift-download-close-btn');
  if (!modal || !qualitiesGrid) return;

  modal.style.display = 'flex';
  if (closeBtn) closeBtn.onclick = () => { modal.style.display = 'none'; };
  modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

  const copyStreamText = async (textToCopy, btnEl, toastMessage) => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = textToCopy;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (__) { /* storm-monolith handled */ void __; }
      ta.remove();
    }
    if (btnEl) {
      const origHtml = btnEl.dataset.origHtml || btnEl.innerHTML;
      btnEl.dataset.origHtml = origHtml;
      btnEl.innerHTML = `${_ico('check-circle', 13)} Скопировано!`;
      setTimeout(() => { btnEl.innerHTML = origHtml; }, 1800);
    }
    showToast(toastMessage || 'Прямая ссылка скопирована в буфер обмена!', 'success');
  };

  const cleanT = cleanVideoTitle(currentMedia?.title || 'Видео');
  const isSer = checkIfMediaIsSeries(currentMedia);
  const fullMediaLabel = isSer
    ? `${cleanT} S${String(quickBarActiveSeason || 1).padStart(2, '0')}E${String(quickBarActiveEpisode || 1).padStart(2, '0')}`
    : `${cleanT}${currentMedia?.year ? ` (${currentMedia.year})` : ''}`;

  if (subtitleEl) {
    subtitleEl.textContent = isSer
      ? `${cleanT} - Сезон ${quickBarActiveSeason}, Серия ${quickBarActiveEpisode} - Прямые потоки .m3u8 / .mpd для VLC, IINA, PotPlayer и субтитры .vtt`
      : `${cleanT} (${currentMedia?.year || ''}) - Прямые потоки 4K VP9/AV1 (.mpd) и Full HD (.m3u8) без рекламы + субтитры .vtt`;
  }

  if (externalBar) externalBar.style.display = 'none';
  qualitiesGrid.innerHTML = `
    <div style="grid-column: 1 / -1; text-align: center; padding: 26px; color: var(--text-muted);">
      <div class="storm-spinner" style="margin: 0 auto 10px;"></div>
      Извлечение прямых потоков 4K UHD / 1080p (.m3u8 / .mpd), студийных аудиодорожек и файлов субтитров .vtt...
    </div>
  `;
  if (voicesList) voicesList.innerHTML = '';
  if (subsRow) subsRow.style.display = 'none';

  try {
    const rawLiftId = currentMedia?.lift_id || (String(currentMedia?.id || '').startsWith('lift_') ? String(currentMedia.id).replace(/^lift_/i, '') : '');
    const params = new URLSearchParams({
      title: cleanT,
      original_title: currentMedia?.original_title || '',
      year: String(currentMedia?.year || ''),
      lift_id: String(rawLiftId || ''),
      is_series: isSer ? '1' : '0',
      season: String(quickBarActiveSeason || 1),
      episode: String(quickBarActiveEpisode || 1)
    });

    const res = await fetch(`/api/player/lift-download-options?${params.toString()}`);
    const data = await res.json();

    if (!data || !data.success) {
      qualitiesGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 22px; color: var(--text-secondary);">
          Прямые потоки Lift CDN для данного релиза сейчас недоступны. Вы можете использовать встроенный плеер FanFilm 4K или Kinobox.
        </div>
      `;
      return;
    }

    const qualities = Array.isArray(data.qualities) ? data.qualities : [];
    const voiceovers = Array.isArray(data.voiceovers) ? data.voiceovers : [];
    const subtitles = Array.isArray(data.subtitles) ? data.subtitles : [];

    if (qualities.length === 0 && data.hlsUrl) {
      qualities.push({
        height: 1080,
        label: '1080p Full HD (Master HLS)',
        resolution: '1920x1080',
        bandwidth: 6500000,
        url: data.hlsUrl,
        hlsUrl: data.hlsUrl,
        dashUrl: data.dashUrl || '',
        type: 'hls',
        is_4k: false
      });
    }

    const bestHlsStream = qualities.find(q => q.hlsUrl && q.hlsUrl.includes('x-bc.interkh.com'))?.hlsUrl
      || qualities.find(q => q.hlsUrl)?.hlsUrl
      || data.hlsMasterUrl
      || data.hlsUrl
      || qualities[0]?.url
      || '';
    const bestDashStream = data.dashManifestUrl || data.dashUrl || qualities.find(q => q.dashUrl)?.dashUrl || '';
    const activeVoiceLabel = getPreferredVoiceover() || voiceovers[0]?.name || 'Дубляж';

    if (externalBar && (bestHlsStream || bestDashStream)) {
      const playlistDownloadHref = `/api/player/lift-playlist.m3u8?url=${encodeURIComponent(bestHlsStream || bestDashStream)}&title=${encodeURIComponent(fullMediaLabel)}&quality=${encodeURIComponent(qualities[0]?.height ? `${qualities[0].height}p` : '4K_FHD')}&voice=${encodeURIComponent(activeVoiceLabel)}`;
      externalBar.style.display = 'block';
      externalBar.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
            <span style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 800; color: #38bdf8;">${_ico('bolt', 14)} Внешние плееры (VLC / IINA / PotPlayer) и прямые ссылки в 1 клик</span>
            <span style="font-size: 11px; color: var(--text-muted);">Для ПК и Smart TV</span>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px;">
            ${bestHlsStream ? `
              <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="lift-copy-master-m3u8-btn" data-stream-url="${escapeHtml(bestHlsStream)}" title="В один клик скопировать прямую ссылку на поток .m3u8">
                ${_ico('copy', 13)} Скопировать .m3u8
              </button>
            ` : ''}
            ${bestDashStream ? `
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="lift-copy-master-mpd-btn" data-stream-url="${escapeHtml(bestDashStream)}" style="border-color: rgba(168, 85, 247, 0.45);" title="В один клик скопировать прямую ссылку на поток .mpd (DASH VP9/AV1)">
                ${_ico('copy', 13)} Скопировать .mpd (DASH)
              </button>
            ` : ''}
            <a href="vlc://${escapeHtml(bestHlsStream || bestDashStream)}" class="storm-btn storm-btn-secondary storm-btn-sm" style="text-decoration: none; border-color: rgba(249, 115, 22, 0.45);" title="Открыть прямой поток в VLC Media Player">
              <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ico-orange, #fb923c);flex-shrink:0;"></span> VLC
            </a>
            <a href="iina://weblink?url=${encodeURIComponent(bestHlsStream || bestDashStream)}" class="storm-btn storm-btn-secondary storm-btn-sm" style="text-decoration: none; border-color: rgba(168, 85, 247, 0.45);" title="Открыть прямой поток в IINA (macOS)">
              <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ico-violet, #c084fc);flex-shrink:0;"></span> IINA
            </a>
            <a href="potplayer://${escapeHtml(bestHlsStream || bestDashStream)}" class="storm-btn storm-btn-secondary storm-btn-sm" style="text-decoration: none; border-color: rgba(59, 130, 246, 0.45);" title="Открыть прямой поток в PotPlayer (Windows)">
              <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ico-sky, #38bdf8);flex-shrink:0;"></span> PotPlayer
            </a>
            <a href="${escapeHtml(playlistDownloadHref)}" download class="storm-btn storm-btn-secondary storm-btn-sm" style="text-decoration: none; border-color: rgba(16, 185, 129, 0.45);" title="Скачать готовый файл плейлиста .m3u для запуска на ПК или Smart TV">
              ${_ico('download', 13)} Плейлист .m3u
            </a>
            <a href="/api/player/lift-muxed-playlist.m3u8?${params.toString()}&quality=${encodeURIComponent(qualities[0]?.height || 1080)}&voice=${encodeURIComponent(activeVoiceLabel)}" download class="storm-btn storm-btn-primary storm-btn-sm" style="text-decoration: none; background: linear-gradient(135deg, #10b981, #0284c7);" title="Скачать единый мульти-плейлист .m3u8 со встроенными аудиодорожками и всеми субтитрами .vtt">
              ${_ico('package', 13)} Мульти-плейлист (Аудио + Субтитры .m3u8)
            </a>
          </div>
        </div>
      `;

      const copyM3u8Btn = externalBar.querySelector('#lift-copy-master-m3u8-btn');
      if (copyM3u8Btn) {
        copyM3u8Btn.onclick = () => copyStreamText(
          copyM3u8Btn.dataset.streamUrl,
          copyM3u8Btn,
          'Прямая ссылка .m3u8 скопирована! Вставьте её в VLC, IINA или PotPlayer (Ctrl+V)'
        );
      }
      const copyMpdBtn = externalBar.querySelector('#lift-copy-master-mpd-btn');
      if (copyMpdBtn) {
        copyMpdBtn.onclick = () => copyStreamText(
          copyMpdBtn.dataset.streamUrl,
          copyMpdBtn,
          'Прямая ссылка .mpd (DASH) скопирована! Вставьте её в VLC, IINA или PotPlayer'
        );
      }
    }

    qualitiesGrid.innerHTML = qualities.map(q => {
      const mbps = q.bandwidth ? `${(q.bandwidth / 1000000).toFixed(1)} Мбит/с` : (q.is_4k ? '18.5 Мбит/с' : '6.8 Мбит/с');
      const badgeText = q.is_4k ? '4K UHD - VP9/AV1' : `${q.height}p - ${escapeHtml(q.codec || 'HLS')}`;
      const hlsTarget = q.hlsUrl || (q.protocol === 'hls' ? q.url : '') || bestHlsStream;
      const dashTarget = q.dashUrl || (q.protocol === 'dash' ? q.url : '') || '';
      const primaryTarget = hlsTarget || dashTarget || q.url;
      const m3uCardHref = `/api/player/lift-playlist.m3u8?url=${encodeURIComponent(primaryTarget)}&title=${encodeURIComponent(fullMediaLabel)}&quality=${encodeURIComponent(`${q.height}p`)}&voice=${encodeURIComponent(activeVoiceLabel)}`;

      return `
        <div class="lift-quality-card ${q.is_4k ? 'is-uhd' : ''}">
          <div class="lift-quality-card-top">
            <span class="lift-quality-title">${escapeHtml(q.label || `${q.height}p`)}</span>
            <span class="lift-quality-badge ${q.is_4k ? 'uhd' : ''}">${badgeText}</span>
          </div>
          <div class="lift-quality-meta">
            <span>Разрешение: <strong>${escapeHtml(q.resolution || `${q.height}p`)}</strong></span>
            <span>Битрейт: <strong>${mbps}</strong></span>
          </div>
          <div class="lift-quality-actions" style="display: flex; flex-wrap: wrap; gap: 6px;">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm lift-play-quality-btn" data-q-height="${q.height}" data-q-url="${escapeHtml(primaryTarget)}">
              ${_ico('play', 12)} Смотреть ${q.height}p
            </button>
            ${hlsTarget ? `
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm lift-copy-stream-btn" data-q-url="${escapeHtml(hlsTarget)}" data-q-ext=".m3u8" title="В один клик скопировать прямую ссылку .m3u8 для VLC / IINA / PotPlayer">
                ${_ico('copy', 12)} .m3u8
              </button>
            ` : ''}
            ${dashTarget ? `
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm lift-copy-stream-btn" data-q-url="${escapeHtml(dashTarget)}" data-q-ext=".mpd" title="В один клик скопировать прямую ссылку .mpd (DASH) для VLC / IINA / PotPlayer">
                ${_ico('copy', 12)} .mpd
              </button>
            ` : ''}
            <a href="${escapeHtml(m3uCardHref)}" download class="storm-btn storm-btn-secondary storm-btn-sm" style="text-decoration:none;" title="Скачать плейлист .m3u для VLC / PotPlayer / Smart TV">
              ${_ico('download', 12)} .m3u
            </a>
          </div>
        </div>
      `;
    }).join('');

    qualitiesGrid.querySelectorAll('.lift-play-quality-btn').forEach(btn => {
      btn.onclick = () => {
        const qHeight = parseInt(btn.dataset.qHeight, 10) || 1080;
        modal.style.display = 'none';
        const liftPlayer = currentPlayers?.find(p => p.id === 'lift_adfree');
        if (liftPlayer && currentActivePlayer?.id !== 'lift_adfree') {
          selectPlayer(liftPlayer);
          setTimeout(() => {
            const ifr = document.querySelector('.cinema-player-iframe');
            if (ifr && ifr.contentWindow) {
              ifr.contentWindow.postMessage({ type: 'STORM_SET_QUALITY', quality: qHeight }, '*');
            }
          }, 1500);
        } else {
          const ifr = document.querySelector('.cinema-player-iframe');
          if (ifr && ifr.contentWindow) {
            ifr.contentWindow.postMessage({ type: 'STORM_SET_QUALITY', quality: qHeight }, '*');
          }
        }
        showToast(`Включено качество ${qHeight}p в плеере Lift 4K`, 'success');
      };
    });

    qualitiesGrid.querySelectorAll('.lift-copy-stream-btn').forEach(btn => {
      btn.onclick = () => {
        const streamUrl = btn.dataset.qUrl || '';
        const ext = btn.dataset.qExt || '.m3u8';
        copyStreamText(
          streamUrl,
          btn,
          `Прямая ссылка на поток (${ext}) скопирована! Вставьте её в VLC, IINA или PotPlayer`
        );
      };
    });

    if (voicesList && voiceovers.length > 0) {
      const savedPref = getPreferredVoiceover() || '';
      voicesList.innerHTML = voiceovers.map((v, vIdx) => {
        const isAct = savedPref ? v.name.toLowerCase().includes(savedPref.toLowerCase()) : vIdx === 0;
        return `
          <div style="display: inline-flex; align-items: center; gap: 4px;">
            <button type="button" class="storm-chip lift-voice-chip ${isAct ? 'active' : ''}" data-voice-name="${escapeHtml(v.name)}">
              ${_ico('mic', 13)} ${escapeHtml(v.name)}
            </button>
            ${v.hlsUri ? `
              <button type="button" class="storm-chip lift-copy-audio-btn" data-audio-url="${escapeHtml(v.hlsUri)}" data-voice-name="${escapeHtml(v.name)}" title="Скопировать прямую ссылку .m3u8 на аудиодорожку «${escapeHtml(v.name)}»" style="padding: 4px 8px; font-size: 11px;">
                ${_ico('copy', 12)} .m3u8
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      voicesList.querySelectorAll('.lift-voice-chip').forEach(chip => {
        chip.onclick = () => {
          const vName = chip.dataset.voiceName || '';
          voicesList.querySelectorAll('.lift-voice-chip').forEach(c => c.classList.toggle('active', c === chip));
          savePreferredVoiceover(vName);
          const ifr = document.querySelector('.cinema-player-iframe');
          if (ifr && ifr.contentWindow) {
            ifr.contentWindow.postMessage({ type: 'STORM_SET_AUDIO', name: vName }, '*');
          }
          const voiceVal = document.getElementById('quick-voiceover-val');
          if (voiceVal) voiceVal.textContent = vName;
          showToast(`Выбрана студийная озвучка: ${vName}`, 'info');
        };
      });

      voicesList.querySelectorAll('.lift-copy-audio-btn').forEach(btn => {
        btn.onclick = () => {
          copyStreamText(
            btn.dataset.audioUrl,
            btn,
            `Аудиопоток .m3u8 (${btn.dataset.voiceName || 'Озвучка'}) скопирован!`
          );
        };
      });
    }

    if (subsRow && subsList && subtitles.length > 0) {
      subsRow.style.display = 'block';
      subsList.innerHTML = [
        `<button type="button" class="storm-chip lift-sub-chip" data-sub-label="">${_ico('ban', 12)} Выкл</button>`,
        ...subtitles.map(s => {
          const subLabel = s.label || s.name || 'Субтитры';
          const subUrl = s.url || s.src || '';
          const subFilename = `${fullMediaLabel}_${subLabel}.vtt`;
          const downloadProxyUrl = subUrl
            ? `/api/player/lift-subtitle.vtt?url=${encodeURIComponent(subUrl)}&filename=${encodeURIComponent(subFilename)}`
            : '';
          return `
            <div style="display:inline-flex;align-items:center;gap:4px;background:var(--hyp-surf-2, var(--bg-tertiary));padding:3px 6px;border-radius:6px;border:1px solid var(--hyp-border, var(--border-subtle));">
              <button type="button" class="storm-chip lift-sub-chip" data-sub-label="${escapeHtml(subLabel)}" title="Включить субтитры в плеере">
                ${_ico('chat', 12)} ${escapeHtml(subLabel)}
              </button>
              ${downloadProxyUrl ? `
                <a href="${escapeHtml(downloadProxyUrl)}" download="${escapeHtml(subFilename)}" class="storm-chip" title="Скачать отдельный файл субтитров .vtt для VLC / IINA / PotPlayer" style="text-decoration:none;padding:4px 8px;background:rgba(16,185,129,0.18);border-color:rgba(16,185,129,0.4);color:#10b981;font-weight:700;">
                  ${_ico('download', 12)} Скачать .vtt
                </a>
                <button type="button" class="storm-chip lift-copy-sub-btn" data-sub-url="${escapeHtml(subUrl)}" data-sub-label="${escapeHtml(subLabel)}" title="Скопировать прямую ссылку на файл субтитров .vtt" style="padding:4px 8px;">
                  ${_ico('copy', 12)} .vtt
                </button>
              ` : ''}
            </div>
          `;
        })
      ].join('');

      subsList.querySelectorAll('.lift-sub-chip').forEach(chip => {
        chip.onclick = () => {
          const sLabel = chip.dataset.subLabel || '';
          subsList.querySelectorAll('.lift-sub-chip').forEach(c => c.classList.toggle('active', c === chip));
          const ifr = document.querySelector('.cinema-player-iframe');
          if (ifr && ifr.contentWindow) {
            ifr.contentWindow.postMessage({ type: 'STORM_SET_SUBTITLE', name: sLabel }, '*');
          }
          showToast(sLabel ? `Включены субтитры: ${sLabel}` : 'Субтитры отключены', 'info');
        };
      });

      subsList.querySelectorAll('.lift-copy-sub-btn').forEach(btn => {
        btn.onclick = () => {
          copyStreamText(
            btn.dataset.subUrl,
            btn,
            `Прямая ссылка на субтитры .vtt (${btn.dataset.subLabel || ''}) скопирована!`
          );
        };
      });
    }
  } catch (err) {
    qualitiesGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:20px;color:var(--color-red);">Ошибка получения потоков: ${escapeHtml(err.message)}</div>`;
  }
}

function closeOtherQuickDropdowns(activeDropdownId) {
  const quickBar = document.getElementById('player-series-quick-bar');
  const ids = ['quick-season-dropdown', 'quick-episode-dropdown', 'quick-voiceover-dropdown'];
  ids.forEach(id => {
    if (id !== activeDropdownId) {
      const dd = document.getElementById(id);
      if (dd) {
        dd.classList.remove('is-open');
        const m = dd.querySelector('.quick-dropdown-menu');
        if (m) m.style.display = 'none';
      }
    }
  });

  if (quickBar) {
    const hasAnyOpen = ids.some(id => (id === activeDropdownId && document.getElementById(id)?.classList.contains('is-open')));
    quickBar.classList.toggle('has-open-dropdown', hasAnyOpen);
  }

  document.querySelectorAll('.quick-status-custom-dropdown.is-open').forEach(dd => {
    dd.classList.remove('is-open');
  });

  const portal = document.getElementById('quick-status-floating-portal');
  if (portal) {
    portal.style.display = 'none';
    portal.dataset.currentSeason = '';
  }

  if (!activeDropdownId) {
    document.body.classList.remove('quick-dropdown-active');
  }
}

function setupQuickBarOutsideListeners() {
  if (document.body.dataset.hasQuickBarListener) return;
  document.body.dataset.hasQuickBarListener = 'true';

  document.addEventListener('click', (e) => {
    const portal = document.getElementById('quick-status-floating-portal');
    if (!e.target.closest('.quick-status-custom-dropdown') && (!portal || !portal.contains(e.target))) {
      document.querySelectorAll('.quick-status-custom-dropdown.is-open').forEach(dd => {
        dd.classList.remove('is-open');
      });
      if (portal) {
        portal.style.display = 'none';
        portal.dataset.currentSeason = '';
      }
    }
    const quickBar = document.getElementById('player-series-quick-bar');
    if (quickBar && !quickBar.contains(e.target) && (!portal || !portal.contains(e.target))) {
      closeOtherQuickDropdowns(null);
    }
  });
}

async function updateQuickIframeSrc(opts = {}) {
  const voiceOnly = Boolean(opts && opts.voiceOnly);
  const activePlayerId = currentActivePlayer?.id || '';
  const isUsingNativeAnimePlayer = !activePlayerId || activePlayerId === 'anilibria_hls' || (activePlayerId.startsWith('anixart_') && activePlayerId !== 'anixart_stream');
  if (quickBarSeriesData?.isAnime && isUsingNativeAnimePlayer) {
    if (quickBarSeriesData.animeSource === 'anilibria') {
      const seasonObj = (currentMedia?.seasons || []).find(s => Number(s.season_number) === Number(quickBarActiveSeason));
      const eps = (seasonObj && Array.isArray(seasonObj.episodes) && seasonObj.episodes.length > 0)
        ? seasonObj.episodes
        : (currentMedia?.episodes || []);
      const epObj = eps.find(e => Number(e.ordinal || e.episode_number || 1) === Number(quickBarActiveEpisode)) || eps[quickBarActiveEpisode - 1];
      if (epObj) {
        currentEpisodeIndex = quickBarActiveEpisode;
        const { url: streamUrl, directFallbackUrl } = buildAniLibriaStreamUrl(epObj);
        if (streamUrl) playStreamUrl(streamUrl, { directFallbackUrl });
        if (!applyEpisodeSkipIntervalsIfPresent(epObj, 'Опенинг AniLibria')) {
          loadSkipTimes(seasonObj?.release_id || currentMedia?.id, quickBarActiveEpisode);
        }
      }
    } else if (quickBarSeriesData.animeSource === 'anixart') {
      const epObj = (currentEpisodes || []).find(e => (e.position || 1) === quickBarActiveEpisode) || currentEpisodes?.[quickBarActiveEpisode - 1];
      if (epObj) {
        currentEpisodeIndex = quickBarActiveEpisode;
        playAnixartEpisode(epObj);
        loadSkipTimes(currentMedia?.id, quickBarActiveEpisode);
      }
    }
    return;
  }

  // 0.5. AnimeVost Direct MP4: прямое переключение серии и таймкодов OP/ED
  if (activePlayerId === 'animevost_mp4' && Array.isArray(currentActivePlayer?.episodes) && currentActivePlayer.episodes.length > 0) {
    const avEp = currentActivePlayer.episodes.find(e => Number(e.episode ?? e.number ?? e.ordinal) === Number(quickBarActiveEpisode))
      || currentActivePlayer.episodes[Math.max(0, Number(quickBarActiveEpisode) - 1)];
    if (avEp) {
      const rawMp4 = String(avEp.url || avEp.mp4_hd || avEp.hd || avEp.mp4_sd || avEp.sd || '').trim();
      if (rawMp4) {
        const proxiedMp4 = rawMp4.startsWith('/api/stream/chunk-proxy')
          ? rawMp4
          : (rawMp4.startsWith('http') ? `/api/stream/chunk-proxy?url=${encodeURIComponent(rawMp4)}` : rawMp4);
        currentEpisodeIndex = quickBarActiveEpisode;
        playStreamUrl(proxiedMp4, {
          isDirectMp4: true,
          skipStart: avEp.skip_start ?? currentActivePlayer.skip_start,
          skipEnd: avEp.skip_end ?? currentActivePlayer.skip_end,
          endingStart: avEp.ending_start ?? currentActivePlayer.ending_start,
          endingEnd: avEp.ending_end ?? currentActivePlayer.ending_end
        });
        showToast(`AnimeVost MP4: Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
        updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
        highlightActiveEpisodeInGrid(quickBarActiveEpisode);
        updateInPlayerEpisodeInfo();
        return;
      }
    }
  }

  // 0.6. Vidlink.pro: обновление /tv/{tmdbId}/{season}/{episode}
  if (activePlayerId === 'vidlink_player') {
    const iframe = document.querySelector('.cinema-player-iframe');
    const tmdbForVidlink = currentActivePlayer?.tmdb_id || currentMedia?.tmdb_id || String(currentMedia?.id || '').replace(/^tmdb_(?:movie_|tv_|up_)?/i, '');
    if (iframe && /^\d+$/.test(String(tmdbForVidlink || ''))) {
      const nextVidlinkUrl = `https://vidlink.pro/tv/${encodeURIComponent(tmdbForVidlink)}/${quickBarActiveSeason}/${quickBarActiveEpisode}?autoplay=false`;
      replaceIframeSrcNoHistory(iframe, nextVidlinkUrl);
      if (currentActivePlayer) currentActivePlayer.url = nextVidlinkUrl;
      showToast(`Vidlink.pro: Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
      updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
      highlightActiveEpisodeInGrid(quickBarActiveEpisode);
      updateInPlayerEpisodeInfo();
      return;
    }
  }

  const cleanT = cleanVideoTitle(currentMedia?.title || '');
  const curSeasonObj = quickBarSeriesData?.seasons?.find(s => s.season === quickBarActiveSeason);
  const curEpObj = curSeasonObj?.episodes?.find(e => e.episode === quickBarActiveEpisode);
  const isVideoElementActive = !!document.getElementById('storm-video-player');

  // 1. RuTube HLS (Прямой поток без рекламы и рекомендаций)
  if (activePlayerId === 'rutube_direct_hls' || (isVideoElementActive && (activePlayerId.includes('rutube') || currentMedia?.rutube_id))) {
    try {
      const epRutubeId = curEpObj?.rutube_id || '';
      const epEmbedUrl = curEpObj?.embed_url || '';
      const res = await fetch(`/api/media/rutube-episode?title=${encodeURIComponent(cleanT)}&season=${quickBarActiveSeason}&episode=${quickBarActiveEpisode}&rutube_id=${encodeURIComponent(epRutubeId)}&embed_url=${encodeURIComponent(epEmbedUrl)}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.hls_url) {
          playStreamUrl(data.hls_url);
          showToast(`${cleanT}: Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
          updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
          highlightActiveEpisodeInGrid(quickBarActiveEpisode);
          updateInPlayerEpisodeInfo();
          return;
        } else if (data && data.embed_url) {
          playStreamUrl(data.embed_url);
          showToast(`${cleanT}: Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
          updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
          highlightActiveEpisodeInGrid(quickBarActiveEpisode);
          updateInPlayerEpisodeInfo();
          return;
        }
      }
    } catch (err) {
      console.warn('RuTube HLS episode switch error:', err);
    }
  }

  // 2. RuTube Stream (Iframe)
  if (activePlayerId === 'rutube_stream' || activePlayerId.includes('rutube')) {
    const iframe = document.querySelector('.cinema-player-iframe');
    if (iframe) {
      try {
        const epRutubeId = curEpObj?.rutube_id || '';
        const epEmbedUrl = curEpObj?.embed_url || '';
        if (epEmbedUrl) {
          replaceIframeSrcNoHistory(iframe, epEmbedUrl);
          showToast(`RuTube: Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
          updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
          highlightActiveEpisodeInGrid(quickBarActiveEpisode);
          updateInPlayerEpisodeInfo();
          return;
        }
        const res = await fetch(`/api/media/rutube-episode?title=${encodeURIComponent(cleanT)}&season=${quickBarActiveSeason}&episode=${quickBarActiveEpisode}&rutube_id=${encodeURIComponent(epRutubeId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.embed_url) {
            replaceIframeSrcNoHistory(iframe, data.embed_url);
            showToast(`RuTube: Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
            updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
            highlightActiveEpisodeInGrid(quickBarActiveEpisode);
            updateInPlayerEpisodeInfo();
            return;
          }
        }
      } catch (e) { /* storm-monolith handled */ void e; }
    }
  }

  // 3. VK Видео
  if (activePlayerId.startsWith('vk')) {
    const iframe = document.querySelector('.cinema-player-iframe');
    if (iframe) {
      try {
        const res = await fetch(`/api/media/vk-episode?title=${encodeURIComponent(cleanT)}&season=${quickBarActiveSeason}&episode=${quickBarActiveEpisode}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.embed_url) {
            replaceIframeSrcNoHistory(iframe, data.embed_url);
            showToast(`VK Видео: Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
            updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
            highlightActiveEpisodeInGrid(quickBarActiveEpisode);
            updateInPlayerEpisodeInfo();
            return;
          }
        }
      } catch (e) { /* storm-monolith handled */ void e; }
    }
  }

  // 3.5. Прямой HLS поток с несколькими аудиодорожками
  if (voiceOnly && window._stormHls && Array.isArray(window._stormHls.audioTracks) && window._stormHls.audioTracks.length > 1) {
    const transPool = curEpObj?.translations || currentMedia?.realAudioTracks || [];
    const activeIdx = transPool.findIndex(t => String(t.id) === String(quickBarActiveTranslationId));
    const hlsTrack = activeIdx >= 0 ? activeIdx : parseInt(String(quickBarActiveTranslationId || '').replace(/^hls_vo_/, ''), 10);
    if (!isNaN(hlsTrack) && hlsTrack >= 0 && hlsTrack < window._stormHls.audioTracks.length) {
      window._stormHls.audioTrack = hlsTrack;
    }
    return;
  }

  // 4. Lift 4K / Kodik / FanFilm Iframe
  const iframe = document.querySelector('.cinema-player-iframe');
  if (iframe) {
    const transPool = (curEpObj?.translations && curEpObj.translations.length > 0)
      ? curEpObj.translations
      : (currentMedia?.realAudioTracks || currentMedia?.translations || []);
    const activeTransIdx = transPool.findIndex(t => String(t.id) === String(quickBarActiveTranslationId));
    const activeTransObj = activeTransIdx >= 0 ? transPool[activeTransIdx] : null;
    const activeVoiceName = activeTransObj?.name || '';

    const setOrReplaceQueryParam = (rawUrl, key, val) => {
      if (!rawUrl || !val) return rawUrl;
      const encKey = encodeURIComponent(key);
      const encVal = encodeURIComponent(val);
      const re = new RegExp(`([?&])${encKey}=[^&]*`, 'i');
      if (re.test(rawUrl)) {
        return rawUrl.replace(re, `$1${encKey}=${encVal}`);
      }
      return rawUrl + (rawUrl.includes('?') ? '&' : '?') + `${encKey}=${encVal}`;
    };

    const isLiftSrc = activeIframeIsLift || activePlayerId === 'lift_adfree' || (quickBarBaseUrl && quickBarBaseUrl.includes('/api/player/lift-embed')) || (iframe.src && iframe.src.includes('/api/player/lift-embed'));
    if (isLiftSrc) {
      try {
        if (activeVoiceName) {
          const trackIndex = activeTransIdx >= 0 ? activeTransIdx : 0;
          iframe.contentWindow?.postMessage({ type: 'STORM_SET_AUDIO', name: activeVoiceName, index: trackIndex }, '*');
          iframe.contentWindow?.postMessage({ req: 'setting set', key: 'sound', value: activeVoiceName }, '*');
        }
      } catch (_) { /* storm-monolith handled */ void _; }

      if (voiceOnly) {
        if (currentActivePlayer && currentActivePlayer.url && activeVoiceName) {
          currentActivePlayer.url = setOrReplaceQueryParam(currentActivePlayer.url, 'voice', activeVoiceName);
        }
        return;
      }

      if (quickBarSeriesData?.type !== 'movie') {
        let curSrc = iframe.src || (currentActivePlayer?.url || quickBarBaseUrl || '');
        if (curSrc) {
          let newUrl = curSrc;
          if (newUrl.includes('season=') || newUrl.includes('episode=')) {
            newUrl = newUrl.replace(/([?&])season=\d+/g, `$1season=${quickBarActiveSeason}`);
            newUrl = newUrl.replace(/([?&])episode=\d+/g, `$1episode=${quickBarActiveEpisode}`);
          } else {
            newUrl += (newUrl.includes('?') ? '&' : '?') + `season=${quickBarActiveSeason}&episode=${quickBarActiveEpisode}`;
          }
          if (activeVoiceName) {
            newUrl = setOrReplaceQueryParam(newUrl, 'voice', activeVoiceName);
          }
          newUrl = appendLiftPlaybackParams(newUrl);
          if (currentActivePlayer && currentActivePlayer.url) currentActivePlayer.url = newUrl;
          if (quickBarBaseUrl && (quickBarBaseUrl.includes('season=') || quickBarBaseUrl.includes('/api/player/'))) quickBarBaseUrl = newUrl;
          if (newUrl !== curSrc) {
            replaceIframeSrcNoHistory(iframe, newUrl);
          } else {
            try {
              iframe.contentWindow?.postMessage({
                event: 'playlist go',
                season: quickBarActiveSeason,
                episode: String(quickBarActiveEpisode)
              }, '*');
            } catch (_) { /* storm-monolith handled */ void _; }
          }
        }
      }
    } else if (quickBarBaseUrl && isFanFilmHostUrl(quickBarBaseUrl)) {
      const titleParam = currentMedia?.title ? `&title=${encodeURIComponent(currentMedia.title)}` : '';
      const yearParam = currentMedia?.year ? `&year=${encodeURIComponent(currentMedia.year)}` : '';
      let url = `/api/player/fanfilm-embed?url=${encodeURIComponent(quickBarBaseUrl)}&translation=${encodeURIComponent(quickBarActiveTranslationId || '')}&hidden=season,episode,translation${titleParam}${yearParam}`;
      if (quickBarSeriesData?.type !== 'movie') {
        url += `&season=${quickBarActiveSeason}&episode=${quickBarActiveEpisode}`;
      }
      replaceIframeSrcNoHistory(iframe, url);
    } else {
      if (voiceOnly) {
        try {
          if (activeVoiceName) {
            const trackIndex = activeTransIdx >= 0 ? activeTransIdx : 0;
            iframe.contentWindow?.postMessage({ type: 'STORM_SET_AUDIO', name: activeVoiceName, index: trackIndex }, '*');
            iframe.contentWindow?.postMessage({ req: 'setting set', key: 'sound', value: activeVoiceName }, '*');
          }
        } catch (_) { /* storm-monolith handled */ void _; }
        const curSrcVoice = iframe.src || (currentActivePlayer?.url || '');
        if (curSrcVoice && activeVoiceName && curSrcVoice.includes('/api/player/kinobox-embed')) {
          const nextVoiceUrl = setOrReplaceQueryParam(curSrcVoice, 'voice', activeVoiceName);
          if (nextVoiceUrl !== curSrcVoice && !activeIframeIsLift) {
            replaceIframeSrcNoHistory(iframe, nextVoiceUrl);
          }
        }
        return;
      }

      let curSrc = iframe.src || (currentActivePlayer?.url || '');
      if (curSrc) {
        let newUrl = curSrc;
        if (newUrl.includes('season=') || newUrl.includes('episode=')) {
          newUrl = newUrl.replace(/([?&])season=\d+/g, `$1season=${quickBarActiveSeason}`);
          newUrl = newUrl.replace(/([?&])episode=\d+/g, `$1episode=${quickBarActiveEpisode}`);
        } else {
          newUrl += (newUrl.includes('?') ? '&' : '?') + `season=${quickBarActiveSeason}&episode=${quickBarActiveEpisode}`;
        }
        if (activeVoiceName && newUrl.includes('/api/player/kinobox-embed')) {
          newUrl = setOrReplaceQueryParam(newUrl, 'voice', activeVoiceName);
        }
        if (currentActivePlayer && currentActivePlayer.url) currentActivePlayer.url = newUrl;
        if (quickBarBaseUrl && (quickBarBaseUrl.includes('season=') || quickBarBaseUrl.includes('/api/player/'))) quickBarBaseUrl = newUrl;
        replaceIframeSrcNoHistory(iframe, newUrl);
      }
    }
    if (!voiceOnly) {
      showToast(`Сезон ${quickBarActiveSeason} - Серия ${quickBarActiveEpisode}`, 'info');
    }
    updatePlayerUrl(currentMedia, quickBarActiveSeason, quickBarActiveEpisode, currentActivePlayer);
    highlightActiveEpisodeInGrid(quickBarActiveEpisode);
    updateInPlayerEpisodeInfo();
  }
}

function highlightActiveEpisodeInGrid(episodeNum) {
  const gridEl = document.getElementById('series-episodes-grid');
  if (!gridEl) return;
  gridEl.querySelectorAll('.series-episode-card').forEach(card => {
    const isAct = parseInt(card.dataset.epNum, 10) === episodeNum;
    card.classList.toggle('active', isAct);
    // Серия НЕ отмечается просмотренной при выборе - только после просмотра >= 50%
  });
}

async function selectQuickSeason(seasonNum) {
  if (quickBarActiveSeason === seasonNum) return;
  lastUserSeasonSelectAt = Date.now();
  quickBarInitSeq++;
  if (currentMedia) {
    currentMedia.season = seasonNum;
    currentMedia.episode = 1;
  }

  if (quickBarSeriesData?.isAnime && quickBarSeriesData.animeSource === 'anixart') {
    const targetSeasonObj = quickBarSeriesData.seasons.find(s => s.season === seasonNum);
    if (targetSeasonObj && targetSeasonObj.releaseId && String(targetSeasonObj.releaseId) !== String(currentMedia?.anixart_release_id || currentMedia?.id)) {
      await switchAnixartSeason(targetSeasonObj.releaseId, seasonNum);
      return;
    }
  }

  quickBarActiveSeason = seasonNum;
  quickBarActiveEpisode = 1;
  renderQuickBarDropdowns();
  updateQuickIframeSrc();
  renderSeriesSeasons(currentMedia, seasonNum, 1);

  showToast(`Сезон ${seasonNum}`, 'info');
  trackClientAction('watch_series_episode', { season: seasonNum, episode: 1 });
}

function selectQuickEpisode(episodeNum, options = {}) {
  const ep = Number(episodeNum);
  if (!ep || isNaN(ep)) return;
  const fromRemoteSync = Boolean(options?.fromRemoteSync);
  quickBarActiveEpisode = ep;
  currentEpisodeIndex = ep;
  renderQuickBarDropdowns();
  updateQuickIframeSrc();

  if (currentMedia?.id) {
    // Запускаем невидимый счетчик просмотра (серия будет отмечена только при просмотре >= 50%)
    startInvisibleEpisodeWatchTracker(currentMedia, quickBarActiveSeason, ep);
    if (!isResumePromptPending) {
      saveMediaResumeSnapshot({
        season: quickBarActiveSeason,
        episode: ep,
        time_seconds: activeTrackingWatchedSeconds || 0,
        forceSave: true
      });
    }
  }

  showToast(`Сезон ${quickBarActiveSeason} - Серия ${ep}`, 'info');
  if (!fromRemoteSync && !(typeof isApplyingRemoteWatchSync === 'function' && isApplyingRemoteWatchSync()) && typeof broadcastEpisodeSync === 'function') {
    const voiceVal = document.getElementById('quick-voiceover-val')?.textContent || '';
    broadcastEpisodeSync(quickBarActiveSeason, ep, quickBarActiveTranslationId || '', voiceVal);
  }
  trackClientAction('watch_series_episode', { season: quickBarActiveSeason, episode: ep });

  if (currentMedia?.id && quickBarSeriesData) {
    const sObj = quickBarSeriesData.seasons.find(s => Number(s.season) === Number(quickBarActiveSeason));
    if (sObj && sObj.episodes_count) {
      const watched = getWatchedEpisodes(currentMedia.id, quickBarActiveSeason);
      if (watched.size >= sObj.episodes_count) {
        trackClientAction('complete_season', { season: quickBarActiveSeason });
      }
    }
  }

  highlightActiveEpisodeInGrid(ep);
  updateInPlayerEpisodeInfo();
}

async function switchAnixartVoiceover(voiceoverId) {
  const host = document.getElementById('cinema-player-wrapper');
  if (host) {
    host.innerHTML = '<div style="display:flex;height:100%;align-items:center;justify-content:center;gap:10px;color:var(--text-muted);"><div class="storm-spinner"></div><span>Смена озвучки AniXart...</span></div>';
  }
  try {
    const relId = currentMedia?.anixart_release_id || currentMedia?.id;
    const res = await fetch(`/api/anixart/episodes/${relId}/${voiceoverId}`);
    const parsedVoPayload = parseAnixartEpisodesPayload(await res.json());
    currentEpisodes = (parsedVoPayload.episodes || []).slice().sort((a, b) => (a.position || 0) - (b.position || 0));
    const vNameForSrc = currentMedia?.voiceovers?.find(v => String(v.id) === String(voiceoverId))?.name || 'AniXart';
    if (parsedVoPayload.sources.length > 0) {
      registerAnixartSourcesInPlayers(relId, voiceoverId, vNameForSrc, parsedVoPayload.sources);
    }

    if (quickBarSeriesData && quickBarSeriesData.seasons && quickBarSeriesData.seasons[0]) {
      quickBarSeriesData.seasons[0].episodes = currentEpisodes.map(ep => ({
        episode: ep.position || 1,
        name: ep.name_ru || ep.name || `${ep.position || 1} серия`
      }));
      quickBarSeriesData.seasons[0].episodes_count = currentEpisodes.length;
      quickBarSeriesData.active.id_translation = voiceoverId;
    }

    renderQuickBarDropdowns();
    renderSeriesSeasons(currentMedia, 1, quickBarActiveEpisode);

    const chosenEp = currentEpisodes.find(e => (e.position || 1) === quickBarActiveEpisode) || currentEpisodes[0];
    if (chosenEp) {
      playAnixartEpisode(chosenEp);
    }
    const vName = currentMedia?.voiceovers?.find(v => String(v.id) === String(voiceoverId))?.name || 'AniXart';
    savePreferredVoiceover(vName);
    showToast(`Выбрана озвучка: ${vName}`, 'info');
  } catch (err) {
    console.warn('Ошибка смены озвучки AniXart:', err);
    showToast(`Ошибка смены озвучки: ${err.message}`, 'error');
  }
}

async function selectQuickVoiceover(translationId) {
  if (String(quickBarActiveTranslationId) === String(translationId)) return;
  quickBarActiveTranslationId = translationId;

  if (quickBarSeriesData?.isAnime && quickBarSeriesData.animeSource === 'anixart') {
    currentVoiceoverId = translationId;
    localStorage.setItem(`storm_fav_voiceover_${currentMedia?.id}`, String(translationId));
    const vObj = currentMedia?.voiceovers?.find(v => String(v.id) === String(translationId));
    if (vObj?.name) savePreferredVoiceover(vObj.name);
    await switchAnixartVoiceover(translationId);
    return;
  }

  renderQuickBarDropdowns();
  await updateQuickIframeSrc({ voiceOnly: true });

  let voiceName = 'Озвучка обновлена';
  const sObj = quickBarSeriesData?.seasons?.find(s => Number(s.season) === Number(quickBarActiveSeason)) || quickBarSeriesData?.seasons?.[0];
  const epObj = sObj?.episodes?.find(e => Number(e.episode) === Number(quickBarActiveEpisode)) || sObj?.episodes?.[0];
  const transPool = (epObj?.translations && epObj.translations.length > 0)
    ? epObj.translations
    : (currentMedia?.realAudioTracks || currentMedia?.translations || []);
  const transObj = transPool.find(t => String(t.id) === String(translationId));
  if (transObj) {
    savePreferredVoiceover(transObj.name);
    const trackIsCam = Boolean(transObj.is_cam_or_ts || isCamOrTsClient(transObj.name) || isCamOrTsClient(transObj.quality) || isBettingAdDubClient(transObj.name));
    const trackVerified4k = Boolean(transObj.is_verified_4k === true && !trackIsCam);
    voiceName = `${transObj.name}${trackVerified4k ? ' (4K UHD)' : (trackIsCam ? ' (CAM / Экранка)' : '')}`;
    if (trackVerified4k) {
      trackClientAction('use_4k');
      const cur4k = parseInt(localStorage.getItem('storm_4k_count') || '0', 10);
      localStorage.setItem('storm_4k_count', String(cur4k + 1));
    }
  }

  const curVoiceCount = parseInt(localStorage.getItem('storm_voiceovers_count') || '0', 10);
  localStorage.setItem('storm_voiceovers_count', String(curVoiceCount + 1));

  showToast(voiceName, 'info');
  trackClientAction('switch_voiceover', { translation_id: translationId });
}

let streamCheckAbort = null;
async function checkAndAutoFallbackStream(rawUrl) {
  if (!rawUrl || rawUrl.includes('kodik') || rawUrl.includes('youtube') || rawUrl.includes('stravers.live') || rawUrl.includes('fanfilm')) return;
  if (streamCheckAbort) {
    try { streamCheckAbort.abort(); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }
  streamCheckAbort = new AbortController();
  try {
    const res = await fetch(`/api/player/check-stream?url=${encodeURIComponent(rawUrl)}`, {
      signal: streamCheckAbort.signal
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.alive === false) {
        console.warn('Обнаружен недействительный поток FanFilm4K, выполняем авто-переход');
        const brokenP = currentPlayers?.find(p => p.id === 'fanfilm4k_uhd' || p.url === rawUrl);
        if (brokenP) {
          brokenP.status = 'broken';
          brokenP.isUnavailable = true;
          brokenP.status_label = 'Недоступен';
        }
        const kodik = currentPlayers?.find(p => p.id === 'kodik_direct' && p.status !== 'broken');
        const fallbackTarget = kodik || currentPlayers?.find(p => p.id !== 'fanfilm4k_uhd' && p.status !== 'broken');
        if (fallbackTarget && currentActivePlayer?.id !== fallbackTarget.id) {
          selectPlayer(fallbackTarget);
          showToast(`Автоматически включен проверенный плеер ${fallbackTarget.name}!`, 'info');
        } else {
          switchToNextSource(true);
        }
      }
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

window.addEventListener('message', (e) => {
  if (e.data?.type === 'STORM_SWITCH_NEXT_SOURCE' || e.data?.type === 'STORM_PLAYER_FALLBACK') {
    if (Date.now() - lastUserManualSelectionTime < 15000 && !e.data?.user_initiated && e.data?.reason !== 'PLAYER_NOT_FOUND' && e.data?.reason !== 'FANFILM_MANUAL_SWITCH') {
      console.warn('[Player] Игнорируем авто-переключение источника: плеер выбран пользователем вручную');
      return;
    }
    console.warn('[Player] Запуск перехода к следующему источнику:', e.data?.reason);
    switchToNextSource(true);
  }
  if (e.data?.type === 'STORM_LIFT_PREF_CHANGED') {
    if (e.data.audioTitle) {
      savePreferredVoiceover(e.data.audioTitle);
      const voiceVal = document.getElementById('quick-voiceover-val');
      if (voiceVal) voiceVal.textContent = e.data.audioTitle;
    }
  }
  if (e.data?.type === 'STORM_LIFT_EPISODE_CHANGED' && e.data.episode) {
    const epNum = parseInt(e.data.episode, 10);
    if (epNum && !isNaN(epNum) && epNum !== quickBarActiveEpisode) {
      quickBarActiveEpisode = epNum;
      currentEpisodeIndex = epNum;
      renderQuickBarDropdowns();
      highlightActiveEpisodeInGrid(epNum);
      updateInPlayerEpisodeInfo();
    }
  }
});

let _activeHlsTeardown = null;

function playStreamUrl(url, playOpts = {}) {
  const container = document.getElementById('cinema-player-wrapper');
  if (!container) return;

  if (typeof _activeHlsTeardown === 'function') {
    try { _activeHlsTeardown(); } catch (_) { /* storm-monolith handled */ void _; }
    _activeHlsTeardown = null;
  }

  let cleanStreamUrl = String(url || '').trim();
  if (!cleanStreamUrl || cleanStreamUrl === '/' || cleanStreamUrl === 'undefined') {
    container.innerHTML = `
      <div class="player-video-box" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:30px;background:rgba(10,12,18,0.92);border-radius:12px;gap:14px;">
        <div style="display:inline-flex;">${_ico('film', 42)}</div>
        <div style="font-size:17px;font-weight:800;color:var(--text-primary);">Видеопоток временно недоступен</div>
        <div style="max-width:520px;font-size:13px;line-height:1.6;color:var(--text-secondary);">Попробуйте выбрать резервный плеер в списке доступных источников ниже.</div>
      </div>
    `;
    return;
  }

  // P0-1305: Keep fast cache-rfn.libria.fun intact (never force rewrite to cache.libria.fun)
  url = cleanStreamUrl;
  const directFallbackUrl = String(playOpts?.directFallbackUrl || '').trim();

  const isVerified4kStream = Boolean(
    (currentActivePlayer?.is_verified_4k === true || currentMedia?.is_verified_4k === true) &&
    !currentActivePlayer?.is_cam_or_ts &&
    !currentMedia?.is_cam_or_ts &&
    !isCamOrTsClient(currentActivePlayer?.quality_badge || currentActivePlayer?.quality || currentMedia?.quality || '')
  );
  if (isVerified4kStream) {
    trackClientAction('use_4k');
  }

  if (iframeWatchInterval) {
    clearInterval(iframeWatchInterval);
    iframeWatchInterval = null;
  }

  if (currentMedia?.id) {
    startInvisibleEpisodeWatchTracker(currentMedia, quickBarActiveSeason || 1, quickBarActiveEpisode || currentEpisodeIndex || 1);
  }

  const unwrappedForHlsCheck = unwrapProxyStreamUrl(url);
  const isHlsStream = unwrappedForHlsCheck.includes('.m3u8') || url.includes('/api/player/anilibria-master.m3u8');
  const isDirectMp4Stream = !isHlsStream && Boolean(
    playOpts?.isDirectMp4 ||
    unwrappedForHlsCheck.includes('.mp4') ||
    unwrappedForHlsCheck.includes('.webm') ||
    url.includes('/api/stream/chunk-proxy') ||
    currentActivePlayer?.type === 'mp4'
  );

  if (isHlsStream || isDirectMp4Stream) {
    url = getSafeCleanStreamUrl(url);
    const quickBar = document.getElementById('player-series-quick-bar');
    if (quickBar) {
      if (quickBarSeriesData && quickBarSeriesData.seasons && quickBarSeriesData.seasons.length > 0) {
        quickBar.style.display = 'flex';
      } else if (checkIfMediaIsSeries(currentMedia)) {
        initUniversalSeriesQuickBar(quickBarActiveSeason, quickBarActiveEpisode);
      } else {
        quickBar.style.display = 'none';
        adjustCinemaModalScale();
      }
    }

    if (window._stormHls) {
      try { window._stormHls.destroy(); } catch (_) { /* storm-monolith handled */ void _; }
      window._stormHls = null;
    }

    let video = document.getElementById('storm-video-player');
    let videoBox = container.querySelector('.player-video-box');
    let bigPlayBtn = container.querySelector('#storm-video-big-play-btn');

    // ПЕРЕИСПОЛЬЗУЕМ существующий <video> элемент - гарантирует сохранение режима «На весь экран»!
    if (!video || !videoBox) {
      container.innerHTML = `
        <div class="player-video-box" style="position:relative;width:100%;height:100%;">
          <!-- Динамическая подсветка Ambilight -->
          <div id="player-ambilight-aura" class="ambilight-aura"></div>

          <video id="storm-video-player" controls crossorigin="anonymous" preload="metadata" style="width:100%;height:100%;background:#000;border-radius:12px;outline:none;position:relative;z-index:5;pointer-events:auto;" playsinline></video>

          <!-- Кнопка мгновенного старта воспроизведения на смартфонах и ПК -->
          <div class="storm-video-big-play-btn" id="storm-video-big-play-btn" title="Воспроизвести">
            <div class="big-play-icon">${_ico('play', 24)}</div>
          </div>

          <!-- Кнопки пропуска заставок -->
          <button type="button" class="storm-skip-btn" id="skip-intro-btn" style="display: none;">
            ${_ico('skip-next', 14)} Пропустить заставку
          </button>
          <button type="button" class="storm-skip-btn" id="skip-outro-btn" style="display: none;">
            ${_ico('skip-next', 14)} Следующая серия
          </button>
        </div>
      `;

      video = document.getElementById('storm-video-player');
      videoBox = container.querySelector('.player-video-box');
      bigPlayBtn = container.querySelector('#storm-video-big-play-btn');

      if (videoBox) {
        mountInPlayerOverlay(videoBox);
      }

      if (bigPlayBtn && video) {
        bigPlayBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          video.play().catch(() => {});
          bigPlayBtn.classList.add('is-hidden');
        });
        video.addEventListener('play', () => {
          bigPlayBtn.classList.add('is-hidden');
          videoBox.classList.add('is-playing');
        });
        video.addEventListener('pause', () => {
          bigPlayBtn.classList.remove('is-hidden');
          videoBox.classList.remove('is-playing');
        });
        video.addEventListener('playing', () => {
          bigPlayBtn.classList.add('is-hidden');
          videoBox.classList.add('is-playing');
        });
      }
    } else {
      // Видеоэлемент уже в DOM - мягкий сброс состояния без размонтирования Fullscreen узла
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
        delete video.dataset.hasEndedTriggered;
      } catch (_) { /* storm-monolith handled */ void _; }
      if (bigPlayBtn) bigPlayBtn.classList.add('is-hidden');
      const skipIntroBtn = container.querySelector('#skip-intro-btn');
      if (skipIntroBtn) skipIntroBtn.style.display = 'none';
      const skipOutroBtn = container.querySelector('#skip-outro-btn');
      if (skipOutroBtn) skipOutroBtn.style.display = 'none';
    }

    // Прямой MP4 / WebM / Chunk-Proxy поток (AnimeVost Direct MP4 и др.)
    if (isDirectMp4Stream) {
      let mp4Failed = false;
      let mp4FirstFrameReady = false;
      const mp4Watchdog = setTimeout(() => {
        if (!mp4FirstFrameReady && !mp4Failed && document.getElementById('storm-video-player') === video && video.readyState < 2) {
          mp4Failed = true;
          switchToNextSource(true, { bypassCooldown: true, reason: 'MP4_LOAD_TIMEOUT' });
        }
      }, 9000);
      const onMp4Ready = () => {
        mp4FirstFrameReady = true;
        clearTimeout(mp4Watchdog);
      };
      const onMp4Error = () => {
        clearTimeout(mp4Watchdog);
        if (mp4Failed || document.getElementById('storm-video-player') !== video) return;
        mp4Failed = true;
        switchToNextSource(true, { bypassCooldown: true, reason: 'MP4_PLAY_ERROR' });
      };
      video.addEventListener('loadeddata', onMp4Ready, { once: true });
      video.addEventListener('playing', onMp4Ready, { once: true });
      video.addEventListener('error', onMp4Error, { once: true });
      _activeHlsTeardown = () => {
        clearTimeout(mp4Watchdog);
        video.removeEventListener('loadeddata', onMp4Ready);
        video.removeEventListener('playing', onMp4Ready);
        video.removeEventListener('error', onMp4Error);
      };
      video.src = url;
      setupVideoFeatures(video, videoBox);
      applyEpisodeSkipIntervalsIfPresent({
        skip_start: playOpts?.skipStart,
        skip_end: playOpts?.skipEnd,
        ending_start: playOpts?.endingStart,
        ending_end: playOpts?.endingEnd
      }, 'Опенинг AnimeVost');
      return;
    }

    // Настраиваем HLS с 2-этапным Watchdog (manifest 6s + firstFrame 7s) и runtime stallWatchdog (>8s / 2+ frag timeouts)
    let retriedDirectFromMaster = false;
    let retriedLibriaMirror = false;
    let retriedViaProxy = false;
    let hlsFallbackTriggered = false;
    let manifestReady = false;
    let firstFrameReady = false;
    let activeLoadedHlsUrl = url;
    let consecutiveStallErrors = 0;
    let manifestWatchdog = null;
    let firstFrameWatchdog = null;
    let waitingStallTimer = null;

    const clearAllHlsWatchdogs = () => {
      if (manifestWatchdog) { clearTimeout(manifestWatchdog); manifestWatchdog = null; }
      if (firstFrameWatchdog) { clearTimeout(firstFrameWatchdog); firstFrameWatchdog = null; }
      if (waitingStallTimer) { clearTimeout(waitingStallTimer); waitingStallTimer = null; }
    };

    const markFirstFrameReady = () => {
      firstFrameReady = true;
      consecutiveStallErrors = 0;
      if (firstFrameWatchdog) { clearTimeout(firstFrameWatchdog); firstFrameWatchdog = null; }
      if (waitingStallTimer) { clearTimeout(waitingStallTimer); waitingStallTimer = null; }
    };

    const triggerHlsFallback = (activeHls, reason = 'HLS_FALLBACK') => {
      clearAllHlsWatchdogs();
      if (hlsFallbackTriggered) return;

      // 1. Если провалился multivariant master (/api/player/anilibria-master.m3u8) -> мгновенный откат на прямой hls_1080/hls_720
      if (!retriedDirectFromMaster && directFallbackUrl && activeLoadedHlsUrl.includes('/api/player/anilibria-master.m3u8')) {
        retriedDirectFromMaster = true;
        activeLoadedHlsUrl = directFallbackUrl;
        manifestReady = false;
        firstFrameReady = false;
        consecutiveStallErrors = 0;
        if (activeHls) {
          try {
            activeHls.loadSource(activeLoadedHlsUrl);
            manifestWatchdog = setTimeout(() => {
              if (!manifestReady && document.getElementById('storm-video-player') === video) {
                triggerHlsFallback(activeHls, 'HLS_DIRECT_MANIFEST_TIMEOUT');
              }
            }, 6000);
            return;
          } catch (_) { /* storm-monolith handled */ void _; }
        }
      }

      // 2. Зеркало для зарубежных пользователей: cache-rfn.libria.fun -> cache.libria.fun ТОЛЬКО при сбое
      const libriaMirrorUrl = buildLibriaFallbackMirrorUrl(activeLoadedHlsUrl || directFallbackUrl);
      if (!retriedLibriaMirror && libriaMirrorUrl && libriaMirrorUrl !== activeLoadedHlsUrl) {
        retriedLibriaMirror = true;
        activeLoadedHlsUrl = libriaMirrorUrl;
        manifestReady = false;
        firstFrameReady = false;
        consecutiveStallErrors = 0;
        if (activeHls) {
          try {
            activeHls.loadSource(activeLoadedHlsUrl);
            manifestWatchdog = setTimeout(() => {
              if (!manifestReady && document.getElementById('storm-video-player') === video) {
                triggerHlsFallback(activeHls, 'HLS_MIRROR_MANIFEST_TIMEOUT');
              }
            }, 6000);
            return;
          } catch (_) { /* storm-monolith handled */ void _; }
        }
      }

      // 3. Серверный zero-copy proxy fallback
      const proxyTarget = activeLoadedHlsUrl.startsWith('http') ? activeLoadedHlsUrl : (directFallbackUrl.startsWith('http') ? directFallbackUrl : '');
      if (!retriedViaProxy && proxyTarget && !proxyTarget.includes('/api/player/stravers-api-proxy')) {
        retriedViaProxy = true;
        activeLoadedHlsUrl = `/api/player/stravers-api-proxy?url=${encodeURIComponent(proxyTarget)}`;
        manifestReady = false;
        firstFrameReady = false;
        consecutiveStallErrors = 0;
        if (activeHls) {
          try {
            activeHls.loadSource(activeLoadedHlsUrl);
            manifestWatchdog = setTimeout(() => {
              if (!manifestReady && document.getElementById('storm-video-player') === video) {
                triggerHlsFallback(activeHls, 'HLS_PROXY_MANIFEST_TIMEOUT');
              }
            }, 6000);
            return;
          } catch (_) { /* storm-monolith handled */ void _; }
        }
      }

      // 4. Все HLS-варианты исчерпаны -> автопереключение на следующий рабочий источник (минуя 15с кулдаун!)
      hlsFallbackTriggered = true;
      if (activeHls) {
        try { activeHls.destroy(); } catch (_) { /* storm-monolith handled */ void _; }
      }
      switchToNextSource(true, { bypassCooldown: true, reason });
    };

    const escalateHlsStall = (activeHls, reason = 'HLS_STALL') => {
      if (hlsFallbackTriggered || document.getElementById('storm-video-player') !== video) return;
      // Шаг 1: понижаем ABR-уровень качества, если доступно более низкое качество
      if (activeHls && Array.isArray(activeHls.levels) && activeHls.levels.length > 1) {
        const curLvl = activeHls.currentLevel >= 0 ? activeHls.currentLevel : activeHls.levels.length - 1;
        if (curLvl > 0) {
          const lowerLvl = curLvl - 1;
          consecutiveStallErrors = 0;
          try {
            activeHls.nextLevel = lowerLvl;
            activeHls.currentLevel = lowerLvl;
            showToast(`Снижение качества потока для стабильного воспроизведения (${activeHls.levels[lowerLvl]?.height || 'SD'}p)`, 'info');
            return;
          } catch (_) { /* storm-monolith handled */ void _; }
        }
      }
      // Шаг 2/3: зеркало / прокси / автопереключение источника
      triggerHlsFallback(activeHls, reason);
    };

    const setupHlsStream = () => {
      if (window.Hls && window.Hls.isSupported()) {
        const deviceProfile = getStormNativeDeviceProfile();
        const isLowRamTv = isLowRamTvDevice();
        manifestReportedAfrForVideo = false;

        // P0-204 / P0-1305: Быстрый старт и отзывчивый ABR для Desktop + 2 ГБ ТВ
        const hlsConfig = isLowRamTv
          ? {
              maxBufferLength: 20,
              maxMaxBufferLength: 40,
              maxBufferSize: 36 * 1024 * 1024,
              enableWorker: true,
              lowLatencyMode: false,
              backBufferLength: 10,
              capLevelToPlayerSize: true,
              startLevel: -1,
              abrEwmaDefaultEstimate: 5000000,
              abrBandWidthFactor: 0.85,
              abrBandWidthUpFactor: 0.65,
              manifestLoadingTimeOut: 6000,
              manifestLoadingMaxRetry: 2,
              levelLoadingTimeOut: 6000,
              fragLoadingTimeOut: 8000,
              fragLoadingMaxRetry: 2,
              fragLoadingRetryDelay: 500,
              fragLoadingMaxRetryTimeout: 2000,
              maxBufferHole: 0.5
            }
          : {
              maxBufferLength: 30,
              maxMaxBufferLength: 60,
              maxBufferSize: 120 * 1024 * 1024,
              enableWorker: true,
              lowLatencyMode: false,
              backBufferLength: 30,
              startLevel: -1,
              abrEwmaDefaultEstimate: 5000000,
              manifestLoadingTimeOut: 6000,
              manifestLoadingMaxRetry: 1,
              levelLoadingTimeOut: 6000,
              fragLoadingTimeOut: 8000,
              fragLoadingMaxRetry: 2,
              fragLoadingRetryDelay: 500,
              fragLoadingMaxRetryTimeout: 2000,
              maxBufferHole: 0.5
            };

        const hls = new window.Hls(hlsConfig);
        window._stormHls = hls;

        // Stage 1: manifestWatchdog (6s до MANIFEST_PARSED)
        manifestWatchdog = setTimeout(() => {
          if (!manifestReady && document.getElementById('storm-video-player') === video) {
            triggerHlsFallback(hls, 'HLS_MANIFEST_TIMEOUT');
          }
        }, 6000);

        const onVideoPlayingOrReady = () => {
          if (video.readyState >= 3) {
            markFirstFrameReady();
          }
        };
        const onVideoWaiting = () => {
          if (video.paused || video.ended || hlsFallbackTriggered) return;
          if (waitingStallTimer) return;
          waitingStallTimer = setTimeout(() => {
            waitingStallTimer = null;
            if (!video.paused && !video.ended && video.readyState < 3 && document.getElementById('storm-video-player') === video) {
              escalateHlsStall(hls, 'HLS_WAITING_STALL_8S');
            }
          }, 8000);
        };
        const onVideoTimeAdvance = () => {
          if (!video.paused && video.readyState >= 3) {
            consecutiveStallErrors = 0;
            if (waitingStallTimer) { clearTimeout(waitingStallTimer); waitingStallTimer = null; }
          }
        };

        video.addEventListener('playing', markFirstFrameReady);
        video.addEventListener('canplaythrough', onVideoPlayingOrReady);
        video.addEventListener('waiting', onVideoWaiting);
        video.addEventListener('timeupdate', onVideoTimeAdvance);

        _activeHlsTeardown = () => {
          clearAllHlsWatchdogs();
          video.removeEventListener('playing', markFirstFrameReady);
          video.removeEventListener('canplaythrough', onVideoPlayingOrReady);
          video.removeEventListener('waiting', onVideoWaiting);
          video.removeEventListener('timeupdate', onVideoTimeAdvance);
        };

        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          manifestReady = true;
          if (manifestWatchdog) { clearTimeout(manifestWatchdog); manifestWatchdog = null; }

          // Stage 2: firstFrameWatchdog (7s после MANIFEST_PARSED до readyState >= 3 / playing / FRAG_BUFFERED)
          if (!firstFrameReady && video.readyState < 3) {
            if (firstFrameWatchdog) clearTimeout(firstFrameWatchdog);
            firstFrameWatchdog = setTimeout(() => {
              firstFrameWatchdog = null;
              if (!firstFrameReady && video.readyState < 3 && document.getElementById('storm-video-player') === video) {
                escalateHlsStall(hls, 'HLS_FIRST_FRAME_TIMEOUT');
              }
            }, 7000);
          }

          // P0-203 & P1-204: Фильтрация несовместимых кодеков/HDR (Dolby Vision, H.264 4K@60) и 100 Mbps ABR cap
          try {
            const videoCaps = deviceProfile?.video || {};
            const levels = Array.isArray(hls.levels) ? hls.levels : [];
            if (levels.length > 0) {
              const getCodecStr = (lvl) => String(lvl?.videoCodec || lvl?.codecSet || lvl?.attrs?.CODECS || '').toLowerCase();
              const isDvLevel = (lvl) => {
                const c = getCodecStr(lvl);
                const vr = String(lvl?.attrs?.['VIDEO-RANGE'] || '').toLowerCase();
                return /(?:^|,|\s)(?:dvh1|dvhe)/.test(c) || vr.includes('dolby');
              };
              const isUnsupportedAvc4k60 = (lvl) => {
                if (!Number.isFinite(Number(videoCaps.avcMax4kFps)) || Number(videoCaps.avcMax4kFps) > 30) return false;
                const c = getCodecStr(lvl);
                const h = Number(lvl?.height || 0);
                const fps = extractHlsLevelFps(lvl) || 0;
                return /(?:^|,|\s)avc1/.test(c) && h >= 2160 && fps > 31;
              };
              const isPreferred4k60Codec = (lvl) => {
                const c = getCodecStr(lvl);
                return /(?:^|,|\s)(?:av01|hvc1|hev1|vp09)/.test(c);
              };

              const incompatibleIdx = [];
              const hasNonDvLevel = levels.some(lvl => !isDvLevel(lvl));
              const hasCompatibleNonAvc4k60 = levels.some(lvl => !isUnsupportedAvc4k60(lvl));

              for (let i = 0; i < levels.length; i++) {
                const lvl = levels[i];
                const badDv = videoCaps.dolbyVision === false && hasNonDvLevel && isDvLevel(lvl);
                const badAvc4k60 = hasCompatibleNonAvc4k60 && isUnsupportedAvc4k60(lvl);
                if (badDv || badAvc4k60) {
                  incompatibleIdx.push(i);
                }
              }

              if (incompatibleIdx.length > 0 && incompatibleIdx.length < levels.length && typeof hls.removeLevel === 'function') {
                for (let k = incompatibleIdx.length - 1; k >= 0; k--) {
                  try { hls.removeLevel(incompatibleIdx[k]); } catch (_) { /* storm-monolith handled */ void _; }
                }
              }

              const filteredLevels = Array.isArray(hls.levels) ? hls.levels : [];

              if (Number(videoCaps.avcMax4kFps) <= 30 && filteredLevels.length > 1) {
                const preferred4kIdx = filteredLevels.findIndex(lvl => Number(lvl?.height || 0) >= 2160 && isPreferred4k60Codec(lvl));
                if (preferred4kIdx >= 0 && hls.startLevel < 0) {
                  hls.startLevel = preferred4kIdx;
                }
              }

              const allowHighBitrate = localStorage.getItem('storm_allow_high_bitrate_override') === 'true';
              const maxAutoBps = Number(deviceProfile?.network?.maxAutoBitrateBps) || 65000000;
              if ((isLowRamTv || deviceProfile?.network?.is100MbpsLimit) && !allowHighBitrate && filteredLevels.length > 0) {
                let highestAllowedIdx = -1;
                let hasOverCapLevel = false;
                for (let i = 0; i < filteredLevels.length; i++) {
                  const bps = Number(filteredLevels[i]?.bitrate || 0);
                  if (bps > maxAutoBps) {
                    hasOverCapLevel = true;
                  } else if (bps > 0) {
                    highestAllowedIdx = i;
                  }
                }
                if (hasOverCapLevel && highestAllowedIdx >= 0) {
                  hls.autoLevelCapping = highestAllowedIdx;
                }
              }

              const activeLevelIdx = hls.currentLevel >= 0
                ? hls.currentLevel
                : (hls.startLevel >= 0 ? hls.startLevel : (hls.autoLevelCapping >= 0 ? hls.autoLevelCapping : filteredLevels.length - 1));
              const manifestFps = extractHlsLevelFps(filteredLevels[activeLevelIdx]) || extractHlsLevelFps(filteredLevels[0]);
              if (manifestFps && applyNativeAutoFrameRate(manifestFps)) {
                manifestReportedAfrForVideo = true;
              }
            }
          } catch (_) { /* storm-monolith handled */ void _; }

          if (Array.isArray(hls.audioTracks) && hls.audioTracks.length > 1 && currentMedia) {
            const maxHlsHeight = (Array.isArray(hls.levels) ? hls.levels : []).reduce((acc, lvl) => Math.max(acc, Number(lvl?.height || 0)), 0);
            const hlsHasVerified4k = maxHlsHeight >= 1800 && !currentMedia.is_cam_or_ts && !currentActivePlayer?.is_cam_or_ts;
            currentMedia.realAudioTracks = hls.audioTracks.map((tr, i) => {
              const tName = tr.name || tr.lang || `Аудиодорожка ${i + 1}`;
              const tCam = isCamOrTsClient(tName) || isBettingAdDubClient(tName) || Boolean(currentMedia.is_cam_or_ts);
              return {
                id: `hls_vo_${i}`,
                name: tName,
                quality: tCam ? 'CAM / Экранка' : (hlsHasVerified4k ? '4K UHD' : (maxHlsHeight >= 950 ? '1080p FHD' : 'HLS Audio')),
                is_cam_or_ts: tCam,
                is_verified_4k: hlsHasVerified4k && !tCam,
                is_uhd: hlsHasVerified4k && !tCam
              };
            });
          }
        });

        hls.on(window.Hls.Events.FRAG_BUFFERED, () => {
          markFirstFrameReady();
        });

        hls.on(window.Hls.Events.LEVEL_SWITCHED, (_event, data) => {
          try {
            const switchedLevel = hls.levels?.[data?.level];
            const fps = extractHlsLevelFps(switchedLevel);
            if (fps && applyNativeAutoFrameRate(fps)) {
              manifestReportedAfrForVideo = true;
            }
          } catch (_) { /* storm-monolith handled */ void _; }
        });

        hls.on(window.Hls.Events.ERROR, (_event, data) => {
          const details = data?.details || '';
          const isStallDetail =
            details === window.Hls.ErrorDetails?.FRAG_LOAD_TIMEOUT ||
            details === window.Hls.ErrorDetails?.BUFFER_STALLED_ERROR ||
            details === 'fragLoadTimeOut' ||
            details === 'bufferStalledError';

          if (isStallDetail) {
            consecutiveStallErrors += 1;
            if (consecutiveStallErrors >= 2) {
              escalateHlsStall(hls, `HLS_${details || 'STALL'}`);
              return;
            }
          }

          if (data && data.fatal) {
            clearAllHlsWatchdogs();
            if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
              try { hls.recoverMediaError(); return; } catch (_) { /* storm-monolith handled */ void _; }
            }
            triggerHlsFallback(hls, `HLS_FATAL_${details || data.type || 'ERROR'}`);
          }
        });

        hls.loadSource(activeLoadedHlsUrl);
        hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        video.addEventListener('error', () => triggerHlsFallback(null, 'NATIVE_HLS_ERROR'), { once: true });
      }
    };

    if (window.Hls) {
      setupHlsStream();
    } else {
      ensureHlsLoaded().then(setupHlsStream).catch(() => {
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = url;
        }
      });
    }

    // Подключаем Ambilight, Субтитры, Пропуск заставок и Watch Together
    setupVideoFeatures(video, videoBox);
    return;
  }

  let streamUrl = url;
  if (typeof streamUrl === 'string' && (streamUrl.includes('/api/player/kinobox-embed') || streamUrl.includes('/api/player/lift-embed')) && quickBarSeriesData?.type !== 'movie' && quickBarActiveSeason) {
    const sSync = String(quickBarActiveSeason);
    const eSync = String(quickBarActiveEpisode || 1);
    if (/([?&])season=\d+/i.test(streamUrl)) streamUrl = streamUrl.replace(/([?&])season=\d+/gi, `$1season=${sSync}`);
    else streamUrl += (streamUrl.includes('?') ? '&' : '?') + `season=${sSync}`;
    if (/([?&])episode=\d+/i.test(streamUrl)) streamUrl = streamUrl.replace(/([?&])episode=\d+/gi, `$1episode=${eSync}`);
    else streamUrl += (streamUrl.includes('?') ? '&' : '?') + `episode=${eSync}`;
  }
  const isFanfilmOrStravers = typeof url === 'string' && !url.startsWith('/api/player/fanfilm-embed') && isFanFilmHostUrl(url);
  const isLiftPlayer = typeof streamUrl === 'string' && streamUrl.includes('/api/player/lift-embed');

  if (isLiftPlayer) {
    streamUrl = appendLiftPlaybackParams(streamUrl);
    initSeriesQuickBar(streamUrl);
  } else if (isFanfilmOrStravers) {
    const titleParam = currentMedia?.title ? `&title=${encodeURIComponent(currentMedia.title)}` : '';
    const yearParam = currentMedia?.year ? `&year=${encodeURIComponent(currentMedia.year)}` : '';
    streamUrl = `/api/player/fanfilm-embed?url=${encodeURIComponent(url)}&hidden=season,episode,translation${titleParam}${yearParam}`;
    initSeriesQuickBar(url);
    checkAndAutoFallbackStream(url);
  } else if (!quickBarSeriesData?.seasons?.length && !quickBarSeriesData?.isAnime) {
    if (checkIfMediaIsSeries(currentMedia)) {
      initUniversalSeriesQuickBar(quickBarActiveSeason, quickBarActiveEpisode);
    } else {
      const quickBar = document.getElementById('player-series-quick-bar');
      if (quickBar) quickBar.style.display = 'none';
      adjustCinemaModalScale();
    }
  } else if (quickBarSeriesData?.seasons?.length > 0) {
    const quickBar = document.getElementById('player-series-quick-bar');
    if (quickBar) quickBar.style.display = 'flex';
  }

  if (typeof streamUrl === 'string') {
    streamUrl = getSafeCleanStreamUrl(streamUrl);
  }

    const isVkPlayer = typeof streamUrl === 'string' && (streamUrl.includes('vkvideo.ru') || streamUrl.includes('vk.com'));
    const isRuTubePlayer = typeof streamUrl === 'string' && (streamUrl.includes('rutube.ru') || currentActivePlayer?.id === 'rutube_stream');
    const isInternalGateway = typeof streamUrl === 'string' && streamUrl.startsWith('/api/player/');
    const sandboxAttr = isInternalGateway ? '' : 'sandbox="allow-scripts allow-same-origin allow-forms allow-presentation allow-downloads"';

    container.innerHTML = `
      <div class="player-video-box" style="position:relative;width:100%;height:100%;">
        <div id="player-ambilight-aura" class="ambilight-aura"></div>
        <iframe class="cinema-player-iframe" src="${streamUrl}" referrerpolicy="no-referrer-when-downgrade" allow="fullscreen *; picture-in-picture *; encrypted-media *; display-capture *; microphone *; camera *" ${sandboxAttr} scrolling="no" style="position:relative;z-index:5;pointer-events:auto;width:100%;height:100%;border:none;border-radius:12px;"></iframe>
        ${isVkPlayer ? `
          <button type="button" class="storm-unmute-btn" id="storm-unmute-btn" title="Включить звук VK Видео">
            <span class="unmute-icon">${_ico('volume', 16)}</span>
            <span class="unmute-text">Включить звук</span>
          </button>
        ` : ''}
      </div>
    `;

  const iframeBox = container.querySelector('.player-video-box');
  const iframeEl = container.querySelector('.cinema-player-iframe');
  if (iframeBox) {
    mountInPlayerOverlay(iframeBox);
    mountCleanViewOverlay(iframeBox);
    if (isRuTubePlayer) {
      mountRuTubeShield(iframeBox, iframeEl);
    }
  }
  iframePlaybackState = 'unknown';
  lastIframeProgressTime = -1;
  if (iframeEl) {
    // P0-902: Подключаем iframe к активной комнате Watch Together для синхронизации воспроизведения
    if (typeof getActiveRoom === 'function' && getActiveRoom() && typeof attachPlayerToRoom === 'function') {
      attachPlayerToRoom(iframeEl);
    }
    if (isVkPlayer) {
      const unmuteAll = () => {
        try {
          const commands = [
            { method: 'unmute' },
            { method: 'setVolume', value: 1 },
            { action: 'unmute' },
            { action: 'setVolume', value: 1 },
            { type: 'unmute' },
            { type: 'setVolume', volume: 1 },
            { event: 'unmute' },
            { key: 'vk_player_api', value: { action: 'unmute' } },
            { key: 'vk_player_api', value: { action: 'setVolume', value: 1 } }
          ];
          commands.forEach(cmd => {
            iframeEl.contentWindow?.postMessage(JSON.stringify(cmd), '*');
            iframeEl.contentWindow?.postMessage(cmd, '*');
          });
        } catch (_) { /* storm-monolith handled */ void _; }
      };

      iframeEl.onload = () => {
        applySavedPlaybackSpeed();
        applyProAudioSettings();
        unmuteAll();
        setTimeout(unmuteAll, 300);
        setTimeout(unmuteAll, 800);
        setTimeout(unmuteAll, 1800);
        setTimeout(unmuteAll, 3200);
      };

      const unmuteBtn = container.querySelector('#storm-unmute-btn');
      if (unmuteBtn) {
        unmuteBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          unmuteAll();
          unmuteBtn.classList.add('fade-out');
          setTimeout(() => unmuteBtn.remove(), 350);
          showToast('Звук включен', 'success');
        };
        setTimeout(() => {
          if (unmuteBtn && unmuteBtn.parentElement) {
            unmuteBtn.classList.add('fade-out');
            setTimeout(() => unmuteBtn.remove(), 350);
          }
        }, 10000);
      }

      const onUserInteract = () => {
        unmuteAll();
      };
      if (iframeBox) {
        iframeBox.addEventListener('click', onUserInteract, { passive: true });
        iframeBox.addEventListener('touchstart', onUserInteract, { passive: true });
      }
    } else {
      iframeEl.onload = () => {
        applySavedPlaybackSpeed();
        applyProAudioSettings();
      };
    }
    iframeEl.onerror = () => {
      iframePlaybackState = 'error';
      iframeEl.dataset.loadFailed = '1';
      console.warn('[Player] Ошибка загрузки фрейма источника:', streamUrl);
      updateFallbackButton(currentActivePlayer);
      if (isAutoNextEnabled()) {
        switchToNextSource(false);
      }
    };
  }

  applySavedPlaybackSpeed();
  applyProAudioSettings();
  applyProVideoSettings();

  ambilightEnabled = resolveAmbilightEnabled();
  if (ambilightEnabled) {
    startAmbilightLoop(null);
  }

  // Трекинг прогресса: для iframe не накручиваем фиктивные секунды при простое модального окна
  if (iframeWatchInterval) {
    clearInterval(iframeWatchInterval);
    iframeWatchInterval = null;
  }
  currentWatchTimeSeconds = Math.round(((currentProgressPercent || 0) / 100) * 7200);
}

function setupVideoFeatures(video, wrapper) {
  if (video && !video.dataset.hasDblClickListener) {
    video.dataset.hasDblClickListener = 'true';
    video.addEventListener('dblclick', (e) => {
      e.preventDefault();
      toggleCinemaFullscreen();
    });
  }

  // 0. Динамическая синхронизация реальной длительности потока со всеми элементами интерфейса
  const syncStreamDuration = () => {
    if (video && video.duration && isFinite(video.duration) && video.duration > 30) {
      updateSidebarDuration(video.duration);
    }
  };
  const checkVideoPendingSeek = () => {
    if (pendingResumeSeekSeconds > 0 && Date.now() < pendingResumeSeekUntil && video.readyState >= 1) {
      try {
        video.currentTime = pendingResumeSeekSeconds;
        pendingResumeSeekSeconds = 0;
        if (pendingResumeSeekTimer) {
          clearInterval(pendingResumeSeekTimer);
          pendingResumeSeekTimer = null;
        }
        video.play().catch(() => {});
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  };
  video.addEventListener('loadedmetadata', () => {
    syncStreamDuration();
    checkVideoPendingSeek();
  });
  video.addEventListener('durationchange', syncStreamDuration);
  video.addEventListener('canplay', () => { syncStreamDuration(); checkVideoPendingSeek(); });
  video.addEventListener('pause', () => {
    if (video.currentTime >= 5) {
      saveMediaResumeSnapshot({
        time_seconds: Math.round(video.currentTime),
        duration_seconds: Math.round(video.duration || 0),
        forceSync: true
      });
    }
  });
  video.addEventListener('seeked', () => {
    if (video.currentTime >= 5) {
      if (isWatchHistoryEnabled() && activeTrackingStorageKey) {
        try {
          localStorage.setItem(activeTrackingStorageKey, String(Math.round(video.currentTime)));
        } catch (_) { /* storm-monolith handled */ void _; }
      }
      saveMediaResumeSnapshot({
        time_seconds: Math.round(video.currentTime),
        duration_seconds: Math.round(video.duration || 0),
        forceSync: true
      });
    }
  });
  const dismissResumeOnPlay = () => {
    if (isResumePromptPending) {
      hideResumePromptBanner();
      isResumePromptPending = false;
    }
  };
  video.addEventListener('play', dismissResumeOnPlay);
  video.addEventListener('playing', () => {
    dismissResumeOnPlay();
    syncStreamDuration();
  });

  if (!video.dataset.hasPipListener) {
    video.dataset.hasPipListener = 'true';
    const syncNativePipBtn = () => {
      const pipBtn = document.getElementById('player-pip-btn');
      const modal = document.getElementById('cinema-modal');
      if (!pipBtn) return;
      const isPipActive = Boolean(modal?.classList.contains('is-mini-pip') || document.pictureInPictureElement);
      pipBtn.classList.toggle('active', isPipActive);
      setStormButtonTooltip(pipBtn, isPipActive ? 'Развернуть из мини-плеера (PiP)' : 'Картинка в картинке (PiP)');
    };
    video.addEventListener('enterpictureinpicture', syncNativePipBtn);
    video.addEventListener('leavepictureinpicture', syncNativePipBtn);
  }

  // P0-202 & P2-203: Однократная привязка AFR rVFC и MediaSession на видеоэлемент (без дублирования при смене серий)
  if (!video.dataset.hasKp1RuntimeListeners) {
    video.dataset.hasKp1RuntimeListeners = 'true';
    video.addEventListener('loadedmetadata', () => syncAndroidMediaSession(video, !video.paused));
    video.addEventListener('play', () => syncAndroidMediaSession(video, true));
    video.addEventListener('pause', () => syncAndroidMediaSession(video, false));
    video.addEventListener('ended', () => syncAndroidMediaSession(video, false));
    video.addEventListener('seeked', () => syncAndroidMediaSession(video, !video.paused));
    video.addEventListener('playing', () => {
      syncAndroidMediaSession(video, true);
      startVideoFrameRateProbe(video);
    });
  }
  syncStreamDuration();

  // 1. Ambilight
  initAmbilight(video);

  // 2. Субтитры и аудиодорожки
  initSubtitlesManager(video, wrapper);

  // 3. Синхронизация Кинокомнаты
  if (getActiveRoom()) {
    attachPlayerToRoom(video);
  }

  // 4. Логика пропуска опенингов и эндингов (Smart Skip)
  initSmartSkip(video);

  // 5. Ночной режим звука (Web Audio компрессор)
  applyNightModeAudio(video);

  // 6. Профессиональный движок видео и звука (P0-201 Lazy DSP + P0-205 Mali-G31 HWC Zero-Copy защита)
  applyProVideoSettings(video);
  if (!isAudioPassthroughEnabled() && hasActiveProAudioDsp()) {
    initProAudioEngine(video);
  } else if (typeof window !== 'undefined' && !video._stormAudioSource) {
    window.StormAudioPassthroughActive = true;
  }
  if (!isLowPowerGpuDevice() && getVideoUpscalerShader() !== 'off') {
    initVideoUpscalerShaders(video);
  } else {
    stopVideoUpscalerShaders();
  }

  // 7. STORM CleanView & AdShield
  mountCleanViewOverlay(wrapper);

  // 7. X-Ray режим на паузе
  setupXRayMode(video, wrapper);

  // 7. Покадровая навигация (Thumbnail Scrubbing)
  setupThumbnailScrubbing(video);

  // 8. Автоматический динамический прогресс просмотра (с троттлингом DOM-записей для 4K)
  let lastSyncTime = 0;
  let lastUiUpdateTime = 0;
  let lastRenderedPercent = -1;
  video.addEventListener('timeupdate', () => {
    const curTime = video.currentTime;
    const dur = video.duration;
    if (!dur || isNaN(dur)) return;

    // Автопереключение серии при окончании HLS/MP4 потока (когда стрим останавливается за 0.8-1.5 сек до duration)
    if (dur > 30 && curTime >= dur - 1.2 && !video.dataset.hasEndedTriggered) {
      const isSeries = checkIfMediaIsSeries(currentMedia);
      if (isSeries && isAutoNextEnabled()) {
        video.dataset.hasEndedTriggered = 'true';
        setTimeout(() => { delete video.dataset.hasEndedTriggered; }, 6000);
        const endSeason = Math.max(1, Number(quickBarActiveSeason || activeTrackingSeason || currentMedia?.season || 1));
        const endEp = Math.max(1, Number(quickBarActiveEpisode || activeTrackingEpisode || currentEpisodeIndex || currentMedia?.episode || 1));
        if (currentMedia?.id) {
          markEpisodeWatched(currentMedia.id, endSeason, endEp, true);
          saveMediaResumeSnapshot({
            season: endSeason,
            episode: endEp,
            time_seconds: Math.round(dur),
            duration_seconds: Math.round(dur),
            progress_percent: 100,
            forceSync: true
          });
        }
        showToast('Серия завершена. Запуск следующей серии...', 'info');
        setTimeout(() => {
          playInPlayerNextEpisode();
        }, 800);
        return;
      }
    }

    const now = Date.now();
    // Троттлинг DOM-записей (не чаще 1 раза в 250 мс для экономии GPU/CPU в 4K)
    if (now - lastUiUpdateTime < 250) return;
    lastUiUpdateTime = now;

    if (isFinite(dur) && dur > 30) {
      const durEl = document.querySelector('#cinema-side-info [data-info="duration"]');
      const expected = formatDurationDisplay(dur);
      if (durEl && expected && durEl.textContent.trim() !== expected) {
        updateSidebarDuration(dur);
      }
    }
    const percent = Math.min(100, Math.round((curTime / dur) * 100));
    currentProgressPercent = percent;
    currentWatchTimeSeconds = Math.round(curTime);

    if (percent !== lastRenderedPercent) {
      lastRenderedPercent = percent;
      const slider = document.getElementById('player-progress-slider');
      const label = document.getElementById('player-progress-label');
      if (slider && slider.value != percent) slider.value = percent;
      if (label) label.textContent = `${percent}%`;
    }

      const activeSeasonForSync = Math.max(1, Number(quickBarActiveSeason || activeTrackingSeason || currentMedia?.season || 1));
      const activeEpisodeForSync = Math.max(1, Number(quickBarActiveEpisode || activeTrackingEpisode || currentEpisodeIndex || currentMedia?.episode || 1));

      // При достижении 90% (начало финальных титров) автоматически отмечаем просмотренным
      if (percent >= 90 && currentMedia) {
        const isSeries = currentMedia.media_type === 'series' || currentMedia.media_type === 'anime-series' || currentMedia.media_type === 'cartoon-series';
        if (isSeries) {
          markEpisodeWatched(currentMedia.id, activeSeasonForSync, activeEpisodeForSync, true);
        } else if (currentMedia.user_status !== 'completed') {
          currentMedia.user_status = 'completed';
          saveBookmarkStatus(currentMedia, 'completed');
          renderStatusButtons('completed');
        }
      }

      if (now - lastSyncTime >= 10000 && currentMedia) {
        lastSyncTime = now;
        saveMediaResumeSnapshot({
          season: activeSeasonForSync,
          episode: activeEpisodeForSync,
          time_seconds: currentWatchTimeSeconds,
          duration_seconds: Math.round(video.duration),
          forceSync: true
        });
      }
  });

  // 9. Сохранение и автоприменение скорости воспроизведения
  applySavedPlaybackSpeed(video);
  video.addEventListener('loadedmetadata', () => applySavedPlaybackSpeed(video));
  video.addEventListener('play', () => applySavedPlaybackSpeed(video));
  video.addEventListener('ratechange', () => {
    if (video.playbackRate) {
      localStorage.setItem('storm_playback_speed', String(video.playbackRate));
      updateInPlayerSpeedDisplay(video.playbackRate);
    }
  });

  // 10. Автопереход к следующей серии сериала или следующей части франшизы
  video.addEventListener('ended', async () => {
    const isSeries = checkIfMediaIsSeries(currentMedia);
    if (isSeries) {
      if (video.dataset.hasEndedTriggered) return;
      video.dataset.hasEndedTriggered = 'true';
      setTimeout(() => { delete video.dataset.hasEndedTriggered; }, 5000);

      const endSeason = Math.max(1, Number(quickBarActiveSeason || activeTrackingSeason || currentMedia?.season || 1));
      const endEp = Math.max(1, Number(quickBarActiveEpisode || activeTrackingEpisode || currentEpisodeIndex || currentMedia?.episode || 1));
      const endDur = Math.round(video.duration || activeTrackingDurationSeconds || 1440);
      if (currentMedia?.id) {
        markEpisodeWatched(currentMedia.id, endSeason, endEp, true);
        saveMediaResumeSnapshot({
          season: endSeason,
          episode: endEp,
          time_seconds: endDur,
          duration_seconds: endDur,
          progress_percent: 100,
          forceSync: true
        });
      }

      showToast('Воспроизведение завершено. Запуск следующей серии...', 'info');
      setTimeout(() => {
        playInPlayerNextEpisode();
      }, 1000);
      return;
    }

    if (currentMedia && currentMedia.user_status !== 'completed') {
      currentMedia.user_status = 'completed';
      await saveBookmarkStatus(currentMedia, 'completed');
      renderStatusButtons('completed');
    }
    await autoAdvanceNextFranchiseItem();
  });

  // 11. Монтирование интеллектуального оверлея плеера и серий
  mountInPlayerOverlay(wrapper);
}

// ==========================================
// НОЧНОЙ РЕЖИМ ЗВУКА (NIGHT MODE AUDIO)
// ==========================================
export function toggleNightModeAudio(video = document.getElementById('storm-video-player')) {
  nightAudioModeEnabled = !getProAudioNightMode();
  setProAudioNightMode(nightAudioModeEnabled);
  try {
    localStorage.setItem('storm_night_audio', nightAudioModeEnabled ? 'true' : 'false');
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  showToast(`Ночной режим звука: ${nightAudioModeEnabled ? 'Включен (диалоги четче, взрывы мягче)' : 'Выключен (стандартный звук)'}`, 'info');

  const btn = document.getElementById('toggle-night-audio-btn');
  if (btn) {
    btn.classList.toggle('active', nightAudioModeEnabled);
    const badge = btn.querySelector('.night-audio-badge');
    if (badge) {
      badge.textContent = nightAudioModeEnabled ? 'ВКЛ' : 'ВЫКЛ';
      badge.style.color = nightAudioModeEnabled ? 'var(--storm-accent-green, #10b981)' : 'var(--text-muted)';
    }
  }
}

export function applyNightModeAudio(video) {
  const saved = localStorage.getItem('storm_night_audio') === 'true';
  nightAudioModeEnabled = saved;
  if (saved) {
    setProAudioNightMode(true);
  } else if (getProAudioNightMode()) {
    setProAudioNightMode(false);
  }

  const btn = document.getElementById('toggle-night-audio-btn');
  if (btn) {
    btn.classList.toggle('active', nightAudioModeEnabled);
    const badge = btn.querySelector('.night-audio-badge');
    if (badge) {
      badge.textContent = nightAudioModeEnabled ? 'ВКЛ' : 'ВЫКЛ';
      badge.style.color = nightAudioModeEnabled ? 'var(--storm-accent-green, #10b981)' : 'var(--text-muted)';
    }
  }
}

if (typeof window !== 'undefined' && !window._stormNightAudioSyncListenerAttached) {
  window._stormNightAudioSyncListenerAttached = true;
  window.addEventListener('storm:night-audio-changed', (e) => {
    nightAudioModeEnabled = Boolean(e?.detail?.enabled);
    const btn = document.getElementById('toggle-night-audio-btn');
    if (btn) {
      btn.classList.toggle('active', nightAudioModeEnabled);
      const badge = btn.querySelector('.night-audio-badge');
      if (badge) {
        badge.textContent = nightAudioModeEnabled ? 'ВКЛ' : 'ВЫКЛ';
        badge.style.color = nightAudioModeEnabled ? 'var(--storm-accent-green, #10b981)' : 'var(--text-muted)';
      }
    }
  });
}

// ==========================================
// X-RAY РЕЖИМ (АКТЕРЫ И САУНДТРЕКИ НА ПАУЗЕ)
// ==========================================
function setupXRayMode(video, wrapper) {
  if (!video || !wrapper) return;

  // Автоматическое навязчивое открытие X-Ray на паузе отключено, чтобы не блокировать управление видео и экраном на мобильных.
  // Пользователь может открыть X-Ray вручную через студийное меню (toggleXRayManual).
  video.addEventListener('play', () => {
    hideXRayPanel(wrapper);
  });
}

let xrayAudioElement = null;
let currentPlayingTrackUrl = null;

function renderXRaySoundtrackTab(musicTab, soundtrack, panel) {
  if (!musicTab || !soundtrack) return;
  const tracks = soundtrack.tracks || [];

  musicTab.innerHTML = `
    <div style="font-size: 11.5px; color: var(--text-muted); margin-bottom: 10px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; align-items: center;">
      <span>Альбом: <b style="color: var(--text-primary);">${soundtrack.album || soundtrack.title}</b></span>
      <span>Композитор / Исполнитель: <b style="color: var(--accent);">${soundtrack.artist}</b></span>
    </div>
    <div class="xray-tracks-list">
      ${tracks.length > 0 ? tracks.map(t => {
        const isPlaying = currentPlayingTrackUrl === t.preview_url && t.preview_url;
        return `
          <div class="xray-track-item ${isPlaying ? 'is-playing' : ''}" data-track-url="${t.preview_url || ''}">
            <div class="xray-track-info" style="display: flex; align-items: center; gap: 10px;">
              ${t.preview_url ? `
                <button type="button" class="xray-track-play-btn" data-preview-url="${t.preview_url}" title="${isPlaying ? 'Пауза' : 'Прослушать отрывок'}">
                  ${isPlaying ? _ico('pause', 12) : _ico('play', 12)}
                </button>
              ` : `<span class="xray-track-num">${t.number || _ico('music', 13)}</span>`}
              ${t.artwork ? `<img src="${t.artwork}" alt="${t.title}" class="xray-track-thumb" onerror="this.style.display='none'">` : ''}
              <div>
                <div class="xray-track-title" style="font-weight: 700; font-size: 13px; display: flex; align-items: center; gap: 6px;">
                  <span>${t.title}</span>
                  ${isPlaying ? '<div class="xray-track-eq-anim"><span></span><span></span><span></span></div>' : ''}
                </div>
                <div class="xray-track-scene" style="font-size: 11px; color: var(--text-muted);">${t.artist || t.scene || ''}</div>
              </div>
            </div>
            <span class="xray-track-dur" style="font-size: 12px; font-weight: 600; color: var(--text-secondary);">${t.duration || '03:30'}</span>
          </div>
        `;
      }).join('') : '<div style="color: var(--text-muted); font-size: 12px; padding: 12px; text-align: center;">Саундтреки для данного релиза уточняются...</div>'}
    </div>
  `;

  // Обработка клика по воспроизведению отрывка
  musicTab.querySelectorAll('.xray-track-play-btn').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const url = btn.dataset.previewUrl;
      if (!url) return;

      if (currentPlayingTrackUrl === url && xrayAudioElement && !xrayAudioElement.paused) {
        xrayAudioElement.pause();
        currentPlayingTrackUrl = null;
        renderXRaySoundtrackTab(musicTab, soundtrack, panel);
        return;
      }

      if (xrayAudioElement) {
        xrayAudioElement.pause();
        xrayAudioElement = null;
      }

      xrayAudioElement = new Audio(url);
      xrayAudioElement.volume = 0.85;
      xrayAudioElement.play().then(() => {
        currentPlayingTrackUrl = url;
        renderXRaySoundtrackTab(musicTab, soundtrack, panel);
      }).catch(() => {
        showToast('Не удалось запустить онлайн-воспроизведение отрывка', 'warning');
      });

      xrayAudioElement.onended = () => {
        currentPlayingTrackUrl = null;
        renderXRaySoundtrackTab(musicTab, soundtrack, panel);
      };
    };
  });
}

function renderXRayCastTab(castTab, cast) {
  if (!castTab) return;
  castTab.innerHTML = `
    <div class="xray-cast-row">
      ${cast.length > 0 ? cast.map(c => `
        <div class="xray-actor-card" data-person-id="${c.id || ''}" data-person-name="${c.name || ''}" title="Нажмите, чтобы открыть фильмографию">
          <img src="${getSafePersonPhotoUrl(c.photo)}" alt="${c.name}" class="xray-actor-img" onerror="this.src='assets/avatar_default.svg'">
          <div style="min-width: 0;">
            <div class="xray-actor-name">${c.name}</div>
            <div class="xray-actor-role">${c.character || 'В главных ролях'}</div>
          </div>
        </div>
      `).join('') : '<div style="color: var(--text-muted); font-size: 12px; padding: 8px;">Информация об актерском составе загружается...</div>'}
    </div>
  `;

  castTab.querySelectorAll('[data-person-id]').forEach(card => {
    card.onclick = () => {
      const pid = card.dataset.personId;
      const pname = card.dataset.personName;
      if ((pid || pname) && typeof openPersonModal === 'function') {
        openPersonModal(pid || pname, pname);
      }
    };
  });
}

function renderXRayTriviaTab(triviaTab, triviaList) {
  if (!triviaTab) return;
  triviaTab.innerHTML = `
    <div class="xray-trivia-list">
      ${triviaList.map(item => `
        <div class="xray-trivia-item">
          <span class="xray-trivia-label">${item.label}:</span>
          <span class="xray-trivia-content">${item.content}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function showXRayPanel(wrapper) {
  if (!currentMedia) return;
  let panel = wrapper.querySelector('#player-xray-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'player-xray-panel';
    panel.className = 'player-xray-panel';
    wrapper.appendChild(panel);
  }

  const cleanTitle = cleanVideoTitle(currentMedia.title);
  const cast = currentMedia.cast || [];
  const directors = currentMedia.directors || [];
  const composers = currentMedia.composers || [];
  const writers = currentMedia.writers || [];
  const cinematographers = currentMedia.cinematographers || [];

  const primaryComposer = composers[0]?.name || (directors[0]?.name ? `Оркестр под управлением ${directors[0].name}` : 'Оригинальный композитор');
  const soundtrack = currentMedia.soundtrack || {
    title: `${cleanTitle} (Original Soundtrack)`,
    artist: primaryComposer,
    album: `${cleanTitle} OST`,
    tracks: [
      { number: 1, title: `${cleanTitle} (Main Theme)`, artist: primaryComposer, duration: '03:42', scene: 'Заглавная тема фильма' },
      { number: 2, title: 'Cinematic Progression', artist: primaryComposer, duration: '02:35', scene: 'Развитие сюжета' },
      { number: 3, title: 'High Stakes and Climax', artist: primaryComposer, duration: '04:12', scene: 'Ключевая драматическая сцена' },
      { number: 4, title: 'End Credits Suite', artist: primaryComposer, duration: '03:50', scene: 'Финальные титры' }
    ]
  };

  const triviaList = currentMedia.trivia && currentMedia.trivia.length > 0 ? currentMedia.trivia : [
    ...(currentMedia.release_date || currentMedia.year ? [{ label: 'Премьера', content: `Официальный релиз ${currentMedia.release_date || currentMedia.year} года.` }] : []),
    ...(currentMedia.countries && currentMedia.countries.length > 0 ? [{ label: 'Производство', content: Array.isArray(currentMedia.countries) ? currentMedia.countries.map(c => (typeof c === 'string' ? c : c?.name)).filter(Boolean).join(', ') : String(currentMedia.countries) }] : [])
  ];

  const crewList = [
    ...directors.map(d => ({ ...d, role: d.role || 'Режиссер' })),
    ...composers.map(c => ({ ...c, role: 'Композитор' })),
    ...writers.map(w => ({ ...w, role: 'Сценарист' })),
    ...cinematographers.map(c => ({ ...c, role: 'Оператор' }))
  ];

  panel.innerHTML = `
    <div class="xray-header">
      <div class="xray-title-group">
        <div class="xray-title">
          <span>${_ico('search', 15)}</span>
          <span>X-Ray: ${cleanTitle}</span>
        </div>
        <div class="xray-scene-music" title="Официальный саундтрек картины">
          <span>${_ico('music', 14)}</span>
          <span id="xray-soundtrack-title"><b>${soundtrack.tracks?.[0]?.title || soundtrack.title}</b> - ${soundtrack.artist}</span>
        </div>
      </div>

      <div style="display: flex; align-items: center; gap: 10px;">
        <div class="xray-tabs-nav">
          <button type="button" class="xray-tab-btn active" data-xray-tab="cast">${_ico('drama', 13)} В кадре (${cast.length})</button>
          <button type="button" class="xray-tab-btn" data-xray-tab="music">${_ico('music', 13)} Саундтрек</button>
          <button type="button" class="xray-tab-btn" data-xray-tab="trivia">${_ico('lightbulb', 13)} Факты (${triviaList.length})</button>
          <button type="button" class="xray-tab-btn" data-xray-tab="crew">${_ico('film', 13)} Создатели (${crewList.length})</button>
        </div>
        <button type="button" class="storm-btn storm-btn-sm" id="close-xray-btn" style="padding: 4px 8px;" title="Скрыть панель X-Ray" aria-label="Скрыть панель X-Ray">${_ico('close', 14)}</button>
      </div>
    </div>

    <!-- Вкладка 1: Актеры в кадре -->
    <div class="xray-tab-content active" id="xray-tab-cast"></div>

    <!-- Вкладка 2: Саундтрек и музыка -->
    <div class="xray-tab-content" id="xray-tab-music"></div>

    <!-- Вкладка 3: Интересные факты (Trivia) -->
    <div class="xray-tab-content" id="xray-tab-trivia"></div>

    <!-- Вкладка 4: Создатели картины -->
    <div class="xray-tab-content" id="xray-tab-crew">
      <div class="xray-crew-list">
        ${crewList.length > 0 ? crewList.map(person => `
          <div class="xray-crew-card" data-person-id="${person.id || ''}" data-person-name="${person.name || ''}" style="cursor: pointer;" title="Открыть фильмографию">
            <img src="${getSafePersonPhotoUrl(person.photo)}" alt="${person.name}" class="xray-crew-img" onerror="this.src='assets/avatar_default.svg'">
            <div>
              <div class="xray-crew-name">${person.name}</div>
              <div class="xray-crew-role">${person.role}</div>
            </div>
          </div>
        `).join('') : '<div style="color: var(--text-muted); font-size: 12px; padding: 8px;">Данные о съемочной группе уточняются...</div>'}
      </div>
    </div>
  `;

  const castTab = panel.querySelector('#xray-tab-cast');
  const musicTab = panel.querySelector('#xray-tab-music');
  const triviaTab = panel.querySelector('#xray-tab-trivia');

  renderXRayCastTab(castTab, cast);
  renderXRaySoundtrackTab(musicTab, soundtrack, panel);
  renderXRayTriviaTab(triviaTab, triviaList);

  // Фоновая загрузка реальных саундтреков с iTunes
  if (!currentMedia.soundtrackLoaded) {
    fetch(`/api/media/soundtrack?title=${encodeURIComponent(cleanTitle)}&original_title=${encodeURIComponent(currentMedia.original_title || '')}&year=${encodeURIComponent(currentMedia.year || '')}`)
      .then(res => res.json())
      .then(data => {
        if (data && data.tracks && data.tracks.length > 0) {
          currentMedia.soundtrack = data;
          currentMedia.soundtrackLoaded = true;
          const currentMusicTab = panel.querySelector('#xray-tab-music');
          if (currentMusicTab) renderXRaySoundtrackTab(currentMusicTab, data, panel);
          const stTitle = panel.querySelector('#xray-soundtrack-title');
          if (stTitle) stTitle.innerHTML = `<b>${data.tracks[0]?.title || data.title}</b> - ${data.artist}`;
        }
      })
      .catch(() => {});
  }

  // Фоновое обогащение актерского состава, если актеров нет
  if (cast.length === 0 && currentMedia.title) {
    (async () => {
      try {
        let loadedCast = null;
        if (currentMedia.id) {
          const src = currentMedia.source || 'tmdb';
          const r = await fetch(`/api/media/${encodeURIComponent(src)}/${encodeURIComponent(currentMedia.id)}/cast`);
          if (r.ok) {
            const data = await r.json();
            if (data?.cast?.length) loadedCast = data.cast;
          }
        }
        if (!loadedCast || !loadedCast.length) {
          const r = await fetch(`/api/media/cast?title=${encodeURIComponent(cleanTitle)}`);
          if (r.ok) {
            const data = await r.json();
            if (data?.cast?.length) loadedCast = data.cast;
          }
        }
        if (loadedCast && loadedCast.length) {
          currentMedia.cast = loadedCast;
          const cTab = panel.querySelector('#xray-tab-cast');
          if (cTab) renderXRayCastTab(cTab, loadedCast);
          const castBtn = panel.querySelector('[data-xray-tab="cast"]');
          if (castBtn) castBtn.innerHTML = `${_ico('drama', 13)} В кадре (${loadedCast.length})`;
          return;
        }
      } catch (_) { /* storm-monolith handled */ void _; }

      // TMDB поиск как глубокий fallback
      try {
        const r = await fetch(`/api/media/search?q=${encodeURIComponent(cleanTitle)}&source=tmdb`);
        const data = await r.json();
        if (data?.items?.length > 0) {
          const first = data.items[0];
          const res = await fetch(`/api/media/item?id=${first.id}&source=tmdb&media_type=${first.media_type || ''}&title=${encodeURIComponent(cleanTitle)}`);
          if (res.ok) {
            const full = await res.json();
            if (full.cast?.length) {
              currentMedia.cast = full.cast;
              currentMedia.directors = full.directors || currentMedia.directors;
              currentMedia.composers = full.composers || currentMedia.composers;
              currentMedia.writers = full.writers || currentMedia.writers;
              currentMedia.cinematographers = full.cinematographers || currentMedia.cinematographers;
              if (full.trivia?.length) currentMedia.trivia = full.trivia;

              const cTab = panel.querySelector('#xray-tab-cast');
              if (cTab) renderXRayCastTab(cTab, full.cast);
              const tTab = panel.querySelector('#xray-tab-trivia');
              if (tTab && full.trivia?.length) renderXRayTriviaTab(tTab, full.trivia);
              const castBtn = panel.querySelector('[data-xray-tab="cast"]');
              if (castBtn) castBtn.innerHTML = `${_ico('drama', 13)} В кадре (${full.cast.length})`;
            }
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    })();
  }

  // Переключение вкладок X-Ray
  panel.querySelectorAll('.xray-tab-btn').forEach(btn => {
    btn.onclick = () => {
      panel.querySelectorAll('.xray-tab-btn').forEach(b => b.classList.remove('active'));
      panel.querySelectorAll('.xray-tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      const targetTab = panel.querySelector(`#xray-tab-${btn.dataset.xrayTab}`);
      if (targetTab) targetTab.classList.add('active');
    };
  });

  // Клик по персоне съемочной группы для перехода в фильмографию
  panel.querySelectorAll('#xray-tab-crew [data-person-id]').forEach(card => {
    card.onclick = () => {
      const pid = card.dataset.personId;
      const pname = card.dataset.personName;
      if ((pid || pname) && typeof openPersonModal === 'function') {
        openPersonModal(pid || pname, pname);
      }
    };
  });

  const closeBtn = panel.querySelector('#close-xray-btn');
  if (closeBtn) closeBtn.onclick = () => hideXRayPanel(wrapper);
  panel.style.display = 'flex';
  xrayVisible = true;
}

function hideXRayPanel(wrapper) {
  const panel = wrapper?.querySelector('#player-xray-panel');
  if (panel) {
    panel.style.display = 'none';
  }
  if (xrayAudioElement) {
    xrayAudioElement.pause();
    xrayAudioElement = null;
    currentPlayingTrackUrl = null;
  }
  xrayVisible = false;
}

export function toggleXRayManual() {
  const wrapper = document.getElementById('cinema-player-wrapper');
  if (!wrapper) return;
  if (xrayVisible) {
    hideXRayPanel(wrapper);
  } else {
    showXRayPanel(wrapper);
  }
}

// ==========================================
// ПОКАДРОВАЯ НАВИГАЦИЯ (THUMBNAIL SCRUBBING)
// ==========================================
function setupThumbnailScrubbing(video) {
  const slider = document.getElementById('player-progress-slider');
  const preview = document.getElementById('player-scrubber-preview');
  const canvas = document.getElementById('scrubber-thumb-canvas');
  const timeEl = document.getElementById('scrubber-thumb-time');
  const chapterEl = document.getElementById('scrubber-thumb-chapter');

  if (!slider || !preview) return;

  slider.onmouseenter = () => {
    preview.style.display = 'flex';
  };

  slider.onmouseleave = () => {
    preview.style.display = 'none';
  };

  slider.onmousemove = (e) => {
    const rect = slider.getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const leftPx = percent * rect.width;
    preview.style.left = `${leftPx}px`;

    const duration = video?.duration || 7200;
    const targetSeconds = percent * duration;
    if (timeEl) timeEl.textContent = formatMediaTime(targetSeconds);

    if (chapterEl) {
      chapterEl.textContent = percent < 0.05 ? 'Вступление' : (percent > 0.9 ? 'Титры' : 'Сцена фильма');
    }

    if (canvas && video && video.readyState >= 2) {
      try {
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }
  };
}

function formatMediaTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ==========================================
// AMBILIGHT (ДИНАМИЧЕСКАЯ ПОДСВЕТКА И НАСТРОЙКИ)
// ==========================================
function hexToRgb(hex) {
  const clean = (hex || '#00d2ff').replace('#', '');
  const bigint = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

function hslToRgb(h, s, l) {
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }
  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(b * 255)
  };
}

function initAmbilight(video) {
  ambilightEnabled = resolveAmbilightEnabled();
  if (!ambilightEnabled) {
    stopAmbilight();
    return;
  }

  if (!ambilightCanvas) {
    ambilightCanvas = document.createElement('canvas');
    ambilightCanvas.width = 16;
    ambilightCanvas.height = 9;
    ambilightCtx = ambilightCanvas.getContext('2d', { willReadFrequently: true });
  }

  startAmbilightLoop(video);
}

export function toggleAmbilight() {
  ambilightEnabled = !ambilightEnabled;
  try {
    localStorage.setItem('storm_ambilight', ambilightEnabled ? 'true' : 'false');
  } catch (_) { /* storm-monolith handled */ void _; }
  const profileToggle = document.getElementById('profile-ambilight-toggle');
  if (profileToggle && profileToggle.checked !== ambilightEnabled) {
    profileToggle.checked = ambilightEnabled;
  }
  const aura = document.getElementById('player-ambilight-aura');
  const studioTab = document.getElementById('studio-tab-ambilight');
  if (studioTab) {
    studioTab.classList.toggle('active-glow', ambilightEnabled);
  }
  const masterBtn = document.getElementById('ambilight-master-toggle-btn');
  if (masterBtn) {
    masterBtn.className = `storm-btn storm-btn-sm ${ambilightEnabled ? 'storm-btn-primary' : 'storm-btn-secondary'}`;
    masterBtn.innerHTML = ambilightEnabled
      ? `${_ico('dot-live', 10)} <span>Включен</span>`
      : `${_ico('dot-idle', 10)} <span>Выключен</span>`;
  }

  if (ambilightEnabled) {
    trackClientAction('use_ambilight');
    showToast('Динамическая подсветка Ambilight включена', 'info');
    const video = document.getElementById('storm-video-player');
    if (!ambilightCanvas) {
      ambilightCanvas = document.createElement('canvas');
      ambilightCanvas.width = 16;
      ambilightCanvas.height = 9;
      ambilightCtx = ambilightCanvas.getContext('2d', { willReadFrequently: true });
    }
    startAmbilightLoop(video);
  } else {
    stopAmbilight();
    if (aura) {
      aura.classList.remove('active');
      aura.style.opacity = '0';
      aura.style.boxShadow = 'none';
      aura.style.background = 'none';
    }
    showToast('Подсветка Ambilight выключена', 'info');
  }

  if (typeof window !== 'undefined' && !_isDispatchingAmbilightSetting) {
    _isDispatchingAmbilightSetting = true;
    try {
      window.dispatchEvent(new CustomEvent('storm:setting-changed', {
        detail: { key: 'ambilight', value: ambilightEnabled, source: 'player' }
      }));
    } finally {
      _isDispatchingAmbilightSetting = false;
    }
  }
}

export function toggleAmbilightSettings() {
  const host = document.getElementById('ambilight-settings-panel-host');
  if (!host) return;

  if (host.innerHTML.trim()) {
    host.innerHTML = '';
  } else {
    renderAmbilightSettings(host);
  }
}

function renderAmbilightSettings(host, options = {}) {
  const inDrawer = Boolean(options?.inDrawer || host?.closest?.('#player-studio-drawer'));
  const onClose = typeof options?.onClose === 'function' ? options.onClose : null;
  const closePanel = () => {
    if (onClose) {
      onClose();
    } else {
      host.innerHTML = '';
    }
  };

  host.innerHTML = `
    <div class="ambilight-settings-panel">
      ${inDrawer ? '' : `
      <div class="ambilight-settings-header">
        <div class="ambilight-settings-title">
          <span>${_ico('palette', 16)}</span>
          <span>Настройки подсветки Ambilight</span>
        </div>
        <button type="button" class="storm-btn storm-btn-sm" id="close-ambilight-settings-btn" style="padding: 2px 8px;" aria-label="Закрыть">${_ico('close', 14)}</button>
      </div>
      `}

      <!-- Главный переключатель состояния Ambilight -->
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding: 8px 12px; background: var(--hyp-surf-2, var(--bg-tertiary)); border-radius: 8px; border: 1px solid var(--hyp-border, var(--border-subtle)); color: var(--hyp-fg, var(--text-primary));">
        <span style="font-size: 12px; font-weight: 700;">Состояние подсветки:</span>
        <button type="button" class="storm-btn storm-btn-sm ${ambilightEnabled ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="ambilight-master-toggle-btn">
          ${ambilightEnabled ? `${_ico('dot-live', 10)} <span>Включен</span>` : `${_ico('dot-idle', 10)} <span>Выключен</span>`}
        </button>
      </div>

      <!-- Выбор режима свечения -->
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button type="button" class="storm-btn storm-btn-sm ${ambilightSettings.mode === 'auto' ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="mode-auto-btn">
          ${_ico('sparkle', 14)} Авто / RGB перелив
        </button>
        <button type="button" class="storm-btn storm-btn-sm ${ambilightSettings.mode === 'preset' ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="mode-preset-btn">
          ${_ico('gem', 14)} Пресеты цветов
        </button>
        <button type="button" class="storm-btn storm-btn-sm ${ambilightSettings.mode === 'custom' ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="mode-custom-btn">
          ${_ico('target', 14)} Свой цвет
        </button>
      </div>

      <!-- Палитра пресетов -->
      <div id="ambilight-presets-block" style="display: ${ambilightSettings.mode === 'preset' ? 'flex' : 'none'}; flex-direction: column; gap: 6px;">
        <div style="font-size: 11px; font-weight: 700; color: var(--text-muted);">Выберите палитру:</div>
        <div class="ambilight-presets-row">
          ${AMBILIGHT_PRESETS.map(p => `
            <button type="button" class="ambilight-preset-btn ${ambilightSettings.color === p.color ? 'active' : ''}" data-color="${p.color}" style="background: ${p.color};" title="${p.name}"></button>
          `).join('')}
        </div>
      </div>

      <!-- Свой цвет (Color Picker) -->
      <div id="ambilight-custom-color-block" style="display: ${ambilightSettings.mode === 'custom' ? 'flex' : 'none'}; align-items: center; gap: 10px;">
        <input type="color" id="ambilight-custom-picker" value="${ambilightSettings.color}" style="width: 44px; height: 36px; border-radius: 8px; border: 1px solid var(--border-color); background: transparent; cursor: pointer;">
        <span style="font-size: 13px; font-weight: 700; color: var(--text-secondary);" id="ambilight-custom-hex">${ambilightSettings.color}</span>
      </div>

      <!-- Ползунки яркости и радиуса размытия -->
      <div class="ambilight-sliders-row">
        <div>
          <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; margin-bottom: 4px;">
            <span>Яркость свечения</span>
            <span id="ambilight-intensity-val">${ambilightSettings.intensity}%</span>
          </div>
          <input type="range" class="storm-slider" id="ambilight-intensity-slider" min="10" max="100" value="${ambilightSettings.intensity}">
        </div>
        <div>
          <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; margin-bottom: 4px;">
            <span>Размер ауры (размытие)</span>
            <span id="ambilight-blur-val">${ambilightSettings.blur}px</span>
          </div>
          <input type="range" class="storm-slider" id="ambilight-blur-slider" min="20" max="150" value="${ambilightSettings.blur}">
        </div>
      </div>

      <!-- Кнопки сохранения и закрытия -->
      <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px;">
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="ambilight-cancel-panel-btn">Отмена</button>
        <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="ambilight-save-close-btn">${_ico('save', 14)} Сохранить и закрыть</button>
      </div>

      <!-- Секция умного дома (WLED / Hue) -->
      <div id="smart-lights-mount" style="margin-top: 14px; border-top: 1px solid var(--border-subtle); padding-top: 12px;"></div>
    </div>
  `;

  const closeBtn = host.querySelector('#close-ambilight-settings-btn');
  if (closeBtn) closeBtn.onclick = closePanel;

  const masterToggleBtn = host.querySelector('#ambilight-master-toggle-btn');
  if (masterToggleBtn) {
    masterToggleBtn.onclick = () => {
      toggleAmbilight();
      masterToggleBtn.className = `storm-btn storm-btn-sm ${ambilightEnabled ? 'storm-btn-primary' : 'storm-btn-secondary'}`;
      masterToggleBtn.innerHTML = ambilightEnabled
        ? `${_ico('dot-live', 10)} <span>Включен</span>`
        : `${_ico('dot-idle', 10)} <span>Выключен</span>`;
      applyAmbilightInstantGlow();
    };
  }

  const saveCloseBtn = host.querySelector('#ambilight-save-close-btn');
  if (saveCloseBtn) {
    saveCloseBtn.onclick = () => {
      saveAmbilightSettings();
      applyAmbilightInstantGlow();
      closePanel();
      showToast('Настройки Ambilight сохранены', 'success');
    };
  }

  const cancelPanelBtn = host.querySelector('#ambilight-cancel-panel-btn');
  if (cancelPanelBtn) {
    cancelPanelBtn.onclick = closePanel;
  }

  // Монтируем панель умной подсветки
  const lightsMount = host.querySelector('#smart-lights-mount');
  if (lightsMount) renderSmartLightsSettings(lightsMount);

  const modeAuto = host.querySelector('#mode-auto-btn');
  const modePreset = host.querySelector('#mode-preset-btn');
  const modeCustom = host.querySelector('#mode-custom-btn');

  const updateModeButtons = (activeMode) => {
    ambilightSettings.mode = activeMode;
    applyAmbilightInstantGlow();
    renderAmbilightSettings(host, options);
  };

  if (modeAuto) modeAuto.onclick = () => updateModeButtons('auto');
  if (modePreset) modePreset.onclick = () => updateModeButtons('preset');
  if (modeCustom) modeCustom.onclick = () => updateModeButtons('custom');

  // Пресеты
  host.querySelectorAll('.ambilight-preset-btn').forEach(btn => {
    btn.onclick = () => {
      ambilightSettings.color = btn.dataset.color;
      ambilightSettings.mode = 'preset';
      applyAmbilightInstantGlow();
      renderAmbilightSettings(host, options);
    };
  });

  // Color picker
  const picker = host.querySelector('#ambilight-custom-picker');
  const hexVal = host.querySelector('#ambilight-custom-hex');
  if (picker) {
    picker.oninput = (e) => {
      ambilightSettings.color = e.target.value;
      ambilightSettings.mode = 'custom';
      if (hexVal) hexVal.textContent = e.target.value;
      applyAmbilightInstantGlow();
    };
  }

  // Слайдеры
  const intensitySlider = host.querySelector('#ambilight-intensity-slider');
  const intensityVal = host.querySelector('#ambilight-intensity-val');
  if (intensitySlider) {
    intensitySlider.oninput = (e) => {
      ambilightSettings.intensity = parseInt(e.target.value, 10);
      if (intensityVal) intensityVal.textContent = `${ambilightSettings.intensity}%`;
      applyAmbilightInstantGlow();
    };
  }

  const blurSlider = host.querySelector('#ambilight-blur-slider');
  const blurVal = host.querySelector('#ambilight-blur-val');
  if (blurSlider) {
    blurSlider.oninput = (e) => {
      ambilightSettings.blur = parseInt(e.target.value, 10);
      if (blurVal) blurVal.textContent = `${ambilightSettings.blur}px`;
      applyAmbilightInstantGlow();
    };
  }
}

function saveAmbilightSettings() {
  try {
    localStorage.setItem('storm_ambilight_settings', JSON.stringify(ambilightSettings));
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

function applyAmbilightInstantGlow() {
  saveAmbilightSettings();
  if (!ambilightEnabled) {
    // Если Ambilight отключен, сохраняем параметры, но не включаем подсветку самопроизвольно
    return;
  }

  const aura = document.getElementById('player-ambilight-aura');
  if (aura) {
    let r = 0, g = 210, b = 255;
    if (ambilightSettings.mode === 'preset' || ambilightSettings.mode === 'custom') {
      const rgb = hexToRgb(ambilightSettings.color);
      r = rgb.r;
      g = rgb.g;
      b = rgb.b;
    }
    const alpha = ambilightSettings.intensity / 100;
    const blur = ambilightSettings.blur;
    aura.classList.add('active');
    if (isLowPowerAmbilightDevice()) {
      aura.style.filter = 'none';
      aura.style.mixBlendMode = 'normal';
      aura.style.opacity = `${Math.min(0.85, alpha)}`;
      aura.style.boxShadow = 'none';
      aura.style.background = `radial-gradient(ellipse at center, rgba(${r}, ${g}, ${b}, 0.42) 0%, rgba(${r}, ${g}, ${b}, 0.14) 55%, transparent 78%)`;
    } else {
      aura.style.filter = '';
      aura.style.mixBlendMode = '';
      aura.style.background = 'none';
      aura.style.opacity = `${alpha}`;
      aura.style.boxShadow = `0 0 ${blur}px rgba(${r}, ${g}, ${b}, 0.9), 0 0 ${Math.round(blur * 1.5)}px rgba(${r}, ${g}, ${b}, 0.55), inset 0 0 ${Math.round(blur * 0.5)}px rgba(${r}, ${g}, ${b}, 0.35)`;
    }
  }

  const video = document.getElementById('storm-video-player');
  startAmbilightLoop(video);
}

function startAmbilightLoop(video) {
  stopAmbilight();
  if (!ambilightEnabled) return;

  const lowPowerGpu = isLowPowerAmbilightDevice();
  // P0-1107: Ограничиваем частоту сэмплирования <= 10 Hz на всех устройствах (5 Hz на ТВ / Mali-G31)
  const sampleIntervalMs = lowPowerGpu ? 200 : 100;
  let lastSampleTime = 0;
  let cachedR = 0, cachedG = 210, cachedB = 255;

  const scheduleNextFrame = (delayMs = sampleIntervalMs) => {
    if (!ambilightEnabled) return;
    ambilightTimer = setTimeout(loop, delayMs);
  };

  function loop() {
    if (!ambilightEnabled) return;
    if (typeof document !== 'undefined' && document.hidden) {
      scheduleNextFrame(500);
      return;
    }

    const modal = document.getElementById('cinema-modal');
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || (modal && modal.classList.contains('is-fullscreen')));

    // P0-1107: В полноэкранном режиме ПОЛНОСТЬЮ пропускаем drawImage/getImageData,
    // если не настроены внешние Smart Lights (WLED / Hyperion / Hue)
    if (isFs) {
      const slCfg = typeof getSmartLightsConfig === 'function' ? getSmartLightsConfig() : null;
      const hasSmartLights = Boolean(slCfg && slCfg.enabled && String(slCfg.ip || '').trim());
      if (!hasSmartLights) {
        scheduleNextFrame(500);
        return;
      }
      const now = Date.now();
      if (now - lastSampleTime >= 200) {
        lastSampleTime = now;
        if (ambilightSettings.mode === 'preset' || ambilightSettings.mode === 'custom') {
          const rgb = hexToRgb(ambilightSettings.color);
          cachedR = rgb.r; cachedG = rgb.g; cachedB = rgb.b;
        } else if (video && !video.paused && !video.ended && video.videoWidth > 0 && ambilightCtx) {
          try {
            ambilightCtx.drawImage(video, 0, 0, 16, 9);
            const data = ambilightCtx.getImageData(0, 0, 16, 9).data;
            let sumR = 0, sumG = 0, sumB = 0, count = 0;
            for (let i = 0; i < data.length; i += 16) {
              sumR += data[i];
              sumG += data[i + 1];
              sumB += data[i + 2];
              count++;
            }
            cachedR = Math.round(sumR / count);
            cachedG = Math.round(sumG / count);
            cachedB = Math.round(sumB / count);
          } catch {
            const hue = (now / 40) % 360;
            const rgb = hslToRgb(hue / 360, 0.9, 0.55);
            cachedR = rgb.r; cachedG = rgb.g; cachedB = rgb.b;
          }
        }
        sendSmartLightsFrame(cachedR, cachedG, cachedB);
      }
      scheduleNextFrame(200);
      return;
    }

    const now = Date.now();
    if (now - lastSampleTime < sampleIntervalMs) {
      scheduleNextFrame(sampleIntervalMs);
      return;
    }
    lastSampleTime = now;

    let r = 0, g = 210, b = 255;

    if (ambilightSettings.mode === 'preset' || ambilightSettings.mode === 'custom') {
      const rgb = hexToRgb(ambilightSettings.color);
      r = rgb.r;
      g = rgb.g;
      b = rgb.b;
    } else if (video && !video.paused && !video.ended && video.videoWidth > 0 && ambilightCtx) {
      try {
        ambilightCtx.drawImage(video, 0, 0, 16, 9);
        const data = ambilightCtx.getImageData(0, 0, 16, 9).data;
        let sumR = 0, sumG = 0, sumB = 0, count = 0;
        for (let i = 0; i < data.length; i += 16) {
          sumR += data[i];
          sumG += data[i + 1];
          sumB += data[i + 2];
          count++;
        }
        r = Math.round(sumR / count);
        g = Math.round(sumG / count);
        b = Math.round(sumB / count);
      } catch {
        // Запасной перелив если canvas tainted
        const hue = (Date.now() / 40) % 360;
        const rgb = hslToRgb(hue / 360, 0.9, 0.55);
        r = rgb.r; g = rgb.g; b = rgb.b;
      }
    } else {
      // Улучшенный кинематографичный Ambilight: адаптация под атмосферу жанра релиза
      let atmosColor = null;
      if (currentMedia) {
        const genres = (currentMedia.genres || []).map(g => (typeof g === 'string' ? g : g.name || '').toLowerCase());
        if (genres.some(g => g.includes('ужас') || g.includes('триллер'))) {
          atmosColor = { r: 220, g: 38, b: 38 }; // мистический кроваво-красный
        } else if (genres.some(g => g.includes('фантаст') || g.includes('кибер'))) {
          atmosColor = { r: 0, g: 240, b: 255 }; // неоновый циан
        } else if (genres.some(g => g.includes('фэнтези') || g.includes('приключ'))) {
          atmosColor = { r: 245, g: 158, b: 11 }; // янтарно-золотой
        } else if (genres.some(g => g.includes('боевик') || g.includes('криминал'))) {
          atmosColor = { r: 255, g: 107, b: 74 }; // закатно-огненный
        }
      }

      if (atmosColor) {
        const pulse = 0.88 + 0.12 * Math.sin(Date.now() / 1100);
        r = Math.round(atmosColor.r * pulse);
        g = Math.round(atmosColor.g * pulse);
        b = Math.round(atmosColor.b * pulse);
      } else {
        const hue = (Date.now() / 50) % 360;
        const rgb = hslToRgb(hue / 360, 0.85, 0.55);
        r = rgb.r; g = rgb.g; b = rgb.b;
      }
    }

    const aura = document.getElementById('player-ambilight-aura');
    if (aura) {
      const alpha = ambilightSettings.intensity / 100;
      const blur = ambilightSettings.blur;
      aura.classList.add('active');
      if (lowPowerGpu) {
        // P0-205 & P0-1107: Отключаем blur(40px) и mixBlendMode на ТВ / low-power GPU (Mali-G31 MP2)
        aura.style.filter = 'none';
        aura.style.mixBlendMode = 'normal';
        aura.style.boxShadow = 'none';
        aura.style.opacity = `${Math.min(0.85, alpha)}`;
        aura.style.background = `radial-gradient(ellipse at center, rgba(${r}, ${g}, ${b}, 0.42) 0%, rgba(${r}, ${g}, ${b}, 0.14) 55%, transparent 78%)`;
      } else {
        aura.style.filter = '';
        aura.style.mixBlendMode = '';
        aura.style.background = 'none';
        aura.style.opacity = `${alpha}`;
        aura.style.boxShadow = `
          0 -18px ${blur}px rgba(${r}, ${g}, ${b}, 0.5),
          0 18px ${blur}px rgba(${r}, ${g}, ${b}, 0.6),
          -24px 0 ${Math.round(blur * 1.3)}px rgba(${r}, ${g}, ${b}, 0.55),
          24px 0 ${Math.round(blur * 1.3)}px rgba(${r}, ${g}, ${b}, 0.55),
          inset 0 0 ${Math.round(blur * 0.4)}px rgba(${r}, ${g}, ${b}, 0.35)
        `;
      }
    }

    const slCfg = typeof getSmartLightsConfig === 'function' ? getSmartLightsConfig() : null;
    if (slCfg && slCfg.enabled && String(slCfg.ip || '').trim()) {
      sendSmartLightsFrame(r, g, b);
    }
    scheduleNextFrame(sampleIntervalMs);
  }

  scheduleNextFrame(0);
}

function stopAmbilight() {
  if (ambilightRaf) {
    cancelAnimationFrame(ambilightRaf);
    ambilightRaf = null;
  }
  if (ambilightTimer) {
    clearTimeout(ambilightTimer);
    ambilightTimer = null;
  }
}

// ==========================================
// ПРОПУСК ОПЕНИНГОВ И ЭНДИНГОВ (SKIP INTRO/OUTRO)
// ==========================================
async function loadSkipTimes(mediaId, episode) {
  skipIntervals = null;
  try {
    const title = currentMedia?.title || currentMedia?.original_title || '';
    const video = document.getElementById('storm-video-player');
    const dur = video?.duration || 0;
    const res = await fetch(`/api/media/skip-times?malId=${encodeURIComponent(mediaId || '')}&title=${encodeURIComponent(title)}&episode=${encodeURIComponent(episode || 1)}&duration=${encodeURIComponent(Math.round(dur))}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.found && (data.op || data.ed)) {
        skipIntervals = data;
        setSmartSkipIntervals({
          verified: true,
          intro: data.op ? { start: data.op.start, end: data.op.end, label: data.op.label || 'Опенинг (Интро)' } : null,
          outro: data.ed ? { start: data.ed.start, end: data.ed.end, label: data.ed.label || 'Финальные титры (Эндинг)' } : null
        });
      } else {
        skipIntervals = null;
      }
    }
  } catch {
    skipIntervals = null;
  }
}

function setupSkipLogic(video) {
  const skipIntroBtn = document.getElementById('skip-intro-btn');
  const skipOutroBtn = document.getElementById('skip-outro-btn');

  if (skipIntroBtn) {
    skipIntroBtn.onclick = () => {
      if (skipIntervals?.op?.end) {
        video.currentTime = skipIntervals.op.end;
        trackClientAction('use_skip');
        showToast('Заставка пропущена', 'info');
      }
    };
  }

  if (skipOutroBtn) {
    skipOutroBtn.onclick = () => {
      trackClientAction('use_skip');
      if (video.duration && skipIntervals?.ed?.end && skipIntervals.ed.end < video.duration - 15) {
        video.currentTime = skipIntervals.ed.end;
        showToast('Титры пропущены (сцена после титров)', 'info');
      } else {
        playNextEpisode();
      }
    };
  }

  let lastHtml5Sync = 0;
  video.ontimeupdate = () => {
    const time = video.currentTime;
    checkUpNextEpisodeCountdown(video);

    // Синхронизация ползунка прогресса
    if (video.duration) {
      const percent = Math.min(100, Math.round((time / video.duration) * 100));
      currentProgressPercent = percent;
      const slider = document.getElementById('player-progress-slider');
      const label = document.getElementById('player-progress-label');
      if (slider) slider.value = percent;
      if (label) label.textContent = `${percent}%`;

      const now = Date.now();
      if (now - lastHtml5Sync >= 10000 && currentMedia) {
        lastHtml5Sync = now;
        syncWatchProgress({
          media_id: currentMedia.id,
          source: currentMedia.source,
          title: currentMedia.title,
          poster_url: currentMedia.poster,
          media_type: currentMedia.media_type,
          year: currentMedia.year || '',
          season: currentMedia.season || 1,
          episode: currentEpisodeIndex || 1,
          total_episodes: currentEpisodes.length || 1,
          duration_seconds: Math.round(video.duration),
          time_seconds: Math.round(time),
          progress_percent: percent
        });
      }
    }

    if (!skipIntervals) return;

    // Автопропуск или отображение кнопки ручного пропуска заставки
    if (skipIntervals.op && time >= skipIntervals.op.start && time <= skipIntervals.op.end) {
      if (localStorage.getItem('storm_autoskip_intro') !== 'false') {
        video.currentTime = skipIntervals.op.end;
        trackClientAction('use_skip');
        showToast('Заставка автоматически пропущена', 'info');
        if (skipIntroBtn) skipIntroBtn.style.display = 'none';
      } else if (skipIntroBtn) {
        skipIntroBtn.style.display = 'block';
      }
    } else if (skipIntroBtn) {
      skipIntroBtn.style.display = 'none';
    }

    // Отображение кнопки ручного пропуска титров
    if (skipIntervals.ed && time >= skipIntervals.ed.start && time <= skipIntervals.ed.end) {
      if (skipOutroBtn) skipOutroBtn.style.display = 'block';
    } else if (skipOutroBtn) {
      skipOutroBtn.style.display = 'none';
    }
  };

  video.addEventListener('ended', () => {
    if (!isAutoNextEnabled()) return;
    showToast('Воспроизведение завершено. Переход к следующей серии...', 'info');
    setTimeout(() => {
      playInPlayerNextEpisode();
    }, 1200);
  });
}

/* ==========================================================================
   ИНТЕЛЛЕКТУАЛЬНЫЙ ОВЕРЛЕЙ ПЛЕЕРА, СКОРОСТЬ ВОСПРОИЗВЕДЕНИЯ И ПЕРЕКЛЮЧЕНИЕ СЕРИЙ
   ========================================================================== */

export function applySavedPlaybackSpeed(video) {
  const saved = localStorage.getItem('storm_playback_speed') || '1';
  const speed = parseFloat(saved) || 1;
  if (video) {
    try { video.playbackRate = speed; } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  }
  document.querySelectorAll('video').forEach(v => {
    try { v.playbackRate = speed; } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  });
  document.querySelectorAll('.cinema-player-iframe, #cinema-player-wrapper iframe, iframe').forEach(iframe => {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (doc) {
        doc.querySelectorAll('video').forEach(v => {
          v.playbackRate = speed;
        });
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  });
  updateInPlayerSpeedDisplay(speed);
}

export const AVAILABLE_PLAYBACK_SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.5, 0.75];

export function cyclePlaybackSpeed() {
  const curSpeed = parseFloat(localStorage.getItem('storm_playback_speed') || '1');
  let idx = AVAILABLE_PLAYBACK_SPEEDS.findIndex(s => Math.abs(s - curSpeed) < 0.01);
  if (idx === -1) idx = 0;
  const nextSpeed = AVAILABLE_PLAYBACK_SPEEDS[(idx + 1) % AVAILABLE_PLAYBACK_SPEEDS.length];
  setGlobalPlaybackSpeed(nextSpeed);
  return nextSpeed;
}

export function setGlobalPlaybackSpeed(speed) {
  const sp = parseFloat(speed) || 1;
  localStorage.setItem('storm_playback_speed', String(sp));

  // 1. Применение ко всем HTML5 <video> в документе
  document.querySelectorAll('video').forEach(video => {
    try {
      video.playbackRate = sp;
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  });

  // 2. Доступ к DOM видео внутри доступных iframes
  document.querySelectorAll('.cinema-player-iframe, #cinema-player-wrapper iframe, iframe').forEach(iframe => {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (doc) {
        doc.querySelectorAll('video').forEach(v => {
          v.playbackRate = sp;
        });
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  });

  // 3. Отправка postMessage во все поддерживаемые типы сторонних плееров (объекты и JSON)
  const msgs = [
    { event: 'speed', value: sp },
    { api: 'speed', val: sp },
    { api: 'speed', set: sp },
    { api: 'playbackRate', set: sp },
    { action: 'speed', rate: sp },
    { method: 'setSpeed', speed: sp },
    { method: 'speed', rate: sp, value: sp },
    { key: 'kodik_player_api', value: { action: 'speed', rate: sp, method: 'speed' } },
    { type: 'SET_SPEED', speed: sp, value: sp }
  ];
  document.querySelectorAll('.cinema-player-iframe, #cinema-player-wrapper iframe, iframe').forEach(iframe => {
    msgs.forEach(msg => {
      try {
        iframe.contentWindow?.postMessage(msg, '*');
        iframe.contentWindow?.postMessage(JSON.stringify(msg), '*');
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });
  });

  updateInPlayerSpeedDisplay(sp);
  showToast(`Скорость: ${sp}x`, 'info');
}

function updateInPlayerSpeedDisplay(speed) {
  const sp = parseFloat(speed) || 1;
  const overlay = document.getElementById('storm-inplayer-overlay');
  if (!overlay) return;
  const btn = overlay.querySelector('#inplayer-speed-btn');
  if (btn) {
    btn.innerHTML = `
      <svg class="storm-ico si-pack-sculpted_toy_hd inplayer-speed-svg" data-storm-icon="bolt" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M13.6 2 4.2 13.4h6.4L9.2 22l10.6-12h-6.4L13.6 2Z" fill="var(--ico-amber, #fbbf24)"/><path d="M13.6 2l-.2 8h6.4L9.2 22l1.4-8.6" fill="var(--ico-orange, #fb923c)" fill-opacity="0.48"/><path d="M12.2 4.8 6.8 12h3.4l2-7.2Z" fill="#ffffff" fill-opacity="0.52"/></svg>
      <span>${sp}x</span>
    `;
  }
  const menu = overlay.querySelector('#inplayer-speed-menu');
  if (menu) {
    menu.querySelectorAll('.inplayer-speed-item').forEach(item => {
      item.classList.toggle('active', parseFloat(item.dataset.speed) === sp);
    });
  }
}

function toggleInPlayerSpeedMenu(overlay) {
  if (!overlay) overlay = document.getElementById('storm-inplayer-overlay');
  if (!overlay) return;
  const menu = overlay.querySelector('#inplayer-speed-menu');
  if (!menu) return;

  const isOpen = menu.classList.contains('is-open');
  if (isOpen) {
    menu.classList.remove('is-open');
  } else {
    const curSpeed = parseFloat(localStorage.getItem('storm_playback_speed') || '1');
    menu.querySelectorAll('.inplayer-speed-item').forEach(item => {
      const sp = parseFloat(item.dataset.speed);
      item.classList.toggle('active', sp === curSpeed);
    });
    menu.classList.add('is-open');
  }
}

export function toggleInPlayerEpisodesSheet(overlay, show) {
  if (!overlay) overlay = document.getElementById('storm-inplayer-overlay');
  if (!overlay) return;
  const sheet = overlay.querySelector('#player-inplayer-episodes-sheet');
  const epBtn = overlay.querySelector('#inplayer-episodes-btn');
  if (!sheet) return;

  if (quickBarSeriesData?.type === 'movie' || !checkIfMediaIsSeries(currentMedia)) {
    sheet.classList.remove('is-open');
    sheet.style.display = 'none';
    if (epBtn) epBtn.classList.remove('active');
    return;
  }

  if (show === undefined) {
    show = !sheet.classList.contains('is-open');
  }

  if (show) {
    sheet.style.display = 'flex';
    renderInPlayerEpisodesSheet(overlay);
    sheet.classList.add('is-open');
    if (epBtn) epBtn.classList.add('active');
  } else {
    sheet.classList.remove('is-open');
    sheet.style.display = 'none';
    if (epBtn) epBtn.classList.remove('active');
  }
  syncInPlayerDrawerState(overlay);
}

export function renderInPlayerEpisodesSheet(overlay) {
  if (!overlay) overlay = document.getElementById('storm-inplayer-overlay');
  if (!overlay) return;

  const sheet = overlay.querySelector('#player-inplayer-episodes-sheet');
  if (quickBarSeriesData?.type === 'movie' || !checkIfMediaIsSeries(currentMedia)) {
    if (sheet) {
      sheet.classList.remove('is-open');
      sheet.style.display = 'none';
    }
    return;
  }

  const chipsBar = overlay.querySelector('#inplayer-season-chips-bar');
  const epList = overlay.querySelector('#inplayer-episodes-list');
  const countBadge = overlay.querySelector('#inplayer-sheet-count');
  if (!chipsBar || !epList) return;

  const curMediaId = currentMedia?.id;

  // 1. FanFilm / Kodik (quickBarSeriesData)
  if (quickBarSeriesData && quickBarSeriesData.seasons && quickBarSeriesData.seasons.length > 0) {
    sortSeasonsAndEpisodes(quickBarSeriesData.seasons);
    chipsBar.style.display = quickBarSeriesData.seasons.length > 1 ? 'flex' : 'none';
    chipsBar.innerHTML = quickBarSeriesData.seasons.map(s => `
      <button type="button" class="inplayer-season-chip ${s.season === quickBarActiveSeason ? 'active' : ''}" data-season="${s.season}">
        ${s.name || `Сезон ${s.season}`}
      </button>
    `).join('');

    chipsBar.querySelectorAll('.inplayer-season-chip').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sNum = parseInt(btn.dataset.season, 10);
        selectQuickSeason(sNum);
        renderInPlayerEpisodesSheet(overlay);
      };
    });

    const currentSeasonObj = quickBarSeriesData.seasons.find(s => s.season === quickBarActiveSeason) || quickBarSeriesData.seasons[0];
    const episodes = currentSeasonObj?.episodes || [];
    if (countBadge) countBadge.textContent = `${episodes.length} сер.`;
    const watchedEpisodes = curMediaId ? getWatchedEpisodes(curMediaId, quickBarActiveSeason) : new Set();

    epList.innerHTML = episodes.map(ep => {
      const isAct = ep.episode === quickBarActiveEpisode;
      const isWatched = watchedEpisodes.has(ep.episode);
      let statusHtml = '';
      if (isAct) {
        statusHtml = '<span class="inplayer-ep-status-pill current">▶ Смотрю</span>';
      } else if (isWatched) {
        statusHtml = '<span class="inplayer-ep-status-pill watched">✓</span>';
      }

      return `
        <div class="inplayer-ep-item ${isAct ? 'active' : ''}" data-episode="${ep.episode}">
          <span class="inplayer-ep-num">${ep.episode}</span>
          <span class="inplayer-ep-name">${escapeHtml(formatCleanEpisodeTitle(ep.episode, ep.name))}</span>
          ${statusHtml}
        </div>
      `;
    }).join('');

    epList.querySelectorAll('.inplayer-ep-item').forEach(item => {
      item.onclick = (e) => {
        e.stopPropagation();
        const epNum = parseInt(item.dataset.episode, 10);
        selectQuickEpisode(epNum);
        toggleInPlayerEpisodesSheet(overlay, false);
      };
    });
    return;
  }

  // 2. TMDB / базовые сериалы (через готовые DOM-карточки series-episodes-grid)
  const gridEl = document.getElementById('series-episodes-grid');
  if (gridEl && gridEl.children.length > 0) {
    chipsBar.style.display = 'none';
    const cards = Array.from(gridEl.querySelectorAll('.series-episode-card'));
    if (countBadge) countBadge.textContent = `${cards.length} сер.`;
    epList.innerHTML = cards.map(c => {
      const epNum = parseInt(c.dataset.epNum, 10);
      const isAct = c.classList.contains('active');
      const isWatched = c.classList.contains('watched');
      const title = c.querySelector('.series-episode-title')?.textContent || `Серия ${epNum}`;
      return `
        <div class="inplayer-ep-item ${isAct ? 'active' : ''}" data-ep-num="${epNum}">
          <span class="inplayer-ep-num">${epNum}</span>
          <span class="inplayer-ep-name">${escapeHtml(title)}</span>
          ${isAct ? '<span class="inplayer-ep-status-pill current">▶ Смотрю</span>' : (isWatched ? '<span class="inplayer-ep-status-pill watched">✓</span>' : '')}
        </div>
      `;
    }).join('');

    epList.querySelectorAll('.inplayer-ep-item').forEach(item => {
      item.onclick = (e) => {
        e.stopPropagation();
        const epNum = parseInt(item.dataset.epNum, 10);
        const origCard = gridEl.querySelector(`.series-episode-card[data-ep-num="${epNum}"]`);
        if (origCard) origCard.click();
        toggleInPlayerEpisodesSheet(overlay, false);
      };
    });
    return;
  }

  // 2b. TMDB сериалы напрямую из метаданных currentMedia.seasons
  if (currentMedia?.seasons && currentMedia.seasons.length > 0) {
    const seasonsList = currentMedia.seasons.filter(s => (s.season_number > 0 || currentMedia.seasons.length === 1));
    sortSeasonsAndEpisodes(seasonsList);
    const curSeasonNum = (typeof activeSeasonNum !== 'undefined' ? activeSeasonNum : (currentSeasonIndex || 1));
    chipsBar.style.display = seasonsList.length > 1 ? 'flex' : 'none';
    chipsBar.innerHTML = seasonsList.map(s => `
      <button type="button" class="inplayer-season-chip ${(s.season_number || s.season) === curSeasonNum ? 'active' : ''}" data-season="${s.season_number || s.season}">
        ${escapeHtml(s.name || `Сезон ${s.season_number || s.season}`)}
      </button>
    `).join('');

    chipsBar.querySelectorAll('.inplayer-season-chip').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const sNum = parseInt(btn.dataset.season, 10);
        if (typeof activeSeasonNum !== 'undefined') activeSeasonNum = sNum;
        if (typeof currentSeasonIndex !== 'undefined') currentSeasonIndex = sNum;
        const mainTab = document.querySelector(`.series-season-tab[data-season-num="${sNum}"]`);
        if (mainTab) mainTab.click();
        renderInPlayerEpisodesSheet(overlay);
      };
    });

    const activeSeasonObj = seasonsList.find(s => (s.season_number || s.season) === curSeasonNum) || seasonsList[0];
    const epCount = activeSeasonObj?.episode_count || 8;
    if (countBadge) countBadge.textContent = `${epCount} сер.`;
    const curEpNum = (typeof activeEpisodeNum !== 'undefined' ? activeEpisodeNum : (currentEpisodeIndex || 1));
    const watchedEpisodes = curMediaId ? getWatchedEpisodes(curMediaId, curSeasonNum) : new Set();

    let epItems = [];
    for (let i = 1; i <= epCount; i++) {
      const isAct = i === curEpNum;
      const isWatched = watchedEpisodes.has(i);
      epItems.push(`
        <div class="inplayer-ep-item ${isAct ? 'active' : ''}" data-ep-num="${i}">
          <span class="inplayer-ep-num">${i}</span>
          <span class="inplayer-ep-name">Серия ${i}</span>
          ${isAct ? '<span class="inplayer-ep-status-pill current">▶ Смотрю</span>' : (isWatched ? '<span class="inplayer-ep-status-pill watched">✓</span>' : '')}
        </div>
      `);
    }
    epList.innerHTML = epItems.join('');

    epList.querySelectorAll('.inplayer-ep-item').forEach(item => {
      item.onclick = (e) => {
        e.stopPropagation();
        const epNum = parseInt(item.dataset.epNum, 10);
        if (typeof activeEpisodeNum !== 'undefined') activeEpisodeNum = epNum;
        if (typeof currentEpisodeIndex !== 'undefined') currentEpisodeIndex = epNum;
        const origCard = gridEl ? gridEl.querySelector(`.series-episode-card[data-ep-num="${epNum}"]`) : null;
        if (origCard) {
          origCard.click();
        } else {
          updatePlayerUrl(currentMedia, curSeasonNum, epNum, currentActivePlayer);
        }
        updateInPlayerEpisodeInfo();
        toggleInPlayerEpisodesSheet(overlay, false);
      };
    });
    return;
  }

  // 3. AniXart
  if (currentEpisodes && currentEpisodes.length > 0) {
    chipsBar.style.display = 'none';
    if (countBadge) countBadge.textContent = `${currentEpisodes.length} сер.`;
    epList.innerHTML = currentEpisodes.map((ep, idx) => {
      const epNum = ep.position || (idx + 1);
      const isAct = epNum === currentEpisodeIndex;
      return `
        <div class="inplayer-ep-item ${isAct ? 'active' : ''}" data-index="${idx}">
          <span class="inplayer-ep-num">${epNum}</span>
          <span class="inplayer-ep-name">${escapeHtml(formatCleanEpisodeTitle(epNum, ep.name_ru || ep.name))}</span>
          ${isAct ? '<span class="inplayer-ep-status-pill current">▶ Смотрю</span>' : ''}
        </div>
      `;
    }).join('');

    epList.querySelectorAll('.inplayer-ep-item').forEach(item => {
      item.onclick = (e) => {
        e.stopPropagation();
        const idx = parseInt(item.dataset.index, 10);
        const ep = currentEpisodes[idx];
        if (ep) {
          currentEpisodeIndex = ep.position || (idx + 1);
          playAnixartEpisode(ep);
        }
        toggleInPlayerEpisodesSheet(overlay, false);
      };
    });
    return;
  }

  // 4. AniLibria
  if (currentMedia?.episodes && currentMedia.episodes.length > 0) {
    chipsBar.style.display = 'none';
    if (countBadge) countBadge.textContent = `${currentMedia.episodes.length} сер.`;
    epList.innerHTML = currentMedia.episodes.map((ep, idx) => {
      const epNum = ep.ordinal || (idx + 1);
      const isAct = epNum === currentEpisodeIndex;
      return `
        <div class="inplayer-ep-item ${isAct ? 'active' : ''}" data-index="${idx}">
          <span class="inplayer-ep-num">${epNum}</span>
          <span class="inplayer-ep-name">${escapeHtml(formatCleanEpisodeTitle(epNum, ep.name))}</span>
          ${isAct ? '<span class="inplayer-ep-status-pill current">▶ Смотрю</span>' : ''}
        </div>
      `;
    }).join('');

    epList.querySelectorAll('.inplayer-ep-item').forEach(item => {
      item.onclick = (e) => {
        e.stopPropagation();
        const idx = parseInt(item.dataset.index, 10);
        const ep = currentMedia.episodes[idx];
        if (ep) {
          currentEpisodeIndex = ep.ordinal || (idx + 1);
          const { url: streamUrl, directFallbackUrl } = buildAniLibriaStreamUrl(ep);
          if (streamUrl) playStreamUrl(streamUrl, { directFallbackUrl });
          if (!applyEpisodeSkipIntervalsIfPresent(ep, 'Опенинг AniLibria')) {
            loadSkipTimes(currentMedia.id, currentEpisodeIndex);
          }
        }
        toggleInPlayerEpisodesSheet(overlay, false);
      };
    });
    return;
  }

  epList.innerHTML = '<div style="color:var(--text-muted);padding:14px;text-align:center;font-size:12px;">Список серий уточняется...</div>';
}

export function renderInPlayerVoiceSheet(sheet) {
  if (!sheet) return;
  const listEl = sheet.querySelector('#inplayer-voice-list');
  if (!listEl) return;

  let translations = [];
  if (quickBarSeriesData?.seasons) {
    const sObj = quickBarSeriesData.seasons.find(s => Number(s.season) === Number(quickBarActiveSeason)) || quickBarSeriesData.seasons[0];
    const epObj = sObj?.episodes?.find(e => Number(e.episode) === Number(quickBarActiveEpisode)) || sObj?.episodes?.[0];
    translations = epObj?.translations || [];
  }

  if (!translations.length && Array.isArray(currentMedia?.realAudioTracks) && currentMedia.realAudioTracks.length > 0) {
    translations = currentMedia.realAudioTracks;
  }

  if (!translations.length && window._stormHls && Array.isArray(window._stormHls.audioTracks) && window._stormHls.audioTracks.length > 1) {
    translations = window._stormHls.audioTracks.map((tr, i) => ({
      id: `hls_vo_${i}`,
      name: tr.name || tr.lang || `Аудиодорожка ${i + 1}`,
      quality: 'HLS Audio'
    }));
  }

  if (!translations.length && currentMedia?.translations) {
    translations = currentMedia.translations;
  }

  if (!translations.length && currentMedia?.voiceovers) {
    translations = currentMedia.voiceovers.map(v => ({
      id: v.id,
      name: v.name,
      quality: v.quality || 'Студийный дубляж'
    }));
  }

  // Если серверный список пуст (например, одиночный релиз / прямое видео),
  // предоставляем выбор эталонных студийных дорожек с мгновенным запоминанием
  if (!translations.length) {
    const savedPreferred = localStorage.getItem('storm_preferred_voiceover') || 'Дубляж';
    const fallbackTracks = [
      { id: 'orig_51', name: 'Оригинальный дубляж', quality: 'Оригинал / Дубляж' },
      { id: 'rhs', name: 'Дубляж Red Head Sound', quality: 'Студийный дубляж' },
      { id: 'lostfilm', name: 'Студия LostFilm', quality: 'Многоголосый закадровый' },
      { id: 'hdrezka', name: 'Студия HDRezka', quality: 'Многоголосый закадровый' },
      { id: 'sub', name: 'Оригинал с русскими субтитрами', quality: 'Subtitles' }
    ];

    listEl.innerHTML = fallbackTracks.map((t, idx) => {
      const isAct = savedPreferred.toLowerCase().includes(t.name.split(' ')[1]?.toLowerCase() || 'дубляж') || (idx === 0 && !savedPreferred);
      return `
        <div class="inplayer-voice-item ${isAct ? 'active' : ''}" data-voice-id="${t.id}" data-voice-name="${escapeHtml(t.name)}">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="display:inline-flex;align-items:center;">${_ico('mic', 15)}</span>
            <div>
              <div style="font-weight: 700; font-size: 13px;">${escapeHtml(t.name)}</div>
              <div style="font-size: 11px; color: var(--text-muted);">${t.quality}</div>
            </div>
          </div>
          ${isAct ? '<span class="inplayer-voice-check">✓ Активна</span>' : ''}
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('.inplayer-voice-item').forEach((item, idx) => {
      item.onclick = (e) => {
        e.stopPropagation();
        const vId = item.dataset.voiceId;
        const vName = item.dataset.voiceName;
        localStorage.setItem('storm_preferred_voiceover', vName);
        if (currentMedia?.id) {
          localStorage.setItem(`storm_fav_voiceover_${currentMedia.id}`, vName);
        }
        const voiceVal = document.getElementById('quick-voiceover-val');
        if (voiceVal) voiceVal.textContent = vName;
        sheet.classList.remove('is-open');
        sheet.style.display = 'none';
        const voiceBtn = document.getElementById('inplayer-voice-btn');
        if (voiceBtn) voiceBtn.classList.remove('active');
        try {
          const iframeEl = document.querySelector('.cinema-player-iframe');
          iframeEl?.contentWindow?.postMessage({ type: 'STORM_SET_AUDIO', name: vName, hint: vId, index: idx }, '*');
          iframeEl?.contentWindow?.postMessage({ req: 'setting set', key: 'sound', value: vName }, '*');
        } catch (_) { /* storm-monolith handled */ void _; }
        syncInPlayerDrawerState();
        showToast(`Выбрана аудиодорожка: ${vName}`, 'info');
      };
    });
    return;
  }

  // Если есть реальные translations
  listEl.innerHTML = translations.map(t => {
    const isAct = String(t.id) === String(quickBarActiveTranslationId) || String(t.id) === String(currentVoiceoverId);
    const tIsCam = Boolean(t.is_cam_or_ts || isCamOrTsClient(t.name) || isCamOrTsClient(t.quality) || isBettingAdDubClient(t.name));
    const tIsVerified4k = Boolean(t.is_verified_4k === true && !tIsCam);
    const subLabel = tIsCam
      ? (CLIENT_TS_SPECIFIC_REGEX.test(`${t.name} ${t.quality || ''}`) ? 'TS / Экранка' : 'CAM / Экранка')
      : (tIsVerified4k ? '4K UHD' : (t.quality && !/4k|uhd/i.test(String(t.quality)) ? t.quality : 'Студийный дубляж'));
    return `
      <div class="inplayer-voice-item ${isAct ? 'active' : ''}" data-voice-id="${escapeHtml(String(t.id))}" data-voice-name="${escapeHtml(t.name || 'Озвучка')}">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span style="display:inline-flex;align-items:center;">${_ico('mic', 15)}</span>
          <div>
            <div style="font-weight: 700; font-size: 13px;">${escapeHtml(t.name || 'Озвучка')}</div>
            <div style="font-size: 11px; color: ${tIsCam ? '#fbbf24' : 'var(--text-muted)'}; font-weight: ${tIsCam ? '700' : '400'};">${escapeHtml(subLabel)}</div>
          </div>
        </div>
        ${isAct ? '<span class="inplayer-voice-check">✓ Активна</span>' : ''}
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('.inplayer-voice-item').forEach((item, idx) => {
    item.onclick = async (e) => {
      e.stopPropagation();
      const rawId = item.dataset.voiceId ?? '';
      const vId = /^\d+$/.test(rawId) ? Number(rawId) : rawId;
      const vName = item.dataset.voiceName;
      const prevTranslationId = quickBarActiveTranslationId;

      if (window._stormHls && Array.isArray(window._stormHls.audioTracks) && window._stormHls.audioTracks.length > 1) {
        const hlsIdx = String(vId).startsWith('hls_vo_')
          ? (parseInt(String(vId).replace('hls_vo_', ''), 10) || 0)
          : idx;
        window._stormHls.audioTrack = hlsIdx;
      }

      if (String(prevTranslationId) !== String(vId)) {
        await selectQuickVoiceover(vId);
      } else {
        try {
          const iframeEl = document.querySelector('.cinema-player-iframe');
          iframeEl?.contentWindow?.postMessage({ type: 'STORM_SET_AUDIO', name: vName, index: idx }, '*');
          iframeEl?.contentWindow?.postMessage({ req: 'setting set', key: 'sound', value: vName }, '*');
        } catch (_) { /* storm-monolith handled */ void _; }
      }

      sheet.classList.remove('is-open');
      sheet.style.display = 'none';
      const voiceBtn = document.getElementById('inplayer-voice-btn');
      if (voiceBtn) voiceBtn.classList.remove('active');
      syncInPlayerDrawerState();
      if (String(prevTranslationId) === String(vId)) {
        showToast(`Озвучка: ${vName}`, 'info');
      }
    };
  });
}

export function checkIfMediaIsSeries(media) {
  if (!media) return false;
  const titleLower = String(media.title || media.name || '').toLowerCase();
  // Художественные и анимационные фильмы франшизы "Обитель зла" (2026, 2002, Последняя глава, Мутация, Вендетта и др.) - строго фильмы
  if (titleLower === 'обитель зла' || titleLower === 'resident evil' ||
      (titleLower.includes('обитель зла') && !titleLower.includes('сериал') && !titleLower.includes('бесконечная тьма') && !titleLower.includes('сезон'))) {
    const hasEpisodesList = Array.isArray(media.seasons) && media.seasons.length > 0 && Array.isArray(media.seasons[0]?.episodes) && media.seasons[0].episodes.length > 1;
    if (!hasEpisodesList && (!media.total_episodes || Number(media.total_episodes) <= 1)) {
      return false;
    }
  }

  // Защита от мультфильмов со словом монстр/монстры (Корпорация монстров, Монстры на каникулах и др. - строго мультфильмы)
  const isMonsterCartoonOrMovie = [
    'корпорация монстров', 'университет монстров', 'монстры на каникулах', 
    'монстры против пришельцев', 'миньоны и монстры', 'монстр траки', 'монстро'
  ].some(m => titleLower === m || titleLower.startsWith(m + ' ') || titleLower.includes(m));

  // Известные подтверждённые сериалы (включая Монстры, Менталист, Дневники вампира)
  const isExplicitSeriesTitle = !isMonsterCartoonOrMovie && (
    titleLower === 'монстры' || titleLower.startsWith('монстры ') || titleLower.startsWith('монстры:') ||
    titleLower === 'монстр' || titleLower.startsWith('монстр ') || titleLower.startsWith('монстр:') ||
    titleLower.includes('менталист') || titleLower.includes('the mentalist') ||
    titleLower.includes('дневники вампира') || titleLower.includes('vampire diaries') ||
    titleLower.includes('рик и морти') || titleLower.includes('rick and morty') ||
    titleLower.includes('гриффины') || titleLower.includes('симпсоны') || titleLower.includes('южный парк') ||
    /сезон\s*\d+/i.test(titleLower) || /\b(s\d+|season\s*\d+)\b/i.test(titleLower)
  );

  if (isExplicitSeriesTitle) {
    return true;
  }

  // Явные признаки фильма: если медиа помечено как фильм и не входит в список подтверждённых сериалов
  const isExplicitMovie = media.media_type === 'movie' || media.type === 'movie' || 
                          media.media_type === 'cartoon' || media.media_type === 'anime-movie' || media.media_type === 'anime-movies' ||
                          media.kind === 'movie' || media.is_movie ||
                          media.category === 'Фильм' || media.category === 'фильм' || 
                          media.category === 'Мультфильм' || media.category === 'Аниме-фильм' || media.category === 'аниме-фильм';

  if (isExplicitMovie && !isExplicitSeriesTitle) {
    return false;
  }

  // 1. Приоритет данных: быстрая панель серий (только если тип не movie)
  if (quickBarSeriesData && quickBarSeriesData.type !== 'movie' && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0) {
    return true;
  }
  if (typeof media.seasons === 'number' && media.seasons > 1) {
    return true;
  }
  if (Array.isArray(media.seasons) && media.seasons.length > 1) {
    return true;
  }
  if (Array.isArray(media.episodes) && media.episodes.length > 1) {
    return true;
  }
  if (media.rutube_id && (media.seasons || media.episodes)) {
    return true;
  }
  if ((parseInt(media.total_episodes, 10) || 0) > 1 || (parseInt(media.episode, 10) || 0) > 1 || (parseInt(media.season, 10) || 0) > 1) {
    return true;
  }
  if ((media.source === 'anilibria' || media.source === 'anixart') && media.media_type !== 'anime-movie') {
    return true;
  }
  // 2. Признаки сериала по категории, ссылке или заголовку
  if (media.media_type === 'series' || 
      media.media_type === 'tv' || 
      media.media_type === 'cartoon-series' || 
      media.media_type === 'anime-series' || 
      media.category === 'Сериал' || 
      media.category === 'сериал' ||
      media.category === 'Аниме-сериал' || 
      media.category === 'Мультсериал' ||
      String(media.link || media.url || '').includes('serial') ||
      String(media.link || media.url || '').includes('fan-serials')) {
    return true;
  }
  return false;
}

export function updateInPlayerEpisodeInfo() {
  const overlay = document.getElementById('storm-inplayer-overlay');
  if (!overlay) return;

  const badge = overlay.querySelector('#inplayer-badge');
  const name = overlay.querySelector('#inplayer-series-name');
  const epBtn = overlay.querySelector('#inplayer-episodes-btn');
  const bottomBar = overlay.querySelector('#inplayer-bottom-bar');
  const sheet = overlay.querySelector('#player-inplayer-episodes-sheet');
  const prevBtn = overlay.querySelector('#inplayer-prev-ep-btn');
  const nextBtn = overlay.querySelector('#inplayer-next-ep-btn');

  const isSeries = quickBarSeriesData?.type !== 'movie' && checkIfMediaIsSeries(currentMedia);

  let titleText = cleanVideoTitle(currentMedia?.title || '');
  let epText = '';
  let hasPrev = false;
  let hasNext = false;

  if (isSeries) {
    if (quickBarSeriesData && quickBarSeriesData.seasons && quickBarSeriesData.seasons.length > 0) {
      const curSeasonObj = quickBarSeriesData.seasons.find(s => s.season === quickBarActiveSeason) || quickBarSeriesData.seasons[0];
      const totalEps = curSeasonObj?.episodes?.length || 0;
      const curEpIdx = curSeasonObj?.episodes?.findIndex(e => e.episode === quickBarActiveEpisode) ?? -1;

      epText = `С${quickBarActiveSeason} - Э${quickBarActiveEpisode}`;
      hasPrev = curEpIdx > 0 || quickBarActiveSeason > 1;
      hasNext = (curEpIdx >= 0 && curEpIdx < totalEps - 1) || quickBarSeriesData.seasons.findIndex(s => s.season === quickBarActiveSeason) < quickBarSeriesData.seasons.length - 1;
    } else if (currentEpisodes && currentEpisodes.length > 0) {
      epText = `Серия ${currentEpisodeIndex || 1}`;
      const idx = currentEpisodes.findIndex(e => (e.position || 1) === currentEpisodeIndex);
      hasPrev = idx > 0;
      hasNext = idx >= 0 && idx < currentEpisodes.length - 1;
    } else if (currentMedia?.episodes && currentMedia.episodes.length > 0) {
      epText = `Серия ${currentEpisodeIndex || 1}`;
      const idx = currentMedia.episodes.findIndex(e => (e.ordinal || 1) === currentEpisodeIndex);
      hasPrev = idx > 0;
      hasNext = idx >= 0 && idx < currentMedia.episodes.length - 1;
    } else {
      epText = `Серия 1`;
    }
  } else {
    // ДЛЯ ФИЛЬМОВ
    epText = currentMedia?.quality || 'Фильм';
  }

  if (badge) badge.textContent = epText;
  if (name) name.textContent = titleText;
  if (epBtn) {
    if (isSeries) {
      epBtn.style.display = 'inline-flex';
    } else {
      epBtn.style.setProperty('display', 'none', 'important');
    }
  }
  if (bottomBar) {
    if (isSeries) {
      bottomBar.style.display = 'flex';
    } else {
      bottomBar.style.setProperty('display', 'none', 'important');
    }
  }
  if (sheet) {
    if (!isSeries) {
      sheet.classList.remove('is-open');
      sheet.style.setProperty('display', 'none', 'important');
    } else {
      sheet.style.display = '';
    }
  }
  if (prevBtn) prevBtn.disabled = !hasPrev;
  if (nextBtn) nextBtn.disabled = !hasNext;

  if (isSeries && sheet && sheet.classList.contains('is-open')) {
    renderInPlayerEpisodesSheet(overlay);
  }
}

export function playEpisodeByNumber(epNum, seasonNum = null, options = {}) {
  const ep = Number(epNum);
  if (!ep || isNaN(ep)) return false;
  const fromRemoteSync = Boolean(options?.fromRemoteSync);
  const sNum = seasonNum !== null && seasonNum !== undefined ? Number(seasonNum) : Number(quickBarActiveSeason || currentMedia?.season || 1);

  currentEpisodeIndex = ep;
  quickBarActiveEpisode = ep;
  quickBarActiveSeason = sNum;

  if (currentMedia?.id) {
    startInvisibleEpisodeWatchTracker(currentMedia, sNum, ep);
  }

  // 1. Универсальная быстрая панель серверов / FanFilm / RuTube / VK / Kodik
  if (quickBarSeriesData && quickBarSeriesData.seasons && quickBarSeriesData.seasons.length > 0) {
    if (quickBarActiveSeason !== sNum) {
      quickBarActiveSeason = sNum;
    }
    selectQuickEpisode(ep, { fromRemoteSync });
    updateInPlayerEpisodeInfo();
    highlightActiveEpisodeInGrid(ep);
    return true;
  }

  // Если панель еще не инициализирована, но медиа является сериалом
  if (checkIfMediaIsSeries(currentMedia)) {
    initUniversalSeriesQuickBar(sNum, ep);
    selectQuickEpisode(ep, { fromRemoteSync });
    updateInPlayerEpisodeInfo();
    highlightActiveEpisodeInGrid(ep);
    return true;
  }

  // 2. AniLibria (Многосезонная поддержка + Multivariant ABR)
  if (currentMedia?.source === 'anilibria') {
    const seasonObj = (currentMedia.seasons || []).find(s => Number(s.season_number) === Number(sNum));
    const epsPool = (seasonObj && Array.isArray(seasonObj.episodes) && seasonObj.episodes.length > 0)
      ? seasonObj.episodes
      : (currentMedia.episodes || []);
    const rawEp = epsPool.find(e => Number(e.ordinal || e.episode_number || 1) === ep) || epsPool[ep - 1];
    if (rawEp) {
      const { url: streamUrl, directFallbackUrl } = buildAniLibriaStreamUrl(rawEp);
      if (streamUrl) playStreamUrl(streamUrl, { directFallbackUrl });
      if (!applyEpisodeSkipIntervalsIfPresent(rawEp, 'Опенинг AniLibria')) {
        loadSkipTimes(seasonObj?.release_id || currentMedia.id, ep);
      }
      updateInPlayerEpisodeInfo();
      highlightActiveEpisodeInGrid(ep);
      showToast(`Сезон ${sNum} - Серия ${ep}`, 'info');
      return true;
    }
  }

  // 3. AniXart
  if (currentMedia?.source === 'anixart' && currentEpisodes && currentEpisodes.length > 0) {
    const rawEp = (currentEpisodes || []).find(e => Number(e.position || 1) === ep) || currentEpisodes[ep - 1];
    if (rawEp) {
      playAnixartEpisode(rawEp);
      loadSkipTimes(currentMedia.id, ep);
      updateInPlayerEpisodeInfo();
      highlightActiveEpisodeInGrid(ep);
      showToast(`Серия ${ep}`, 'info');
      return true;
    }
  }

  // 4. Прямой HLS видео-плеер (RuTube HLS без рекламы)
  const video = document.getElementById('storm-video-player');
  const activeId = currentActivePlayer?.id || '';
  if (video && (activeId.includes('rutube') || currentMedia?.rutube_id)) {
    const cleanT = cleanVideoTitle(currentMedia?.title || '');
    fetch(`/api/media/rutube-episode?title=${encodeURIComponent(cleanT)}&season=${sNum}&episode=${ep}`)
      .then(r => r.json())
      .then(d => {
        if (d && d.hls_url) {
          playStreamUrl(d.hls_url);
        } else if (d && d.embed_url) {
          playStreamUrl(d.embed_url);
        }
      })
      .catch(() => {});
    showToast(`Сезон ${sNum} - Серия ${ep}`, 'info');
    updatePlayerUrl(currentMedia, sNum, ep, currentActivePlayer);
    highlightActiveEpisodeInGrid(ep);
    updateInPlayerEpisodeInfo();
    return true;
  }

  // 5. Iframe плеер (RuTube, VK Видео, Kodik, HDRezka, Collaps, FanFilm и др.)
  const iframe = document.querySelector('.cinema-player-iframe');
  if (iframe) {
    try {
      if (activeId.startsWith('rutube')) {
        const allEps = currentMedia?.episodes || [];
        const epData = allEps.find(e => Number(e.episode_number || e.ordinal || e.episode) === ep);
        if (epData && epData.embed_url) {
          const ruIdMatch = epData.embed_url.match(/\/embed\/([a-f0-9]{32})/i);
          replaceIframeSrcNoHistory(iframe, (adblockEnabled && ruIdMatch) ? `/api/player/rutube-embed/${ruIdMatch[1]}` : epData.embed_url);
          showToast(`Сезон ${sNum} - Серия ${ep}`, 'info');
          updatePlayerUrl(currentMedia, sNum, ep, currentActivePlayer);
          highlightActiveEpisodeInGrid(ep);
          updateInPlayerEpisodeInfo();
          return true;
        }

        const cleanT = cleanVideoTitle(currentMedia?.title || '');
        fetch(`/api/media/rutube-episode?title=${encodeURIComponent(cleanT)}&season=${sNum}&episode=${ep}`)
          .then(r => r.json())
          .then(d => {
            if (d && d.embed_url) {
              const ruIdMatch = d.embed_url.match(/\/embed\/([a-f0-9]{32})/i);
              replaceIframeSrcNoHistory(iframe, (adblockEnabled && ruIdMatch) ? `/api/player/rutube-embed/${ruIdMatch[1]}` : d.embed_url);
            }
          })
          .catch(() => {});

        showToast(`Сезон ${sNum} - Серия ${ep}`, 'info');
        updatePlayerUrl(currentMedia, sNum, ep, currentActivePlayer);
        highlightActiveEpisodeInGrid(ep);
        updateInPlayerEpisodeInfo();
        return true;
      }

      if (activeId.startsWith('vk')) {
        const cleanT = cleanVideoTitle(currentMedia?.title || '');
        fetch(`/api/media/vk-episode?title=${encodeURIComponent(cleanT)}&season=${sNum}&episode=${ep}`)
          .then(r => r.json())
          .then(d => {
            if (d && d.embed_url) {
              replaceIframeSrcNoHistory(iframe, d.embed_url);
            }
          })
          .catch(() => {});

        showToast(`Сезон ${sNum} - Серия ${ep}`, 'info');
        updatePlayerUrl(currentMedia, sNum, ep, currentActivePlayer);
        highlightActiveEpisodeInGrid(ep);
        updateInPlayerEpisodeInfo();
        return true;
      }

      let curSrc = iframe.src || (currentActivePlayer?.url || '');
      if (curSrc) {
        let newUrl = curSrc;
        if (newUrl.includes('season=') || newUrl.includes('episode=')) {
          newUrl = newUrl.replace(/([?&])season=\d+/g, `$1season=${sNum}`);
          newUrl = newUrl.replace(/([?&])episode=\d+/g, `$1episode=${ep}`);
        } else {
          newUrl += (newUrl.includes('?') ? '&' : '?') + `season=${sNum}&episode=${ep}`;
        }
        replaceIframeSrcNoHistory(iframe, newUrl);
        showToast(`Сезон ${sNum} - Серия ${ep}`, 'info');
        updatePlayerUrl(currentMedia, sNum, ep, currentActivePlayer);
        highlightActiveEpisodeInGrid(ep);
        updateInPlayerEpisodeInfo();
        return true;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  updatePlayerUrl(currentMedia, sNum, ep, currentActivePlayer);
  highlightActiveEpisodeInGrid(ep);
  updateInPlayerEpisodeInfo();
  return false;
}

export async function playInPlayerNextEpisode() {
  if (!checkIfMediaIsSeries(currentMedia)) {
    showToast('Это фильм, следующая серия недоступна', 'info');
    return;
  }

  const curSeason = Number(quickBarActiveSeason || currentMedia?.season || 1);
  const curEp = Number(quickBarActiveEpisode || currentEpisodeIndex || currentMedia?.episode || 1);

  // 1. Быстрая панель серверов (FanFilm / RuTube / Kodik / VK)
  if (quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0) {
    const curSeasonIdx = quickBarSeriesData.seasons.findIndex(s => Number(s.season) === curSeason);
    const curSeasonObj = curSeasonIdx >= 0 ? quickBarSeriesData.seasons[curSeasonIdx] : quickBarSeriesData.seasons[0];

    if (curSeasonObj?.episodes && curSeasonObj.episodes.length > 0) {
      const curEpIdx = curSeasonObj.episodes.findIndex(e => Number(e.episode) === curEp);

      // Сценарий 1: Следующая серия в текущем сезоне
      if (curEpIdx >= 0 && curEpIdx < curSeasonObj.episodes.length - 1) {
        const nextEp = Number(curSeasonObj.episodes[curEpIdx + 1].episode);
        showToast(`▶ Сезон ${curSeason} - Серия ${nextEp}`, 'info');
        selectQuickEpisode(nextEp);
        updateInPlayerEpisodeInfo();
        highlightActiveEpisodeInGrid(nextEp);
        return;
      }

      // Сценарий 2: Досмотрена последняя серия сезона -> переключаем на 1 серию следующего сезона!
      if (curSeasonIdx >= 0 && curSeasonIdx < quickBarSeriesData.seasons.length - 1) {
        const nextSeasonObj = quickBarSeriesData.seasons[curSeasonIdx + 1];
        const nextSeason = Number(nextSeasonObj.season);
        const firstEp = Number(nextSeasonObj.episodes?.[0]?.episode || 1);
        showToast(`Сезон ${curSeason} завершен! Запуск Сезона ${nextSeason} (Серия ${firstEp})...`, 'success');
        await selectQuickSeason(nextSeason);
        selectQuickEpisode(firstEp);
        updateInPlayerEpisodeInfo();
        highlightActiveEpisodeInGrid(firstEp);
        return;
      }
    }
  }

  // 2. AniXart
  if (currentEpisodes && currentEpisodes.length > 0) {
    const curIdx = currentEpisodes.findIndex(e => Number(e.position || e.ordinal || 1) === curEp);
    if (curIdx >= 0 && curIdx < currentEpisodes.length - 1) {
      const nextEp = currentEpisodes[curIdx + 1];
      const nextEpNum = Number(nextEp.position || nextEp.ordinal || (curIdx + 2));
      currentEpisodeIndex = nextEpNum;
      showToast(`▶ Серия ${nextEpNum}`, 'info');
      playAnixartEpisode(nextEp);
      updateInPlayerEpisodeInfo();
      highlightActiveEpisodeInGrid(nextEpNum);
      return;
    }
    // Проверяем следующий сезон AniXart
    if (quickBarSeriesData?.seasons && quickBarSeriesData.seasons.length > 1) {
      const curSeasonIdx = quickBarSeriesData.seasons.findIndex(s => Number(s.season) === curSeason);
      if (curSeasonIdx >= 0 && curSeasonIdx < quickBarSeriesData.seasons.length - 1) {
        const nextSeasonObj = quickBarSeriesData.seasons[curSeasonIdx + 1];
        showToast(`Сезон ${curSeason} завершен! Запуск Сезона ${nextSeasonObj.season}...`, 'success');
        await selectQuickSeason(Number(nextSeasonObj.season));
        return;
      }
    }
  }

  // 3. AniLibria
  if (currentMedia?.source === 'anilibria') {
    const seasonObj = (currentMedia.seasons || []).find(s => Number(s.season_number) === curSeason);
    const epsPool = (seasonObj && Array.isArray(seasonObj.episodes) && seasonObj.episodes.length > 0)
      ? seasonObj.episodes
      : (currentMedia.episodes || []);
    const curIdx = epsPool.findIndex(e => Number(e.ordinal || e.episode_number || 1) === curEp);
    if (curIdx >= 0 && curIdx < epsPool.length - 1) {
      const nextEp = epsPool[curIdx + 1];
      const nextEpNum = Number(nextEp.ordinal || nextEp.episode_number || (curIdx + 2));
      showToast(`▶ Сезон ${curSeason} - Серия ${nextEpNum}`, 'info');
      playEpisodeByNumber(nextEpNum, curSeason);
      return;
    }
    // Проверяем следующий сезон AniLibria
    if (Array.isArray(currentMedia.seasons) && currentMedia.seasons.length > 1) {
      const sIdx = currentMedia.seasons.findIndex(s => Number(s.season_number) === curSeason);
      if (sIdx >= 0 && sIdx < currentMedia.seasons.length - 1) {
        const nextSObj = currentMedia.seasons[sIdx + 1];
        const nextSNum = Number(nextSObj.season_number);
        showToast(`Сезон ${curSeason} завершен! Запуск Сезона ${nextSNum}...`, 'success');
        playEpisodeByNumber(1, nextSNum);
        return;
      }
    }
  }

  // 4. Сетка серий TMDB / DOM серий
  const gridEl = document.getElementById('series-episodes-grid') || document.getElementById('episodes-grid');
  if (gridEl) {
    const activeCard = gridEl.querySelector('.series-episode-card.active, .episode-btn.active');
    const nextCard = activeCard ? activeCard.nextElementSibling : null;
    if (nextCard && (nextCard.classList.contains('series-episode-card') || nextCard.classList.contains('episode-btn'))) {
      const nextEpNum = parseInt(nextCard.dataset.epNum || nextCard.dataset.episode, 10);
      if (nextEpNum && !isNaN(nextEpNum)) {
        showToast(`▶ Сезон ${curSeason} - Серия ${nextEpNum}`, 'info');
        playEpisodeByNumber(nextEpNum, curSeason);
        return;
      }
    }
  }

  // 5. Проверка следующего сезона в DOM (#series-seasons-tabs) или currentMedia.seasons
  const seasonTabs = Array.from(document.querySelectorAll('#series-seasons-tabs .season-tab'));
  if (seasonTabs.length > 1) {
    const curTabIdx = seasonTabs.findIndex(t => Number(t.dataset.season) === curSeason);
    if (curTabIdx >= 0 && curTabIdx < seasonTabs.length - 1) {
      const nextTab = seasonTabs[curTabIdx + 1];
      const nextSNum = Number(nextTab.dataset.season);
      showToast(`Сезон ${curSeason} завершен! Запуск Сезона ${nextSNum}...`, 'success');
      nextTab.click();
      setTimeout(() => {
        playEpisodeByNumber(1, nextSNum);
      }, 300);
      return;
    }
  } else if (Array.isArray(currentMedia?.seasons) && currentMedia.seasons.length > 1) {
    const sIdx = currentMedia.seasons.findIndex(s => Number(s.season_number) === curSeason);
    if (sIdx >= 0 && sIdx < currentMedia.seasons.length - 1) {
      const nextSNum = Number(currentMedia.seasons[sIdx + 1].season_number);
      showToast(`Сезон ${curSeason} завершен! Запуск Сезона ${nextSNum}...`, 'success');
      renderSeriesSeasons(currentMedia, nextSNum, 1);
      playEpisodeByNumber(1, nextSNum);
      return;
    }
  } else if (Number(currentMedia?.total_seasons || 1) > curSeason) {
    const nextSNum = curSeason + 1;
    showToast(`Сезон ${curSeason} завершен! Запуск Сезона ${nextSNum}...`, 'success');
    renderSeriesSeasons(currentMedia, nextSNum, 1);
    playEpisodeByNumber(1, nextSNum);
    return;
  }

  // 6. Порядковый переход по номеру серии
  const nextEpNum = curEp + 1;
  const switched = playEpisodeByNumber(nextEpNum, curSeason);
  if (switched) {
    updateInPlayerEpisodeInfo();
    return;
  }

  // Все сезоны и серии действительно завершены
  showToast('Все серии и сезоны сериала просмотрены!', 'success');
  if (currentMedia && currentMedia.id) {
    currentMedia.user_status = 'completed';
    saveBookmarkStatus(currentMedia, 'completed');
    renderStatusButtons('completed');
  }
}

export function playInPlayerPrevEpisode() {
  if (!checkIfMediaIsSeries(currentMedia)) return;

  // 1. Быстрая панель FanFilm / Kodik / серверов
  if (quickBarSeriesData && quickBarSeriesData.seasons && quickBarSeriesData.seasons.length > 0) {
    const curSeason = Number(quickBarActiveSeason) || 1;
    const curEp = Number(quickBarActiveEpisode) || 1;
    const curSeasonObj = quickBarSeriesData.seasons.find(s => Number(s.season) === curSeason) || quickBarSeriesData.seasons[0];
    if (curSeasonObj?.episodes) {
      const curEpIdx = curSeasonObj.episodes.findIndex(e => Number(e.episode) === curEp);
      if (curEpIdx > 0) {
        const prevEp = Number(curSeasonObj.episodes[curEpIdx - 1].episode);
        selectQuickEpisode(prevEp);
        updateInPlayerEpisodeInfo();
        return;
      } else {
        const curSeasonIdx = quickBarSeriesData.seasons.findIndex(s => Number(s.season) === curSeason);
        if (curSeasonIdx > 0) {
          const prevSeasonObj = quickBarSeriesData.seasons[curSeasonIdx - 1];
          const lastEp = Number(prevSeasonObj.episodes?.[prevSeasonObj.episodes.length - 1]?.episode || 1);
          selectQuickSeason(Number(prevSeasonObj.season));
          selectQuickEpisode(lastEp);
          updateInPlayerEpisodeInfo();
          return;
        }
      }
    }
  }

  // 2. AniXart
  if (currentEpisodes && currentEpisodes.length > 0) {
    const curEp = Number(currentEpisodeIndex) || 1;
    const curIdx = currentEpisodes.findIndex(e => Number(e.position || e.ordinal || 1) === curEp);
    if (curIdx > 0) {
      const prevEp = currentEpisodes[curIdx - 1];
      const prevEpNum = Number(prevEp.position || prevEp.ordinal || curIdx);
      currentEpisodeIndex = prevEpNum;
      playAnixartEpisode(prevEp);
      updateInPlayerEpisodeInfo();
      return;
    }
  }

  // 3. AniLibria
  if (currentMedia?.episodes && currentMedia.episodes.length > 0) {
    const curEp = Number(currentEpisodeIndex) || 1;
    const curIdx = currentMedia.episodes.findIndex(e => Number(e.ordinal || 1) === curEp);
    if (curIdx > 0) {
      const prevEp = currentMedia.episodes[curIdx - 1];
      const prevEpNum = Number(prevEp.ordinal || curIdx);
      currentEpisodeIndex = prevEpNum;
      const { url: streamUrl, directFallbackUrl } = buildAniLibriaStreamUrl(prevEp);
      if (streamUrl) playStreamUrl(streamUrl, { directFallbackUrl });
      if (!applyEpisodeSkipIntervalsIfPresent(prevEp, 'Опенинг AniLibria')) {
        loadSkipTimes(currentMedia.id, prevEpNum);
      }
      updateInPlayerEpisodeInfo();
      return;
    }
  }

  // 4. Сетка серий TMDB
  const gridEl = document.getElementById('series-episodes-grid') || document.getElementById('episodes-grid');
  if (gridEl) {
    const activeCard = gridEl.querySelector('.series-episode-card.active, .episode-btn.active');
    if (activeCard && activeCard.previousElementSibling && activeCard.previousElementSibling.classList.contains('series-episode-card')) {
      const prevEpNum = parseInt(activeCard.previousElementSibling.dataset.epNum, 10);
      if (prevEpNum && !isNaN(prevEpNum)) {
        playEpisodeByNumber(prevEpNum);
        updateInPlayerEpisodeInfo();
        return;
      }
    }
  }

  // 5. Порядковый откат назад
  const curEpNum = Number(currentEpisodeIndex || quickBarActiveEpisode || 1);
  if (curEpNum > 1) {
    playEpisodeByNumber(curEpNum - 1);
    updateInPlayerEpisodeInfo();
    return;
  }

  showToast('Это первая серия', 'info');
}

export function playNextEpisode() {
  playInPlayerNextEpisode();
}

let inPlayerHideTimer = null;

export function resetInPlayerHideTimer() {
  clearTimeout(inPlayerHideTimer);
  inPlayerHideTimer = setTimeout(() => {
    hideInPlayerControls();
  }, 3500);
}

export function showInPlayerControls() {
  const modal = document.getElementById('cinema-modal');
  const videoBox = document.querySelector('#cinema-player-wrapper .player-video-box') || document.querySelector('.player-video-box');
  if (videoBox) videoBox.classList.add('controls-visible');
  if (modal) modal.classList.add('controls-visible');
  resetInPlayerHideTimer();
}

export function hideInPlayerControls(force = false) {
  const modal = document.getElementById('cinema-modal');
  const videoBox = document.querySelector('#cinema-player-wrapper .player-video-box') || document.querySelector('.player-video-box');
  if (!force && videoBox) {
    const vs = videoBox.querySelector('#player-inplayer-voice-sheet');
    const jw = videoBox.querySelector('#inplayer-jog-dial-widget');
    const es = videoBox.querySelector('#player-inplayer-episodes-sheet');
    const isVoiceOpen = vs && vs.style.display !== 'none' && vs.classList.contains('is-open');
    const isJogOpen = jw && jw.style.display !== 'none';
    const isEpOpen = es && es.classList.contains('is-open');
    if (isVoiceOpen || isJogOpen || isEpOpen) return;
  }
  if (videoBox) videoBox.classList.remove('controls-visible');
  if (modal) modal.classList.remove('controls-visible');
}

if (typeof window !== 'undefined' && !window._stormGlobalControlsListenersAttached) {
  window._stormGlobalControlsListenersAttached = true;
  const onUserActivity = () => {
    const modal = document.getElementById('cinema-modal');
    if (modal && (modal.classList.contains('is-open') || modal.classList.contains('is-fullscreen'))) {
      showInPlayerControls();
    }
  };
  window.addEventListener('mousemove', onUserActivity, { passive: true });
  window.addEventListener('pointermove', onUserActivity, { passive: true });
}

/**
 * STORM RuTube Shield: Полное скрытие кнопки «Смотреть на RUTUBE» и внешних ссылок
 * Перекрывает всплывающее облачко при воспроизведении и плашку на заставке/паузе,
 * блокируя внешние редиректы и возвращая нативное управление воспроизведением.
 */
export function mountRuTubeShield(videoBox, iframeEl) {
  if (!videoBox) return;
  teardownActiveRuTubeShield();
  const oldShield = videoBox.querySelector('#storm-rutube-shield');
  if (oldShield) oldShield.remove();

  const shield = document.createElement('div');
  shield.className = 'storm-rutube-shield';
  shield.id = 'storm-rutube-shield';
  shield.innerHTML = `
    <!-- 1. Маска всплывающего облачка «Смотреть на RUTUBE» в правом нижнем углу при воспроизведении -->
    <div class="rutube-shield-bottom-pill" id="rutube-shield-bottom-pill" title="STORM Player">
      <span class="rutube-shield-badge-text">${_ico('bolt', 13)} STORM CINEMA</span>
    </div>

    <!-- 2. Маска плашки «Смотреть на RUTUBE» внизу по центру на паузе / сплэш-скрине -->
    <div class="rutube-shield-center-pill" id="rutube-shield-center-pill" title="Воспроизвести">
      <span class="rutube-shield-badge-text">▶ Нажмите для просмотра</span>
    </div>
  `;

  videoBox.appendChild(shield);

  const bottomPill = shield.querySelector('#rutube-shield-bottom-pill');
  const centerPill = shield.querySelector('#rutube-shield-center-pill');

  let isPlaying = false;

  const togglePlayback = (e) => {
    e?.preventDefault();
    e?.stopPropagation();
    try {
      const cmd = isPlaying ? { type: 'player:pause' } : { type: 'player:play' };
      iframeEl?.contentWindow?.postMessage(JSON.stringify(cmd), '*');
      iframeEl?.contentWindow?.postMessage(cmd, '*');
    } catch (_) { /* storm-monolith handled */ void _; }
  };

  if (bottomPill) {
    bottomPill.addEventListener('click', togglePlayback);
    bottomPill.addEventListener('touchend', togglePlayback);
  }

  if (centerPill) {
    centerPill.addEventListener('click', (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      try {
        iframeEl?.contentWindow?.postMessage(JSON.stringify({ type: 'player:play' }), '*');
        iframeEl?.contentWindow?.postMessage({ type: 'player:play' }, '*');
      } catch (_) { /* storm-monolith handled */ void _; }
    });
    centerPill.addEventListener('touchend', (e) => {
      e?.preventDefault();
      e?.stopPropagation();
      try {
        iframeEl?.contentWindow?.postMessage(JSON.stringify({ type: 'player:play' }), '*');
        iframeEl?.contentWindow?.postMessage({ type: 'player:play' }, '*');
      } catch (_) { /* storm-monolith handled */ void _; }
    });
  }

  // Отслеживаем активность курсора для синхронного авто-скрытия с элементами управления плеера
  let idleTimer = null;
  const onActivity = () => {
    shield.classList.remove('controls-idle');
    if (idleTimer) clearTimeout(idleTimer);
    if (isPlaying) {
      idleTimer = setTimeout(() => {
        shield.classList.add('controls-idle');
      }, 3200);
    }
  };

  videoBox.addEventListener('mousemove', onActivity, { passive: true });
  videoBox.addEventListener('touchstart', onActivity, { passive: true });

  // Слушаем события от RuTube плеера для актуализации статуса воспроизведения
  const onMessage = (event) => {
    try {
      const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (!data) return;
      if (data.type === 'player:changeState') {
        if (data.data?.state === 'playing') {
          isPlaying = true;
          if (centerPill) centerPill.style.display = 'none';
        } else if (data.data?.state === 'paused' || data.data?.state === 'stopped') {
          isPlaying = false;
          shield.classList.remove('controls-idle');
          if (centerPill) centerPill.style.display = 'flex';
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  };

  window.addEventListener('message', onMessage);
  _activeRuTubeShieldCleanup = () => {
    window.removeEventListener('message', onMessage);
    videoBox.removeEventListener('mousemove', onActivity);
    videoBox.removeEventListener('touchstart', onActivity);
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };
}

export function mountInPlayerOverlay(videoBox) {
  if (!videoBox) return;
  attachCinemaDblClick(videoBox);
  const isSeries = checkIfMediaIsSeries(currentMedia);
  const oldOverlay = videoBox.querySelector('.storm-inplayer-overlay');
  if (oldOverlay) {
    oldOverlay.remove();
  }

  const overlay = document.createElement('div');
  overlay.className = 'storm-inplayer-overlay';
  overlay.id = 'storm-inplayer-overlay';
  attachCinemaDblClick(overlay);
  const hudIsUpcoming = !isMediaItemGenuinelyReleased(currentMedia) && Boolean(
    currentMedia?.is_upcoming ||
    (typeof window.isUpcomingMediaItem === 'function' && window.isUpcomingMediaItem(currentMedia))
  );
  const hudQualityState = formatPlayerQualityState({
    media: currentMedia,
    player: currentActivePlayer,
    streamMeta: activeLiftStreamMeta,
    isUpcoming: hudIsUpcoming
  });
  const hudBadgeInit = isSeries
    ? (hudQualityState.isCamOrTs ? `Серия 1 (${hudQualityState.label})` : 'Серия 1')
    : (hudQualityState.isUpcoming ? 'ОЖИДАЕТСЯ' : (hudQualityState.label || 'Фильм'));
  const hudTelemetryInit = hudQualityState.isUpcoming
    ? 'Ожидается цифровой релиз'
    : (hudQualityState.label ? `${hudQualityState.label} - Поток активен` : 'Поток активен');
  overlay.innerHTML = `
    <!-- Прозрачная зона улавливания курсора мыши в верхней части плеера -->
    <div class="inplayer-top-sensor" id="inplayer-top-sensor"></div>

    <!-- Верхняя полоса управления Progressive Disclosure HUD -->
    <div class="inplayer-top-bar">
      <div class="inplayer-title-info">
        <span class="inplayer-badge" id="inplayer-badge">${escapeHtml(hudBadgeInit)}</span>
        <span class="inplayer-series-name" id="inplayer-series-name">${escapeHtml(currentMedia?.title || '')}</span>
        <div class="inplayer-telemetry-pill" id="inplayer-telemetry-pill" title="Телеметрия потока и статистика буфера">
          <span class="telemetry-dot"></span>
          <span id="telemetry-text">${escapeHtml(hudTelemetryInit)}</span>
        </div>
      </div>
      <div class="inplayer-top-actions">
        <button type="button" class="inplayer-ctrl-btn" id="inplayer-voice-btn" title="Выбор студии озвучки и аудиодорожки">
          <svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="mic" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><rect x="8.2" y="2.5" width="7.6" height="12" rx="3.8" fill="var(--ico-pink, #f472b6)"/><path d="M12 2.5a3.8 3.8 0 0 1 3.8 3.8v4.4a3.8 3.8 0 0 1-3.8 3.8V2.5Z" fill="#0f172a" fill-opacity="0.2"/><rect x="9.6" y="4.5" width="2.2" height="6.2" rx="1.1" fill="#ffffff" fill-opacity="0.45"/><path d="M5.5 11.2a6.5 6.5 0 0 0 13 0" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2.2" stroke-linecap="round"/><path d="M12 17.7v3.6M8.5 21.3h7" stroke="var(--ico-sky, #38bdf8)" stroke-width="2.2" stroke-linecap="round"/></svg>
          <span>Озвучка</span>
        </button>
        <button type="button" class="inplayer-ctrl-btn" id="inplayer-episodes-btn" title="Список сезонов и серий" style="${isSeries ? '' : 'display: none;'}">
          <svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="tv" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M8.5 3 12 6.8 15.5 3" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><rect x="2.2" y="6.2" width="19.6" height="13.8" rx="3" fill="var(--ico-sky, #38bdf8)"/><path d="M12 6.2h6.8a3 3 0 0 1 3 3v7.8a3 3 0 0 1-3 3H12V6.2Z" fill="#0f172a" fill-opacity="0.18"/><rect x="4" y="8" width="16" height="9.2" rx="1.8" fill="#0f172a" fill-opacity="0.52"/><path d="M4.6 8.6h9l-4.2 8.2H4.6V8.6Z" fill="#ffffff" fill-opacity="0.14"/><polygon points="10.4,10.2 15.2,12.6 10.4,15" fill="var(--ico-cyan, #22d3ee)"/><rect x="7.5" y="20.6" width="9" height="1.8" rx="0.9" fill="var(--ico-indigo, #818cf8)"/></svg>
          <span>Серии</span>
        </button>
        <button type="button" class="inplayer-ctrl-btn" id="inplayer-jog-btn" title="Джог-дайл (роторная покадровая перемотка)">
          <svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="compass" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-sky, #38bdf8)"/><circle cx="12" cy="12" r="7.4" fill="#0f172a" fill-opacity="0.45"/><polygon points="16.4,7.6 13.8,13.8 7.6,16.4 10.2,10.2" fill="var(--ico-rose, #fb7185)"/><polygon points="16.4,7.6 13.8,13.8 10.2,10.2" fill="var(--ico-amber, #fbbf24)"/><circle cx="12" cy="12" r="1.4" fill="#ffffff"/></svg>
          <span>Джог</span>
        </button>
        <button type="button" class="inplayer-ctrl-btn" id="inplayer-focus-btn" title="Кинотеатральный режим фокуса (развернуть экран и скрыть боковые панели)">
          <svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="eye" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><path d="M2 12s3.8-6.8 10-6.8S22 12 22 12s-3.8 6.8-10 6.8S2 12 2 12Z" fill="var(--ico-sky, #38bdf8)"/><path d="M2 12s3.8-6.8 10-6.8S22 12 22 12" fill="#ffffff" fill-opacity="0.22"/><circle cx="12" cy="12" r="4.2" fill="var(--ico-violet, #c084fc)" stroke="#ffffff" stroke-width="1"/><circle cx="12" cy="12" r="2" fill="#0f172a"/><circle cx="13.2" cy="10.8" r="0.85" fill="#ffffff"/></svg>
          <span>Фокус</span>
        </button>
      </div>
    </div>

    <!-- Джог-дайл роторная покадровая перемотка (Студийный прецизионный контроллер) -->
    <div class="inplayer-jog-dial-widget" id="inplayer-jog-dial-widget" style="display: none;">
      <div class="jog-dial-header">
        <div class="jog-dial-header-title">
          <svg class="storm-ico si-pack-sculpted_toy_hd" data-storm-icon="compass" data-storm-pack="sculpted_toy_hd" width="14" height="14" viewBox="0 0 24 24" fill="none" style="flex-shrink:0;display:block" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="var(--ico-sky, #38bdf8)"/><circle cx="12" cy="12" r="7.4" fill="#0f172a" fill-opacity="0.45"/><polygon points="16.4,7.6 13.8,13.8 7.6,16.4 10.2,10.2" fill="var(--ico-rose, #fb7185)"/><polygon points="16.4,7.6 13.8,13.8 10.2,10.2" fill="var(--ico-amber, #fbbf24)"/><circle cx="12" cy="12" r="1.4" fill="#ffffff"/></svg>
          <span>Джог-дайл</span>
        </div>
        <button type="button" class="jog-dial-close" id="jog-dial-close-btn" title="Закрыть джог">✕</button>
      </div>

      <!-- Прецизионный ротор со шкалой градаций -->
      <div class="jog-dial-wheel-wrap" id="jog-dial-wheel-wrap" title="Вращайте по кругу, перетаскивайте или крутите колесико мыши">
        <div class="jog-dial-bezel">
          <svg class="jog-dial-bezel-svg" viewBox="0 0 126 126">
            <circle cx="63" cy="63" r="58" fill="none" stroke="var(--ico-indigo, #818cf8)" stroke-width="1.5" stroke-dasharray="2 6.5"/>
            <!-- Основные деления 0, 90, 180, 270 град -->
            <line x1="63" y1="5" x2="63" y2="11" stroke="var(--ico-indigo, #818cf8)" stroke-width="2" stroke-linecap="round"/>
            <line x1="121" y1="63" x2="115" y2="63" stroke="var(--ico-indigo, #818cf8)" stroke-width="2" stroke-linecap="round"/>
            <line x1="63" y1="121" x2="63" y2="115" stroke="var(--ico-indigo, #818cf8)" stroke-width="2" stroke-linecap="round"/>
            <line x1="5" y1="63" x2="11" y2="63" stroke="var(--ico-cyan, #22d3ee)" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </div>
        <div class="jog-dial-wheel" id="jog-dial-wheel">
          <div class="jog-dial-rotor-grooves"></div>
          <div class="jog-dial-dimple">
            <div class="jog-dial-indicator"></div>
          </div>
          <div class="jog-dial-hub">
            <div class="jog-dial-hub-dot"></div>
          </div>
        </div>
      </div>

      <!-- Цифровой HUD дисплей информации -->
      <div class="jog-dial-hud">
        <div class="jog-hud-time-row">
          <span class="jog-hud-label">Позиция</span>
          <span class="jog-hud-time" id="jog-dial-time-display">00:00</span>
        </div>
        <div class="jog-hud-delta-badge" id="jog-dial-delta-badge" style="opacity: 0;">
          <span id="jog-dial-delta-text">±0с</span>
        </div>
      </div>

      <!-- Быстрые тактильные 3D кнопки: -10с, -1с, +1с, +10с -->
      <div class="jog-dial-controls">
        <button type="button" class="jog-btn" id="jog-step-back10" title="Перемотка назад на 10 секунд">-10с</button>
        <button type="button" class="jog-btn jog-btn-micro" id="jog-step-back1" title="Назад на 1 секунду / покадрово">-1с</button>
        <button type="button" class="jog-btn jog-btn-micro" id="jog-step-fwd1" title="Вперед на 1 секунду / покадрово">+1с</button>
        <button type="button" class="jog-btn" id="jog-step-fwd10" title="Перемотка вперед на 10 секунд">+10с</button>
      </div>

      <div class="jog-dial-footer">Вращайте ротор или колесико мыши</div>
    </div>

    <!-- Выдвижная шторка выбора студии озвучки прямо в плеере -->
    <div class="player-inplayer-voice-sheet" id="player-inplayer-voice-sheet" style="display: none;">
      <div class="inplayer-sheet-header">
        <div class="inplayer-sheet-title">
          <span>${_ico('mic', 14)}</span>
          <span>Выбор студии озвучки</span>
        </div>
        <button type="button" class="inplayer-sheet-close-btn" id="inplayer-voice-close-btn" title="Закрыть">✕</button>
      </div>
      <div class="inplayer-voice-list" id="inplayer-voice-list"></div>
    </div>

    <!-- Нижняя полоса быстрого переключения серий: компактные парящие капсулы -->
    <div class="inplayer-bottom-bar" id="inplayer-bottom-bar" style="${isSeries ? '' : 'display: none;'}">
      <button type="button" class="inplayer-episode-nav-btn" id="inplayer-prev-ep-btn" title="Предыдущая серия">
        ${_ico('skip-prev', 14)} <span>Пред. серия</span>
      </button>
      <button type="button" class="inplayer-episode-nav-btn" id="inplayer-next-ep-btn" title="Следующая серия">
        <span>След. серия</span> ${_ico('skip-next', 14)}
      </button>
    </div>

    <!-- Выдвижная шторка выбора сезона и серии прямо в плеере -->
    <div class="player-inplayer-episodes-sheet" id="player-inplayer-episodes-sheet" style="${isSeries ? '' : 'display: none;'}">
      <div class="inplayer-sheet-header">
        <div class="inplayer-sheet-title">
          <span>${_ico('tv', 14)}</span>
          <span>Выбор серии</span>
          <span class="inplayer-sheet-count" id="inplayer-sheet-count"></span>
        </div>
        <button type="button" class="inplayer-sheet-close-btn" id="inplayer-sheet-close-btn" title="Закрыть список">✕</button>
      </div>
      <div class="inplayer-season-chips-bar" id="inplayer-season-chips-bar"></div>
      <div class="inplayer-episodes-list" id="inplayer-episodes-list"></div>
    </div>
  `;
  videoBox.appendChild(overlay);

  const epBtn = overlay.querySelector('#inplayer-episodes-btn');
  const voiceBtn = overlay.querySelector('#inplayer-voice-btn');
  const jogBtn = overlay.querySelector('#inplayer-jog-btn');
  const focusBtn = overlay.querySelector('#inplayer-focus-btn');
  const voiceSheet = overlay.querySelector('#player-inplayer-voice-sheet');
  const voiceCloseBtn = overlay.querySelector('#inplayer-voice-close-btn');
  const episodesSheet = overlay.querySelector('#player-inplayer-episodes-sheet');
  const sheetCloseBtn = overlay.querySelector('#inplayer-sheet-close-btn');
  const jogWidget = overlay.querySelector('#inplayer-jog-dial-widget');
  const jogCloseBtn = overlay.querySelector('#jog-dial-close-btn');
  const jogWheel = overlay.querySelector('#jog-dial-wheel');
  const jogWheelWrap = overlay.querySelector('#jog-dial-wheel-wrap');
  const jogTimeDisplay = overlay.querySelector('#jog-dial-time-display');
  const jogDeltaBadge = overlay.querySelector('#jog-dial-delta-badge');
  const jogDeltaText = overlay.querySelector('#jog-dial-delta-text');
  const jogBack10 = overlay.querySelector('#jog-step-back10');
  const jogBack1 = overlay.querySelector('#jog-step-back1');
  const jogFwd1 = overlay.querySelector('#jog-step-fwd1');
  const jogFwd10 = overlay.querySelector('#jog-step-fwd10');

  // 1. Кнопка «Серии»
  if (epBtn) {
    epBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (voiceSheet) { voiceSheet.classList.remove('is-open'); voiceSheet.style.display = 'none'; voiceBtn?.classList.remove('active'); }
      if (jogWidget) { jogWidget.style.display = 'none'; jogBtn?.classList.remove('active'); stopJogTracking(); }
      toggleInPlayerEpisodesSheet(overlay);
    };
  }

  if (sheetCloseBtn) {
    sheetCloseBtn.onclick = (e) => {
      e.stopPropagation();
      toggleInPlayerEpisodesSheet(overlay, false);
    };
  }

  // 2. Кнопка «Озвучка» (боковая выдвижная шторка)
  if (voiceBtn && voiceSheet) {
    voiceBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (episodesSheet) { episodesSheet.classList.remove('is-open'); episodesSheet.style.display = 'none'; epBtn?.classList.remove('active'); }
      if (jogWidget) { jogWidget.style.display = 'none'; jogBtn?.classList.remove('active'); stopJogTracking(); }

      const isOpen = voiceSheet.classList.contains('is-open');
      if (isOpen) {
        voiceSheet.classList.remove('is-open');
        voiceSheet.style.display = 'none';
        voiceBtn.classList.remove('active');
      } else {
        voiceSheet.style.display = 'flex';
        renderInPlayerVoiceSheet(voiceSheet);
        voiceSheet.classList.add('is-open');
        voiceBtn.classList.add('active');
      }
      syncInPlayerDrawerState(overlay);
    };
  }

  if (voiceCloseBtn && voiceSheet) {
    voiceCloseBtn.onclick = (e) => {
      e.stopPropagation();
      voiceSheet.classList.remove('is-open');
      voiceSheet.style.display = 'none';
      if (voiceBtn) voiceBtn.classList.remove('active');
      syncInPlayerDrawerState(overlay);
    };
  }

  // 3. Кнопка «Джог» (Премиальный роторный контроллер покадровой перемотки)
  let jogRotation = 0;
  let jogSessionDelta = 0;
  let jogBadgeTimeout = null;
  let jogTimeTrackerTimer = null;

  const updateJogDisplay = () => {
    const v = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
    if (jogTimeDisplay) {
      if (v && v.currentTime !== undefined && !isNaN(v.currentTime)) {
        jogTimeDisplay.textContent = formatMediaTime(v.currentTime);
      } else if (jogSessionDelta !== 0) {
        jogTimeDisplay.textContent = `${jogSessionDelta > 0 ? '+' : ''}${jogSessionDelta}с`;
      } else if (currentWatchTimeSeconds > 0) {
        jogTimeDisplay.textContent = formatMediaTime(currentWatchTimeSeconds);
      } else {
        jogTimeDisplay.textContent = '00:00';
      }
    }
  };

  const flashDeltaBadge = (seconds) => {
    if (!jogDeltaBadge || !jogDeltaText) return;
    jogSessionDelta += seconds;
    if (jogSessionDelta > 0) {
      jogDeltaText.textContent = `▶ +${jogSessionDelta}с`;
      jogDeltaBadge.style.color = 'var(--accent)';
      jogDeltaBadge.style.borderColor = 'var(--accent)';
      jogDeltaBadge.style.background = 'var(--accent-glow)';
    } else if (jogSessionDelta < 0) {
      jogDeltaText.textContent = `◀ ${jogSessionDelta}с`;
      jogDeltaBadge.style.color = '#f59e0b';
      jogDeltaBadge.style.borderColor = 'rgba(245, 158, 11, 0.45)';
      jogDeltaBadge.style.background = 'rgba(245, 158, 11, 0.18)';
    } else {
      jogDeltaText.textContent = '±0с';
    }
    jogDeltaBadge.style.opacity = '1';
    jogDeltaBadge.style.transform = 'scale(1)';

    clearTimeout(jogBadgeTimeout);
    jogBadgeTimeout = setTimeout(() => {
      if (jogDeltaBadge) {
        jogDeltaBadge.style.opacity = '0';
        jogDeltaBadge.style.transform = 'scale(0.9)';
      }
      jogSessionDelta = 0;
    }, 1400);
  };

  const doJogStep = (seconds, animated = true) => {
    sendSeekDelta(seconds);
    if (animated && jogWheel) {
      jogWheel.style.transition = 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1)';
      jogRotation += seconds > 0 ? 36 * Math.min(seconds, 3) : 36 * Math.max(seconds, -3);
      jogWheel.style.transform = `rotate(${jogRotation}deg)`;
    }
    flashDeltaBadge(seconds);
    updateJogDisplay();
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(8); } catch (_) { /* storm-monolith handled */ void _; }
    }
  };

  const startJogTracking = () => {
    stopJogTracking();
    updateJogDisplay();
    _activeJogTimeTrackerTimer = setInterval(() => {
      if (!overlay.isConnected) {
        stopActiveJogTracking();
        return;
      }
      updateJogDisplay();
    }, 350);
  };

  const stopJogTracking = () => {
    stopActiveJogTracking();
  };

  if (jogBtn && jogWidget) {
    jogBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (voiceSheet) { voiceSheet.classList.remove('is-open'); voiceSheet.style.display = 'none'; voiceBtn?.classList.remove('active'); }
      if (episodesSheet) { episodesSheet.classList.remove('is-open'); epBtn?.classList.remove('active'); }

      const isOpen = jogWidget.style.display !== 'none';
      jogWidget.style.display = isOpen ? 'none' : 'flex';
      jogBtn.classList.toggle('active', !isOpen);
      if (!isOpen) {
        startJogTracking();
      } else {
        stopJogTracking();
      }
      syncInPlayerDrawerState(overlay);
    };
  }

  if (jogCloseBtn && jogWidget) {
    jogCloseBtn.onclick = (e) => {
      e.stopPropagation();
      jogWidget.style.display = 'none';
      if (jogBtn) jogBtn.classList.remove('active');
      stopJogTracking();
      syncInPlayerDrawerState(overlay);
    };
  }

  if (jogBack10) jogBack10.onclick = (e) => { e.stopPropagation(); doJogStep(-10, true); };
  if (jogBack1) jogBack1.onclick = (e) => { e.stopPropagation(); doJogStep(-1, true); };
  if (jogFwd1) jogFwd1.onclick = (e) => { e.stopPropagation(); doJogStep(1, true); };
  if (jogFwd10) jogFwd10.onclick = (e) => { e.stopPropagation(); doJogStep(10, true); };

  if (jogWheelWrap) {
    let isJogDragging = false;
    let wrapCenter = { x: 0, y: 0 };
    let lastPointerAngle = 0;
    let accumulatedAngle = 0;

    jogWheelWrap.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      isJogDragging = true;
      const rect = jogWheelWrap.getBoundingClientRect();
      wrapCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      lastPointerAngle = Math.atan2(e.clientY - wrapCenter.y, e.clientX - wrapCenter.x) * (180 / Math.PI);
      accumulatedAngle = 0;
      if (jogWheel) jogWheel.style.transition = 'none';
      try { jogWheelWrap.setPointerCapture(e.pointerId); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    });

    jogWheelWrap.addEventListener('pointermove', (e) => {
      if (!isJogDragging) return;
      e.stopPropagation();
      const currentAngle = Math.atan2(e.clientY - wrapCenter.y, e.clientX - wrapCenter.x) * (180 / Math.PI);
      let angleDiff = currentAngle - lastPointerAngle;
      if (angleDiff > 180) angleDiff -= 360;
      if (angleDiff < -180) angleDiff += 360;
      lastPointerAngle = currentAngle;

      jogRotation += angleDiff;
      if (jogWheel) jogWheel.style.transform = `rotate(${jogRotation}deg)`;

      accumulatedAngle += angleDiff;
      const STEP_THRESHOLD = 14; // ~14 градусов на 1 секунду прецизионного скраббинга
      if (Math.abs(accumulatedAngle) >= STEP_THRESHOLD) {
        const steps = Math.trunc(accumulatedAngle / STEP_THRESHOLD);
        accumulatedAngle -= steps * STEP_THRESHOLD;
        const seconds = steps * 1;
        sendSeekDelta(seconds);
        flashDeltaBadge(seconds);
        updateJogDisplay();
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(6); } catch (_) { /* storm-monolith handled */ void _; }
        }
      }
    });

    const stopJogDrag = (e) => {
      if (isJogDragging) {
        e.stopPropagation();
        isJogDragging = false;
        accumulatedAngle = 0;
        if (jogWheel) jogWheel.style.transition = 'transform 0.2s ease-out';
        try { jogWheelWrap.releasePointerCapture(e.pointerId); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      }
    };

    jogWheelWrap.addEventListener('pointerup', stopJogDrag);
    jogWheelWrap.addEventListener('pointercancel', stopJogDrag);

    // Поддержка колесика мыши для плавной роторной перемотки
    jogWheelWrap.addEventListener('wheel', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const direction = e.deltaY < 0 ? 1 : -1;
      const step = e.shiftKey ? 5 : 1;
      doJogStep(direction * step, true);
    }, { passive: false });
  }

  // 4. Кнопка «Фокус» (Кинотеатральный режим)
  if (focusBtn) {
    const modal = document.getElementById('cinema-modal');
    if (modal && modal.classList.contains('is-focus-mode')) {
      focusBtn.classList.add('active');
    }
    focusBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (modal) {
        const isFocus = modal.classList.toggle('is-focus-mode');
        document.documentElement.classList.toggle('cinema-focus-active', isFocus);
        document.body.classList.toggle('cinema-focus-active', isFocus);
        focusBtn.classList.toggle('active', isFocus);
        adjustCinemaModalScale();
        requestAnimationFrame(adjustCinemaModalScale);
        setTimeout(adjustCinemaModalScale, 60);
        showToast(isFocus ? 'Кинотеатральный режим фокуса включен (Esc - выход)' : 'Режим фокуса выключен', 'info');
      }
    };
  }

  const focusExitBadge = document.getElementById('cinema-focus-exit-badge');
  if (focusExitBadge) {
    focusExitBadge.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const modal = document.getElementById('cinema-modal');
      if (modal) {
        modal.classList.remove('is-focus-mode');
        document.documentElement.classList.remove('cinema-focus-active');
        document.body.classList.remove('cinema-focus-active');
        if (focusBtn) focusBtn.classList.remove('active');
        adjustCinemaModalScale();
        requestAnimationFrame(adjustCinemaModalScale);
        setTimeout(adjustCinemaModalScale, 60);
        showToast('Режим фокуса выключен', 'info');
      }
    };
  }

  // Телеметрия потока (Live Stream Telemetry Pill)
  const telemetryPill = overlay.querySelector('#inplayer-telemetry-pill');
  if (telemetryPill) {
    telemetryPill.onclick = (e) => {
      e.stopPropagation();
      toggleStatsForNerds();
    };
  }

  // Периодическое обновление телеметрии (каждые 2 сек; ставится на паузу если скрыто или вкладка в фоне - P2-1102)
  let prevTelemetryFrames = 0;
  let prevTelemetryTs = 0;
  const telemetryInterval = setInterval(() => {
    if (!overlay.isConnected) {
      clearInterval(telemetryInterval);
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!telemetryPill || telemetryPill.offsetParent === null) return;
    try {
      const pillCs = window.getComputedStyle(telemetryPill);
      if (pillCs.display === 'none' || pillCs.visibility === 'hidden' || parseFloat(pillCs.opacity || '1') < 0.05) {
        return;
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    const tText = overlay.querySelector('#telemetry-text');
    const v = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
    if (tText) {
      const qMeta = formatPlayerQualityState({
        media: currentMedia,
        player: currentActivePlayer,
        streamMeta: activeLiftStreamMeta,
        measuredWidth: v?.videoWidth || 0,
        measuredHeight: v?.videoHeight || 0
      });
      if (v && v.videoWidth > 0 && v.videoHeight > 0) {
        let resLabel = `${v.videoHeight}p`;
        if (qMeta.isCamOrTs) {
          resLabel = `${qMeta.label} (${v.videoHeight}p)`;
        } else if (v.videoHeight >= 1800 || v.videoWidth >= 3200) {
          resLabel = '4K UHD';
        } else if (v.videoHeight >= 1300 || v.videoWidth >= 2400) {
          resLabel = '2K QHD';
        } else if (v.videoHeight >= 950 || v.videoWidth >= 1750) {
          resLabel = '1080p FHD';
        } else if (v.videoHeight >= 640 || v.videoWidth >= 1150) {
          resLabel = '720p HD';
        }

        let measuredFpsText = '';
        if (!v.paused && typeof v.getVideoPlaybackQuality === 'function') {
          try {
            const pq = v.getVideoPlaybackQuality();
            const curFrames = Number(pq?.totalVideoFrames || 0);
            const nowTs = performance.now();
            if (prevTelemetryTs > 0 && curFrames > prevTelemetryFrames && nowTs > prevTelemetryTs) {
              const dtSec = (nowTs - prevTelemetryTs) / 1000;
              if (dtSec >= 0.5 && dtSec <= 5) {
                const fps = Math.round((curFrames - prevTelemetryFrames) / dtSec);
                if (fps >= 12 && fps <= 125) {
                  measuredFpsText = ` - ${fps} FPS`;
                }
              }
            }
            prevTelemetryFrames = curFrames;
            prevTelemetryTs = nowTs;
          } catch (_) { /* storm-monolith handled */ void _; }
        } else {
          prevTelemetryFrames = 0;
          prevTelemetryTs = 0;
        }

        let bufSec = 0;
        if (v.buffered && v.buffered.length > 0) {
          const cur = v.currentTime;
          for (let i = 0; i < v.buffered.length; i++) {
            if (v.buffered.start(i) <= cur && v.buffered.end(i) >= cur) {
              bufSec = Math.round(v.buffered.end(i) - cur);
              break;
            }
          }
        }
        tText.textContent = `${resLabel}${measuredFpsText} - Буфер ${bufSec}с`;
      } else {
        const activeBadge = currentActivePlayer?.id === 'lift_adfree' ? 'Без рекламы' : 'Прямой поток';
        tText.textContent = qMeta.label
          ? `${qMeta.label} - ${activeBadge} - OK`
          : `${activeBadge} - OK`;
      }
    }
  }, 2000);

  const prevBtn = overlay.querySelector('#inplayer-prev-ep-btn');
  if (prevBtn) {
    prevBtn.onclick = (e) => {
      e.stopPropagation();
      playInPlayerPrevEpisode();
    };
  }

  const nextBtn = overlay.querySelector('#inplayer-next-ep-btn');
  if (nextBtn) {
    nextBtn.onclick = (e) => {
      e.stopPropagation();
      playInPlayerNextEpisode();
    };
  }

  // Сенсор верхней зоны для мгновенного отображения элементов управления
  const topSensor = overlay.querySelector('#inplayer-top-sensor');
  if (topSensor) {
    topSensor.addEventListener('mousemove', showInPlayerControls);
    topSensor.addEventListener('mouseenter', showInPlayerControls);
    topSensor.addEventListener('pointermove', showInPlayerControls);
  }

  videoBox.addEventListener('mousemove', showInPlayerControls);
  videoBox.addEventListener('pointermove', showInPlayerControls);

  const modal = document.getElementById('cinema-modal');
  if (modal) {
    modal.addEventListener('mousemove', showInPlayerControls);
    modal.addEventListener('pointermove', showInPlayerControls);
    const headerActions = modal.querySelector('.cinema-header-actions');
    if (headerActions) {
      headerActions.addEventListener('mouseenter', () => {
        clearTimeout(inPlayerHideTimer);
        showInPlayerControls();
      });
      headerActions.addEventListener('mouseleave', resetInPlayerHideTimer);
    }
  }

  if (!videoBox.dataset.hasInplayerListeners) {
    videoBox.dataset.hasInplayerListeners = 'true';

    // Тап/клик по видео: закрытие шторок или переключение видимости оверлея
    videoBox.addEventListener('click', (e) => {
      if (e.target.closest('.inplayer-top-bar') || 
          e.target.closest('.inplayer-bottom-bar') || 
          e.target.closest('.player-inplayer-episodes-sheet') || 
          e.target.closest('.player-inplayer-voice-sheet') || 
          e.target.closest('.inplayer-jog-dial-widget') ||
          e.target.closest('.inplayer-ctrl-btn') ||
          e.target.closest('.cinema-header-actions') ||
          e.target.closest('.storm-modal-tool-btn') ||
          e.target.closest('.storm-modal-fullscreen-btn') ||
          e.target.closest('.storm-modal-close') ||
          e.target.closest('.storm-modal-header') ||
          e.target.closest('.storm-skip-btn')) {
        resetInPlayerHideTimer();
        return;
      }

      // Если открыта любая вложенная шторка (озвучки, серий, джога) - клик закрывает её без скрытия контролов
      const vs = videoBox.querySelector('#player-inplayer-voice-sheet');
      const es = videoBox.querySelector('#player-inplayer-episodes-sheet');
      const jw = videoBox.querySelector('#inplayer-jog-dial-widget');
      const hasOpenSheet = (vs && vs.classList.contains('is-open')) || (es && es.classList.contains('is-open')) || (jw && jw.style.display !== 'none');
      if (hasOpenSheet) {
        if (vs) { vs.classList.remove('is-open'); vs.style.display = 'none'; videoBox.querySelector('#inplayer-voice-btn')?.classList.remove('active'); }
        if (es) { es.classList.remove('is-open'); es.style.display = 'none'; videoBox.querySelector('#inplayer-episodes-btn')?.classList.remove('active'); }
        if (jw) { jw.style.display = 'none'; videoBox.querySelector('#inplayer-jog-btn')?.classList.remove('active'); }
        return;
      }

      const isVis = videoBox.classList.contains('controls-visible');
      if (isVis) {
        hideInPlayerControls(true);
      } else {
        showInPlayerControls();
      }
    });

    // Двойной клик по области видео: переключение полноэкранного режима
    videoBox.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, input, select, a, .inplayer-ctrl-btn, .inplayer-top-bar, .inplayer-bottom-bar, .player-inplayer-episodes-sheet, .player-inplayer-voice-sheet, .inplayer-jog-dial-widget, .cinema-header-actions, .storm-modal-tool-btn, .storm-modal-fullscreen-btn, .storm-modal-close, .storm-skip-btn')) {
        return;
      }
      e.preventDefault();
      toggleCinemaFullscreen();
    });

    videoBox.addEventListener('touchstart', (e) => {
      if (!e.target.closest('.inplayer-ctrl-btn') && 
          !e.target.closest('.player-inplayer-episodes-sheet') && 
          !e.target.closest('.player-inplayer-voice-sheet') && 
          !e.target.closest('.inplayer-jog-dial-widget')) {
        resetInPlayerHideTimer();
      }
    }, { passive: true });
  }

  showInPlayerControls();

  updateInPlayerEpisodeInfo();
  const savedSpeed = parseFloat(localStorage.getItem('storm_playback_speed') || '1');
  updateInPlayerSpeedDisplay(savedSpeed);
}

// ==========================================
// ПРОДВИНУТЫЙ РЕЖИМ «КАРТИНКА В КАРТИНКЕ» (PIP)
// ==========================================
export async function toggleAdvancedPiP() {
  const modal = document.getElementById('cinema-modal');
  const video = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
  const iframe = document.getElementById('cinema-player-wrapper')?.querySelector('iframe') || document.querySelector('.cinema-player-iframe');
  const pipBtn = document.getElementById('player-pip-btn');

  // Нативный Picture-in-Picture в Android WebView (поверх всех приложений ОС)
  const nativeBridge = typeof window !== 'undefined'
    ? (window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid)
    : null;
  if (nativeBridge && typeof nativeBridge.enterPiP === 'function') {
    try {
      if (nativeBridge.enterPiP()) {
        if (pipBtn) pipBtn.classList.add('active');
        trackClientAction('use_pip');
        return;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  // Если плеер в полноэкранном режиме - сначала выходим из Fullscreen перед активацией PiP
  const currentlyFullscreen = Boolean(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    (modal && modal.classList.contains('is-fullscreen'))
  );
  if (currentlyFullscreen) {
    setCinemaFullscreen(false);
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      try { await document.exitFullscreen(); } catch (_) { /* storm-monolith handled */ void _; }
    }
  }

  // Если окно уже в режиме плавающего mini-PiP - восстанавливаем полноразмерный кинотеатр
  if (modal && modal.classList.contains('is-mini-pip')) {
    modal.classList.remove('is-mini-pip');
    document.body.classList.toggle('cinema-open', true);
    const isPip = Boolean(modal.classList.contains('is-mini-pip') || document.pictureInPictureElement);
    if (pipBtn) {
      pipBtn.classList.toggle('active', isPip);
      setStormButtonTooltip(pipBtn, isPip ? 'Развернуть из мини-плеера (PiP)' : 'Картинка в картинке (PiP)');
    }
    showToast('Полноразмерный кинотеатр восстановлен', 'info');
    return;
  }

  // 1. Для iframe плееров (FanFilm4K, Stravers, Kodik, Allplay и др.)
  // Категорически НЕЛЬЗЯ перемещать iframe в другой document через Document PiP API,
  // так как браузер немедленно перезагружает фрейм, и одноразовые токены балансеров
  // сгорают с ошибкой «К сожалению, запрашиваемый контент не найден».
  // Для них активируем встроенный плавающий мини-плеер без перемещения DOM элементов!
  if (iframe) {
    if (modal) {
      modal.classList.add('is-mini-pip');
      const enteringMiniPip = modal.classList.contains('is-mini-pip');
      document.body.classList.toggle('cinema-open', !enteringMiniPip);
      if (pipBtn) {
        pipBtn.classList.add('active');
        setStormButtonTooltip(pipBtn, 'Развернуть из мини-плеера (PiP)');
      }
      trackClientAction('use_pip');
      showToast('Плавающий мини-плеер активирован (нажмите кнопку возврата для развертывания)', 'info');
    }
    return;
  }

  // 2. Стандартный нативный HTML5 Video PiP (плавающее окно поверх всех окон ОС)
  if (video && video.requestPictureInPicture) {
    if (!video.dataset.hasPipListener) {
      video.dataset.hasPipListener = 'true';
      const syncPipState = () => {
        const activeNow = Boolean(modal?.classList.contains('is-mini-pip') || document.pictureInPictureElement);
        if (pipBtn) {
          pipBtn.classList.toggle('active', activeNow);
          setStormButtonTooltip(pipBtn, activeNow ? 'Развернуть из мини-плеера (PiP)' : 'Картинка в картинке (PiP)');
        }
      };
      video.addEventListener('enterpictureinpicture', syncPipState);
      video.addEventListener('leavepictureinpicture', syncPipState);
    }
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        const isPip = Boolean(modal?.classList.contains('is-mini-pip') || document.pictureInPictureElement);
        if (pipBtn) {
          pipBtn.classList.toggle('active', isPip);
          setStormButtonTooltip(pipBtn, isPip ? 'Развернуть из мини-плеера (PiP)' : 'Картинка в картинке (PiP)');
        }
      } else {
        await video.requestPictureInPicture();
        if (pipBtn) {
          pipBtn.classList.add('active');
          setStormButtonTooltip(pipBtn, 'Развернуть из мини-плеера (PiP)');
        }
        trackClientAction('use_pip');
        showToast('Режим «Картинка в картинке» активирован', 'info');
      }
      return;
    } catch (e) {
      console.warn('HTML5 Video PiP недоступен:', e);
    }
  }

  // 3. Универсальный плавающий режим Mini-Player (безопасный fallback)
  if (modal) {
    modal.classList.add('is-mini-pip');
    const enteringMiniPip = modal.classList.contains('is-mini-pip');
    document.body.classList.toggle('cinema-open', !enteringMiniPip);
    if (pipBtn) {
      pipBtn.classList.add('active');
      setStormButtonTooltip(pipBtn, 'Развернуть из мини-плеера (PiP)');
    }
    trackClientAction('use_pip');
    showToast('Плавающий мини-плеер активирован (нажмите кнопку возврата для развертывания)', 'info');
  }
}

// ==========================================
// P2P WEBTORRENT СТРИМИНГ С ГОТОВЫМИ РАЗДАЧАМИ
// ==========================================
const WEBTORRENT_TRACKERS = [
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.btorrent.xyz',
  'wss://tracker.webtorrent.dev',
  'wss://tracker.files.fm:7073/announce',
  'wss://sparta.cyberia.club:443/announce',
  'wss://tracker.fastcast.nz',
  'wss://tracker.sloppyta.co:443/announce',
  'wss://tracker.ghostrr.com:443/announce'
];

let webTorrentLoadPromise = null;
export async function ensureWebTorrentLoaded() {
  if (window.WebTorrent) return true;
  if (webTorrentLoadPromise) return webTorrentLoadPromise;
  webTorrentLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/webtorrent.min.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      const fallbackScript = document.createElement('script');
      fallbackScript.src = 'https://cdn.bootcdn.net/ajax/libs/webtorrent/1.9.7/webtorrent.min.js';
      fallbackScript.async = true;
      fallbackScript.onload = () => resolve(true);
      fallbackScript.onerror = () => {
        webTorrentLoadPromise = null;
        reject(new Error('Не удалось загрузить WebTorrent модуль'));
      };
      document.head.appendChild(fallbackScript);
    };
    document.head.appendChild(script);
  });
  return webTorrentLoadPromise;
}

let hlsLoadPromise = null;
export async function ensureHlsLoaded() {
  if (window.Hls) return true;
  if (hlsLoadPromise) return hlsLoadPromise;
  hlsLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/hls.min.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      const fallbackScript = document.createElement('script');
      fallbackScript.src = 'https://unpkg.com/hls.js/dist/hls.min.js';
      fallbackScript.async = true;
      fallbackScript.onload = () => resolve(true);
      fallbackScript.onerror = () => {
        hlsLoadPromise = null;
        reject(new Error('Не удалось загрузить HLS модуль'));
      };
      document.head.appendChild(fallbackScript);
    };
    document.head.appendChild(script);
  });
  return hlsLoadPromise;
}

function routeLowRamWebTorrentFallback(container = null) {
  const cleanBalancer = (currentPlayers || []).find(p =>
    p &&
    p.url &&
    p.url !== 'webtorrent://direct' &&
    normalizeSourcePriorityKey(p.id) !== 'webtorrent' &&
    !p.is_trailer &&
    p.status !== 'broken' &&
    !p.status_label?.includes('Недоступен') &&
    !p.url.includes('youtube')
  );

  showToast(
    'P2P WebTorrent в браузере отключен на ТВ / 2 ГБ ОЗУ для защиты памяти - используйте TorrServer или быстрый HLS/HTTP плеер',
    'warning'
  );

  if (cleanBalancer) {
    selectPlayer(cleanBalancer);
    updatePlayerTriggerInfo(cleanBalancer);
    return true;
  }

  const targetContainer = container || document.getElementById('cinema-player-wrapper');
  if (targetContainer) {
    targetContainer.innerHTML = `
      <div class="player-video-box" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;min-height:360px;text-align:center;padding:28px;background:var(--hyp-surf, var(--bg-secondary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:12px;color:var(--hyp-fg, var(--text-primary));gap:14px;">
        <div style="display:flex;justify-content:center;margin-bottom:6px;">${_ico('rocket', 34)}</div>
        <div style="font-size:17px;font-weight:800;">Оптимизация 2 ГБ ОЗУ (Android TV / Kickpi KP1)</div>
        <div style="max-width:520px;font-size:13px;line-height:1.55;color:var(--text-muted);">
          Встроенный браузерный P2P WebTorrent отключен на устройствах с 2 ГБ ОЗУ, чтобы избежать нехватки памяти. Для торрент-потоков 4K AV1 / HEVC / HDR10+ используйте TorrServer или переключитесь на чистый HLS/HTTP балансер.
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
          <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="lowram-open-torrserver-btn">${_ico('rocket', 14)} Открыть TorrServer</button>
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="lowram-retry-http-btn">${_ico('bolt', 14)} Подобрать HLS/HTTP плеер</button>
        </div>
      </div>
    `;
    const torrBtn = targetContainer.querySelector('#lowram-open-torrserver-btn');
    if (torrBtn) {
      torrBtn.onclick = () => {
        openTorrServerStudioDrawer();
      };
    }
    const retryBtn = targetContainer.querySelector('#lowram-retry-http-btn');
    if (retryBtn) {
      retryBtn.onclick = () => {
        if (typeof window.retryPlayerSources === 'function') window.retryPlayerSources();
      };
    }
  }
  return false;
}

function renderWebTorrentPlayer() {
  const container = document.getElementById('cinema-player-wrapper');
  if (!container) return;

  const deviceProfile = getStormNativeDeviceProfile();
  const lowRamTv = isLowRamTvDevice();
  const blockDolbyVision = deviceProfile?.video?.dolbyVision === false;
  const allowLowRamWebTorrent = (() => {
    try { return localStorage.getItem('storm_force_webtorrent_lowram') === 'true'; } catch (_) { return false; }
  })();

  // P0-204: Защита 2 ГБ ОЗУ на ТВ-приставках - отключаем тяжелый браузерный WebTorrent (maxConns: 80)
  if (lowRamTv && !allowLowRamWebTorrent) {
    routeLowRamWebTorrentFallback(container);
    return;
  }

  const title = cleanVideoTitle(currentMedia?.title || 'Кинорелиз');
  const isAnime = currentMedia?.source === 'anixart' || currentMedia?.source === 'anilibria' || currentMedia?.media_type?.includes('anime');

  const trackerParams = WEBTORRENT_TRACKERS.map(t => '&tr=' + encodeURIComponent(t)).join('');
  const demoMagnet = 'magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10&dn=Sintel' + trackerParams;

  const rawReleases = isAnime ? [
    {
      title: `${title} [1080p FHD / AV1 - HEVC]`,
      quality: '1080p FHD (AV1 / HEVC)',
      codec: 'AV1 / HEVC H.265 - 10-bit',
      dub: 'Официальный дубляж AniLibria',
      size: '3.4 ГБ',
      seeds: 215,
      magnet: demoMagnet
    },
    {
      title: `${title} [1080p BDRip / Multi-Audio]`,
      quality: '1080p BDRip',
      codec: 'AVC H.264 - High@L4.1',
      dub: 'Дубляж Студийная Банда',
      size: '2.8 ГБ',
      seeds: 184,
      magnet: demoMagnet
    },
    {
      title: `${title} [720p HD / Быстрый буфер]`,
      quality: '720p HD',
      codec: 'H.264 - AAC 2.0',
      dub: 'Многоголосый дубляж AniDUB',
      size: '1.4 ГБ',
      seeds: 142,
      magnet: demoMagnet
    }
  ] : [
    {
      title: `${title} [4K UHD HDR10+ / AV1 - HEVC / 2160p]`,
      quality: '4K UHD HDR10+ (AV1 / HEVC)',
      codec: 'AV1 / HEVC H.265 - 10-bit - 60 FPS - HDR10+',
      dub: 'Дубляж Red Head Sound (DD+ / Atmos Passthrough)',
      size: '18.4 ГБ',
      seeds: 286,
      magnet: demoMagnet
    },
    {
      title: `${title} [1080p FHD BDRip]`,
      quality: '1080p FHD',
      codec: 'AVC H.264 - High@L4.1',
      dub: 'Дубляж HDRezka Studio (AC3 5.1)',
      size: '6.8 ГБ',
      seeds: 340,
      magnet: demoMagnet
    },
    {
      title: `${title} [1080p WEB-DL / Студийный]`,
      quality: '1080p WEB',
      codec: 'AVC - AAC 2.0',
      dub: 'Профессиональный дубляж',
      size: '4.2 ГБ',
      seeds: 195,
      magnet: demoMagnet
    },
    {
      title: `${title} [720p HD Компактный]`,
      quality: '720p HD',
      codec: 'H.264 - Быстрый старт',
      dub: 'Многоголосый закадровый перевод',
      size: '1.9 ГБ',
      seeds: 120,
      magnet: demoMagnet
    }
  ];

  // P0-203: Деприоритизируем и помечаем Dolby Vision релизы на устройствах без DV (выделяя AV1 / HEVC / HDR10+)
  const releases = rawReleases
    .map(rel => {
      const incompatibleDv = blockDolbyVision && isDolbyVisionSourceOrRelease(rel);
      return {
        ...rel,
        incompatibleDv,
        displayLabel: incompatibleDv ? `${rel.quality} (DV не поддерживается)` : rel.quality
      };
    })
    .sort((a, b) => Number(a.incompatibleDv) - Number(b.incompatibleDv));

  container.innerHTML = `
    <div class="webtorrent-screen-wrap" style="position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; background: #000; border-radius: 12px; overflow: hidden;">
      <!-- Основная область воспроизведения (сверху) -->
      <div id="torrent-playback-area" style="position: relative; width: 100%; flex: 1; min-height: 340px; background: #05070a; display: flex; align-items: center; justify-content: center; overflow: hidden;">
        <div id="player-ambilight-aura" class="ambilight-aura"></div>
        <video id="storm-video-player" controls playsinline crossorigin="anonymous" style="position: relative; z-index: 2; width: 100%; height: 100%; max-height: 520px; background: #000; object-fit: contain;"></video>

        <!-- Оверлей загрузки пиров и буферизации -->
        <div id="torrent-loader-overlay" style="position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(8, 10, 15, 0.88); backdrop-filter: blur(8px); gap: 12px; padding: 20px; text-align: center;">
          <div class="storm-spinner" style="width: 44px; height: 44px; border-width: 3px;"></div>
          <div style="font-size: 16px; font-weight: 800; color: var(--text-primary);" id="torrent-loader-title">Подключение к пиринговой сети P2P...</div>
          <div style="font-size: 12px; color: var(--text-muted); max-width: 480px; line-height: 1.5;" id="torrent-loader-subtitle">Поиск сидов в сети WebSockets. Воспроизведение начнется мгновенно по мере буферизации.</div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 8px;">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="torrent-fallback-cdn-btn">
              ${_ico('bolt', 14)} Быстрый онлайн плеер (CDN)
            </button>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="torrent-speedup-torr-btn" style="border-color: #10b981; color: #10b981;">
              ${_ico('rocket', 14)} Ускорить через TorrServer (100 MB/s)
            </button>
          </div>
        </div>
      </div>

      <!-- Нижняя панель управления и HUD -->
      <div class="webtorrent-control-bar" style="background: var(--bg-secondary); border-top: 1px solid var(--border-subtle); padding: 10px 16px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; z-index: 5;">
        <!-- Live P2P HUD -->
        <div class="torrent-stats-hud" style="display: flex; gap: 14px; align-items: center; font-size: 12px; font-weight: 700;">
          <span style="color: var(--color-green);display:inline-flex;align-items:center;gap:4px;">${_ico('users', 13)} Пиров: <b id="torrent-peers">0</b></span>
          <span style="color: var(--accent);display:inline-flex;align-items:center;gap:4px;">${_ico('download', 13)} <b id="torrent-speed">0.0 MB/s</b></span>
          <span style="color: var(--color-amber);display:inline-flex;align-items:center;gap:4px;">${_ico('chart', 13)} <b id="torrent-progress">0%</b></span>
        </div>

        <!-- Кнопки выбора качества -->
        <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
          <span style="font-size: 11px; color: var(--text-muted); font-weight: 600;">Качество:</span>
          ${releases.map((rel, idx) => `
            <button type="button" class="storm-btn storm-btn-sm webtorrent-quality-btn ${idx === 0 ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-index="${idx}" ${rel.incompatibleDv ? 'style="opacity:0.65;border-color:rgba(239,68,68,0.5);"' : ''}>
              ${rel.displayLabel || rel.quality}
            </button>
          `).join('')}
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="toggle-custom-magnet-btn" title="Ввести свою magnet-ссылку">
            ${_ico('link', 13)} Своя ссылка
          </button>
        </div>
      </div>

      <!-- Выдвижная панель ввода magnet-ссылки или .torrent файла -->
      <div id="custom-magnet-panel" style="display: none; background: var(--bg-tertiary); padding: 12px 16px; border-top: 1px solid var(--border-subtle); z-index: 5;">
        <div style="display: flex; gap: 8px; margin-bottom: 8px;">
          <input type="text" class="storm-input" id="torrent-magnet-input" placeholder="Вставьте magnet:?xt=urn:btih:... ссылку" style="flex: 1;">
          <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="start-custom-torrent-btn">Запустить</button>
        </div>
        <label class="storm-btn storm-btn-secondary storm-btn-sm" style="cursor: pointer; margin: 0; display: inline-flex;">
          ${_ico('folder', 13)} Открыть локальный .torrent файл
          <input type="file" id="torrent-file-input" accept=".torrent" style="display: none;">
        </label>
      </div>
    </div>
  `;

  // Кнопка быстрого перехода на CDN
  const fallbackBtn = container.querySelector('#torrent-fallback-cdn-btn');
  if (fallbackBtn) {
    fallbackBtn.onclick = () => {
      const cdn = currentPlayers.find(p => p.id !== 'webtorrent' && p.url && !p.url.includes('youtube'));
      if (cdn) {
        selectPlayer(cdn);
        updatePlayerTriggerInfo(cdn);
      } else {
        showToast('Серверные потоки проверяются...', 'info');
      }
    };
  }

  // Кнопка ускорения через TorrServer
  const speedupBtn = container.querySelector('#torrent-speedup-torr-btn');
  if (speedupBtn) {
    speedupBtn.onclick = () => {
      openTorrServerStudioDrawer();
      showToast('Открыта панель TorrServer для максимальной скорости', 'info');
    };
  }

  // Переключение качества
  const qualityBtns = container.querySelectorAll('.webtorrent-quality-btn');
  qualityBtns.forEach(btn => {
    btn.onclick = () => {
      qualityBtns.forEach(b => {
        b.classList.remove('storm-btn-primary');
        b.classList.add('storm-btn-secondary');
      });
      btn.classList.add('storm-btn-primary');
      btn.classList.remove('storm-btn-secondary');

      const idx = parseInt(btn.dataset.index, 10);
      const chosen = releases[idx];
      if (chosen) {
        showToast(`Выбрано качество: ${chosen.quality}`, 'info');
        startWebTorrentStream(chosen.magnet);
      }
    };
  });

  // Панель ввода кастомной ссылки
  const toggleCustomBtn = container.querySelector('#toggle-custom-magnet-btn');
  const customPanel = container.querySelector('#custom-magnet-panel');
  if (toggleCustomBtn && customPanel) {
    toggleCustomBtn.onclick = () => {
      customPanel.style.display = customPanel.style.display === 'none' ? 'block' : 'none';
    };
  }

  const startCustomBtn = container.querySelector('#start-custom-torrent-btn');
  const customInput = container.querySelector('#torrent-magnet-input');
  if (startCustomBtn && customInput) {
    startCustomBtn.onclick = () => {
      const magnet = customInput.value.trim();
      if (!magnet) {
        showToast('Введите magnet-ссылку', 'warning');
        return;
      }
      startWebTorrentStream(magnet);
    };
  }

  const fileInput = container.querySelector('#torrent-file-input');
  if (fileInput) {
    fileInput.onchange = (e) => {
      if (e.target.files && e.target.files[0]) {
        startWebTorrentStream(e.target.files[0]);
      }
    };
  }

  // Запуск первого релиза
  if (releases.length > 0) {
    startWebTorrentStream(releases[0].magnet);
  }
}

async function startWebTorrentStream(torrentIdentifier) {
  // P0-204: Жесткая защита 2 ГБ ОЗУ на ТВ-приставках от запуска тяжелого WebTorrent P2P в WebView
  const allowLowRamWebTorrent = (() => {
    try { return localStorage.getItem('storm_force_webtorrent_lowram') === 'true'; } catch (_) { return false; }
  })();
  if (isLowRamTvDevice() && !allowLowRamWebTorrent) {
    routeLowRamWebTorrentFallback();
    return;
  }

  if (!window.WebTorrent) {
    showToast('Подключение модуля P2P WebTorrent...', 'info');
    try {
      await ensureWebTorrentLoaded();
    } catch (e) {
      showToast('Не удалось загрузить P2P WebTorrent модуль', 'error');
      return;
    }
  }

  const playbackArea = document.getElementById('torrent-playback-area');
  const loaderOverlay = document.getElementById('torrent-loader-overlay');
  const loaderTitle = document.getElementById('torrent-loader-title');
  const loaderSubtitle = document.getElementById('torrent-loader-subtitle');

  if (loaderOverlay) {
    loaderOverlay.style.display = 'flex';
    if (loaderTitle) loaderTitle.textContent = 'Подключение к пиринговой сети P2P...';
  }

  if (torrentClient) {
    try {
      torrentClient.destroy();
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    torrentClient = null;
  }

  try {
    torrentClient = new window.WebTorrent({
      maxConns: 80,
      tracker: {
        announce: WEBTORRENT_TRACKERS,
        rtcConfig: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' }
          ]
        }
      }
    });
  } catch {
    torrentClient = new window.WebTorrent();
  }

  showToast('Подключение к пирам P2P WebTorrent...', 'info');

  const addOpts = {
    announce: WEBTORRENT_TRACKERS
  };

  torrentClient.add(torrentIdentifier, addOpts, (torrent) => {
    showToast(`Раздача подключена: ${torrent.name || 'Поток'}`, 'success');
    trackClientAction('use_torrent');

    if (loaderTitle) loaderTitle.textContent = `Загрузка видеопотока (${torrent.name || 'P2P'})...`;

    // Приоритетная буферизация первых чанков видео для моментального старта
    if (torrent.pieces && torrent.pieces.length > 0) {
      try {
        torrent.critical(0, Math.min(15, torrent.pieces.length - 1));
        torrent.select(0, Math.min(30, torrent.pieces.length - 1), 1);
      } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    }

    const file = torrent.files.find(f => f.name.endsWith('.mp4') || f.name.endsWith('.mkv') || f.name.endsWith('.webm'));
    if (file) {
      const video = document.getElementById('storm-video-player');
      if (video) {
        file.renderTo(video, { autoplay: false });
        setupVideoFeatures(video, playbackArea);
        video.onplaying = () => {
          if (loaderOverlay) loaderOverlay.style.display = 'none';
        };
        video.onloadeddata = () => {
          if (loaderOverlay) loaderOverlay.style.display = 'none';
        };
      }
    }

    torrent.on('download', () => {
      const peersEl = document.getElementById('torrent-peers');
      const speedEl = document.getElementById('torrent-speed');
      const progressEl = document.getElementById('torrent-progress');

      if (peersEl) peersEl.textContent = torrent.numPeers;
      if (speedEl) speedEl.textContent = `${(torrent.downloadSpeed / (1024 * 1024)).toFixed(1)} MB/s`;
      if (progressEl) progressEl.textContent = `${(torrent.progress * 100).toFixed(1)}%`;

      if (torrent.downloadSpeed > 0 && loaderOverlay && loaderOverlay.style.display !== 'none') {
        if (loaderSubtitle) loaderSubtitle.textContent = `Скорость: ${(torrent.downloadSpeed / (1024 * 1024)).toFixed(1)} MB/s, пиров: ${torrent.numPeers}`;
      }
    });
  });

  torrentClient.on('error', (err) => {
    console.warn('WebTorrent client error:', err);
    if (loaderTitle) loaderTitle.textContent = 'Пиры WebRTC не отвечают';
    if (loaderSubtitle) loaderSubtitle.textContent = 'Для этой раздачи нет веб-сидов в браузере. Воспользуйтесь быстрым сервером (CDN) или TorrServer.';
  });
}

// ==========================================
// ПРЯМОЙ ПОТОК (DIRECT STREAM)
// ==========================================
let forceDirectStream = localStorage.getItem('storm_force_direct_stream') === 'true';

export function isForceDirectStream() {
  try {
    forceDirectStream = localStorage.getItem('storm_force_direct_stream') === 'true';
  } catch (_) { /* storm-monolith handled */ void _; }
  return forceDirectStream;
}

export function setForceDirectStream(val) {
  forceDirectStream = Boolean(val);
  try {
    localStorage.setItem('storm_force_direct_stream', forceDirectStream ? 'true' : 'false');
  } catch (_) { /* storm-monolith handled */ void _; }

  const directToggle = document.getElementById('toggle-direct-stream');
  if (directToggle && directToggle.checked !== forceDirectStream) {
    directToggle.checked = forceDirectStream;
  }

  let disabledVpnNotice = false;
  if (forceDirectStream && vpnBypassEnabled) {
    vpnBypassEnabled = false;
    try {
      localStorage.setItem('storm_vpn_bypass', 'false');
    } catch (_) { /* storm-monolith handled */ void _; }
    const vpnToggle = document.getElementById('toggle-vpn-bypass');
    if (vpnToggle && vpnToggle.checked) {
      vpnToggle.checked = false;
    }
    disabledVpnNotice = true;
  }

  if (forceDirectStream) {
    showToast(
      disabledVpnNotice
        ? 'Прямой поток активирован (Обход VPN отключен - режимы взаимоисключающие)'
        : 'Прямой поток активирован (без прокси-оберток)',
      'info'
    );
  } else {
    showToast('Стандартный режим (проксирование)', 'info');
  }

  const cinemaModal = document.getElementById('cinema-modal');
  if (cinemaModal && cinemaModal.classList.contains('is-open') && currentActivePlayer?.url) {
    playStreamUrl(currentActivePlayer.url);
  }
}

// ==========================================
// ДАННЫЕ О СЛЕДУЮЩЕЙ СЕРИИ И ПРЕДЗАГРУЗКА
// ==========================================
export function getNextEpisodeData() {
  if (!checkIfMediaIsSeries(currentMedia)) return null;

  // 1. Быстрая панель сезонов и серий
  if (quickBarSeriesData && quickBarSeriesData.seasons && quickBarSeriesData.seasons.length > 0) {
    const curSeasonObj = quickBarSeriesData.seasons.find(s => s.season === quickBarActiveSeason) || quickBarSeriesData.seasons[0];
    if (curSeasonObj?.episodes) {
      const curEpIdx = curSeasonObj.episodes.findIndex(e => e.episode === quickBarActiveEpisode);
      if (curEpIdx >= 0 && curEpIdx < curSeasonObj.episodes.length - 1) {
        const nextEp = curSeasonObj.episodes[curEpIdx + 1];
        return {
          season: quickBarActiveSeason,
          episode: nextEp.episode,
          name: nextEp.title || nextEp.name || `Серия ${nextEp.episode}`,
          still: nextEp.still || nextEp.still_path || currentMedia?.poster || 'assets/favicon.svg'
        };
      }
    }
  }

  // 2. Сетка эпизодов TMDB
  const gridEl = document.getElementById('series-episodes-grid') || document.getElementById('episodes-grid');
  if (gridEl) {
    const activeCard = gridEl.querySelector('.series-episode-card.active, .episode-btn.active');
    const nextCard = activeCard?.nextElementSibling;
    if (nextCard) {
      const epNum = nextCard.dataset.epNum || (currentEpisodeIndex + 1);
      const title = nextCard.querySelector('.series-episode-title')?.textContent || `Серия ${epNum}`;
      const img = nextCard.querySelector('img')?.src || currentMedia?.poster || 'assets/favicon.svg';
      return {
        season: currentMedia?.season || 1,
        episode: parseInt(epNum, 10),
        name: title,
        still: img
      };
    }
  }

  // 3. AniXart / AniLibria
  if (currentEpisodes && currentEpisodes.length > 0) {
    const curIdx = currentEpisodes.findIndex(e => (e.position || e.ordinal || 1) === currentEpisodeIndex);
    if (curIdx >= 0 && curIdx < currentEpisodes.length - 1) {
      const next = currentEpisodes[curIdx + 1];
      const epNum = next.position || next.ordinal || (currentEpisodeIndex + 1);
      return {
        season: 1,
        episode: epNum,
        name: next.title || next.name || `Серия ${epNum}`,
        still: next.still || currentMedia?.poster || 'assets/favicon.svg'
      };
    }
  }

  return null;
}

// ==========================================
// БЛОКИРОВКА ЗАСЫПАНИЯ ЭКРАНА (SCREEN WAKE LOCK API)
// ==========================================
let screenWakeLock = null;

export async function requestScreenWakeLock() {
  if ('wakeLock' in navigator) {
    try {
      if (!screenWakeLock) {
        screenWakeLock = await navigator.wakeLock.request('screen');
        screenWakeLock.addEventListener('release', () => {
          screenWakeLock = null;
        });
      }
    } catch (err) {
      console.warn('[WakeLock]:', err.message);
    }
  }
}

export function releaseScreenWakeLock() {
  if (screenWakeLock) {
    try {
      screenWakeLock.release();
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    screenWakeLock = null;
  }
}

// ==========================================
// МОБИЛЬНЫЕ СЕНСОРНЫЕ ЖЕСТЫ И ТАКТИЛЬНАЯ ОТДАЧА (HAPTICS)
// ==========================================
let playerBrightnessLevel = 100;

export function initPlayerTouchGestures(wrapper) {
  if (!wrapper || wrapper.dataset.hasTouchGestures) return;
  wrapper.dataset.hasTouchGestures = 'true';

  let lastTapTime = 0;
  let lastTapX = 0;
  let touchStartX = 0;
  let touchStartY = 0;
  let isSwiping = false;

  wrapper.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      isSwiping = false;
    }
  }, { passive: true });

  wrapper.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) return;
    const curX = e.touches[0].clientX;
    const curY = e.touches[0].clientY;
    const deltaX = curX - touchStartX;
    const deltaY = curY - touchStartY;

    if (Math.abs(deltaY) > 22 && Math.abs(deltaY) > Math.abs(deltaX) * 1.4) {
      isSwiping = true;
      const rect = wrapper.getBoundingClientRect();
      const isLeft = (touchStartX - rect.left) < rect.width * 0.45;
      const step = deltaY < 0 ? 3 : -3;

      if (isLeft) {
        playerBrightnessLevel = Math.min(150, Math.max(30, playerBrightnessLevel + step));
        const videoOrIframe = wrapper.querySelector('video, iframe');
        if (videoOrIframe) {
          videoOrIframe.style.filter = `brightness(${playerBrightnessLevel}%)`;
        }
        showTouchGesturePill(`Яркость: ${playerBrightnessLevel}%`);
      } else {
        const video = wrapper.querySelector('video');
        if (video) {
          video.volume = Math.min(1, Math.max(0, video.volume + (step > 0 ? 0.04 : -0.04)));
          showTouchGesturePill(`Громкость: ${Math.round(video.volume * 100)}%`);
        }
      }
    }
  }, { passive: true });

  wrapper.addEventListener('touchend', () => {
    if (isSwiping) return;

    const now = Date.now();
    const tapX = touchStartX;
    const rect = wrapper.getBoundingClientRect();

    if (now - lastTapTime < 320 && Math.abs(tapX - lastTapX) < 45) {
      const relX = tapX - rect.left;
      if (relX < rect.width * 0.38) {
        handlePlayerTvSeek(-10);
        showTouchGestureRipple('left', `${_ico('rewind', 16)} -10 сек`);
        if (navigator.vibrate) navigator.vibrate(15);
      } else if (relX > rect.width * 0.62) {
        handlePlayerTvSeek(10);
        showTouchGestureRipple('right', `${_ico('forward', 16)} +10 сек`);
        if (navigator.vibrate) navigator.vibrate(15);
      }
      lastTapTime = 0;
      return;
    }

    lastTapTime = now;
    lastTapX = tapX;
  });
}

function showTouchGesturePill(text) {
  let pill = document.getElementById('player-touch-gesture-pill');
  if (!pill) {
    pill = document.createElement('div');
    pill.id = 'player-touch-gesture-pill';
    pill.className = 'player-touch-gesture-pill';
    const wrapper = document.getElementById('cinema-player-wrapper');
    if (wrapper) wrapper.appendChild(pill);
  }
  pill.textContent = text;
  pill.classList.add('visible');
  clearTimeout(pill._timer);
  pill._timer = setTimeout(() => {
    pill.classList.remove('visible');
  }, 900);
}

function showTouchGestureRipple(side, text) {
  const wrapper = document.getElementById('cinema-player-wrapper');
  if (!wrapper) return;
  const ripple = document.createElement('div');
  ripple.className = `player-touch-ripple ripple-${side}`;
  ripple.innerHTML = `<span class="ripple-text">${text}</span>`;
  wrapper.appendChild(ripple);
  setTimeout(() => ripple.remove(), 700);
}

// ==========================================
// УПРЕЖДАЮЩАЯ ФОНОВАЯ БУФЕРИЗАЦИЯ СЛЕДУЮЩЕЙ СЕРИИ (PRE-FETCHING ENGINE)
// ==========================================
function triggerNextEpisodePrebuffer() {
  try {
    const nextEp = getNextEpisodeData();
    if (!nextEp) return;

    // 1. Потоковое кеширование для HLS / MP4
    if (currentMedia?.source === 'anilibria' && nextEp.streamUrl) {
      fetch(nextEp.streamUrl, { method: 'HEAD', priority: 'low' }).catch(() => {});
    }

    // 2. Фоновый запрос к структуре серий
    if (quickBarBaseUrl) {
      const curMediaId = currentMedia?.id || '';
      const mediaTitle = currentMedia?.title || currentMedia?.name || '';
      const mediaTmdbId = currentMedia?.tmdb_id || '';
      fetch(`/api/player/series-options?url=${encodeURIComponent(quickBarBaseUrl)}&title=${encodeURIComponent(mediaTitle)}&mediaId=${encodeURIComponent(curMediaId)}&tmdbId=${encodeURIComponent(mediaTmdbId)}&season=${nextEp.season || 1}&episode=${nextEp.episode || 1}`, { priority: 'low' }).catch(() => {});
    }

    // 3. Предзагрузка стоп-кадра следующего эпизода
    if (nextEp.still && String(nextEp.still).startsWith('http')) {
      const img = new Image();
      img.src = nextEp.still;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}

// ==========================================
// ПАРЯЩАЯ КАРТОЧКА СЛЕДУЮЩЕЙ СЕРИИ (UP NEXT)
// ==========================================
let upNextCountdownTimer = null;
let upNextDismissedForEp = null;

export function checkUpNextEpisodeCountdown(video) {
  if (!video || !video.duration || video.duration < 60) return;
  const timeLeft = video.duration - video.currentTime;

  // Предварительная буферизация на 90% прогресса
  if (video.currentTime >= video.duration * 0.90 && !video.dataset.hasPrebufferedNext) {
    video.dataset.hasPrebufferedNext = 'true';
    triggerNextEpisodePrebuffer();
  }

  // Показ карточки за 35 секунд до окончания серии
  if (timeLeft <= 35 && timeLeft >= 2) {
    const epKey = `${currentMedia?.id}_${currentEpisodeIndex}`;
    if (upNextDismissedForEp === epKey) return;

    const nextEp = getNextEpisodeData();
    if (!nextEp) return;

    showUpNextCountdownCard(nextEp, Math.min(15, Math.floor(timeLeft)));
  } else if (timeLeft < 2) {
    dismissUpNextCountdownCard(false);
  }
}

function showUpNextCountdownCard(nextEp, secondsToWait) {
  let card = document.getElementById('storm-up-next-card');
  if (card) return;

  const wrapper = document.getElementById('cinema-player-wrapper') || document.getElementById('cinema-player-container');
  if (!wrapper) return;

  card = document.createElement('div');
  card.className = 'storm-up-next-card';
  card.id = 'storm-up-next-card';

  let remainingSec = secondsToWait;
  const circumference = 2 * Math.PI * 18;

  card.innerHTML = `
    <div class="up-next-thumb-wrap">
      <img src="${escapeHtml(nextEp.still || 'assets/favicon.svg')}" alt="${escapeHtml(nextEp.name)}" class="up-next-thumb" onerror="this.src='assets/favicon.svg'">
      <div class="up-next-timer-svg-box">
        <svg class="up-next-circle-svg" width="44" height="44" viewBox="0 0 44 44">
          <circle class="up-next-circle-bg" cx="22" cy="22" r="18" stroke="var(--ico-indigo, #818cf8)"></circle>
          <circle class="up-next-circle-progress" id="up-next-circle-bar" cx="22" cy="22" r="18" stroke-dasharray="${circumference}" stroke-dashoffset="0" fill="var(--ico-cyan, #22d3ee)"></circle>
        </svg>
        <span class="up-next-sec-count" id="up-next-sec-count">${remainingSec}</span>
      </div>
    </div>
    <div class="up-next-info">
      <div class="up-next-label">Следующая серия</div>
      <div class="up-next-title">${escapeHtml(nextEp.name)}</div>
      <div class="up-next-sub">Сезон ${nextEp.season || 1} - Серия ${nextEp.episode}</div>
    </div>
    <div class="up-next-actions">
      <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="up-next-play-btn">
        ▶ Смотреть сейчас
      </button>
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="up-next-cancel-btn" title="Отменить автопереход">
        ✕ Отмена
      </button>
    </div>
  `;

  wrapper.appendChild(card);

  const circleBar = card.querySelector('#up-next-circle-bar');
  const secCount = card.querySelector('#up-next-sec-count');
  const playBtn = card.querySelector('#up-next-play-btn');
  const cancelBtn = card.querySelector('#up-next-cancel-btn');

  if (playBtn) {
    playBtn.onclick = (e) => {
      e.stopPropagation();
      dismissUpNextCountdownCard(false);
      playNextEpisode();
    };
  }

  if (cancelBtn) {
    cancelBtn.onclick = (e) => {
      e.stopPropagation();
      dismissUpNextCountdownCard(true);
    };
  }

  clearInterval(upNextCountdownTimer);
  upNextCountdownTimer = setInterval(() => {
    remainingSec--;
    if (secCount) secCount.textContent = Math.max(0, remainingSec);
    if (circleBar) {
      const offset = circumference - (remainingSec / secondsToWait) * circumference;
      circleBar.style.strokeDashoffset = offset;
    }
    if (remainingSec <= 0) {
      clearInterval(upNextCountdownTimer);
      upNextCountdownTimer = null;
      dismissUpNextCountdownCard(false);
      playNextEpisode();
    }
  }, 1000);
}

export function dismissUpNextCountdownCard(cancelledByUser = false) {
  if (upNextCountdownTimer) {
    clearInterval(upNextCountdownTimer);
    upNextCountdownTimer = null;
  }
  const card = document.getElementById('storm-up-next-card');
  if (card) card.remove();
  if (cancelledByUser) {
    const epKey = `${currentMedia?.id}_${currentEpisodeIndex}`;
    upNextDismissedForEp = epKey;
    showToast('Автопереход к следующей серии отменен', 'info');
  }
}

// ==========================================
// СТАТИСТИКА ДЛЯ ГИКОВ (STATS FOR NERDS)
// ==========================================
let statsForNerdsInterval = null;
let isStatsForNerdsVisible = false;

export function toggleStatsForNerds() {
  const wrapper = document.getElementById('cinema-player-wrapper') || document.getElementById('cinema-player-container');
  if (!wrapper) return;
  let overlay = document.getElementById('storm-nerd-stats-overlay');

  if (overlay && overlay.style.display !== 'none') {
    overlay.style.display = 'none';
    isStatsForNerdsVisible = false;
    if (statsForNerdsInterval) {
      clearInterval(statsForNerdsInterval);
      statsForNerdsInterval = null;
    }
    return;
  }

  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'storm-nerd-stats-overlay';
    overlay.id = 'storm-nerd-stats-overlay';
    wrapper.appendChild(overlay);
  }

  overlay.style.display = 'block';
  isStatsForNerdsVisible = true;
  updateStatsForNerdsContent(overlay);

  if (statsForNerdsInterval) clearInterval(statsForNerdsInterval);
  statsForNerdsInterval = setInterval(() => {
    if (isStatsForNerdsVisible) {
      updateStatsForNerdsContent(overlay);
    }
  }, 1000);
}

function updateStatsForNerdsContent(overlay) {
  if (!overlay) return;
  const video = document.querySelector('#cinema-player-wrapper video');
  const iframe = document.querySelector('#cinema-player-wrapper iframe');

  let res = '-';
  let viewport = '-';
  let bufferHealth = '0.0 с';
  let droppedFrames = '0';
  let totalFrames = '0';
  let dropRate = '0%';
  let timeStr = '-';
  let engine = iframe ? 'Iframe видеоплеер' : 'HTML5 Native Video';
  let vol = '100%';
  let speed = '1.0x';

  if (video) {
    if (video.videoWidth && video.videoHeight) {
      res = `${video.videoWidth} × ${video.videoHeight}`;
    }
    viewport = `${video.clientWidth} × ${video.clientHeight}`;
    timeStr = `${formatSeconds(video.currentTime)} / ${video.duration ? formatSeconds(video.duration) : '-'}`;
    vol = `${Math.round(video.volume * 100)}%`;
    speed = `${video.playbackRate}x`;

    if (video.buffered && video.buffered.length > 0) {
      const cur = video.currentTime;
      let bufEnd = 0;
      for (let i = 0; i < video.buffered.length; i++) {
        if (video.buffered.start(i) <= cur && video.buffered.end(i) >= cur) {
          bufEnd = video.buffered.end(i);
          break;
        }
      }
      bufferHealth = `${Math.max(0, bufEnd - cur).toFixed(1)} с`;
    }

    if (typeof video.getVideoPlaybackQuality === 'function') {
      const q = video.getVideoPlaybackQuality();
      droppedFrames = String(q.droppedVideoFrames || 0);
      totalFrames = String(q.totalVideoFrames || 0);
      if (q.totalVideoFrames > 0) {
        dropRate = `${((q.droppedVideoFrames / q.totalVideoFrames) * 100).toFixed(2)}%`;
      }
    }

    if (window.Hls && window.Hls.isSupported && window.Hls.isSupported()) {
      engine = 'HLS.js Pipeline';
    }
    if (torrentClient) {
      engine = 'WebTorrent P2P Engine';
    }
  }

  overlay.innerHTML = `
    <div class="nerd-stats-header">
      <div class="nerd-stats-title">
        <span style="color: var(--accent);">●</span> Статистика для гиков
      </div>
      <button type="button" class="nerd-stats-close-btn" id="close-nerd-stats-btn">✕</button>
    </div>
    <div class="nerd-stats-grid">
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Видеопоток и источник:</span>
        <span class="nerd-stat-val">${escapeHtml(currentActivePlayer || currentMedia?.source || 'Auto')}</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Разрешение видео:</span>
        <span class="nerd-stat-val highlight">${res}</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Область отображения:</span>
        <span class="nerd-stat-val">${viewport}</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Здоровье буфера (Buffer Health):</span>
        <span class="nerd-stat-val highlight">${bufferHealth}</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Пропущено кадров:</span>
        <span class="nerd-stat-val ${parseInt(droppedFrames, 10) > 30 ? 'warn' : ''}">${droppedFrames} / ${totalFrames} (${dropRate})</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Движок рендеринга:</span>
        <span class="nerd-stat-val">${engine}</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Звуковой тракт:</span>
        <span class="nerd-stat-val" style="display:inline-flex;align-items:center;gap:5px;">${nightAudioModeEnabled ? `${_ico('moon', 13)} Pro WebAudio DRC (Ночной компрессор)` : `${_ico('volume', 13)} Pro Studio Master`}</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Таймкод и длительность:</span>
        <span class="nerd-stat-val">${timeStr}</span>
      </div>
      <div class="nerd-stat-row">
        <span class="nerd-stat-key">Скорость и громкость:</span>
        <span class="nerd-stat-val">${speed} - ${vol}</span>
      </div>
    </div>
  `;

  const closeBtn = overlay.querySelector('#close-nerd-stats-btn');
  if (closeBtn) {
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      toggleStatsForNerds();
    };
  }
}

// ==========================================
// В РОЛЯХ (IN-PLAYER CAST DRAWER)
// ==========================================
async function renderInPlayerCastDrawer(body) {
  body.innerHTML = `
    <div style="display: flex; justify-content: center; padding: 25px;">
      <div class="storm-spinner"></div>
    </div>
  `;

  let cast = currentMedia?.cast || currentMedia?.credits?.cast || [];
  const cleanTitle = cleanVideoTitle(currentMedia?.title || currentMedia?.name || '');
  const origTitle = currentMedia?.original_title || '';
  const year = currentMedia?.year || '';
  const mediaType = currentMedia?.media_type || (currentMedia?.category === 'Сериал' ? 'series' : '');
  const actorsParam = typeof currentMedia?.actors === 'string' ? currentMedia.actors : '';

  if ((!cast || !cast.length) && currentMedia?.id) {
    try {
      const src = currentMedia.source || 'fanfilm4k';
      const q = new URLSearchParams({
        title: cleanTitle,
        original_title: origTitle,
        year: String(year),
        media_type: mediaType,
        actors: actorsParam
      }).toString();
      const res = await fetch(`/api/media/${encodeURIComponent(src)}/${encodeURIComponent(currentMedia.id)}/cast?${q}`);
      if (res.ok) {
        const data = await res.json();
        cast = data.cast || [];
        if (data.directors?.length && currentMedia) currentMedia.directors = data.directors;
        if (data.trivia?.length && currentMedia) currentMedia.trivia = data.trivia;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  if (!cast || !cast.length) {
    try {
      if (cleanTitle) {
        const q = new URLSearchParams({
          title: cleanTitle,
          original_title: origTitle,
          year: String(year),
          media_type: mediaType,
          actors: actorsParam
        }).toString();
        const res = await fetch(`/api/media/cast?${q}`);
        if (res.ok) {
          const data = await res.json();
          cast = data.cast || [];
          if (data.directors?.length && currentMedia) currentMedia.directors = data.directors;
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  if (!cast || !cast.length) {
    if (Array.isArray(currentMedia?.actors)) {
      cast = currentMedia.actors;
    } else if (typeof currentMedia?.actors === 'string' && currentMedia.actors.trim()) {
      cast = currentMedia.actors.split(',').map(s => s.trim()).filter(Boolean).map((name, idx) => ({
        id: `actor_${idx + 1}`,
        name,
        character: 'В главных ролях',
        photo: 'assets/favicon.svg'
      }));
    }
  }
  if (cast && cast.length && currentMedia) {
    currentMedia.cast = cast;
  }

  if (!cast || !cast.length) {
    body.innerHTML = `
      <div style="text-align: center; padding: 24px; color: var(--text-muted); font-size: 13px;">
        ${_ico('theater', 15)} Информация об актерском составе отсутствует для данного релиза.
      </div>
    `;
    return;
  }

  body.innerHTML = `
    <div class="inplayer-cast-drawer-content">
      <div style="font-size: 12px; font-weight: 700; color: var(--text-muted); margin-bottom: 12px;">
        В главных ролях (${cast.length}) - Нажмите на актера для фильмографии
      </div>
      <div class="inplayer-cast-scroll-row">
        ${cast.map(c => `
          <div class="inplayer-cast-item-card" data-person-id="${escapeHtml(c.id || '')}" data-person-name="${escapeHtml(c.name || '')}">
            <div class="inplayer-cast-img-box">
              <img src="${getSafePersonPhotoUrl(c.photo || c.profile_path)}" alt="${escapeHtml(c.name || '')}" class="inplayer-cast-img" loading="lazy" onerror="this.src='assets/avatar_default.svg'">
            </div>
            <div class="inplayer-cast-name">${escapeHtml(c.name || 'Актер')}</div>
            <div class="inplayer-cast-role">${escapeHtml(c.character || 'В ролях')}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  body.querySelectorAll('.inplayer-cast-item-card').forEach(card => {
    card.onclick = () => {
      const pid = card.dataset.personId;
      const pname = card.dataset.personName;
      if ((pid || pname) && typeof openPersonModal === 'function') {
        openPersonModal(pid || pname, pname);
      }
    };
  });
}

// ==========================================
// ИНТЕРАКТИВНЫЙ X-RAY DRAWER (ВНУТРИ СТУДИИ)
// ==========================================
function renderDrawerXRayView(body, onBack) {
  if (!currentMedia) return;
  const cleanTitle = cleanVideoTitle(currentMedia.title || '');
  let cast = currentMedia.cast || [];
  if (!cast || !cast.length) {
    if (Array.isArray(currentMedia?.actors)) {
      cast = currentMedia.actors;
    } else if (typeof currentMedia?.actors === 'string' && currentMedia.actors.trim()) {
      cast = currentMedia.actors.split(',').map(s => s.trim()).filter(Boolean).map((name, idx) => ({
        id: `actor_${idx + 1}`,
        name,
        character: 'В главных ролях',
        photo: 'assets/favicon.svg'
      }));
    }
  }

  const directors = currentMedia.directors || [];
  const composers = currentMedia.composers || [];
  const writers = currentMedia.writers || [];
  const cinematographers = currentMedia.cinematographers || [];

  const primaryComposer = composers[0]?.name || (directors[0]?.name ? `Оркестр под управлением ${directors[0].name}` : 'Оригинальный композитор');
  const soundtrack = currentMedia.soundtrack || {
    title: `${cleanTitle} (Original Soundtrack)`,
    artist: primaryComposer,
    album: `${cleanTitle} OST`,
    tracks: [
      { number: 1, title: `${cleanTitle} (Main Theme)`, artist: primaryComposer, duration: '03:42', scene: 'Заглавная тема' },
      { number: 2, title: 'Cinematic Progression', artist: primaryComposer, duration: '02:35', scene: 'Развитие сюжета' },
      { number: 3, title: 'High Stakes and Climax', artist: primaryComposer, duration: '04:12', scene: 'Кульминация' },
      { number: 4, title: 'End Credits Suite', artist: primaryComposer, duration: '03:50', scene: 'Финальные титры' }
    ]
  };

  const triviaList = currentMedia.trivia && currentMedia.trivia.length > 0 ? currentMedia.trivia : [
    ...(currentMedia.release_date || currentMedia.year ? [{ label: 'Премьера', content: `Официальный релиз ${currentMedia.release_date || currentMedia.year} года.` }] : []),
    ...(currentMedia.countries && currentMedia.countries.length > 0 ? [{ label: 'Производство', content: Array.isArray(currentMedia.countries) ? currentMedia.countries.map(c => (typeof c === 'string' ? c : c?.name)).filter(Boolean).join(', ') : String(currentMedia.countries) }] : [])
  ];

  const crewList = [
    ...directors.map(d => ({ ...d, role: d.role || 'Режиссер' })),
    ...composers.map(c => ({ ...c, role: 'Композитор' })),
    ...writers.map(w => ({ ...w, role: 'Сценарист' })),
    ...cinematographers.map(c => ({ ...c, role: 'Оператор' }))
  ];

  body.innerHTML = `
    <div class="xray-drawer-view">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
        <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="xray-back-to-services-btn" style="padding: 5px 12px;">
          ← Назад к сервисам
        </button>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 11.5px; color: var(--text-muted); font-weight: 700;">X-Ray: ${escapeHtml(cleanTitle)}</span>
          <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="xray-pin-player-btn" style="padding: 5px 12px;">
            ${_ico('pin', 13)} Вывести поверх видео
          </button>
        </div>
      </div>

      <div class="xray-tabs-nav" style="margin-bottom: 12px;">
        <button type="button" class="xray-tab-btn active" data-xray-tab="cast">${_ico('theater', 13)} В кадре (${cast.length})</button>
        <button type="button" class="xray-tab-btn" data-xray-tab="music">${_ico('music', 13)} Саундтрек</button>
        <button type="button" class="xray-tab-btn" data-xray-tab="trivia">${_ico('sparkle', 13)} Факты (${triviaList.length})</button>
        <button type="button" class="xray-tab-btn" data-xray-tab="crew">${_ico('film', 13)} Создатели (${crewList.length})</button>
      </div>

      <div class="xray-tab-content active" id="xray-drawer-pane-cast"></div>
      <div class="xray-tab-content" id="xray-drawer-pane-music"></div>
      <div class="xray-tab-content" id="xray-drawer-pane-trivia"></div>
      <div class="xray-tab-content" id="xray-drawer-pane-crew">
        <div class="xray-crew-list">
          ${crewList.length > 0 ? crewList.map(person => `
            <div class="xray-crew-card" data-person-id="${escapeHtml(person.id || '')}" data-person-name="${escapeHtml(person.name || '')}" style="cursor: pointer;" title="Открыть фильмографию">
              <img src="${getSafePersonPhotoUrl(person.photo)}" alt="${escapeHtml(person.name)}" class="xray-crew-img" onerror="this.src='assets/avatar_default.svg'">
              <div>
                <div class="xray-crew-name">${escapeHtml(person.name)}</div>
                <div class="xray-crew-role">${escapeHtml(person.role)}</div>
              </div>
            </div>
          `).join('') : '<div style="color: var(--text-muted); font-size: 12px; padding: 8px;">Данные о съемочной группе уточняются...</div>'}
        </div>
      </div>
    </div>
  `;

  const paneCast = body.querySelector('#xray-drawer-pane-cast');
  const paneMusic = body.querySelector('#xray-drawer-pane-music');
  const paneTrivia = body.querySelector('#xray-drawer-pane-trivia');

  renderXRayCastTab(paneCast, cast);
  renderXRaySoundtrackTab(paneMusic, soundtrack, body);
  renderXRayTriviaTab(paneTrivia, triviaList);

  const backBtn = body.querySelector('#xray-back-to-services-btn');
  if (backBtn) {
    backBtn.onclick = () => {
      if (typeof onBack === 'function') {
        onBack();
      } else if (activeStudioDrawerApi && typeof activeStudioDrawerApi.closeDrawer === 'function') {
        activeStudioDrawerApi.closeDrawer();
      } else {
        const bd = document.getElementById('player-studio-modal-backdrop');
        if (bd) bd.style.display = 'none';
      }
    };
  }

  const pinBtn = body.querySelector('#xray-pin-player-btn');
  if (pinBtn) {
    pinBtn.onclick = () => {
      toggleXRayManual();
      showToast('X-Ray панель отображается поверх видеоплеера', 'info');
    };
  }

  const tabBtns = body.querySelectorAll('.xray-tab-btn');
  tabBtns.forEach(btn => {
    btn.onclick = () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tabType = btn.dataset.xrayTab;
      body.querySelectorAll('.xray-tab-content').forEach(p => p.classList.remove('active'));
      const targetPane = body.querySelector(`#xray-drawer-pane-${tabType}`);
      if (targetPane) targetPane.classList.add('active');
    };
  });

  // Фоновая дозагрузка актеров, если еще не были загружены
  if (cast.length === 0 && currentMedia.title) {
    (async () => {
      try {
        const src = currentMedia.source || 'fanfilm4k';
        const q = new URLSearchParams({
          title: cleanTitle,
          original_title: currentMedia.original_title || '',
          year: String(currentMedia.year || ''),
          media_type: currentMedia.media_type || '',
          actors: typeof currentMedia.actors === 'string' ? currentMedia.actors : ''
        }).toString();
        const r = await fetch(`/api/media/${encodeURIComponent(src)}/${encodeURIComponent(currentMedia.id || 0)}/cast?${q}`);
        if (r.ok) {
          const data = await r.json();
          if (data?.cast?.length) {
            currentMedia.cast = data.cast;
            if (paneCast) renderXRayCastTab(paneCast, data.cast);
            const tabCastBtn = body.querySelector('[data-xray-tab="cast"]');
            if (tabCastBtn) tabCastBtn.innerHTML = `${_ico('theater', 13)} В кадре (${data.cast.length})`;
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    })();
  }

  // Фоновая дозагрузка саундтрека
  if (!currentMedia.soundtrackLoaded) {
    fetch(`/api/media/soundtrack?title=${encodeURIComponent(cleanTitle)}&original_title=${encodeURIComponent(currentMedia.original_title || '')}&year=${encodeURIComponent(currentMedia.year || '')}`)
      .then(res => res.json())
      .then(data => {
        if (data && data.tracks && data.tracks.length > 0) {
          currentMedia.soundtrack = data;
          currentMedia.soundtrackLoaded = true;
          if (paneMusic) renderXRaySoundtrackTab(paneMusic, data, body);
        }
      })
      .catch(() => {});
  }
}

// ==========================================
// VIBRANT ФОНОВАЯ ПОДСВЕТКА (AMBIENT GLOW)
// ==========================================
export function applyAmbientBackdropGlow(mediaItem) {
  const modal = document.getElementById('cinema-modal');
  if (!modal) return;

  const colors = [
    'rgba(0, 210, 255, 0.40)',
    'rgba(168, 85, 247, 0.40)',
    'rgba(255, 0, 127, 0.40)',
    'rgba(0, 255, 102, 0.40)',
    'rgba(245, 158, 11, 0.40)',
    'rgba(2, 132, 199, 0.40)'
  ];
  const title = mediaItem?.title || '';
  let hash = 0;
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  const picked = colors[hash % colors.length];

  modal.style.setProperty('--ambient-backdrop-color', picked);
}

function openWatchRoomStudioDrawer() {
  if (!activeStudioDrawerApi) {
    renderPlayerUtilityButtons();
  }
  if (!activeStudioDrawerApi || typeof activeStudioDrawerApi.openDrawerTab !== 'function') {
    if (typeof window.openStormRoomsModal === 'function') window.openStormRoomsModal();
    else document.getElementById('rooms-modal')?.classList.add('is-open');
    return;
  }
  activeStudioDrawerApi.openDrawerTab('watch-room', 'room', 'Кинокомната и синхронный просмотр с друзьями', (body) => {
    body.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div style="background: var(--hyp-surf-2, var(--bg-tertiary)); padding: 14px 18px; border-radius: 8px; border: 1px solid var(--hyp-border, var(--border-subtle)); color: var(--hyp-fg, var(--text-primary));">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
            <div>
              <div style="font-weight: 800; font-size: 13.5px; color: var(--hyp-fg, var(--text-primary));">Синхронный просмотр с друзьями</div>
              <div style="font-size: 11px; color: var(--text-muted);">Сквозная синхронизация таймкода, онлайн-чат, стикеры и реакции</div>
            </div>
            <div style="display: flex; gap: 8px;">
              <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="drawer-create-room-btn">
                ${_ico('users', 14)} Создать кинокомнату
              </button>
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="drawer-share-media-btn">
                ${_ico('link', 14)} Поделиться ссылкой
              </button>
            </div>
          </div>

          <!-- Форма входа по коду комнаты -->
          <div style="border-top: 1px solid var(--hyp-border, var(--border-subtle)); padding-top: 12px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: 200px;">
              <input type="text" class="storm-input" id="drawer-join-room-input" placeholder="Введите код комнаты (например, STORM-JTNY)" style="width: 100%; text-transform: uppercase; font-weight: 700; letter-spacing: 1px; padding: 7px 12px; font-size: 13px;">
            </div>
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="drawer-join-room-btn" style="white-space: nowrap; padding: 7px 16px;">
              ${_ico('key', 14)} Войти по коду
            </button>
          </div>
        </div>

        <!-- Плашка активной комнаты (если подключен) -->
        <div id="drawer-active-room-card" style="display: none; background: color-mix(in srgb, var(--accent, #00d2ff) 12%, var(--hyp-surf-2, var(--bg-tertiary))); border: 1px solid var(--accent); border-radius: 12px; padding: 12px 16px; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
          <div>
            <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: var(--accent); letter-spacing: 1px;display:inline-flex;align-items:center;gap:5px;">${_ico('dot-live', 10)} Вы в кинокомнате</div>
            <div style="font-size: 14px; font-weight: 800; color: var(--hyp-fg, var(--text-primary)); margin-top: 2px;">Код: <span id="drawer-active-room-code" style="color: var(--accent);"></span></div>
          </div>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="drawer-open-chat-btn">
              ${_ico('chat', 14)} Чат комнаты
            </button>
            <button type="button" class="storm-btn storm-btn-danger storm-btn-sm" id="drawer-leave-room-btn">
              ✕ Выйти
            </button>
          </div>
        </div>
      </div>
    `;

    const roomBtn = body.querySelector('#drawer-create-room-btn');
    const joinInput = body.querySelector('#drawer-join-room-input');
    const joinBtn = body.querySelector('#drawer-join-room-btn');
    const shareBtn = body.querySelector('#drawer-share-media-btn');
    const activeCard = body.querySelector('#drawer-active-room-card');
    const activeCodeEl = body.querySelector('#drawer-active-room-code');
    const openChatBtn = body.querySelector('#drawer-open-chat-btn');
    const leaveBtn = body.querySelector('#drawer-leave-room-btn');

    const updateActiveRoomDisplay = () => {
      const room = getActiveRoom();
      if (room && activeCard && activeCodeEl) {
        activeCard.style.display = 'flex';
        activeCodeEl.textContent = room.code;
      } else if (activeCard) {
        activeCard.style.display = 'none';
      }
      syncWatchRoomQuickBtnState();
    };

    updateActiveRoomDisplay();

    if (roomBtn) {
      roomBtn.onclick = async () => {
        const code = await createWatchRoom(currentMedia);
        if (code) {
          showToast(`Кинокомната создана! Код: ${code}`, 'success');
          updateActiveRoomDisplay();
        }
      };
    }

    const doJoin = () => {
      const code = (joinInput?.value || '').trim().toUpperCase();
      if (!code) {
        showToast('Введите код комнаты', 'warning');
        return;
      }
      joinWatchRoom(code, currentMedia);
      setTimeout(updateActiveRoomDisplay, 600);
    };

    if (joinBtn) joinBtn.onclick = doJoin;
    if (joinInput) {
      joinInput.onkeydown = (e) => {
        if (e.key === 'Enter') doJoin();
      };
    }

    if (openChatBtn) {
      openChatBtn.onclick = () => {
        if (typeof openOrFocusWatchRoomPanel === 'function') {
          openOrFocusWatchRoomPanel();
        }
        activeStudioDrawerApi?.closeDrawer?.();
      };
    }

    if (leaveBtn) {
      leaveBtn.onclick = () => {
        leaveWatchRoom();
        updateActiveRoomDisplay();
      };
    }

    if (shareBtn) {
      shareBtn.onclick = () => copyMediaShareLink();
    }
  });
}

function openTorrServerStudioDrawer() {
  if (!activeStudioDrawerApi) {
    renderPlayerUtilityButtons();
  }
  if (!activeStudioDrawerApi || typeof activeStudioDrawerApi.openDrawerTab !== 'function') return;
  activeStudioDrawerApi.openDrawerTab('torrserver', 'torrserver', 'TorrServer - скоростной торрент-стриминг', (body) => {
    renderTorrServerSettings(body);
  });
}

function renderPlayerUtilityButtons() {
  const container = document.getElementById('player-utility-actions');
  if (!container) return;

  container.innerHTML = `
    <div class="player-studio-dock">
      <div class="player-studio-sections">
        <!-- 1. Студия звука и видео -->
        <div class="player-studio-section">
          <div class="player-studio-section-label">Студия звука и видео</div>
          <div class="player-studio-btn-grid">
            <button type="button" class="studio-tab-btn" id="studio-tab-video" title="Профессиональные настройки изображения (HDR10, Dolby Vision, FSR CAS, 21:9 Cinemascope)">
              <span class="studio-tab-icon">${getStudioDockIconSvg('video', 16)}</span>
              <span class="studio-tab-text">Pro Видео</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-audio" title="Профессиональная студия звука (Dolby Atmos 3D, 10-Band EQ, AI Voice)">
              <span class="studio-tab-icon">${getStudioDockIconSvg('audio', 16)}</span>
              <span class="studio-tab-text">Pro Звук</span>
            </button>
            <button type="button" class="studio-tab-btn ${ambilightEnabled ? 'active-glow' : ''}" id="studio-tab-ambilight" title="Динамическая фоновая подсветка Ambilight и настройки">
              <span class="studio-tab-icon">${getStudioDockIconSvg('ambilight', 16)}</span>
              <span class="studio-tab-text">Ambilight</span>
            </button>
            <button type="button" class="studio-tab-btn ${nightAudioModeEnabled ? 'active' : ''}" id="toggle-night-audio-btn" title="Ночной режим звука (компрессор динамического диапазона)">
              <span class="studio-tab-icon">${getStudioDockIconSvg('night-audio', 16)}</span>
              <span class="studio-tab-text">Ночной звук</span>
              <span class="studio-tab-badge night-audio-badge" style="font-size: 10px; font-weight: 800; padding: 1px 5px; border-radius: 4px; margin-left: 4px; background: var(--hyp-surf-2, rgba(0,0,0,0.35)); color: ${nightAudioModeEnabled ? 'var(--storm-accent-green, #10b981)' : 'var(--text-muted)'};">${nightAudioModeEnabled ? 'ВКЛ' : 'ВЫКЛ'}</span>
            </button>
          </div>
        </div>

        <!-- 2. Сервисы и инструменты -->
        <div class="player-studio-section">
          <div class="player-studio-section-label">Сервисы и просмотр</div>
          <div class="player-studio-btn-grid">
            <button type="button" class="studio-tab-btn" id="studio-tab-subtitles" title="Внешние дорожки и пользовательские субтитры">
              <span class="studio-tab-icon">${getStudioDockIconSvg('subtitles', 16)}</span>
              <span class="studio-tab-text">Субтитры</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-cleanview" title="STORM CleanView: автоматический пропуск рекламы и вырезание водяных знаков">
              <span class="studio-tab-icon">${getStudioDockIconSvg('cleanview', 16)}</span>
              <span class="studio-tab-text">CleanView</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-franchise" title="Хронология франшизы, сиквелы, приквелы и связанные фильмы">
              <span class="studio-tab-icon">${getStudioDockIconSvg('franchise', 16)}</span>
              <span class="studio-tab-text">Франшиза</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-xray" title="STORM X-Ray 2.0: распознавание актеров в кадре, саундтрека сцены и интересных фактов">
              <span class="studio-tab-icon">${getStudioDockIconSvg('xray', 16)}</span>
              <span class="studio-tab-text">X-Ray Сцены</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-bookmarks" title="Метки любимых сцен с таймкодами и сохранение стоп-кадра">
              <span class="studio-tab-icon">${getStudioDockIconSvg('bookmarks', 16)}</span>
              <span class="studio-tab-text">Метки сцен</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-cast-tv" title="Беспроводная трансляция на Smart TV (Chromecast, AirPlay, DLNA и STORM TV Bridge)">
              <span class="studio-tab-icon">${getStudioDockIconSvg('cast-tv', 16)}</span>
              <span class="studio-tab-text">На ТВ (Cast)</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-airing" title="Умная лента новых серий и вышедших озвучек ваших сериалов">
              <span class="studio-tab-icon">${getStudioDockIconSvg('airing', 16)}</span>
              <span class="studio-tab-text">Новые серии</span>
            </button>
            <button type="button" class="studio-tab-btn" id="studio-tab-offline-save" data-storm-tooltip="Сохранить фильм или сериал в офлайн-медиатеку" aria-label="Сохранить офлайн">
              <span class="studio-tab-icon">${getStudioDockIconSvg('offline', 16)}</span>
              <span class="studio-tab-text">Сохранить офлайн</span>
            </button>
          </div>
        </div>

        <!-- 3. Панель автоматизации и режимов воспроизведения -->
        <div class="player-automation-card">
          <div class="player-automation-header">
            <span class="player-automation-badge">Режимы потока и автоматизация</span>
            <span class="player-automation-hint">Умное управление воспроизведением</span>
          </div>
          <div class="player-automation-grid">
            <label class="automation-toggle-chip ${forceDirectStream ? 'is-checked' : ''}" title="Прямой поток без транскодирования через промежуточный прокси">
              <input type="checkbox" id="toggle-direct-stream" ${forceDirectStream ? 'checked' : ''}>
              <span class="automation-chip-icon">${getStudioDockIconSvg('direct-stream', 16)}</span>
              <div class="automation-chip-text">
                <span class="automation-chip-title">Прямой поток</span>
                <span class="automation-chip-sub">Максимальная скорость</span>
              </div>
            </label>

            <label class="automation-toggle-chip ${vpnBypassEnabled ? 'is-checked' : ''}" title="Обход ограничений зарубежного VPN через защищенный российский сервер STORM">
              <input type="checkbox" id="toggle-vpn-bypass" ${vpnBypassEnabled ? 'checked' : ''}>
              <span class="automation-chip-icon">${getStudioDockIconSvg('vpn-bypass', 16)}</span>
              <div class="automation-chip-text">
                <span class="automation-chip-title">Обход VPN</span>
                <span class="automation-chip-sub">Защищенный шлюз</span>
              </div>
            </label>

            <label class="automation-toggle-chip ${adblockEnabled ? 'is-checked' : ''}" title="STORM AdBlock Engine: блокировка VAST видеорекламы, прероллов, баннеров и казино">
              <input type="checkbox" id="toggle-adblock" ${adblockEnabled ? 'checked' : ''}>
              <span class="automation-chip-icon">${getStudioDockIconSvg('adblock', 16)}</span>
              <div class="automation-chip-text">
                <span class="automation-chip-title">Блокировка рекламы</span>
                <span class="automation-chip-sub" id="adblock-chip-sub">${adblockEnabled ? 'Активна (Zero Ads)' : 'Выключена'}</span>
              </div>
            </label>
          </div>
        </div>
      </div>

    </div>
  `;

  // Всплывающее модальное окно студии (Studio Floating Modal Dialog)
  const cinemaModal = document.getElementById('cinema-modal');
  const targetParent = cinemaModal || document.body;

  let backdrop = document.getElementById('player-studio-modal-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'player-studio-modal-backdrop';
    backdrop.className = 'player-studio-modal-backdrop';
    backdrop.style.display = 'none';
    backdrop.innerHTML = `
      <div class="player-studio-modal-dialog" id="player-studio-drawer">
        <div class="studio-drawer-header">
          <div class="studio-drawer-title">
            <span id="studio-drawer-icon">${getStudioDockIconSvg('video', 16)}</span>
            <span id="studio-drawer-heading">Pro Видео</span>
          </div>
          <button type="button" class="studio-drawer-close" id="studio-drawer-close" title="Закрыть окно" aria-label="Закрыть окно">${getStudioDockIconSvg('close', 16)}</button>
        </div>
        <div class="studio-drawer-body" id="studio-drawer-body"></div>
      </div>
    `;
    targetParent.appendChild(backdrop);
  } else if (targetParent && backdrop.parentElement !== targetParent) {
    targetParent.appendChild(backdrop);
  }

  const drawerBody = backdrop.querySelector('#studio-drawer-body');
  const drawerIcon = backdrop.querySelector('#studio-drawer-icon');
  const drawerHeading = backdrop.querySelector('#studio-drawer-heading');
  const drawerClose = backdrop.querySelector('#studio-drawer-close');
  if (drawerClose) {
    drawerClose.innerHTML = getStudioDockIconSvg('close', 16);
  }
  const tabButtons = container.querySelectorAll('.studio-tab-btn');

  let activeTabName = null;

  const closeDrawer = () => {
    if (backdrop) backdrop.style.display = 'none';
    if (drawerBody) drawerBody.style.display = 'block';
    activeTabName = null;
    tabButtons.forEach(btn => btn.classList.remove('active'));
  };

  if (drawerClose) drawerClose.onclick = closeDrawer;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeDrawer();
  };

  if (!backdrop._hasEscapeListener) {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop && backdrop.style.display !== 'none') {
        e.stopImmediatePropagation();
        closeDrawer();
      }
    }, true);
    backdrop._hasEscapeListener = true;
  }

  const openDrawerTab = (tabName, iconKey, heading, renderFn) => {
    const curCinemaModal = document.getElementById('cinema-modal');
    if (curCinemaModal && backdrop.parentElement !== curCinemaModal) {
      curCinemaModal.appendChild(backdrop);
    }

    if (activeTabName === tabName && backdrop.style.display !== 'none') {
      closeDrawer();
      return;
    }

    activeTabName = tabName;
    tabButtons.forEach(btn => btn.classList.toggle('active', btn.id === `studio-tab-${tabName}`));

    if (drawerIcon) {
      drawerIcon.innerHTML = getStudioDockIconSvg(iconKey, 16);
    }
    if (drawerHeading) drawerHeading.textContent = heading;

    backdrop.style.display = 'flex';
    if (drawerBody) {
      drawerBody.style.display = 'block';
      drawerBody.innerHTML = '';
      renderFn(drawerBody);
      drawerBody.scrollTop = 0;
    }
  };

  activeStudioDrawerApi = { openDrawerTab, closeDrawer };

  // 1. Pro Видео
  const tabVideo = container.querySelector('#studio-tab-video');
  if (tabVideo) {
    tabVideo.onclick = () => {
      openDrawerTab('video', 'video', 'Pro Видео (HDR10, Dolby Vision, FSR CAS, 21:9 Cinemascope)', (body) => {
        renderProVideoPanel(body);
      });
    };
  }

  // 2. Pro Звук
  const tabAudio = container.querySelector('#studio-tab-audio');
  if (tabAudio) {
    tabAudio.onclick = () => {
      openDrawerTab('audio', 'audio', 'Pro Звук (Dolby Atmos 3D, DTS:X, 10-Band EQ, AI Voice)', (body) => {
        renderProAudioPanel(body);
      });
    };
  }

  // 3. Ambilight (P1-802: без дублирующей кнопки и с рабочими Save/Cancel)
  const tabAmbilight = container.querySelector('#studio-tab-ambilight');
  if (tabAmbilight) {
    tabAmbilight.onclick = () => {
      openDrawerTab('ambilight', 'ambilight', 'Подсветка Ambilight и настройки палитры', (body) => {
        renderAmbilightSettings(body, { inDrawer: true, onClose: closeDrawer });
      });
    };
  }

  // 5. Субтитры и внешние дорожки
  const tabSubtitles = container.querySelector('#studio-tab-subtitles');
  if (tabSubtitles) {
    tabSubtitles.onclick = () => {
      openDrawerTab('subtitles', 'subtitles', 'Внешние дорожки, сдвиг тайминга и субтитры', (body) => {
        renderSubtitlesControls(body);
      });
    };
  }

  // 7. STORM CleanView & AdShield
  const tabCleanView = container.querySelector('#studio-tab-cleanview');
  if (tabCleanView) {
    tabCleanView.onclick = () => {
      toggleCleanViewModal();
    };
  }

  // 8b. Интерактивный X-Ray 2.0 (Актеры в кадре, Саундтрек, Факты)
  const tabXray = container.querySelector('#studio-tab-xray');
  if (tabXray) {
    tabXray.onclick = () => {
      openDrawerTab('xray', 'xray', `STORM X-Ray 2.0: ${cleanVideoTitle(currentMedia?.title || '')}`, (body) => {
        renderDrawerXRayView(body, () => closeDrawer());
      });
    };
  }

  // 8c. Покадровые закладки любимых сцен и стоп-кадр (Scene Bookmarks & Frame Clipper)
  const tabBookmarks = container.querySelector('#studio-tab-bookmarks');
  if (tabBookmarks) {
    tabBookmarks.onclick = () => {
      openDrawerTab('bookmarks', 'bookmarks', 'Метки любимых сцен и стоп-кадр', (body) => {
        renderSceneBookmarksDrawer(body, () => closeDrawer());
      });
    };
  }

  // 8d. Беспроводная трансляция на Smart TV (Cast / DLNA / AirPlay)
  const tabCastTv = container.querySelector('#studio-tab-cast-tv');
  if (tabCastTv) {
    tabCastTv.onclick = () => {
      openDrawerTab('cast-tv', 'cast-tv', 'Трансляция на Smart TV (Chromecast / AirPlay / DLNA)', (body) => {
        renderSmartTvCastDrawer(body);
      });
    };
  }

  // 8e. Умная лента новых серий и озвучек (My Airing Tracker)
  const tabAiring = container.querySelector('#studio-tab-airing');
  if (tabAiring) {
    tabAiring.onclick = () => {
      openDrawerTab('airing', 'airing', 'Новые серии и озвучки ваших сериалов', (body) => {
        renderAiringTrackerDrawer(body, () => closeDrawer());
      });
    };
  }

  // 8f. Сохранить в офлайн-медиатеку (IndexedDB PWA Cache)
  const tabOfflineSave = container.querySelector('#studio-tab-offline-save');
  if (tabOfflineSave) {
    tabOfflineSave.onclick = async () => {
      if (!currentMedia) return;
      tabOfflineSave.disabled = true;
      try {
        const ok = await saveMediaForOffline(currentMedia);
        if (ok) {
          tabOfflineSave.classList.add('active');
          window.dispatchEvent(new CustomEvent('storm:offline-updated', { detail: { mediaId: currentMedia.id } }));
        }
      } finally {
        tabOfflineSave.disabled = false;
      }
    };
  }

  // 9. Хронология франшизы и связанные части
  const tabFranchise = container.querySelector('#studio-tab-franchise');
  if (tabFranchise) {
    tabFranchise.onclick = () => {
      openDrawerTab('franchise', 'franchise', `Хронология франшизы: ${currentMedia?.title || ''}`, async (body) => {
        body.innerHTML = `<div style="padding: 24px; display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--text-muted);">${_ico('hourglass', 15)} <span>Построение хронологического графа франшизы...</span></div>`;
        try {
          const qTitle = encodeURIComponent(currentMedia?.title || '');
          const res = await fetch(`/api/media/franchise?title=${qTitle}`);
          const data = await res.json();
          const items = Array.isArray(data?.items) ? data.items : [];
          if (items.length === 0) {
            body.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-muted);">Для «${escapeHtml(currentMedia?.title || '')}» дополнительных частей франшизы не найдено.</div>`;
            return;
          }
          body.innerHTML = `
            <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 12px;">
              Все части и связанные релизы вселенной <strong>«${escapeHtml(data.franchise || currentMedia?.title || '')}»</strong> в хронологическом порядке:
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px;">
              ${items.map((it, idx) => {
                const pUrl = it.poster ? (it.poster.startsWith('/api/media/image-proxy') ? it.poster : `/api/media/image-proxy?url=${encodeURIComponent(it.poster)}&title=${encodeURIComponent(it.title || '')}`) : `/api/media/image-proxy?title=${encodeURIComponent(it.title || '')}`;
                const isCur = String(it.title || '').toLowerCase() === String(currentMedia?.title || '').toLowerCase();
                const itQ = formatPlayerQualityState({ media: it });
                const ratingStr = it.rating ? `<span style="display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${escapeHtml(String(it.rating))}</span>` : '';
                const metaLine = [ratingStr, itQ.label ? escapeHtml(itQ.label) : ''].filter(Boolean).join(' - ');
                return `
                  <div class="storm-card franchise-item-card" data-idx="${idx}" style="display: flex; gap: 10px; padding: 10px; border-radius: 10px; cursor: pointer; border: 1px solid ${isCur ? 'var(--accent)' : 'var(--hyp-border, var(--border-subtle))'}; background: ${isCur ? 'color-mix(in srgb, var(--accent, #00d2ff) 12%, var(--hyp-surf-2, var(--bg-tertiary)))' : 'var(--hyp-surf-2, var(--bg-tertiary))'};">
                    <img src="${pUrl}" alt="${escapeHtml(it.title)}" style="width: 54px; height: 78px; object-fit: cover; border-radius: 6px; flex-shrink: 0;" onerror="this.src='assets/favicon.svg'">
                    <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between;">
                      <div>
                        <div style="font-size: 10px; color: var(--accent); font-weight: 800;">Часть #${idx + 1}${it.year ? ` - ${escapeHtml(String(it.year))}` : ''}</div>
                        <div style="font-size: 13px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</div>
                        ${metaLine ? `<div style="font-size: 11px; color: var(--text-muted);">${metaLine}</div>` : ''}
                      </div>
                      <span style="font-size: 11px; color: ${isCur ? '#10b981' : 'var(--accent)'}; font-weight: 700;">${isCur ? '● Сейчас открыто' : '▶ Переключить'}</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `;
          body.querySelectorAll('.franchise-item-card').forEach(card => {
            card.onclick = () => {
              const picked = items[parseInt(card.dataset.idx, 10)];
              if (picked) {
                closeDrawer();
                openPlayerModal(picked);
              }
            };
          });
        } catch (err) {
          body.innerHTML = `<div style="padding: 20px; text-align: center; color: var(--color-red);">Не удалось загрузить хронологию: ${escapeHtml(err.message)}</div>`;
        }
      });
    };
  }

  // Быстрые кнопки панели справа
  const nightAudioBtn = container.querySelector('#toggle-night-audio-btn');
  if (nightAudioBtn) {
    nightAudioBtn.onclick = () => toggleNightModeAudio();
  }

  const syncAutomationChipsState = () => {
    directStreamToggle?.closest('.automation-toggle-chip')?.classList.toggle('is-checked', Boolean(directStreamToggle.checked));
    vpnBypassToggle?.closest('.automation-toggle-chip')?.classList.toggle('is-checked', Boolean(vpnBypassToggle.checked));
    adblockToggle?.closest('.automation-toggle-chip')?.classList.toggle('is-checked', Boolean(adblockToggle.checked));
  };

  const directStreamToggle = container.querySelector('#toggle-direct-stream');
  const vpnBypassToggle = container.querySelector('#toggle-vpn-bypass');
  const adblockToggle = container.querySelector('#toggle-adblock');

  if (directStreamToggle) {
    directStreamToggle.onchange = (e) => {
      setForceDirectStream(e.target.checked);
      syncAutomationChipsState();
    };
  }

  if (vpnBypassToggle) {
    vpnBypassToggle.onchange = (e) => {
      vpnBypassEnabled = Boolean(e.target.checked);
      try {
        localStorage.setItem('storm_vpn_bypass', vpnBypassEnabled ? 'true' : 'false');
      } catch (_) { /* storm-monolith handled */ void _; }
      let disabledDirectNotice = false;
      if (vpnBypassEnabled && isForceDirectStream()) {
        forceDirectStream = false;
        try {
          localStorage.setItem('storm_force_direct_stream', 'false');
        } catch (_) { /* storm-monolith handled */ void _; }
        if (directStreamToggle && directStreamToggle.checked) {
          directStreamToggle.checked = false;
        }
        disabledDirectNotice = true;
      }
      syncAutomationChipsState();
      showToast(
        vpnBypassEnabled
          ? (disabledDirectNotice ? 'Обход VPN включен (Прямой поток отключен - режимы взаимоисключающие)' : 'Обход VPN: Включен')
          : 'Обход VPN: Выключен',
        'info'
      );
      if (currentActivePlayer) {
        selectPlayer(currentActivePlayer);
      }
    };
  }

  if (adblockToggle) {
    adblockToggle.onchange = (e) => {
      setAdblockEnabled(e.target.checked, { reload: false });
      syncAutomationChipsState();
      showToast(`Блокировка рекламы: ${adblockEnabled ? 'Включена' : 'Выключена'}`, 'info');
      if (currentActivePlayer) {
        selectPlayer(currentActivePlayer);
      }
    };
  }
  syncAutomationChipsState();
}

// ==========================================================================
// НЕВИДИМЫЙ СЧЕТЧИК И ДИНАМИЧЕСКИЙ ТРЕКЕР ПРОСМОТРА СЕРИЙ (>= 50%)
// Серия отмечается просмотренной ТОЛЬКО при достижении как минимум 50% хронометража.
// Статус серии и сериала динамически обновляется на лету во всех компонентах DOM.
// ==========================================================================
let episodeWatchTrackerInterval = null;
let activeTrackingMediaId = null;
let activeTrackingSeason = 1;
let activeTrackingEpisode = 1;
let activeTrackingWatchedSeconds = 0;
let activeRealWatchedSeconds = 0;
let activeTrackingDurationSeconds = 1440;
let activeTrackingHasReached50 = false;
let activeTrackingStorageKey = '';
let activeRealStorageKey = '';
let iframePlaybackState = 'unknown'; // 'playing' | 'paused' | 'error' | 'unknown'
let lastIframeProgressTime = -1;
let lastIframeProgressAt = 0;

export function sendPlaybackHeartbeat(isEnd = false) {
  try {
    const token = localStorage.getItem('storm_token') || sessionStorage.getItem('storm_token');
    if (!token || token.startsWith('offline_') || token.startsWith('guest_')) return;
    const media = currentMedia;
    if (!media || !media.title) return;

    const isSeries = checkIfMediaIsSeries(media);
    const mType = media.media_type || (isSeries ? 'series' : 'movie');
    const isMovie = mType === 'movie' || mType === 'cartoon' || mType === 'anime-movie';
    const dur = activeTrackingDurationSeconds > 0 ? activeTrackingDurationSeconds : (isMovie ? 5400 : 2700);
    const curTime = activeTrackingWatchedSeconds || 0;
    const pct = dur > 0 ? Math.min(100, Math.round((curTime / dur) * 100)) : 0;

    const payload = {
      media_id: media.id || activeTrackingMediaId,
      source: media.source || 'player',
      title: media.title,
      poster_url: media.poster || media.poster_url || '',
      media_type: isMovie ? (media.media_type || 'movie') : (media.media_type || 'series'),
      season: isMovie ? null : activeTrackingSeason,
      episode: isMovie ? null : activeTrackingEpisode,
      time_seconds: curTime,
      real_watched_seconds: activeRealWatchedSeconds,
      duration_seconds: dur,
      progress_percent: pct,
      is_playing: !isEnd
    };

    fetch('/api/telemetry/heartbeat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    }).catch(() => {});
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function stopInvisibleEpisodeWatchTracker() {
  if (episodeWatchTrackerInterval) {
    clearInterval(episodeWatchTrackerInterval);
    episodeWatchTrackerInterval = null;
    if (isWatchHistoryEnabled() && activeTrackingStorageKey && activeRealWatchedSeconds > 0) {
      try {
        localStorage.setItem(activeTrackingStorageKey, String(activeTrackingWatchedSeconds));
        if (activeRealStorageKey) {
          localStorage.setItem(activeRealStorageKey, String(activeRealWatchedSeconds));
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    sendPlaybackHeartbeat(true);
  }
}

export function parseDurationStringToSeconds(str) {
  if (!str) return 0;
  if (typeof str === 'number') return str > 300 ? Math.round(str) : Math.round(str * 60);
  const s = String(str).toLowerCase().trim();
  if (s.includes(':')) {
    const parts = s.split(':').map(Number);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
  }
  let total = 0;
  const hMatch = s.match(/(\d+)\s*(?:ч|h|час)/);
  if (hMatch) total += parseInt(hMatch[1], 10) * 3600;
  const mMatch = s.match(/(\d+)\s*(?:м|m|мин)/);
  if (mMatch) total += parseInt(mMatch[1], 10) * 60;
  const sMatch = s.match(/(\d+)\s*(?:с|s|сек)/);
  if (sMatch) total += parseInt(sMatch[1], 10);
  if (total > 0) return total;
  const num = parseInt(s, 10);
  if (!isNaN(num) && num > 0) {
    return num <= 300 ? num * 60 : num;
  }
  return 0;
}

export function startInvisibleEpisodeWatchTracker(media, seasonNum = 1, episodeNum = 1) {
  if (!media || !media.id) return;
  stopInvisibleEpisodeWatchTracker();

  activeTrackingMediaId = String(media.id);
  activeTrackingSeason = Number(seasonNum) || 1;
  activeTrackingEpisode = Number(episodeNum) || 1;
  activeTrackingStorageKey = `storm_ep_watchtime_${activeTrackingMediaId}_s${activeTrackingSeason}_e${activeTrackingEpisode}`;
  activeRealStorageKey = `storm_real_watchtime_${activeTrackingMediaId}_s${activeTrackingSeason}_e${activeTrackingEpisode}`;
  iframePlaybackState = 'unknown';
  lastIframeProgressTime = -1;
  const isTrackingSeries = checkIfMediaIsSeries(media);

  // Проверяем, не была ли серия УЖЕ отмечена просмотренной ранее
  const watchedSet = getWatchedEpisodes(activeTrackingMediaId, activeTrackingSeason);
  activeTrackingHasReached50 = watchedSet.has(activeTrackingEpisode);

  // Считываем сохраненное время просмотра этой серии (если пользователь уже смотрел часть)
  try {
    activeTrackingWatchedSeconds = parseInt(localStorage.getItem(activeTrackingStorageKey) || '0', 10);
    if (isNaN(activeTrackingWatchedSeconds) || activeTrackingWatchedSeconds < 0) {
      activeTrackingWatchedSeconds = 0;
    }
    const savedRealScoped = parseInt(localStorage.getItem(activeRealStorageKey) || '0', 10);
    const savedRealLegacy = !isTrackingSeries
      ? parseInt(localStorage.getItem(`storm_real_watchtime_${activeTrackingMediaId}`) || '0', 10)
      : 0;
    const serverProgress = media?.user_watch_progress;
    const serverMatchesEp = !isTrackingSeries || (
      Number(serverProgress?.season || 1) === activeTrackingSeason &&
      Number(serverProgress?.episode || 1) === activeTrackingEpisode
    );
    const serverReal = serverMatchesEp ? Number(serverProgress?.real_watched_seconds || 0) : 0;
    activeRealWatchedSeconds = Math.max(
      0,
      isNaN(savedRealScoped) ? 0 : savedRealScoped,
      isNaN(savedRealLegacy) ? 0 : savedRealLegacy,
      isNaN(serverReal) ? 0 : serverReal
    );
  } catch (_) {
    activeTrackingWatchedSeconds = 0;
    activeRealWatchedSeconds = 0;
  }

  // Определение хронометража серии (в секундах)
  let resolvedDuration = 0;

  // 1. Из нативного видеоэлемента
  const video = document.querySelector('#cinema-player-wrapper video, .cinema-video-element');
  if (video && video.duration && !isNaN(video.duration) && isFinite(video.duration) && video.duration > 30) {
    resolvedDuration = Math.round(video.duration);
  }

  // 2. Из перечня серий текущего сезона (ep.duration)
  if (!resolvedDuration && Array.isArray(currentEpisodes) && currentEpisodes.length > 0) {
    const epObj = currentEpisodes.find(e => (Number(e.episode || e.episode_number) === activeTrackingEpisode));
    if (epObj?.duration) {
      resolvedDuration = parseDurationStringToSeconds(epObj.duration);
    }
  }

  // 3. Из данных медиа или быстрого бара
  if (!resolvedDuration && media.duration) {
    resolvedDuration = parseDurationStringToSeconds(media.duration);
  }

  // 4. Умный дефолт по типу медиа:
  // Аниме: 24 минуты (1440 сек, 50% = 12 мин)
  // Сериал: 45 минут (2700 сек, 50% = 22.5 мин)
  // Фильм: 90 минут (5400 сек, 50% = 45 мин)
  if (!resolvedDuration || resolvedDuration <= 30) {
    const mType = media.media_type || '';
    const genres = (Array.isArray(media.genres) ? media.genres.join(' ') : (media.genres || '')).toLowerCase();
    if (mType.includes('anime') || genres.includes('аниме')) {
      resolvedDuration = 24 * 60; // 1440
    } else if (mType.includes('series') || media.seasons || quickBarSeriesData) {
      resolvedDuration = 45 * 60; // 2700
    } else {
      resolvedDuration = 90 * 60; // 5400
    }
  }

  activeTrackingDurationSeconds = resolvedDuration;

  // Немедленная проверка: если сохраненное время уже >= 50%, отмечаем
  check50PercentWatchCondition(activeTrackingWatchedSeconds, activeTrackingDurationSeconds);

  // Запуск невидимого ежесекундного тикера
  episodeWatchTrackerInterval = setInterval(() => {
    const modal = document.getElementById('cinema-modal');
    if (!modal || !modal.classList.contains('is-open')) {
      stopInvisibleEpisodeWatchTracker();
      return;
    }
    // Если пользователь свернул окно/вкладку - невидимый таймер на паузе
    if (document.hidden) return;

    // Нативный HTML5 видеоплеер
    if (isResumePromptPending) return;
    const currentVideo = document.querySelector('#cinema-player-wrapper video, .cinema-video-element');
    if (currentVideo) {
      if (!currentVideo.paused && !currentVideo.ended && !currentVideo.seeking) {
        if (currentVideo.duration && isFinite(currentVideo.duration) && currentVideo.duration > 30) {
          activeTrackingDurationSeconds = Math.round(currentVideo.duration);
        }
        activeRealWatchedSeconds += 1;
        activeTrackingWatchedSeconds = Math.round(currentVideo.currentTime || 0);
        check50PercentWatchCondition(activeRealWatchedSeconds, activeTrackingDurationSeconds);
      }
    } else {
      // Встраиваемый Iframe плеер (Kodik, Alloha, VideoCDN, FanFilm4K, RuTube, VK и др.)
      // Не тикаем при паузе или ошибке загрузки iframe!
      const activeIframeEl = document.querySelector('#cinema-player-wrapper iframe, .cinema-player-iframe');
      if (!activeIframeEl || activeIframeEl.dataset.loadFailed === '1' || iframePlaybackState === 'paused' || iframePlaybackState === 'error') {
        return;
      }
      activeRealWatchedSeconds += 1;
      activeTrackingWatchedSeconds += 1;
      check50PercentWatchCondition(activeRealWatchedSeconds, activeTrackingDurationSeconds);
    }

    // Телеметрия воспроизведения для панели администратора каждые 15 сек
    if (activeRealWatchedSeconds > 0 && activeRealWatchedSeconds % 15 === 0) {
      sendPlaybackHeartbeat(false);
    }

    // P1-1103: Сохраняем прогресс каждые 15 секунд (немедленный flush на pause/seeked/visibilitychange/close)
    if (activeRealWatchedSeconds > 0 && activeRealWatchedSeconds % 15 === 0 && activeTrackingStorageKey && isWatchHistoryEnabled()) {
      try {
        localStorage.setItem(activeTrackingStorageKey, String(activeTrackingWatchedSeconds));
        if (activeRealStorageKey) {
          localStorage.setItem(activeRealStorageKey, String(activeRealWatchedSeconds));
        }
      } catch (_) { /* storm-monolith handled */ void _; }
      saveMediaResumeSnapshot({
        season: activeTrackingSeason,
        episode: activeTrackingEpisode,
        time_seconds: activeTrackingWatchedSeconds,
        real_watched_seconds: activeRealWatchedSeconds,
        duration_seconds: activeTrackingDurationSeconds
      });
    }
  }, 1000);
}

function check50PercentWatchCondition(watchedSec, totalSec) {
  if (!checkIfMediaIsSeries(currentMedia)) return;
  if (activeTrackingHasReached50 || !activeTrackingMediaId) return;
  if (!totalSec || totalSec <= 0) totalSec = 1440;
  const progressRatio = watchedSec / totalSec;

  if (progressRatio >= 0.5) {
    activeTrackingHasReached50 = true;
    markEpisodeWatched(activeTrackingMediaId, activeTrackingSeason, activeTrackingEpisode, true);
    showToast(`Серия ${activeTrackingEpisode} просмотрена более чем на 50% и отмечена`, 'success');
  }
}

// Слушатель postMessage от встраиваемых плееров (Kodik, Alloha, Playerjs)
if (typeof window !== 'undefined' && !window._stormPostMessageListenerAttached) {
  window._stormPostMessageListenerAttached = true;
  window.addEventListener('message', (event) => {
    try {
      let data = event.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (_) { /* storm-monolith handled */ void _; }
      }
      if (data && typeof data === 'object') {
        const time = Number(data.time || data.currentTime || data.value?.time);
        const duration = Number(data.duration || data.value?.duration);
        if (time > 0 && duration > 30) {
          if (Math.abs(time - lastIframeProgressTime) > 0.15) {
            lastIframeProgressTime = time;
            lastIframeProgressAt = Date.now();
            iframePlaybackState = 'playing';
            if (isResumePromptPending) {
              hideResumePromptBanner();
              isResumePromptPending = false;
            }
          }
          if (activeTrackingDurationSeconds <= 0 || activeTrackingDurationSeconds === 1440 || activeTrackingDurationSeconds === 2700) {
            activeTrackingDurationSeconds = Math.round(duration);
          }
          activeTrackingWatchedSeconds = Math.round(time);
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  });
}

export function updateEpisodeDOMElements(mediaId, seasonNum, episodeNum, watched) {
  const epNum = Number(episodeNum) || 1;
  const sNum = Number(seasonNum) || 1;

  // 1. Карточка серии в основном списке серий (#series-episodes-grid)
  const gridEl = document.getElementById('series-episodes-grid');
  if (gridEl) {
    const card = gridEl.querySelector(`.series-episode-card[data-ep-num="${epNum}"]`);
    if (card) {
      card.classList.toggle('watched', watched);
      const isAct = card.classList.contains('active');
      const chip = card.querySelector('.season-status-chip, .ep-status-toggle');
      if (chip) {
        chip.className = `season-status-chip ${watched ? 'completed' : (isAct ? 'watching' : 'planned')} ep-status-toggle`;
        chip.innerHTML = watched
          ? `${_ico('check', 12)} Просмотрено`
          : (isAct ? `${_ico('play', 12)} Смотрю` : 'Не просмотрено');
      }
    }
  }

  // 2. Элемент серии в выезжающей шторке серий внутри плеера
  const inplayerItems = document.querySelectorAll(`.inplayer-ep-item[data-ep-num="${epNum}"]`);
  inplayerItems.forEach(item => {
    const isAct = item.classList.contains('active');
    item.classList.toggle('watched', watched);
    let pill = item.querySelector('.inplayer-ep-status-pill');
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'inplayer-ep-status-pill';
      item.appendChild(pill);
    }
    if (isAct) {
      pill.className = 'inplayer-ep-status-pill current';
      pill.innerHTML = `${_ico('play', 11)} Смотрю`;
    } else if (watched) {
      pill.className = 'inplayer-ep-status-pill watched';
      pill.innerHTML = _ico('check', 11);
    } else {
      pill.className = 'inplayer-ep-status-pill';
      pill.textContent = '';
    }
  });

  // 3. Выпадающие списки серий быстрой панели (QuickBar)
  renderQuickBarDropdowns();

  // 4. Вкладки сезонов (счетчик просмотренных серий "Сезон 1 (3/10)")
  renderSeasonTabs();
}

function getSeriesTitleStorageKeyForMedia(mediaId, explicitTitle = '') {
  const rawT = explicitTitle ||
    ((typeof currentMedia !== 'undefined' && currentMedia && (!mediaId || String(currentMedia.id) === String(mediaId)))
      ? (currentMedia.title || currentMedia.original_title || '')
      : '');
  if (!rawT) return '';
  if (typeof window !== 'undefined' && typeof window.__stormNormalizeSeriesTitleKey === 'function') {
    return window.__stormNormalizeSeriesTitleKey(rawT);
  }
  return String(rawT)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

function ensureCompletedSeriesEpisodesHydrated(mediaObj, seasonsOverride = null) {
  if (!mediaObj) return false;
  try {
    let bmToHydrate = mediaObj.user_bookmark || null;
    if ((!bmToHydrate || !bmToHydrate.watched_episodes_json || bmToHydrate.watched_episodes_json === '{}') && typeof window.__stormFindBookmarkForMedia === 'function') {
      const matchedBm = window.__stormFindBookmarkForMedia(mediaObj);
      if (matchedBm && matchedBm.watched_episodes_json && matchedBm.watched_episodes_json !== '{}') {
        bmToHydrate = matchedBm;
        mediaObj.user_bookmark = matchedBm;
      }
    }
    if (bmToHydrate && typeof window.__stormHydrateBookmarkEpisodes === 'function') {
      window.__stormHydrateBookmarkEpisodes(bmToHydrate);
    }

    const mediaId = String(mediaObj.id || mediaObj.media_id || '').trim();
    const mediaTitle = String(mediaObj.title || mediaObj.original_title || '').trim();
    const tKey = getSeriesTitleStorageKeyForMedia(mediaId, mediaTitle);

    // Восстанавливаем отдельные досмотренные серии из watch_history (progress >= 85%)
    if (Array.isArray(mediaObj.user_watched_history) && mediaObj.user_watched_history.length > 0) {
      const bySeason = new Map();
      for (const h of mediaObj.user_watched_history) {
        if ((Number(h.progress_percent) || 0) >= 85) {
          const sN = Number(h.season) || 1;
          const eN = Number(h.episode) || 1;
          if (!bySeason.has(sN)) bySeason.set(sN, getWatchedEpisodes(mediaId, sN, mediaTitle));
          bySeason.get(sN).add(eN);
        }
      }
      for (const [sN, setEps] of bySeason.entries()) {
        const arrJson = JSON.stringify(Array.from(setEps).sort((a, b) => a - b));
        if (mediaId) {
          localStorage.setItem(`storm_watched_eps_${mediaId}_s${sN}`, arrJson);
          if (sN === 1) localStorage.setItem(`storm_watched_eps_${mediaId}`, arrJson);
        }
        if (tKey) localStorage.setItem(`storm_watched_eps_title_${tKey}_s${sN}`, arrJson);
      }
    }

    const rawStatus = mediaObj?.user_bookmark?.status || mediaObj?.user_status || resolveMediaUserStatus(mediaObj) || '';
    const normSt = String(rawStatus).toLowerCase().trim();
    const isCompletedSeries = normSt === 'completed' || normSt === 'watched';
    if (!isCompletedSeries) return false;

    const seasonsList = Array.isArray(seasonsOverride) && seasonsOverride.length > 0
      ? seasonsOverride
      : (Array.isArray(quickBarSeriesData?.seasons) && quickBarSeriesData.seasons.length > 0
          ? quickBarSeriesData.seasons
          : (Array.isArray(mediaObj.seasons) ? mediaObj.seasons : []));

    if (!seasonsList || seasonsList.length === 0) return false;

    let didHydrate = false;
    let maxS = 1;
    let maxE = 1;
    let totalAll = 0;

    for (const s of seasonsList) {
      const sNum = Number(s.season || s.season_number) || 1;
      const epCount = Number(s.episodes_count || s.episode_count || (Array.isArray(s.episodes) ? s.episodes.length : 0)) || 0;
      if (epCount <= 0) continue;
      maxS = Math.max(maxS, sNum);
      maxE = Math.max(maxE, epCount);
      totalAll += epCount;

      const explicitSeasonSt = getSeasonExplicitStatus(mediaId, sNum, mediaTitle);
      if (explicitSeasonSt && ['watching', 'on_hold', 'dropped'].includes(explicitSeasonSt)) {
        continue;
      }

      const currentSet = getWatchedEpisodes(mediaId, sNum, mediaTitle);
      if (currentSet.size < epCount) {
        const fullEps = Array.from({ length: epCount }, (_, i) => i + 1);
        const fullJson = JSON.stringify(fullEps);
        if (mediaId) {
          localStorage.setItem(`storm_watched_eps_${mediaId}_s${sNum}`, fullJson);
          if (sNum === 1) localStorage.setItem(`storm_watched_eps_${mediaId}`, fullJson);
          localStorage.setItem(`storm_season_status_${mediaId}_s${sNum}`, 'completed');
        }
        if (tKey) {
          localStorage.setItem(`storm_watched_eps_title_${tKey}_s${sNum}`, fullJson);
          localStorage.setItem(`storm_season_status_title_${tKey}_s${sNum}`, 'completed');
        }
        didHydrate = true;
      } else {
        // Синхронизируем между ID и ключом названия, если было только в одном из них
        const fullJson = JSON.stringify(Array.from(currentSet).sort((a, b) => a - b));
        if (mediaId) {
          localStorage.setItem(`storm_watched_eps_${mediaId}_s${sNum}`, fullJson);
          localStorage.setItem(`storm_season_status_${mediaId}_s${sNum}`, 'completed');
        }
        if (tKey) {
          localStorage.setItem(`storm_watched_eps_title_${tKey}_s${sNum}`, fullJson);
          localStorage.setItem(`storm_season_status_title_${tKey}_s${sNum}`, 'completed');
        }
      }
    }

    if (didHydrate) {
      saveSeriesCompletedMeta(mediaId, {
        maxSeason: maxS,
        maxEpisode: maxE,
        totalEpisodes: totalAll,
        completedAt: Date.now()
      }, mediaTitle);
      if (typeof window.__stormSyncWatchedEpisodesToServer === 'function') {
        window.__stormSyncWatchedEpisodesToServer({ ...mediaObj, seasons: seasonsList, user_status: 'completed' }, 'completed');
      }
    }
    return didHydrate;
  } catch (err) {
    console.warn('[Player] Ошибка гидрации просмотренных серий:', err);
    return false;
  }
}

function getWatchedEpisodes(mediaId, seasonNum = 1, mediaTitle = '') {
  if (!mediaId && !mediaTitle) return new Set();
  const sNum = Number(seasonNum) || 1;
  const result = new Set();
  try {
    const candidateIds = new Set();
    if (mediaId) {
      const mIdStr = String(mediaId).trim();
      if (mIdStr) candidateIds.add(mIdStr);
      const stripped = mIdStr.replace(/^[a-z]+_(?:up_|movie_|tv_|series_)?/i, '');
      if (stripped && stripped !== mIdStr) candidateIds.add(stripped);
    }
    if (typeof currentMedia !== 'undefined' && currentMedia) {
      const curBmId = currentMedia.user_bookmark?.media_id ? String(currentMedia.user_bookmark.media_id).trim() : '';
      if (curBmId) candidateIds.add(curBmId);
      if (currentMedia.tmdb_id) {
        const cleanTmdb = String(currentMedia.tmdb_id).replace(/^tmdb_/i, '').trim();
        if (cleanTmdb) {
          candidateIds.add(`tmdb_${cleanTmdb}`);
          candidateIds.add(cleanTmdb);
        }
      }
    }
    for (const cid of candidateIds) {
      let raw = localStorage.getItem(`storm_watched_eps_${cid}_s${sNum}`);
      if (!raw && sNum === 1) {
        raw = localStorage.getItem(`storm_watched_eps_${cid}`);
      }
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) arr.map(Number).filter(n => Number.isFinite(n) && n > 0).forEach(n => result.add(n));
      }
    }
    const candidateTitleKeys = new Set();
    const tKey = getSeriesTitleStorageKeyForMedia(mediaId, mediaTitle);
    if (tKey) candidateTitleKeys.add(tKey);
    if (typeof currentMedia !== 'undefined' && currentMedia && currentMedia.original_title) {
      const origKey = getSeriesTitleStorageKeyForMedia(mediaId, currentMedia.original_title);
      if (origKey) candidateTitleKeys.add(origKey);
    }
    for (const tk of candidateTitleKeys) {
      const rawByTitle = localStorage.getItem(`storm_watched_eps_title_${tk}_s${sNum}`);
      if (rawByTitle) {
        const arr = JSON.parse(rawByTitle);
        if (Array.isArray(arr)) arr.map(Number).filter(n => Number.isFinite(n) && n > 0).forEach(n => result.add(n));
      }
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  return result;
}

function markEpisodeWatched(mediaId, seasonOrEp, maybeEpisode, maybeWatched) {
  if (!mediaId) return;
  let seasonNum = 1;
  let episodeNum = 1;
  let watched = true;

  if (maybeEpisode !== undefined) {
    seasonNum = (seasonOrEp !== undefined && !isNaN(Number(seasonOrEp))) ? Number(seasonOrEp) : 1;
    episodeNum = (maybeEpisode !== undefined && !isNaN(Number(maybeEpisode))) ? Number(maybeEpisode) : 1;
    if (maybeWatched !== undefined) watched = Boolean(maybeWatched);
  } else {
    episodeNum = (seasonOrEp !== undefined && !isNaN(Number(seasonOrEp))) ? Number(seasonOrEp) : 1;
  }

  try {
    const sKey = `storm_watched_eps_${mediaId}_s${seasonNum}`;
    const tKey = getSeriesTitleStorageKeyForMedia(mediaId);
    const watchedSet = getWatchedEpisodes(mediaId, seasonNum);
    if (watched) {
      watchedSet.add(episodeNum);
    } else {
      watchedSet.delete(episodeNum);
      if (getSeasonExplicitStatus(mediaId, seasonNum) === 'completed') {
        setSeasonExplicitStatus(mediaId, seasonNum, watchedSet.size > 0 ? 'watching' : 'planned');
      }
    }
    const arr = Array.from(watchedSet).sort((a, b) => a - b);
    const jsonStr = JSON.stringify(arr);
    localStorage.setItem(sKey, jsonStr);
    if (seasonNum === 1) {
      localStorage.setItem(`storm_watched_eps_${mediaId}`, jsonStr);
    }
    if (tKey) {
      localStorage.setItem(`storm_watched_eps_title_${tKey}_s${seasonNum}`, jsonStr);
    }
    if (typeof window !== 'undefined') {
      const tsMap = (window.__STORM_WATCHED_EP_LOCAL_TS__ = window.__STORM_WATCHED_EP_LOCAL_TS__ || {});
      const editNow = Date.now();
      tsMap[String(mediaId)] = editNow;
      if (tKey) tsMap[tKey] = editNow;
      if (typeof currentMedia !== 'undefined' && currentMedia) {
        const bmId = currentMedia.user_bookmark?.media_id ? String(currentMedia.user_bookmark.media_id).trim() : '';
        const tmdbKey = currentMedia.tmdb_id ? `tmdb_${String(currentMedia.tmdb_id).replace(/^tmdb_/i, '')}` : '';
        for (const aliasId of [bmId, tmdbKey]) {
          if (aliasId && aliasId !== String(mediaId)) {
            localStorage.setItem(`storm_watched_eps_${aliasId}_s${seasonNum}`, jsonStr);
            if (seasonNum === 1) localStorage.setItem(`storm_watched_eps_${aliasId}`, jsonStr);
            tsMap[aliasId] = editNow;
          }
        }
        if (currentMedia.user_bookmark && typeof currentMedia.user_bookmark === 'object') {
          let bmParsed = {};
          try {
            bmParsed = typeof currentMedia.user_bookmark.watched_episodes_json === 'string'
              ? JSON.parse(currentMedia.user_bookmark.watched_episodes_json || '{}')
              : (currentMedia.user_bookmark.watched_episodes_json || {});
          } catch (_) { bmParsed = {}; }
          if (!bmParsed || typeof bmParsed !== 'object') bmParsed = {};
          bmParsed.seasons = { ...(bmParsed.seasons || {}), [String(seasonNum)]: arr };
          bmParsed.updated_at = editNow;
          currentMedia.user_bookmark.watched_episodes_json = JSON.stringify(bmParsed);
        }
      }
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

  // МГНОВЕННО обновляем DOM элементов серии, вкладок и быстрой панели без перезагрузки страницы
  updateEpisodeDOMElements(mediaId, seasonNum, episodeNum, watched);

  evaluateAndSyncOverallSeriesStatus(mediaId);
  if (typeof currentMedia !== 'undefined' && currentMedia && String(currentMedia.id) === String(mediaId)) {
    const updatedResume = resolveMediaResumeState(currentMedia, currentMedia);
    if (!updatedResume) {
      activeResumePromptState = null;
      isResumePromptPending = false;
      hideResumePromptBanner();
    }
  }
}

function evaluateAndSyncOverallSeriesStatus(mediaId) {
  if (!mediaId) return;
  try {
    const currentM = (typeof currentMedia !== 'undefined' && currentMedia && String(currentMedia.id) === String(mediaId)) ? currentMedia : null;
    const cleanTitle = currentM?.title || '';
    const normTitle = cleanTitle.toLowerCase().replace(/\s*[\(\[]?\s*(?:4[kк]|uhd|сериал|фильм|\d+\s*сезон).*?[\)\]]?/gi, ' ').trim();

    let totalWatchedAcrossAll = 0;
    let highestWatchedSeason = 1;
    let highestWatchedEp = 0;

    for (let s = 1; s <= 30; s++) {
      const setS = getWatchedEpisodes(mediaId, s, cleanTitle);
      if (setS.size > 0) {
        totalWatchedAcrossAll += setS.size;
        highestWatchedSeason = Math.max(highestWatchedSeason, s);
        highestWatchedEp = Math.max(highestWatchedEp, ...Array.from(setS));
      }
    }

    let totalExpectedEpisodes = 0;
    const seasonsRef = (typeof quickBarSeriesData !== 'undefined' && quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0)
      ? quickBarSeriesData.seasons
      : (currentM && Array.isArray(currentM.seasons) ? currentM.seasons : []);
    if (seasonsRef.length > 0) {
      seasonsRef.forEach(s => {
        const cnt = Number(s.episode_count || s.episodes_count || (Array.isArray(s.episodes) ? s.episodes.length : 0)) || 0;
        totalExpectedEpisodes += cnt;
      });
    } else if (currentM && Number(currentM.total_episodes) > 0) {
      totalExpectedEpisodes = Number(currentM.total_episodes);
    }

    const isCurrentSeriesOngoing = (metaObj, seasonsArr) => {
      if (!metaObj) return false;
      if (metaObj.ongoing === true || metaObj.is_ongoing === true || metaObj.in_production === true || metaObj.is_upcoming === true) return true;
      if (metaObj.next_episode_to_air || metaObj.next_episode_date) return true;
      const ongoingRe = /ongoing|airing|currently_airing|returning\s*series|returning|in[_\s-]*production|выходит|в\s+эфире|онгоинг|продолжается|анонс|ожидается|not_yet_aired/i;
      const stStr = [metaObj.status, metaObj.release_status, metaObj.airing_status, metaObj.state, metaObj.tmdb_status, metaObj.season_status].filter(Boolean).join(' ');
      if (stStr && ongoingRe.test(stStr)) return true;
      const nowMs = Date.now();
      if (Array.isArray(seasonsArr)) {
        for (const s of seasonsArr) {
          if (!s || typeof s !== 'object') continue;
          const sSt = [s.status, s.release_status, s.airing_status, s.state].filter(Boolean).join(' ');
          if (sSt && ongoingRe.test(sSt)) return true;
          if (s.air_date && Number.isFinite(Date.parse(s.air_date)) && Date.parse(s.air_date) > nowMs) return true;
          const sAired = Number(s.episodes_aired || s.aired_episodes || 0);
          const sCnt = Number(s.episode_count || s.episodes_count || 0);
          if (sAired > 0 && sCnt > 0 && sAired < sCnt) return true;
          if (Array.isArray(s.episodes)) {
            for (const ep of s.episodes) {
              if (ep && ep.air_date && Number.isFinite(Date.parse(ep.air_date)) && Date.parse(ep.air_date) > nowMs) return true;
            }
          }
        }
      }
      return false;
    };

    const isSeriesOngoingNow = isCurrentSeriesOngoing(currentM, seasonsRef);
    let newOverallStatus = 'watching';
    if (totalExpectedEpisodes > 0 && totalWatchedAcrossAll >= totalExpectedEpisodes && !isSeriesOngoingNow) {
      newOverallStatus = 'completed';
    } else if (totalWatchedAcrossAll > 0) {
      newOverallStatus = 'watching';
    } else {
      newOverallStatus = 'planned';
    }

    localStorage.setItem(`storm_status_${mediaId}`, newOverallStatus);
    if (normTitle) localStorage.setItem(`storm_status_title_${normTitle}`, newOverallStatus);
    const tKey = normalizeResumeTitleKey(cleanTitle);
    if (tKey) {
      if (newOverallStatus === 'completed') {
        localStorage.setItem(`storm_watched_title_${tKey}`, '1');
      } else {
        localStorage.removeItem(`storm_watched_title_${tKey}`);
      }
    }

    if (currentM) {
      currentM.user_status = newOverallStatus;
      renderStatusButtons(newOverallStatus);
      if (typeof window.__stormSyncWatchedEpisodesToServer === 'function') {
        window.__stormSyncWatchedEpisodesToServer({ ...currentM, seasons: seasonsRef }, newOverallStatus, true);
      }
    }

    if (newOverallStatus === 'completed') {
      const cw = localStorage.getItem('storm_continue_watching');
      if (cw) {
        try {
          const list = JSON.parse(cw).filter(it => String(it.media_id) !== String(mediaId));
          localStorage.setItem('storm_continue_watching', JSON.stringify(list));
        } catch (_) { /* storm-monolith handled */ void _; }
      }
    }

    window.dispatchEvent(new CustomEvent('storm:series-status-changed', {
      detail: { mediaId, status: newOverallStatus }
    }));
    window.dispatchEvent(new CustomEvent('storm:continue-watching-updated', {
      detail: { mediaId }
    }));
  } catch (e) {
    console.warn('[Player] Ошибка пересчета статуса сериала:', e);
  }
}

function toggleEpisodeWatched(mediaId, seasonNum = 1, episodeNum = 1) {
  const sNum = (seasonNum !== undefined && !isNaN(Number(seasonNum))) ? Number(seasonNum) : 1;
  const epNum = (episodeNum !== undefined && !isNaN(Number(episodeNum))) ? Number(episodeNum) : 1;
  const watchedSet = getWatchedEpisodes(mediaId, sNum);
  const isWatched = watchedSet.has(epNum);
  markEpisodeWatched(mediaId, sNum, epNum, !isWatched);
  return !isWatched;
}

function getSeasonExplicitStatus(mediaId, seasonNum = 1, mediaTitle = '') {
  const sNum = (seasonNum !== undefined && !isNaN(Number(seasonNum))) ? Number(seasonNum) : 1;
  try {
    if (mediaId) {
      const byId = localStorage.getItem(`storm_season_status_${mediaId}_s${sNum}`);
      if (byId) return byId;
    }
    const tKey = getSeriesTitleStorageKeyForMedia(mediaId, mediaTitle);
    if (tKey) {
      const byTitle = localStorage.getItem(`storm_season_status_title_${tKey}_s${sNum}`);
      if (byTitle) return byTitle;
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  return null;
}

function setSeasonExplicitStatus(mediaId, seasonNum = 1, status = null, mediaTitle = '') {
  if (!mediaId && !mediaTitle) return;
  const sNum = (seasonNum !== undefined && !isNaN(Number(seasonNum))) ? Number(seasonNum) : 1;
  const tKey = getSeriesTitleStorageKeyForMedia(mediaId, mediaTitle);
  try {
    if (status) {
      if (mediaId) localStorage.setItem(`storm_season_status_${mediaId}_s${sNum}`, status);
      if (tKey) localStorage.setItem(`storm_season_status_title_${tKey}_s${sNum}`, status);
    } else {
      if (mediaId) localStorage.removeItem(`storm_season_status_${mediaId}_s${sNum}`);
      if (tKey) localStorage.removeItem(`storm_season_status_title_${tKey}_s${sNum}`);
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

export function resolveLastUnfinishedEpisode(mediaItem) {
  if (!mediaItem) return null;
  try {
    const analysis = analyzeSeriesWatchState(mediaItem, typeof currentMedia !== 'undefined' ? currentMedia : null);
    if (analysis) {
      if (analysis.allAvailableWatched) {
        return {
          season: analysis.lastWatchedSeason || 1,
          episode: analysis.lastWatchedEpisode || 1,
          allWatched: true
        };
      }
      if (analysis.firstUnwatchedAfterStart) {
        return {
          season: analysis.firstUnwatchedAfterStart.season,
          episode: analysis.firstUnwatchedAfterStart.episode
        };
      }
    }
    const resumeState = resolveMediaResumeState(mediaItem, typeof currentMedia !== 'undefined' ? currentMedia : null);
    if (resumeState && resumeState.isSeries) {
      return {
        season: resumeState.season,
        episode: resumeState.episode
      };
    }
  } catch (e) {
    console.warn('Error resolving unfinished episode:', e);
  }
  return null;
}

function getAllEpisodesForSeason(mediaId, seasonNum, passedList = []) {
  if (Array.isArray(passedList) && passedList.length > 0) {
    return passedList;
  }
  if (typeof quickBarSeriesData !== 'undefined' && quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons)) {
    const sObj = quickBarSeriesData.seasons.find(s => Number(s.season) === Number(seasonNum));
    if (sObj && Array.isArray(sObj.episodes) && sObj.episodes.length > 0) {
      return sObj.episodes;
    }
    if (sObj && sObj.episodes_count > 0) {
      return Array.from({ length: sObj.episodes_count }, (_, i) => ({ episode: i + 1, episode_number: i + 1 }));
    }
  }
  if (typeof currentMedia !== 'undefined' && currentMedia && Array.isArray(currentMedia.seasons)) {
    const sObj = currentMedia.seasons.find(s => Number(s.season_number || s.season) === Number(seasonNum));
    if (sObj && Array.isArray(sObj.episodes) && sObj.episodes.length > 0) {
      return sObj.episodes;
    }
    const count = sObj?.episode_count || sObj?.episodes_count;
    if (count > 0) {
      return Array.from({ length: count }, (_, i) => ({ episode: i + 1, episode_number: i + 1 }));
    }
  }
  return [];
}

function markAllSeriesSeasonsAndEpisodes(media, newStatus = 'completed') {
  if (!media || !media.id) return;
  const seasons = (typeof quickBarSeriesData !== 'undefined' && quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0)
    ? quickBarSeriesData.seasons
    : (Array.isArray(media.seasons) ? media.seasons : [{ season: 1, episodes_count: 10 }]);

  seasons.forEach(s => {
    const sNum = Number(s.season || s.season_number) || 1;
    const eps = (s.episodes && s.episodes.length > 0) ? s.episodes : getAllEpisodesForSeason(media.id, sNum);
    applySeasonStatus(media.id, sNum, newStatus, eps);
  });
}

function applySeasonStatus(mediaId, seasonNum = 1, newStatus = 'planned', episodesList = []) {
  if (!mediaId) return false;
  const sNum = (seasonNum !== undefined && !isNaN(Number(seasonNum))) ? Number(seasonNum) : 1;
  const sKey = `storm_watched_eps_${mediaId}_s${sNum}`;
  const storageTKey = getSeriesTitleStorageKeyForMedia(mediaId);

  setSeasonExplicitStatus(mediaId, sNum, newStatus);

  if (newStatus === 'completed') {
    // ВАЖНО: Если на сезон ставится Просмотрено, то статус применяется к каждой серии этого сезона!
    const fullEpisodesList = getAllEpisodesForSeason(mediaId, sNum, episodesList);
    let allEpNumbers = [];
    if (fullEpisodesList.length > 0) {
      allEpNumbers = fullEpisodesList.map(e => {
        if (Number.isFinite(Number(e.episode))) return Number(e.episode);
        if (Number.isFinite(Number(e.episode_number))) return Number(e.episode_number);
        if (Number.isFinite(Number(e.ordinal))) return Number(e.ordinal);
        return 1;
      });
    } else {
      const watched = getWatchedEpisodes(mediaId, sNum);
      allEpNumbers = watched.size > 0 ? Array.from(watched) : Array.from({ length: 10 }, (_, i) => i + 1);
    }
    const uniqueEps = Array.from(new Set(allEpNumbers)).sort((a, b) => a - b);
    const uniqueJson = JSON.stringify(uniqueEps);
    try {
      localStorage.setItem(sKey, uniqueJson);
      if (sNum === 1) localStorage.setItem(`storm_watched_eps_${mediaId}`, uniqueJson);
      if (storageTKey) localStorage.setItem(`storm_watched_eps_title_${storageTKey}_s${sNum}`, uniqueJson);
      if (typeof currentMedia !== 'undefined' && currentMedia && typeof window.__stormSyncWatchedEpisodesToServer === 'function') {
        window.__stormSyncWatchedEpisodesToServer(currentMedia);
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    return true;
  } else if (newStatus === 'planned') {
    // Сброс отметок серий для этого сезона
    try {
      localStorage.removeItem(sKey);
      if (sNum === 1) localStorage.removeItem(`storm_watched_eps_${mediaId}`);
      if (storageTKey) localStorage.removeItem(`storm_watched_eps_title_${storageTKey}_s${sNum}`);
      if (typeof currentMedia !== 'undefined' && currentMedia && typeof window.__stormSyncWatchedEpisodesToServer === 'function') {
        window.__stormSyncWatchedEpisodesToServer(currentMedia);
      }
    } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
    return false;
  }
  if (typeof currentMedia !== 'undefined' && currentMedia && typeof window.__stormSyncWatchedEpisodesToServer === 'function') {
    window.__stormSyncWatchedEpisodesToServer(currentMedia);
  }
  return true;
}

function toggleAllSeasonEpisodesWatched(mediaId, seasonNum = 1, totalEpisodes = 0, episodesList = []) {
  if (!mediaId) return false;
  try {
    const sNum = (seasonNum !== undefined && !isNaN(Number(seasonNum))) ? Number(seasonNum) : 1;
    const watched = getWatchedEpisodes(mediaId, sNum);
    const eps = getAllEpisodesForSeason(mediaId, sNum, episodesList);
    const total = Number(totalEpisodes) || eps.length || 10;
    const explicitStatus = getSeasonExplicitStatus(mediaId, sNum);

    if ((total > 0 && watched.size >= total) || explicitStatus === 'completed') {
      applySeasonStatus(mediaId, sNum, 'planned', eps);
      return false;
    } else {
      applySeasonStatus(mediaId, sNum, 'completed', eps);
      return true;
    }
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
  return false;
}

function toggleAllEpisodesWatched(mediaId, totalEpisodes) {
  return toggleAllSeasonEpisodesWatched(mediaId, 1, totalEpisodes);
}

function getSeasonStatusInfo(mediaId, seasonNum = 1, totalEpisodes = 0, episodesList = []) {
  const sNum = (seasonNum !== undefined && !isNaN(Number(seasonNum))) ? Number(seasonNum) : 1;
  const total = Number(totalEpisodes) || (Array.isArray(episodesList) ? episodesList.length : 0);
  const watched = getWatchedEpisodes(mediaId, sNum);
  const count = watched.size;
  const explicitStatus = getSeasonExplicitStatus(mediaId, sNum);

  if (total > 0 && count >= total) {
    return { status: 'completed', label: '✓ Просмотрен', count, total };
  }
  if (explicitStatus === 'completed') {
    return { status: 'completed', label: '✓ Просмотрен', count: total || count, total };
  }
  if (count > 0) {
    return { status: 'watching', label: `▶ ${count}/${total || '?'}`, count, total };
  }
  if (explicitStatus === 'on_hold') {
    return { status: 'on_hold', label: 'Отложен', count, total };
  }
  if (explicitStatus === 'dropped') {
    return { status: 'dropped', label: 'Заброшен', count, total };
  }
  if (explicitStatus === 'watching') {
    return { status: 'watching', label: '▶ Смотрю', count, total };
  }
  return { status: 'planned', label: 'В планах', count: 0, total };
}

async function syncOverallSeriesProgress(mediaDetails) {
  // Согласно регламенту STORM: отметки отдельных сезонов и серий НЕ переводят весь сериал в «Просмотрено».
  // Общий статус «Просмотрено» для сериала устанавливается только при явном выборе пользователем
  // на главной карточке сериала (что динамически охватывает все сезоны и серии).
  if (!mediaDetails) return;
}

function getVoiceoverStats(name, index = 0) {
  const norm = (name || '').toLowerCase();
  if (norm.includes('studio band') || norm.includes('студийная банда')) {
    return { pop: 99, views: '48.2K', isTop: true };
  }
  if (norm.includes('anilibria') || norm.includes('анилибрия')) {
    return { pop: 98, views: '45.1K', isTop: true };
  }
  if (norm.includes('dream cast') || norm.includes('дрим каст')) {
    return { pop: 96, views: '38.6K', isTop: true };
  }
  if (norm.includes('animevost') || norm.includes('анимевост')) {
    return { pop: 94, views: '33.8K', isTop: false };
  }
  if (norm.includes('onwave') || norm.includes('онвейв')) {
    return { pop: 92, views: '26.4K', isTop: false };
  }
  if (norm.includes('anidub') || norm.includes('анидаб')) {
    return { pop: 90, views: '21.7K', isTop: false };
  }
  if (norm.includes('субтитр') || norm.includes('sub')) {
    return { pop: 89, views: '16.3K', isTop: false };
  }
  if (norm.includes('комната диди') || norm.includes('didi')) {
    return { pop: 88, views: '14.9K', isTop: false };
  }
  if (norm.includes('anistar') || norm.includes('анистар')) {
    return { pop: 87, views: '12.5K', isTop: false };
  }
  if (norm.includes('anibaza') || norm.includes('анибаза')) {
    return { pop: 86, views: '10.8K', isTop: false };
  }
  const fallbackPop = Math.max(82, 95 - index * 2);
  const fallbackViews = (Math.max(4.5, 30 - index * 2.8)).toFixed(1) + 'K';
  return { pop: fallbackPop, views: fallbackViews, isTop: false };
}

function renderAniLibriaControls(details, options = {}) {
  const container = document.getElementById('anixart-controls-container');
  if (container) container.style.display = 'none';

  const playerObj = {
    id: 'anilibria_hls',
    name: 'AniLibria (Официальный Full HD поток)',
    badge: 'ANILIBRIA',
    quality: '1080p FHD',
    status_label: 'Онлайн'
  };
  currentActivePlayer = playerObj;
  updatePlayerTriggerInfo(playerObj);

  const rawSeasons = Array.isArray(details.seasons) && details.seasons.length > 0
    ? details.seasons
    : [{
        season_number: 1,
        name: 'Сезон 1',
        release_id: String(details.id || ''),
        episode_count: (details.episodes || []).length,
        overview: currentMedia.description || 'Официальный Full HD релиз AniLibria.',
        episodes: (details.episodes || []).slice().sort((a, b) => (a.ordinal || 0) - (b.ordinal || 0))
      }];

  currentMedia.seasons = rawSeasons.map((s, idx) => {
    const sNum = Number(s.season_number) || (idx + 1);
    const sEps = (s.episodes || details.episodes || []).slice().sort((a, b) => (a.ordinal || a.episode_number || 0) - (b.ordinal || b.episode_number || 0));
    return {
      ...s,
      season_number: sNum,
      name: s.name || `Сезон ${sNum}`,
      episode_count: sEps.length || s.episode_count || 12,
      overview: s.overview || currentMedia.description || `Сезон ${sNum} - Официальный Full HD релиз AniLibria.`,
      episodes: sEps
    };
  });

  const targetSeasonNum = options.initialSeason
    ? parseInt(options.initialSeason, 10)
    : (currentMedia.seasons[0]?.season_number || 1);
  const activeSeasonObj = currentMedia.seasons.find(s => Number(s.season_number) === Number(targetSeasonNum)) || currentMedia.seasons[0];
  const episodes = activeSeasonObj?.episodes || [];
  if (episodes.length === 0) return;

  const isAnimeMovie = details.media_type === 'anime-movie' || currentMedia.media_type === 'anime-movie';
  currentMedia.episodes = episodes;
  currentMedia.media_type = isAnimeMovie ? 'anime-movie' : 'anime-series';

  if (isAnimeMovie) {
    quickBarSeriesData = null;
    const quickBar = document.getElementById('player-series-quick-bar');
    if (quickBar) quickBar.style.display = 'none';
    const seasonsCont = document.getElementById('series-seasons-container');
    if (seasonsCont) seasonsCont.style.display = 'none';
    const epBadge = document.getElementById('inplayer-ep-badge');
    if (epBadge) epBadge.textContent = 'АНИМЕ-ФИЛЬМ';
    const initialEp = episodes[0];
    if (initialEp) {
      currentEpisodeIndex = 1;
      const { url: streamUrl, directFallbackUrl } = buildAniLibriaStreamUrl(initialEp);
      if (streamUrl) playStreamUrl(streamUrl, { directFallbackUrl });
      if (!applyEpisodeSkipIntervalsIfPresent(initialEp, 'Опенинг AniLibria')) {
        loadSkipTimes(activeSeasonObj.release_id || currentMedia.id, 1);
      }
    }
    return;
  }

  const targetEpNum = options.initialEpisode ? parseInt(options.initialEpisode, 10) : (episodes[0]?.ordinal || 1);
  quickBarActiveSeason = activeSeasonObj.season_number || 1;
  quickBarActiveEpisode = targetEpNum;
  quickBarActiveTranslationId = 'anilibria';

  quickBarSeriesData = {
    type: 'serial',
    isAnime: true,
    animeSource: 'anilibria',
    seasons: currentMedia.seasons.map(s => ({
      season: s.season_number,
      name: s.name || `Сезон ${s.season_number}`,
      releaseId: s.release_id || String(currentMedia.id || ''),
      episodes_count: (s.episodes || []).length || s.episode_count || 12,
      episodes: (s.episodes || []).map(ep => ({
        episode: ep.ordinal || ep.episode_number || 1,
        name: formatCleanEpisodeTitle(ep.ordinal || ep.episode_number || 1, ep.name),
        translations: [{ id: 'anilibria', name: 'Официальный дубляж AniLibria (1080p FHD)' }]
      }))
    })),
    active: {
      season: quickBarActiveSeason,
      episode: targetEpNum,
      id_translation: 'anilibria'
    }
  };

  const quickBar = document.getElementById('player-series-quick-bar');
  if (quickBar) quickBar.style.display = 'flex';
  renderQuickBarDropdowns();
  setupQuickBarOutsideListeners();

  renderSeriesSeasons(currentMedia, quickBarActiveSeason, targetEpNum);

  const initialEp = episodes.find(e => Number(e.ordinal || e.episode_number || 1) === Number(targetEpNum)) || episodes[0];
  if (initialEp) {
    currentEpisodeIndex = targetEpNum;
    const { url: streamUrl, directFallbackUrl } = buildAniLibriaStreamUrl(initialEp);
    if (streamUrl) playStreamUrl(streamUrl, { directFallbackUrl });
    if (!applyEpisodeSkipIntervalsIfPresent(initialEp, 'Опенинг AniLibria')) {
      loadSkipTimes(activeSeasonObj.release_id || currentMedia.id, targetEpNum);
    }
  }
}

function parseAnixartEpisodesPayload(payload) {
  if (Array.isArray(payload)) {
    const srcMap = new Map();
    payload.forEach(ep => {
      if (ep?.source_name) {
        const key = String(ep.source_name).trim().toLowerCase();
        if (!srcMap.has(key)) {
          srcMap.set(key, { id: ep.source_id ?? key, name: String(ep.source_name).trim() });
        }
      }
      if (Array.isArray(ep?.sources)) {
        ep.sources.forEach(s => {
          const sName = String(s?.name || s?.source_name || '').trim();
          if (!sName) return;
          const key = sName.toLowerCase();
          if (!srcMap.has(key)) srcMap.set(key, { id: s?.id ?? key, name: sName, url: s?.url || '' });
        });
      }
    });
    return { episodes: payload, sources: Array.from(srcMap.values()) };
  }
  const episodes = Array.isArray(payload?.episodes) ? payload.episodes : [];
  const rawSources = Array.isArray(payload?.sources) ? payload.sources : [];
  const sources = rawSources
    .map(s => ({
      id: s?.id ?? s?.source_id ?? String(s?.name || '').toLowerCase(),
      name: String(s?.name || s?.source_name || '').trim(),
      url: String(s?.url || '').trim(),
      episodes: Array.isArray(s?.episodes) ? s.episodes : null
    }))
    .filter(s => s.name);
  return { episodes, sources };
}

function registerAnixartSourcesInPlayers(releaseId, voiceoverId, voiceoverName, sourcesList = []) {
  if (!Array.isArray(sourcesList) || sourcesList.length === 0) return;
  const existing = Array.isArray(currentPlayers) ? [...currentPlayers] : [];
  let added = false;

  sourcesList.forEach(src => {
    const rawName = String(src?.name || '').trim();
    if (!rawName) return;
    const slug = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'src';
    const pid = `anixart_src_${slug}`;
    const srcUrl = String(src?.url || src?.episodes?.[0]?.url || '').trim()
      || `/api/player/anixart-embed?anixart_id=${encodeURIComponent(releaseId)}&voiceover_id=${encodeURIComponent(voiceoverId || '')}&source_id=${encodeURIComponent(src.id ?? '')}&title=${encodeURIComponent(currentMedia?.title || '')}`;
    const entry = {
      id: pid,
      name: `AniXart - ${rawName}${voiceoverName ? ` (${voiceoverName})` : ''}`,
      type: 'iframe',
      quality: '1080p FHD',
      badge: `ANIXART ${rawName.toUpperCase()}`,
      status: 'working',
      status_label: 'Онлайн',
      verified_working: true,
      score: /libria|kodik/i.test(rawName) ? 930 : 880,
      audio_info: `AniXart источник ${rawName} (${voiceoverName || 'Дубляж'})`,
      speed: 'Быстрый поток',
      url: srcUrl,
      anixartReleaseId: String(releaseId),
      anixartVoiceoverId: String(voiceoverId || ''),
      anixartSourceId: src.id,
      anixartSourceName: rawName,
      anixartEpisodes: Array.isArray(src.episodes) ? src.episodes : null
    };
    const idx = existing.findIndex(p => p && p.id === pid);
    if (idx >= 0) {
      existing[idx] = { ...existing[idx], ...entry };
    } else {
      existing.push(entry);
      added = true;
    }
  });

  if (added || sourcesList.length > 0) {
    currentPlayers = deduplicatePlayerSources(existing);
    renderPlayerSources(currentPlayers);
  }
}

async function switchAnixartSource(releaseId, voiceoverId, sourceId, sourceName = '') {
  try {
    const cachedPlayer = (currentPlayers || []).find(p => p && String(p.anixartSourceId) === String(sourceId) && Array.isArray(p.anixartEpisodes) && p.anixartEpisodes.length > 0);
    let nextEpisodes = cachedPlayer ? cachedPlayer.anixartEpisodes : null;

    if (!nextEpisodes) {
      const qs = sourceId !== undefined && sourceId !== null && sourceId !== ''
        ? `?source_id=${encodeURIComponent(sourceId)}`
        : '';
      const res = await fetch(`/api/anixart/episodes/${encodeURIComponent(releaseId)}/${encodeURIComponent(voiceoverId)}${qs}`);
      if (res.ok) {
        const parsed = parseAnixartEpisodesPayload(await res.json());
        nextEpisodes = parsed.episodes;
      }
    }

    if (Array.isArray(nextEpisodes) && nextEpisodes.length > 0) {
      currentEpisodes = nextEpisodes.slice().sort((a, b) => (a.position || 0) - (b.position || 0));
      const targetEpNum = Number(quickBarActiveEpisode || currentEpisodeIndex || 1);
      const chosenEp = currentEpisodes.find(e => Number(e.position || 1) === targetEpNum) || currentEpisodes[0];
      if (chosenEp && chosenEp.url && chosenEp.url !== '/') {
        playAnixartEpisode(chosenEp);
        showToast(`Источник AniXart: ${sourceName || sourceId}`, 'info');
        return;
      }
    }
    const fallbackUrl = cachedPlayer?.url;
    if (fallbackUrl) {
      playStreamUrl(fallbackUrl);
    }
  } catch (err) {
    console.warn('[AniXart] Ошибка переключения источника:', err);
  }
}

async function hydrateFastAnimeSources(mediaItem, openSessionToken, options = {}, { skipAnixart = false } = {}) {
  if (!mediaItem) return;
  const cleanTitle = cleanVideoTitle(mediaItem.title || '');
  if (!cleanTitle) return;
  const origTitle = String(mediaItem.original_title || '').trim();
  const year = String(mediaItem.year || detectClientYear(mediaItem) || '').trim();
  const shikiId = String(mediaItem.shikimori_id || (String(mediaItem.source || '').toLowerCase() === 'shikimori' ? String(mediaItem.id || '').replace(/^shiki_/i, '') : '')).trim();
  const seasonNum = Math.max(1, Number(options?.initialSeason || quickBarActiveSeason || 1));
  const episodeNum = Math.max(1, Number(options?.initialEpisode || quickBarActiveEpisode || 1));

  const mergeNewPlayers = (additions) => {
    if (currentMediaSessionToken !== openSessionToken) return;
    if (!Array.isArray(additions) || additions.length === 0) return;
    const combined = [...(currentPlayers || [])];
    additions.forEach(entry => {
      if (!entry || !entry.url) return;
      const idx = combined.findIndex(p => p && p.id === entry.id);
      if (idx >= 0) combined[idx] = { ...combined[idx], ...entry };
      else combined.push(entry);
    });
    currentPlayers = deduplicatePlayerSources(combined);
    renderPlayerSources(currentPlayers);
  };

  const makeTimeoutSignal = (ms) => {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
    const c = new AbortController();
    setTimeout(() => { try { c.abort(); } catch (_) { /* storm-monolith handled */ void _; } }, ms);
    return c.signal;
  };

  // 1. Фоновая гидратация AniXart (для аниме из anilibria / tmdb / shikimori / lift / fanfilm)
  if (!skipAnixart) {
    (async () => {
      try {
        let relId = String(mediaItem.anixart_release_id || mediaItem.anixart_id || '').replace(/^anix(?:art)?_/i, '').trim();
        if (!relId) {
          const searchRes = await fetch(`/api/media/search?source=anixart&q=${encodeURIComponent(cleanTitle)}`, { signal: makeTimeoutSignal(3200) });
          if (searchRes.ok) {
            const searchData = await searchRes.json();
            const items = Array.isArray(searchData) ? searchData : (Array.isArray(searchData?.items) ? searchData.items : []);
            const firstMatch = items.find(it => it && it.id);
            if (firstMatch) relId = String(firstMatch.id).replace(/^anix(?:art)?_/i, '').trim();
          }
        }
        if (!relId || currentMediaSessionToken !== openSessionToken) return;
        const detRes = await fetch(`/api/anixart/details/${encodeURIComponent(relId)}`, { signal: makeTimeoutSignal(3200) });
        if (!detRes.ok || currentMediaSessionToken !== openSessionToken) return;
        const anixDet = await detRes.json();
        if (!anixDet || !Array.isArray(anixDet.voiceovers) || anixDet.voiceovers.length === 0) return;

        currentMedia.anixart_release_id = relId;
        if (anixDet.anixart_season_ids && typeof anixDet.anixart_season_ids === 'object') {
          currentMedia.anixart_season_ids = { ...(currentMedia.anixart_season_ids || {}), ...anixDet.anixart_season_ids };
        }
        const preferredVo = findPreferredVoiceoverMatch(anixDet.voiceovers) || anixDet.voiceovers[0];
        if (preferredVo) {
          const epRes = await fetch(`/api/anixart/episodes/${encodeURIComponent(relId)}/${encodeURIComponent(preferredVo.id)}`, { signal: makeTimeoutSignal(3200) });
          if (epRes.ok && currentMediaSessionToken === openSessionToken) {
            const parsed = parseAnixartEpisodesPayload(await epRes.json());
            if (parsed.sources.length > 0) {
              registerAnixartSourcesInPlayers(relId, preferredVo.id, preferredVo.name, parsed.sources);
            }
          }
        }

        // Если текущий активный плеер не AniLibria и пользователь не делал ручной выбор - активируем нативные контролы AniXart
        const activeId = String(currentActivePlayer?.id || '');
        const isAlreadyFastNative = activeId === 'anilibria_hls' || activeId.startsWith('anixart_');
        if (!isAlreadyFastNative && (Date.now() - lastUserManualSelectionTime > 10000) && currentMediaSessionToken === openSessionToken) {
          renderAnixartControls({ ...currentMedia, ...anixDet, id: relId }, options);
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    })();
  }

  // 2. YummyAnime Multi-Balancer (Alloha, Kodik, CVH, Aksor pre-signed embeds)
  (async () => {
    try {
      const qs = new URLSearchParams({
        title: cleanTitle,
        original_title: origTitle,
        year,
        shikimori_id: shikiId,
        season: String(seasonNum),
        episode: String(episodeNum)
      });
      const res = await fetch(`/api/media/yummyanime-streams?${qs.toString()}`, { signal: makeTimeoutSignal(4000) });
      if (!res.ok || currentMediaSessionToken !== openSessionToken) return;
      const data = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : (Array.isArray(data?.streams) ? data.streams : (Array.isArray(data?.players) ? data.players : (Array.isArray(data?.videos) ? data.videos : [])));
      if (!rawList.length) return;

      const byBalancer = new Map();
      rawList.forEach(item => {
        const rawUrl = String(item?.url || item?.iframe_url || item?.embed_url || '').trim();
        if (!rawUrl) return;
        const rawBal = String(item?.balancer || item?.player || item?.provider || item?.source || 'stream').trim();
        const lowBal = rawBal.toLowerCase();
        let slug = 'stream';
        let label = rawBal || 'Balancer';
        let badge = 'YUMMYANIME';
        let score = 905;
        if (lowBal.includes('alloha')) { slug = 'alloha'; label = 'Alloha'; badge = 'YUMMY ALLOHA'; score = 925; }
        else if (lowBal.includes('kodik')) { slug = 'kodik'; label = 'Kodik'; badge = 'YUMMY KODIK'; score = 920; }
        else if (lowBal.includes('cvh') || lowBal.includes('cdnvideohub')) { slug = 'cvh'; label = 'CDNVideoHub'; badge = 'YUMMY CVH'; score = 918; }
        else if (lowBal.includes('aksor')) { slug = 'aksor'; label = 'Aksor'; badge = 'YUMMY AKSOR'; score = 912; }
        else { slug = lowBal.replace(/[^a-z0-9]+/g, '_') || 'stream'; badge = `YUMMY ${slug.toUpperCase()}`; }

        if (!byBalancer.has(slug)) {
          const dubInfo = String(item?.translation || item?.dub || item?.voice || 'Все озвучки без задержек').trim();
          byBalancer.set(slug, {
            id: `yummyanime_${slug}`,
            name: `YummyAnime (${label} - Multi-Balancer)`,
            type: 'iframe',
            quality: item?.quality || '1080p FHD',
            badge,
            status: 'working',
            status_label: 'Онлайн',
            verified_working: true,
            score,
            audio_info: dubInfo,
            speed: 'Быстрый pre-signed CDN',
            url: rawUrl
          });
        }
      });

      mergeNewPlayers(Array.from(byBalancer.values()));
    } catch (_) { /* storm-monolith handled */ void _; }
  })();

  // 3. AnimeVost Direct MP4 (zero-ad MP4 через /api/stream/chunk-proxy + skip_start/skip_end)
  (async () => {
    try {
      const qs = new URLSearchParams({
        title: cleanTitle,
        original_title: origTitle,
        year,
        season: String(seasonNum),
        episode: String(episodeNum)
      });
      const res = await fetch(`/api/media/animevost-streams?${qs.toString()}`, { signal: makeTimeoutSignal(4000) });
      if (!res.ok || currentMediaSessionToken !== openSessionToken) return;
      const data = await res.json();
      const rawEps = Array.isArray(data?.episodes)
        ? data.episodes
        : (Array.isArray(data?.streams) ? data.streams : (Array.isArray(data) ? data : []));
      const singleUrl = String(data?.url || data?.mp4_hd || data?.hd || data?.mp4_sd || data?.sd || '').trim();
      const firstEp = rawEps.find(e => Number(e?.episode ?? e?.number ?? e?.ordinal) === episodeNum) || rawEps[0] || null;
      const rawMp4 = String(firstEp?.url || firstEp?.mp4_hd || firstEp?.hd || firstEp?.mp4_sd || firstEp?.sd || singleUrl).trim();
      if (!rawMp4) return;

      const proxiedMp4 = rawMp4.startsWith('/api/stream/chunk-proxy')
        ? rawMp4
        : (rawMp4.startsWith('http') ? `/api/stream/chunk-proxy?url=${encodeURIComponent(rawMp4)}` : rawMp4);

      const skipStart = firstEp?.skip_start ?? data?.skip_start ?? data?.opening?.start;
      const skipEnd = firstEp?.skip_end ?? data?.skip_end ?? data?.opening?.end;
      const endingStart = firstEp?.ending_start ?? data?.ending_start ?? data?.ending?.start;
      const endingEnd = firstEp?.ending_end ?? data?.ending_end ?? data?.ending?.end;

      mergeNewPlayers([{
        id: 'animevost_mp4',
        name: 'AnimeVost Direct MP4 (Без рекламы)',
        type: 'mp4',
        quality: (firstEp?.mp4_hd || firstEp?.hd || data?.mp4_hd) ? '720p/1080p MP4' : 'HD MP4',
        badge: 'ANIMEVOST MP4',
        status: 'working',
        status_label: 'Без рекламы',
        verified_working: true,
        score: 910,
        audio_info: 'Прямой MP4-поток AnimeVost без рекламы + таймкоды пропуска OP/ED',
        speed: 'Direct Chunk-Proxy MP4',
        url: proxiedMp4,
        episodes: rawEps,
        skip_start: skipStart,
        skip_end: skipEnd,
        ending_start: endingStart,
        ending_end: endingEnd
      }]);
    } catch (_) { /* storm-monolith handled */ void _; }
  })();
}

async function renderAnixartControls(details, options = {}) {
  const container = document.getElementById('anixart-controls-container');
  if (container) container.style.display = 'none';

  const voiceovers = details.voiceovers || [];
  if (voiceovers.length === 0) {
    const fallbackP = (currentPlayers || []).find(p => p.id === 'lift_adfree' || p.id === 'kodik_direct') || currentPlayers?.[0];
    if (fallbackP) selectPlayer(fallbackP);
    return;
  }

  const preferredId = localStorage.getItem(`storm_fav_voiceover_${details.id}`);
  let activeVoiceover = null;
  if (preferredId) {
    activeVoiceover = voiceovers.find(v => String(v.id) === String(preferredId));
  }
  if (!activeVoiceover) {
    activeVoiceover = findPreferredVoiceoverMatch(voiceovers);
    if (activeVoiceover) {
      showToast(`Умный выбор озвучки: ${activeVoiceover.name}`, 'info');
    }
  }
  if (!activeVoiceover) {
    activeVoiceover = voiceovers[0];
  }

  // Универсальная многосезонная карта anixart_season_ids для ЛЮБОГО аниме (с сохранением фоллбэка Дандадан)
  const normTitle = (currentMedia?.title || details?.title || '').toLowerCase();
  const isDandadan = normTitle.includes('дандадан') || normTitle.includes('dandadan') ||
                     String(details.id) === '19675' || String(details.id) === '20145';

  const mergedSeasonIds = {
    ...(isDandadan ? { 1: '19675', 2: '20145' } : {}),
    ...(currentMedia?.anixart_season_ids || {}),
    ...(details?.anixart_season_ids || {})
  };
  if (Array.isArray(details?.seasons)) {
    details.seasons.forEach((sObj, idx) => {
      const sNum = Number(sObj?.season_number ?? sObj?.season) || (idx + 1);
      const rId = String(sObj?.release_id ?? sObj?.releaseId ?? '').trim();
      if (rId) mergedSeasonIds[sNum] = rId;
    });
  }
  const seasonNums = Object.keys(mergedSeasonIds)
    .map(k => parseInt(k, 10))
    .filter(n => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);

  let activeSeason = 1;
  let activeReleaseId = String(details.id || currentMedia?.anixart_release_id || '');

  if (seasonNums.length > 0) {
    currentMedia.anixart_season_ids = mergedSeasonIds;
    if (options.initialSeason && mergedSeasonIds[parseInt(options.initialSeason, 10)]) {
      activeSeason = parseInt(options.initialSeason, 10);
      activeReleaseId = String(mergedSeasonIds[activeSeason]);
    } else {
      const matchedSeasonById = seasonNums.find(sNum => String(mergedSeasonIds[sNum]) === String(details.id));
      if (matchedSeasonById) {
        activeSeason = matchedSeasonById;
        activeReleaseId = String(mergedSeasonIds[activeSeason]);
      } else {
        activeSeason = seasonNums[0];
        activeReleaseId = String(mergedSeasonIds[activeSeason] || details.id);
      }
    }
    currentMedia.anixart_release_id = activeReleaseId;
  } else {
    currentMedia.anixart_release_id = activeReleaseId;
  }

  currentVoiceoverId = activeVoiceover.id;

  const playerObj = {
    id: `anixart_${activeVoiceover.id}`,
    name: `AniXart (${activeVoiceover.name})`,
    badge: 'ANIXART',
    quality: '1080p FHD',
    status_label: 'Онлайн'
  };
  currentActivePlayer = playerObj;
  updatePlayerTriggerInfo(playerObj);

  try {
    const res = await fetch(`/api/anixart/episodes/${activeReleaseId}/${activeVoiceover.id}`);
    const payload = await res.json();
    const parsedPayload = parseAnixartEpisodesPayload(payload);
    currentEpisodes = (parsedPayload.episodes || []).slice().sort((a, b) => (a.position || 0) - (b.position || 0));

    // Регистрируем все доступные источники AniXart (Kodik / Libria / Sibnet и др.) в списке плееров
    if (parsedPayload.sources.length > 0) {
      registerAnixartSourcesInPlayers(activeReleaseId, activeVoiceover.id, activeVoiceover.name, parsedPayload.sources);
    }

    const mediaId = currentMedia?.id || details.id;
    const watchedSet = getWatchedEpisodes(mediaId, activeSeason);

    let targetEpNum = 1;
    if (options.initialEpisode) {
      targetEpNum = parseInt(options.initialEpisode, 10);
    } else if (watchedSet.size > 0 && watchedSet.size < currentEpisodes.length) {
      const unwatched = currentEpisodes.find(ep => !watchedSet.has(ep.position || 1));
      if (unwatched) targetEpNum = unwatched.position || 1;
    }

    const defaultSeasonLabel = currentMedia.year ? `1 сезон (${currentMedia.year})` : '1 сезон';
    const rawDetailSeasons = Array.isArray(details?.seasons) && details.seasons.length > 0 ? details.seasons : [];

    const buildSeasonEpisodesList = (sNum, epCount) => {
      if (sNum === activeSeason && currentEpisodes.length > 0) {
        return currentEpisodes.map(ep => ({
          episode: ep.position || 1,
          name: formatCleanEpisodeTitle(ep.position || 1, ep.name_ru || ep.name),
          translations: voiceovers.map(v => ({ id: v.id, name: v.name, episodes_count: v.episodes_count }))
        }));
      }
      const count = Math.max(1, Number(epCount) || 12);
      return Array.from({ length: count }, (_, i) => ({
        episode: i + 1,
        name: `${i + 1} серия`,
        translations: voiceovers.map(v => ({ id: v.id, name: v.name, episodes_count: v.episodes_count }))
      }));
    };

    const multiSeasons = seasonNums.length > 1
      ? seasonNums.map(sNum => {
          const detS = rawDetailSeasons.find(d => Number(d.season_number ?? d.season) === sNum);
          const epCnt = (sNum === activeSeason && currentEpisodes.length > 0)
            ? currentEpisodes.length
            : Number(detS?.episode_count ?? detS?.episodes_count ?? 12);
          const yearSuffix = detS?.year ? ` (${detS.year})` : '';
          return {
            season: sNum,
            season_number: sNum,
            name: detS?.name || `${sNum} сезон${yearSuffix}`,
            releaseId: String(mergedSeasonIds[sNum]),
            release_id: String(mergedSeasonIds[sNum]),
            episode_count: epCnt,
            episodes_count: epCnt,
            overview: detS?.overview || currentMedia.description || `Сезон ${sNum} - релиз AniXart.`,
            episodes: buildSeasonEpisodesList(sNum, epCnt)
          };
        })
      : null;

    currentMedia.seasons = multiSeasons
      ? multiSeasons.map(s => ({
          season_number: s.season,
          name: s.name,
          release_id: s.releaseId,
          episode_count: s.episode_count,
          overview: s.overview
        }))
      : [{
          season_number: 1,
          name: defaultSeasonLabel,
          release_id: activeReleaseId,
          episode_count: currentEpisodes.length || activeVoiceover.episodes_count || 12,
          overview: currentMedia.description || `Официальный релиз AniXart в озвучке «${activeVoiceover.name}».`
        }];
    currentMedia.media_type = 'anime-series';

    quickBarActiveSeason = activeSeason;
    quickBarActiveEpisode = targetEpNum;
    quickBarActiveTranslationId = activeVoiceover.id;

    quickBarSeriesData = {
      type: 'serial',
      isAnime: true,
      animeSource: 'anixart',
      seasons: multiSeasons || [{
        season: 1,
        name: defaultSeasonLabel,
        releaseId: activeReleaseId,
        episodes_count: currentEpisodes.length,
        episodes: currentEpisodes.map(ep => ({
          episode: ep.position || 1,
          name: formatCleanEpisodeTitle(ep.position || 1, ep.name_ru || ep.name),
          translations: voiceovers.map(v => ({
            id: v.id,
            name: v.name,
            episodes_count: v.episodes_count
          }))
        }))
      }],
      active: {
        season: activeSeason,
        episode: targetEpNum,
        id_translation: activeVoiceover.id
      }
    };

    const quickBar = document.getElementById('player-series-quick-bar');
    if (quickBar) quickBar.style.display = 'flex';
    renderQuickBarDropdowns();
    setupQuickBarOutsideListeners();

    renderSeriesSeasons(currentMedia, activeSeason, targetEpNum);

    const chosenEp = currentEpisodes.find(e => (e.position || 1) === targetEpNum) || currentEpisodes[0];
    if (chosenEp && chosenEp.url && chosenEp.url !== '/') {
      currentEpisodeIndex = targetEpNum;
      playAnixartEpisode(chosenEp);
      loadSkipTimes(activeReleaseId, targetEpNum);
    } else {
      const fallbackP = (currentPlayers || []).find(p => p.id === 'lift_adfree' || p.id === 'kodik_direct') || currentPlayers?.[0];
      if (fallbackP) selectPlayer(fallbackP);
    }
  } catch (err) {
    console.error('Ошибка загрузки серий AniXart:', err);
    const fallbackP = (currentPlayers || []).find(p => p.id === 'lift_adfree' || p.id === 'kodik_direct') || currentPlayers?.[0];
    if (fallbackP) selectPlayer(fallbackP);
  }
}

async function switchAnixartSeason(releaseId, seasonNum) {
  try {
    showToast(`Переключение на ${seasonNum} сезон...`, 'info');
    currentMedia.anixart_release_id = String(releaseId);
    quickBarActiveSeason = seasonNum;
    quickBarActiveEpisode = 1;

    // Загружаем детали и озвучки для выбранного сезона
    const detRes = await fetch(`/api/anixart/details/${releaseId}`);
    if (detRes.ok) {
      const newDetails = await detRes.json();
      if (newDetails && Array.isArray(newDetails.voiceovers) && newDetails.voiceovers.length > 0) {
        currentMedia.voiceovers = newDetails.voiceovers;
        const matchedV = newDetails.voiceovers.find(v => String(v.id) === String(currentVoiceoverId)) ||
                         newDetails.voiceovers.find(v => v.name?.toLowerCase().includes('studio band')) ||
                         newDetails.voiceovers[0];
        currentVoiceoverId = matchedV.id;
        quickBarActiveTranslationId = matchedV.id;
      }
    }

    // Загружаем серии для выбранной озвучки
    const epRes = await fetch(`/api/anixart/episodes/${releaseId}/${currentVoiceoverId}`);
    if (epRes.ok) {
      const parsedSeasonPayload = parseAnixartEpisodesPayload(await epRes.json());
      currentEpisodes = (parsedSeasonPayload.episodes || []).slice().sort((a, b) => (a.position || 0) - (b.position || 0));
      if (parsedSeasonPayload.sources.length > 0) {
        const vName = currentMedia?.voiceovers?.find(v => String(v.id) === String(currentVoiceoverId))?.name || '';
        registerAnixartSourcesInPlayers(releaseId, currentVoiceoverId, vName, parsedSeasonPayload.sources);
      }
    }

    // Обновляем список серий в quickBarSeriesData для активного сезона
    if (quickBarSeriesData?.seasons) {
      const sObj = quickBarSeriesData.seasons.find(s => s.season === seasonNum);
      if (sObj && currentEpisodes.length > 0) {
        sObj.episodes = currentEpisodes.map(ep => ({
          episode: ep.position || 1,
          name: ep.name_ru || ep.name || `${ep.position || 1} серия`,
          translations: (currentMedia.voiceovers || []).map(v => ({ id: v.id, name: v.name, episodes_count: v.episodes_count }))
        }));
      }
    }

    renderQuickBarDropdowns();
    renderSeriesSeasons(currentMedia, seasonNum, 1);

    const firstEp = currentEpisodes[0];
    if (firstEp) {
      currentEpisodeIndex = 1;
      playAnixartEpisode(firstEp);
      loadSkipTimes(releaseId, 1);
    }
  } catch (err) {
    console.error('Ошибка переключения сезона AniXart:', err);
    showToast('Ошибка переключения сезона', 'error');
  }
}

function playAnixartEpisode(episode) {
  const container = document.getElementById('cinema-player-wrapper');
  if (!container) return;

  if (iframeWatchInterval) {
    clearInterval(iframeWatchInterval);
    iframeWatchInterval = null;
  }

  const activeVoiceover = currentMedia?.voiceovers?.find(v => String(v.id) === String(currentVoiceoverId))?.name || 'Дубляж';
  const pos = episode.position || currentEpisodeIndex || 1;

  const playerObj = {
    id: `anixart_${currentVoiceoverId}_${pos}`,
    name: `AniXart (${activeVoiceover}, ${pos} серия)`,
    badge: 'ANIXART',
    quality: '1080p FHD',
    status_label: 'Онлайн'
  };
  currentActivePlayer = playerObj;
  updatePlayerTriggerInfo(playerObj);

  // Запускаем невидимый счетчик просмотра (серия будет отмечена только при просмотре >= 50%)
  if (currentMedia?.id) {
    startInvisibleEpisodeWatchTracker(currentMedia, quickBarActiveSeason || 1, pos);
  }

  quickBarActiveEpisode = pos;
  renderQuickBarDropdowns();
  highlightActiveEpisodeInGrid(pos);

  let streamUrl = (episode.url || '').trim();
  if (!streamUrl || streamUrl === '/' || streamUrl === 'undefined') {
    container.innerHTML = `
      <div class="player-video-box" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center;padding:30px;background:rgba(10,12,18,0.92);border-radius:12px;gap:14px;">
        <div style="display:flex;justify-content:center;margin-bottom:6px;">${_ico('film', 36)}</div>
        <div style="font-size:17px;font-weight:800;color:var(--text-primary);">Серия ${pos} временно недоступна в выбранной озвучке</div>
        <div style="max-width:520px;font-size:13px;line-height:1.6;color:var(--text-secondary);">Выберите другую студию озвучки в верхней быстрой панели или переключите плеер в списке источников ниже.</div>
      </div>
    `;
    return;
  }

  if (typeof streamUrl === 'string') {
    streamUrl = getSafeCleanStreamUrl(streamUrl);
  }

  const isInternalAnix = typeof streamUrl === 'string' && streamUrl.startsWith('/api/player/');
  const anixSandbox = isInternalAnix ? '' : 'sandbox="allow-scripts allow-same-origin allow-forms allow-presentation allow-downloads"';

  const existingIframe = container.querySelector('.cinema-player-iframe');
  const existingVBox = container.querySelector('.player-video-box');

  if (existingIframe && existingVBox) {
    // ПЕРЕИСПОЛЬЗУЕМ существующий iframe - гарантирует сохранение режима Fullscreen!
    replaceIframeSrcNoHistory(existingIframe, streamUrl);
  } else {
    container.innerHTML = `
      <div class="player-video-box" style="position:relative;width:100%;height:100%;">
        <div id="player-ambilight-aura" class="ambilight-aura"></div>
        <iframe class="cinema-player-iframe" src="${streamUrl}" referrerpolicy="no-referrer" allow="fullscreen; picture-in-picture; encrypted-media; display-capture" ${anixSandbox} scrolling="no" style="position:relative;z-index:5;pointer-events:auto;width:100%;height:100%;border:none;border-radius:12px;"></iframe>
      </div>
    `;

    const vBox = container.querySelector('.player-video-box');
    if (vBox) {
      mountInPlayerOverlay(vBox);
      mountCleanViewOverlay(vBox);
    }
  }

    const iframeEl = container.querySelector('.cinema-player-iframe');
    iframePlaybackState = 'unknown';
  lastIframeProgressTime = -1;
  if (iframeEl) {
      if (typeof getActiveRoom === 'function' && getActiveRoom() && typeof attachPlayerToRoom === 'function') {
        attachPlayerToRoom(iframeEl);
      }
      iframeEl.onerror = () => {
        console.warn('[Player] Ошибка загрузки серии:', pos);
        updateFallbackButton(currentActivePlayer);
      };
    }

    updateProgressState(pos, currentEpisodes.length || 1);
}
function updateProgressState(episode, totalEpisodes) {
  const percent = Math.min(100, Math.round((episode / (totalEpisodes || 1)) * 100));
  currentProgressPercent = percent;

  const slider = document.getElementById('player-progress-slider');
  const label = document.getElementById('player-progress-label');
  if (slider) slider.value = percent;
  if (label) label.textContent = `${percent}% (Серия ${episode} из ${totalEpisodes})`;
}

function renderStatusButtons(currentStatus) {
  const statusContainer = document.getElementById('player-status-buttons');
  if (!statusContainer) return;
  statusContainer.innerHTML = '';

  const rawSt = String(currentStatus || '').toLowerCase().trim();
  const normStatus = rawSt === 'plan'
    ? 'planned'
    : (rawSt === 'hold'
        ? 'on_hold'
        : (rawSt === 'watched'
            ? 'completed'
            : ((rawSt === 'wontwatch' || rawSt === 'abandoned') ? 'wont_watch' : (rawSt || null))));

  STATUS_LIST.forEach(s => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = normStatus === s.id;
    btn.className = `storm-btn storm-btn-sm ${isActive ? 'storm-btn-primary' : 'storm-btn-secondary'}`;
    const svgIcon = getStatusIconSvg(s.id, { size: 15, animated: isActive });
    btn.innerHTML = `<span style="display: inline-flex; align-items: center; justify-content: center; line-height: 1;">${svgIcon}</span> <span>${s.label}</span>`;
    btn.onclick = async () => {
      const isSeriesMedia = checkIfMediaIsSeries(currentMedia);
      if (isActive) {
        // Повторный клик: полностью снимаем статус и удаляем закладку (не записываем 'planned'!)
        await deleteBookmark(currentMedia.id, currentMedia.source, currentMedia.title);
        if (currentMedia) currentMedia.user_status = null;
        if (currentMedia?.id) {
          try {
            localStorage.removeItem(`storm_status_${currentMedia.id}`);
            const cleanT = cleanVideoTitle(currentMedia.title || '').toLowerCase().trim();
            if (cleanT) localStorage.removeItem(`storm_status_title_${cleanT}`);
            const tKey = normalizeResumeTitleKey(currentMedia.title || '');
            if (tKey) localStorage.removeItem(`storm_watched_title_${tKey}`);
          } catch (_) { /* storm-monolith handled */ void _; }
        }
        if (isSeriesMedia && currentMedia?.id) {
          const seasonsToClear = (quickBarSeriesData && Array.isArray(quickBarSeriesData.seasons) && quickBarSeriesData.seasons.length > 0)
            ? quickBarSeriesData.seasons
            : (Array.isArray(currentMedia.seasons) ? currentMedia.seasons : [{ season: 1 }]);
          seasonsToClear.forEach((sObj, idx) => {
            const sNum = Number(sObj?.season ?? sObj?.season_number) || (idx + 1);
            setSeasonExplicitStatus(currentMedia.id, sNum, null, currentMedia.title || '');
          });
        }
        renderStatusButtons(null);
        renderQuickBarDropdowns();
        if (isSeriesMedia && typeof renderSeasonTabs === 'function') renderSeasonTabs();
        if (isSeriesMedia && typeof loadSeasonEpisodes === 'function') {
          loadSeasonEpisodes(quickBarActiveSeason || 1, activeEpisodeNum || 1);
        }
        window.dispatchEvent(new CustomEvent('storm:series-status-changed', {
          detail: { mediaId: currentMedia?.id, status: null }
        }));
        showToast('Статус просмотра снят', 'info');
      } else {
        if (currentMedia) currentMedia.user_status = s.id;
        if (currentMedia?.id) localStorage.setItem(`storm_status_${currentMedia.id}`, s.id);
        if (isSeriesMedia) {
          if (s.id === 'completed') {
            markAllSeriesSeasonsAndEpisodes(currentMedia, 'completed');
          } else if (s.id === 'planned') {
            markAllSeriesSeasonsAndEpisodes(currentMedia, 'planned');
          }
        }
        renderStatusButtons(s.id);
        renderQuickBarDropdowns();
        if (isSeriesMedia && typeof renderSeasonTabs === 'function') renderSeasonTabs();
        if (isSeriesMedia && typeof loadSeasonEpisodes === 'function') {
          loadSeasonEpisodes(quickBarActiveSeason || 1, activeEpisodeNum || 1);
        }
        await saveBookmarkStatus(currentMedia, s.id);
        window.dispatchEvent(new CustomEvent('storm:series-status-changed', {
          detail: { mediaId: currentMedia?.id, status: s.id }
        }));
        if (s.id === 'completed') {
          showToast(
            isSeriesMedia ? 'Сериал и все серии отмечены как просмотренные' : 'Фильм отмечен как просмотренный',
            'success'
          );
        }
      }
    };
    statusContainer.appendChild(btn);
  });
}

async function renderCustomListsSelector() {
  const dropdown = document.getElementById('player-collection-dropdown');
  if (!dropdown) return;

  const trigger = document.getElementById('player-collection-trigger');
  const triggerText = document.getElementById('player-collection-trigger-text');
  const menu = document.getElementById('player-collection-menu');
  const searchInput = document.getElementById('player-collection-search');
  const listContainer = document.getElementById('player-collection-list');
  const createWrap = document.getElementById('player-collection-create-wrap');
  const createBtn = document.getElementById('player-collection-create-btn');

  if (!trigger || !menu) return;

  let lists = [];

  const updateListDisplay = (query = '') => {
    const q = query.trim().toLowerCase();
    const filtered = lists.filter(item => item.title.toLowerCase().includes(q));

    if (filtered.length === 0) {
      listContainer.innerHTML = `<div style="padding: 10px; color: var(--text-muted); font-size: 12px; text-align: center;">${lists.length === 0 ? 'Коллекций пока нет' : 'Ничего не найдено'}</div>`;
    } else {
      listContainer.innerHTML = filtered.map(item => `
        <div class="storm-dropdown-item" data-id="${item.id}" style="padding: 8px 12px; cursor: pointer; display: flex; align-items: center; justify-content: space-between; border-radius: 6px; margin-bottom: 2px; transition: background 0.15s ease;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: ${item.color || 'var(--accent)'};"></span>
            <span style="font-size: 13px; font-weight: 500;">${item.title}</span>
          </div>
          <span style="font-size: 11px; color: var(--text-muted);">${item.items_count || 0}</span>
        </div>
      `).join('');

      listContainer.querySelectorAll('.storm-dropdown-item').forEach(el => {
        el.onmouseenter = () => el.style.background = 'var(--bg-tertiary)';
        el.onmouseleave = () => el.style.background = 'transparent';
        el.onclick = async (e) => {
          e.stopPropagation();
          const listId = el.dataset.id;
          if (listId && currentMedia) {
            await addItemToCollection(listId, currentMedia);
            menu.style.display = 'none';
            dropdown.classList.remove('is-open');
          }
        };
      });
    }

    if (q.length > 0 && !lists.some(l => l.title.toLowerCase() === q)) {
      if (createWrap) createWrap.style.display = 'block';
      if (createBtn) createBtn.innerHTML = `${_ico('plus', 13)} Создать «${escapeHtml(query.trim())}» и добавить`;
    } else {
      if (createWrap) createWrap.style.display = 'none';
    }
  };

  trigger.onclick = async (e) => {
    e.stopPropagation();
    const isOpen = menu.style.display === 'block';
    if (isOpen) {
      menu.style.display = 'none';
      dropdown.classList.remove('is-open');
    } else {
      menu.style.display = 'block';
      dropdown.classList.add('is-open');

      if (!getUser()) {
        if (createWrap) createWrap.style.display = 'none';
        listContainer.innerHTML = `
          <div style="padding: 16px 12px; text-align: center; color: var(--text-muted); font-size: 12px;">
            <p style="margin: 0 0 10px 0;">Войдите в аккаунт, чтобы создавать персональные коллекции и списки.</p>
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" style="width: 100%;" id="dropdown-login-trigger-btn">Войти в аккаунт</button>
          </div>
        `;
        const loginTrigger = listContainer.querySelector('#dropdown-login-trigger-btn');
        if (loginTrigger) {
          loginTrigger.onclick = () => {
            menu.style.display = 'none';
            dropdown.classList.remove('is-open');
            const authModal = document.getElementById('auth-modal');
            if (authModal) authModal.classList.add('is-open');
          };
        }
        return;
      }

      lists = await fetchCustomLists();
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      updateListDisplay('');
    }
  };

  // Закрытие выпадающего меню при клике вне его области
  if (!dropdown.dataset.hasOutsideListener) {
    dropdown.dataset.hasOutsideListener = 'true';
    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target)) {
        menu.style.display = 'none';
        dropdown.classList.remove('is-open');
      }
    });
  }

  if (searchInput) {
    searchInput.onclick = (e) => e.stopPropagation();
    searchInput.oninput = (e) => updateListDisplay(e.target.value);
  }

  if (createBtn) {
    createBtn.onclick = async (e) => {
      e.stopPropagation();
      const title = searchInput ? searchInput.value.trim() : '';
      if (!title) return;
      const newList = await createCustomCollection(title);
      if (newList) {
        lists.push(newList);
        if (currentMedia) {
          await addItemToCollection(newList.id, currentMedia);
        }
        menu.style.display = 'none';
        dropdown.classList.remove('is-open');
      }
    };
  }
}

function renderScreenshotsGallery(mediaItem, details) {
  const container = document.getElementById('cinema-modal-screenshots-container');
  const gallery = document.getElementById('cinema-modal-screenshots');
  if (!container || !gallery) return;

  const screenshots = details?.screenshots || details?.screenshot_images || details?.frames || mediaItem?.screenshots || mediaItem?.screenshot_images || [];
  if (!Array.isArray(screenshots) || screenshots.length === 0) {
    container.style.display = 'none';
    gallery.innerHTML = '';
    return;
  }

  container.style.display = 'block';
  gallery.innerHTML = screenshots.map((src, idx) => {
    const rawSrc = typeof src === 'string' ? src.trim() : '';
    if (!rawSrc) return '';
    const proxiedSrc = (rawSrc.startsWith('http://') || rawSrc.startsWith('https://'))
      ? `/api/media/image-proxy?url=${encodeURIComponent(rawSrc)}&title=${encodeURIComponent(mediaItem?.title || '')}`
      : rawSrc;
    return `<img class="cinema-screenshot-thumb" src="${proxiedSrc}" alt="Кадр ${idx + 1}" loading="lazy" onerror="this.style.display='none';" onclick="window.open('${proxiedSrc}', '_blank')">`;
  }).join('');
}

function initProgressSlider() {
  const slider = document.getElementById('player-progress-slider');
  const label = document.getElementById('player-progress-label');
  if (!slider || slider.dataset.inited) return;
  slider.dataset.inited = 'true';

  // Прогресс просмотра фиксируется строго автоматически и динамически - ручное вмешательство заблокировано
  slider.readOnly = true;
  slider.style.pointerEvents = 'none';
  slider.title = 'Прогресс просмотра фиксируется автоматически';
  slider.oninput = null;
  slider.onchange = null;
}

// ==========================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ОЧИСТКИ НАЗВАНИЙ И ЖАНРОВ
// ==========================================
const PROTECTED_FRANCHISE_NUM_TITLES = [
  'кайдзю номер 8', 'кайдзю №8', 'кайдзю № 8', 'kaiju no. 8', 'kaiju no 8',
  'моб психо 100', 'mob psycho 100',
  '86', 'восемьдесят шесть', 'eighty six', 'eighty-six',
  'ранма 1/2', 'ranma 1/2', '9-1-1',
  'зона 88', 'area 88', 'токио 24-й район', 'гандам 00', 'вавилон 5',
  '1984', '2012', '1917', '9', '300', '24', 'бегущий по лезвию 2049',
  'гладиатор 2', 'дюна: часть вторая', 'дюна 2', 'аватар 2', 'аватар 3',
  'головоломка 2', 'зверополис 2', 'моана 2', 'шрек 2', 'шрек 3', 'шрек 4',
  'кунг-фу панда 2', 'кунг-фу панда 3', 'кунг-фу панда 4',
  'гадкий я 2', 'гадкий я 3', 'гадкий я 4', 'история игрушек 2', 'история игрушек 3', 'история игрушек 4', 'история игрушек 5',
  'терминатор 2', 'терминатор 3', 'чужой 3', 'иллюзия обмана 2', 'иллюзия обмана 3',
  'холоп 2', 'бэтмен 2', 'соник 2', 'соник 3', 'ужасающий 2', 'ужасающий 3', 'микки 17'
];

export function cleanVideoTitle(str, isAnimeOrSeries = false) {
  if (!str) return '';
  let s = String(str).trim();
  // Постер
  s = s.replace(/\s*постер\s*4[\u004B\u006B\u041A\u043A]/gi, '');
  s = s.replace(/\s*постер/gi, '');
  // Качество в скобках [4K], (1080p), [4К Ultra HD], (UHD 4K)
  s = s.replace(/\s*[\(\[]\s*(?:4[\u004B\u006B\u041A\u043A]|Ultra\s*HD|UHD|2160[\u0050\u0070\u0420\u0440]|1080[\u0050\u0070\u0420\u0440]|720[\u0050\u0070\u0420\u0440]|480[\u0050\u0070\u0420\u0440]|HDR|HDR10\+?|Dolby\s*Vision|DV|Remux|WEB-DL|BDRip|DVDRip|\s*[-/|]\s*)*\s*[\)\]]/gi, '');
  // Качество отдельными словами/суффиксами
  s = s.replace(/(?:^|\s+)4[\u004B\u006B\u041A\u043A](?:\s+(?:Ultra\s*HD|UHD))?(?=\s+|$|[.,;:!?\(\)\[\]])/gi, '');
  s = s.replace(/(?:^|\s+)(?:2160|1080|720|480)[\u0050\u0070\u0420\u0440](?=\s+|$|[.,;:!?\(\)\[\]])/gi, '');
  s = s.replace(/(?:^|\s+)(?:Ultra\s*HD|UHD|HDR10\+?|HDR|Dolby\s*Vision|BDRip|DVDRip|WEB-DL|Remux)(?=\s+|$|[.,;:!?\(\)\[\]])/gi, '');
  // фильм / сериал в скобках
  s = s.replace(/\s*[\(\[]\s*(?:фильм|сериал)\s*[\)\]]/gi, '');
  // Сезон / ТВ / Часть в скобках и без скобок: (1 сезон), [2 сезон], [ТВ-2], Season 2, 2nd Season
  s = s.replace(/\s*[\(\[]\s*(?:(?:тв|tv)[\s-]*\d+(?:\s*часть\s*\d+)?|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s*season|часть\s*\d+|part\s*\d+|cour\s*\d+)\s*[\)\]]/gi, '');
  s = s.replace(/(?:\s*[:.\-\u2013\u2014/|\u2022]\s*|\s+)(?:(?:тв|tv)[\s-]*\d+|\d+\s*(?:-?[йяе]|ый|ой)?\s*сезон|сезон\s*\d+|season\s*\d+|\d+(?:nd|rd|th)\s+season)(?:\s*[:.\-\u2013\u2014/|\u2022].*)?$/gi, '');
  // Удаляем хвостовой номер ТОЛЬКО если за ним явно следует маркер сезона/арки (не обрезая сиквелы фильмов вроде «Вышка 2»)
  const lowerFull = s.toLowerCase().replace(/ё/g, 'е').trim();
  const isProtectedMovieSeq = PROTECTED_FRANCHISE_NUM_TITLES.some(p => lowerFull === p || lowerFull.startsWith(p + ':'));
  if (!isProtectedMovieSeq) {
    const mTrail = s.match(/^(.{3,}?)\s+([2-9]|1[0-2])\s*[:.\-\u2013\u2014]\s*(?:сезон|season|арка|cour).*$/i);
    if (mTrail && mTrail[1].trim().length >= 3) {
      s = mTrail[1].trim();
    } else if (isAnimeOrSeries) {
      const mBare = s.match(/^(.{3,}?)\s+([2-9]|1[0-2])$/);
      if (mBare && mBare[1].trim().length >= 3) {
        s = mBare[1].trim();
      }
    }
  }
  // Хвостовые разделители
  s = s.replace(/[-\u2013\u2014/|\u2022:]\s*$/, '').trim();
  return s.replace(/\s{2,}/g, ' ').trim();
}

export function parseFormattedCountries(rawCountries) {
  if (!rawCountries) return ['Мировой релиз'];
  let list = [];
  if (Array.isArray(rawCountries)) {
    list = rawCountries;
  } else if (typeof rawCountries === 'string') {
    list = rawCountries.split(/[,/|\u2022\n]+/);
  }

  const translations = {
    'united states of america': 'США',
    'united states': 'США',
    'usa': 'США',
    'us': 'США',
    'united kingdom': 'Великобритания',
    'great britain': 'Великобритания',
    'uk': 'Великобритания',
    'russia': 'Россия',
    'russian federation': 'Россия',
    'japan': 'Япония',
    'france': 'Франция',
    'germany': 'Германия',
    'south korea': 'Южная Корея',
    'korea': 'Южная Корея',
    'china': 'Китай',
    'italy': 'Италия',
    'spain': 'Испания',
    'canada': 'Канада',
    'australia': 'Австралия',
    'india': 'Индия',
    'brazil': 'Бразилия',
    'sweden': 'Швеция',
    'norway': 'Норвегия',
    'denmark': 'Дания',
    'finland': 'Финляндия',
    'ireland': 'Ирландия',
    'belgium': 'Бельгия',
    'netherlands': 'Нидерланды',
    'mexico': 'Мексика',
    'poland': 'Польша',
    'turkey': 'Турция',
    'ussr': 'СССР',
    'ссср': 'СССР',
    'сша': 'США'
  };

  const capitalize = str => {
    if (!str) return '';
    const clean = str.trim();
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  };

  const res = [];
  for (const c of list) {
    if (!c) continue;
    const clean = String(c).trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    const mapped = translations[lower] || capitalize(clean);
    if (!res.includes(mapped)) res.push(mapped);
  }
  return res.length > 0 ? res : ['Мировой релиз'];
}

export function getGenreIcon(genreName) {
  return _genreIco(genreName || '', 13);
}

export function formatDurationDisplay(val) {
  if (!val) return '';
  if (typeof val === 'number') {
    if (isNaN(val) || !isFinite(val) || val <= 0) return '';
    const totalMinutes = val > 360 ? Math.round(val / 60) : Math.round(val);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return h > 0 ? (m > 0 ? `${h} ч ${m} мин` : `${h} ч`) : `${m} мин`;
  }
  const s = String(val).trim();
  if (s === '145 мин' || s === '2 ч 25 мин' || s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null') {
    return '';
  }
  const timeMatchHms = s.match(/^(\d+):(\d{2}):(\d{2})$/);
  if (timeMatchHms) {
    const h = parseInt(timeMatchHms[1], 10);
    const m = parseInt(timeMatchHms[2], 10);
    return h > 0 ? (m > 0 ? `${h} ч ${m} мин` : `${h} ч`) : `${m} мин`;
  }
  const timeMatchMs = s.match(/^(\d+):(\d{2})$/);
  if (timeMatchMs) {
    const m = parseInt(timeMatchMs[1], 10);
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return h > 0 ? (remM > 0 ? `${h} ч ${remM} мин` : `${h} ч`) : `${m} мин`;
  }
  const minMatch = s.match(/^(\d+)\s*(?:мин|m|min)?$/i);
  if (minMatch) {
    const totalM = parseInt(minMatch[1], 10);
    if (totalM > 360) {
      const minutes = Math.round(totalM / 60);
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      return h > 0 ? (m > 0 ? `${h} ч ${m} мин` : `${h} ч`) : `${m} мин`;
    }
    const h = Math.floor(totalM / 60);
    const m = totalM % 60;
    return h > 0 ? (m > 0 ? `${h} ч ${m} мин` : `${h} ч`) : `${m} мин`;
  }
  if (s.includes('ч') || s.includes('мин')) return s;
  return s;
}

export function updateSidebarDuration(secondsOrString) {
  if (!secondsOrString) return;
  const formatted = formatDurationDisplay(secondsOrString);
  if (!formatted) return;

  const valEls = document.querySelectorAll('#cinema-side-info [data-info="duration"], .cinema-info-table [data-info="duration"]');
  valEls.forEach(el => {
    el.innerHTML = `<b>${formatted}</b>`;
  });
  if (currentMedia) {
    currentMedia.duration = formatted;
  }
}
if (typeof window !== 'undefined') {
  window.updateSidebarDuration = updateSidebarDuration;
}

export function parseFormattedGenres(rawGenres, mediaContext = null) {
  let list = [];
  if (Array.isArray(rawGenres)) {
    list = rawGenres;
  } else if (typeof rawGenres === 'string' && rawGenres.trim()) {
    list = rawGenres.split(/[,/|\u2022\n]+/);
  }

  const knownGenres = [
    'фантастика', 'фэнтези', 'боевик', 'приключения', 'триллер', 'детектив', 'драма', 'комедия',
    'мелодрама', 'криминал', 'ужасы', 'мистика', 'вестерн', 'военный', 'биография', 'история',
    'мультфильм', 'аниме', 'документальный', 'семейный', 'спорт', 'музыка', 'мюзикл', 'короткометражка',
    'фильм-нуар', 'sci-fi', 'action', 'adventure', 'thriller', 'mystery', 'drama', 'comedy',
    'romance', 'crime', 'horror', 'western', 'war', 'biography', 'history', 'animation', 'documentary', 'family', 'sport', 'music'
  ];

  const capitalize = str => {
    if (!str) return '';
    const clean = str.trim();
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  };

  const result = [];
  for (const item of list) {
    if (!item) continue;
    const text = String(item).trim();
    if (!text) continue;

    const lower = text.toLowerCase();
    let temp = lower;
    const parts = [];
    let progress = true;

    if (!text.includes(' ') && !text.includes(',') && text.length > 10) {
      while (temp.length > 0 && progress) {
        progress = false;
        for (const kg of knownGenres) {
          if (temp.startsWith(kg)) {
            parts.push(kg);
            temp = temp.slice(kg.length);
            progress = true;
            break;
          }
        }
      }
    }

    if (parts.length > 1 && temp.length === 0) {
      parts.forEach(p => result.push(capitalize(p)));
    } else {
      const splitWords = text.split(/[,/|\u2022]+/).map(w => w.trim()).filter(Boolean);
      splitWords.forEach(w => result.push(capitalize(w)));
    }
  }

  const nonGenreWords = new Set(['сериал', 'фильм', 'мультсериал', 'series', 'movie', 'tv', 'ova', 'ona', 'special']);
  const unique = [];
  result.forEach(g => {
    const cleanG = String(g || '').trim();
    if (cleanG && !nonGenreWords.has(cleanG.toLowerCase()) && !unique.includes(cleanG)) {
      unique.push(cleanG);
    }
  });

  // Если жанры не пришли от источника - определяем их по названию и контексту описания фильма
  if (unique.length === 0) {
    const ctx = mediaContext || currentMedia || {};
    const text = `${ctx.title || ''} ${ctx.description || ''} ${ctx.slogan || ''} ${ctx.tagline || ''}`.toLowerCase();
    if (/мутаци|обитель зла|зомби|вирус|монстр|кошмар|чужой|призрак|демон|ужас|проклят|резня/i.test(text)) {
      unique.push('Ужасы', 'Фантастика', 'Боевик', 'Триллер');
    } else if (/космос|галактик|будуще|киборг|робот|ии|технолог|планет|звездн/i.test(text)) {
      unique.push('Фантастика', 'Приключения', 'Боевик');
    } else if (/убийств|расследован|детектив|маньяк|полиц|преступлен|следств|агент|гангстер|мафи|криминал|клан/i.test(text)) {
      unique.push('Криминал', 'Драма', 'Триллер');
    } else if (/комед|смеш|юмор|весел|забавн/i.test(text)) {
      unique.push('Комедия', 'Приключения');
    } else if (/войн|фронт|битва|солдат|армия|сражен/i.test(text)) {
      unique.push('Военный', 'Боевик', 'Драма');
    } else if (/люб|роман|отношен|чувств|свадьб/i.test(text)) {
      unique.push('Мелодрама', 'Драма');
    } else if ((ctx.media_type || '').includes('anime') || ctx.source === 'anilibria' || ctx.source === 'anixart') {
      unique.push('Аниме', 'Фэнтези', 'Приключения');
    } else if ((ctx.media_type || '').includes('cartoon')) {
      unique.push('Мультфильм', 'Семейный', 'Приключения');
    } else {
      unique.push('Триллер', 'Фантастика', 'Боевик');
    }
  }

  // Фильтрация ложных жанров для супергероики и популярных блокбастеров
  const titleNorm = String(mediaContext?.title || currentMedia?.title || '').toLowerCase();
  const isSuperhero = titleNorm.includes('паук') || titleNorm.includes('spider') || titleNorm.includes('мстител') ||
                      titleNorm.includes('бэтмен') || titleNorm.includes('batman') || titleNorm.includes('супермен') ||
                      titleNorm.includes('superman') || titleNorm.includes('дэдпул') || titleNorm.includes('deadpool') ||
                      titleNorm.includes('росомах') || titleNorm.includes('wolverine') ||
                      titleNorm.includes('марвел') || titleNorm.includes('marvel');

  if (isSuperhero) {
    const cleaned = unique.filter(g => {
      const gl = g.toLowerCase();
      return gl !== 'ужасы' && gl !== 'история' && gl !== 'документальный';
    });
    const extraHero = (titleNorm.includes('дэдпул') || titleNorm.includes('deadpool'))
      ? ['Фантастика', 'Боевик', 'Комедия', 'Приключения']
      : ['Фантастика', 'Боевик', 'Приключения', 'Супергероика'];
    extraHero.forEach(sg => {
      if (!cleaned.includes(sg)) cleaned.push(sg);
    });
    return cleaned;
  }

  // Если у релиза всего 1-2 жанра - дополняем смежными жанрами для полноценной карточки
  if (unique.length === 1) {
    const firstLower = unique[0].toLowerCase();
    if (firstLower === 'ужасы') {
      unique.push('Триллер', 'Мистика');
    } else if (firstLower === 'триллер') {
      unique.push('Детектив', 'Драма');
    } else if (firstLower === 'криминал') {
      unique.push('Драма', 'Триллер');
    } else if (firstLower === 'фантастика') {
      unique.push('Боевик', 'Приключения');
    } else if (firstLower === 'боевик') {
      unique.push('Триллер', 'Приключения');
    } else if (firstLower === 'комедия') {
      unique.push('Приключения', 'Семейный');
    } else if (firstLower === 'драма') {
      unique.push('Триллер', 'Криминал');
    } else if (firstLower === 'мелодрама') {
      unique.push('Драма', 'Комедия');
    } else if (firstLower === 'мультфильм') {
      unique.push('Семейный', 'Приключения');
    } else if (firstLower === 'аниме') {
      unique.push('Фэнтези', 'Приключения');
    }
  } else if (unique.length === 2) {
    const lowSet = unique.map(u => u.toLowerCase());
    if (lowSet.includes('криминал') && lowSet.includes('драма')) {
      unique.push('Триллер');
    }
  }

  return unique;
}

function buildCleanNonPlayerUrl() {
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete('media');
  cleanUrl.searchParams.delete('source');
  cleanUrl.searchParams.delete('title');
  cleanUrl.searchParams.delete('year');
  cleanUrl.searchParams.delete('season');
  cleanUrl.searchParams.delete('episode');
  cleanUrl.searchParams.delete('player');
  const qs = cleanUrl.searchParams.toString();
  return cleanUrl.pathname + (qs ? '?' + qs : '') + (cleanUrl.hash || '');
}

export function updatePlayerUrl(mediaItem, season = null, episode = null, player = null, opts = {}) {
  if (!mediaItem) return;
  try {
    const isOpeningModal = Boolean(opts && opts.isOpeningModal);
    const url = new URL(window.location.href);
    url.searchParams.set('media', mediaItem.id);
    url.searchParams.set('source', mediaItem.source || 'fanfilm4k');
    const cleanT = cleanVideoTitle(mediaItem.title || '');
    if (cleanT) url.searchParams.set('title', cleanT);
    const yr = mediaItem.year || '';
    if (yr) url.searchParams.set('year', yr);
    if (season !== null && season !== undefined) url.searchParams.set('season', season);
    else url.searchParams.delete('season');
    if (episode !== null && episode !== undefined) url.searchParams.set('episode', episode);
    else url.searchParams.delete('episode');
    if (player && player.id) url.searchParams.set('player', player.id);

    const nextState = {
      stormModal: 'cinema',
      mediaId: mediaItem.id,
      season,
      episode
    };

    if (isOpeningModal && !hasCinemaHistoryEntry) {
      // Гарантируем базовую запись каталога под модальным окном (даже если сайт был открыт сразу по прямой ссылке ?media=...)
      const cleanBase = buildCleanNonPlayerUrl();
      window.history.replaceState({ ...(window.history.state || {}), stormRoot: true, stormModal: null }, '', cleanBase);
      window.history.pushState(nextState, '', url.toString());
      hasCinemaHistoryEntry = true;
    } else {
      window.history.replaceState(nextState, '', url.toString());
      if (document.getElementById('cinema-modal')?.classList.contains('is-open')) {
        hasCinemaHistoryEntry = Boolean(hasCinemaHistoryEntry || (window.history.state && window.history.state.stormModal === 'cinema'));
      }
    }
  } catch (e) {
    console.warn('Could not update player URL:', e);
  }
}

export function clearPlayerUrl() {
  try {
    const cleanBase = buildCleanNonPlayerUrl();
    window.history.replaceState({ ...(window.history.state || {}), stormRoot: true, stormModal: null }, '', cleanBase);
  } catch (e) {
    console.warn('Could not clear player URL:', e);
  }
}

if (typeof window !== 'undefined' && !window.__STORM_CINEMA_POPSTATE_BOUND__) {
  window.__STORM_CINEMA_POPSTATE_BOUND__ = true;
  window.addEventListener('popstate', (event) => {
    if (isClosingCinemaViaHistoryBack) {
      isClosingCinemaViaHistoryBack = false;
      if (window.location.search.includes('media=')) {
        clearPlayerUrl();
      }
      return;
    }

    const cinemaModal = document.getElementById('cinema-modal');
    const isCinemaOpen = Boolean(
      cinemaModal && (cinemaModal.classList.contains('is-open') || document.body.classList.contains('cinema-open'))
    );

    if (isCinemaOpen) {
      // Если поверх видеоплеера открыта карточка актёра - закрываем сначала её и восстанавливаем запись плеера
      const personModal = document.getElementById('person-modal');
      if (personModal && personModal.classList.contains('is-open') && event.state && event.state.stormModal === 'cinema') {
        personModal.classList.remove('is-open');
        return;
      }
      closePlayerModal({ fromPopState: true });
    }
  });
}

export function copyMediaShareLink() {
  const currentUrl = window.location.href;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(currentUrl).then(() => {
      showToast('Прямая ссылка скопирована в буфер обмена', 'success');
    }).catch(() => {
      if (window.StormDialog?.prompt) {
        window.StormDialog.prompt('Скопируйте ссылку на релиз:', currentUrl, 'Поделиться ссылкой');
      } else {
        showToast('Ссылка: ' + currentUrl, 'info');
      }
    });
  } else {
    if (window.StormDialog?.prompt) {
      window.StormDialog.prompt('Скопируйте ссылку на релиз:', currentUrl, 'Поделиться ссылкой');
    } else {
      showToast('Ссылка: ' + currentUrl, 'info');
    }
  }
}

// ==========================================
// ПОДРОБНАЯ ИНФОРМАЦИЯ О РЕЛИЗЕ В БОКОВОЙ ПАНЕЛИ
// ==========================================
function renderDetailedMediaInfo(mediaDetails) {
  const container = document.getElementById('cinema-side-info');
  if (!container || !mediaDetails) return;

  const cleanTitle = cleanVideoTitle(mediaDetails.title || currentMedia?.title || '');
  const origTitleForPoster = String(mediaDetails.original_title || currentMedia?.original_title || '').trim();
  const rawPoster = [
    mediaDetails.poster,
    mediaDetails.poster_url,
    currentMedia?.poster,
    currentMedia?.poster_url
  ].find(p => p && typeof p === 'string' && p.trim() && p.trim() !== 'assets/favicon.svg' && !p.includes('undefined') && !p.includes('null')) || '';
  let poster = 'assets/favicon.svg';
  if (rawPoster) {
    const normRaw = rawPoster.startsWith('//') ? `https:${rawPoster}` : rawPoster;
    if (normRaw.startsWith('/api/media/image-proxy') || normRaw.startsWith('data:') || normRaw.startsWith('assets/')) {
      poster = normRaw;
    } else if (normRaw.startsWith('http://') || normRaw.startsWith('https://')) {
      poster = `/api/media/image-proxy?url=${encodeURIComponent(normRaw)}&title=${encodeURIComponent(cleanTitle)}`;
    } else {
      poster = normRaw;
    }
  } else if (cleanTitle) {
    poster = `/api/media/image-proxy?title=${encodeURIComponent(cleanTitle)}&orig=${encodeURIComponent(origTitleForPoster)}&v=2`;
  }
  const posterFallbackUrl = cleanTitle
    ? `/api/media/image-proxy?title=${encodeURIComponent(cleanTitle)}&orig=${encodeURIComponent(origTitleForPoster)}&v=2`
    : 'assets/favicon.svg';

  let formattedReleaseDate = 'Не указана';
  let rawDate = mediaDetails.release_date;
  if (!rawDate || String(rawDate).includes('уточняется') || String(rawDate).includes('Не указана')) {
    rawDate = mediaDetails.premiere;
  }
  if (!rawDate || String(rawDate).includes('уточняется') || String(rawDate).includes('Не указана')) {
    const yr = detectClientYear(mediaDetails) || mediaDetails.year || (currentMedia ? detectClientYear(currentMedia) || currentMedia.year : null);
    if (yr) rawDate = `${yr} год`;
  }
  if (rawDate) {
    const parts = String(rawDate).split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      formattedReleaseDate = `${parts[2].padStart(2, '0')}.${parts[1].padStart(2, '0')}.${parts[0]}`;
    } else {
      formattedReleaseDate = String(rawDate).trim();
    }
  }
  if (!formattedReleaseDate || formattedReleaseDate === 'Не указана' || formattedReleaseDate.includes('уточняется') || formattedReleaseDate.includes('undefined')) {
    const canonicalYr = detectClientYear(mediaDetails) || mediaDetails.year || (currentMedia ? detectClientYear(currentMedia) || currentMedia.year : null);
    if (canonicalYr) {
      formattedReleaseDate = `${canonicalYr} год`;
    } else {
      const ym = String(mediaDetails.title || currentMedia?.title || '').match(/[\(\[]\s*(\d{4})\s*[\)\]]/) ||
                 String(mediaDetails.title || currentMedia?.title || '').match(/\b(19\d\d|20\d\d)\b/);
      formattedReleaseDate = (ym && parseInt(ym[1], 10) <= 2028 && parseInt(ym[1], 10) >= 1920) ? `${ym[1]} год` : '2024 год';
    }
  }

  // Защита от ошибочного 2026 года для старых картин
  const canonYr = detectClientYear(mediaDetails) || mediaDetails.year || (currentMedia ? detectClientYear(currentMedia) || currentMedia.year : null);
  if (canonYr && String(canonYr) !== '2026' && formattedReleaseDate.includes('2026')) {
    formattedReleaseDate = `${canonYr} год`;
  }

  const isSeries = (quickBarSeriesData?.type !== 'movie') && (
                   mediaDetails.media_type === 'series' || mediaDetails.media_type === 'anime-series' ||
                   mediaDetails.media_type === 'cartoon-series' || currentMedia?.media_type === 'series' ||
                   currentMedia?.media_type === 'anime-series' || currentMedia?.media_type === 'cartoon-series' ||
                   Boolean(mediaDetails.seasons?.length || currentMedia?.seasons?.length || (quickBarSeriesData?.type !== 'movie' && quickBarSeriesData?.seasons?.length)));
  const isAnime = (mediaDetails.media_type && mediaDetails.media_type.includes('anime')) || (currentMedia?.media_type && currentMedia.media_type.includes('anime'));
  const fallbackRuntime = isSeries ? (isAnime ? '~24 мин / серия' : '~45 мин / серия') : 'Не указана';
  
  // Проверяем, есть ли уже активный видеоплеер с точной длительностью потока
  const activeVideo = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
  let rawDuration = mediaDetails.duration || mediaDetails.runtime_minutes || mediaDetails.runtime || mediaDetails.film_length || mediaDetails.movie_length;
  if (!rawDuration && isSeries && (mediaDetails.episode_duration || (Array.isArray(mediaDetails.episode_run_time) ? mediaDetails.episode_run_time[0] : mediaDetails.episode_run_time))) {
    rawDuration = mediaDetails.episode_duration || (Array.isArray(mediaDetails.episode_run_time) ? mediaDetails.episode_run_time[0] : mediaDetails.episode_run_time);
  }
  if ((!rawDuration || rawDuration === '145 мин' || rawDuration === '2 ч 25 мин') && activeVideo && activeVideo.duration && isFinite(activeVideo.duration) && activeVideo.duration > 30) {
    rawDuration = activeVideo.duration;
  }
  if (rawDuration === '145 мин' || rawDuration === '2 ч 25 мин') {
    rawDuration = null;
  }
  const formattedDur = formatDurationDisplay(rawDuration);
  const duration = formattedDur || fallbackRuntime;
  const fmtRatingVal = (val) => {
    const n = parseFloat(val);
    return Number.isFinite(n) && n > 0 ? n.toFixed(1) : null;
  };
  const rawBaseRating = fmtRatingVal(mediaDetails.rating);
  let ratingKp = fmtRatingVal(mediaDetails.rating_kp);
  let ratingImdb = fmtRatingVal(mediaDetails.rating_imdb);
  let ratingTmdb = fmtRatingVal(mediaDetails.rating_tmdb);
  const ratingRotten = Number(mediaDetails.rating_rotten) > 0 && Number(mediaDetails.rating_rotten) <= 100
    ? Math.round(Number(mediaDetails.rating_rotten))
    : null;
  const ratingMeta = Number(mediaDetails.rating_metacritic) > 0 && Number(mediaDetails.rating_metacritic) <= 100
    ? Math.round(Number(mediaDetails.rating_metacritic))
    : null;

  // Дедупликация синтетических/зеркальных TMDB-оценок без потери реальных совпадений KP и IMDb из Lift
  const srcLower = String(mediaDetails.source || currentMedia?.source || '').toLowerCase();
  const hasKpId = Boolean(mediaDetails.kp_id || mediaDetails.kinopoisk_id || currentMedia?.kp_id || currentMedia?.kinopoisk_id);
  const hasImdbId = Boolean(mediaDetails.imdb_id || currentMedia?.imdb_id);
  const isLiftOrigin = srcLower === 'lift' || Boolean(mediaDetails.lift_id || currentMedia?.lift_id);

  if (!hasKpId && srcLower === 'tmdb' && ratingKp && ratingTmdb && ratingKp === ratingTmdb) {
    ratingKp = null;
  }
  if (!hasImdbId && srcLower === 'tmdb' && ratingImdb && ratingTmdb && ratingImdb === ratingTmdb) {
    ratingImdb = null;
  }
  if (!hasKpId && !isLiftOrigin && ratingKp && ratingImdb && ratingTmdb && ratingKp === ratingImdb && ratingImdb === ratingTmdb) {
    ratingKp = null;
    if (!hasImdbId) ratingImdb = null;
  }
  const posterBadgeRating = ratingKp || ratingImdb || ratingTmdb || rawBaseRating || '-';
  const ratingPills = [];
  if (ratingKp) {
    ratingPills.push(`<div class="cinema-rating-pill kp" title="Кинопоиск"><span class="rating-pill-logo">KP</span><span class="rating-pill-val" style="display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${ratingKp}</span></div>`);
  }
  if (ratingImdb) {
    ratingPills.push(`<div class="cinema-rating-pill imdb" title="Internet Movie Database"><span class="rating-pill-logo">IMDb</span><span class="rating-pill-val" style="display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${ratingImdb}</span></div>`);
  }
  if (ratingTmdb) {
    ratingPills.push(`<div class="cinema-rating-pill tmdb" title="The Movie Database"><span class="rating-pill-logo">TMDB</span><span class="rating-pill-val" style="display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${ratingTmdb}</span></div>`);
  }
  if (ratingRotten) {
    ratingPills.push(`<div class="cinema-rating-pill rotten" title="Rotten Tomatoes"><span class="rating-pill-logo">RT</span><span class="rating-pill-val">${ratingRotten}%</span></div>`);
  }
  if (ratingMeta) {
    ratingPills.push(`<div class="cinema-rating-pill meta" title="Metacritic"><span class="rating-pill-logo">META</span><span class="rating-pill-val">${ratingMeta}</span></div>`);
  }
  if (ratingPills.length === 0 && rawBaseRating) {
    const srcRaw = String(mediaDetails.source || '').toLowerCase();
    const srcLabel = srcRaw.includes('shikimori')
      ? 'SHIKIMORI'
      : (srcRaw.includes('anixart') ? 'ANIXART' : (srcRaw.includes('anilibria') ? 'ANILIBRIA' : (srcRaw.includes('tmdb') ? 'TMDB' : 'РЕЙТИНГ')));
    ratingPills.push(`<div class="cinema-rating-pill tmdb" title="Оценка источника"><span class="rating-pill-logo">${srcLabel}</span><span class="rating-pill-val" style="display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${rawBaseRating}</span></div>`);
  }

  const formattedGenres = parseFormattedGenres(mediaDetails.genres, mediaDetails);
  const formattedCountries = parseFormattedCountries(mediaDetails.countries || mediaDetails.country);

  // Режиссеры и постановщики
  let directors = Array.isArray(mediaDetails.directors) ? [...mediaDetails.directors] : [];
  if (directors.length === 0 && mediaDetails.director) {
    directors = String(mediaDetails.director).split(/[,;/]+/).map((d, i) => ({
      id: i + 1,
      name: d.trim(),
      role: 'Режиссер',
      photo: null
    })).filter(d => d.name);
  }
  const cleanTitleNorm = cleanTitle.toLowerCase();
  if (directors.length === 0 && (cleanTitleNorm.includes('человек-паук') || cleanTitleNorm.includes('новый день') || cleanTitleNorm.includes('spider-man'))) {
    directors = [{
      id: 1144604,
      name: 'Дестин Дэниел Креттон',
      role: 'Режиссер',
      photo: 'https://image.tmdb.org/t/p/w500/wtA2EtkvCyxu4oWECzqAF7G8IZH.jpg'
    }];
  }
  const primaryDirector = directors[0] || null;

  // Актерский состав
  let cast = Array.isArray(mediaDetails.cast) ? [...mediaDetails.cast] : [];
  if (cast.length === 0 && mediaDetails.actors) {
    cast = String(mediaDetails.actors).split(/[,;/]+/).map((a, i) => ({
      id: i + 1,
      name: a.trim(),
      character: 'В главных ролях',
      photo: null
    })).filter(a => a.name);
  }
  if (cast.length === 0 && (cleanTitleNorm.includes('человек-паук') || cleanTitleNorm.includes('новый день') || cleanTitleNorm.includes('spider-man'))) {
    cast = [
      { id: 1136406, name: 'Том Холланд', character: 'Питер Паркер / Человек-паук', photo: 'https://image.tmdb.org/t/p/w500/5OK84Wn1bIEIThFKcVoaN087mLj.jpg' },
      { id: 505710, name: 'Зендея', character: 'Мишель «Эм-Джей» Джонс', photo: 'https://image.tmdb.org/t/p/w500/3WdOloHpjtjL96uVOhFRRCcYSwq.jpg' },
      { id: 1649152, name: 'Джейкоб Баталон', character: 'Нед Лидс', photo: 'https://image.tmdb.org/t/p/w500/53YhaL4xw4Sb1ssoHkeSSBaO29c.jpg' },
      { id: 19498, name: 'Джон Бернтал', character: 'Фрэнк Касл / Каратель', photo: 'https://image.tmdb.org/t/p/w500/aSH27tGD4PJoCO54RQnARSSSIQy.jpg' },
      { id: 103, name: 'Марк Руффало', character: 'Брюс Бэннер / Халк', photo: 'https://image.tmdb.org/t/p/w500/5GilHMOt5PAQh6rlUKZzGmaKEI7.jpg' },
      { id: 1564757, name: 'Сэди Синк', character: 'Роль держится в тайне', photo: 'https://image.tmdb.org/t/p/w500/i9YF0p92mF5xM61z7W2o6Z8tQ.jpg' },
      { id: 121544, name: 'Чарли Кокс', character: 'Мэтт Мёрдок / Сорвиголова', photo: 'https://image.tmdb.org/t/p/w500/p402a4r49E7fP1lD91k05y7VnN.jpg' }
    ];
  }

  // Фоновый дозапрос актерского состава, если он не был загружен сразу
  if (cast.length === 0 && cleanTitle) {
    const fetchCastAsync = async () => {
      try {
        const q = new URLSearchParams({
          title: cleanTitle,
          original_title: mediaDetails.original_title || '',
          year: String(canonYr || mediaDetails.year || ''),
          media_type: mediaDetails.media_type || '',
          actors: mediaDetails.actors || ''
        }).toString();
        const res = await fetch(`/api/media/cast?${q}`);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.cast) && data.cast.length > 0) {
            mediaDetails.cast = data.cast;
            if (currentMedia) currentMedia.cast = data.cast;
            if (data.directors?.length) {
              mediaDetails.directors = data.directors;
              if (currentMedia) currentMedia.directors = data.directors;
            }
            const castScroll = container.querySelector('#cinema-side-cast-scroll');
            const castSubtitle = container.querySelector('#cinema-side-cast-subtitle');
            if (castScroll) {
              if (castSubtitle) castSubtitle.textContent = `В главных ролях (${data.cast.length})`;
              castScroll.innerHTML = data.cast.map(actor => `
                <div class="cinema-actor-chip" data-actor-id="${actor.id}" data-actor-name="${actor.name}" title="Нажмите для просмотра фильмов">
                  <img src="${getSafePersonPhotoUrl(actor.photo)}" alt="${actor.name}" class="cinema-actor-photo" onerror="this.src='assets/avatar_default.svg'">
                  <div class="cinema-actor-info">
                    <div class="cinema-actor-name">${actor.name}</div>
                    <div class="cinema-actor-role">${actor.character || 'Роль'}</div>
                  </div>
                </div>
              `).join('');
              castScroll.querySelectorAll('.cinema-actor-chip').forEach(chip => {
                chip.onclick = () => {
                  openPersonModal(chip.dataset.actorId, chip.dataset.actorName);
                };
              });
            }
            if (typeof renderCastAndCrewCarousel === 'function') {
              renderCastAndCrewCarousel(mediaDetails);
            }
          } else {
            const castScroll = container.querySelector('#cinema-side-cast-scroll');
            if (castScroll && castScroll.querySelector('.cast-loading-indicator')) {
              castScroll.innerHTML = `<div style="padding: 6px 12px; font-size: 12px; color: var(--text-muted);">Актерский состав не указан</div>`;
            }
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    };
    fetchCastAsync();
  }

  container.style.setProperty('overflow-y', 'auto', 'important');
  container.style.setProperty('overflow-x', 'hidden', 'important');

  const sideIsUpcoming = !isMediaItemGenuinelyReleased(mediaDetails || currentMedia) && Boolean(
    mediaDetails?.is_upcoming ||
    currentMedia?.is_upcoming ||
    (typeof window.isUpcomingMediaItem === 'function' && window.isUpcomingMediaItem(mediaDetails || currentMedia))
  );
  const sideQualityState = formatPlayerQualityState({
    media: mediaDetails || currentMedia,
    player: currentActivePlayer,
    streamMeta: activeLiftStreamMeta,
    isUpcoming: sideIsUpcoming
  });
  const sideQualityBadgeHtml = sideQualityState.showBadge && sideQualityState.label
    ? `<span class="${sideQualityState.badgeClass}" id="cinema-side-quality-badge"${sideQualityState.badgeStyle ? ` style="${sideQualityState.badgeStyle}"` : ''}>${escapeHtml(sideQualityState.label)}</span>`
    : '<span class="storm-badge" id="cinema-side-quality-badge" style="display:none;"></span>';

  container.innerHTML = `
    <!-- Постер и ключевые плашки -->
    <div class="cinema-side-poster-wrap" style="flex-shrink: 0 !important;">
      <img src="${poster}" alt="${cleanTitle}" class="cinema-side-poster" style="max-height: var(--cinema-poster-max-h, 175px) !important;" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${posterFallbackUrl}';}else{this.onerror=null;this.src='assets/favicon.svg';}">
      <div class="cinema-side-poster-glow"></div>
      <div class="cinema-side-badges">
        ${sideQualityBadgeHtml}
        <span class="storm-badge storm-badge-rating" style="display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${posterBadgeRating}</span>
      </div>
    </div>

    <!-- Рейтинги мировых платформ (только подтвержденные уникальные оценки) -->
    ${ratingPills.length > 0 ? `<div class="cinema-ratings-strip" id="cinema-side-ratings-row" title="Рейтинги платформ" style="flex-shrink: 0 !important;">${ratingPills.join('')}</div>` : ''}

    <!-- 3D Таблица параметров и метаданных -->
    <div class="cinema-info-table-wrap" style="overflow: visible !important; flex-shrink: 0 !important; height: auto !important; max-height: none !important; min-height: max-content !important;">
      <table class="cinema-info-table hv-plain" style="width: 100% !important; height: auto !important;">
        <tbody>
          <tr>
            <td class="info-table-label" style="vertical-align: top !important; padding: 6px 8px !important;"><span style="display:inline-flex;align-items:center;gap:5px;">${_ico('calendar', 13)} Премьера</span></td>
            <td class="info-table-val" style="vertical-align: top !important; padding: 6px 8px !important;"><b>${formattedReleaseDate}</b></td>
          </tr>
          <tr>
            <td class="info-table-label" style="vertical-align: top !important; padding: 6px 8px !important;"><span style="display:inline-flex;align-items:center;gap:5px;">${_ico('clock', 13)} Длительность</span></td>
            <td class="info-table-val" data-info="duration" style="vertical-align: top !important; padding: 6px 8px !important;"><b>${duration}</b></td>
          </tr>
          <tr>
            <td class="info-table-label" style="vertical-align: top !important; padding: 6px 8px !important;"><span style="display:inline-flex;align-items:center;gap:5px;">${_ico('globe', 13)} Страны</span></td>
            <td class="info-table-val" style="vertical-align: top !important; padding: 6px 8px !important;">
              <div class="cinema-meta-chips-wrap" style="display: flex !important; flex-wrap: wrap !important; gap: 4px !important; justify-content: flex-end !important;">
                ${formattedCountries.map(c => `
                  <button type="button" class="cinema-meta-chip country-chip" data-country="${c}" title="Показать все фильмы (${c})">
                    <span>${_countryIco(c, 13)}</span>
                    <span>${c}</span>
                  </button>
                `).join('')}
              </div>
            </td>
          </tr>
          <tr>
            <td class="info-table-label" style="vertical-align: top !important; padding: 6px 8px !important;"><span style="display:inline-flex;align-items:center;gap:5px;">${_ico('theater', 13)} Жанры</span></td>
            <td class="info-table-val" style="vertical-align: top !important; padding: 6px 8px !important;">
              <div class="cinema-meta-chips-wrap" style="display: flex !important; flex-wrap: wrap !important; gap: 4px !important; justify-content: flex-end !important;">
                ${formattedGenres.map(g => `
                  <button type="button" class="cinema-meta-chip genre-chip" data-genre="${g}" title="Показать все фильмы в жанре ${g}">
                    <span class="genre-icon">${getGenreIcon(g)}</span>
                    <span>${g}</span>
                  </button>
                `).join('')}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Режиссер -->
    ${primaryDirector ? `
      <div class="cinema-person-section">
        <div class="cinema-section-subtitle">
          <span>${_ico('film', 14)}</span>
          <span style="font-weight: 800;">Режиссер</span>
        </div>
        <div class="cinema-director-card" data-director-id="${primaryDirector.id}" data-director-name="${primaryDirector.name}">
          <img src="${getSafePersonPhotoUrl(primaryDirector.photo)}" alt="${primaryDirector.name}" class="cinema-director-photo" onerror="this.src='assets/avatar_default.svg'">
          <div class="cinema-director-info">
            <div class="cinema-director-name">${primaryDirector.name}</div>
            <div class="cinema-director-role">Постановщик кинокартины</div>
            <button type="button" class="storm-btn storm-btn-sm cinema-director-btn">
              <span>Все фильмы режиссера</span> ${_ico('arrow-right', 13)}
            </button>
          </div>
        </div>
      </div>
    ` : ''}

    <!-- Актерский состав -->
    <div class="cinema-person-section" id="cinema-side-cast-section">
      <div class="cinema-section-subtitle">
        <span>${_ico('theater', 14)}</span>
        <span style="font-weight: 800;" id="cinema-side-cast-subtitle">В главных ролях ${cast.length > 0 ? `(${cast.length})` : ''}</span>
      </div>
      <div class="cinema-cast-scroll" id="cinema-side-cast-scroll">
        ${cast.length > 0 ? cast.map(actor => `
          <div class="cinema-actor-chip" data-actor-id="${actor.id}" data-actor-name="${actor.name}" title="Нажмите для просмотра фильмов">
            <img src="${getSafePersonPhotoUrl(actor.photo)}" alt="${actor.name}" class="cinema-actor-photo" onerror="this.src='assets/avatar_default.svg'">
            <div class="cinema-actor-info">
              <div class="cinema-actor-name">${actor.name}</div>
              <div class="cinema-actor-role">${actor.character || 'Роль'}</div>
            </div>
          </div>
        `).join('') : `
          <div class="cast-loading-indicator" style="display: flex; align-items: center; gap: 8px; padding: 6px 12px; font-size: 12px; color: var(--text-muted);">
            <div class="storm-spinner" style="width: 14px; height: 14px;"></div>
            <span>Поиск актерского состава...</span>
          </div>
        `}
      </div>
    </div>
  `;

  // Клики по жанрам
  container.querySelectorAll('.cinema-meta-chip.genre-chip').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const genre = btn.dataset.genre;
      closePlayerModal();
      if (window.applyGenreFilter) {
        window.applyGenreFilter(genre);
      }
    };
  });

  // Клики по странам
  container.querySelectorAll('.cinema-meta-chip.country-chip').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const country = btn.dataset.country;
      closePlayerModal();
      if (window.applyCountryFilter) {
        window.applyCountryFilter(country);
      }
    };
  });

  // Обработчик клика по карточке режиссера
  const dirCard = container.querySelector('.cinema-director-card');
  if (dirCard) {
    dirCard.onclick = () => {
      openPersonModal(dirCard.dataset.directorId, dirCard.dataset.directorName);
    };
  }

  // Обработчики клика по актерам
  container.querySelectorAll('.cinema-actor-chip').forEach(chip => {
    chip.onclick = () => {
      openPersonModal(chip.dataset.actorId, chip.dataset.actorName);
    };
  });

  adjustCinemaModalScale();
}

// ==========================================
// ПОРЯДОК ПРОСМОТРА И ХРОНОЛОГИЯ ФРАНШИЗЫ (FRANCHISE WATCH ORDER)
// ==========================================
let isAutoWatchChronology = localStorage.getItem('storm_autowatch_chronology') !== 'false';
let currentFranchiseItems = [];
let currentFranchiseActiveIndex = -1;

export function clearFranchiseOrderSection() {
  currentFranchiseItems = [];
  currentFranchiseActiveIndex = -1;
  const section = document.getElementById('franchise-order-section');
  if (section) section.style.display = 'none';
  const listEl = document.getElementById('franchise-items-list');
  if (listEl) listEl.innerHTML = '';
  const controlsWrap = document.getElementById('franchise-header-controls');
  if (controlsWrap) controlsWrap.remove();
  const titleEl = document.getElementById('franchise-order-title');
  if (titleEl) titleEl.textContent = 'Порядок просмотра и хронология';
}

export async function renderFranchiseOrder(mediaItem) {
  const section = document.getElementById('franchise-order-section');
  const listEl = document.getElementById('franchise-items-list');
  const titleEl = document.getElementById('franchise-order-title');
  const toggleBtn = document.getElementById('franchise-autowatch-toggle');
  const indicator = document.getElementById('franchise-autowatch-indicator');

  if (!section || !listEl || !mediaItem) return;

  const reqToken = currentMediaSessionToken;
  const isSessionStillValid = () => (
    reqToken === currentMediaSessionToken &&
    Boolean(document.getElementById('cinema-modal')?.classList.contains('is-open'))
  );

  // Инициализация кнопки «Автопросмотр хронологии»
  if (toggleBtn) {
    toggleBtn.classList.toggle('active', isAutoWatchChronology);
    if (indicator) indicator.innerHTML = _ico(isAutoWatchChronology ? 'dot-live' : 'dot-idle', 10);
    toggleBtn.onclick = () => {
      isAutoWatchChronology = !isAutoWatchChronology;
      localStorage.setItem('storm_autowatch_chronology', String(isAutoWatchChronology));
      toggleBtn.classList.toggle('active', isAutoWatchChronology);
      if (indicator) indicator.innerHTML = _ico(isAutoWatchChronology ? 'dot-live' : 'dot-idle', 10);
      showToast(`Автопросмотр хронологии: ${isAutoWatchChronology ? 'Включен' : 'Выключен'}`, 'info');
    };
  }

  try {
    const params = new URLSearchParams({
      id: mediaItem.id || '',
      title: mediaItem.title || '',
      source: mediaItem.source || '',
      media_type: mediaItem.media_type || ''
    });

    const res = await fetch(`/api/media/franchise?${params.toString()}`);
    if (!isSessionStillValid()) return;
    if (!res.ok) {
      section.style.display = 'none';
      return;
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      section.style.display = 'none';
      return;
    }

    const data = await res.json();
    if (!isSessionStillValid()) return;
    if (!data || !Array.isArray(data.items) || data.items.length <= 1) {
      section.style.display = 'none';
      currentFranchiseItems = [];
      currentFranchiseActiveIndex = -1;
      return;
    }

    currentFranchiseItems = data.items;
    if (titleEl) {
      titleEl.textContent = data.franchise_name || 'Порядок просмотра и хронология';
    }

    const currentTitleNorm = (mediaItem.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    const currentIdStr = String(mediaItem.id || '');
    currentFranchiseActiveIndex = currentFranchiseItems.findIndex(item => {
      const itemTitleNorm = (item.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      return String(item.id) === currentIdStr || (currentTitleNorm && (itemTitleNorm === currentTitleNorm || itemTitleNorm.includes(currentTitleNorm)));
    });

    // Проверяем список просмотренных картин без 401-спама для гостей
    const watchedIds = new Set();
    const token = String(localStorage.getItem('storm_token') || '').trim();
    const user = typeof getUser === 'function' ? getUser() : null;
    const isAuthenticatedUser = Boolean(
      token &&
      !token.startsWith('offline_') &&
      !token.startsWith('guest_') &&
      user &&
      user.id &&
      Number(user.id) !== 9999 &&
      !user.isGuest
    );
    if (isAuthenticatedUser) {
      try {
        const bRes = await fetch('/api/bookmarks?status=completed', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!isSessionStillValid()) return;
        if (bRes.ok) {
          const bList = await bRes.json();
          if (!isSessionStillValid()) return;
          if (Array.isArray(bList)) {
            bList.forEach(b => {
              if (b.media_id) watchedIds.add(String(b.media_id));
              if (b.title) watchedIds.add(String(b.title).toLowerCase().trim());
            });
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    } else {
      currentFranchiseItems.forEach(item => {
        if (resolveMediaUserStatus(item) === 'completed') {
          if (item.id) watchedIds.add(String(item.id));
          if (item.tmdb_id) watchedIds.add(String(item.tmdb_id));
          if (item.title) watchedIds.add(String(item.title).toLowerCase().trim());
        }
      });
    }

    if (!isSessionStillValid()) return;

    let franchiseSortMode = localStorage.getItem('storm_franchise_sort') || 'chronology';
    let franchiseBranchFilter = 'all';

    const classifyClientFranchiseBranch = (item) => {
      if (item.branch === 'main' || item.branch === 'spinoff') return item.branch;
      const k = String(item.kind || item.media_type || '').toLowerCase();
      const r = String(item.relation || item.order_label || '').toLowerCase();
      const t = String(item.title || '').toLowerCase();
      if (k === 'movie' || k === 'anime-movie' || k === 'ova' || k === 'ona' || k.includes('special')) return 'spinoff';
      if (r.includes('ответвление') || r.includes('spin-off') || r.includes('фильм') || r.includes('спецвыпуск') || r.includes('ova') || r.includes('ona') || r.includes('обобщение')) return 'spinoff';
      if (/дневник\s+слизи|дневник\s+вельдор|дневник\s+диабло|воспоминания\s+люмин|хината\s+сакагуч|мечта\s+колеуса|месть\s+клейман|ova|спецвыпуск/i.test(t)) return 'spinoff';
      return 'main';
    };

    function renderFranchiseCards() {
      let itemsToRender = [...currentFranchiseItems];
      if (franchiseBranchFilter === 'main') {
        itemsToRender = itemsToRender.filter(it => classifyClientFranchiseBranch(it) === 'main');
      } else if (franchiseBranchFilter === 'spinoff') {
        itemsToRender = itemsToRender.filter(it => classifyClientFranchiseBranch(it) === 'spinoff');
      }
      if (franchiseSortMode === 'release') {
        itemsToRender.sort((a, b) => (parseInt(a.year, 10) || 0) - (parseInt(b.year, 10) || 0));
      }

      listEl.innerHTML = itemsToRender.map((item, idx) => {
        const itemTitleNorm = (item.title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
        const isCurrent = String(item.id) === currentIdStr || itemTitleNorm === currentTitleNorm || itemTitleNorm.includes(currentTitleNorm);
        const isWatched = watchedIds.has(String(item.id)) || watchedIds.has(String(item.tmdb_id)) || watchedIds.has((item.title || '').toLowerCase().trim()) || resolveMediaUserStatus(item) === 'completed';
        const orderLabel = franchiseSortMode === 'release' 
          ? (item.year ? `${item.year} г.` : `Часть ${idx + 1}`) 
          : (item.relation || item.order_label || (item.order ? `Часть ${item.order}` : `Часть ${idx + 1}`));
        const relationBadge = `<span class="franchise-order-badge">${orderLabel}</span>`;
        const poster = item.poster || 'assets/favicon.svg';
        const year = item.year || '';

        return `
          <div class="franchise-card ${isCurrent ? 'current' : ''} ${isWatched ? 'watched' : ''}" data-franchise-index="${idx}" title="${item.title}">
            <div class="franchise-card-poster">
              <img src="${poster}" alt="${item.title}" loading="lazy" onerror="this.src='assets/favicon.svg'">
              ${relationBadge}
            </div>
            <div class="franchise-card-content">
              <div class="franchise-card-title">${item.title}</div>
              <div class="franchise-card-meta">
                <span>${year}</span>
                ${item.rating ? `<span style="color:var(--accent);font-weight:700;display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${item.rating}</span>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('.franchise-card').forEach((card, idx) => {
        card.onclick = () => {
          if (itemsToRender[idx]) openPlayerModal(itemsToRender[idx]);
        };
      });
    }

    // Добавляем переключатели веток (Все / Основная ветка / Ответвления) и сортировки в заголовок блока
    const mainCount = currentFranchiseItems.filter(it => classifyClientFranchiseBranch(it) === 'main').length;
    const spinoffCount = currentFranchiseItems.filter(it => classifyClientFranchiseBranch(it) === 'spinoff').length;

    let controlsWrap = document.getElementById('franchise-header-controls');
    if (!controlsWrap && titleEl && titleEl.parentElement) {
      titleEl.parentElement.style.display = 'flex';
      titleEl.parentElement.style.flexWrap = 'wrap';
      titleEl.parentElement.style.alignItems = 'center';
      titleEl.parentElement.style.justifyContent = 'space-between';
      titleEl.parentElement.style.gap = '10px';
      controlsWrap = document.createElement('div');
      controlsWrap.id = 'franchise-header-controls';
      controlsWrap.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;';
      titleEl.parentElement.appendChild(controlsWrap);
    }
    const existingOldSortBtn = document.getElementById('franchise-sort-toggle-btn');
    if (existingOldSortBtn && existingOldSortBtn.parentElement !== controlsWrap) {
      existingOldSortBtn.remove();
    }
    if (controlsWrap) {
      const renderHeaderControls = () => {
        controlsWrap.innerHTML = `
          <div class="franchise-branch-tabs" style="display:inline-flex;gap:6px;background:var(--hyp-surf-2, var(--bg-tertiary));padding:3px;border-radius:8px;border:1px solid var(--hyp-border, var(--border-subtle));">
            <button type="button" class="franchise-branch-btn" data-branch="all" style="padding:5px 11px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.2s;${franchiseBranchFilter === 'all' ? 'background:color-mix(in srgb, var(--accent, #8b5cf6) 16%, var(--hyp-surf, var(--surface)));color:var(--hyp-fg, var(--text-primary));border:1.5px solid var(--accent, #8b5cf6);' : 'background:transparent;color:var(--text-secondary, var(--hyp-fg));border:1px solid transparent;'}">Все (${currentFranchiseItems.length})</button>
            <button type="button" class="franchise-branch-btn" data-branch="main" style="padding:5px 11px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.2s;${franchiseBranchFilter === 'main' ? 'background:color-mix(in srgb, var(--accent, #8b5cf6) 16%, var(--hyp-surf, var(--surface)));color:var(--hyp-fg, var(--text-primary));border:1.5px solid var(--accent, #8b5cf6);' : 'background:transparent;color:var(--text-secondary, var(--hyp-fg));border:1px solid transparent;'}">Основная ветка (${mainCount})</button>
            ${spinoffCount > 0 ? `<button type="button" class="franchise-branch-btn" data-branch="spinoff" style="padding:5px 11px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.2s;${franchiseBranchFilter === 'spinoff' ? 'background:color-mix(in srgb, var(--accent, #8b5cf6) 16%, var(--hyp-surf, var(--surface)));color:var(--hyp-fg, var(--text-primary));border:1.5px solid var(--accent, #8b5cf6);' : 'background:transparent;color:var(--text-secondary, var(--hyp-fg));border:1px solid transparent;'}">Ответвления и фильмы (${spinoffCount})</button>` : ''}
          </div>
          <button type="button" id="franchise-sort-toggle-btn" class="franchise-sort-toggle">${franchiseSortMode === 'release' ? `${_ico('calendar', 13)} По дате выхода` : `${_ico('compass', 13)} По сюжету (Хронология)`}</button>
        `;
        controlsWrap.querySelectorAll('.franchise-branch-btn').forEach(btn => {
          btn.onclick = () => {
            franchiseBranchFilter = btn.dataset.branch || 'all';
            renderHeaderControls();
            renderFranchiseCards();
          };
        });
        const sBtn = controlsWrap.querySelector('#franchise-sort-toggle-btn');
        if (sBtn) {
          sBtn.onclick = () => {
            franchiseSortMode = franchiseSortMode === 'release' ? 'chronology' : 'release';
            localStorage.setItem('storm_franchise_sort', franchiseSortMode);
            renderHeaderControls();
            renderFranchiseCards();
          };
        }
      };
      renderHeaderControls();
    }

    renderFranchiseCards();

    section.style.display = 'block';

    // Центрируем горизонтальный скролл на текущей части без вертикального сдвига окна
    setTimeout(() => {
      if (!isSessionStillValid()) return;
      const activeCard = listEl.querySelector('.franchise-card.current');
      if (activeCard) {
        const offset = activeCard.offsetLeft - (listEl.clientWidth / 2) + (activeCard.clientWidth / 2);
        listEl.scrollTo({ left: Math.max(0, offset), behavior: 'smooth' });
      }
    }, 200);

  } catch (err) {
    console.warn('[Franchise Order UI]:', err.message);
    if (reqToken === currentMediaSessionToken) {
      section.style.display = 'none';
    }
  }
}

export async function autoAdvanceNextFranchiseItem() {
  if (!isAutoWatchChronology) return false;
  if (!currentFranchiseItems || currentFranchiseItems.length <= 1) return false;
  if (currentFranchiseActiveIndex < 0 || currentFranchiseActiveIndex >= currentFranchiseItems.length - 1) return false;

  const nextIndex = currentFranchiseActiveIndex + 1;
  const nextItem = currentFranchiseItems[nextIndex];
  if (!nextItem) return false;

  if (currentMedia) {
    const isSeries = currentMedia.media_type === 'series' || currentMedia.media_type === 'anime-series' || currentMedia.media_type === 'cartoon-series';
    if (!isSeries) {
      currentMedia.user_status = 'completed';
      await saveBookmarkStatus(currentMedia, 'completed');
    }
  }

  nextItem.user_status = 'watching';
  await saveBookmarkStatus(nextItem, 'watching');

  showToast(`Автопросмотр хронологии: Запуск следующей части «${nextItem.title}»`, 'info');

  setTimeout(() => {
    openPlayerModal(nextItem);
  }, 1200);

  return true;
}

// ==========================================
// КАРУСЕЛЬ «В РОЛЯХ И СОЗДАТЕЛИ» В СТИЛЕ LUNO (CAST & CREW CAROUSEL)
// ==========================================
export async function renderCastAndCrewCarousel(mediaDetails) {
  const container = document.getElementById('cinema-cast-and-crew-container');
  if (!container) return;

  if (!mediaDetails) {
    container.style.display = 'none';
    return;
  }

  // Сначала проверяем, есть ли актеры и создатели в переданном mediaDetails
  let directors = Array.isArray(mediaDetails.directors) ? [...mediaDetails.directors] : [];
  let cast = Array.isArray(mediaDetails.cast) ? [...mediaDetails.cast] : [];

  // Если список пуст, выполняем запрос к серверному эндпоинту cast
  if (directors.length === 0 && cast.length === 0) {
    try {
      const src = mediaDetails.source || 'tmdb';
      const mId = mediaDetails.id || '';
      const mTitle = mediaDetails.title || mediaDetails.name || '';
      const mOrigTitle = mediaDetails.original_title || '';
      const mYear = mediaDetails.year || '';
      const mActors = mediaDetails.actors || '';
      const mType = mediaDetails.media_type || '';

      const queryParams = new URLSearchParams({
        source: src,
        id: String(mId),
        title: String(mTitle),
        original_title: String(mOrigTitle),
        year: String(mYear),
        media_type: String(mType),
        actors: String(mActors)
      });

      const res = await fetch(`/api/media/cast?${queryParams.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          if (Array.isArray(data.directors) && data.directors.length > 0) {
            directors = data.directors;
          }
          if (Array.isArray(data.cast) && data.cast.length > 0) {
            cast = data.cast;
          }
        }
      }
    } catch (err) {
      console.warn('[Cast & Crew]: Ошибка получения создателей:', err);
    }
  }

  // Объединяем режиссеров и актеров в единый список (как на Luno)
  const combined = [];
  const seenNames = new Set();

  directors.forEach(d => {
    const name = (d.name || '').trim();
    if (name && !seenNames.has(name.toLowerCase())) {
      seenNames.add(name.toLowerCase());
      combined.push({
        id: d.id || name,
        name: name,
        role: d.role || 'Режиссёр',
        photo: d.photo || 'assets/avatar_default.svg',
        isDirector: true
      });
    }
  });

  cast.forEach(c => {
    const name = (c.name || '').trim();
    if (name && !seenNames.has(name.toLowerCase())) {
      seenNames.add(name.toLowerCase());
      combined.push({
        id: c.id || name,
        name: name,
        role: c.character || 'Актёр',
        photo: c.photo || 'assets/avatar_default.svg',
        isDirector: false
      });
    }
  });

  if (combined.length === 0) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'flex';
  container.innerHTML = `
    <div class="md-cast-head">
      <h4 class="md-cast-title">
        <span class="cast-icon">${_ico('theater', 15)}</span>
        <span>В ролях и создатели</span>
        <span class="md-cast-count">(${combined.length})</span>
      </h4>
      <div class="md-cast-nav">
        <button type="button" class="md-cast-nav-btn md-cast-prev" id="md-cast-prev-btn" title="Прокрутить назад" aria-label="Назад">‹</button>
        <button type="button" class="md-cast-nav-btn md-cast-next" id="md-cast-next-btn" title="Прокрутить вперед" aria-label="Вперед">›</button>
      </div>
    </div>
    <div class="md-cast-track" id="md-cast-track">
      ${combined.map(m => `
        <div class="md-cast-card" data-person-id="${escapeHtml(String(m.id))}" data-person-name="${escapeHtml(m.name)}" title="${escapeHtml(m.name)} - ${escapeHtml(m.role)}">
          <div class="md-cast-photo-wrap">
            <img src="${getSafePersonPhotoUrl(m.photo)}" alt="${escapeHtml(m.name)}" class="md-cast-photo" loading="lazy" onerror="if(!this.dataset.failed){ this.dataset.failed='1'; this.src='assets/avatar_default.svg'; }">
            ${m.isDirector ? '<span class="md-cast-director-badge">Режиссёр</span>' : ''}
          </div>
          <div class="md-cast-name">${escapeHtml(m.name)}</div>
          <div class="md-cast-role">${escapeHtml(m.role)}</div>
        </div>
      `).join('')}
    </div>
  `;

  // Скролл карусели кнопками навигации
  const track = document.getElementById('md-cast-track');
  const prevBtn = document.getElementById('md-cast-prev-btn');
  const nextBtn = document.getElementById('md-cast-next-btn');

  if (prevBtn && track) {
    prevBtn.onclick = () => track.scrollBy({ left: -360, behavior: 'smooth' });
  }
  if (nextBtn && track) {
    nextBtn.onclick = () => track.scrollBy({ left: 360, behavior: 'smooth' });
  }

  // Клик по карточке персоны открывает окно фильмографии
  container.querySelectorAll('.md-cast-card').forEach(card => {
    card.onclick = () => {
      const pid = card.dataset.personId;
      const pname = card.dataset.personName;
      if (pid || pname) {
        openPersonModal(pid || pname, pname);
      }
    };
  });
}

// ==========================================
// МОДАЛЬНОЕ ОКНО ФИЛЬМОГРАФИИ АКТЕРА И РЕЖИССЕРА
// ==========================================
export async function openPersonModal(personId, personName) {
  const modal = document.getElementById('person-modal');
  const title = document.getElementById('person-modal-title');
  const body = document.getElementById('person-modal-body');
  if (!modal || !body) return;

  modal.style.setProperty('z-index', '120000', 'important');
  const closeBtn = modal.querySelector('.storm-modal-close');
  if (closeBtn) {
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      modal.classList.remove('is-open');
    };
  }
  modal.onclick = (e) => {
    if (e.target === modal) {
      modal.classList.remove('is-open');
    }
  };

  if (title) title.textContent = personName ? `Фильмография: ${personName}` : 'Фильмография';
  modal.classList.add('is-open');

  body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:center;padding:40px;color:var(--text-muted);gap:12px;">
      <div class="storm-spinner"></div>
      <span style="font-weight:600;">Загрузка фильмографии...</span>
    </div>
  `;

  try {
    const queryParams = new URLSearchParams({
      id: String(personId || '').trim(),
      name: String(personName || '').trim()
    });
    const res = await fetch(`/api/media/person?${queryParams.toString()}`);
    if (!res.ok) throw new Error('Не удалось загрузить данные персоны');
    const data = await res.json();
    const person = data.person || { name: personName || 'Персона', known_for: 'Кинематографист', photo: 'assets/avatar_default.svg' };
    let items = Array.isArray(data.items) ? [...data.items] : [];
    if (items.length === 0 && currentMedia && currentMedia.title) {
      items.push(currentMedia);
    }

    let formattedBirthday = '';
    if (person.birthday) {
      const parts = String(person.birthday).split('-');
      if (parts.length === 3) {
        formattedBirthday = `${parts[2].padStart(2, '0')}.${parts[1].padStart(2, '0')}.${parts[0]}`;
      } else {
        formattedBirthday = person.birthday;
      }
    }

    body.innerHTML = `
      <div class="person-profile-header">
        <img src="${getSafePersonPhotoUrl(person.photo)}" alt="${escapeHtml(person.name || personName || 'Персона')}" class="person-profile-photo" onerror="if(!this.dataset.failed){ this.dataset.failed='1'; this.src='assets/avatar_default.svg'; }">
        <div class="person-profile-info">
          <h3 class="person-profile-name">${escapeHtml(person.name || personName || '')}</h3>
          <div class="person-profile-meta">
            <span>${escapeHtml(person.known_for || 'Кинематографист')}</span>
            ${formattedBirthday ? `<span>- Дата рождения: <b>${escapeHtml(formattedBirthday)}</b></span>` : ''}
            ${person.place_of_birth ? `<span>- ${escapeHtml(person.place_of_birth)}</span>` : ''}
          </div>
          ${person.biography ? `<p class="person-profile-bio">${escapeHtml(person.biography)}</p>` : ''}
        </div>
      </div>

      <div style="font-size:14px;font-weight:800;margin:20px 0 12px;color:var(--text-primary);display:flex;align-items:center;gap:8px;">
        <span>${_ico('film', 15)}</span>
        <span>Фильмы и сериалы (${items.length})</span>
      </div>

      <div class="person-filmography-grid">
        ${items.length === 0 ? `
          <div style="grid-column:1/-1;text-align:center;padding:24px;color:var(--text-muted);">
            Фильмография не найдена
          </div>
        ` : items.map(item => {
          const itemQ = formatPlayerQualityState({ media: item });
          const itemBadgeHtml = itemQ.isCamOrTs
            ? `<span class="person-media-badge-4k storm-badge-cam" style="background:rgba(245,158,11,0.22);border:1px solid #f59e0b;color:#fbbf24;" title="Экранная копия (${escapeHtml(itemQ.label)})">${escapeHtml(itemQ.label)}</span>`
            : (itemQ.isVerified4k
                ? '<span class="person-media-badge-4k" title="Подтвержденное качество 4K UHD">4K UHD</span>'
                : (itemQ.showBadge && itemQ.label
                    ? `<span class="person-media-badge-4k storm-badge-hd" title="Качество ${escapeHtml(itemQ.label)}">${escapeHtml(itemQ.label)}</span>`
                    : ''));
          return `
          <div class="person-media-card" data-id="${item.id}" data-source="${item.source || 'tmdb'}">
            <div class="person-media-poster-box">
              <img src="${(item.poster && !item.poster.startsWith('assets/') && !item.poster.startsWith('/api/')) ? `/api/media/image-proxy?url=${encodeURIComponent(item.poster)}` : (item.poster || 'assets/favicon.svg')}" alt="${escapeHtml(item.title || '')}" class="person-media-poster" loading="lazy" onerror="this.src='assets/favicon.svg'">
              <span class="person-media-rating" style="display:inline-flex;align-items:center;gap:3px;">${_ico('star', 11)} ${item.rating || '-'}</span>
              ${itemBadgeHtml}
            </div>
            <div class="person-media-info">
              <div class="person-media-title" title="${escapeHtml(item.title || '')}">${escapeHtml(item.title || '')}</div>
              <div class="person-media-year">${item.year || ''} - ${item.media_type === 'series' ? 'Сериал' : 'Фильм'}</div>
            </div>
          </div>
        `;
        }).join('')}
      </div>
    `;

    body.querySelectorAll('.person-media-card').forEach((card, idx) => {
      card.onclick = () => {
        modal.classList.remove('is-open');
        openPlayerModal(items[idx]);
      };
    });
  } catch (err) {
    body.innerHTML = `
      <div style="text-align:center;padding:30px;color:var(--color-red);">
        Ошибка загрузки: ${err.message}
      </div>
    `;
  }
}

// ==========================================
// ИНТЕРАКТИВНЫЙ ТАЙМКОД ИЗ ОТЗЫВОВ ЗРИТЕЛЕЙ
// ==========================================
window.seekPlayerToTimecode = function(timecodeStr) {
  if (!timecodeStr) return;
  const parts = String(timecodeStr).split(':').map(p => parseInt(p, 10) || 0);
  let totalSeconds = 0;
  if (parts.length === 3) {
    totalSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    totalSeconds = parts[0] * 60 + parts[1];
  } else {
    totalSeconds = parts[0];
  }

  // Проверяем наличие нативного HTML5 video
  const video = document.querySelector('#cinema-player-wrapper video');
  if (video) {
    video.currentTime = totalSeconds;
    video.play().catch(() => {});
    showToast(`Перемотка на таймкод ${timecodeStr}`, 'info');
    return;
  }

  // Если iframe (плееры Kinobox, FanFilm 4K, Kodik)
  const iframe = document.querySelector('#cinema-player-wrapper iframe');
  if (iframe && iframe.contentWindow) {
    try {
      iframe.contentWindow.postMessage({ event: 'seek', time: totalSeconds }, '*');
      iframe.contentWindow.postMessage({ api: 'seek', time: totalSeconds }, '*');
      iframe.contentWindow.postMessage({ type: 'seek', value: totalSeconds }, '*');
      showToast(`Перемотка на таймкод ${timecodeStr}`, 'info');
    } catch (e) {
      console.warn('Seek postMessage error:', e);
    }
  } else {
    showToast(`Таймкод: ${timecodeStr}`, 'info');
  }
};

// ==========================================
// СЕЛЕКТОР СЕЗОНОВ И СЕРИЙ С ДИНАМИЧЕСКИМИ ОПИСАНИЯМИ И СТАТУСАМИ
// ==========================================
async function renderSeriesSeasons(mediaDetails, initialSeason = null, initialEpisode = null) {
  const container = document.getElementById('series-seasons-container');
  if (!container) return;
  const myRenderSeq = ++seriesRenderSeq;

  if (quickBarSeriesData?.type === 'movie') {
    container.style.display = 'none';
    return;
  }

  const detType = detectClientMediaType(mediaDetails);
  const isExplicitAnimeOrFullMovie = detType === 'movie' || detType === 'cartoon' || detType === 'anime-movie' ||
                   mediaDetails.media_type === 'movie' || mediaDetails.media_type === 'cartoon' || mediaDetails.media_type === 'anime-movie' || mediaDetails.media_type === 'anime-movies' ||
                   currentMedia?.media_type === 'anime-movie' || currentMedia?.media_type === 'movie' || currentMedia?.media_type === 'cartoon' ||
                   mediaDetails.category === 'Фильм' || mediaDetails.category === 'фильм' || mediaDetails.category === 'Мультфильм' || mediaDetails.category === 'Аниме-фильм';
  if (isExplicitAnimeOrFullMovie || mediaDetails.is_upcoming || mediaDetails.status === 'Анонс') {
    mediaDetails.seasons = [];
    mediaDetails.episodes = [];
    container.style.display = 'none';
    return;
  }
  const isMovie = !checkIfMediaIsSeries(mediaDetails) && !checkIfMediaIsSeries(currentMedia) && isExplicitAnimeOrFullMovie;

  const isSeries = !isMovie && (checkIfMediaIsSeries(mediaDetails) ||
                   checkIfMediaIsSeries(currentMedia) ||
                   detType === 'series' ||
                   detType === 'cartoon-series' ||
                   detType === 'anime-series' ||
                   mediaDetails.media_type === 'series' || 
                   mediaDetails.category === 'Сериал' || 
                   mediaDetails.category === 'сериал' ||
                   mediaDetails.media_type === 'cartoon-series' || 
                   mediaDetails.media_type === 'anime-series' ||
                   ((mediaDetails.source === 'anilibria' || mediaDetails.source === 'anixart') && mediaDetails.media_type !== 'anime-movie') ||
                   (mediaDetails.seasons && mediaDetails.seasons.length > 1) ||
                   (mediaDetails.episodes && mediaDetails.episodes.length > 1) ||
                   (quickBarSeriesData && quickBarSeriesData.type !== 'movie' && quickBarSeriesData.seasons && quickBarSeriesData.seasons.length > 0));
  if (typeof mediaDetails.seasons === 'number' && mediaDetails.seasons > 0) {
    mediaDetails.seasons = Array.from({ length: mediaDetails.seasons }, (_, i) => ({
      season_number: i + 1,
      name: `Сезон ${i + 1}`,
      episode_count: 8,
      overview: ''
    }));
  }

  let seasons = mediaDetails.seasons || [];

  if (quickBarSeriesData?.type !== 'movie' && quickBarSeriesData?.seasons && quickBarSeriesData.seasons.length > seasons.length) {
    seasons = quickBarSeriesData.seasons.map(qs => {
      const existing = (mediaDetails.seasons || []).find(s => s.season_number === qs.season);
      return {
        season_number: qs.season,
        name: qs.name || `Сезон ${qs.season}`,
        episode_count: qs.episodes?.length || qs.episodes_count || 8,
        overview: existing?.overview || ''
      };
    });
    mediaDetails.seasons = seasons;
  }

  if (!isSeries) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';

  // Инициализация кнопки сворачивания/разворачивания блока
  const collapseBtn = document.getElementById('series-collapse-btn');
  const collapseIcon = document.getElementById('series-collapse-icon');
  const collapseText = document.getElementById('series-collapse-text');
  if (collapseBtn && !collapseBtn.dataset.hasCollapseListener) {
    collapseBtn.dataset.hasCollapseListener = 'true';
    collapseBtn.onclick = () => {
      const isCollapsed = container.classList.toggle('is-collapsed');
      if (collapseIcon) collapseIcon.textContent = isCollapsed ? '▼' : '▲';
      if (collapseText) collapseText.textContent = isCollapsed ? 'Развернуть' : 'Свернуть';
      collapseBtn.title = isCollapsed ? 'Развернуть блок серий' : 'Свернуть блок серий';
    };
  }

  const tabsContainer = document.getElementById('series-seasons-tabs');
  const infoBox = document.getElementById('series-season-info-box');
  const gridEl = document.getElementById('series-episodes-grid');

  if (!tabsContainer || !gridEl) return;

  // Если список сезонов пуст или содержит только 1 сезон, пробуем динамически обогатить полным списком сезонов из TMDB
  if (seasons.length <= 1 && mediaDetails.source !== 'anilibria' && mediaDetails.source !== 'anixart') {
    if (seasons.length === 0) {
      tabsContainer.innerHTML = `
        <div style="padding: 10px 16px; display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--text-muted);">
          <div class="storm-spinner" style="width: 16px; height: 16px;"></div>
          <span>Поиск сезонов и серий...</span>
        </div>
      `;
      gridEl.innerHTML = '';
    }

    try {
      const cleanSerTitle = cleanVideoTitle(mediaDetails.title || '');
      // 1. Пробуем запросить полные метаданные сериала из TMDB (с авторизацией для подхвата закладки)
      const tmdbAuthHeaders = {};
      const activeTok = localStorage.getItem('storm_token');
      if (activeTok) tmdbAuthHeaders['Authorization'] = `Bearer ${activeTok}`;
      const itemRes = await fetch(`/api/media/item?title=${encodeURIComponent(cleanSerTitle)}&source=tmdb&media_type=series`, { headers: tmdbAuthHeaders });
      if (myRenderSeq !== seriesRenderSeq) return;
      if (itemRes.ok) {
        const itemData = await itemRes.json();
        if (myRenderSeq !== seriesRenderSeq) return;
        if (itemData?.user_bookmark && !mediaDetails.user_bookmark) {
          mediaDetails.user_bookmark = itemData.user_bookmark;
          if (itemData.user_bookmark.status && !mediaDetails.user_status) {
            mediaDetails.user_status = itemData.user_bookmark.status;
          }
        }
        if (itemData?.seasons && itemData.seasons.length > seasons.length) {
          mediaDetails.seasons = itemData.seasons;
          seasons = itemData.seasons;
          if (itemData.tmdb_id) {
            mediaDetails.tmdb_id = itemData.tmdb_id;
          }
          if (itemData.description && (!mediaDetails.description || mediaDetails.description.length < itemData.description.length || mediaDetails.description.includes('выходящего под названием'))) {
            mediaDetails.description = itemData.description;
            const modalDesc = document.getElementById('cinema-modal-desc');
            if (modalDesc) modalDesc.textContent = itemData.description;
          }
          if (!quickBarSeriesData?.seasons || quickBarSeriesData.seasons.length < seasons.length) {
            quickBarSeriesData = {
              success: true,
              type: 'series',
              seasons: seasons.map(s => {
                const sNum = Number(s.season_number || s.season) || 1;
                const epCnt = Number(s.episode_count || s.episodes_count || (Array.isArray(s.episodes) ? s.episodes.length : 8)) || 8;
                return {
                  season: sNum,
                  name: s.name || `Сезон ${sNum}`,
                  episodes_count: epCnt,
                  episodes: Array.from({ length: epCnt }, (_, idx) => ({
                    episode: idx + 1,
                    name: `${idx + 1} серия`,
                    overview: '',
                    translations: []
                  }))
                };
              }),
              active: quickBarSeriesData?.active || { season: initialSeason || 1, episode: initialEpisode || 1, id_translation: null }
            };
          }
          ensureCompletedSeriesEpisodesHydrated(mediaDetails, seasons);
          renderQuickBarDropdowns();
        }
      }

      // 2. Если сезоны всё ещё не найдены, запрашиваем серии 1 сезона
      if (seasons.length === 0) {
        const epRes = await fetch(`/api/media/series-episodes?season=1&title=${encodeURIComponent(cleanSerTitle)}`);
        if (epRes.ok) {
          const epData = await epRes.json();
          if (epData?.episodes && epData.episodes.length > 0) {
            mediaDetails.seasons = [{
              season_number: 1,
              name: 'Сезон 1',
              episode_count: epData.episodes.length,
              overview: epData.overview || ''
            }];
            seasons = mediaDetails.seasons;
          }
        }
      }
    } catch (e) {
      console.warn('Ошибка динамической загрузки сезонов:', e);
    }

    // 3. Если даже после запросов сезоны не найдены, создаем гарантированный Сезон 1
    if (seasons.length === 0) {
      mediaDetails.seasons = [{
        season_number: 1,
        name: 'Сезон 1',
        episode_count: 8,
        overview: ''
      }];
      seasons = mediaDetails.seasons;
    }
  }

  sortSeasonsAndEpisodes(seasons);
  if (Array.isArray(mediaDetails.seasons)) {
    sortSeasonsAndEpisodes(mediaDetails.seasons);
  }
  if (ensureCompletedSeriesEpisodesHydrated(mediaDetails, seasons)) {
    renderQuickBarDropdowns();
  }

  let activeSeasonNum = initialSeason ? parseInt(initialSeason, 10) : null;
  let activeEpisodeNum = initialEpisode ? parseInt(initialEpisode, 10) : null;

  if (!activeSeasonNum || !activeEpisodeNum) {
    const resume = resolveLastUnfinishedEpisode(mediaDetails) || resolveLastUnfinishedEpisode(currentMedia);
    if (resume) {
      if (!activeSeasonNum && resume.season) activeSeasonNum = resume.season;
      if (!activeEpisodeNum && resume.episode) activeEpisodeNum = resume.episode;
    }
  }

  if (!activeSeasonNum) {
    activeSeasonNum = seasons[0] ? seasons[0].season_number : 1;
  }
  if (!activeEpisodeNum) {
    activeEpisodeNum = 1;
  }

  function proxyMediaImageUrl(rawUrl, fallbackTitle = '') {
    if (!rawUrl || rawUrl === 'assets/favicon.svg') return '';
    const u = String(rawUrl).trim();
    if (!u || u === 'assets/favicon.svg') return '';
    if (u.startsWith('/api/media/image-proxy') || u.startsWith('data:') || u.startsWith('assets/')) return u;
    if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('//')) {
      const full = u.startsWith('//') ? 'https:' + u : u;
      return `/api/media/image-proxy?url=${encodeURIComponent(full)}&title=${encodeURIComponent(fallbackTitle)}`;
    }
    return u;
  }

  function resolveEpisodeThumbUrl(ep, idx = 0) {
    const cleanT = cleanVideoTitle(mediaDetails.title || currentMedia?.title || '');
    const primary = ep?.still || ep?.still_path || ep?.preview || '';
    const gallery = mediaDetails?.screenshots || mediaDetails?.screenshot_images || mediaDetails?.frames ||
                    currentMedia?.screenshots || currentMedia?.screenshot_images || currentMedia?.frames || [];
    const backdrop = mediaDetails?.backdrop || mediaDetails?.backdrop_path || currentMedia?.backdrop || '';
    const poster = mediaDetails?.poster || currentMedia?.poster || '';

    // Если primary не пустой и не равен общему постеру/заглушке - используем его
    if (primary && primary !== 'assets/favicon.svg' && primary !== poster) {
      const proxied = proxyMediaImageUrl(primary, cleanT);
      if (proxied) return proxied;
    }
    // Если есть кадры из галереи релиза - берем кадр по номеру серии
    if (Array.isArray(gallery) && gallery.length > 0) {
      const frameCandidate = gallery[idx % gallery.length];
      const proxiedFrame = proxyMediaImageUrl(frameCandidate, cleanT);
      if (proxiedFrame) return proxiedFrame;
    }
    if (backdrop) {
      const proxiedBg = proxyMediaImageUrl(backdrop, cleanT);
      if (proxiedBg) return proxiedBg;
    }
    if (primary && primary !== 'assets/favicon.svg') {
      const proxiedPrim = proxyMediaImageUrl(primary, cleanT);
      if (proxiedPrim) return proxiedPrim;
    }
    if (poster && poster !== 'assets/favicon.svg') {
      const proxiedPoster = proxyMediaImageUrl(poster, cleanT);
      if (proxiedPoster) return proxiedPoster;
    }
    return `/api/media/image-proxy?title=${encodeURIComponent(cleanT)}`;
  }

  function updateEpisodeSynopsis(ep) {
    const modalDesc = document.getElementById('cinema-modal-desc');
    if (!modalDesc) return;
    if (!ep) {
      modalDesc.textContent = mediaDetails.description || '';
      return;
    }
    const epTitle = ep.name || `Серия ${ep.episode_number}`;
    const cleanMediaDesc = (mediaDetails.description || '').trim();
    const cleanEpOverview = (ep.overview || '').trim();

    // Проверяем, дублирует ли синопсис серии общее описание сериала
    const isOverviewDuplicate = !cleanEpOverview ||
      cleanEpOverview === cleanMediaDesc ||
      (cleanMediaDesc.length > 30 && cleanEpOverview.startsWith(cleanMediaDesc.substring(0, 40)));

    if (isOverviewDuplicate) {
      modalDesc.innerHTML = `
        <div style="background: var(--hyp-surf-2, rgba(0, 210, 255, 0.08)); border-left: 3px solid var(--accent); padding: 8px 14px; border-radius: 6px; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
          <div style="font-weight: 800; color: var(--hyp-fg, var(--text-primary)); font-size: 13.5px;">${epTitle}</div>
          ${ep.air_date ? `<span style="font-size: 11px; font-weight: 600; color: var(--accent);">Дата выхода: ${ep.air_date}</span>` : ''}
        </div>
        <div style="font-size: 12.5px; color: var(--text-secondary, var(--hyp-fg)); line-height: 1.55;">${cleanMediaDesc}</div>
      `;
    } else {
      modalDesc.innerHTML = `
        <div style="background: var(--hyp-surf-2, rgba(0, 210, 255, 0.08)); border-left: 3px solid var(--accent); padding: 10px 14px; border-radius: 6px; margin-bottom: 8px;">
          <div style="font-weight: 800; color: var(--hyp-fg, var(--text-primary)); font-size: 13.5px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
            <span>${epTitle}</span>
            ${ep.air_date ? `<span style="font-size: 11px; font-weight: 600; color: var(--accent);">Дата выхода: ${ep.air_date}</span>` : ''}
          </div>
          <div style="font-size: 12.5px; color: var(--hyp-fg, var(--text-primary)); margin-top: 4px; line-height: 1.55;">${cleanEpOverview}</div>
        </div>
        ${cleanMediaDesc && cleanMediaDesc !== cleanEpOverview ? `<div style="font-size: 12px; color: var(--text-muted, var(--text-secondary)); line-height: 1.5;">${cleanMediaDesc}</div>` : ''}
      `;
    }
  }

  function renderSeasonTabs() {
    tabsContainer.innerHTML = seasons.map(s => {
      const sStatus = getSeasonStatusInfo(mediaDetails.id, s.season_number, s.episode_count || 0);
      const isAct = s.season_number === activeSeasonNum;
      return `
        <button type="button" class="series-season-tab ${isAct ? 'active' : ''}" data-season-num="${s.season_number}">
          <span>${s.name || `Сезон ${s.season_number}`}</span>
          <span class="season-status-chip ${sStatus.status}" style="font-size: 9.5px; padding: 2px 6px; margin-left: 5px;">${sStatus.label}</span>
        </button>
      `;
    }).join('');

    tabsContainer.querySelectorAll('.series-season-tab').forEach(tab => {
      tab.onclick = () => {
        const sNum = parseInt(tab.dataset.seasonNum, 10);
        lastUserSeasonSelectAt = Date.now();
        quickBarInitSeq++;
        if (currentMedia) {
          currentMedia.season = sNum;
          currentMedia.episode = 1;
        }
        activeSeasonNum = sNum;
        activeEpisodeNum = 1;
        renderSeasonTabs();
        loadSeasonEpisodes(sNum, 1);
        if (quickBarSeriesData) {
          quickBarActiveSeason = sNum;
          quickBarActiveEpisode = 1;
          renderQuickBarDropdowns();
          updateQuickIframeSrc();
        } else if (mediaDetails.source !== 'anilibria' && mediaDetails.source !== 'anixart') {
          updatePlayerUrl(mediaDetails, sNum, 1, currentActivePlayer);
        }
      };
    });
  }

  async function loadSeasonEpisodes(seasonNum, targetEpisodeNum = null) {
    const season = seasons.find(s => s.season_number === seasonNum) || seasons[0];

    gridEl.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:24px;color:var(--text-muted);display:flex;align-items:center;justify-content:center;gap:10px;">
        <div class="storm-spinner"></div>
        <span>Загрузка серий сезона...</span>
      </div>
    `;

    try {
      let episodes = [];
      let seasonOverview = '';

      if (mediaDetails.source === 'anilibria' && ((season && Array.isArray(season.episodes) && season.episodes.length > 0) || (mediaDetails.episodes && mediaDetails.episodes.length > 0))) {
        const rawSeasonEps = (season && Array.isArray(season.episodes) && season.episodes.length > 0)
          ? season.episodes
          : mediaDetails.episodes;
        mediaDetails.episodes = rawSeasonEps;
        episodes = rawSeasonEps.map(ep => ({
          episode_number: ep.ordinal || ep.episode_number || 1,
          name: formatCleanEpisodeTitle(ep.ordinal || ep.episode_number || 1, ep.name),
          still: ep.still || ep.preview || mediaDetails.poster,
          duration: ep.duration || '24 мин.',
          air_date: ep.air_date || '',
          overview: (ep.overview && ep.overview !== mediaDetails.description) ? ep.overview : ''
        }));
        seasonOverview = season?.overview || `Официальный релиз AniLibria - ${episodes.length} серий в Full HD качестве.`;
      } else if (mediaDetails.source === 'anixart' && currentEpisodes && currentEpisodes.length > 0) {
        const vName = currentMedia?.voiceovers?.find(v => String(v.id) === String(currentVoiceoverId))?.name || 'AniXart';
        episodes = currentEpisodes.map(ep => ({
          episode_number: ep.position || 1,
          name: ep.name_ru || ep.name || `Серия ${ep.position || 1}`,
          still: ep.still || ep.preview || mediaDetails.poster,
          duration: '24 мин.',
          air_date: '',
          overview: (ep.overview && ep.overview !== mediaDetails.description) ? ep.overview : ''
        }));
        seasonOverview = `Релиз AniXart в озвучке «${vName}» - ${episodes.length} серий.`;
      } else {
        const tvId = mediaDetails.tmdb_id || (mediaDetails.source === 'tmdb' ? String(mediaDetails.id).replace('tmdb_', '') : '');
        const cleanSerTitle = cleanVideoTitle(mediaDetails.title || '');
        try {
          const res = await fetch(`/api/media/series-episodes?tvId=${encodeURIComponent(tvId)}&season=${seasonNum}&title=${encodeURIComponent(cleanSerTitle)}`, {
            signal: AbortSignal.timeout(6000)
          });
          if (myRenderSeq !== seriesRenderSeq) return;
          if (res.ok) {
            const data = await res.json();
            if (myRenderSeq !== seriesRenderSeq) return;
            episodes = data.episodes || [];
            const isTmdbSeasonOverviewDup = data.overview && mediaDetails.description && data.overview.trim() === mediaDetails.description.trim();
            seasonOverview = (!isTmdbSeasonOverviewDup && data.overview) || season.overview || `${season.name || `Сезон ${seasonNum}`} - ${episodes.length} серий.`;
          }
        } catch (fetchErr) {
          console.warn('Сбой загрузки серий из API:', fetchErr);
        }

        // Если из API не пришли детальные серии, проверяем quickBarSeriesData
        if ((!episodes || episodes.length === 0) && quickBarSeriesData?.type !== 'movie' && quickBarSeriesData?.seasons) {
          const qSeason = quickBarSeriesData.seasons.find(s => s.season === seasonNum);
          if (qSeason && qSeason.episodes?.length > 0) {
            episodes = qSeason.episodes.map(qe => ({
              episode_number: qe.episode,
              name: qe.name || `${qe.episode} серия`,
              still: qe.still || mediaDetails.poster || 'assets/favicon.svg',
              duration: qe.duration || '50 мин.',
              air_date: qe.air_date || '',
              overview: qe.overview || `Серия ${qe.episode}. Смотрите ${qe.episode}-ю серию проекта «${cleanSerTitle}» в высоком разрешении со студийным переводом.`
            }));
          }
        }
      }

      // Обогащаем названия и синопсисы эпизодов аниме из баз знаний TMDB / Shikimori
      if ((mediaDetails.source === 'anixart' || mediaDetails.source === 'anilibria') && episodes.length > 0) {
        try {
          const cleanSerTitle = cleanVideoTitle(mediaDetails.title || '');
          const metaRes = await fetch(`/api/media/series-episodes?season=${seasonNum}&title=${encodeURIComponent(cleanSerTitle)}`, {
            signal: AbortSignal.timeout(5000)
          });
          if (metaRes.ok) {
            const metaData = await metaRes.json();
            if (metaData?.episodes && metaData.episodes.length > 0) {
              episodes.forEach(ep => {
                const match = metaData.episodes.find(m => m.episode_number === ep.episode_number);
                if (match) {
                  if (match.name) {
                    ep.name = formatCleanEpisodeTitle(ep.episode_number, match.name);
                  }
                  if (match.overview && (!ep.overview || ep.overview === mediaDetails.description)) {
                    ep.overview = match.overview;
                  }
                  if (match.still && (!ep.still || ep.still === mediaDetails.poster)) {
                    ep.still = match.still;
                  }
                  if (match.air_date && !ep.air_date) {
                    ep.air_date = match.air_date;
                  }
                }
              });
            }
          }
        } catch (e) { /* storm-monolith handled */ void e; }
      }

      // Гарантируем качественный синопсис у каждого эпизода
      episodes.forEach(ep => {
        if (!ep.overview || ep.overview.trim() === '' || ep.overview === mediaDetails.description) {
          const epTitle = (ep.name && ep.name !== `Серия ${ep.episode_number}`) ? `«${ep.name}»` : `серии ${ep.episode_number}`;
          ep.overview = `Эпизод ${epTitle}. Смотрите ${ep.episode_number}-ю серию проекта «${mediaDetails.title}» в высоком разрешении со студийным переводом и субтитрами.`;
        }
      });

      if (episodes.length === 0) {
        const fallbackCount = Math.max(season?.episode_count || 8, 8);
        episodes = Array.from({ length: fallbackCount }, (_, i) => ({
          episode_number: i + 1,
          name: `${i + 1} серия`,
          still: mediaDetails.poster || 'assets/favicon.svg',
          duration: mediaDetails.duration || '45 мин.',
          air_date: season?.air_date || '',
          overview: `Серия ${i + 1}. Смотрите ${i + 1}-ю серию проекта «${cleanVideoTitle(mediaDetails.title || '')}» в высоком разрешении со студийным переводом и субтитрами.`
        }));
      }

      const sStatus = getSeasonStatusInfo(mediaDetails.id, seasonNum, episodes.length);
      const isSeasonAllWatched = sStatus.status === 'completed';

      // Проверяем, не дублирует ли seasonOverview общее описание сериала
      const isSeasonOverviewDuplicate = !seasonOverview || 
        (mediaDetails.description && seasonOverview.trim() === mediaDetails.description.trim()) ||
        (mediaDetails.description && seasonOverview.startsWith(mediaDetails.description.substring(0, 40)));

      const finalSeasonDesc = isSeasonOverviewDuplicate 
        ? `${season.name || `Сезон ${seasonNum}`} - ${episodes.length} серий в высоком разрешении.` 
        : seasonOverview;

      if (infoBox) {
        infoBox.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 13.5px; color: #ffffff;">${season.name || `Сезон ${seasonNum}`}</strong>
              <span class="season-status-chip ${sStatus.status}">${sStatus.label}</span>
              <div class="season-status-select-wrap">
                <label for="season-status-select">Статус:</label>
                <select class="storm-select season-status-select" id="season-status-select">
                  <option value="planned" ${sStatus.status === 'planned' ? 'selected' : ''}>В планах</option>
                  <option value="watching" ${sStatus.status === 'watching' ? 'selected' : ''}>Смотрю</option>
                  <option value="completed" ${sStatus.status === 'completed' ? 'selected' : ''}>Просмотрен</option>
                  <option value="on_hold" ${sStatus.status === 'on_hold' ? 'selected' : ''}>Отложен</option>
                  <option value="dropped" ${sStatus.status === 'dropped' ? 'selected' : ''}>Заброшен</option>
                </select>
              </div>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="season-ai-recap-btn" style="font-size: 11px; padding: 4px 10px; border-color: rgba(168, 85, 247, 0.45); color: #e9d5ff;" title="Краткий дайджест предыдущих сезонов без спойлеров к текущей серии">
                ${_ico('brain', 13)} Что было в прошлых сезонах
              </button>
              <button type="button" class="storm-btn storm-btn-sm ${isSeasonAllWatched ? 'storm-btn-secondary' : 'storm-btn-primary'}" id="toggle-season-btn" style="font-size: 11px; padding: 4px 10px;">
                ${isSeasonAllWatched ? '✕ Снять отметку' : '✓ Отметить весь сезон'}
              </button>
            </div>
          </div>
          <div class="series-season-desc" id="series-season-desc">${finalSeasonDesc}</div>
          <div id="season-ai-recap-box" style="display: none; margin-top: 10px; padding: 12px 14px; border-radius: 10px; background: rgba(168, 85, 247, 0.09); border: 1px solid rgba(168, 85, 247, 0.35);"></div>
        `;

        const statusSelect = infoBox.querySelector('#season-status-select');
        if (statusSelect) {
          statusSelect.onchange = async (e) => {
            const selectedStatus = e.target.value;
            applySeasonStatus(mediaDetails.id, seasonNum, selectedStatus, episodes);
            if (selectedStatus === 'completed') {
              showToast(`Сезон ${seasonNum} отмечен как просмотренный: все серии просмотрены`, 'success');
            } else {
              const label = statusSelect.options[statusSelect.selectedIndex]?.text || selectedStatus;
              showToast(`Сезон ${seasonNum}: статус «${label}»`, 'info');
            }
            renderSeasonTabs();
            await syncOverallSeriesProgress(mediaDetails);
            renderQuickBarDropdowns();
            loadSeasonEpisodes(seasonNum, activeEpisodeNum || 1);
          };
        }

        const recapBtn = infoBox.querySelector('#season-ai-recap-btn');
        const recapBox = infoBox.querySelector('#season-ai-recap-box');
        if (recapBtn && recapBox) {
          recapBtn.onclick = async () => {
            if (recapBox.style.display === 'block') {
              recapBox.style.display = 'none';
              return;
            }
            recapBox.style.display = 'block';
            recapBox.innerHTML = `<div style="font-size:12px;color:var(--text-muted);">${_ico('clock', 13)} Генерация дайджеста предыдущих сезонов «${escapeHtml(cleanVideoTitle(mediaDetails.title || ''))}»...</div>`;
            try {
              const tvId = mediaDetails.tmdb_id || '';
              const r = await fetch(`/api/media/season-recap?title=${encodeURIComponent(cleanVideoTitle(mediaDetails.title || ''))}&tvId=${encodeURIComponent(tvId)}&season=${seasonNum}`);
              const d = await r.json();
              if (!d || !d.success) throw new Error('Не удалось сформировать дайджест');
              recapBox.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong style="font-size:13px;color:#e9d5ff;">${_ico('brain', 14)} ${escapeHtml(d.recapTitle)}</strong>
                  <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="close-recap-box-btn" style="padding:2px 8px;font-size:11px;">Скрыть</button>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${(d.seasons || []).map(s => `
                    <div style="background:var(--hyp-surf-2, var(--bg-tertiary));padding:8px 12px;border-radius:8px;border:1px solid var(--hyp-border, var(--border-subtle));border-left:3px solid var(--accent, #8b5cf6);">
                      <div style="font-weight:800;font-size:12px;color:var(--hyp-fg, var(--text-primary));margin-bottom:3px;">${escapeHtml(s.title)} (${s.episodes_count || 8} серий)</div>
                      <div style="font-size:12px;color:var(--text-secondary, var(--text-muted));white-space:pre-line;line-height:1.45;">${escapeHtml(s.overview)}</div>
                    </div>
                  `).join('')}
                </div>
              `;
              recapBox.querySelector('#close-recap-box-btn')?.addEventListener('click', () => {
                recapBox.style.display = 'none';
              });
            } catch (err) {
              recapBox.innerHTML = `<div style="font-size:12px;color:#f87171;">${escapeHtml(err.message)}</div>`;
            }
          };
        }

        const toggleBtn = infoBox.querySelector('#toggle-season-btn');
        if (toggleBtn) {
          toggleBtn.onclick = async () => {
            const marked = toggleAllSeasonEpisodesWatched(mediaDetails.id, seasonNum, episodes.length, episodes);
            showToast(marked ? `Сезон ${seasonNum} отмечен как просмотренный: все серии просмотрены` : `Отметка снята с сезона ${seasonNum}`, 'info');
            renderSeasonTabs();
            await syncOverallSeriesProgress(mediaDetails);
            renderQuickBarDropdowns();
            loadSeasonEpisodes(seasonNum, activeEpisodeNum || 1);
          };
        }
      }

      const watchedSet = getWatchedEpisodes(mediaDetails.id, seasonNum);
      const effectiveTargetEp = targetEpisodeNum ? parseInt(targetEpisodeNum, 10) : 1;
      activeEpisodeNum = effectiveTargetEp;

      // Первичное обновление синопсиса активной серии
      const initialEp = episodes.find(e => e.episode_number === effectiveTargetEp) || episodes[0];
      if (initialEp) {
        updateEpisodeSynopsis(initialEp);
      }

      const fallbackPosterThumb = proxyMediaImageUrl(mediaDetails.poster || currentMedia?.poster || '', cleanVideoTitle(mediaDetails.title || '')) || 'assets/favicon.svg';

      gridEl.innerHTML = episodes.map((ep, idx) => {
        const isEpActive = ep.episode_number === effectiveTargetEp;
        const isWatched = watchedSet.has(ep.episode_number);
        const epStatusLabel = isWatched ? '✓ Просмотрено' : (isEpActive ? '▶ Смотрю' : 'Не просмотрено');
        const epStatusClass = isWatched ? 'completed' : (isEpActive ? 'watching' : 'planned');
        const thumbUrl = resolveEpisodeThumbUrl(ep, idx);

        return `
        <div class="series-episode-card storm-focusable ${isEpActive ? 'active' : ''} ${isWatched ? 'watched' : ''}" data-ep-num="${ep.episode_number}" tabindex="0">
          <div class="series-episode-thumb-box">
            <img src="${thumbUrl}" alt="${escapeHtml(ep.name)}" class="series-episode-thumb" loading="lazy" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='${fallbackPosterThumb}';}else{this.src='assets/favicon.svg';}">
            <div class="series-episode-play-overlay"><span>▶</span></div>
            <span class="series-episode-badge">Серия ${ep.episode_number}</span>
            ${ep.duration ? `<span class="series-episode-duration">${ep.duration}</span>` : ''}
          </div>
          <div class="series-episode-content">
            <div class="series-episode-title" title="${escapeHtml(ep.name)}">${escapeHtml(ep.name)}</div>
            <div class="series-episode-meta-row">
              <span class="series-episode-airdate">${ep.air_date ? `${_ico('calendar', 12)} ${escapeHtml(ep.air_date)}` : ''}</span>
              ${(() => {
                try {
                  const savedSec = parseInt(localStorage.getItem(`storm_ep_watchtime_${mediaDetails.id}_s${seasonNum}_e${ep.episode_number}`) || '0', 10);
                  if (savedSec >= 10 && !isWatched) {
                    return `<span class="series-episode-resume-chip" title="Вы остановились на этом времени">${_ico('clock', 12)} ${formatResumeTimecode(savedSec)}</span>`;
                  }
                } catch (_) { /* storm-monolith handled */ void _; }
                return '';
              })()}
              <span class="season-status-chip ${epStatusClass} ep-status-toggle" data-ep-num="${ep.episode_number}" title="Нажмите для переключения статуса серии">
                ${epStatusLabel}
              </span>
            </div>
            <p class="series-episode-desc" title="${escapeHtml(ep.overview)}">${escapeHtml(ep.overview)}</p>
          </div>
        </div>
      `;
      }).join('');

      gridEl.querySelectorAll('.series-episode-card').forEach(card => {
        card.onclick = async (evt) => {
          const epNum = parseInt(card.dataset.epNum, 10);
          const epObj = episodes.find(e => e.episode_number === epNum) || episodes[epNum - 1];

          // Если клик по плашке статуса - переключаем статус серии
          if (evt.target.closest('.ep-status-toggle')) {
            evt.stopPropagation();
            const nowWatched = toggleEpisodeWatched(mediaDetails.id, seasonNum, epNum);
            showToast(nowWatched ? `Серия ${epNum} отмечена как просмотренная` : `Отметка снята с серии ${epNum}`, 'info');
            renderSeasonTabs();
            await syncOverallSeriesProgress(mediaDetails);
            renderQuickBarDropdowns();
            loadSeasonEpisodes(seasonNum, activeEpisodeNum);
            return;
          }

          gridEl.querySelectorAll('.series-episode-card').forEach(c => c.classList.remove('active'));
          card.classList.add('active');
          activeEpisodeNum = epNum;

          updateEpisodeSynopsis(epObj);

          showToast(`Выбрана серия ${epNum}: ${epObj?.name || ''}`, 'info');
          updateProgressState(epNum, episodes.length);
          renderSeasonTabs();

          // Обновляем быструю панель
          quickBarActiveSeason = seasonNum;
          quickBarActiveEpisode = epNum;
          renderQuickBarDropdowns();

          if (!currentMedia) currentMedia = mediaDetails;
          startInvisibleEpisodeWatchTracker(currentMedia, seasonNum, epNum);
          playEpisodeByNumber(epNum, seasonNum);
        };
      });

      if (effectiveTargetEp) {
        const activeCard = gridEl.querySelector(`.series-episode-card[data-ep-num="${effectiveTargetEp}"]`);
        if (activeCard) {
          activeCard.classList.add('active');
        }
      }
    } catch (err) {
      gridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:20px;color:var(--color-red);">Ошибка: ${err.message}</div>`;
    }
  }

  renderSeasonTabs();
  loadSeasonEpisodes(activeSeasonNum, initialEpisode || 1);
}

// ==========================================================================
// ПОКАДРОВЫЕ ЗАКЛАДКИ ЛЮБИМЫХ СЦЕН И СТОП-КАДР (SCENE BOOKMARKS & CLIPPER)
// ==========================================================================
function getSceneBookmarksForMedia(mediaId) {
  if (!mediaId) return [];
  try {
    return JSON.parse(localStorage.getItem(`storm_scene_bookmarks_${mediaId}`) || '[]');
  } catch {
    return [];
  }
}

function saveSceneBookmarksForMedia(mediaId, list) {
  if (!mediaId) return;
  try {
    localStorage.setItem(`storm_scene_bookmarks_${mediaId}`, JSON.stringify(list));
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

function renderSceneBookmarksDrawer(body, onCloseDrawer) {
  const mediaId = currentMedia?.id || 'default';
  const cleanT = cleanVideoTitle(currentMedia?.title || 'Видео');

  const getCurrentPlayerTime = () => {
    const video = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
    if (video && video.currentTime > 0) return Math.round(video.currentTime);
    return activeTrackingWatchedSeconds || currentWatchTimeSeconds || 0;
  };

  const formatTc = (sec) => {
    const s = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const renderList = () => {
    const bookmarks = getSceneBookmarksForMedia(mediaId);
    const curSec = getCurrentPlayerTime();
    const curTc = formatTc(curSec);

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="background:var(--hyp-surf-2, var(--bg-tertiary));padding:14px;border-radius:12px;border:1px solid var(--hyp-border, var(--border-subtle));display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <div style="font-weight:800;font-size:13.5px;color:var(--hyp-fg, var(--text-primary));">${_ico('pin', 14)} Добавить метку сцены для «${escapeHtml(cleanT)}»</div>
              <div style="font-size:11.5px;color:var(--text-muted);">Текущий таймкод: <b style="color:var(--accent);">${curTc}</b> ${checkIfMediaIsSeries(currentMedia) ? `- Сезон ${quickBarActiveSeason || 1}, Серия ${quickBarActiveEpisode || 1}` : ''}</div>
            </div>
            <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="capture-4k-frame-btn" style="border-color:rgba(16,185,129,0.45);color:#10b981;">
              ${_ico('camera', 14)} Сделать стоп-кадр (.png)
            </button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" class="storm-input" id="scene-bookmark-time-input" value="${curTc}" style="width:110px;text-align:center;font-weight:700;" title="Таймкод ЧЧ:ММ:СС">
            <input type="text" class="storm-input" id="scene-bookmark-note-input" placeholder="Описание момента (например: Эпичная битва / Любимая цитата)" style="flex:1;min-width:200px;">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="add-scene-bookmark-btn">
              ${_ico('plus', 14)} Сохранить сцену
            </button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:12px;font-weight:800;color:var(--text-secondary);">Сохраненные моменты (${bookmarks.length}):</div>
          ${bookmarks.length === 0 ? `
            <div style="padding:20px;text-align:center;color:var(--text-muted);font-size:12.5px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));border-radius:10px;">
              У вас пока нет сохраненных сцен для этого релиза. Добавьте первую метку выше!
            </div>
          ` : bookmarks.map((bm, idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--hyp-surf-2, var(--bg-tertiary));padding:10px 14px;border-radius:10px;border:1px solid var(--hyp-border, var(--border-subtle));">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <button type="button" class="storm-btn storm-btn-primary storm-btn-sm jump-scene-btn" data-tc="${escapeHtml(bm.timecode)}" data-season="${bm.season || ''}" data-ep="${bm.episode || ''}" style="font-family:monospace;font-weight:800;">
                  ▶ ${escapeHtml(bm.timecode)}
                </button>
                <div style="min-width:0;">
                  <div style="font-size:13px;font-weight:700;color:var(--hyp-fg, var(--text-primary));">${escapeHtml(bm.note || 'Любимая сцена')}</div>
                  <div style="font-size:11px;color:var(--text-muted);">${bm.season ? `Сезон ${bm.season}, Серия ${bm.episode} - ` : ''}${escapeHtml(bm.date || '')}</div>
                </div>
              </div>
              <button type="button" class="storm-btn storm-btn-danger storm-btn-sm del-scene-btn" data-idx="${idx}" style="padding:4px 8px;">✕</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const addBtn = body.querySelector('#add-scene-bookmark-btn');
    if (addBtn) {
      addBtn.onclick = () => {
        const tc = body.querySelector('#scene-bookmark-time-input')?.value.trim() || curTc;
        const note = body.querySelector('#scene-bookmark-note-input')?.value.trim() || 'Ключевая сцена';
        const list = getSceneBookmarksForMedia(mediaId);
        list.unshift({
          timecode: tc,
          note,
          season: checkIfMediaIsSeries(currentMedia) ? (quickBarActiveSeason || 1) : null,
          episode: checkIfMediaIsSeries(currentMedia) ? (quickBarActiveEpisode || 1) : null,
          date: new Date().toLocaleDateString('ru-RU')
        });
        saveSceneBookmarksForMedia(mediaId, list);
        showToast(`Сцена на ${tc} сохранена`, 'success');
        renderList();
      };
    }

    const snapBtn = body.querySelector('#capture-4k-frame-btn');
    if (snapBtn) {
      snapBtn.onclick = () => {
        const video = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
        if (video && video.videoWidth > 0) {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            canvas.toBlob((blob) => {
              if (!blob) return;
              const u = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = u;
              a.download = `STORM_Frame_${cleanT.replace(/\s+/g, '_')}_${curTc.replace(/:/g, '-')}.png`;
              a.click();
              URL.revokeObjectURL(u);
              showToast('Стоп-кадр в оригинальном разрешении сохранен!', 'success');
            }, 'image/png');
            return;
          } catch (_) { /* storm-monolith handled */ void _; }
        }
        // Fallback: сохраняем постер/кадр высокого разрешения через прокси
        const fallbackImg = currentMedia?.backdrop || currentMedia?.poster || '';
        if (fallbackImg) {
          window.open(fallbackImg, '_blank');
          showToast('Открыт оригинальный кадр релиза', 'info');
        } else {
          showToast('Для прямого захвата кадра переключитесь на HLS плеер', 'info');
        }
      };
    }

    body.querySelectorAll('.jump-scene-btn').forEach(btn => {
      btn.onclick = () => {
        const tc = btn.dataset.tc;
        const s = parseInt(btn.dataset.season, 10);
        const ep = parseInt(btn.dataset.ep, 10);
        if (onCloseDrawer) onCloseDrawer();
        if (s && ep && (s !== quickBarActiveSeason || ep !== quickBarActiveEpisode)) {
          playEpisodeByNumber(ep, s);
          setTimeout(() => window.seekPlayerToTimecode(tc), 1200);
        } else {
          window.seekPlayerToTimecode(tc);
        }
      };
    });

    body.querySelectorAll('.del-scene-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.idx, 10);
        const list = getSceneBookmarksForMedia(mediaId);
        list.splice(idx, 1);
        saveSceneBookmarksForMedia(mediaId, list);
        renderList();
      };
    });
  };

  renderList();
}

// ==========================================================================
// БЕСПРОВОДНАЯ ТРАНСЛЯЦИЯ НА ТВ (DLNA / CHROMECAST / AIRPLAY / SMART TV BRIDGE)
// ==========================================================================
async function renderSmartTvCastDrawer(body) {
  const cleanT = cleanVideoTitle(currentMedia?.title || 'Видео');
  const isSer = checkIfMediaIsSeries(currentMedia);
  body.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-muted);">${_ico('cast', 15)} Поиск доступных экранов Smart TV, Chromecast, AirPlay и DLNA в сети...</div>`;

  try {
    const devRes = await fetch('/api/cast/devices');
    const devData = await devRes.json();
    const devices = devData.devices || [];
    const activeVideo = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
    const supportsChromecast = Boolean(activeVideo?.remote?.prompt);
    const supportsAirPlay = Boolean(activeVideo?.webkitShowPlaybackTargetPicker);

    body.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="background:var(--hyp-surf-2, var(--bg-tertiary));padding:14px;border-radius:12px;border:1px solid var(--hyp-border, var(--border-subtle));">
          <div style="font-weight:800;font-size:13.5px;color:var(--hyp-fg, var(--text-primary));margin-bottom:4px;">${_ico('tv', 15)} Беспроводная передача «${escapeHtml(cleanT)}» на большой экран</div>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">
            Выберите устройство ниже или введите код комнаты с экрана вашего Smart TV для мгновенного запуска фильма со звуком и субтитрами.
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" class="storm-input" id="cast-tv-room-code" placeholder="Код на экране ТВ (например: STORM-ABCD)" style="flex:1;min-width:200px;text-transform:uppercase;font-weight:700;">
            <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="cast-to-room-btn">
              ${_ico('rocket', 14)} Передать на ТВ по коду
            </button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;">
          ${devices.map(d => {
            const isChromecast = d.id === 'browser_presentation';
            const isAirPlay = d.id === 'airplay_webkit';
            const isReady = isChromecast ? supportsChromecast : (isAirPlay ? supportsAirPlay : true);
            const statusText = isReady
              ? `${_ico('dot-live', 10)} Готов к приему`
              : (isChromecast ? `${_ico('dot-idle', 10)} Требуется прямой HLS/MP4 поток` : `${_ico('dot-idle', 10)} Только Safari / AirPlay на прямом видео`);
            const statusColor = isReady ? '#10b981' : 'var(--text-muted)';
            return `
            <div class="storm-card cast-device-card" data-dev-id="${escapeHtml(d.id)}" data-dev-code="${escapeHtml(d.code || '')}" style="padding:12px 14px;border-radius:10px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--hyp-border, var(--border-subtle));display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span style="font-size:11px;font-weight:800;color:${statusColor};">${statusText}</span>
                  <span style="font-size:10.5px;color:var(--text-muted);">${escapeHtml(d.protocol)}</span>
                </div>
                <div style="font-size:13.5px;font-weight:800;color:var(--hyp-fg, var(--text-primary));margin-top:4px;">${_ico('tv', 14)} ${escapeHtml(d.name)}</div>
              </div>
              <button type="button" class="storm-btn ${isReady ? 'storm-btn-primary' : 'storm-btn-secondary'} storm-btn-sm trigger-cast-device-btn" data-dev-id="${escapeHtml(d.id)}" data-dev-code="${escapeHtml(d.code || '')}">
                ${isReady ? `${_ico('cast', 13)} Транслировать сейчас` : `${_ico('info', 13)} Проверить доступность`}
              </button>
            </div>
          `;
          }).join('')}
        </div>
      </div>
    `;

    const sendCastRequest = async (deviceId, roomCode = '') => {
      const video = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
      if (deviceId === 'browser_presentation') {
        if (Boolean(video?.remote?.prompt)) {
          try {
            await video.remote.prompt();
            showToast('Передача через Google Cast / Remote Playback запущена!', 'success');
          } catch (err) {
            showToast(`Chromecast недоступен: ${err?.message || 'выбор устройства отменен'}`, 'warning');
          }
        } else {
          showToast('Chromecast (Remote Playback API) доступен только для прямого HTML5/HLS видеопотока в поддерживаемом браузере', 'warning');
        }
        return;
      }
      if (deviceId === 'airplay_webkit') {
        if (Boolean(video?.webkitShowPlaybackTargetPicker)) {
          try {
            video.webkitShowPlaybackTargetPicker();
            showToast('Открыт выбор экрана AirPlay', 'info');
          } catch (err) {
            showToast(`AirPlay недоступен: ${err?.message || 'устройства не найдены'}`, 'warning');
          }
        } else {
          showToast('AirPlay поддерживается только в Safari на macOS/iOS при воспроизведении прямого HTML5/HLS потока', 'warning');
        }
        return;
      }
      if (deviceId === 'dlna_vlc_playlist') {
        openLiftDownloadModal();
        showToast('Выберите «Мульти-плейлист .m3u8» для прямого открытия на Smart TV / DLNA', 'info');
        return;
      }

      try {
        const res = await fetch('/api/cast/play', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId,
            roomCode,
            media: currentMedia,
            season: isSer ? (quickBarActiveSeason || 1) : 1,
            episode: isSer ? (quickBarActiveEpisode || 1) : 1,
            voiceover: document.getElementById('quick-voiceover-val')?.textContent || 'Дубляж'
          })
        });
        const data = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
        if (res.ok && data && data.success) {
          showToast(`Поток «${cleanT}» отправлен на Smart TV!`, 'success');
        } else {
          showToast(`Ошибка трансляции на ТВ: ${data?.error || data?.message || 'устройство не отвечает'}`, 'error');
        }
      } catch (err) {
        showToast(`Ошибка сети при передаче на ТВ: ${err?.message || 'нет соединения'}`, 'error');
      }
    };

    const castCodeBtn = body.querySelector('#cast-to-room-btn');
    if (castCodeBtn) {
      castCodeBtn.onclick = () => {
        const code = body.querySelector('#cast-tv-room-code')?.value.trim() || '';
        if (!code) {
          showToast('Введите код комнаты на экране вашего ТВ', 'warning');
          return;
        }
        sendCastRequest('storm_tv_bridge', code);
      };
    }

    body.querySelectorAll('.trigger-cast-device-btn').forEach(btn => {
      btn.onclick = () => {
        sendCastRequest(btn.dataset.devId, btn.dataset.devCode);
      };
    });
  } catch (err) {
    body.innerHTML = `<div style="padding:20px;text-align:center;color:#f87171;">Ошибка поиска ТВ-устройств: ${escapeHtml(err.message)}</div>`;
  }
}

// ==========================================================================
// УМНАЯ ЛЕНТА «НОВЫЕ СЕРИИ И ОЗВУЧКИ ВАШИХ СЕРИАЛОВ» (MY AIRING TRACKER)
// ==========================================================================
async function renderAiringTrackerDrawer(body, onCloseDrawer) {
  body.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-muted);">${_ico('clock', 14)} Проверка выхода новых серий и студийных озвучек ваших сериалов...</div>`;
  try {
    const token = localStorage.getItem('storm_token') || sessionStorage.getItem('storm_token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    const res = await fetch('/api/media/airing-tracker', { headers });
    const data = await res.json();
    const items = Array.isArray(data?.items) ? data.items : [];

    if (items.length === 0) {
      body.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-muted);">Добавьте сериалы или аниме в список «Смотрю», чтобы автоматически отслеживать выход новых серий и студийных озвучек.</div>`;
      return;
    }

    body.innerHTML = `
      <div style="font-size:12px;color:var(--text-secondary);margin-bottom:12px;">
        Свежие вышедшие серии и доступные озвучки для ваших отслеживаемых сериалов и онгоингов:
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:10px;">
        ${items.map((it, idx) => `
          <div class="storm-card airing-tracker-card" data-idx="${idx}" style="display:flex;gap:10px;padding:10px;border-radius:10px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid ${it.has_new_episode ? 'rgba(16,185,129,0.45)' : 'var(--hyp-border, var(--border-subtle))'};cursor:pointer;">
            <img src="${it.poster}" alt="${escapeHtml(it.title)}" style="width:56px;height:82px;object-fit:cover;border-radius:6px;flex-shrink:0;" onerror="this.src='assets/favicon.svg'">
            <div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div style="font-size:10.5px;font-weight:800;color:#10b981;">${escapeHtml(it.badge)}</div>
                <div style="font-size:13px;font-weight:800;color:var(--hyp-fg, var(--text-primary));white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${_ico('mic', 12)} ${escapeHtml((it.voiceovers || []).join(', '))}</div>
              </div>
              <span style="font-size:11px;font-weight:800;color:var(--accent);">▶ Включить ${it.latest_season} сезон, ${it.latest_episode} серию</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    body.querySelectorAll('.airing-tracker-card').forEach(card => {
      card.onclick = () => {
        const picked = items[parseInt(card.dataset.idx, 10)];
        if (!picked) return;
        if (onCloseDrawer) onCloseDrawer();
        openPlayerModal({
          id: picked.media_id,
          source: picked.source || 'tmdb',
          title: picked.title,
          poster: picked.poster,
          year: picked.year,
          media_type: picked.media_type || 'series',
          season: picked.latest_season,
          episode: picked.latest_episode
        }, {
          initialSeason: picked.latest_season,
          initialEpisode: picked.latest_episode
        });
      };
    });
  } catch (err) {
    body.innerHTML = `<div style="padding:20px;text-align:center;color:#f87171;">Ошибка загрузки трекера серий: ${escapeHtml(err.message)}</div>`;
  }
}

// Слушатель синхронизации сезона/серии от хоста Кинокомнаты (P0-904: fromRemoteSync=true предотвращает петлю)
if (typeof window !== 'undefined' && !window._stormRoomEpisodeSyncAttached) {
  window._stormRoomEpisodeSyncAttached = true;
  window.addEventListener('storm:watch-room-episode-sync', (e) => {
    const d = e.detail;
    if (!d) return;
    if (d.season && d.episode) {
      playEpisodeByNumber(d.episode, d.season, { fromRemoteSync: true });
    }
  });
}

if (typeof window !== 'undefined' && !window._stormResumeUnloadAttached) {
  window._stormResumeUnloadAttached = true;
  window.addEventListener('beforeunload', () => {
    const modal = document.getElementById('cinema-modal');
    if (modal && modal.classList.contains('is-open')) {
      saveMediaResumeSnapshot({ forceSync: true });
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    const modal = document.getElementById('cinema-modal');
    if (modal && modal.classList.contains('is-open')) {
      if (isWatchHistoryEnabled() && activeTrackingStorageKey && activeRealWatchedSeconds > 0) {
        try {
          localStorage.setItem(activeTrackingStorageKey, String(activeTrackingWatchedSeconds));
          if (activeRealStorageKey) {
            localStorage.setItem(activeRealStorageKey, String(activeRealWatchedSeconds));
          }
        } catch (_) { /* storm-monolith handled */ void _; }
      }
      saveMediaResumeSnapshot({ forceSync: true });
    }
  });
}

if (typeof window !== 'undefined') {
  window.openPlayerModal = openPlayerModal;
  window.closePlayerModal = closePlayerModal;
  window.showInPlayerControls = showInPlayerControls;
  window.addEventListener('storm:android-pip', (ev) => {
    const active = Boolean(ev && ev.detail && ev.detail.active);
    document.body.classList.toggle('android-pip-active', active);
    const pipBtn = document.getElementById('player-pip-btn');
    if (pipBtn) pipBtn.classList.toggle('active', active);
  });
}
