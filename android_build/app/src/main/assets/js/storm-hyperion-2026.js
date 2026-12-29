/* ============================================================================
   STORM HYPERION 2026 - Interactive Flagship Engine for STORM MULTIMEDIA
   - 13 HYPERION Themes (t01..t13) synced with 9 canonical SSOT themes
   - 4 View Modes (flagship | compact | minimal | cybergrid)
   - 5 Navigation Structures (s1..s5, Alt+1..5) + Law 75 Bounded Resizable Sidebar
   - 5 Law-61 Multi-Color Icon Packs (zero inline SVG gradient ID collisions)
   - Static Theme Surfaces (zero background canvas shader overhead)
   - Command Palette (Ctrl+K) + Law 77 Fullscreen (F11) + Hotkeys (?)
   ============================================================================ */

(function (global) {
  'use strict';

  const HYPERION_THEMES = [
    { id: 't01', name: 'STORM DAY',            ssot: 'day',       light: true,  bg: '#f8fafd', accent: '#2563eb' },
    { id: 't02', name: 'STORM NIGHT',          ssot: 'night',     light: false, bg: '#06070a', accent: '#06b6d4' },
    { id: 't03', name: 'STORM MIDNIGHT',       ssot: 'midnight',  light: false, bg: '#0a091c', accent: '#8b5cf6' },
    { id: 't04', name: 'STORM DREAM',          ssot: 'day',       light: true,  bg: '#e4d2fc', accent: '#7c3aed' },
    { id: 't05', name: 'STORM ELEMENTS',       ssot: 'day',       light: true,  bg: '#efede4', accent: '#0f766e' },
    { id: 't06', name: 'STORM GOTHIC',         ssot: 'midnight',  light: false, bg: '#100b14', accent: '#a855f7' },
    { id: 't07', name: 'STORM ENERGY',         ssot: 'storm',     light: false, bg: '#09121e', accent: '#38bdf8' },
    { id: 't08', name: 'STORM BLADE',          ssot: 'dark',      light: false, bg: '#0f1216', accent: '#3b82f6' },
    { id: 't09', name: 'STORM ELECTRO',        ssot: 'elemental', light: false, bg: '#061522', accent: '#22d3ee' },
    { id: 't10', name: 'STORM FANTASY',        ssot: 'fantasy',   light: false, bg: '#130e24', accent: '#f59e0b' },
    { id: 't11', name: 'STORM CYBERPUNK 2077', ssot: 'cyberpunk', light: false, bg: '#08070c', accent: '#ec4899' },
    { id: 't12', name: 'STORM WARHAMMER 40K',  ssot: 'warhammer', light: false, bg: '#0b0908', accent: '#d97706' },
    { id: 't13', name: 'STORM CITY',           ssot: 'day',       light: true,  bg: '#b9c3d1', accent: '#475569' }
  ];

  const VIEW_MODES = [
    { id: 'flagship',  label: 'Флагман' },
    { id: 'compact',   label: 'Компакт' },
    { id: 'minimal',   label: 'Минимал' },
    { id: 'cybergrid', label: 'Киберсетка' }
  ];

  const STRUCTURES = [
    { id: 's1', label: 'Боковая панель', key: 'Alt+1' },
    { id: 's2', label: 'Верхняя панель', key: 'Alt+2' },
    { id: 's3', label: 'Нижний док',     key: 'Alt+3' },
    { id: 's4', label: 'Двойная панель', key: 'Alt+4' },
    { id: 's5', label: 'Остров',         key: 'Alt+5' }
  ];

  const ICON_PACKS = [
    { id: 'minimal',      label: 'Minimal' },
    { id: 'studio_3d',    label: 'Studio 3D' },
    { id: 'neon_prism',   label: 'Neon Prism' },
    { id: 'jewel_craft',  label: 'Jewel Craft' },
    { id: 'aurora_glass', label: 'Aurora Glass' }
  ];

  const LEGACY_ICON_PACK_MAP = {
    minimal: 'minimal',
    studio_3d: 'studio_3d',
    neon_prism: 'neon_prism',
    jewel_craft: 'jewel_craft',
    aurora_glass: 'aurora_glass',
    neo_enamel: 'jewel_craft',
    vector_ink: 'neon_prism',
    duotone_pro: 'aurora_glass'
  };

  function normalizeIconPack(raw) {
    const key = String(raw || '').trim().toLowerCase();
    return LEGACY_ICON_PACK_MAP[key] || 'studio_3d';
  }

  let _cachedWeakWebGl = null;

  function detectWeakWebGlRenderer() {
    if (_cachedWeakWebGl !== null) return _cachedWeakWebGl;
    _cachedWeakWebGl = false;
    try {
      if (typeof document === 'undefined') return false;
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const gl = canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
        canvas.getContext('experimental-webgl');
      if (gl) {
        let renderer = '';
        try {
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
        } catch (_) {
          renderer = '';
        }
        if (/mali-[4gt]|adreno.*(3\d\d|4\d\d|50\d)|powervr|swiftshader|llvmpipe/i.test(renderer)) {
          _cachedWeakWebGl = true;
        }
        try {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        } catch (_) {}
      }
    } catch (_) {
      _cachedWeakWebGl = false;
    }
    return _cachedWeakWebGl;
  }

  function getStormPerfTier() {
    try {
      const br = global.StormAndroidBridge || global.StormNativeApp;
      if (br) {
        const rawTier = typeof br.getPerfTier === 'function' ? br.getPerfTier() : br.perfTier;
        const normTier = String(rawTier || '').trim().toLowerCase();
        if (normTier === 'low' || normTier === 'medium' || normTier === 'high') {
          if (normTier === 'low') return 'low';
        }
        if (typeof br.isTvDevice === 'function' && br.isTvDevice()) return 'low';
        if (typeof br.isLowRamDevice === 'function' && br.isLowRamDevice()) return 'low';
      }
      if (document.body && document.body.classList.contains('tv-mode')) return 'low';
      if (readStore('storm_tv_mode', '') === 'true') return 'low';
      if (typeof navigator !== 'undefined') {
        if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 3) return 'low';
        const isMobileOrAndroid = Boolean(
          br ||
          /Android|Mobile|iPhone|iPad|iPod|TV|AFT|BRAVIA|Web0S|Tizen|MiBOX/i.test(navigator.userAgent || '') ||
          (typeof window !== 'undefined' && (window.innerWidth || 1280) <= 960 && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
        );
        if (isMobileOrAndroid && typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4) {
          return 'low';
        }
        if (navigator.connection && navigator.connection.saveData === true) return 'low';
      }
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'low';
      }
      if (detectWeakWebGlRenderer()) return 'low';
      if (typeof navigator !== 'undefined') {
        if ((typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4) ||
            (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4)) {
          return 'medium';
        }
      }
    } catch (_) {}
    return 'high';
  }

  function hasExplicitLowPowerPref() {
    try {
      const v = localStorage.getItem('storm_hyp_low_power');
      return v === '1' || v === '0';
    } catch (_) {
      return false;
    }
  }

  function isAutoLowPowerDevice() {
    return getStormPerfTier() === 'low';
  }

  function resolveInitialHyperionTheme() {
    const preApplied = (typeof document !== 'undefined' && document.documentElement)
      ? document.documentElement.getAttribute('data-hyp-theme')
      : '';
    if (preApplied && HYPERION_THEMES.some(t => t.id === preApplied)) return preApplied;
    const rawHyp = readStore('storm_hyp_theme', '');
    if (rawHyp && HYPERION_THEMES.some(t => t.id === rawHyp)) return rawHyp;
    const rawLegacy = readStore('storm_theme', '').toLowerCase();
    const byLegacy = HYPERION_THEMES.find(t => t.id === rawLegacy || t.ssot === rawLegacy || t.name.toLowerCase() === rawLegacy);
    return byLegacy ? byLegacy.id : 't03';
  }

  const DOCK_NAV_ITEMS = [
    { tab: 'home',         label: 'Главная',    ico: 'home' },
    { tab: 'movies',       label: 'Фильмы',     ico: 'play' },
    { tab: 'series',       label: 'Сериалы',    ico: 'layers' },
    { tab: 'anime-series', label: 'Аниме',      ico: 'palette' },
    { tab: 'continue',     label: 'Продолжить', ico: 'cloud' },
    { tab: 'bookmarks',    label: 'Закладки',   ico: 'shield' }
  ];

  const NAV_ITEMS = [
    { tab: 'home',           label: 'Главная',       ico: 'home',     group: 'catalog' },
    { tab: 'new',            label: 'Новинки',       ico: 'spark',    group: 'catalog' },
    { tab: 'movies',         label: 'Фильмы',        ico: 'play',     group: 'catalog' },
    { tab: 'series',         label: 'Сериалы',       ico: 'layers',   group: 'catalog' },
    { tab: 'cartoons',       label: 'Мультфильмы',   ico: 'smile',    group: 'catalog' },
    { tab: 'cartoon-series', label: 'Мультсериалы',  ico: 'tv',       group: 'catalog' },
    { tab: 'anime-movies',   label: 'Аниме-фильмы',  ico: 'star',     group: 'catalog' },
    { tab: 'anime-series',   label: 'Аниме-сериалы', ico: 'palette',  group: 'catalog' },
    { tab: 'continue',       label: 'Продолжить',    ico: 'cloud',    group: 'library' },
    { tab: 'history',        label: 'История',       ico: 'clock',    group: 'library' },
    { tab: 'bookmarks',      label: 'Закладки',      ico: 'shield',   group: 'library' },
    { tab: 'offline',        label: 'Офлайн',        ico: 'download', group: 'library' }
  ];

  const SIDEBAR_DEFAULT = 248;
  const SIDEBAR_MIN = 224;
  const SIDEBAR_MAX = 420;

  function readStore(k, def) {
    try {
      const v = localStorage.getItem(k);
      return v !== null && v !== '' ? v : def;
    } catch (_) {
      return def;
    }
  }

  function writeStore(k, v) {
    try { localStorage.setItem(k, String(v)); } catch (_) {}
  }

  const state = {
    hyperionTheme: resolveInitialHyperionTheme(),
    viewMode: readStore('storm_hyp_view', 'flagship'),
    structId: readStore('storm_hyp_struct', 's1'),
    iconPack: normalizeIconPack(readStore('storm_hyp_icon_pack', 'studio_3d')),
    glassDepth: Math.min(3, Math.max(1, parseInt(readStore('storm_hyp_glass', '2'), 10) || 2)),
    lowPower: hasExplicitLowPowerPref() ? (readStore('storm_hyp_low_power', '0') === '1') : isAutoLowPowerDevice(),
    iconOnly: readStore('storm_hyp_icon_only', '0') === '1',
    sidebarWidth: Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, parseInt(readStore('storm_hyp_sidebar_w', String(SIDEBAR_DEFAULT)), 10) || SIDEBAR_DEFAULT)),
    cmdIndex: 0
  };

  /* --------------------------------------------------------------------------
     Law 61 Multi-Color Icon Pack Generator (ZERO inline SVG gradient IDs)
     -------------------------------------------------------------------------- */
  function renderIconSvg(name, size) {
    const s = size || 16;
    const pack = normalizeIconPack(state.iconPack);
    const sw = pack === 'neon_prism' ? '2.2' : (pack === 'minimal' ? '1.6' : (pack === 'jewel_craft' ? '1.95' : '1.9'));
    const fillOp = pack === 'aurora_glass' ? '0.26' : (pack === 'studio_3d' ? '0.20' : (pack === 'jewel_craft' ? '0.32' : (pack === 'neon_prism' ? '0.16' : '0.08')));

    const glyphs = {
      home: `<path d="M3 10.5L12 3l9 7.5" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 9.8V20h13V9.8" fill="var(--ico-violet, #c084fc)" fill-opacity="${fillOp}" stroke="var(--ico-violet, #c084fc)" stroke-width="${sw}" stroke-linejoin="round"/>`,
      spark: `<polygon points="12,2.5 14.9,8.4 21.4,9.3 16.7,13.9 17.8,20.4 12,17.3 6.2,20.4 7.3,13.9 2.6,9.3 9.1,8.4" fill="var(--ico-amber, #fbbf24)" fill-opacity="${fillOp}" stroke="var(--ico-amber, #fbbf24)" stroke-width="${sw}" stroke-linejoin="round"/>`,
      play: `<circle cx="12" cy="12" r="9.5" fill="var(--ico-emerald, #34d399)" fill-opacity="${fillOp}" stroke="var(--ico-emerald, #34d399)" stroke-width="${sw}"/><polygon points="10,8 17,12 10,16" fill="var(--ico-cyan, #22d3ee)"/>`,
      layers: `<polygon points="12,3 21,8 12,13 3,8" fill="var(--ico-indigo, #818cf8)" fill-opacity="${fillOp}" stroke="var(--ico-indigo, #818cf8)" stroke-width="${sw}" stroke-linejoin="round"/><polyline points="3,13 12,18 21,13" stroke="var(--ico-sky, #38bdf8)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/><polyline points="3,17 12,21.5 21,17" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
      smile: `<circle cx="12" cy="12" r="9" fill="var(--ico-lime, #a3e635)" fill-opacity="${fillOp}" stroke="var(--ico-emerald, #34d399)" stroke-width="${sw}"/><path d="M8.5 14.2c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round"/><circle cx="9.2" cy="9.8" r="1.2" fill="var(--ico-amber, #fbbf24)"/><circle cx="14.8" cy="9.8" r="1.2" fill="var(--ico-amber, #fbbf24)"/>`,
      tv: `<rect x="3" y="5" width="18" height="13" rx="2" fill="var(--ico-sky, #38bdf8)" fill-opacity="${fillOp}" stroke="var(--ico-indigo, #818cf8)" stroke-width="${sw}"/><line x1="8" y1="21" x2="16" y2="21" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round"/><line x1="12" y1="18" x2="12" y2="21" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round"/>`,
      star: `<path d="M12 3l2.4 5.4 5.9.6-4.5 3.9 1.4 5.8L12 15.6 6.8 18.7l1.4-5.8-4.5-3.9 5.9-.6L12 3Z" fill="var(--ico-pink, #f472b6)" fill-opacity="${fillOp}" stroke="var(--ico-rose, #fb7185)" stroke-width="${sw}" stroke-linejoin="round"/>`,
      palette: `<circle cx="12" cy="12" r="9" fill="var(--ico-pink, #f472b6)" fill-opacity="${fillOp}" stroke="var(--ico-violet, #c084fc)" stroke-width="${sw}"/><circle cx="9" cy="10" r="1.4" fill="var(--ico-amber, #fbbf24)"/><circle cx="14.5" cy="9" r="1.4" fill="var(--ico-cyan, #22d3ee)"/><circle cx="15" cy="14" r="1.4" fill="var(--ico-emerald, #34d399)"/>`,
      cloud: `<path d="M6.5 18h11a4 4 0 0 0 .5-7.95A5.5 5.5 0 0 0 7.2 8.7 3.8 3.8 0 0 0 6.5 18Z" fill="var(--ico-sky, #38bdf8)" fill-opacity="${fillOp}" stroke="var(--ico-sky, #38bdf8)" stroke-width="${sw}" stroke-linejoin="round"/><path d="M12 11v5m0 0-2-2m2 2 2-2" stroke="var(--ico-emerald, #34d399)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
      clock: `<circle cx="12" cy="12" r="9" fill="var(--ico-teal, #2dd4bf)" fill-opacity="${fillOp}" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}"/><polyline points="12,7 12,12 15.5,14" stroke="var(--ico-amber, #fbbf24)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
      shield: `<path d="M12 3l7.5 3v6c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9V6L12 3Z" fill="var(--ico-rose, #fb7185)" fill-opacity="${fillOp}" stroke="var(--ico-pink, #f472b6)" stroke-width="${sw}" stroke-linejoin="round"/><path d="M9 12.2l2 2 4-4.2" stroke="var(--ico-amber, #fbbf24)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
      download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="var(--ico-indigo, #818cf8)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/><polyline points="7,10 12,15 17,10" stroke="var(--ico-emerald, #34d399)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/><line x1="12" y1="15" x2="12" y2="3" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round"/>`,
      search: `<circle cx="11" cy="11" r="7" fill="var(--ico-cyan, #22d3ee)" fill-opacity="${fillOp}" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}"/><path d="M20 20l-4.2-4.2" stroke="var(--ico-violet, #c084fc)" stroke-width="${sw}" stroke-linecap="round"/>`,
      settings: `<circle cx="12" cy="12" r="3.2" fill="var(--ico-amber, #fbbf24)" fill-opacity="${fillOp}" stroke="var(--ico-amber, #fbbf24)" stroke-width="${sw}"/><path d="M12 2.8v2.4M12 18.8v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7" stroke="var(--ico-sky, #38bdf8)" stroke-width="${sw}" stroke-linecap="round"/>`
    };
    return `<svg class="hyp-pack-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${glyphs[name] || glyphs.home}</svg>`;
  }

  /* --------------------------------------------------------------------------
     Law 77: F11 Fullscreen Toggle & Exact Pre-Fullscreen State Restore
     -------------------------------------------------------------------------- */
  let preFullscreenState = null;

  function isStormFullscreenActive() {
    return Boolean(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.documentElement.classList.contains('storm-fullscreen')
    );
  }

  function applyFullscreenRestoreCleanup() {
    document.documentElement.classList.remove('storm-fullscreen');
    document.documentElement.dataset.stormFullscreen = '0';
    if (preFullscreenState) {
      const snap = preFullscreenState;
      preFullscreenState = null;
      try {
        window.scrollTo(snap.scrollX, snap.scrollY);
      } catch (_) {}
    }
    syncStickyHeaderOffset();
  }

  function toggleFullscreen(forceTarget) {
    const active = isStormFullscreenActive();
    const enter = typeof forceTarget === 'boolean' ? forceTarget : !active;
    if (enter) {
      if (!preFullscreenState) {
        preFullscreenState = {
          scrollX: window.scrollX || 0,
          scrollY: window.scrollY || 0
        };
      }
      document.documentElement.classList.add('storm-fullscreen');
      document.documentElement.dataset.stormFullscreen = '1';
      try {
        const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
        if (typeof req === 'function' && !document.fullscreenElement && !document.webkitFullscreenElement) {
          const pr = req.call(document.documentElement);
          if (pr && typeof pr.catch === 'function') pr.catch(() => {});
        }
      } catch (_) {}
      syncStickyHeaderOffset();
      return true;
    }
    try {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFn === 'function' && (document.fullscreenElement || document.webkitFullscreenElement)) {
        const pr = exitFn.call(document);
        if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      }
    } catch (_) {}
    applyFullscreenRestoreCleanup();
    return false;
  }

  /* --------------------------------------------------------------------------
     Sync HYPERION State -> DOM, Android System Bars & Ecosystem Profile
     -------------------------------------------------------------------------- */
  function syncAndroidSystemBars(th) {
    try {
      const bridge = global.StormAndroidBridge || global.StormNativeApp;
      if (bridge && typeof bridge.setSystemBarTheme === 'function') {
        bridge.setSystemBarTheme(Boolean(th.light), th.bg);
      }
    } catch (_) {}
  }

  function nextAppearanceRev() {
    const cur = parseInt(readStore('storm_appearance_rev', '0'), 10) || 0;
    const next = cur + 1;
    writeStore('storm_appearance_rev', String(next));
    return next;
  }

  function persistEcosystemProfile(options) {
    try {
      // DEF-013: Strictly explicit user_appearance changes only (never push on cold boot or background sync)
      if (!options || options.fromUser !== true) return;
      if (global.__STORM_BACKEND_ONLINE__ === false) return;
      if (global.location && global.location.protocol === 'file:') return;
      if (readStore('storm_ecosystem_sync', 'true') === 'false') return;
      const th = HYPERION_THEMES.find(x => x.id === state.hyperionTheme) || HYPERION_THEMES[2];
      const appearanceRev = nextAppearanceRev();
      const rawAccent = readStore('storm_accent', 'default');
      const rawFont = readStore('storm_font', 'Century Gothic');
      const rawScale = parseFloat(readStore('storm_ui_scale', '1'));
      const scaleVal = Number.isFinite(rawScale) ? Math.min(2.5, Math.max(0.5, Math.round(rawScale * 100) / 100)) : 1;
      const rawLang = readStore('storm_lang', readStore('storm_language', 'ru')) || 'ru';
      const headers = { 'Content-Type': 'application/json' };
      const tok = readStore('storm_token', '');
      if (tok && !tok.startsWith('offline_') && !tok.startsWith('guest_')) {
        headers['Authorization'] = 'Bearer ' + tok;
      }
      const payload = {
        schema: 'storm.ecosystem.profile/2',
        design_system: 'STORM HYPERION 2026',
        design_system_version: '3.0.0',
        change_source: 'user_appearance',
        appearance_rev: appearanceRev,
        theme: th.ssot,
        hyperionTheme: state.hyperionTheme,
        accent: rawAccent && rawAccent !== 'default' ? rawAccent : th.accent,
        font: rawFont,
        scale: scaleVal,
        language: rawLang,
        viewMode: state.viewMode,
        structId: state.structId,
        iconPack: normalizeIconPack(state.iconPack),
        glassDepth: state.glassDepth,
        lowPower: Boolean(state.lowPower),
        iconOnly: Boolean(state.iconOnly),
        sidebarWidth: state.sidebarWidth
      };
      fetch('/api/user/ecosystem-profile', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (_) {}
  }

  function applySystemColorSchemeMeta(th) {
    try {
      const root = document.documentElement;
      const schemeVal = th.light ? 'only light' : 'only dark';
      if (root) root.style.colorScheme = schemeVal;
      const csMeta = document.getElementById('storm-color-scheme-meta') || document.querySelector('meta[name="color-scheme"]');
      if (csMeta) csMeta.setAttribute('content', schemeVal);
      const tcMeta = document.getElementById('storm-theme-color-meta') || document.querySelector('meta[name="theme-color"]');
      if (tcMeta) tcMeta.setAttribute('content', th.bg);
      const apMeta = document.getElementById('storm-apple-status-meta') || document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (apMeta) apMeta.setAttribute('content', th.light ? 'default' : 'black-translucent');
    } catch (_) {}
  }

  function applyStateToDom(syncRemote) {
    const root = document.documentElement;
    const th = HYPERION_THEMES.find(x => x.id === state.hyperionTheme) || HYPERION_THEMES[2];
    state.iconPack = normalizeIconPack(state.iconPack);
    root.setAttribute('data-hyp-theme', th.id);
    root.setAttribute('data-theme', th.ssot);
    root.setAttribute('data-hyp-view', state.viewMode);
    root.setAttribute('data-hyp-struct', state.structId);
    root.setAttribute('data-hyp-icon-pack', state.iconPack);
    root.setAttribute('data-icon-pack', state.iconPack);
    root.setAttribute('data-low-power-pref', state.lowPower ? 'true' : 'false');
    root.setAttribute('data-perf-tier', getStormPerfTier());
    root.setAttribute('data-hyp-icon-only', state.iconOnly ? 'true' : 'false');
    root.style.setProperty('--lg-depth', String(state.glassDepth));
    root.style.setProperty('--sidebar-width', state.sidebarWidth + 'px');

    if (document.body) {
      ['midnight', 'night', 'dark', 'day', 'fantasy', 'cyberpunk', 'warhammer', 'elemental', 'storm'].forEach(k => {
        document.body.classList.remove('theme-' + k);
      });
      document.body.classList.add('theme-' + th.ssot);
    }

    applySystemColorSchemeMeta(th);
    syncAndroidSystemBars(th);
    syncControlsUi();
    renderNavigationShellIcons();
    if (syncRemote) persistEcosystemProfile({ fromUser: true });
  }

  function setHyperionTheme(themeId, opts) {
    const found = HYPERION_THEMES.find(x => x.id === themeId || x.ssot === themeId || x.name.toLowerCase() === String(themeId || '').toLowerCase());
    if (!found) return;
    state.hyperionTheme = found.id;
    writeStore('storm_hyp_theme', found.id);
    writeStore('storm_theme', found.ssot);
    applyStateToDom(Boolean(opts && opts.fromUser));
  }

  function dispatchLayoutChanged(reason) {
    try {
      window.dispatchEvent(new CustomEvent('storm:layout-changed', {
        detail: {
          reason: reason || 'layout',
          structId: state.structId,
          iconOnly: state.iconOnly,
          sidebarWidth: state.sidebarWidth,
          viewMode: state.viewMode
        }
      }));
    } catch (_) {}
  }

  function setViewMode(mode, opts) {
    if (!VIEW_MODES.some(v => v.id === mode)) return;
    state.viewMode = mode;
    writeStore('storm_hyp_view', mode);
    applyStateToDom(Boolean(opts && opts.fromUser));
    dispatchLayoutChanged('viewMode');
  }

  function setStructure(structId, opts) {
    if (!STRUCTURES.some(s => s.id === structId)) return;
    state.structId = structId;
    writeStore('storm_hyp_struct', structId);
    applyStateToDom(Boolean(opts && opts.fromUser));
    dispatchLayoutChanged('structure');
  }

  function setIconPack(packId, opts) {
    const normalized = normalizeIconPack(packId);
    if (!ICON_PACKS.some(p => p.id === normalized)) return;
    state.iconPack = normalized;
    writeStore('storm_hyp_icon_pack', normalized);
    applyStateToDom(Boolean(opts && opts.fromUser));
  }

  function setGlassDepth(depth, opts) {
    state.glassDepth = Math.min(3, Math.max(1, parseInt(depth, 10) || 2));
    writeStore('storm_hyp_glass', state.glassDepth);
    applyStateToDom(Boolean(opts && opts.fromUser));
  }

  function toggleLowPower() {
    state.lowPower = !state.lowPower;
    writeStore('storm_hyp_low_power', state.lowPower ? '1' : '0');
    applyStateToDom(true);
  }

  function toggleIconOnly() {
    state.iconOnly = !state.iconOnly;
    writeStore('storm_hyp_icon_only', state.iconOnly ? '1' : '0');
    applyStateToDom(true);
    dispatchLayoutChanged('iconOnly');
  }

  function stepUiScale(delta) {
    const cur = parseFloat(readStore('storm_ui_scale', '1')) || 1;
    const next = delta === 0 ? 1 : Math.min(1.5, Math.max(0.75, Math.round((cur + delta) * 20) / 20));
    writeStore('storm_ui_scale', String(next));
    document.documentElement.style.setProperty('--storm-ui-scale', String(next));
    const sel = document.getElementById('profile-scale-select');
    if (sel) sel.value = String(next);
    syncControlsUi();
    dispatchLayoutChanged('scale');
  }

  /* --------------------------------------------------------------------------
     Law 75: Bounded Resizable Desktop Sidebar Splitter (.sidebar-resizer)
     -------------------------------------------------------------------------- */
  function attachSidebarResizer() {
    const resizer = document.getElementById('hypSidebarResizer');
    const sidebar = document.getElementById('hypSidebar');
    if (!resizer || !sidebar || resizer.dataset.bound === '1') return;
    resizer.dataset.bound = '1';

    let dragging = false;
    let startX = 0;
    let startW = state.sidebarWidth;
    let dragRaf = 0;

    const onMove = (e) => {
      if (!dragging) return;
      const clientX = typeof e.clientX === 'number' ? e.clientX : 0;
      const isRtl = document.documentElement.getAttribute('dir') === 'rtl';
      const dx = isRtl ? (startX - clientX) : (clientX - startX);
      const clamped = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(startW + dx)));
      state.sidebarWidth = clamped;
      document.documentElement.style.setProperty('--sidebar-width', clamped + 'px');
      if (!dragRaf) {
        dragRaf = requestAnimationFrame(() => {
          dragRaf = 0;
          dispatchLayoutChanged('sidebarDrag');
        });
      }
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      if (dragRaf) {
        cancelAnimationFrame(dragRaf);
        dragRaf = 0;
      }
      resizer.classList.remove('dragging');
      document.body.style.userSelect = '';
      writeStore('storm_hyp_sidebar_w', state.sidebarWidth);
      persistEcosystemProfile({ fromUser: true });
      dispatchLayoutChanged('sidebarResizeEnd');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    const onDown = (e) => {
      dragging = true;
      startX = typeof e.clientX === 'number' ? e.clientX : 0;
      startW = Math.round(sidebar.getBoundingClientRect().width) || state.sidebarWidth;
      resizer.classList.add('dragging');
      document.body.style.userSelect = 'none';
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    resizer.addEventListener('pointerdown', onDown);
    resizer.addEventListener('mousedown', onDown);
    resizer.addEventListener('dblclick', () => {
      state.sidebarWidth = SIDEBAR_DEFAULT;
      document.documentElement.style.setProperty('--sidebar-width', SIDEBAR_DEFAULT + 'px');
      writeStore('storm_hyp_sidebar_w', SIDEBAR_DEFAULT);
      persistEcosystemProfile({ fromUser: true });
      dispatchLayoutChanged('sidebarReset');
    });
  }

  /* --------------------------------------------------------------------------
     Navigation Shell Icons & Active Tab Sync
     -------------------------------------------------------------------------- */
  function navigateToTab(tab) {
    const tabBtn = document.querySelector(`.storm-tab-btn[data-tab="${tab}"]`);
    if (tabBtn) tabBtn.click();
    document.querySelectorAll('.hyp-nav-btn[data-hyp-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-hyp-tab') === tab);
    });
  }

  function renderNavigationShellIcons() {
    const activeTab = document.body?.getAttribute('data-active-tab') || 'home';
    const renderBtn = (it) =>
      `<button type="button" class="hyp-nav-btn ${activeTab === it.tab ? 'is-active' : ''}" data-hyp-tab="${it.tab}" aria-label="${it.label}" title="${it.label}">${renderIconSvg(it.ico, 17)}<span class="hyp-nav-label">${it.label}</span></button>`;

    const sidebarEl = document.getElementById('hypSidebarNav');
    if (sidebarEl) {
      if (state.structId === 's4') {
        sidebarEl.innerHTML = DOCK_NAV_ITEMS.map(renderBtn).join('');
      } else {
        const catalogItems = NAV_ITEMS.filter(it => it.group === 'catalog');
        const libraryItems = NAV_ITEMS.filter(it => it.group === 'library');
        sidebarEl.innerHTML =
          `<div class="hyp-nav-group-label">Каталог</div>` +
          catalogItems.map(renderBtn).join('') +
          `<div class="hyp-nav-group-label">Медиатека</div>` +
          libraryItems.map(renderBtn).join('');
      }
    }

    const dockEl = document.getElementById('hypBottomDock');
    if (dockEl) {
      dockEl.innerHTML = DOCK_NAV_ITEMS.map(renderBtn).join('');
    }
  }

  /* --------------------------------------------------------------------------
     Command Palette (Ctrl+K), Fullscreen (F11), Hotkeys (?)
     -------------------------------------------------------------------------- */
  function buildCommandItems() {
    const items = [];
    NAV_ITEMS.forEach(n => items.push({ label: `Раздел: ${n.label}`, hint: 'Навигация', run: () => navigateToTab(n.tab) }));
    VIEW_MODES.forEach(v => items.push({ label: `Вид макета: ${v.label}`, hint: v.id, run: () => setViewMode(v.id, { fromUser: true }) }));
    STRUCTURES.forEach(s => items.push({ label: `Структура: ${s.label}`, hint: s.key, run: () => setStructure(s.id, { fromUser: true }) }));
    HYPERION_THEMES.forEach(t => items.push({ label: `Тема: ${t.name}`, hint: t.light ? 'Светлая' : 'Темная', run: () => setHyperionTheme(t.id, { fromUser: true }) }));
    ICON_PACKS.forEach(p => items.push({ label: `Иконки: ${p.label}`, hint: p.id, run: () => setIconPack(p.id, { fromUser: true }) }));

    items.push({ label: 'Полный экран / возврат', hint: 'F11', run: () => toggleFullscreen() });
    items.push({ label: 'Свернуть / развернуть сайдбар', hint: 'Ctrl+B', run: () => toggleIconOnly() });
    items.push({ label: 'Открыть единые настройки', hint: 'Настройки', run: () => document.getElementById('desktop-unified-settings-btn')?.click() });
    return items;
  }

  let currentCmdList = [];

  function renderCmdList(query) {
    const listEl = document.getElementById('hypCmdList');
    if (!listEl) return;
    const q = String(query || '').trim().toLowerCase();
    currentCmdList = buildCommandItems().filter(it => !q || it.label.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q));
    state.cmdIndex = Math.min(state.cmdIndex, Math.max(0, currentCmdList.length - 1));
    listEl.innerHTML = currentCmdList.slice(0, 18).map((it, idx) =>
      `<button type="button" class="hyp-cmd-item ${idx === state.cmdIndex ? 'is-selected' : ''}" data-cmd-idx="${idx}"><span>${it.label}</span><span class="hyp-kbd">${it.hint}</span></button>`
    ).join('') || '<div style="padding:12px;color:var(--muted);font-size:13px;">Команды не найдены</div>';
  }

  let lastActiveBeforeHypOverlay = null;

  function openCommandPalette() {
    const ov = document.getElementById('hypCmdOverlay');
    if (!ov) return;
    if (!lastActiveBeforeHypOverlay && document.activeElement instanceof HTMLElement) {
      lastActiveBeforeHypOverlay = document.activeElement;
    }
    closeAllOverlays({ skipFocusRestore: true });
    ov.classList.add('open');
    state.cmdIndex = 0;
    if (typeof global.registerEscapeHandler === 'function') {
      global.registerEscapeHandler('hyp-cmd-overlay', () => {
        if (!ov.classList.contains('open')) return false;
        closeAllOverlays();
        return true;
      });
    }
    const inp = document.getElementById('hypCmdInput');
    if (inp) {
      inp.value = '';
      renderCmdList('');
      setTimeout(() => inp.focus(), 20);
    }
  }

  function openHotkeysModal() {
    const ov = document.getElementById('hypHotkeysOverlay');
    if (!ov) return;
    if (!lastActiveBeforeHypOverlay && document.activeElement instanceof HTMLElement) {
      lastActiveBeforeHypOverlay = document.activeElement;
    }
    closeAllOverlays({ skipFocusRestore: true });
    ov.classList.add('open');
    if (typeof global.registerEscapeHandler === 'function') {
      global.registerEscapeHandler('hyp-hotkeys-overlay', () => {
        if (!ov.classList.contains('open')) return false;
        closeAllOverlays();
        return true;
      });
    }
    const closeBtn = ov.querySelector('[data-hyp-act="closeOverlay"]');
    if (closeBtn && typeof closeBtn.focus === 'function') {
      setTimeout(() => closeBtn.focus({ preventScroll: true }), 20);
    }
  }

  function closeAllOverlays(options) {
    if (typeof global.unregisterEscapeHandler === 'function') {
      global.unregisterEscapeHandler('hyp-cmd-overlay');
      global.unregisterEscapeHandler('hyp-hotkeys-overlay');
    }
    ['hypCmdOverlay', 'hypHotkeysOverlay'].forEach(id => {
      document.getElementById(id)?.classList.remove('open');
    });
    syncControlsUi();
    if (!options || !options.skipFocusRestore) {
      const target = lastActiveBeforeHypOverlay;
      lastActiveBeforeHypOverlay = null;
      if (target && target.isConnected && typeof target.focus === 'function') {
        try { target.focus({ preventScroll: true }); } catch (_) {}
      }
    }
  }

  function syncControlsUi() {
    const scaleVal = document.getElementById('hypScaleVal');
    if (scaleVal) {
      const s = parseFloat(readStore('storm_ui_scale', '1')) || 1;
      scaleVal.textContent = Math.round(s * 100) + '%';
    }
    const ioBtn = document.getElementById('hypSidebarIconOnlyBtn');
    if (ioBtn) {
      ioBtn.setAttribute('aria-pressed', state.iconOnly ? 'true' : 'false');
      ioBtn.title = state.iconOnly ? 'Развернуть боковую панель' : 'Свернуть в режим только иконки';
    }

    document.querySelectorAll('[data-hyp-theme-pick]').forEach(b => {
      b.classList.toggle('is-active', b.getAttribute('data-hyp-theme-pick') === state.hyperionTheme);
    });
    document.querySelectorAll('[data-hyp-view-pick]').forEach(b => {
      b.classList.toggle('is-active', b.getAttribute('data-hyp-view-pick') === state.viewMode);
    });
    document.querySelectorAll('[data-hyp-struct-pick]').forEach(b => {
      b.classList.toggle('is-active', b.getAttribute('data-hyp-struct-pick') === state.structId);
    });
    document.querySelectorAll('[data-hyp-pack-pick]').forEach(b => {
      b.classList.toggle('is-active', b.getAttribute('data-hyp-pack-pick') === state.iconPack);
    });
    const gd = document.getElementById('hypGlassDepthRange');
    if (gd && String(gd.value) !== String(state.glassDepth)) gd.value = String(state.glassDepth);
    const thMeta = document.getElementById('hypSidebarThemeLabel');
    if (thMeta) {
      const th = HYPERION_THEMES.find(x => x.id === state.hyperionTheme) || HYPERION_THEMES[2];
      thMeta.textContent = th.name;
    }
  }

  function populateHyperionSettingsPanels() {
    const themeGrid = document.getElementById('hypThemeGrid');
    if (themeGrid) {
      themeGrid.innerHTML = HYPERION_THEMES.map(t =>
        `<button type="button" class="hyp-choice-btn hv-facet-field" data-hyp-theme-pick="${t.id}" aria-label="Тема ${t.name}"><span style="width:12px;height:12px;border-radius:3px;background:${t.bg};border:2px solid ${t.accent};flex-shrink:0;"></span><span>${t.name}</span></button>`
      ).join('');
    }
    const viewGrid = document.getElementById('hypViewGrid');
    if (viewGrid) {
      viewGrid.innerHTML = VIEW_MODES.map(v =>
        `<button type="button" class="hyp-choice-btn hv-facet-field" data-hyp-view-pick="${v.id}" aria-label="Вид ${v.label}">${v.label}</button>`
      ).join('');
    }
    const structGrid = document.getElementById('hypStructGrid');
    if (structGrid) {
      structGrid.innerHTML = STRUCTURES.map(s =>
        `<button type="button" class="hyp-choice-btn hv-facet-field" data-hyp-struct-pick="${s.id}" aria-label="Структура ${s.label}">${s.label}</button>`
      ).join('');
    }
    const packGrid = document.getElementById('hypIconPackGrid');
    if (packGrid) {
      packGrid.innerHTML = ICON_PACKS.map(p =>
        `<button type="button" class="hyp-choice-btn hv-facet-field" data-hyp-pack-pick="${p.id}" aria-label="Иконки ${p.label}">${p.label}</button>`
      ).join('');
    }
  }

  function bindEvents() {
    document.addEventListener('click', (e) => {
      const navBtn = e.target?.closest?.('.hyp-nav-btn[data-hyp-tab]');
      if (navBtn) {
        navigateToTab(navBtn.getAttribute('data-hyp-tab'));
        return;
      }
      const thBtn = e.target?.closest?.('[data-hyp-theme-pick]');
      if (thBtn) { setHyperionTheme(thBtn.getAttribute('data-hyp-theme-pick'), { fromUser: true }); return; }
      const vwBtn = e.target?.closest?.('[data-hyp-view-pick]');
      if (vwBtn) { setViewMode(vwBtn.getAttribute('data-hyp-view-pick'), { fromUser: true }); return; }
      const stBtn = e.target?.closest?.('[data-hyp-struct-pick]');
      if (stBtn) { setStructure(stBtn.getAttribute('data-hyp-struct-pick'), { fromUser: true }); return; }
      const pkBtn = e.target?.closest?.('[data-hyp-pack-pick]');
      if (pkBtn) { setIconPack(pkBtn.getAttribute('data-hyp-pack-pick'), { fromUser: true }); return; }

      const cmdItem = e.target?.closest?.('.hyp-cmd-item[data-cmd-idx]');
      if (cmdItem) {
        const idx = parseInt(cmdItem.getAttribute('data-cmd-idx'), 10);
        const entry = currentCmdList[idx];
        closeAllOverlays();
        if (entry && entry.run) entry.run();
        return;
      }

      const act = e.target?.closest?.('[data-hyp-act]')?.getAttribute('data-hyp-act');
      if (act === 'openCmd') openCommandPalette();
      else if (act === 'openHotkeys') openHotkeysModal();
      else if (act === 'toggleEco') toggleLowPower();
      else if (act === 'toggleFullscreen') toggleFullscreen();
      else if (act === 'toggleIconOnly') toggleIconOnly();
      else if (act === 'scaleDown') stepUiScale(-0.05);
      else if (act === 'scaleReset') stepUiScale(0);
      else if (act === 'scaleUp') stepUiScale(0.05);
      else if (act === 'closeOverlay') closeAllOverlays();
      else if (e.target && e.target.classList && e.target.classList.contains('hyp-overlay')) closeAllOverlays();
    });

    const cmdInp = document.getElementById('hypCmdInput');
    if (cmdInp) {
      cmdInp.addEventListener('input', () => {
        state.cmdIndex = 0;
        renderCmdList(cmdInp.value);
      });
    }

    const gd = document.getElementById('hypGlassDepthRange');
    if (gd) {
      gd.addEventListener('input', () => setGlassDepth(gd.value, { fromUser: true }));
    }

    window.addEventListener('storm:theme-changed', (ev) => {
      const k = ev?.detail?.themeKey;
      if (!k) return;
      const cur = HYPERION_THEMES.find(x => x.id === state.hyperionTheme);
      if (cur && cur.ssot === k) return;
      const match = HYPERION_THEMES.find(x => x.ssot === k);
      if (match) {
        state.hyperionTheme = match.id;
        writeStore('storm_hyp_theme', match.id);
        applyStateToDom(false);
      }
    });

    const isTypingTarget = (target) => {
      if (!target) return false;
      const tag = String(target.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
    };

    const onFullscreenChange = () => {
      if (!document.fullscreenElement && !document.webkitFullscreenElement && document.documentElement.classList.contains('storm-fullscreen')) {
        applyFullscreenRestoreCleanup();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    window.addEventListener('keydown', (e) => {
      const typing = isTypingTarget(e.target);

      if ((e.code === 'F11' || e.key === 'F11') && !typing) {
        e.preventDefault();
        e.stopPropagation();
        toggleFullscreen();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        e.stopPropagation();
        openCommandPalette();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.code === 'KeyB' || e.key.toLowerCase() === 'b') && !typing) {
        e.preventDefault();
        e.stopPropagation();
        toggleIconOnly();
        return;
      }

      if (e.altKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
        e.preventDefault();
        setStructure('s' + e.key, { fromUser: true });
        return;
      }
      if (!typing && (e.key === '?' || e.code === 'F1')) {
        e.preventDefault();
        openHotkeysModal();
        return;
      }

      const cmdOpen = document.getElementById('hypCmdOverlay')?.classList.contains('open');
      if (cmdOpen) {
        if (e.key === 'Escape') {
          if (typeof global.registerEscapeHandler !== 'function') {
            e.preventDefault();
            closeAllOverlays();
          }
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          state.cmdIndex = Math.min(Math.max(0, currentCmdList.length - 1), state.cmdIndex + 1);
          renderCmdList(document.getElementById('hypCmdInput')?.value || '');
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          state.cmdIndex = Math.max(0, state.cmdIndex - 1);
          renderCmdList(document.getElementById('hypCmdInput')?.value || '');
          return;
        }
        if (e.key === 'Enter' && currentCmdList[state.cmdIndex]) {
          e.preventDefault();
          const entry = currentCmdList[state.cmdIndex];
          closeAllOverlays();
          entry.run();
          return;
        }
      }

      if (e.key === 'Escape') {
        if (typeof global.registerEscapeHandler !== 'function' && document.getElementById('hypHotkeysOverlay')?.classList.contains('open')) {
          e.preventDefault();
          closeAllOverlays();
          return;
        }
        if (!e.defaultPrevented && isStormFullscreenActive() && !document.querySelector('.storm-modal-backdrop.is-open, .hyp-overlay.open')) {
          e.preventDefault();
          toggleFullscreen(false);
        }
      }
    }, true);
  }

  function isTouchOrTvPointer() {
    try {
      const coarse = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const br = global.StormAndroidBridge || global.StormNativeApp;
      const isTv = Boolean(
        (document.body && (document.body.classList.contains('tv-mode') || document.body.classList.contains('form-factor-tv') || document.body.classList.contains('form-factor-mobile'))) ||
        (br && typeof br.isTvDevice === 'function' && br.isTvDevice())
      );
      return Boolean(coarse || isTv);
    } catch (_) {
      return false;
    }
  }

  function syncPointerShortcutHints() {
    const strip = isTouchOrTvPointer();
    if (document.documentElement) {
      document.documentElement.setAttribute('data-coarse-pointer', strip ? 'true' : 'false');
    }
    document.querySelectorAll('.hyp-cmd-btn-label').forEach(el => {
      if (!el.dataset.origLabel) el.dataset.origLabel = el.textContent || 'Команды (Ctrl+K)';
      el.textContent = strip
        ? el.dataset.origLabel.replace(/\s*\((?:Ctrl|Cmd)\+K\)/gi, '').trim()
        : el.dataset.origLabel;
    });
    document.querySelectorAll('[data-hyp-act="openCmd"]').forEach(btn => {
      if (!btn.dataset.origTitle) btn.dataset.origTitle = btn.getAttribute('title') || 'Палитра команд (Ctrl+K)';
      if (!btn.dataset.origAria) btn.dataset.origAria = btn.getAttribute('aria-label') || 'Палитра команд';
      const cleanTitle = strip ? btn.dataset.origTitle.replace(/\s*\((?:Ctrl|Cmd)\+K\)/gi, '').trim() : btn.dataset.origTitle;
      const cleanAria = strip ? btn.dataset.origAria.replace(/\s*(?:\((?:Ctrl|Cmd)\+K\)|(?:Ctrl|Cmd)\+K)/gi, '').trim() : btn.dataset.origAria;
      btn.setAttribute('title', cleanTitle);
      btn.setAttribute('aria-label', cleanAria);
      const kbd = btn.querySelector('.hyp-kbd');
      if (kbd) kbd.style.display = strip ? 'none' : '';
    });
    const searchHint = document.getElementById('search-shortcut-hint');
    if (searchHint) searchHint.style.display = strip ? 'none' : '';
  }

  function syncAutoLowPowerOnHardwareChange() {
    const tier = getStormPerfTier();
    if (document.documentElement) {
      document.documentElement.setAttribute('data-perf-tier', tier);
    }
    if (hasExplicitLowPowerPref()) return;
    const autoLp = tier === 'low';
    if (autoLp !== state.lowPower) {
      state.lowPower = autoLp;
      document.documentElement.setAttribute('data-low-power-pref', state.lowPower ? 'true' : 'false');
      syncControlsUi();
    }
  }

  let lastStickyH = -1;

  function syncStickyHeaderOffset() {
    const hdr = document.getElementById('storm-sticky-header-container');
    if (!hdr) return;
    const isUnpinned = hdr.getAttribute('data-sticky-unpinned') === 'true';
    const rect = hdr.getBoundingClientRect();
    const topOffset = isUnpinned
      ? Math.max(0, Math.ceil(rect.bottom))
      : Math.max(48, Math.ceil(rect.height));
    if (topOffset !== lastStickyH) {
      lastStickyH = topOffset;
      document.documentElement.style.setProperty('--storm-sticky-h', topOffset + 'px');
    }
  }

  let stickyScrollRaf = 0;
  function scheduleStickyHeaderSync() {
    const hdr = document.getElementById('storm-sticky-header-container');
    if (!hdr || hdr.getAttribute('data-sticky-unpinned') !== 'true') return;
    if (stickyScrollRaf) return;
    stickyScrollRaf = requestAnimationFrame(() => {
      stickyScrollRaf = 0;
      syncStickyHeaderOffset();
    });
  }

  function syncActiveSidebarTab() {
    const activeTab = (document.body && document.body.getAttribute('data-active-tab')) || 'home';
    document.querySelectorAll('#hypSidebarNav .hyp-nav-btn[data-hyp-tab]').forEach(btn => {
      const target = btn.getAttribute('data-hyp-tab');
      const isMatch = state.structId === 's4'
        ? (target === activeTab ||
          (target === 'anime-series' && activeTab === 'anime-movies') ||
          (target === 'series' && activeTab === 'cartoon-series'))
        : (target === activeTab);
      btn.classList.toggle('is-active', isMatch);
    });
    document.querySelectorAll('#hypBottomDock .hyp-nav-btn[data-hyp-tab]').forEach(btn => {
      const target = btn.getAttribute('data-hyp-tab');
      const isMatch = target === activeTab ||
        (target === 'anime-series' && activeTab === 'anime-movies') ||
        (target === 'series' && activeTab === 'cartoon-series');
      btn.classList.toggle('is-active', isMatch);
    });
  }

  function initHyperion() {
    populateHyperionSettingsPanels();
    attachSidebarResizer();
    bindEvents();
    syncAutoLowPowerOnHardwareChange();
    applyStateToDom(false);
    syncPointerShortcutHints();
    syncActiveSidebarTab();
    syncStickyHeaderOffset();
    const hdr = document.getElementById('storm-sticky-header-container');
    if (hdr && typeof ResizeObserver === 'function') {
      new ResizeObserver(() => syncStickyHeaderOffset()).observe(hdr);
    }
    if (hdr && typeof MutationObserver === 'function') {
      new MutationObserver(() => syncStickyHeaderOffset()).observe(hdr, {
        attributes: true,
        attributeFilter: ['data-sticky-unpinned', 'class', 'style']
      });
    }
    if (document.body && typeof MutationObserver === 'function') {
      let lastObservedTab = document.body.getAttribute('data-active-tab') || 'home';
      let lastObservedTv = document.body.classList.contains('tv-mode');
      let lastObservedFormHint = Boolean(
        lastObservedTv ||
        document.body.classList.contains('form-factor-tv') ||
        document.body.classList.contains('form-factor-mobile')
      );
      new MutationObserver(() => {
        const nextTab = document.body.getAttribute('data-active-tab') || 'home';
        const nextTv = document.body.classList.contains('tv-mode');
        const nextFormHint = Boolean(
          nextTv ||
          document.body.classList.contains('form-factor-tv') ||
          document.body.classList.contains('form-factor-mobile')
        );
        if (nextTab !== lastObservedTab) {
          lastObservedTab = nextTab;
          syncActiveSidebarTab();
        }
        if (nextTv !== lastObservedTv) {
          lastObservedTv = nextTv;
          syncAutoLowPowerOnHardwareChange();
        }
        if (nextFormHint !== lastObservedFormHint) {
          lastObservedFormHint = nextFormHint;
          syncPointerShortcutHints();
        }
      }).observe(document.body, {
        attributes: true,
        attributeFilter: ['data-active-tab', 'class']
      });
    }
    window.addEventListener('scroll', scheduleStickyHeaderSync, { passive: true });
    window.addEventListener('resize', () => {
      syncStickyHeaderOffset();
      syncPointerShortcutHints();
    }, { passive: true });
    if (typeof window.matchMedia === 'function') {
      try {
        const mq = window.matchMedia('(pointer: coarse)');
        if (typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', syncPointerShortcutHints);
        }
      } catch (_) {}
    }
  }

  global.getStormPerfTier = getStormPerfTier;

  global.StormHyperion = {
    THEMES: HYPERION_THEMES,
    VIEW_MODES,
    STRUCTURES,
    ICON_PACKS,
    getState: () => ({ ...state }),
    getPerfTier: getStormPerfTier,
    isLowPower: () => Boolean(state.lowPower || getStormPerfTier() === 'low'),
    setTheme: setHyperionTheme,
    setViewMode,
    setStructure,
    setIconPack,
    setGlassDepth,
    toggleLowPower,
    toggleFullscreen,
    toggleIconOnly,
    stepUiScale,
    openCommandPalette,
    openHotkeysModal,
    closeAllOverlays,
    syncEcosystemProfile: persistEcosystemProfile,
    syncPointerShortcutHints,
    syncStickyHeaderOffset,
    renderIconSvg
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHyperion);
  } else {
    initHyperion();
  }
})(typeof window !== 'undefined' ? window : globalThis);
