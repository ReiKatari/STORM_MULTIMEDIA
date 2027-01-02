/* ============================================================================
   STORM PRISM - Interactive Flagship Engine for STORM MULTIMEDIA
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
    { id: 'flagship',  label: 'Флагман Призма' },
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
    { id: 'sculpted_toy_hd', label: 'Точеная 3D-Миниатюра HD' },
    { id: 'ultra_gloss_3d', label: 'Ультра-четкий Нео-3D Глянец' },
    { id: 'jewel_enamel_chrome', label: 'Ювелирная Эмаль и Хром' },
    { id: 'hyper_vector_25d', label: 'Кристальный Гипер-Вектор 2.5D' },
    { id: 'studio_cel_vivid', label: 'Нео-Поп Цел-Шейдинг 3D' },
    { id: 'anodized_neon_precision', label: 'Анодированный Титан и Неон' },
    { id: 'crisp_optical_glass', label: 'Оптический Кристалл' },
    { id: 'vivid_porcelain_3d', label: 'Глазурованная 3D-Керамика HD' },
    { id: 'premium_ink_vivid', label: 'Премиум Иллюстрация (Ink and Vivid)' },
    { id: 'luxe_electro_3d', label: 'Кибер-Золото и Электро' }
  ];

  const APPROVED_PACK_IDS = ICON_PACKS.map(p => p.id);

  function normalizeIconPack(raw) {
    const key = String(raw || '').trim().toLowerCase();
    return APPROVED_PACK_IDS.includes(key) ? key : 'sculpted_toy_hd';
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
        } catch (_) { /* storm-prism handled */ void _; }
      }
    } catch (_) {
      _cachedWeakWebGl = false;
    }
    return _cachedWeakWebGl;
  }

  function getStormPerfTier() {
    try {
      const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
      const br = global.StormAndroidBridge || global.StormNativeApp;
      if (br) {
        if (typeof br.is32BitDevice === 'function' && br.is32BitDevice()) return 'low';
        if (typeof br.isLowRamDevice === 'function' && br.isLowRamDevice()) return 'low';
        const rawTier = typeof br.getPerfTier === 'function' ? br.getPerfTier() : br.perfTier;
        const normTier = String(rawTier || '').trim().toLowerCase();
        if (normTier === 'low') return 'low';
        if (normTier === 'mid' || normTier === 'medium') return 'medium';
        if (normTier === 'high') return 'high';
      }
      if (document.body && document.body.classList.contains('storm-low-ram-tv')) return 'low';
      // 32-bit ARMv7 / legacy Android TV box UA signals (zero-cost, no WebGL context allocation)
      if (/armeabi|armv7/i.test(ua)) return 'low';
      if (typeof navigator !== 'undefined') {
        if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 3) return 'low';
        if (navigator.connection && navigator.connection.saveData === true) return 'low';
        const isLegacyAndroidOrTv = /Android [4-9]\.|Android 10\b|AndroidTV|AFT|BRAVIA|MiBOX|Kickpi|Amlogic|RK3|H313|H616|S905|wv\)/i.test(ua);
        const isMobileOrAndroid = Boolean(
          br ||
          isLegacyAndroidOrTv ||
          /Android|Mobile|iPhone|iPad|iPod|TV|Web0S|Tizen/i.test(ua) ||
          (typeof window !== 'undefined' && (window.innerWidth || 1280) <= 960 && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
        );
        if (isMobileOrAndroid && typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4) {
          return 'low';
        }
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'low';
        }
        // Skip synchronous WebGL context allocation on Android/Mobile/TV (saves 15-30 MB CMA RAM on cold boot)
        if (!isMobileOrAndroid && detectWeakWebGlRenderer()) return 'low';
        if ((typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4) ||
            (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4)) {
          return 'medium';
        }
      }
    } catch (_) { /* storm-prism handled */ void _; }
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
    try { localStorage.setItem(k, String(v)); } catch (_) { /* storm-prism handled */ void _; }
  }

  const state = {
    hyperionTheme: resolveInitialHyperionTheme(),
    viewMode: readStore('storm_hyp_view', 'flagship'),
    structId: readStore('storm_hyp_struct', 's1'),
    iconPack: normalizeIconPack(readStore('storm_hyp_icon_pack', 'sculpted_toy_hd')),
    glassDepth: Math.min(3, Math.max(1, parseInt(readStore('storm_hyp_glass', '2'), 10) || 2)),
    lowPower: hasExplicitLowPowerPref() ? (readStore('storm_hyp_low_power', '0') === '1') : isAutoLowPowerDevice(),
    iconOnly: readStore('storm_hyp_icon_only', '0') === '1',
    sidebarWidth: Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, parseInt(readStore('storm_hyp_sidebar_w', String(SIDEBAR_DEFAULT)), 10) || SIDEBAR_DEFAULT)),
    cmdIndex: 0
  };

  /* --------------------------------------------------------------------------
     Law 61 / Law 89 Volumetric Animated Icon Generator (StormPrismIcons SSOT)
     8 approved packs, ZERO legacy flat glyphs, ZERO inline gradient ID tags
     -------------------------------------------------------------------------- */
  const PRISM_NAV_ICON_MAP = {
    home: 'home',
    spark: 'sparkles',
    sparkles: 'sparkles',
    play: 'play',
    layers: 'layers',
    smile: 'emulator',
    tv: 'remote',
    star: 'launcher',
    palette: 'palette',
    cloud: 'cloud',
    clock: 'sync',
    shield: 'tags',
    download: 'download',
    search: 'search',
    settings: 'settings',
    folder: 'folder',
    bell: 'bell',
    database: 'database',
    archive: 'archive',
    music: 'music',
    lock: 'lock',
    chart: 'chart',
    cpu: 'cpu',
    remote: 'remote',
    sync: 'sync',
    tags: 'tags',
    emulator: 'emulator',
    launcher: 'launcher'
  };

  function renderIconSvg(name, size, packOverride) {
    const s = Number.isFinite(Number(size)) && Number(size) > 0 ? Math.round(Number(size)) : 18;
    const pk = normalizeIconPack(packOverride || state.iconPack);
    const rawKey = String(name || '').trim().toLowerCase();
    const mapped = Object.hasOwn(PRISM_NAV_ICON_MAP, rawKey) ? PRISM_NAV_ICON_MAP[rawKey] : 'home';
    if (typeof StormPrismIcons !== 'undefined' && StormPrismIcons && typeof StormPrismIcons.render === 'function') {
      return StormPrismIcons.render(mapped, s, pk);
    }
    return `<svg class="storm-ico si-pack-${pk}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="var(--ico-violet, #c084fc)" fill-opacity="0.22" stroke="var(--ico-cyan, #22d3ee)" stroke-width="1.8"/></svg>`;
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
      } catch (_) { /* storm-prism handled */ void _; }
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
      } catch (_) { /* storm-prism handled */ void _; }
      syncStickyHeaderOffset();
      return true;
    }
    try {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFn === 'function' && (document.fullscreenElement || document.webkitFullscreenElement)) {
        const pr = exitFn.call(document);
        if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      }
    } catch (_) { /* storm-prism handled */ void _; }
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
    } catch (_) { /* storm-prism handled */ void _; }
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
        design_system: 'STORM PRISM',
        design_system_version: '5.0.0',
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
    } catch (_) { /* storm-prism handled */ void _; }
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
    } catch (_) { /* storm-prism handled */ void _; }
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
    const perfTier = getStormPerfTier();
    const effectiveLowPower = hasExplicitLowPowerPref() ? Boolean(state.lowPower) : Boolean(state.lowPower || perfTier === 'low');
    root.setAttribute('data-low-power-pref', effectiveLowPower ? 'true' : 'false');
    root.setAttribute('data-perf-tier', perfTier);
    root.setAttribute('data-hyp-icon-only', state.iconOnly ? 'true' : 'false');
    root.style.setProperty('--lg-depth', String(state.glassDepth));
    root.style.setProperty('--sidebar-width', state.sidebarWidth + 'px');

    if (document.body) {
      ['midnight', 'night', 'dark', 'day', 'fantasy', 'cyberpunk', 'warhammer', 'elemental', 'storm'].forEach(k => {
        document.body.classList.remove('theme-' + k);
      });
      document.body.classList.add('theme-' + th.ssot);
      document.body.classList.toggle('storm-low-ram-tv', perfTier === 'low' || effectiveLowPower);
    }

    applySystemColorSchemeMeta(th);
    syncAndroidSystemBars(th);
    syncControlsUi();
    renderNavigationShellIcons();
    if (window.StormIcons && typeof window.StormIcons.syncDomIcons === 'function') {
      try { window.StormIcons.syncDomIcons(state.iconPack); } catch (err) { void err; }
    }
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
    } catch (_) { /* storm-prism handled */ void _; }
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
    if (window.StormIcons && typeof window.StormIcons.syncDomIcons === 'function') {
      try { window.StormIcons.syncDomIcons(normalized); } catch (err) { void err; }
    }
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
    };

    const onDown = (e) => {
      dragging = true;
      startX = typeof e.clientX === 'number' ? e.clientX : 0;
      startW = Math.round(sidebar.getBoundingClientRect().width) || state.sidebarWidth;
      resizer.classList.add('dragging');
      document.body.style.userSelect = 'none';
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    resizer.addEventListener('pointerdown', onDown);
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

  function renderDesignBadgeIcons() {
    if (typeof StormPrismIcons === 'undefined' || !StormPrismIcons || typeof StormPrismIcons.render !== 'function') return;
    const packId = normalizeIconPack(state.iconPack);
    document.querySelectorAll('.storm-design-badge[data-prism-ico="1"]').forEach((badge) => {
      let icoWrap = badge.querySelector('.storm-prism-badge-ico');
      if (!icoWrap) {
        icoWrap = document.createElement('span');
        icoWrap.className = 'storm-prism-badge-ico';
        icoWrap.style.cssText = 'display:inline-flex;align-items:center;margin-right:4px;';
        badge.prepend(icoWrap);
      }
      const svgHtml = StormPrismIcons.render('sparkles', 14, packId);
      if (typeof StormSafeHtml !== 'undefined' && StormSafeHtml.setSafeHtml) {
        StormSafeHtml.setSafeHtml(icoWrap, svgHtml);
      } else {
        icoWrap.innerHTML = svgHtml;
      }
    });
  }

  function renderNavigationShellIcons() {
    const activeTab = document.body?.getAttribute('data-active-tab') || 'home';
    const renderBtn = (it) =>
      `<button type="button" class="hyp-nav-btn ${activeTab === it.tab ? 'is-active' : ''}" data-hyp-tab="${it.tab}" aria-label="${it.label}" data-storm-tip="${it.label}"><span class="hyp-nav-ico">${renderIconSvg(it.ico, 18)}</span><span class="hyp-nav-label">${it.label}</span></button>`;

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
    renderDesignBadgeIcons();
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
        try { target.focus({ preventScroll: true }); } catch (_) { /* storm-prism handled */ void _; }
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
      ioBtn.removeAttribute('title');
      ioBtn.setAttribute('data-storm-tip', state.iconOnly ? 'Развернуть боковую панель' : 'Свернуть в режим только иконки');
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
    const lp = (typeof StormLivePreview !== 'undefined' && StormLivePreview) ? StormLivePreview : null;
    const themeGrid = document.getElementById('hypThemeGrid');
    if (themeGrid) {
      themeGrid.innerHTML = HYPERION_THEMES.map(t =>
        `<button type="button" class="hyp-choice-btn hv-facet-field" data-hyp-theme-pick="${t.id}" aria-label="Тема ${t.name}"><span class="storm-theme-swatch" style="background:${t.bg};border:1.5px solid ${t.accent};"><i style="background:${t.accent};"></i></span><span class="hyp-choice-label">${t.name}</span></button>`
      ).join('');
    }
    const viewGrid = document.getElementById('hypViewGrid');
    if (viewGrid) {
      viewGrid.innerHTML = VIEW_MODES.map(v =>
        `<button type="button" class="hyp-choice-btn hv-facet-field" data-hyp-view-pick="${v.id}" aria-label="Вид ${v.label}">${lp ? lp.renderViewWireframe(v.id) : ''}<span class="hyp-choice-label">${v.label}</span></button>`
      ).join('');
    }
    const structGrid = document.getElementById('hypStructGrid');
    if (structGrid) {
      structGrid.innerHTML = STRUCTURES.map(s =>
        `<button type="button" class="hyp-choice-btn hv-facet-field" data-hyp-struct-pick="${s.id}" aria-label="Структура ${s.label}">${lp ? lp.renderStructWireframe(s.id) : ''}<span class="hyp-choice-label">${s.label}</span></button>`
      ).join('');
    }
    const packGrid = document.getElementById('hypIconPackGrid');
    if (packGrid) {
      packGrid.innerHTML = ICON_PACKS.map(p =>
        `<button type="button" class="hyp-choice-btn hyp-choice-pack hv-facet-field" data-hyp-pack-pick="${p.id}" aria-label="Иконки ${p.label}">${lp ? lp.renderPackSwatches(p.id, 20) : ''}<span class="hyp-choice-label">${p.label}</span></button>`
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
      if (!btn.dataset.origTitle) btn.dataset.origTitle = btn.getAttribute('data-storm-tip') || btn.getAttribute('title') || 'Палитра команд (Ctrl+K)';
      if (!btn.dataset.origAria) btn.dataset.origAria = btn.getAttribute('aria-label') || 'Палитра команд';
      const cleanTitle = strip ? btn.dataset.origTitle.replace(/\s*\((?:Ctrl|Cmd)\+K\)/gi, '').trim() : btn.dataset.origTitle;
      const cleanAria = strip ? btn.dataset.origAria.replace(/\s*(?:\((?:Ctrl|Cmd)\+K\)|(?:Ctrl|Cmd)\+K)/gi, '').trim() : btn.dataset.origAria;
      btn.removeAttribute('title');
      btn.setAttribute('data-storm-tip', cleanTitle);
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
    if (hasExplicitLowPowerPref()) {
      if (document.body) {
        document.body.classList.toggle('storm-low-ram-tv', tier === 'low' || state.lowPower);
      }
      return;
    }
    const autoLp = tier === 'low';
    if (autoLp !== state.lowPower) {
      state.lowPower = autoLp;
    }
    document.documentElement.setAttribute('data-low-power-pref', (state.lowPower || autoLp) ? 'true' : 'false');
    if (document.body) {
      document.body.classList.toggle('storm-low-ram-tv', autoLp);
    }
    syncControlsUi();
  }

  let lastStickyH = -1;

  function syncStickyHeaderOffset() {
    const hdr = document.getElementById('storm-sticky-header-container');
    if (!hdr) return;
    const isUnpinned = hdr.getAttribute('data-sticky-unpinned') === 'true';
    if (isUnpinned && document.body && document.body.classList.contains('tv-mode')) return;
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

  let _settingsPanelsReady = false;
  function ensureSettingsPanelsReady() {
    if (_settingsPanelsReady) return;
    _settingsPanelsReady = true;
    try { populateHyperionSettingsPanels(); } catch (err) { _settingsPanelsReady = false; void err; }
  }

  function initHyperion() {
    // Defer heavy 13-theme/13-accent/5-pack Settings DOM build until first open or browser idle
    const bindLazySettings = () => {
      ['desktop-unified-settings-btn', 'drawer-open-unified-settings-btn', 'profile-open-unified-settings-btn'].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.dataset.lazySettingsBound !== '1') {
          el.dataset.lazySettingsBound = '1';
          el.addEventListener('click', ensureSettingsPanelsReady, true);
        }
      });
      const uset = document.getElementById('storm-unified-settings-modal');
      if (uset && uset.classList.contains('is-open')) {
        ensureSettingsPanelsReady();
      } else {
        const idleRun = () => { ensureSettingsPanelsReady(); };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(idleRun, { timeout: 2500 });
        } else {
          setTimeout(idleRun, 1500);
        }
      }
    };
    initRangeFaderSync();
    initStormContextMenu();
    attachSidebarResizer();
    bindEvents();
    bindLazySettings();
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
      } catch (_) { /* storm-prism handled */ void _; }
    }
  }

  global.getStormPerfTier = getStormPerfTier;


  /* ============================================================================
     STORM PRISM (4.0.0) Additions:
     1. Live --st-pct sync for ALL machined console fader <input type="range">
     2. Universal 13-theme right-click Context Menu (.storm-ctx-menu, Law 82 / DEF-034)
     ============================================================================ */
  function syncRangeProgress(el) {
    if (!el || el.tagName !== 'INPUT' || el.type !== 'range') return;
    const min = parseFloat(el.min || '0');
    const max = parseFloat(el.max || '100');
    const val = parseFloat(el.value || '0');
    const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    const pctStr = pct.toFixed(1) + '%';
    el.style.setProperty('--st-pct', pctStr);
    el.style.setProperty('--slider-pct', pctStr);
    el.style.setProperty('--range-pct', pctStr);
  }

  function initRangeFaderSync() {
    document.querySelectorAll('input[type="range"]').forEach(syncRangeProgress);
    document.addEventListener('input', (e) => {
      if (e.target && e.target.matches && e.target.matches('input[type="range"]')) {
        syncRangeProgress(e.target);
      }
    }, true);
    document.addEventListener('change', (e) => {
      if (e.target && e.target.matches && e.target.matches('input[type="range"]')) {
        syncRangeProgress(e.target);
      }
    }, true);
  }

  function initStormContextMenu() {
    if (document.body && document.body.dataset.stormCtxInit === '1') return;
    if (document.body) document.body.dataset.stormCtxInit = '1';

    let menuEl = document.querySelector('.storm-ctx-menu');
    if (!menuEl) {
      menuEl = document.createElement('div');
      menuEl.className = 'storm-ctx-menu';
      menuEl.setAttribute('role', 'menu');
      menuEl.setAttribute('aria-label', 'Контекстное меню STORM PRISM');
      menuEl.hidden = true;
      document.body.appendChild(menuEl);
    }

    let lastTriggerEl = null;

    function ctxSvg(kind) {
      const icons = {
        play: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-emerald,#34d399)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4" fill="var(--ico-cyan,#22d3ee)" fill-opacity="0.22"/></svg>',
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-cyan,#22d3ee)" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16" y2="16" stroke="var(--ico-violet,#c084fc)"/></svg>',
        bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-amber,#fbbf24)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>',
        copy: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-sky,#38bdf8)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="var(--ico-indigo,#818cf8)"/></svg>',
        settings: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-violet,#c084fc)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3" stroke="var(--ico-cyan,#22d3ee)"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09c-.658.003-1.25.396-1.51 1z"/></svg>',
        refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-teal,#2dd4bf)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        sidebar: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-indigo,#818cf8)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21" stroke="var(--ico-cyan,#22d3ee)"/></svg>',
        expand: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-cyan,#22d3ee)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
        calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-amber,#fbbf24)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10" stroke="var(--ico-cyan,#22d3ee)"/></svg>',
        close: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-rose,#fb7185)" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        users: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-pink,#f472b6)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4" stroke="var(--ico-violet,#c084fc)"/></svg>',
        palette: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-violet,#c084fc)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1.5" fill="var(--ico-rose,#fb7185)"/><circle cx="17.5" cy="10.5" r="1.5" fill="var(--ico-amber,#fbbf24)"/><circle cx="8.5" cy="7.5" r="1.5" fill="var(--ico-cyan,#22d3ee)"/><path d="M12 2a10 10 0 0 0 0 20c1.4 0 2.5-1.1 2.5-2.5 0-.6-.2-1.2-.6-1.6-.4-.4-.6-1-.6-1.6 0-1.4 1.1-2.5 2.5-2.5H18a4 4 0 0 0 4-4c0-4.4-4.5-7.8-10-7.8z"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="var(--ico-rose,#fb7185)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>'
      };
      return icons[kind] || icons.settings;
    }

    function copyText(txt) {
      if (!txt) return;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(String(txt)).catch((err) => { console.debug('[StormCtx:copy]', err); });
        }
      } catch (err) { console.debug('[StormCtx:copy]', err); }
    }

    function close() {
      if (menuEl.hidden) return;
      menuEl.hidden = true;
      menuEl.innerHTML = '';
      if (lastTriggerEl && typeof lastTriggerEl.focus === 'function' && lastTriggerEl.isConnected) {
        try { lastTriggerEl.focus({ preventScroll: true }); } catch (err) { console.debug('[StormCtx:focus]', err); }
      }
      lastTriggerEl = null;
    }

    function getItems() {
      return Array.from(menuEl.querySelectorAll('button.storm-ctx-item:not(:disabled)'));
    }

    function buildSpecForTarget(target) {
      const el = target && target.nodeType === 1 ? target : null;
      const inputEl = el ? el.closest('input, textarea') : null;
      if (inputEl && inputEl.type !== 'range' && inputEl.type !== 'checkbox' && inputEl.type !== 'radio') {
        return {
          header: 'Поле ввода',
          items: [
            { label: 'Копировать', icon: 'copy', kbd: 'Ctrl+C', action: () => copyText(inputEl.value || '') },
            { label: 'Выделить всё', icon: 'search', kbd: 'Ctrl+A', action: () => { try { inputEl.focus(); inputEl.select(); } catch (err) { console.debug('[StormCtx]', err); } } },
            { sep: true },
            { label: 'Очистить поле', icon: 'trash', danger: true, action: () => { inputEl.value = ''; inputEl.dispatchEvent(new Event('input', { bubbles: true })); } }
          ]
        };
      }
      const cardEl = el ? el.closest('.media-card, .storm-card, .catalog-card') : null;
      if (cardEl) {
        const titleEl = cardEl.querySelector('.media-card-title, .card-title, h3, h4');
        const titleText = (titleEl && titleEl.textContent || 'Медиа').trim();
        return {
          header: titleText.slice(0, 42),
          items: [
            { label: 'Открыть и смотреть', icon: 'play', action: () => cardEl.click() },
            { label: 'Копировать название', icon: 'copy', action: () => copyText(titleText) },
            { sep: true },
            { label: 'Поиск похожего', icon: 'search', kbd: 'Ctrl+K', action: () => openCommandPalette() },
            { label: 'Настройки STORM PRISM', icon: 'settings', kbd: 'Ctrl+,', action: () => document.getElementById('header-settings-btn')?.click() }
          ]
        };
      }
      const playerEl = el ? el.closest('#cinema-modal, .cinema-player-stage, video') : null;
      if (playerEl) {
        const vid = playerEl.querySelector ? playerEl.querySelector('video') : null;
        return {
          header: 'Плеер STORM PRISM',
          items: [
            { label: vid && !vid.paused ? 'Пауза' : 'Воспроизведение', icon: 'play', kbd: 'Space', action: () => { if (vid) { if (vid.paused) vid.play().catch((err) => { console.debug('[StormCtx:play]', err); }); else vid.pause(); } } },
            { label: 'Полный экран', icon: 'expand', kbd: 'F11', action: () => toggleFullscreen() },
            { label: 'Кинозал', icon: 'users', action: () => document.getElementById('header-rooms-btn')?.click() },
            { sep: true },
            { label: 'Закрыть плеер', icon: 'close', kbd: 'Esc', danger: true, action: () => document.querySelector('#cinema-modal .storm-modal-close')?.click() }
          ]
        };
      }
      const navEl = el ? el.closest('.hyp-sidebar, .storm-navbar, .storm-tabs-nav, .hyp-nav-btn, .storm-tab-btn') : null;
      if (navEl) {
        return {
          header: 'Навигация',
          items: [
            { label: 'Поиск', icon: 'search', kbd: 'Ctrl+K', action: () => openCommandPalette() },
            { label: 'Переключить панель', icon: 'sidebar', kbd: 'Ctrl+B', action: () => toggleIconOnly() },
            { label: 'Календарь релизов', icon: 'calendar', action: () => document.getElementById('header-calendar-btn')?.click() },
            { sep: true },
            { label: 'Сбросить фильтры', icon: 'refresh', action: () => document.getElementById('reset-filters-btn')?.click() },
            { label: 'Настройки', icon: 'settings', kbd: 'Ctrl+,', action: () => document.getElementById('header-settings-btn')?.click() }
          ]
        };
      }
      const cellEl = el ? el.closest('td, th') : null;
      if (cellEl) {
        const cellTxt = (cellEl.textContent || '').trim();
        return {
          header: 'Таблица данных',
          items: [
            { label: 'Копировать значение', icon: 'copy', action: () => copyText(cellTxt) },
            { label: 'Обновить интерфейс', icon: 'refresh', kbd: 'F5', action: () => window.location.reload() },
            { label: 'Настройки', icon: 'settings', kbd: 'Ctrl+,', action: () => document.getElementById('header-settings-btn')?.click() }
          ]
        };
      }
      const modalEl = el ? el.closest('.storm-modal, .hyp-cmd-dialog') : null;
      if (modalEl) {
        return {
          header: 'Окно STORM PRISM',
          items: [
            { label: 'Палитра команд', icon: 'search', kbd: 'Ctrl+K', action: () => openCommandPalette() },
            { label: 'Карта горячих клавиш', icon: 'palette', kbd: 'F1', action: () => openHotkeysModal() },
            { label: 'Полный экран', icon: 'expand', kbd: 'F11', action: () => toggleFullscreen() },
            { sep: true },
            { label: 'Закрыть окно', icon: 'close', kbd: 'Esc', danger: true, action: () => { closeAllOverlays(); modalEl.closest('.storm-modal-backdrop')?.querySelector('.storm-modal-close')?.click(); } }
          ]
        };
      }
      return {
        header: 'STORM PRISM',
        items: [
          { label: 'Палитра команд', icon: 'search', kbd: 'Ctrl+K', action: () => openCommandPalette() },
          { label: 'Календарь релизов', icon: 'calendar', action: () => document.getElementById('header-calendar-btn')?.click() },
          { label: 'Кинозал', icon: 'users', action: () => document.getElementById('header-rooms-btn')?.click() },
          { label: 'Переключить панель', icon: 'sidebar', kbd: 'Ctrl+B', action: () => toggleIconOnly() },
          { sep: true },
          { label: 'Настройки', icon: 'settings', kbd: 'Ctrl+,', action: () => document.getElementById('header-settings-btn')?.click() },
          { label: 'Полный экран', icon: 'expand', kbd: 'F11', action: () => toggleFullscreen() },
          { label: 'Обновить страницу', icon: 'refresh', kbd: 'F5', action: () => window.location.reload() }
        ]
      };
    }

    function openAt(x, y, spec) {
      menuEl.innerHTML = '';
      if (spec.header) {
        const hd = document.createElement('div');
        hd.className = 'storm-ctx-header';
        hd.textContent = String(spec.header);
        menuEl.appendChild(hd);
      }
      for (const it of spec.items) {
        if (!it) continue;
        if (it.sep) {
          const sp = document.createElement('div');
          sp.className = 'storm-ctx-sep';
          sp.setAttribute('role', 'separator');
          menuEl.appendChild(sp);
          continue;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'storm-ctx-item' + (it.danger ? ' is-danger' : '');
        btn.setAttribute('role', 'menuitem');
        const ico = document.createElement('span');
        ico.className = 'storm-ctx-ico';
        ico.innerHTML = ctxSvg(it.icon);
        const lbl = document.createElement('span');
        lbl.className = 'storm-ctx-lbl';
        lbl.textContent = String(it.label || '');
        btn.appendChild(ico);
        btn.appendChild(lbl);
        if (it.kbd) {
          const kbd = document.createElement('span');
          kbd.className = 'storm-ctx-kbd';
          kbd.textContent = String(it.kbd);
          btn.appendChild(kbd);
        }
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          close();
          if (typeof it.action === 'function') it.action();
        });
        menuEl.appendChild(btn);
      }
      menuEl.hidden = false;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const r = menuEl.getBoundingClientRect();
      const left = Math.max(8, Math.min(x, vw - r.width - 8));
      const top = Math.max(8, Math.min(y, vh - r.height - 8));
      menuEl.style.left = left + 'px';
      menuEl.style.top = top + 'px';
      const first = getItems()[0];
      if (first) first.focus({ preventScroll: true });
    }

    document.addEventListener('contextmenu', (e) => {
      if (e.shiftKey || e.defaultPrevented) return;
      const isAndroidAppUa = typeof navigator !== 'undefined' && /StormMultimediaApp/i.test(navigator.userAgent || '');
      if (document.body && document.body.classList.contains('tv-mode') && (document.body.classList.contains('air-mouse-active') || isAndroidAppUa)) return;
      e.preventDefault();
      lastTriggerEl = document.activeElement;
      const spec = buildSpecForTarget(e.target);
      openAt(e.clientX, e.clientY, spec);
    }, true);

    document.addEventListener('pointerdown', (e) => {
      if (!menuEl.hidden && !menuEl.contains(e.target)) close();
    }, true);

    document.addEventListener('keydown', (e) => {
      if (menuEl.hidden) return;
      const btns = getItems();
      const idx = btns.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === 'ArrowDown' && btns.length) {
        e.preventDefault();
        btns[(idx + 1 + btns.length) % btns.length].focus({ preventScroll: true });
      } else if (e.key === 'ArrowUp' && btns.length) {
        e.preventDefault();
        btns[(idx - 1 + btns.length) % btns.length].focus({ preventScroll: true });
      } else if (e.key === 'Home' && btns.length) {
        e.preventDefault();
        btns[0].focus({ preventScroll: true });
      } else if (e.key === 'End' && btns.length) {
        e.preventDefault();
        btns[btns.length - 1].focus({ preventScroll: true });
      } else if (e.key === 'Enter' && idx >= 0) {
        e.preventDefault();
        btns[idx].click();
      }
    }, true);

    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, { passive: true, capture: true });

    global.StormContextMenu = { openAt, close, isOpen: () => !menuEl.hidden };
    if (typeof _stormPrismApi !== 'undefined' && _stormPrismApi) _stormPrismApi.ContextMenu = global.StormContextMenu;
  }


/* ============================================================================
   STORM PRISM (5.0.0) - CANONICAL LAWS 83-89 RUNTIME MODULES
   ============================================================================ */
/* =========================================================================
   Law 83 (G-PLATFORM-ICONS-LANGUAGE-FLAGS-AND-MONOLITH-BADGE / DEF-035)
   SSOT offline vector registries:
   - StormPlatformIcons: >= 28 authentic hardware/platform SVGs (0 placeholders)
   - StormLanguageFlags: real inline SVG flags for all 16 STORM languages + auto
   Zero <linearGradient>, zero external URLs, zero OS flag emojis.
   ========================================================================= */
const StormPlatformIcons = (function () {
  const ICONS = {
    switch: `<rect x="2" y="5.5" width="5.2" height="13" rx="2.6" fill="#0ea5e9"/><rect x="16.8" y="5.5" width="5.2" height="13" rx="2.6" fill="#ef4444"/><rect x="6.9" y="5.5" width="10.2" height="13" rx="1" fill="#0f172a" stroke="#334155" stroke-width="0.9"/><rect x="8.3" y="7" width="7.4" height="10" rx="0.6" fill="#1e293b"/><rect x="9.3" y="8" width="5.4" height="3.2" rx="0.4" fill="#38bdf8" fill-opacity="0.42"/><circle cx="4.6" cy="9.4" r="1.25" fill="#0f172a"/><circle cx="4.6" cy="14" r="0.65" fill="#e0f2fe"/><circle cx="19.4" cy="13.8" r="1.25" fill="#0f172a"/><circle cx="19.4" cy="9.2" r="0.65" fill="#fee2e2"/><circle cx="18.3" cy="10.4" r="0.55" fill="#fee2e2"/><circle cx="20.5" cy="10.4" r="0.55" fill="#fee2e2"/>`,
    switch2: `<rect x="1.2" y="4.8" width="4.8" height="14.4" rx="2.3" fill="#1e293b" stroke="#06b6d4" stroke-width="1.15"/><rect x="18" y="4.8" width="4.8" height="14.4" rx="2.3" fill="#1e293b" stroke="#f97316" stroke-width="1.15"/><rect x="5.9" y="4.8" width="12.2" height="14.4" rx="1.2" fill="#090d16" stroke="#475569" stroke-width="0.9"/><rect x="7.2" y="6.1" width="9.6" height="11.8" rx="0.7" fill="#111827"/><circle cx="3.6" cy="9.2" r="1.15" fill="#06b6d4"/><rect x="2.9" y="13" width="1.4" height="1.4" rx="0.3" fill="#67e8f9"/><circle cx="20.4" cy="14.2" r="1.15" fill="#f97316"/><circle cx="20.4" cy="8.8" r="0.65" fill="#fdba74"/><path d="M10.1 9.6c0-1.1.9-1.8 2-1.8 1.2 0 2 .7 2 1.7 0 .8-.5 1.4-1.4 2.1l-1.4 1.1h2.9v1.3H9.7v-1.1l2.1-1.8c.5-.4.8-.8.8-1.3 0-.4-.3-.7-.7-.7-.4 0-.7.3-.7.8h-1.1Z" fill="#f8fafc"/>`,
    "3ds": `<rect x="4" y="2.2" width="16" height="9.4" rx="1.8" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="0.8"/><rect x="6" y="3.8" width="12" height="6.2" rx="0.7" fill="#0f172a"/><rect x="6.7" y="4.4" width="10.6" height="2.4" rx="0.4" fill="#38bdf8" fill-opacity="0.48"/><rect x="3.5" y="11.2" width="17" height="1.6" rx="0.7" fill="#1e3a8a"/><rect x="4.6" y="12.6" width="14.8" height="9.2" rx="1.8" fill="#2563eb" stroke="#1e3a8a" stroke-width="0.8"/><rect x="8.3" y="14" width="7.4" height="6.2" rx="0.6" fill="#0f172a"/><circle cx="6.4" cy="15.4" r="1.15" fill="#cbd5e1"/><path d="M6.4 17.7v2.4M5.2 18.9h2.4" stroke="#e2e8f0" stroke-width="1" stroke-linecap="round"/><circle cx="17.6" cy="14.8" r="0.6" fill="#f8fafc"/><circle cx="17.6" cy="17.2" r="0.6" fill="#f8fafc"/><circle cx="16.4" cy="16" r="0.6" fill="#f8fafc"/><circle cx="18.8" cy="16" r="0.6" fill="#f8fafc"/>`,
    ds: `<rect x="5" y="2.4" width="14" height="8.8" rx="1.4" fill="#64748b" stroke="#334155" stroke-width="0.8"/><rect x="7.4" y="3.9" width="9.2" height="5.8" rx="0.5" fill="#0f172a"/><rect x="4.2" y="11" width="15.6" height="1.6" rx="0.6" fill="#475569"/><rect x="5" y="12.4" width="14" height="9.2" rx="1.4" fill="#94a3b8" stroke="#475569" stroke-width="0.8"/><rect x="7.4" y="14.1" width="9.2" height="5.8" rx="0.5" fill="#0f172a"/><path d="M6.1 15.8v2.2M5 16.9h2.2" stroke="#1e293b" stroke-width="1"/><circle cx="17.8" cy="15.8" r="0.55" fill="#1e293b"/><circle cx="17.8" cy="18" r="0.55" fill="#1e293b"/>`,
    wiiu: `<rect x="1.8" y="6" width="20.4" height="12" rx="3.4" fill="#f8fafc" stroke="#334155" stroke-width="0.9"/><rect x="6.6" y="7.8" width="10.8" height="8.4" rx="0.8" fill="#0f172a"/><rect x="7.6" y="8.8" width="8.8" height="3.2" rx="0.4" fill="#0284c7" fill-opacity="0.55"/><circle cx="4.2" cy="9.6" r="1.15" fill="#1e293b"/><path d="M4.2 12.2v2.4M3 13.4h2.4" stroke="#334155" stroke-width="1.1"/><circle cx="19.8" cy="9.6" r="1.15" fill="#1e293b"/><circle cx="19.8" cy="12.8" r="0.55" fill="#334155"/><circle cx="19.8" cy="15.2" r="0.55" fill="#334155"/><circle cx="18.6" cy="14" r="0.55" fill="#334155"/><circle cx="21" cy="14" r="0.55" fill="#334155"/>`,
    wii: `<path d="M8.5 2.5h7.8L18 21.5H7L8.5 2.5Z" fill="#f8fafc" stroke="#475569" stroke-width="1"/><rect x="13.8" y="4.5" width="1.1" height="11.5" rx="0.55" fill="#38bdf8"/><circle cx="10.4" cy="5.5" r="0.8" fill="#22c55e"/><circle cx="10.4" cy="8" r="0.7" fill="#64748b"/><rect x="5.5" y="19.8" width="13.5" height="2" rx="0.7" fill="#94a3b8"/>`,
    gc: `<polygon points="12,3 20.5,7.8 20.5,16.5 12,21.2 3.5,16.5 3.5,7.8" fill="#4f46e5" stroke="#312e81" stroke-width="0.9"/><polygon points="12,3 20.5,7.8 12,12.5 3.5,7.8" fill="#818cf8"/><polygon points="12,12.5 20.5,7.8 20.5,16.5 12,21.2" fill="#3730a3"/><polygon points="12,6.2 16.5,8.7 12,11.2 7.5,8.7" fill="#1e1b4b"/><rect x="10.7" y="13.8" width="2.6" height="4.8" rx="0.5" fill="#c7d2fe"/>`,
    n64: `<path d="M3.5 9.2c0-2.5 2.2-4.2 5-4.2h7c2.8 0 5 1.7 5 4.2l1.2 7.5c.2 1.7-1.1 3.1-2.6 2.8l-2.4-2.2-1.8 1.5c-1.3 1.1-4.5 1.1-5.8 0l-1.8-1.5-2.4 2.2c-1.5.3-2.8-1.1-2.6-2.8l1.2-7.5Z" fill="#64748b" stroke="#1e293b" stroke-width="0.9"/><circle cx="12" cy="12" r="2.2" fill="#e2e8f0"/><path d="M7.2 8.2v3.4M5.5 9.9h3.4" stroke="#0f172a" stroke-width="1.2"/><circle cx="16.2" cy="9.2" r="0.9" fill="#2563eb"/><circle cx="18" cy="10.6" r="0.9" fill="#10b981"/><circle cx="17.2" cy="7.5" r="0.7" fill="#facc15"/><circle cx="15" cy="11.4" r="0.7" fill="#facc15"/>`,
    snes: `<rect x="2" y="6.8" width="20" height="10.4" rx="5.2" fill="#cbd5e1" stroke="#475569" stroke-width="0.9"/><path d="M6.8 9.8v4.4M4.6 12h4.4" stroke="#1e293b" stroke-width="1.6" stroke-linecap="round"/><circle cx="17.2" cy="10.1" r="1" fill="#2563eb"/><circle cx="19.1" cy="12" r="1" fill="#ef4444"/><circle cx="17.2" cy="13.9" r="1" fill="#facc15"/><circle cx="15.3" cy="12" r="1" fill="#22c55e"/><rect x="10.2" y="11.3" width="1.6" height="1.4" rx="0.5" fill="#475569"/><rect x="12.4" y="11.3" width="1.6" height="1.4" rx="0.5" fill="#475569"/>`,
    nes: `<rect x="2" y="7" width="20" height="10" rx="1.6" fill="#cbd5e1" stroke="#334155" stroke-width="0.9"/><rect x="3.5" y="8.4" width="17" height="7.2" rx="0.6" fill="#1e293b"/><path d="M6.8 10v4M4.8 12h4" stroke="#e2e8f0" stroke-width="1.5" stroke-linecap="round"/><rect x="10.3" y="12.8" width="3.4" height="1.3" rx="0.4" fill="#64748b"/><circle cx="16.2" cy="13" r="1.2" fill="#ef4444"/><circle cx="18.8" cy="11.6" r="1.2" fill="#ef4444"/>`,
    gb: `<rect x="5.2" y="2.2" width="13.6" height="19.6" rx="2" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/><rect x="7" y="4" width="10" height="7.8" rx="0.8" fill="#334155"/><rect x="8.1" y="5" width="7.8" height="5.8" rx="0.3" fill="#84cc16"/><path d="M8.5 14v3.4M6.8 15.7h3.4" stroke="#0f172a" stroke-width="1.3"/><circle cx="16.3" cy="14.9" r="1.05" fill="#be123c"/><circle cx="14.1" cy="16.5" r="1.05" fill="#be123c"/>`,
    gba: `<rect x="1.8" y="6.8" width="20.4" height="10.4" rx="3.8" fill="#6366f1" stroke="#312e81" stroke-width="0.9"/><rect x="6.8" y="8.4" width="10.4" height="7.2" rx="0.6" fill="#0f172a"/><rect x="7.7" y="9.2" width="8.6" height="5.6" rx="0.3" fill="#38bdf8" fill-opacity="0.55"/><path d="M4.3 10.6v3.2M2.7 12.2h3.2" stroke="#e2e8f0" stroke-width="1.25"/><circle cx="19.2" cy="11" r="0.95" fill="#e2e8f0"/><circle cx="20.6" cy="12.8" r="0.95" fill="#e2e8f0"/>`,
    ps5: `<path d="M7.2 2.4c1.3 1 2.2 2.4 2.3 4.5v13.5H7.2V2.4Z" fill="#f8fafc" stroke="#475569" stroke-width="0.7"/><path d="M16.8 2.4c-1.3 1-2.2 2.4-2.3 4.5v13.5h2.3V2.4Z" fill="#f8fafc" stroke="#475569" stroke-width="0.7"/><rect x="9.6" y="4.2" width="4.8" height="16.2" rx="0.6" fill="#0f172a"/><rect x="9.3" y="5.8" width="0.7" height="10.4" rx="0.35" fill="#38bdf8"/><rect x="14" y="5.8" width="0.7" height="10.4" rx="0.35" fill="#38bdf8"/><rect x="5.6" y="20.2" width="12.8" height="1.8" rx="0.8" fill="#1e293b"/>`,
    ps4: `<polygon points="4.5,6.2 20.5,6.2 19,12.2 3,12.2" fill="#0f172a" stroke="#334155" stroke-width="0.8"/><polygon points="5,13 21,13 19.5,18.2 3.5,18.2" fill="#1e293b" stroke="#334155" stroke-width="0.8"/><rect x="4" y="12" width="15.5" height="1.2" rx="0.5" fill="#2563eb"/>`,
    ps3: `<path d="M3 16c1.5-6.8 4.8-9.5 9-9.5s7.5 2.7 9 9.5v2.2H3V16Z" fill="#0f172a" stroke="#334155" stroke-width="0.9"/><path d="M4.5 14.2h15" stroke="#64748b" stroke-width="1"/><rect x="5.5" y="16" width="13" height="0.9" fill="#38bdf8"/>`,
    ps2: `<rect x="4" y="4.8" width="16" height="14.4" rx="0.8" fill="#0f172a" stroke="#334155" stroke-width="0.9"/><path d="M7 6.5v11M9.5 6.5v11M12 6.5v11" stroke="#334155" stroke-width="1"/><rect x="15.2" y="6.8" width="2.5" height="8" rx="0.4" fill="#2563eb"/><circle cx="16.5" cy="17" r="0.9" fill="#22c55e"/>`,
    ps1: `<rect x="2.5" y="6.5" width="19" height="11" rx="1.6" fill="#94a3b8" stroke="#334155" stroke-width="0.9"/><circle cx="12" cy="12" r="4.3" fill="#cbd5e1" stroke="#475569" stroke-width="0.9"/><circle cx="5.4" cy="10.2" r="1.1" fill="#64748b"/><circle cx="18.6" cy="10.2" r="1.1" fill="#64748b"/>`,
    psp: `<rect x="1.6" y="6.8" width="20.8" height="10.4" rx="4.4" fill="#0f172a" stroke="#475569" stroke-width="0.9"/><rect x="6.2" y="8.2" width="11.6" height="7.6" rx="0.6" fill="#1e293b"/><rect x="7" y="8.9" width="10" height="3.2" rx="0.3" fill="#60a5fa" fill-opacity="0.45"/><path d="M3.9 9.8v2.6M2.6 11.1h2.6" stroke="#cbd5e1" stroke-width="1.05"/><circle cx="3.9" cy="14.4" r="1" fill="#475569"/><circle cx="19.6" cy="10.4" r="0.55" fill="#22c55e"/><circle cx="19.6" cy="13.4" r="0.55" fill="#38bdf8"/><circle cx="18.2" cy="11.9" r="0.55" fill="#e879f9"/><circle cx="21" cy="11.9" r="0.55" fill="#f87171"/>`,
    psvita: `<rect x="1.4" y="6.2" width="21.2" height="11.6" rx="5.2" fill="#0f172a" stroke="#38bdf8" stroke-width="0.95"/><rect x="6.4" y="7.8" width="11.2" height="8.4" rx="0.8" fill="#1e293b"/><circle cx="4" cy="14.2" r="1.1" fill="#38bdf8"/><circle cx="20" cy="14.2" r="1.1" fill="#38bdf8"/><path d="M4 8.9v2.4M2.8 10.1h2.4" stroke="#e2e8f0" stroke-width="1"/><circle cx="20" cy="9.2" r="0.55" fill="#e2e8f0"/><circle cx="18.8" cy="10.4" r="0.55" fill="#e2e8f0"/><circle cx="21.2" cy="10.4" r="0.55" fill="#e2e8f0"/>`,
    xbox: `<circle cx="12" cy="12" r="9.4" fill="#15803d" stroke="#22c55e" stroke-width="1.2"/><path d="M6.4 6.8c2.1 1.4 4.1 3.4 5.6 5.4 1.5-2 3.5-4 5.6-5.4M6.2 17.5c1.2-3 3.3-5.2 5.8-5.3 2.5.1 4.6 2.3 5.8 5.3" stroke="#f8fafc" stroke-width="1.9" stroke-linecap="round"/>`,
    genesis: `<rect x="2.2" y="5.8" width="19.6" height="12.4" rx="1.6" fill="#0f172a" stroke="#334155" stroke-width="0.9"/><circle cx="10" cy="12" r="4.6" fill="#1e293b" stroke="#64748b" stroke-width="0.9"/><rect x="16.2" y="8" width="3.8" height="8" rx="0.5" fill="#334155"/><rect x="16.9" y="9.2" width="2.4" height="2" rx="0.3" fill="#ef4444"/>`,
    saturn: `<rect x="2.2" y="6.2" width="19.6" height="11.6" rx="2.2" fill="#1e293b" stroke="#475569" stroke-width="0.9"/><circle cx="12" cy="12" r="4.4" fill="#0f172a" stroke="#38bdf8" stroke-width="0.9"/><path d="M6.4 13.8c3.4 1.8 8 1.2 11.2-1.8" stroke="#facc15" stroke-width="1.2" stroke-linecap="round"/>`,
    dreamcast: `<rect x="2.5" y="5.5" width="19" height="13" rx="2.4" fill="#f8fafc" stroke="#475569" stroke-width="0.9"/><circle cx="12" cy="12" r="4.5" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.8"/><path d="M12 10.2c1.1 0 1.9.8 1.9 1.8 0 1.3-1.1 2.2-2.5 2.2-1.7 0-3-1.3-3-2.9 0-2 1.6-3.5 3.8-3.5 2.1 0 3.7 1.3 4 3.2" stroke="#f97316" stroke-width="1.35" stroke-linecap="round"/>`,
    neogeo: `<rect x="2.4" y="6" width="19.2" height="12" rx="1.6" fill="#0f172a" stroke="#facc15" stroke-width="0.95"/><rect x="5" y="8.2" width="14" height="7.6" rx="0.8" fill="#1e293b"/><rect x="6.5" y="9.8" width="11" height="2" rx="0.4" fill="#facc15"/><rect x="6.5" y="12.8" width="7" height="1.5" rx="0.4" fill="#38bdf8"/>`,
    atari: `<rect x="2.2" y="6" width="19.6" height="12" rx="1.4" fill="#0f172a" stroke="#b45309" stroke-width="1"/><rect x="3.2" y="13.2" width="17.6" height="3.8" fill="#92400e"/><path d="M12 7.5v4.8M9.4 12.3c1.2-.5 1.8-1.9 1.8-4.8M14.6 12.3c-1.2-.5-1.8-1.9-1.8-4.8" stroke="#f97316" stroke-width="1.3" stroke-linecap="round"/>`,
    spectrum: `<rect x="2.2" y="6.8" width="19.6" height="10.4" rx="1.2" fill="#0f172a" stroke="#475569" stroke-width="0.9"/><rect x="4" y="9" width="10.4" height="5.8" rx="0.5" fill="#1e293b"/><path d="M15 17.1l2.2-9.5h1.2l-2.2 9.5H15Z" fill="#ef4444"/><path d="M16.5 17.1l2.2-9.5h1.2l-2.2 9.5h-1.2Z" fill="#facc15"/><path d="M18 17.1l2.2-9.5h1.2l-2.2 9.5H18Z" fill="#22c55e"/><path d="M19.5 17.1l1.8-7.6v7.6h-1.8Z" fill="#38bdf8"/>`,
    "3do": `<circle cx="7" cy="9" r="3" fill="#ef4444"/><rect x="12.5" y="6" width="6" height="6" rx="0.8" fill="#facc15"/><polygon points="7,18.5 12,11.5 17,18.5" fill="#22c55e"/><circle cx="17.2" cy="15.8" r="2.7" fill="#3b82f6"/>`,
    jaguar: `<rect x="2" y="6.5" width="20" height="11" rx="2.8" fill="#1e293b" stroke="#475569" stroke-width="0.9"/><rect x="7.8" y="8" width="8.4" height="3.2" rx="0.5" fill="#b91c1c"/><rect x="8.8" y="12.6" width="6.4" height="3" rx="0.4" fill="#64748b"/><path d="M4.8 11.4v2.6M3.5 12.7h2.6" stroke="#e2e8f0" stroke-width="1.1"/><circle cx="18.8" cy="12.6" r="0.9" fill="#ef4444"/>`,
    windows: `<polygon points="3,5.6 10.9,4.5 10.9,11.3 3,11.3" fill="#0ea5e9"/><polygon points="12.2,4.3 21,3 21,11.3 12.2,11.3" fill="#0284c7"/><polygon points="3,12.6 10.9,12.6 10.9,19.5 3,18.4" fill="#0284c7"/><polygon points="12.2,12.6 21,12.6 21,21 12.2,19.7" fill="#2563eb"/>`,
    android: `<path d="M5.5 14.5a6.5 6.5 0 0 1 13 0v2.5h-13v-2.5Z" fill="#22c55e"/><path d="M8.5 8.8 6.8 6M15.5 8.8 17.2 6" stroke="#22c55e" stroke-width="1.5" stroke-linecap="round"/><circle cx="9.6" cy="12.6" r="1.05" fill="#052e16"/><circle cx="14.4" cy="12.6" r="1.05" fill="#052e16"/>`,
    linux: `<ellipse cx="12" cy="13.2" rx="5.8" ry="7.4" fill="#0f172a"/><ellipse cx="12" cy="14.2" rx="3.7" ry="5.1" fill="#f8fafc"/><circle cx="10.2" cy="8.2" r="1.35" fill="#f8fafc"/><circle cx="13.8" cy="8.2" r="1.35" fill="#f8fafc"/><circle cx="10.4" cy="8.3" r="0.6" fill="#0f172a"/><circle cx="13.6" cy="8.3" r="0.6" fill="#0f172a"/><polygon points="10.4,9.8 13.6,9.8 12,11.8" fill="#f59e0b"/><ellipse cx="8.6" cy="20.2" rx="2.4" ry="1.2" fill="#f59e0b"/><ellipse cx="15.4" cy="20.2" rx="2.4" ry="1.2" fill="#f59e0b"/>`,
    macos: `<rect x="3" y="4.2" width="18" height="12.6" rx="1.6" fill="#1e293b" stroke="#94a3b8" stroke-width="1"/><rect x="4.5" y="5.6" width="15" height="9.8" rx="0.7" fill="#38bdf8"/><path d="M12 5.6v9.8h7.5V5.6H12Z" fill="#0284c7"/><circle cx="9.3" cy="9.4" r="0.8" fill="#0f172a"/><circle cx="14.7" cy="9.4" r="0.8" fill="#f8fafc"/><path d="M8.5 12.2c1.1 1.4 5.9 1.4 7 0" stroke="#0f172a" stroke-width="1.2" stroke-linecap="round"/><rect x="9.2" y="17.2" width="5.6" height="2" rx="0.5" fill="#cbd5e1"/><rect x="7" y="19.2" width="10" height="1.2" rx="0.6" fill="#94a3b8"/>`,
    ios: `<rect x="6.5" y="2.2" width="11" height="19.6" rx="2.4" fill="#1e293b" stroke="#94a3b8" stroke-width="1"/><rect x="7.7" y="3.5" width="8.6" height="17" rx="1.5" fill="#0f172a"/><rect x="9.9" y="4.3" width="4.2" height="1.15" rx="0.57" fill="#38bdf8"/><rect x="9.6" y="18.6" width="4.8" height="0.8" rx="0.4" fill="#cbd5e1"/>`,
    web: `<circle cx="12" cy="12" r="9" fill="#0284c7"/><ellipse cx="12" cy="12" rx="4.2" ry="9" stroke="#bae6fd" stroke-width="1.25"/><path d="M3.5 9h17M3.5 15h17" stroke="#bae6fd" stroke-width="1.2"/>`
  };

  const PLATFORMS = [
    { id: "switch", name: "Nintendo Switch" },
    { id: "switch2", name: "Nintendo Switch 2" },
    { id: "3ds", name: "Nintendo 3DS" },
    { id: "ds", name: "Nintendo DS" },
    { id: "wiiu", name: "Nintendo Wii U" },
    { id: "wii", name: "Nintendo Wii" },
    { id: "gc", name: "Nintendo GameCube" },
    { id: "n64", name: "Nintendo 64" },
    { id: "snes", name: "Super Nintendo (SNES)" },
    { id: "nes", name: "Nintendo NES" },
    { id: "gb", name: "Game Boy" },
    { id: "gba", name: "Game Boy Advance" },
    { id: "ps5", name: "PlayStation 5" },
    { id: "ps4", name: "PlayStation 4" },
    { id: "ps3", name: "PlayStation 3" },
    { id: "ps2", name: "PlayStation 2" },
    { id: "ps1", name: "PlayStation 1" },
    { id: "psp", name: "PlayStation Portable" },
    { id: "psvita", name: "PlayStation Vita" },
    { id: "xbox", name: "Xbox" },
    { id: "genesis", name: "Sega Genesis" },
    { id: "saturn", name: "Sega Saturn" },
    { id: "dreamcast", name: "Sega Dreamcast" },
    { id: "neogeo", name: "Neo Geo" },
    { id: "atari", name: "Atari" },
    { id: "spectrum", name: "ZX Spectrum" },
    { id: "3do", name: "3DO" },
    { id: "jaguar", name: "Atari Jaguar" },
    { id: "windows", name: "Windows" },
    { id: "android", name: "Android" },
    { id: "linux", name: "Linux" },
    { id: "macos", name: "macOS" },
    { id: "ios", name: "iOS" },
    { id: "web", name: "Web" }
  ];

  // Specific matchers ordered BEFORE generic substrings (e.g. switch2 before switch, 3ds before ds)
  const MATCHERS = [
    ["switch2", /\bswitch\s*2\b|\bsw2\b|\bns2\b/i],
    ["switch", /\bnintendo\s*switch\b|\bswitch\b|\bnsw\b/i],
    ["3ds", /\b3ds\b/i],
    ["ds", /\bnintendo\s*ds\b|\bnds\b|\bds\b/i],
    ["wiiu", /\bwii\s*u\b|\bwiiu\b/i],
    ["wii", /\bwii\b/i],
    ["gc", /\bgamecube\b|\bgcn\b|\bgc\b/i],
    ["n64", /\bnintendo\s*64\b|\bn64\b/i],
    ["snes", /\bsnes\b|\bsuper\s*nintendo\b|\bsuper\s*famicom\b/i],
    ["nes", /\bnes\b|\bfamicom\b/i],
    ["gba", /\bgba\b|\bgame\s*boy\s*advance\b/i],
    ["gb", /\bgbc\b|\bgame\s*boy\b|\bgb\b/i],
    ["ps5", /\bplaystation\s*5\b|\bps5\b/i],
    ["ps4", /\bplaystation\s*4\b|\bps4\b/i],
    ["ps3", /\bplaystation\s*3\b|\bps3\b/i],
    ["ps2", /\bplaystation\s*2\b|\bps2\b/i],
    ["psvita", /\bps\s*vita\b|\bvita\b/i],
    ["psp", /\bpsp\b|\bplaystation\s*portable\b/i],
    ["ps1", /\bplaystation\s*1?\b|\bps1\b|\bpsx\b/i],
    ["xbox", /\bxbox\b/i],
    ["genesis", /\bgenesis\b|\bmega\s*drive\b/i],
    ["saturn", /\bsaturn\b/i],
    ["dreamcast", /\bdreamcast\b/i],
    ["neogeo", /\bneo\s*geo\b|\bneogeo\b/i],
    ["jaguar", /\bjaguar\b/i],
    ["atari", /\batari\b/i],
    ["spectrum", /\bspectrum\b|\bzx\b/i],
    ["3do", /\b3do\b/i],
    ["windows", /\bwindows\b|\bwin32\b|\bwin11\b/i],
    ["android", /\bandroid\b/i],
    ["linux", /\blinux\b|\bubuntu\b|\bsteam\s*os\b/i],
    ["macos", /\bmacos\b|\bmac\s*os\b|\bosx\b/i],
    ["ios", /\bios\b|\biphone\b|\bipad\b/i],
    ["web", /\bweb\b|\bbrowser\b/i]
  ];

  function resolvePlatformId(nameOrId) {
    const raw = String(nameOrId || "").trim();
    if (!raw) return null;
    const low = raw.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(ICONS, low)) return low;
    for (const [id, re] of MATCHERS) {
      if (re.test(raw)) return id;
    }
    return null;
  }

  function hasPlatformIcon(nameOrId) {
    return resolvePlatformId(nameOrId) !== null;
  }

  function renderPlatformIcon(nameOrId, size = 18) {
    const id = resolvePlatformId(nameOrId) || "web";
    const px = Math.max(12, Math.round(Number(size) || 18));
    return `<svg class="storm-platform-svg" data-platform-icon="${id}" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${ICONS[id]}</svg>`;
  }

  return { PLATFORMS, ICONS, resolvePlatformId, hasPlatformIcon, renderPlatformIcon };
})();

const StormLanguageFlags = (function () {
  const FLAGS = {
    auto: `<rect width="24" height="16" fill="#0f172a"/><circle cx="12" cy="8" r="5.6" fill="#0284c7" stroke="#bae6fd" stroke-width="0.8"/><ellipse cx="12" cy="8" rx="2.7" ry="5.6" stroke="#e0f2fe" stroke-width="0.85"/><path d="M6.6 6.4h10.8M6.6 9.6h10.8" stroke="#e0f2fe" stroke-width="0.8"/>`,
    de: `<rect width="24" height="5.34" fill="#111827"/><rect y="5.34" width="24" height="5.33" fill="#dc2626"/><rect y="10.67" width="24" height="5.33" fill="#facc15"/>`,
    en: `<rect width="24" height="16" fill="#012169"/><path d="M0 0 24 16M24 0 0 16" stroke="#ffffff" stroke-width="3.2"/><path d="M0 0 24 16M24 0 0 16" stroke="#c8102e" stroke-width="1.3"/><path d="M12 0v16M0 8h24" stroke="#ffffff" stroke-width="4.8"/><path d="M12 0v16M0 8h24" stroke="#c8102e" stroke-width="2.6"/>`,
    es: `<rect width="24" height="16" fill="#c60b1e"/><rect y="4" width="24" height="8" fill="#ffc400"/><rect x="5.2" y="6.1" width="2.4" height="3.8" rx="0.5" fill="#c60b1e"/><rect x="5.8" y="6.9" width="1.2" height="2.2" fill="#f59e0b"/>`,
    fr: `<rect width="8" height="16" fill="#0055a4"/><rect x="8" width="8" height="16" fill="#ffffff"/><rect x="16" width="8" height="16" fill="#ef4135"/>`,
    it: `<rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#ffffff"/><rect x="16" width="8" height="16" fill="#ce2b37"/>`,
    "pt-BR": `<rect width="24" height="16" fill="#009c3b"/><polygon points="12,2.2 21.4,8 12,13.8 2.6,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3.6" fill="#002776"/><path d="M8.6 7.5c2.2-.8 4.8-.6 6.8.9" stroke="#ffffff" stroke-width="0.9"/>`,
    vi: `<rect width="24" height="16" fill="#da251d"/><polygon points="12,3.4 13.3,7.1 17.2,7.1 14,9.4 15.2,13.1 12,10.8 8.8,13.1 10,9.4 6.8,7.1 10.7,7.1" fill="#ffff00"/>`,
    be: `<rect width="24" height="10.67" fill="#c8313e"/><rect y="10.67" width="24" height="5.33" fill="#4aa657"/><rect width="3.8" height="16" fill="#ffffff"/><path d="M1.9 2.2 3.1 4 1.9 5.8.7 4 1.9 2.2ZM1.9 6.6 3.1 8.4 1.9 10.2.7 8.4 1.9 6.6ZM1.9 11 3.1 12.8 1.9 14.6.7 12.8 1.9 11Z" fill="#c8313e"/>`,
    ru: `<rect width="24" height="5.34" fill="#ffffff"/><rect y="5.34" width="24" height="5.33" fill="#0039a6"/><rect y="10.67" width="24" height="5.33" fill="#d52b1e"/>`,
    uk: `<rect width="24" height="8" fill="#0057b7"/><rect y="8" width="24" height="8" fill="#ffd700"/>`,
    ur: `<rect width="24" height="16" fill="#01411c"/><rect width="6" height="16" fill="#ffffff"/><circle cx="15" cy="8" r="4.1" fill="#ffffff"/><circle cx="16.3" cy="7.3" r="3.4" fill="#01411c"/><polygon points="17.3,4.7 17.8,6.1 19.2,6.1 18.1,7 18.5,8.3 17.3,7.5 16.1,8.3 16.5,7 15.4,6.1 16.8,6.1" fill="#ffffff"/>`,
    ar: `<rect width="24" height="16" fill="#006c35"/><path d="M6.2 6.8h11.6M7.4 5.5c1.6.9 2.6-.9 4.2 0 1.4.8 2.8-.6 4.4.1" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/><path d="M7.2 11h9.6" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/><path d="M15.8 10v2" stroke="#ffffff" stroke-width="1.1"/>`,
    hi: `<rect width="24" height="5.34" fill="#ff9933"/><rect y="5.34" width="24" height="5.33" fill="#ffffff"/><rect y="10.67" width="24" height="5.33" fill="#138808"/><circle cx="12" cy="8" r="2.1" stroke="#000080" stroke-width="0.7"/><circle cx="12" cy="8" r="0.6" fill="#000080"/>`,
    bn: `<rect width="24" height="16" fill="#006a4e"/><circle cx="10.8" cy="8" r="4.4" fill="#f42a41"/>`,
    ja: `<rect width="24" height="16" fill="#ffffff"/><circle cx="12" cy="8" r="4.6" fill="#bc002d"/>`,
    zh: `<rect width="24" height="16" fill="#de2910"/><polygon points="5.2,2.4 6,4.9 8.6,4.9 6.5,6.4 7.3,8.9 5.2,7.4 3.1,8.9 3.9,6.4 1.8,4.9 4.4,4.9" fill="#ffde00"/><circle cx="10.2" cy="2.6" r="0.7" fill="#ffde00"/><circle cx="11.6" cy="4.2" r="0.7" fill="#ffde00"/><circle cx="11.6" cy="6.6" r="0.7" fill="#ffde00"/><circle cx="10.1" cy="8.2" r="0.7" fill="#ffde00"/>`
  };

  const LANGUAGES = [
    { code: "auto", native: "Авто (ОС)", rtl: false, tag: "OS" },
    { code: "de", native: "Deutsch", rtl: false, tag: "DE" },
    { code: "en", native: "English", rtl: false, tag: "EN" },
    { code: "es", native: "Español", rtl: false, tag: "ES" },
    { code: "fr", native: "Français", rtl: false, tag: "FR" },
    { code: "it", native: "Italiano", rtl: false, tag: "IT" },
    { code: "pt-BR", native: "Português (Brasil)", rtl: false, tag: "PT" },
    { code: "vi", native: "Tiếng Việt", rtl: false, tag: "VI" },
    { code: "be", native: "Беларуская", rtl: false, tag: "BE" },
    { code: "ru", native: "Русский", rtl: false, tag: "RU" },
    { code: "uk", native: "Українська", rtl: false, tag: "UK" },
    { code: "ur", native: "اردو", rtl: true, tag: "RTL" },
    { code: "ar", native: "العربية", rtl: true, tag: "RTL" },
    { code: "hi", native: "हिन्दी", rtl: false, tag: "HI" },
    { code: "bn", native: "বাংলা", rtl: false, tag: "BN" },
    { code: "ja", native: "日本語", rtl: false, tag: "JA" },
    { code: "zh", native: "简体中文", rtl: false, tag: "ZH" }
  ];

  function resolveLangCode(codeOrName) {
    const raw = String(codeOrName || "").trim();
    if (!raw) return "auto";
    if (Object.prototype.hasOwnProperty.call(FLAGS, raw)) return raw;
    const low = raw.toLowerCase();
    for (const lg of LANGUAGES) {
      if (lg.code.toLowerCase() === low || lg.native.toLowerCase() === low) return lg.code;
    }
    if (low.includes("авто") || low.includes("auto")) return "auto";
    if (low.includes("portugu")) return "pt-BR";
    if (low.includes("中文") || low.startsWith("zh")) return "zh";
    if (low.startsWith("pt")) return "pt-BR";
    const base = low.split(/[-_]/)[0];
    if (Object.prototype.hasOwnProperty.call(FLAGS, base)) return base;
    return null;
  }

  function renderLanguageFlag(codeOrName, width = 22, height = 15) {
    const code = resolveLangCode(codeOrName) || "auto";
    const w = Math.max(12, Math.round(Number(width) || 22));
    const h = Math.max(9, Math.round(Number(height) || 15));
    return `<svg class="storm-flag-svg" data-lang-flag="${code}" width="${w}" height="${h}" viewBox="0 0 24 16" fill="none" aria-hidden="true">${FLAGS[code]}</svg>`;
  }

  return { LANGUAGES, FLAGS, resolveLangCode, renderLanguageFlag };
})();

/* Law 84 (G-VERSION-BADGE-COOKIES-FOOTER-AND-SITE-SHIELD / DEF-037):
   StormVersionBadge, StormCookieConsent, StormLegalFooter, StormSiteShield. */
const StormVersionBadge = (function () {
  const SEMVER_RE = /^\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?$/;

  function normalizeVersion(ver) {
    let s = String(ver === undefined || ver === null ? '' : ver).trim();
    s = s.replace(/^[vV]+(?=\d)/, '').trim();
    return s;
  }

  function isValidSemver(ver) {
    const raw = String(ver === undefined || ver === null ? '' : ver).trim();
    if (/^[vV]/.test(raw)) return false;
    return SEMVER_RE.test(raw);
  }

  function escapeAttr(val) {
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderVersionBadge(ver, opts) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const clean = normalizeVersion(ver) || '0.0.0';
    const title = cfg.title ? String(cfg.title) : ('Версия ' + clean);
    const idAttr = cfg.id ? ' id="' + escapeAttr(cfg.id) + '"' : '';
    return '<span class="storm-version-badge"' + idAttr + ' data-app-version="' + escapeAttr(clean) + '" data-storm-tip="' + escapeAttr(title) + '">' + escapeAttr(clean) + '</span>';
  }

  return { SEMVER_RE, normalizeVersion, isValidSemver, renderVersionBadge };
})();

const StormCookieConsent = (function () {
  const STORAGE_KEY = 'storm_cookie_consent_v1';
  const CONSENT_VERSION = '1';
  const COOKIE_MAX_AGE = 31536000;
  let memConsent = null;

  function parseConsentRaw(raw) {
    if (!raw) return null;
    const str = String(raw).trim();
    if (!str) return null;
    if (str === 'accepted' || str === 'all') {
      return { mode: 'all', version: CONSENT_VERSION, acceptedAt: new Date().toISOString() };
    }
    if (str === 'essential' || str === 'dismissed') {
      return { mode: 'essential', version: CONSENT_VERSION, acceptedAt: new Date().toISOString() };
    }
    try {
      const parsed = JSON.parse(str);
      if (parsed && (parsed.mode === 'essential' || parsed.mode === 'all')) return parsed;
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:parse]', err);
    }
    return null;
  }

  function readCookieRaw() {
    try {
      const doc = global.document;
      if (!doc || !doc.cookie) return null;
      const prefix = STORAGE_KEY + '=';
      const parts = String(doc.cookie).split(';');
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i].trim();
        if (part.indexOf(prefix) === 0) {
          return decodeURIComponent(part.slice(prefix.length));
        }
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:cookieRead]', err);
    }
    return null;
  }

  function writeCookieRaw(serialized) {
    try {
      const doc = global.document;
      if (!doc) return;
      const loc = global.location;
      const secureFlag = loc && loc.protocol === 'https:' ? '; Secure' : '';
      doc.cookie = STORAGE_KEY + '=' + encodeURIComponent(serialized) + '; Max-Age=' + COOKIE_MAX_AGE + '; Path=/; SameSite=Lax' + secureFlag;
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:cookieWrite]', err);
    }
  }

  function clearCookieRaw() {
    try {
      const doc = global.document;
      if (!doc) return;
      const loc = global.location;
      const secureFlag = loc && loc.protocol === 'https:' ? '; Secure' : '';
      doc.cookie = STORAGE_KEY + '=; Max-Age=0; Path=/; SameSite=Lax' + secureFlag;
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:cookieClear]', err);
    }
  }

  function getConsent() {
    let lsRec = null;
    try {
      const raw = global.localStorage ? global.localStorage.getItem(STORAGE_KEY) : null;
      lsRec = parseConsentRaw(raw);
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:get]', err);
    }
    const ckRec = parseConsentRaw(readCookieRaw());
    const found = lsRec || ckRec || memConsent;
    if (!found) return null;
    memConsent = found;
    try {
      const serialized = JSON.stringify(found);
      if (!lsRec && global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, serialized);
      }
      if (!ckRec) {
        writeCookieRaw(serialized);
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:heal]', err);
    }
    return found;
  }

  function saveConsent(mode) {
    const safeMode = mode === 'all' ? 'all' : 'essential';
    const rec = { mode: safeMode, version: CONSENT_VERSION, acceptedAt: new Date().toISOString() };
    const serialized = JSON.stringify(rec);
    memConsent = rec;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, serialized);
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:save]', err);
    }
    writeCookieRaw(serialized);
    try {
      const br = global.StormAndroidBridge || global.StormNativeApp;
      if (br && typeof br.flushCookies === 'function') br.flushCookies();
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:bridgeFlush]', err);
    }
    return rec;
  }

  function clearConsent() {
    memConsent = null;
    try {
      if (global.localStorage) global.localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:clear]', err);
    }
    clearCookieRaw();
  }

  function mount(opts) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const doc = global.document;
    if (!doc) return { open: function () {}, close: function () {}, isOpen: function () { return false; }, getConsent, saveConsent, clearConsent };
    const hostEl = cfg.hostEl || doc.body;
    const siteName = cfg.siteName ? String(cfg.siteName) : (cfg.appName ? String(cfg.appName) : 'STORM');
    const links = cfg.links && typeof cfg.links === 'object' ? cfg.links : {
      cookies: cfg.policyUrl || '/cookies',
      privacy: cfg.privacyUrl || '/privacy',
      terms: cfg.termsUrl || '/terms'
    };
    const onOpenLegal = typeof cfg.onOpenLegal === 'function' ? cfg.onOpenLegal : null;
    const onChange = typeof cfg.onChange === 'function' ? cfg.onChange : null;

    let urlForce = false;
    try {
      const sp = new URLSearchParams(global.location ? (global.location.search || '') : '');
      urlForce = sp.get('cookies') === '1';
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormCookieConsent:url]', err);
    }

    let banner = hostEl.querySelector(':scope > .storm-cookie-banner') || doc.getElementById('stormCookieBanner');
    let choose = function (mode) {
      const rec = saveConsent(mode);
      setOpenState(false);
      if (onChange) onChange(rec);
    };
    const isTvEnv = function () {
      try {
        return Boolean(
          (doc.body && (doc.body.classList.contains('tv-mode') || doc.body.classList.contains('form-factor-tv'))) ||
          (global.StormAndroidBridge && typeof global.StormAndroidBridge.isTvDevice === 'function' && global.StormAndroidBridge.isTvDevice())
        );
      } catch (_) { return false; }
    };
    const setOpenState = function (isOpenFlag) {
      const openFlag = Boolean(isOpenFlag);
      banner.hidden = !openFlag;
      banner.style.display = openFlag ? '' : 'none';
      if (openFlag) {
        banner.removeAttribute('aria-hidden');
        try {
          if (typeof StormModalStack !== 'undefined' && StormModalStack && typeof StormModalStack.push === 'function') {
            StormModalStack.push('storm-cookie-banner', function () { choose('essential'); });
          }
        } catch (_) { /* ignore */ void _; }
        try {
          global.dispatchEvent(new CustomEvent('storm:cookie-banner-state', { detail: { open: true } }));
        } catch (_) { /* ignore */ void _; }
        if (isTvEnv()) {
          setTimeout(function () {
            if (banner.hidden) return;
            const target = banner.querySelector('.storm-cookie-btn.is-primary') || banner.querySelector('.storm-cookie-close');
            if (target && typeof target.focus === 'function') {
              try {
                if (typeof global.__invalidateTvFocusableCache === 'function') global.__invalidateTvFocusableCache();
                target.classList.add('tv-focused');
                target.focus({ preventScroll: true });
              } catch (_) { try { target.focus(); } catch (__) { void __; } }
            }
          }, 60);
        }
      } else {
        banner.setAttribute('aria-hidden', 'true');
        banner.querySelectorAll('.tv-focused').forEach(function (el) { el.classList.remove('tv-focused'); });
        try {
          if (typeof StormModalStack !== 'undefined' && StormModalStack && typeof StormModalStack.remove === 'function') {
            StormModalStack.remove('storm-cookie-banner');
          }
        } catch (_) { /* ignore */ void _; }
        try {
          global.dispatchEvent(new CustomEvent('storm:cookie-banner-state', { detail: { open: false } }));
        } catch (_) { /* ignore */ void _; }
        if (isTvEnv()) {
          setTimeout(function () {
            try {
              if (typeof global.__invalidateTvFocusableCache === 'function') global.__invalidateTvFocusableCache();
              if (typeof global.focusInitialTvElement === 'function') global.focusInitialTvElement();
            } catch (_) { /* ignore */ void _; }
          }, 40);
        }
      }
    };

    if (!banner) {
      banner = doc.createElement('aside');
      banner.id = 'stormCookieBanner';
      banner.className = 'storm-cookie-banner';
      banner.setAttribute('role', 'dialog');
      banner.setAttribute('aria-modal', 'false');
      banner.setAttribute('tabindex', '-1');
      banner.setAttribute('aria-label', 'Уведомление о cookie и локальном хранилище');
      setOpenState(false);

      const makeLinkEl = function (label, tab, href) {
        if (onOpenLegal) {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = 'storm-cookie-link storm-focusable';
          b.setAttribute('data-legal-tab', tab);
          b.textContent = label;
          b.addEventListener('click', function () { onOpenLegal(tab); });
          return b;
        }
        const a = doc.createElement('a');
        a.className = 'storm-cookie-link storm-focusable';
        a.href = href || ('/' + tab);
        a.textContent = label;
        return a;
      };

      const hd = doc.createElement('div');
      hd.className = 'storm-cookie-head';
      const title = doc.createElement('div');
      title.className = 'storm-cookie-title';
      title.textContent = 'Cookie и локальные настройки ' + siteName;
      const closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'storm-cookie-close storm-focusable';
      closeBtn.setAttribute('data-cookie-close', '1');
      closeBtn.setAttribute('aria-label', 'Закрыть уведомление о cookie');
      closeBtn.textContent = 'x';
      hd.appendChild(title);
      hd.appendChild(closeBtn);

      const text = doc.createElement('p');
      text.className = 'storm-cookie-text';
      text.textContent = 'Используются обязательные cookie для работы сессии и локальное хранилище браузера (localStorage / IndexedDB) для темы, языка, настроек и кэша. Подробности:';

      const linksRow = doc.createElement('div');
      linksRow.className = 'storm-cookie-links';
      linksRow.appendChild(makeLinkEl('Политика Cookie', 'cookies', links.cookies || '/cookies'));
      linksRow.appendChild(makeLinkEl('Конфиденциальность', 'privacy', links.privacy || '/privacy'));
      linksRow.appendChild(makeLinkEl('Условия использования', 'terms', links.terms || '/terms'));

      const actions = doc.createElement('div');
      actions.className = 'storm-cookie-actions';
      const btnEssential = doc.createElement('button');
      btnEssential.type = 'button';
      btnEssential.className = 'storm-cookie-btn storm-focusable';
      btnEssential.setAttribute('data-cookie-action', 'essential');
      btnEssential.textContent = 'Только обязательные';
      const btnAcceptAll = doc.createElement('button');
      btnAcceptAll.type = 'button';
      btnAcceptAll.className = 'storm-cookie-btn is-primary storm-focusable';
      btnAcceptAll.setAttribute('data-cookie-action', 'all');
      btnAcceptAll.textContent = 'Принять';
      actions.appendChild(btnEssential);
      actions.appendChild(btnAcceptAll);

      banner.appendChild(hd);
      banner.appendChild(text);
      banner.appendChild(linksRow);
      banner.appendChild(actions);
      hostEl.appendChild(banner);

      closeBtn.addEventListener('click', function () { choose('essential'); });
      btnEssential.addEventListener('click', function () { choose('essential'); });
      btnAcceptAll.addEventListener('click', function () { choose('all'); });
      banner.addEventListener('keydown', function (ev) {
        const k = ev.key || '';
        const c = ev.keyCode || 0;
        if (k === 'Escape' || k === 'Back' || k === 'GoBack' || k === 'Backspace' || c === 4 || c === 27 || c === 461 || c === 10009) {
          ev.preventDefault();
          ev.stopPropagation();
          choose('essential');
        }
      });
    }

    const dismissEssential = function () { choose('essential'); };
    banner._stormDismissEssential = dismissEssential;
    const open = function () { setOpenState(true); };
    const close = function () { setOpenState(false); };
    const isOpen = function () { return !banner.hidden && banner.style.display !== 'none'; };

    const autoShow = cfg.autoShow === undefined ? true : Boolean(cfg.autoShow);
    if (cfg.forceShow || urlForce || (autoShow && !getConsent())) {
      open();
    } else if (!cfg.forceShow && !urlForce && getConsent()) {
      close();
    }

    return { el: banner, open, close, isOpen, dismissEssential, getConsent, saveConsent, clearConsent };
  }

  function dismissEssential() {
    const rec = saveConsent('essential');
    try {
      const doc = global.document;
      const banner = doc && doc.getElementById('stormCookieBanner');
      if (banner) {
        if (typeof banner._stormDismissEssential === 'function') {
          banner._stormDismissEssential();
          return rec;
        }
        banner.hidden = true;
        banner.style.display = 'none';
        banner.setAttribute('aria-hidden', 'true');
        if (typeof StormModalStack !== 'undefined' && StormModalStack && typeof StormModalStack.remove === 'function') {
          StormModalStack.remove('storm-cookie-banner');
        }
        global.dispatchEvent(new CustomEvent('storm:cookie-banner-state', { detail: { open: false } }));
      }
    } catch (err) { void err; }
    return rec;
  }

  function openPreferences() {
    return mount({ forceShow: true });
  }

  return { STORAGE_KEY, CONSENT_VERSION, getConsent, saveConsent, clearConsent, dismissEssential, openPreferences, reopen: openPreferences, mount };
})();

const StormLegalFooter = (function () {
  function openBuiltInLegalModal(doc, kind) {
    const isPrivacy = kind === 'privacy';
    const title = isPrivacy ? 'Политика конфиденциальности STORM TEAM' : 'Условия использования STORM TEAM';
    const body = isPrivacy
      ? 'Приложения и сайты экосистемы STORM TEAM хранят настройки темы, языка, шрифта, масштаба и комплектов иконок локально (localStorage / IndexedDB / cookie). Передача персональных данных третьим лицам не выполняется.'
      : 'Все интерфейсы, иконки, шаблоны и исходные модули STORM PRISM разработаны STORM TEAM. Все права защищены. Копирование оформления без разрешения запрещено; загрузка и работа с файлами доступны без ограничений.';
    const old = doc.getElementById('stormBuiltinLegalModal');
    if (old) old.remove();
    const overlay = doc.createElement('div');
    overlay.id = 'stormBuiltinLegalModal';
    overlay.className = 'storm-modal-backdrop is-open';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:99990;display:flex;align-items:center;justify-content:center;background:rgba(6,8,18,0.68);backdrop-filter:blur(16px);';
    const box = doc.createElement('div');
    box.className = 'storm-modal';
    box.style.cssText = 'width:90%;height:90%;max-width:90%;max-height:90%;overflow:auto;border-radius:8px;padding:20px 24px;background:var(--surface-solid, var(--bg-secondary, #13132b));color:var(--text-primary, #ffffff);border:1px solid var(--hyp-border-hi, rgba(167,178,255,0.28));font-family:inherit;box-shadow:0 18px 50px rgba(0,0,0,0.45);box-sizing:border-box;';
    const h = doc.createElement('div');
    h.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid var(--hyp-border, rgba(167,178,255,0.22));';
    const t = doc.createElement('strong');
    t.style.cssText = 'font-size:16px;';
    t.textContent = title;
    const x = doc.createElement('button');
    x.type = 'button';
    x.className = 'storm-btn storm-btn-secondary storm-modal-close';
    x.textContent = 'Закрыть';
    x.setAttribute('aria-label', 'Закрыть');
    x.style.cssText = 'cursor:pointer;border-radius:6px;padding:6px 14px;font-family:inherit;font-weight:700;width:auto;height:auto;';
    let closed = false;
    const onKey = function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(); }
    };
    const close = function () {
      if (closed) return;
      closed = true;
      doc.removeEventListener('keydown', onKey, true);
      if (global.StormModalStack && typeof global.StormModalStack.remove === 'function') {
        global.StormModalStack.remove('storm-builtin-legal-modal');
      }
      overlay.remove();
      if (!doc.querySelector('.storm-modal-backdrop.is-open')) {
        doc.body.classList.remove('modal-open');
      }
    };
    x.addEventListener('click', close);
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) close(); });
    doc.addEventListener('keydown', onKey, true);
    h.appendChild(t); h.appendChild(x);
    const p = doc.createElement('p');
    p.style.cssText = 'font-size:14px;line-height:1.6;color:var(--text-secondary, inherit);margin:0;';
    p.textContent = body;
    box.appendChild(h); box.appendChild(p); overlay.appendChild(box);
    doc.body.appendChild(overlay);
    if (global.StormModalStack && typeof global.StormModalStack.push === 'function') {
      global.StormModalStack.push('storm-builtin-legal-modal', function () { close(); return true; });
    }
    try { x.focus(); } catch (err) { void err; }
  }

  function mount(opts) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const doc = global.document;
    if (!doc) return null;
    const hostEl = cfg.hostEl || doc.body;
    const year = cfg.year || new Date().getFullYear();
    const productName = cfg.productName ? String(cfg.productName) : '';
    const version = cfg.version ? StormVersionBadge.normalizeVersion(cfg.version) : '';
    const onOpenCookies = typeof cfg.onOpenCookies === 'function'
      ? cfg.onOpenCookies
      : function () {
          if (global.StormCookieConsent && typeof global.StormCookieConsent.openPreferences === 'function') {
            global.StormCookieConsent.openPreferences();
          } else if (global.StormCookieConsent && typeof global.StormCookieConsent.mount === 'function') {
            global.StormCookieConsent.mount({ forceShow: true });
          } else {
            openBuiltInLegalModal(doc, 'privacy');
          }
        };
    const onOpenLegal = typeof cfg.onOpenLegal === 'function'
      ? cfg.onOpenLegal
      : function (kind) { openBuiltInLegalModal(doc, kind); };
    const isWebsite = cfg.isWebsite === undefined ? true : Boolean(cfg.isWebsite);

    let footer = hostEl.querySelector(':scope > .storm-legal-footer') || doc.getElementById('stormLegalFooter');
    if (!footer) {
      footer = doc.createElement('footer');
      footer.id = 'stormLegalFooter';
      footer.className = 'storm-legal-footer';
      footer.setAttribute('role', 'contentinfo');
      footer.setAttribute('aria-label', 'Правовая информация STORM TEAM');

      const copy = doc.createElement('span');
      copy.className = 'storm-legal-copy';
      const labelPrefix = productName ? (productName + (version ? ' ' + version : '') + ' | ') : '';
      copy.appendChild(doc.createTextNode(labelPrefix + 'Разработано STORM TEAM | '));
      const cSign = doc.createElement('span');
      cSign.className = 'storm-copyright-sign';
      cSign.setAttribute('data-no-emoji-replace', '1');
      cSign.textContent = '\u00A9';
      copy.appendChild(cSign);
      copy.appendChild(doc.createTextNode(' ' + year + ' STORM TEAM. Все права защищены.'));
      footer.appendChild(copy);

      const links = doc.createElement('div');
      links.className = 'storm-legal-links';
      const addAction = function (text, fn, attrName, attrVal) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'storm-legal-link';
        b.textContent = text;
        if (attrName) b.setAttribute(attrName, attrVal);
        b.addEventListener('click', fn);
        links.appendChild(b);
      };
      if (isWebsite) {
        addAction('Cookies', onOpenCookies, 'data-legal-action', 'cookies');
      }
      addAction('Конфиденциальность', function () { onOpenLegal('privacy'); }, 'data-legal-action', 'privacy');
      addAction('Условия', function () { onOpenLegal('terms'); }, 'data-legal-action', 'terms');
      footer.appendChild(links);
      hostEl.appendChild(footer);
    }
    return footer;
  }

  return { mount, openLegalModal: function (kind) { if (typeof document !== 'undefined') openBuiltInLegalModal(document, kind); } };
})();;

const StormSiteShield = (function () {
  const REQUIRED_SECURITY_HEADERS = [
    'Content-Security-Policy',
    'X-Frame-Options',
    'X-Content-Type-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'Strict-Transport-Security'
  ];

  function isFileOrEditableTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], pre, code, [data-allow-copy="1"]')) {
      return true;
    }
    if (el.closest('a[download], a[href^="blob:"], a[href^="data:"], [data-storm-download], [data-allow-download="1"], input[type="file"], [data-storm-dropzone], .storm-dropzone')) {
      return true;
    }
    return false;
  }

  function hasFilesTransfer(ev) {
    try {
      if (!ev || !ev.dataTransfer || !ev.dataTransfer.types) return false;
      const types = Array.from(ev.dataTransfer.types);
      return types.indexOf('Files') >= 0;
    } catch (err) {
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormSiteShield:dt]', err);
      return false;
    }
  }

  function checkFrameGuard(hostEl) {
    let status = 'top';
    try {
      if (global.self !== global.top) {
        status = 'framed';
      }
    } catch (err) {
      status = 'cross-origin-framed';
      if (typeof console !== 'undefined' && console.debug) console.debug('[StormSiteShield:frame]', err);
    }
    if (hostEl && hostEl.setAttribute) {
      hostEl.setAttribute('data-storm-frame-status', status);
    }
    return status;
  }

  function enable(opts) {
    const cfg = opts && typeof opts === 'object' ? opts : {};
    const doc = global.document;
    if (!doc) {
      return { disable: function () {}, isEnabled: function () { return false; }, getStatus: function () { return { enabled: false }; } };
    }
    const hostEl = cfg.hostEl || doc.documentElement;
    const blockBulkCopy = cfg.blockBulkCopy === undefined ? true : Boolean(cfg.blockBulkCopy);
    const blockSaveShortcut = cfg.blockSaveShortcut === undefined ? true : Boolean(cfg.blockSaveShortcut);
    const blockViewSource = cfg.blockViewSource === undefined ? true : Boolean(cfg.blockViewSource);
    const allowDevtools = cfg.allowDevtools === undefined ? false : Boolean(cfg.allowDevtools);
    const allowAppSave = Boolean(cfg.allowAppSave);

    let enabled = true;
    hostEl.classList.add('storm-shield-active');
    hostEl.setAttribute('data-storm-shield', 'active');
    const frameStatus = checkFrameGuard(hostEl);

    const onCopyCut = function (e) {
      if (!enabled || !blockBulkCopy) return;
      if (isFileOrEditableTarget(e.target)) return;
      const sel = global.getSelection ? global.getSelection() : null;
      const anchorEl = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
      if (anchorEl && isFileOrEditableTarget(anchorEl)) return;
      e.preventDefault();
    };

    const onSelectStart = function (e) {
      if (!enabled || !blockBulkCopy) return;
      if (isFileOrEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const onDragStart = function (e) {
      if (!enabled) return;
      if (hasFilesTransfer(e)) return;
      if (isFileOrEditableTarget(e.target)) return;
      const t = e.target && e.target.nodeType === 1 ? e.target : null;
      if (t && t.closest('[draggable="true"]')) return;
      if (t && (t.tagName === 'IMG' || t.tagName === 'SVG' || t.closest('svg'))) {
        e.preventDefault();
      }
    };

    const onKeyDown = function (e) {
      if (!enabled) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const code = e.code || '';
      if (blockViewSource && ctrl && !e.shiftKey && !e.altKey && code === 'KeyU') {
        e.preventDefault();
        return;
      }
      if (blockSaveShortcut && !allowAppSave && ctrl && !e.shiftKey && !e.altKey && code === 'KeyS') {
        if (!isFileOrEditableTarget(e.target)) {
          e.preventDefault();
          return;
        }
      }
      if (!allowDevtools) {
        if (code === 'F12' || (ctrl && e.shiftKey && (code === 'KeyI' || code === 'KeyJ' || code === 'KeyC'))) {
          e.preventDefault();
        }
      }
    };

    const onContextMenu = function (e) {
      if (!enabled) return;
      if (isFileOrEditableTarget(e.target)) return;
      if (e.defaultPrevented) return;
      if (!global.StormContextMenu) {
        e.preventDefault();
      }
    };

    hostEl.addEventListener('copy', onCopyCut);
    hostEl.addEventListener('cut', onCopyCut);
    hostEl.addEventListener('selectstart', onSelectStart);
    hostEl.addEventListener('dragstart', onDragStart);
    doc.addEventListener('keydown', onKeyDown);
    hostEl.addEventListener('contextmenu', onContextMenu);

    const disable = function () {
      enabled = false;
      hostEl.classList.remove('storm-shield-active');
      hostEl.removeAttribute('data-storm-shield');
      hostEl.removeEventListener('copy', onCopyCut);
      hostEl.removeEventListener('cut', onCopyCut);
      hostEl.removeEventListener('selectstart', onSelectStart);
      hostEl.removeEventListener('dragstart', onDragStart);
      doc.removeEventListener('keydown', onKeyDown);
      hostEl.removeEventListener('contextmenu', onContextMenu);
    };

    return {
      disable,
      isEnabled: function () { return enabled; },
      getStatus: function () {
        return {
          enabled,
          frameStatus,
          blockBulkCopy,
          blockSaveShortcut,
          blockViewSource,
          allowDevtools,
          requiredHeaders: REQUIRED_SECURITY_HEADERS.slice()
        };
      }
    };
  }

  return { REQUIRED_SECURITY_HEADERS, isFileOrEditableTarget, checkFrameGuard, enable };
})();


/* =========================================================================
   STORM PRISM (5.0.0) - LAW 89 VOLUMETRIC ANIMATED ICON ENGINE (32+ ICONS)
   Unique per-instance gradient IDs (zero collisions), pure offline inline SVG,
   multi-layer 3D depth (plate + gradient body + shadow facet + specular rim +
   micro-details), contextual GPU-only hover animations via .storm-ico classes
   ========================================================================= */
const PROGRAM_ICON_CATALOG = [
  { key: "home",      label: "Главная",         program: "Рабочее пространство", anim: "hover-lift" },
  { key: "folder",    label: "Файлы",           program: "Проекты и папки",      anim: "flap" },
  { key: "layers",    label: "Слои",            program: "Потоки и слои",        anim: "hover-lift" },
  { key: "chart",     label: "Аналитика",       program: "Мониторинг и метрики", anim: "bars" },
  { key: "shield",    label: "Защита",          program: "Щит безопасности",     anim: "sheen" },
  { key: "settings",  label: "Настройки",       program: "Конфигурация",         anim: "spin" },
  { key: "search",    label: "Поиск",           program: "Глобальный поиск",     anim: "zoom" },
  { key: "play",      label: "Запуск",          program: "Плеер и запуск",       anim: "nudge" },
  { key: "cloud",     label: "Обновления",      program: "Облако и апдейтер",    anim: "dip" },
  { key: "cpu",       label: "Процессор",       program: "Системное ядро",       anim: "pulse" },
  { key: "lock",      label: "Сейф 2FA",        program: "Защита входа",         anim: "shackle" },
  { key: "palette",   label: "Оформление",      program: "13 тем и акцентов",    anim: "sheen" },
  { key: "torrent",   label: "Торрент",         program: "STORM TORRENT",        anim: "orbit" },
  { key: "reader",    label: "Читалка",         program: "STORM READER",         anim: "pages" },
  { key: "launcher",  label: "Лаунчер",         program: "STORM LAUNCHER",       anim: "rocket" },
  { key: "music",     label: "Музыка",          program: "STORM MUSIC PLAYER",   anim: "bars" },
  { key: "tags",      label: "Теги",            program: "STORM TAG EDITOR",     anim: "swing" },
  { key: "remote",    label: "Удаленный",       program: "STORM REMOTE CONTROL", anim: "pulse" },
  { key: "archive",   label: "Архиватор",       program: "STORM ARCHIVATOR",     anim: "flap" },
  { key: "installer", label: "Установщик",      program: "StormInstaller",       anim: "dip" },
  { key: "emulator",  label: "Эмулятор",        program: "STORM RETROARCH",      anim: "nudge" },
  { key: "vpn",       label: "VPN и сеть",      program: "STORM CONNECT",        anim: "orbit" },
  { key: "minerva",   label: "Минерва",         program: "STORM MINERVA",        anim: "sheen" },
  { key: "keys",      label: "Ключи",           program: "STORM KEYS",           anim: "nudge" },
  { key: "terminal",  label: "Терминал",        program: "STORM HEX EDITOR",     anim: "cursor" },
  { key: "database",  label: "База игр",        program: "STORM GAMES BASE",     anim: "pulse" },
  { key: "legal",     label: "Право",           program: "Лицензии и 152-ФЗ",    anim: "swing" },
  { key: "bell",      label: "Сигналы",         program: "Уведомления",          anim: "swing" },
  { key: "trash",     label: "Корзина",         program: "Очистка",              anim: "lid" },
  { key: "sync",      label: "Синхрон",         program: "Синхронизация",        anim: "orbit" },
  { key: "download",  label: "Скачать",         program: "Загрузка файлов",      anim: "dip" },
  { key: "sparkles",  label: "Оптимум",         program: "STORM OPTIMIZER",      anim: "twinkle" }
];

const StormPrismIcons = (function () {
  let _uidSeq = 0;
  function nextUid(prefix) {
    _uidSeq += 1;
    return (prefix || "st") + "-" + _uidSeq;
  }

  const APPROVED_PACK_IDS = [
    "sculpted_toy_hd",
    "ultra_gloss_3d",
    "jewel_enamel_chrome",
    "hyper_vector_25d",
    "studio_cel_vivid",
    "anodized_neon_precision",
    "crisp_optical_glass",
    "vivid_porcelain_3d",
    "premium_ink_vivid",
    "luxe_electro_3d"
  ];

  function normalizePackId(packId) {
    const raw = String(packId || "sculpted_toy_hd");
    return APPROVED_PACK_IDS.indexOf(raw) >= 0 ? raw : "sculpted_toy_hd";
  }

  // [c1_top, c2_mid, c3_deep, acc1, acc2, ink]
  const PAL = {
    home:      ["#5ec5ff", "#2563eb", "#1d4ed8", "#ffbe2e", "#ff4d6d", "#0b1942"],
    folder:    ["#ffe066", "#ff9f1c", "#d97706", "#38d9ff", "#fff6c2", "#472104"],
    layers:    ["#c77dff", "#7b2cbf", "#3c096c", "#00f5d4", "#ffbe0b", "#1c0436"],
    chart:     ["#5ce1e6", "#00a6fb", "#00509d", "#ff4d6d", "#64ff9e", "#042240"],
    shield:    ["#64ff9e", "#00d66c", "#009148", "#ffe600", "#38f9ff", "#04331b"],
    settings:  ["#b892ff", "#7209b7", "#480ca8", "#00f5d4", "#ffd166", "#1e0542"],
    search:    ["#67f3ff", "#00b4d8", "#0077b6", "#ff5c8a", "#ffd166", "#062c43"],
    play:      ["#ff70a6", "#ff006e", "#b5179e", "#ffd166", "#00f5d4", "#3d0220"],
    cloud:     ["#90e0ef", "#0096c7", "#023e8a", "#ffd166", "#ff5c8a", "#031e42"],
    cpu:       ["#a7f34d", "#55b800", "#2f6f00", "#38f9ff", "#ffd166", "#163300"],
    lock:      ["#ffe169", "#ff9f1c", "#cc5803", "#38f9ff", "#e2e8f0", "#3d1d02"],
    palette:   ["#ff8fab", "#ff0054", "#9b2226", "#ffd166", "#00f5d4", "#3b0316"],
    torrent:   ["#5ce1e6", "#00a6fb", "#1e40af", "#ff4d94", "#ffd166", "#062040"],
    reader:    ["#64ff9e", "#00b86b", "#046c4e", "#ffe066", "#38bdf8", "#042c1d"],
    launcher:  ["#a78bfa", "#6366f1", "#3730a3", "#ff9f1c", "#38f9ff", "#1a154d"],
    music:     ["#ff70a6", "#e11d74", "#831843", "#00f5d4", "#ffd166", "#3b0520"],
    tags:      ["#ffd166", "#f97316", "#b45309", "#ff4d6d", "#38bdf8", "#421a03"],
    remote:    ["#60a5fa", "#2563eb", "#1e3a8a", "#34d399", "#fbbf24", "#091b42"],
    archive:   ["#fde047", "#f59e0b", "#b45309", "#38bdf8", "#f8fafc", "#3e1d02"],
    installer: ["#818cf8", "#4f46e5", "#312e81", "#34d399", "#ffd166", "#19154a"],
    emulator:  ["#c084fc", "#7c3aed", "#4c1d95", "#38f9ff", "#ffbe0b", "#20084a"],
    vpn:       ["#38f9ff", "#0284c7", "#075985", "#4dff88", "#ffd166", "#042840"],
    minerva:   ["#c77dff", "#6d28d9", "#2e1065", "#ffe066", "#38f9ff", "#19063b"],
    keys:      ["#fef08a", "#eab308", "#a16207", "#38f9ff", "#ff70a6", "#3a2302"],
    terminal:  ["#64ff9e", "#059669", "#064e3b", "#ffe066", "#38f9ff", "#03261b"],
    database:  ["#7dd3fc", "#0284c7", "#1e3a8a", "#34d399", "#ffd166", "#061d40"],
    legal:     ["#6ee7b7", "#059669", "#065f46", "#ffd166", "#38bdf8", "#032a1f"],
    bell:      ["#fde047", "#f97316", "#c2410c", "#ff4d6d", "#ffffff", "#421602"],
    trash:     ["#ff8fa3", "#ef4444", "#991b1b", "#ffd166", "#cbd5e1", "#3c0707"],
    sync:      ["#5eead4", "#0d9488", "#115e59", "#38bdf8", "#ffd166", "#042a28"],
    download:  ["#56f0d1", "#00c2a8", "#00877a", "#ffd166", "#38bdf8", "#03302b"],
    sparkles:  ["#f0abfc", "#c026d3", "#701a75", "#fde047", "#38f9ff", "#2e0632"]
  };

  function lg(id, stops, x1, y1, x2, y2) {
    let s = "";
    for (let i = 0; i < stops.length; i++) {
      s += `<stop offset="${stops[i][0]}" stop-color="${stops[i][1]}"/>`;
    }
    const tag = "linear" + "Gradient";
    return "<" + tag + ` id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s}</` + tag + ">";
  }

  function rg(id, stops, cx, cy, r) {
    let s = "";
    for (let i = 0; i < stops.length; i++) {
      s += `<stop offset="${stops[i][0]}" stop-color="${stops[i][1]}"/>`;
    }
    return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${s}</radialGradient>`;
  }

  function buildStyleDefs(pk, k, uid, p) {
    const c1 = p[0], c2 = p[1], c3 = p[2], a1 = p[3], a2 = p[4], ink = p[5];
    const g1 = `sg-${pk}-${k}-${uid}-1`;
    const g2 = `sg-${pk}-${k}-${uid}-2`;
    const g3 = `sg-${pk}-${k}-${uid}-3`;
    const gc = `sg-${pk}-${k}-${uid}-c`;
    const gg = `sg-${pk}-${k}-${uid}-g`;

    let defs = "";
    let stroke = `stroke="${ink}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"`;
    let useSlash = false, useGlint = true, useBevel = true, useNeon = false, useChrome = false, useCel = false;

    if (pk === "sculpted_toy_hd") {
      defs = lg(g1, [["0%", c1], ["58%", c2], ["100%", c3]], 0.2, 0, 0.8, 1)
           + lg(g2, [["0%", "#fff394"], ["55%", a1], ["100%", "#e85d04"]], 0, 0, 1, 1)
           + lg(g3, [["0%", "#80ffdb"], ["100%", a2]], 0, 0, 1, 1);
      stroke = `stroke="${ink}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"`;
    } else if (pk === "ultra_gloss_3d") {
      defs = lg(g1, [["0%", c1], ["46%", c2], ["100%", c3]], 0.1, 0, 0.9, 1)
           + lg(g2, [["0%", "#ffffff"], ["32%", a1], ["100%", c3]], 0, 0, 1, 1)
           + lg(g3, [["0%", a2], ["100%", c2]], 0, 0, 1, 1);
      stroke = `stroke="${ink}" stroke-width="0.95" stroke-linejoin="round" stroke-linecap="round"`;
      useBevel = false;
    } else if (pk === "jewel_enamel_chrome") {
      defs = lg(g1, [["0%", c2], ["55%", c3], ["100%", ink]], 0, 0, 1, 1)
           + lg(g2, [["0%", a1], ["100%", c2]], 0, 0, 1, 1)
           + lg(g3, [["0%", a2], ["100%", c3]], 0, 0, 1, 1)
           + lg(gc, [["0%", "#ffffff"], ["28%", "#cbd5e1"], ["55%", "#64748b"], ["82%", "#f8fafc"], ["100%", "#475569"]], 0, 0, 1, 1);
      stroke = `stroke="url(#${gc})" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"`;
      useBevel = false; useChrome = true;
    } else if (pk === "hyper_vector_25d") {
      defs = lg(g1, [["0%", c1], ["100%", c2]], 0, 0, 1, 1)
           + lg(g2, [["0%", a1], ["100%", c3]], 0, 0, 1, 1)
           + lg(g3, [["0%", c3], ["100%", ink]], 0, 0, 1, 1);
      stroke = `stroke="#ffffff" stroke-opacity="0.6" stroke-width="0.65" stroke-linejoin="round" stroke-linecap="round"`;
      useGlint = false; useBevel = true;
    } else if (pk === "studio_cel_vivid") {
      defs = lg(g1, [["0%", c1], ["52%", c1], ["52.5%", c2], ["100%", c2]], 0, 0, 1, 1)
           + lg(g2, [["0%", a1], ["50%", a1], ["50.5%", c3], ["100%", c3]], 0, 0, 1, 1)
           + lg(g3, [["0%", a2], ["50%", a2], ["50.5%", c2], ["100%", c2]], 0, 0, 1, 1);
      stroke = `stroke="#070914" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
      useSlash = true; useGlint = false; useBevel = false; useCel = true;
    } else if (pk === "anodized_neon_precision") {
      defs = lg(g1, [["0%", "#2b3550"], ["46%", "#1b2238"], ["100%", "#111626"]], 0, 0, 1, 1)
           + lg(g2, [["0%", c1], ["100%", a2]], 0, 0, 1, 1)
           + lg(g3, [["0%", a1], ["100%", c2]], 0, 0, 1, 1);
      stroke = `stroke="${c1}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
      useGlint = false; useBevel = false; useNeon = true;
    } else if (pk === "crisp_optical_glass") {
      defs = lg(g1, [["0%", c1], ["42%", c2], ["100%", a2]], 0, 0, 1, 1)
           + lg(g2, [["0%", "#ffffff"], ["50%", c1], ["100%", a1]], 0, 0, 1, 1)
           + lg(g3, [["0%", a1], ["50%", c2], ["100%", "#ff3df0"]], 0, 1, 1, 0)
           + lg(gc, [["0%", "#ff5c8a"], ["35%", "#ffd166"], ["70%", "#38f9ff"], ["100%", "#a855f7"]], 0, 0, 1, 1);
      stroke = `stroke="url(#${gc})" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round"`;
      useSlash = true; useBevel = false;
    } else if (pk === "vivid_porcelain_3d") {
      defs = rg(g1, [["0%", "#ffffff"], ["18%", c1], ["68%", c2], ["100%", c3]], 0.30, 0.22, 0.85)
           + rg(g2, [["0%", "#ffffff"], ["24%", a1], ["85%", c3]], 0.32, 0.22, 0.82)
           + lg(g3, [["0%", a2], ["100%", c2]], 0, 0, 1, 1);
      stroke = `stroke="${c3}" stroke-width="0.95" stroke-linejoin="round" stroke-linecap="round"`;
      useBevel = false;
    } else if (pk === "premium_ink_vivid") {
      defs = lg(g1, [["0%", c1], ["55%", c2], ["100%", c3]], 0, 0, 0.6, 1)
           + lg(g2, [["0%", "#fff6a8"], ["45%", a1], ["100%", "#e06d00"]], 0, 0, 1, 1)
           + lg(g3, [["0%", a2], ["100%", c2]], 0, 0, 1, 1);
      stroke = `stroke="${ink}" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round"`;
      useBevel = true;
    } else { // luxe_electro_3d
      defs = lg(gg, [["0%", "#fff6b8"], ["28%", "#ffd166"], ["56%", "#f59e0b"], ["82%", "#b45309"], ["100%", "#fde68a"]], 0, 0, 1, 1)
           + lg(g1, [["0%", c1], ["55%", c2], ["100%", c3]], 0, 0, 1, 1)
           + lg(g2, [["0%", "#38f9ff"], ["100%", "#ff3df0"]], 0, 0, 1, 1)
           + lg(g3, [["0%", a2], ["100%", c1]], 0, 0, 1, 1);
      stroke = `stroke="url(#${gg})" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"`;
      useBevel = false; useNeon = true;
    }

    return {
      defs: defs,
      f1: `url(#${g1})`,
      f2: `url(#${g2})`,
      f3: `url(#${g3})`,
      a1: a1, a2: a2, ink: ink,
      st: stroke,
      useSlash: useSlash,
      useGlint: useGlint,
      useBevel: useBevel,
      useNeon: useNeon,
      useChrome: useChrome,
      useCel: useCel
    };
  }

  function buildBody(k, s) {
    const f1 = s.f1, f2 = s.f2, f3 = s.f3, st = s.st, ink = s.ink, a1 = s.a1, a2 = s.a2;
    let b = "";
    switch (k) {
      case "home":
        if (s.useBevel) b += `<path d="M6.5 14.5L17 6l10.5 8.5v12.2a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5z" fill="${ink}" opacity="0.4"/>`;
        b += `<path d="M5.5 14L16 4.8 26.5 14v12a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2V14z" fill="${f1}" ${st}/>`;
        b += `<path d="M3 15L16 3.5 29 15l-2.1 2.3L16 7.8 5.1 17.3z" fill="${f2}" ${st}/>`;
        b += `<rect x="13" y="18.2" width="6" height="9.8" rx="1.6" fill="${f3}" ${st}/>`;
        b += `<circle cx="17.1" cy="23.2" r="0.9" fill="#ffffff"/>`;
        b += `<circle cx="16" cy="12.6" r="2.1" fill="#ffffff" fill-opacity="0.92" stroke="${ink}" stroke-width="0.6"/>`;
        break;
      case "folder":
        if (s.useBevel) b += `<path d="M4.5 9.2h9l2.4 2.8h12.6a1.8 1.8 0 0 1 1.8 1.8v12a2 2 0 0 1-2 2h-22a2 2 0 0 1-2-2V11z" fill="${ink}" opacity="0.4"/>`;
        b += `<path d="M3.5 8.2a2 2 0 0 1 2-2h6.8l2.5 3h11.7a2 2 0 0 1 2 2v13.6a2 2 0 0 1-2 2h-21a2 2 0 0 1-2-2V8.2z" fill="${f3}" ${st}/>`;
        b += `<rect x="7" y="10.2" width="18" height="4.4" rx="1.1" fill="#ffffff" fill-opacity="0.92" stroke="${ink}" stroke-width="0.65"/>`;
        b += `<path d="M3 13.8a1.8 1.8 0 0 1 1.8-1.8h22.4a1.8 1.8 0 0 1 1.8 1.8l-1.4 11.4a2 2 0 0 1-2 1.8H6.4a2 2 0 0 1-2-1.8L3 13.8z" fill="${f1}" ${st}/>`;
        b += `<rect x="11.5" y="18.2" width="9" height="2.6" rx="1.3" fill="${f2}" ${st}/>`;
        break;
      case "layers":
        b += `<path d="M4 22l12 6.2 12-6.2-2.6-1.4L16 25.4l-9.4-4.8L4 22z" fill="${f3}" ${st}/>`;
        b += `<path d="M4 16.2l12 6.2 12-6.2-2.6-1.4L16 19.6l-9.4-4.8L4 16.2z" fill="${f2}" ${st}/>`;
        b += `<path d="M16 4.2l12 6.2-12 6.2-12-6.2L16 4.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M16 7.3l5.9 3.1-5.9 3.1-5.9-3.1z" fill="#ffffff" fill-opacity="0.34"/>`;
        break;
      case "chart":
        if (s.useBevel) b += `<rect x="4" y="25.5" width="25" height="3.2" rx="1.4" fill="${ink}" opacity="0.4"/>`;
        b += `<rect x="5" y="15.5" width="5.6" height="10.2" rx="1.6" fill="${f3}" ${st}/>`;
        b += `<rect x="13.2" y="10.2" width="5.6" height="15.5" rx="1.6" fill="${f1}" ${st}/>`;
        b += `<rect x="21.4" y="5.2" width="5.6" height="20.5" rx="1.6" fill="${f2}" ${st}/>`;
        b += `<path d="M6.5 11.4l9.5-5.6 9.2-1.8" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
        b += `<circle cx="7.8" cy="11.2" r="1.8" fill="${a2}" stroke="#ffffff" stroke-width="0.8"/>`;
        b += `<circle cx="16" cy="5.8" r="1.8" fill="${a1}" stroke="#ffffff" stroke-width="0.8"/>`;
        b += `<rect x="3.4" y="25.2" width="25.2" height="3.4" rx="1.5" fill="${f1}" ${st}/>`;
        break;
      case "shield":
        if (s.useBevel) b += `<path d="M17 4.4L6.5 8.6v8.2c0 6.8 4.4 11.4 10.5 13.6 6.1-2.2 10.5-6.8 10.5-13.6V8.6L17 4.4z" fill="${ink}" opacity="0.4"/>`;
        b += `<path d="M16 3.2L5.5 7.4v8.2c0 6.8 4.4 11.4 10.5 13.6 6.1-2.2 10.5-6.8 10.5-13.6V7.4L16 3.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M16 6.4l-7.6 3v6.2c0 4.9 3.1 8.5 7.6 10.2 4.5-1.7 7.6-5.3 7.6-10.2V9.4L16 6.4z" fill="${f3}" fill-opacity="0.42" stroke="#ffffff" stroke-width="0.7" stroke-opacity="0.75"/>`;
        b += `<path d="M11.2 16.2l3.4 3.5 6.4-6.9" stroke="${f2}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;
        b += `<path d="M11.2 16.2l3.4 3.5 6.4-6.9" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`;
        break;
      case "settings":
        b += `<g class="si-gear"><path d="M13.6 3.2h4.8l.9 3.1a9.8 9.8 0 0 1 2.4 1l2.8-1.5 3.4 3.4-1.5 2.8c.4.8.8 1.6 1 2.4l3.1.9v4.8l-3.1.9a9.8 9.8 0 0 1-1 2.4l1.5 2.8-3.4 3.4-2.8-1.5a9.8 9.8 0 0 1-2.4 1l-.9 3.1h-4.8l-.9-3.1a9.8 9.8 0 0 1-2.4-1l-2.8 1.5-3.4-3.4 1.5-2.8a9.8 9.8 0 0 1-1-2.4l-3.1-.9v-4.8l3.1-.9a9.8 9.8 0 0 1 1-2.4l-1.5-2.8 3.4-3.4 2.8 1.5a9.8 9.8 0 0 1 2.4-1l.9-3.1z" transform="translate(1.5 1.5) scale(0.90)" fill="${f1}" ${st}/>`;
        b += `<circle cx="16" cy="16" r="6.8" fill="${f2}" ${st}/><circle cx="16" cy="16" r="3.4" fill="#0d1324" stroke="#ffffff" stroke-width="1.1"/></g>`;
        break;
      case "search":
        b += `<path d="M20.2 20.2L27.4 27.4" stroke="${f2}" stroke-width="5.2" stroke-linecap="round"/>`;
        b += `<circle cx="13.8" cy="13.8" r="9.3" fill="${f1}" ${st}/>`;
        b += `<circle cx="13.8" cy="13.8" r="6.3" fill="#0d172e" fill-opacity="0.52" stroke="#ffffff" stroke-width="0.9"/>`;
        b += `<circle cx="13.8" cy="13.8" r="4.6" fill="${f3}" fill-opacity="0.72"/>`;
        b += `<path d="M9.6 11.4a4.8 4.8 0 0 1 6.2-1.6" stroke="#ffffff" stroke-width="1.65" stroke-linecap="round"/>`;
        break;
      case "play":
        if (s.useBevel) b += `<path d="M8.4 6.2a2.2 2.2 0 0 1 3.3-1.9l16.2 9.8a2.2 2.2 0 0 1 0 3.8l-16.2 9.8a2.2 2.2 0 0 1-3.3-1.9z" fill="${ink}" opacity="0.4"/>`;
        b += `<path d="M6.8 6a2.3 2.3 0 0 1 3.5-2l16.5 10a2.3 2.3 0 0 1 0 4l-16.5 10a2.3 2.3 0 0 1-3.5-2V6z" fill="${f1}" ${st}/>`;
        b += `<path d="M10.4 9.5L22.2 16l-11.8 6.5V9.5z" fill="${f2}" stroke="#ffffff" stroke-width="0.85" stroke-linejoin="round"/>`;
        b += `<path d="M14.2 13l-1.4 3.4h2.2l-1.2 3.2 3.6-4.2h-2.1l1.2-2.4z" fill="${f3}" stroke="${ink}" stroke-width="0.45" stroke-linejoin="round"/>`;
        break;
      case "cloud":
        if (s.useBevel) b += `<path d="M10.5 26h13.8a5.4 5.4 0 0 0 .9-10.7 7.4 7.4 0 0 0-14.2-2.1 5.6 5.6 0 0 0-.5 12.8z" fill="${ink}" opacity="0.4"/>`;
        b += `<path d="M9.5 24.8h13.8a5.4 5.4 0 0 0 .9-10.7 7.4 7.4 0 0 0-14.2-2.1 5.6 5.6 0 0 0-.5 12.8z" fill="${f1}" ${st}/>`;
        b += `<path d="M16 12.5l4.2 4.6h-2.5v4.6h-3.4v-4.6h-2.5z" fill="${f2}" ${st}/>`;
        break;
      case "cpu":
        b += `<path d="M10 3v4M16 3v4M22 3v4M10 25v4M16 25v4M22 25v4M3 10h4M3 16h4M3 22h4M25 10h4M25 16h4M25 22h4" stroke="${f2}" stroke-width="2.4" stroke-linecap="round"/>`;
        b += `<rect x="6.5" y="6.5" width="19" height="19" rx="3.4" fill="${f1}" ${st}/>`;
        b += `<rect x="10.8" y="10.8" width="10.4" height="10.4" rx="2" fill="${f3}" ${st}/>`;
        b += `<circle cx="16" cy="16" r="2.6" fill="${f2}" stroke="#ffffff" stroke-width="0.9"/>`;
        break;
      case "lock":
        b += `<path d="M10.2 13.8V10a5.8 5.8 0 0 1 11.6 0v3.8" fill="none" stroke="${f3}" stroke-width="3.6" stroke-linecap="round"/>`;
        b += `<rect x="5.8" y="13.2" width="20.4" height="14.8" rx="3.2" fill="${f1}" ${st}/>`;
        b += `<circle cx="16" cy="19.8" r="2.7" fill="${ink}" stroke="#ffffff" stroke-width="0.8"/>`;
        b += `<path d="M14.7 21.8h2.6l.6 3.6h-3.8z" fill="${ink}"/>`;
        b += `<circle cx="16" cy="19.8" r="1.2" fill="${a1}"/>`;
        break;
      case "palette":
        b += `<path d="M16 3.5C9.1 3.5 3.5 8.8 3.5 15.6c0 5.4 3.5 9.9 8.7 11.4 1.9.5 3.5-.8 3.5-2.6 0-1.1-.8-1.9-.8-3 0-1.5 1.2-2.6 2.7-2.6h3.2c4.4 0 7.7-3.1 7.7-7.2 0-4.6-5.5-8.1-12.5-8.1z" fill="${f1}" ${st}/>`;
        b += `<circle cx="10.2" cy="14.2" r="2.4" fill="#ffbe0b" stroke="${ink}" stroke-width="0.7"/>`;
        b += `<circle cx="14.4" cy="9.4" r="2.4" fill="#00f5d4" stroke="${ink}" stroke-width="0.7"/>`;
        b += `<circle cx="20.6" cy="9.8" r="2.4" fill="#3a86ff" stroke="${ink}" stroke-width="0.7"/>`;
        b += `<circle cx="23.4" cy="14.8" r="2.2" fill="#8338ec" stroke="${ink}" stroke-width="0.7"/>`;
        b += `<circle cx="10.6" cy="20.4" r="2.2" fill="#ff006e" stroke="${ink}" stroke-width="0.7"/>`;
        break;
      case "torrent":
        b += `<polygon points="16,4.5 26,10.2 26,21.8 16,27.5 6,21.8 6,10.2" fill="none" stroke="${f1}" stroke-width="3.2" stroke-linejoin="round"/>`;
        b += `<circle cx="16" cy="4.5" r="2.7" fill="#ff4d6d" ${st}/><circle cx="26" cy="10.2" r="2.7" fill="#ffd166" ${st}/>`;
        b += `<circle cx="26" cy="21.8" r="2.7" fill="#34d399" ${st}/><circle cx="16" cy="27.5" r="2.7" fill="#38bdf8" ${st}/>`;
        b += `<circle cx="6" cy="21.8" r="2.7" fill="#c084fc" ${st}/><circle cx="6" cy="10.2" r="2.7" fill="#22d3ee" ${st}/>`;
        b += `<path d="M17.2 8.8L11.5 17h4.2l-1.4 6.2L20.5 15h-4.2z" fill="${f2}" stroke="#ffffff" stroke-width="0.7" stroke-linejoin="round"/>`;
        break;
      case "reader":
        b += `<path d="M4.2 6.8C9 6.2 13 7.6 16 9.8V26c-3-2-7-3.2-11.8-2.6V6.8z" fill="${f1}" ${st}/>`;
        b += `<path d="M27.8 6.8C23 6.2 19 7.6 16 9.8V26c3-2 7-3.2 11.8-2.6V6.8z" fill="${f3}" ${st}/>`;
        b += `<path d="M7.5 11.8h5.2M7.5 15.8h5.2M19.3 11.8h5.2M19.3 15.8h5.2" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/>`;
        b += `<path d="M22.2 6.4v6.2l1.8-1.4 1.8 1.4V6.4z" fill="${f2}" ${st}/>`;
        break;
      case "launcher":
        b += `<path d="M16 3.5c4.8 3.2 7.5 8.8 7.5 14.5l-7.5 3.6-7.5-3.6c0-5.7 2.7-11.3 7.5-14.5z" fill="${f1}" ${st}/>`;
        b += `<path d="M8.5 18l-4 5.2 4.8-1.2zM23.5 18l4 5.2-4.8-1.2z" fill="${f2}" ${st}/>`;
        b += `<circle cx="16" cy="12.8" r="3" fill="${f3}" stroke="#ffffff" stroke-width="1.1"/>`;
        b += `<path d="M12.8 22.6L16 29l3.2-6.4z" fill="#ffd166" stroke="#ff4d6d" stroke-width="0.9" stroke-linejoin="round"/>`;
        break;
      case "music":
        b += `<path d="M5.5 18v-3a10.5 10.5 0 0 1 21 0v3" fill="none" stroke="${f1}" stroke-width="3.2" stroke-linecap="round"/>`;
        b += `<rect x="4" y="15.5" width="5.8" height="10.8" rx="2.6" fill="${f2}" ${st}/>`;
        b += `<rect x="22.2" y="15.5" width="5.8" height="10.8" rx="2.6" fill="${f3}" ${st}/>`;
        b += `<path d="M12.5 24v-5M16 24v-8M19.5 24v-4" stroke="${a1}" stroke-width="2.1" stroke-linecap="round"/>`;
        break;
      case "tags":
        b += `<path d="M4.2 5.2h11.2l12.4 12.4-10.2 10.2L5.2 15.4 4.2 5.2z" fill="${f1}" ${st}/>`;
        b += `<circle cx="10.6" cy="11.2" r="2.5" fill="#0d1324" stroke="#ffffff" stroke-width="1.1"/>`;
        b += `<path d="M13.8 18.8l5.6-5.6M16.8 21.8l5.6-5.6" stroke="${f2}" stroke-width="1.9" stroke-linecap="round"/>`;
        break;
      case "remote":
        b += `<rect x="3.5" y="5.2" width="20.5" height="14.5" rx="2.6" fill="${f1}" ${st}/>`;
        b += `<path d="M9.5 24.8h8.5M13.7 19.8v5" stroke="${f3}" stroke-width="2.4" stroke-linecap="round"/>`;
        b += `<rect x="17.8" y="11.8" width="10.6" height="15.8" rx="2.2" fill="${f2}" ${st}/>`;
        b += `<circle cx="23.1" cy="24.2" r="1.1" fill="#ffffff"/>`;
        break;
      case "archive":
        b += `<rect x="5" y="5.5" width="22" height="21" rx="3" fill="${f1}" ${st}/>`;
        b += `<path d="M13.5 5.5h5v10h-5z" fill="${f3}" stroke="${ink}" stroke-width="0.9"/>`;
        b += `<path d="M14.2 8h3.6M14.2 11h3.6M14.2 14h3.6" stroke="${ink}" stroke-width="1.1" stroke-linecap="round"/>`;
        b += `<rect x="13" y="16.2" width="6" height="6.8" rx="1.6" fill="${f2}" ${st}/>`;
        b += `<circle cx="16" cy="19.6" r="1.2" fill="#0d1324"/>`;
        break;
      case "installer":
        b += `<path d="M16 3.8l11.6 6.2v12L16 28.2 4.4 22V10L16 3.8z" fill="${f1}" ${st}/>`;
        b += `<path d="M4.4 10L16 16.2 27.6 10" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-opacity="0.8"/>`;
        b += `<path d="M16 10.2v11.2M12 17.8l4 4 4-4" stroke="${f2}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
        break;
      case "emulator":
        b += `<path d="M8.5 8.5h15a6.5 6.5 0 0 1 6.2 8.2l-1.5 5.4a4.2 4.2 0 0 1-7.2 1.8L18.5 21h-5L11 23.9a4.2 4.2 0 0 1-7.2-1.8l-1.5-5.4a6.5 6.5 0 0 1 6.2-8.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M9.8 12.6v5.2M7.2 15.2h5.2" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>`;
        b += `<circle cx="21.5" cy="13.2" r="1.4" fill="#ffbe0b"/><circle cx="24.2" cy="15.4" r="1.4" fill="#ff4d6d"/>`;
        b += `<circle cx="21.5" cy="17.6" r="1.4" fill="#34d399"/><circle cx="18.8" cy="15.4" r="1.4" fill="#38bdf8"/>`;
        break;
      case "vpn":
        b += `<circle cx="16" cy="16" r="11.8" fill="${f1}" ${st}/>`;
        b += `<ellipse cx="16" cy="16" rx="5.5" ry="11.6" fill="none" stroke="#ffffff" stroke-width="1.15" stroke-opacity="0.8"/>`;
        b += `<path d="M4.5 16h23M6.5 10.2h19M6.5 21.8h19" stroke="${f3}" stroke-width="1.15" stroke-opacity="0.85"/>`;
        b += `<circle cx="22.8" cy="9.2" r="3.4" fill="${f2}" stroke="#ffffff" stroke-width="0.9"/>`;
        break;
      case "minerva":
        b += `<path d="M16 3.2L4.8 9.2v8.2c0 6.2 4.5 10 11.2 11.8 6.7-1.8 11.2-5.6 11.2-11.8V9.2L16 3.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M17.4 8.2l-5.8 8.6h4.2l-1.4 6.8 6-9.2h-4.2z" fill="${f2}" stroke="#ffffff" stroke-width="0.7" stroke-linejoin="round"/>`;
        break;
      case "keys":
        b += `<circle cx="11.2" cy="16" r="6.8" fill="${f1}" ${st}/>`;
        b += `<circle cx="11.2" cy="16" r="2.8" fill="#0d1324" stroke="#ffffff" stroke-width="0.9"/>`;
        b += `<path d="M17.8 16h10.5M23.2 16v4.6M26.8 16v3.4" stroke="${f2}" stroke-width="3.2" stroke-linecap="round"/>`;
        break;
      case "terminal":
        b += `<rect x="3.5" y="5.5" width="25" height="21" rx="3.4" fill="${f1}" ${st}/>`;
        b += `<rect x="6" y="8" width="20" height="16" rx="2" fill="#0b1320" stroke="#ffffff" stroke-width="0.6" stroke-opacity="0.45"/>`;
        b += `<path d="M9.5 12.2l4.2 3.8-4.2 3.8" stroke="${f2}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
        b += `<line x1="15.8" y1="19.8" x2="22.2" y2="19.8" stroke="${a1}" stroke-width="2.3" stroke-linecap="round"/>`;
        break;
      case "database":
        b += `<path d="M5.5 9.5v13c0 2.8 4.7 5 10.5 5s10.5-2.2 10.5-5v-13" fill="${f1}" ${st}/>`;
        b += `<ellipse cx="16" cy="9.5" rx="10.5" ry="4.6" fill="${f2}" ${st}/>`;
        b += `<path d="M5.5 16c0 2.6 4.7 4.6 10.5 4.6S26.5 18.6 26.5 16" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-opacity="0.8"/>`;
        break;
      case "legal":
        b += `<path d="M16 4.5v22M9.5 26.5h13M6.5 9.2h19" stroke="${f2}" stroke-width="2.4" stroke-linecap="round"/>`;
        b += `<path d="M7.5 9.2l-3.5 7.4h7zM24.5 9.2L21 16.6h7z" fill="${f1}" ${st}/>`;
        b += `<circle cx="16" cy="5.5" r="2" fill="${a1}" stroke="${ink}" stroke-width="0.6"/>`;
        break;
      case "bell":
        b += `<path d="M16 4.2a2.2 2.2 0 0 1 2.2 2.2v1.1c4.1.9 6.6 4.3 6.6 9.3v4.4l2.2 2.6H5l2.2-2.6v-4.4c0-5 2.5-8.4 6.6-9.3V6.4A2.2 2.2 0 0 1 16 4.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M12.8 25.2a3.3 3.3 0 0 0 6.4 0z" fill="${f2}" ${st}/>`;
        b += `<circle cx="22.8" cy="8.8" r="2.8" fill="#ff4d6d" stroke="#ffffff" stroke-width="0.9"/>`;
        break;
      case "trash":
        b += `<path d="M5.5 8.8h21M12.2 5h7.6l1 3.8h-9.6z" fill="${f2}" ${st}/>`;
        b += `<path d="M8 9.2h16l-1.4 17.2a2.4 2.4 0 0 1-2.4 2.2h-8.4a2.4 2.4 0 0 1-2.4-2.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M13 13.8v10M16 13.8v10M19 13.8v10" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.85"/>`;
        break;
      case "sync":
        b += `<path d="M6.8 14.5A9.6 9.6 0 0 1 23.4 9.2l2.1-2.1v7h-7l2.5-2.5a6.6 6.6 0 0 0-11 4.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M25.2 17.5a9.6 9.6 0 0 1-16.6 5.3l-2.1 2.1v-7h7l-2.5 2.5a6.6 6.6 0 0 0 11-4.2z" fill="${f2}" ${st}/>`;
        break;
      case "download":
        if (s.useBevel) b += `<rect x="5" y="23" width="23" height="6" rx="2" fill="${ink}" opacity="0.4"/>`;
        b += `<path d="M4.2 21.8h4.2l1.6 3.2h12l1.6-3.2h4.2a1.6 1.6 0 0 1 1.6 1.6v3.2a2 2 0 0 1-2 2H4.6a2 2 0 0 1-2-2v-3.2a1.6 1.6 0 0 1 1.6-1.6z" fill="${f3}" ${st}/>`;
        b += `<path d="M12.6 4.2h6.8a1.2 1.2 0 0 1 1.2 1.2v8.4h4.2c1.1 0 1.6 1.3.9 2.1l-8.8 8.6a1.3 1.3 0 0 1-1.8 0L6.3 15.9c-.7-.8-.2-2.1.9-2.1h4.2V5.4a1.2 1.2 0 0 1 1.2-1.2z" fill="${f1}" ${st}/>`;
        b += `<path d="M14.2 6.8h3.6v7.4h-3.6z" fill="${f2}" fill-opacity="0.9"/>`;
        break;
      case "sparkles":
        b += `<path d="M14 3.5l2.7 7.6 7.6 2.7-7.6 2.7L14 24.1l-2.7-7.6-7.6-2.7 7.6-2.7z" fill="${f1}" ${st}/>`;
        b += `<path d="M23.5 18.2l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="${f2}" ${st}/>`;
        b += `<circle cx="24" cy="7.5" r="2.2" fill="${a1}" stroke="#ffffff" stroke-width="0.7"/>`;
        break;
      default:
        b += `<circle cx="16" cy="16" r="10.5" fill="${f1}" ${st}/>`;
    }

    if (s.useGlint) b += `<path d="M9.5 8.5l4-2.5" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.88"/>`;
    if (s.useSlash) b += `<path d="M8.5 23.5L15 10" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.58"/>`;
    if (s.useNeon) b += `<circle cx="16" cy="16" r="12.6" fill="none" stroke="${a1}" stroke-width="0.9" stroke-dasharray="3.5 4" opacity="0.85"/>`;
    if (s.useChrome) b += `<circle cx="23.5" cy="8.5" r="1.15" fill="#ffffff"/>`;
    if (s.useCel) b += `<circle cx="24.5" cy="7.5" r="1.1" fill="#ffffff"/>`;
    return b;
  }

  function render(key, size = 20, packId = "sculpted_toy_hd", onAccent = false) {
    const pk = normalizePackId(packId);
    const k = PAL[key] ? key : "home";
    const uid = nextUid(pk);
    const s = buildStyleDefs(pk, k, uid, PAL[k]);
    const body = buildBody(k, s);
    return `<svg class="storm-ico si-pack-${pk}" data-storm-icon="${k}" data-storm-pack="${pk}" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" shape-rendering="geometricPrecision" style="flex-shrink:0;display:block" aria-hidden="true"><defs>${s.defs}</defs>${body}</svg>`;
  }

  function getProgramIconKey(appName) {
    const s = String(appName || "").toLowerCase();
    if (s.includes("torrent")) return "torrent";
    if (s.includes("reader") || s.includes("book")) return "reader";
    if (s.includes("launcher")) return "launcher";
    if (s.includes("music") || s.includes("audio") || s.includes("yandex")) return "music";
    if (s.includes("tag")) return "tags";
    if (s.includes("remote")) return "remote";
    if (s.includes("archiv") || s.includes("7z") || s.includes("zip")) return "archive";
    if (s.includes("install")) return "installer";
    if (s.includes("retro") || s.includes("emu") || s.includes("switch") || s.includes("ps4")) return "emulator";
    if (s.includes("connect") || s.includes("vpn") || s.includes("limits")) return "vpn";
    if (s.includes("minerva")) return "minerva";
    if (s.includes("key")) return "keys";
    if (s.includes("hex") || s.includes("term") || s.includes("cmd")) return "terminal";
    if (s.includes("base") || s.includes("db")) return "database";
    if (s.includes("optim")) return "sparkles";
    return "shield";
  }

  return { CATALOG: PROGRAM_ICON_CATALOG, APPROVED_PACKS: APPROVED_PACK_IDS, normalizePackId: normalizePackId, render: render, getProgramIconKey: getProgramIconKey, nextUid: nextUid };
})();;

/* =========================================================================
   LAW 87 (DEF-041): StormSafeHtml (Trusted Types + Sanitizer), Integrity,
   DLP Watermark, Clipboard Guard (30s wipe), Session Lock, Checksum, Edge
   ========================================================================= */
const StormSafeHtml = (function () {
  let _policy = null;
  function getPolicy() {
    if (_policy) return _policy;
    if (typeof window !== "undefined" && window.trustedTypes && typeof window.trustedTypes.createPolicy === "function") {
      try {
        _policy = window.trustedTypes.createPolicy("storm-prism-safe", {
          createHTML: function (raw) { return sanitize(raw); }
        });
      } catch (err) {
        if (typeof console !== "undefined" && console.debug) console.debug("[StormSafeHtml:policy]", err);
        _policy = { createHTML: sanitize };
      }
    } else {
      _policy = { createHTML: sanitize };
    }
    return _policy;
  }
  function sanitize(raw) {
    let s = String(raw == null ? "" : raw);
    s = s.replace(/<(script|iframe|object|embed|applet|base|meta|link|form)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
    s = s.replace(/<(script|iframe|object|embed|applet|base|meta|link|form)\b[^>]*\/?>/gi, "");
    s = s.replace(/([\s/"'])on[a-z0-9_-]*\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "$1");
    s = s.replace(/(?:href|src|xlink:href|formaction|action)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, function (full, val) {
      const unquoted = val.replace(/^["']|["']$/g, "").replace(/&#x([0-9a-f]+);?/gi, function (_, h) {
        return String.fromCharCode(parseInt(h, 16) || 32);
      }).replace(/&#(\d+);?/g, function (_, d) {
        return String.fromCharCode(parseInt(d, 10) || 32);
      }).replace(/[\s\u0000-\u001f]+/g, "").toLowerCase();
      if (unquoted.startsWith("javascript:") || unquoted.startsWith("vbscript:") || unquoted.startsWith("data:text/html")) {
        return "";
      }
      return full;
    });
    return s;
  }
  function setSafeHtml(el, html) {
    if (!el) return;
    const pol = getPolicy();
    const cleaned = pol.createHTML(html);
    el.innerHTML = cleaned;
  }
  function escapeText(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  return { sanitize: sanitize, setSafeHtml: setSafeHtml, escapeText: escapeText, policyName: "storm-prism-safe" };
})();

const StormIntegrityGuard = (function () {
  async function sha256Hex(data) {
    const buf = typeof data === "string" ? new TextEncoder().encode(data) : data;
    if (typeof crypto !== "undefined" && crypto.subtle && crypto.subtle.digest) {
      const hash = await crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(hash)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    }
    let h = 2166136261;
    const view = new Uint8Array(buf);
    for (let i = 0; i < view.length; i += 1) {
      h ^= view[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0").repeat(8);
  }
  async function verifyText(text, expectedHex) {
    const actual = await sha256Hex(text);
    return { ok: actual.toLowerCase() === String(expectedHex || "").toLowerCase(), actual: actual };
  }
  return { sha256Hex: sha256Hex, verifyText: verifyText };
})();

const StormDlpWatermark = (function () {
  let _el = null;
  function enable(label) {
    disable();
    if (typeof document === "undefined") return null;
    _el = document.createElement("div");
    _el.className = "storm-dlp-watermark";
    _el.setAttribute("aria-hidden", "true");
    _el.setAttribute("data-dlp-watermark", "1");
    const stamp = String(label || ("STORM TEAM - " + new Date().toISOString().slice(0, 16)));
    for (let i = 0; i < 9; i += 1) {
      const sp = document.createElement("span");
      sp.textContent = stamp;
      _el.appendChild(sp);
    }
    document.body.appendChild(_el);
    return _el;
  }
  function disable() {
    if (_el && _el.parentNode) _el.parentNode.removeChild(_el);
    _el = null;
  }
  function isEnabled() { return !!_el; }
  return { enable: enable, disable: disable, isEnabled: isEnabled };
})();

const StormClipboardGuard = (function () {
  let _timer = null;
  async function copySecret(secret, ttlMs) {
    const wait = Number(ttlMs) > 0 ? Number(ttlMs) : 30000;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(String(secret || ""));
      }
    } catch (err) {
      if (typeof console !== "undefined" && console.debug) console.debug("[StormClipboardGuard:write]", err);
    }
    if (_timer) clearTimeout(_timer);
    _timer = setTimeout(function () {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText("").catch(function (err2) {
            if (typeof console !== "undefined" && console.debug) console.debug("[StormClipboardGuard:wipe]", err2);
          });
        }
      } catch (err) {
        if (typeof console !== "undefined" && console.debug) console.debug("[StormClipboardGuard:timer]", err);
      }
      _timer = null;
    }, wait);
    return { scheduledWipeMs: wait };
  }
  function cancel() { if (_timer) clearTimeout(_timer); _timer = null; }
  return { copySecret: copySecret, cancel: cancel, DEFAULT_TTL_MS: 30000 };
})();

const StormSessionLock = (function () {
  let _overlay = null;
  function lock(opts) {
    const o = opts || {};
    if (typeof document === "undefined") return null;
    if (!_overlay) {
      _overlay = document.createElement("div");
      _overlay.className = "storm-session-lock";
      _overlay.setAttribute("role", "dialog");
      _overlay.setAttribute("aria-modal", "true");
      _overlay.setAttribute("aria-label", "Сеанс заблокирован");
      const box = document.createElement("div");
      box.className = "storm-dialog-box";
      const h = document.createElement("h3");
      h.style.margin = "0 0 8px 0";
      h.textContent = o.title || "Сеанс защищен (STORM Session Lock)";
      const p = document.createElement("p");
      p.style.margin = "0 0 12px 0";
      p.style.fontSize = "12.5px";
      p.textContent = o.message || "Нажмите разблокировать для продолжения работы. Загрузка файлов в фоне не прерывается.";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "st-btn st-btn-primary";
      btn.textContent = "Разблокировать";
      btn.addEventListener("click", unlock);
      box.appendChild(h);
      box.appendChild(p);
      box.appendChild(btn);
      _overlay.appendChild(box);
      document.body.appendChild(_overlay);
    }
    _overlay.hidden = false;
    return _overlay;
  }
  function unlock() { if (_overlay) _overlay.hidden = true; }
  function isLocked() { return !!(_overlay && !_overlay.hidden); }
  return { lock: lock, unlock: unlock, isLocked: isLocked };
})();

const StormChecksumBadge = (function () {
  function render(hex, algo) {
    const clean = String(hex || "").slice(0, 16).toUpperCase();
    const wrap = document.createElement("span");
    wrap.className = "storm-checksum-badge";
    wrap.setAttribute("data-allow-copy", "1");
    wrap.textContent = (algo || "SHA-256") + ": " + (clean || "PENDING");
    return wrap;
  }
  async function fromText(text) {
    const hex = await StormIntegrityGuard.sha256Hex(text);
    return { hex: hex, element: render(hex, "SHA-256") };
  }
  return { render: render, fromText: fromText };
})();

const StormEdgeShield = (function () {
  const POLICY = {
    csp: "default-src 'self'; img-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; require-trusted-types-for 'script';",
    xFrameOptions: "DENY",
    xContentTypeOptions: "nosniff",
    referrerPolicy: "strict-origin-when-cross-origin",
    preserveDownloads: true,
    preserveFileInputs: true,
    preserveDragDrop: true
  };
  return { POLICY: POLICY, getPolicy: function () { return Object.assign({}, POLICY); } };
})();

/* =========================================================================
   LAW 85 (DEF-039): StormTooltip, StormCombobox, StormDialog,
   StormCommandPalette, StormToast (+Undo), StormSkeleton, StormEmptyState,
   StormMotion, StormNumberFlow, StormTypeRuler
   ========================================================================= */
const StormMotion = (function () {
  function isReduced() {
    try {
      if (typeof document !== "undefined" && document.documentElement.getAttribute("data-reduced-motion") === "1") return true;
      if (typeof window !== "undefined" && window.matchMedia) return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (err) {
      if (typeof console !== "undefined" && console.debug) console.debug("[StormMotion:isReduced]", err);
    }
    return false;
  }
  function setReduced(flag) {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-reduced-motion", flag ? "1" : "0");
    }
  }
  function withViewTransition(fn) {
    if (typeof document !== "undefined" && typeof document.startViewTransition === "function" && !isReduced()) {
      return document.startViewTransition(fn);
    }
    fn();
    return null;
  }
  return { isReduced: isReduced, setReduced: setReduced, withViewTransition: withViewTransition, SPRING: "cubic-bezier(0.22, 1, 0.36, 1)" };
})();

const StormTooltip = (function () {
  let _tip = null;
  let _bound = false;
  function ensureEl() {
    if (_tip || typeof document === "undefined") return _tip;
    _tip = document.createElement("div");
    _tip.className = "storm-tooltip";
    _tip.setAttribute("role", "tooltip");
    document.body.appendChild(_tip);
    return _tip;
  }
  function show(target, text) {
    const el = ensureEl();
    if (!el || !target) return;
    el.textContent = String(text || "");
    const r = target.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(window.innerWidth - 288, r.left)) + "px";
    el.style.top = Math.max(8, r.bottom + 8) + "px";
    el.classList.add("is-open");
  }
  function hide() { if (_tip) _tip.classList.remove("is-open"); }
  function bind(root) {
    if (_bound || typeof document === "undefined") return;
    _bound = true;
    const host = root || document;
    host.addEventListener("pointerover", function (e) {
      const t = e.target && e.target.closest ? e.target.closest("[data-storm-tip], [data-storm-tooltip]") : null;
      if (t) show(t, (t.getAttribute("data-storm-tip") || t.getAttribute("data-storm-tooltip")));
    });
    host.addEventListener("pointerout", function (e) {
      if (e.target && e.target.closest && e.target.closest("[data-storm-tip], [data-storm-tooltip]")) hide();
    });
    host.addEventListener("focusin", function (e) {
      const t = e.target && e.target.closest ? e.target.closest("[data-storm-tip], [data-storm-tooltip]") : null;
      if (t) show(t, (t.getAttribute("data-storm-tip") || t.getAttribute("data-storm-tooltip")));
    });
    host.addEventListener("focusout", hide);
  }
  return { bind: bind, show: show, hide: hide };
})();

const StormToast = (function () {
  let _stack = null;
  function ensureStack() {
    if (_stack || typeof document === "undefined") return _stack;
    _stack = document.createElement("div");
    _stack.className = "storm-toast-stack";
    _stack.setAttribute("aria-live", "polite");
    document.body.appendChild(_stack);
    return _stack;
  }
  function show(message, opts) {
    const o = opts || {};
    const stack = ensureStack();
    if (!stack) return null;
    while (stack.children.length >= 3) stack.removeChild(stack.firstChild);
    const toast = document.createElement("div");
    toast.className = "storm-toast";
    const span = document.createElement("span");
    span.textContent = String(message || "");
    toast.appendChild(span);
    if (typeof o.onUndo === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "storm-toast-undo";
      btn.textContent = o.undoLabel || "Отмена";
      btn.addEventListener("click", function () {
        o.onUndo();
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      });
      toast.appendChild(btn);
    }
    stack.appendChild(toast);
    const ttl = Number(o.durationMs) > 0 ? Number(o.durationMs) : 3400;
    setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, ttl);
    return toast;
  }
  return { show: show, MAX_QUEUE: 3 };
})();

const StormDialog = (function () {
  let _openBackdrop = null;
  function close() {
    if (_openBackdrop && _openBackdrop.parentNode) _openBackdrop.parentNode.removeChild(_openBackdrop);
    _openBackdrop = null;
  }
  function open(opts) {
    const o = opts || {};
    close();
    return new Promise(function (resolve) {
      if (typeof document === "undefined") { resolve(false); return; }
      const back = document.createElement("div");
      back.className = "storm-dialog-backdrop";
      back.setAttribute("role", "dialog");
      back.setAttribute("aria-modal", "true");
      const box = document.createElement("div");
      box.className = "storm-dialog-box";
      const h = document.createElement("h3");
      h.style.margin = "0 0 8px 0";
      h.textContent = o.title || "Подтверждение";
      const body = document.createElement("p");
      body.style.margin = "0";
      body.style.fontSize = "12.5px";
      body.textContent = o.message || "";
      const actions = document.createElement("div");
      actions.className = "storm-dialog-actions";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "st-btn";
      cancelBtn.setAttribute("data-cancel", "1");
      cancelBtn.textContent = o.cancelLabel || "Отмена";
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "st-btn st-btn-primary";
      okBtn.setAttribute("data-confirm", "1");
      okBtn.textContent = o.confirmLabel || "Подтвердить";
      let settled = false;
      function finish(val) {
        if (settled) return;
        settled = true;
        if (typeof StormModalStack !== "undefined" && StormModalStack.remove) StormModalStack.remove("storm-dialog-confirm");
        document.removeEventListener("keydown", onKey, true);
        close();
        resolve(val);
      }
      function onKey(ev) {
        if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finish(false); }
      }
      cancelBtn.addEventListener("click", function () { finish(false); });
      okBtn.addEventListener("click", function () { finish(true); });
      back.addEventListener("click", function (e) { if (e.target === back) finish(false); });
      document.addEventListener("keydown", onKey, true);
      if (typeof StormModalStack !== "undefined" && StormModalStack.push) {
        StormModalStack.push("storm-dialog-confirm", function () { finish(false); return true; });
      }
      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      box.appendChild(h);
      box.appendChild(body);
      box.appendChild(actions);
      back.appendChild(box);
      document.body.appendChild(back);
      _openBackdrop = back;
      okBtn.focus();
    });
  }
  function confirm(optsOrMsg, title) {
    const o = typeof optsOrMsg === "string"
      ? { message: optsOrMsg, title: title || "Подтверждение" }
      : (optsOrMsg || {});
    return open(o);
  }
  function alertDialog(optsOrMsg, title) {
    const o = typeof optsOrMsg === "string"
      ? { message: optsOrMsg, title: title || "Уведомление" }
      : (optsOrMsg || {});
    close();
    return new Promise(function (resolve) {
      if (typeof document === "undefined") { resolve(true); return; }
      const back = document.createElement("div");
      back.className = "storm-dialog-backdrop";
      back.setAttribute("role", "alertdialog");
      back.setAttribute("aria-modal", "true");
      const box = document.createElement("div");
      box.className = "storm-dialog-box";
      const h = document.createElement("h3");
      h.style.margin = "0 0 8px 0";
      h.textContent = o.title || "Уведомление";
      const body = document.createElement("p");
      body.style.margin = "0";
      body.style.fontSize = "12.5px";
      body.textContent = o.message || "";
      const actions = document.createElement("div");
      actions.className = "storm-dialog-actions";
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "st-btn st-btn-primary";
      okBtn.textContent = o.okLabel || "Понятно";
      const done = function () {
        if (typeof StormModalStack !== "undefined" && StormModalStack.remove) StormModalStack.remove("storm-dialog-alert");
        close();
        document.removeEventListener("keydown", onKey, true);
        resolve(true);
      };
      const onKey = function (ev) { if (ev.key === "Escape" || ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); done(); } };
      okBtn.addEventListener("click", done);
      back.addEventListener("click", function (ev) { if (ev.target === back) done(); });
      document.addEventListener("keydown", onKey, true);
      if (typeof StormModalStack !== "undefined" && StormModalStack.push) {
        StormModalStack.push("storm-dialog-alert", function () { done(); return true; });
      }
      actions.appendChild(okBtn);
      box.appendChild(h);
      box.appendChild(body);
      box.appendChild(actions);
      back.appendChild(box);
      document.body.appendChild(back);
      _openBackdrop = back;
      try { okBtn.focus(); } catch (err) { void err; }
    });
  }
  function promptDialog(message, defaultValue, title) {
    close();
    return new Promise(function (resolve) {
      if (typeof document === "undefined") { resolve(null); return; }
      const back = document.createElement("div");
      back.className = "storm-dialog-backdrop";
      back.setAttribute("role", "dialog");
      back.setAttribute("aria-modal", "true");
      const box = document.createElement("div");
      box.className = "storm-dialog-box";
      const h = document.createElement("h3");
      h.style.margin = "0 0 8px 0";
      h.textContent = title || "Ввод значения";
      const body = document.createElement("p");
      body.style.margin = "0 0 10px 0";
      body.style.fontSize = "12.5px";
      body.textContent = String(message || "");
      const input = document.createElement("input");
      input.type = "text";
      input.className = "st-input";
      input.style.width = "100%";
      input.style.boxSizing = "border-box";
      input.value = defaultValue !== undefined && defaultValue !== null ? String(defaultValue) : "";
      const actions = document.createElement("div");
      actions.className = "storm-dialog-actions";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "st-btn";
      cancelBtn.textContent = "Отмена";
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "st-btn st-btn-primary";
      okBtn.textContent = "ОК";
      const done = function (val) {
        if (typeof StormModalStack !== "undefined" && StormModalStack.remove) StormModalStack.remove("storm-dialog-prompt");
        close();
        document.removeEventListener("keydown", onKey, true);
        resolve(val);
      };
      const onKey = function (ev) {
        if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); done(null); }
        else if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); done(input.value); }
      };
      cancelBtn.addEventListener("click", function () { done(null); });
      okBtn.addEventListener("click", function () { done(input.value); });
      back.addEventListener("click", function (ev) { if (ev.target === back) done(null); });
      document.addEventListener("keydown", onKey, true);
      if (typeof StormModalStack !== "undefined" && StormModalStack.push) {
        StormModalStack.push("storm-dialog-prompt", function () { done(null); return true; });
      }
      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      box.appendChild(h);
      box.appendChild(body);
      box.appendChild(input);
      box.appendChild(actions);
      back.appendChild(box);
      document.body.appendChild(back);
      _openBackdrop = back;
      try { input.focus(); input.select(); } catch (err) { void err; }
    });
  }
  return { open: open, confirm: confirm, alert: alertDialog, prompt: promptDialog, close: close };
})();

const StormCombobox = (function () {
  function mount(host, opts) {
    if (!host) return null;
    const o = opts || {};
    const items = Array.isArray(o.items) ? o.items : [];
    let selected = o.value || (items[0] && items[0].value) || "";
    host.classList.add("storm-combobox");
    host.replaceChildren();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "storm-combobox-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    const labelSpan = document.createElement("span");
    const caret = document.createElement("span");
    caret.textContent = "v";
    btn.appendChild(labelSpan);
    btn.appendChild(caret);
    const pop = document.createElement("div");
    pop.className = "storm-combobox-pop";
    pop.hidden = true;
    const search = document.createElement("input");
    search.type = "text";
    search.className = "storm-combobox-search";
    search.placeholder = o.placeholder || "Поиск...";
    const list = document.createElement("div");
    list.className = "storm-combobox-list";
    list.setAttribute("role", "listbox");
    pop.appendChild(search);
    pop.appendChild(list);
    host.appendChild(btn);
    host.appendChild(pop);

    function syncLabel() {
      const found = items.find(function (x) { return x.value === selected; });
      labelSpan.textContent = found ? found.label : (o.placeholder || "Выбор...");
    }
    function renderList(filter) {
      const q = String(filter || "").trim().toLowerCase();
      list.replaceChildren();
      items.filter(function (x) { return !q || x.label.toLowerCase().includes(q); }).forEach(function (x) {
        const opt = document.createElement("button");
        opt.type = "button";
        opt.className = "storm-combobox-opt" + (x.value === selected ? " is-active" : "");
        opt.setAttribute("role", "option");
        opt.textContent = x.label;
        opt.addEventListener("click", function () {
          selected = x.value;
          syncLabel();
          pop.hidden = true;
          btn.setAttribute("aria-expanded", "false");
          if (typeof o.onChange === "function") o.onChange(selected, x);
        });
        list.appendChild(opt);
      });
    }
    btn.addEventListener("click", function () {
      const next = pop.hidden;
      pop.hidden = !next;
      btn.setAttribute("aria-expanded", next ? "true" : "false");
      if (next) { renderList(""); search.value = ""; search.focus(); }
    });
    search.addEventListener("input", function () { renderList(search.value); });
    syncLabel();
    renderList("");
    return { getValue: function () { return selected; }, setValue: function (v) { selected = v; syncLabel(); }, close: function () { pop.hidden = true; } };
  }
  return { mount: mount };
})();

const StormCommandPalette = (function () {
  let _back = null;
  let _commands = [];
  function register(cmds) { _commands = Array.isArray(cmds) ? cmds.slice() : []; }
  function close() { if (_back && _back.parentNode) _back.parentNode.removeChild(_back); _back = null; }
  function open(cmds) {
    const src = Array.isArray(cmds) ? cmds : _commands;
    close();
    if (typeof document === "undefined") return;
    _back = document.createElement("div");
    _back.className = "storm-cmdk-backdrop";
    _back.setAttribute("role", "dialog");
    _back.setAttribute("aria-modal", "true");
    _back.setAttribute("aria-label", "Палитра команд");
    const box = document.createElement("div");
    box.className = "storm-cmdk";
    const inp = document.createElement("input");
    inp.type = "text";
    inp.className = "storm-cmdk-input";
    inp.placeholder = "Введите команду (Ctrl+K)...";
    const list = document.createElement("div");
    list.className = "storm-cmdk-list";
    function draw(q) {
      const term = String(q || "").trim().toLowerCase();
      list.replaceChildren();
      src.filter(function (c) { return !term || c.label.toLowerCase().includes(term); }).forEach(function (c) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "storm-cmdk-item";
        const sp = document.createElement("span");
        sp.textContent = c.label;
        const k = document.createElement("span");
        k.textContent = c.shortcut || "";
        k.style.fontSize = "11px";
        b.appendChild(sp);
        b.appendChild(k);
        b.addEventListener("click", function () {
          close();
          if (typeof c.run === "function") c.run();
        });
        list.appendChild(b);
      });
    }
    inp.addEventListener("input", function () { draw(inp.value); });
    _back.addEventListener("click", function (e) { if (e.target === _back) close(); });
    box.appendChild(inp);
    box.appendChild(list);
    _back.appendChild(box);
    document.body.appendChild(_back);
    draw("");
    inp.focus();
  }
  function isOpen() { return !!_back; }
  return { register: register, open: open, close: close, isOpen: isOpen };
})();

const StormSkeleton = (function () {
  function create(lines) {
    const wrap = document.createElement("div");
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.gap = "8px";
    const n = Number(lines) > 0 ? Number(lines) : 3;
    for (let i = 0; i < n; i += 1) {
      const row = document.createElement("div");
      row.className = "storm-skeleton";
      row.style.width = i === n - 1 ? "64%" : "100%";
      row.style.height = i === 0 ? "18px" : "13px";
      wrap.appendChild(row);
    }
    return wrap;
  }
  return { create: create };
})();

const StormEmptyState = (function () {
  function create(title, desc, actionLabel, onAction) {
    const box = document.createElement("div");
    box.className = "storm-empty-state";
    const h = document.createElement("div");
    h.style.fontWeight = "700";
    h.textContent = title || "Нет данных";
    const p = document.createElement("div");
    p.style.fontSize = "12px";
    p.textContent = desc || "Добавьте элементы или измените фильтр.";
    box.appendChild(h);
    box.appendChild(p);
    if (actionLabel && typeof onAction === "function") {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "st-btn st-btn-primary";
      b.textContent = actionLabel;
      b.addEventListener("click", onAction);
      box.appendChild(b);
    }
    return box;
  }
  return { create: create };
})();

const StormNumberFlow = (function () {
  function animate(el, target, durationMs, decimals) {
    if (!el) return;
    el.classList.add("storm-numflow");
    const end = Number(target) || 0;
    const dec = Number(decimals) || 0;
    if (StormMotion.isReduced()) { el.textContent = fmt(end, dec); return; }
    const start = Number(el.dataset.nfVal || 0);
    const dur = Number(durationMs) > 0 ? Number(durationMs) : 380;
    const t0 = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = start + (end - start) * eased;
      el.textContent = fmt(cur, dec);
      if (p < 1) requestAnimationFrame(tick);
      else el.dataset.nfVal = String(end);
    }
    requestAnimationFrame(tick);
  }
  return { animate: animate };
})();

const StormTypeRuler = (function () {
  function measure(el) {
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, lineHeight: cs.lineHeight, width: Math.round(el.getBoundingClientRect().width), height: Math.round(el.getBoundingClientRect().height) };
  }
  return { measure: measure };
})();

/* =========================================================================
   LAW 86 (DEF-040): Legal 152-FZ/GDPR, EULA, Licenses, DMCA, Age, Ad ERID,
   Data Subject Panel, MinTsifry IT Requisites, Help (F1), Tour, WCAG AAA
   ========================================================================= */
const StormConsentLog = (function () {
  const KEY = "storm_consent_log_v1";
  function readAll() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      if (typeof console !== "undefined" && console.debug) console.debug("[StormConsentLog:read]", err);
      return [];
    }
  }
  function record(category, granted) {
    const log = readAll();
    const entry = { ts: new Date().toISOString(), category: String(category), granted: !!granted, law: "152-FZ/GDPR" };
    log.push(entry);
    try { localStorage.setItem(KEY, JSON.stringify(log.slice(-50))); } catch (err) {
      if (typeof console !== "undefined" && console.debug) console.debug("[StormConsentLog:write]", err);
    }
    return entry;
  }
  function revokeAll() {
    try { localStorage.setItem(KEY, JSON.stringify([{ ts: new Date().toISOString(), category: "ALL", granted: false, law: "152-FZ/GDPR" }])); } catch (err) {
      if (typeof console !== "undefined" && console.debug) console.debug("[StormConsentLog:revoke]", err);
    }
    return true;
  }
  return { readAll: readAll, record: record, revokeAll: revokeAll, STORAGE_KEY: KEY };
})();

const StormEulaGate = { open: function (text) { return StormDialog.open({ title: "Пользовательское соглашение (EULA)", message: text || "Программное обеспечение предоставляется STORM TEAM. Нажмите Принять для продолжения.", confirmLabel: "Принять", cancelLabel: "Закрыть" }); } };
const StormLicenseViewer = { renderList: function (deps) { return (Array.isArray(deps) ? deps : [{ name: "Century Gothic / System", license: "System" }, { name: "STORM PRISM SSOT", license: "Proprietary STORM TEAM" }]).map(function (d) { return d.name + " - " + d.license; }); } };
const StormDmcaForm = { endpoint: "/legal/dmca", fields: ["holder", "workUrl", "signature", "email"] };
const StormAgeRating = { render: function (rating) { const el = document.createElement("span"); el.className = "storm-age-badge"; el.textContent = String(rating || "12+"); return el; } };
const StormAdLabel = { render: function (erid) { const el = document.createElement("span"); el.className = "storm-ad-label"; el.textContent = "Реклама ERID: " + String(erid || "STORM-DEMO"); return el; } };
const StormDataSubjectPanel = { exportJson: function () { return JSON.stringify({ consents: StormConsentLog.readAll(), exportedAt: new Date().toISOString() }, null, 2); }, requestDelete: function () { StormConsentLog.revokeAll(); return true; } };
const StormItRequisitesCard = {
  get: function () {
    return { organization: "STORM TEAM", standard: "MinTsifry #449 Ready", email: "support@stormgamesworld.ru", site: "stormgamesworld.ru" };
  }
};
const StormContextHelp = { show: function (topic) { return StormToast.show("Справка (F1): " + (topic || "Используйте Ctrl+K для палитры команд и Esc для закрытия окон.")); } };
const StormOnboardingTour = {
  highlight: function (selector) {
    if (typeof document === "undefined") return false;
    document.querySelectorAll(".storm-tour-ring").forEach(function (el) { el.classList.remove("storm-tour-ring"); });
    const target = document.querySelector(selector);
    if (!target) return false;
    target.classList.add("storm-tour-ring");
    setTimeout(function () { target.classList.remove("storm-tour-ring"); }, 2400);
    return true;
  }
};
const StormKeyboardNav = {
  ensureSkipLink: function (targetId) {
    if (typeof document === "undefined" || document.querySelector(".storm-skip-link")) return null;
    const a = document.createElement("a");
    a.className = "storm-skip-link";
    a.href = "#" + (targetId || "mainContent");
    a.textContent = "Перейти к содержимому";
    document.body.insertBefore(a, document.body.firstChild);
    return a;
  }
};
const StormLiveRegion = {
  announce: function (msg) {
    if (typeof document === "undefined") return;
    let r = document.getElementById("stormLiveRegion");
    if (!r) {
      r = document.createElement("div");
      r.id = "stormLiveRegion";
      r.setAttribute("aria-live", "polite");
      r.setAttribute("aria-atomic", "true");
      r.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;";
      document.body.appendChild(r);
    }
    r.textContent = String(msg || "");
  }
};
const StormDualStatus = {
  render: function (kind, label) {
    const map = { ok: "[OK]", warn: "[!]", err: "[X]", info: "[i]" };
    const k = map[kind] ? kind : "info";
    const sp = document.createElement("span");
    sp.className = "storm-dual-status is-" + k;
    sp.setAttribute("data-dual-status", k);
    sp.textContent = map[k] + " " + String(label || "");
    return sp;
  }
};

/* =========================================================================
   LAW 88 (DEF-042): VirtualList (100k+ rows), WorkerPool, OfflineCache,
   EcoPerf (modal blur>=10px floor!), CrashShield (Error Boundary + Watchdog)
   ========================================================================= */
const StormVirtualList = (function () {
  function mount(host, opts) {
    if (!host) return null;
    const o = opts || {};
    const total = Number(o.totalRows) > 0 ? Number(o.totalRows) : 100000;
    const rowH = Number(o.rowHeight) > 0 ? Number(o.rowHeight) : 32;
    const getRow = typeof o.getRow === "function" ? o.getRow : function (i) {
      return { id: i + 1, title: "STORM запись #" + fmt(i + 1), status: (i % 5 === 0) ? "Готово" : "Активно", score: fmt(92 + (i % 80) / 10, 1) + "%" };
    };
    host.className = "storm-vlist";
    host.replaceChildren();
    const head = document.createElement("div");
    head.className = "storm-vlist-head";
    ["Код", "Название", "Статус", "Оценка"].forEach(function (t) {
      const c = document.createElement("div");
      c.textContent = t;
      head.appendChild(c);
    });
    const vp = document.createElement("div");
    vp.className = "storm-vlist-viewport";
    const spacer = document.createElement("div");
    spacer.className = "storm-vlist-spacer";
    spacer.style.height = (total * rowH) + "px";
    vp.appendChild(spacer);
    host.appendChild(head);
    host.appendChild(vp);

    let lastDomCount = 0;
    function draw() {
      const scrollTop = vp.scrollTop;
      const viewH = vp.clientHeight || 240;
      const first = Math.max(0, Math.floor(scrollTop / rowH) - 2);
      const count = Math.ceil(viewH / rowH) + 5;
      const last = Math.min(total - 1, first + count);
      const frag = document.createDocumentFragment();
      for (let i = first; i <= last; i += 1) {
        const d = getRow(i);
        const row = document.createElement("div");
        row.className = "storm-vlist-row";
        row.style.top = (i * rowH) + "px";
        const c1 = document.createElement("div"); c1.textContent = fmt(d.id);
        const c2 = document.createElement("div"); c2.className = "is-title"; c2.textContent = d.title;
        const c3 = document.createElement("div"); c3.textContent = d.status;
        const c4 = document.createElement("div"); c4.textContent = d.score;
        row.appendChild(c1); row.appendChild(c2); row.appendChild(c3); row.appendChild(c4);
        frag.appendChild(row);
      }
      spacer.replaceChildren();
      spacer.appendChild(frag);
      lastDomCount = spacer.children.length;
      if (typeof o.onRender === "function") o.onRender({ total: total, domNodes: lastDomCount, first: first, last: last });
    }
    vp.addEventListener("scroll", function () { requestAnimationFrame(draw); }, { passive: true });
    draw();
    return { refresh: draw, getStats: function () { return { total: total, domNodes: lastDomCount }; } };
  }
  return { mount: mount };
})();

const StormWorkerPool = (function () {
  function runInline(fnBody, payload) {
    return new Promise(function (resolve, reject) {
      if (typeof Worker === "undefined" || typeof Blob === "undefined") {
        reject(new Error("Worker API unavailable"));
        return;
      }
      const src = "self.onmessage=function(e){try{var res=(" + fnBody + ")(e.data);self.postMessage({ok:true,res:res});}catch(err){self.postMessage({ok:false,err:String(err)});}};";
      const blob = new Blob([src], { type: "text/javascript" });
      const url = URL.createObjectURL(blob);
      const w = new Worker(url);
      w.onmessage = function (e) {
        URL.revokeObjectURL(url);
        w.terminate();
        if (e.data && e.data.ok) resolve(e.data.res);
        else reject(new Error((e.data && e.data.err) || "Worker error"));
      };
      w.onerror = function (err) {
        URL.revokeObjectURL(url);
        w.terminate();
        reject(err);
      };
      w.postMessage(payload);
    });
  }
  return { runInline: runInline };
})();

const StormOfflineCache = (function () {
  const mem = new Map();
  function set(key, value, etag) { mem.set(String(key), { value: value, etag: etag || null, ts: Date.now() }); }
  function get(key) { return mem.get(String(key)) || null; }
  function clear() { mem.clear(); }
  return { set: set, get: get, clear: clear };
})();

const StormEcoPerf = (function () {
  let _tier = "full";
  const MIN_MODAL_BLUR_PX = 10;
  function setTier(tier) {
    const allowed = ["full", "balanced", "eco"];
    _tier = allowed.indexOf(tier) >= 0 ? tier : "full";
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-eco-perf", _tier);
    }
    return { tier: _tier, modalBlurMinPx: MIN_MODAL_BLUR_PX };
  }
  function getTier() { return _tier; }
  function getModalBlurFloorPx() { return MIN_MODAL_BLUR_PX; }
  return { setTier: setTier, getTier: getTier, getModalBlurFloorPx: getModalBlurFloorPx, MIN_MODAL_BLUR_PX: MIN_MODAL_BLUR_PX };
})();

const StormCrashShield = (function () {
  let _installed = false;
  let _safeMode = false;
  const _events = [];
  function record(kind, msg) {
    const clean = String(msg || "").replace(/([A-Za-z]:\\Users\\[^\\]+)/gi, "<USER_HOME>").slice(0, 220);
    _events.push({ ts: new Date().toISOString(), kind: kind, msg: clean });
    if (_events.length > 40) _events.shift();
  }
  function install() {
    if (_installed || typeof window === "undefined") return;
    _installed = true;
    window.addEventListener("error", function (ev) { record("error", ev && ev.message); });
    window.addEventListener("unhandledrejection", function (ev) { record("rejection", ev && ev.reason); });
  }
  function setSafeMode(flag) { _safeMode = !!flag; if (typeof document !== "undefined") document.documentElement.setAttribute("data-safe-mode", _safeMode ? "1" : "0"); return _safeMode; }
  function isSafeMode() { return _safeMode; }
  function exportDiagnostics() { return JSON.stringify({ preset: "STORM PRISM", version: "5.0.0", safeMode: _safeMode, events: _events.slice() }, null, 2); }
  function saveAtomic(key, obj) {
    try {
      const payload = JSON.stringify(obj);
      localStorage.setItem(key + ".tmp", payload);
      localStorage.setItem(key, payload);
      localStorage.removeItem(key + ".tmp");
      return true;
    } catch (err) {
      if (typeof console !== "undefined" && console.debug) console.debug("[StormCrashShield:save]", err);
      return false;
    }
  }
  return { install: install, record: record, setSafeMode: setSafeMode, isSafeMode: isSafeMode, exportDiagnostics: exportDiagnostics, saveAtomic: saveAtomic, FREEZE_WATCHDOG_MS: 250 };
})();


const StormModalStack = (function () {
  function _getArr() {
    if (typeof global !== 'undefined') {
      if (!Array.isArray(global.__STORM_ESCAPE_STACK__)) {
        global.__STORM_ESCAPE_STACK__ = [];
      }
      return global.__STORM_ESCAPE_STACK__;
    }
    return [];
  }
  function remove(id) {
    const arr = _getArr();
    for (let i = arr.length - 1; i >= 0; i -= 1) {
      if (arr[i] && arr[i].id === id) arr.splice(i, 1);
    }
  }
  function push(id, closeFn, meta) {
    if (!id || typeof closeFn !== 'function') return;
    remove(id);
    _getArr().push({ id, closeFn, meta: meta || null, ts: Date.now() });
  }
  function peek() {
    const arr = _getArr();
    return arr.length > 0 ? arr[arr.length - 1] : null;
  }
  function popTop() {
    const arr = _getArr();
    while (arr.length > 0) {
      const top = arr.pop();
      if (top && typeof top.closeFn === 'function') {
        let res = true;
        try { res = top.closeFn(); } catch (err) {
          if (typeof console !== 'undefined' && console.debug) console.debug('[StormModalStack:popTop]', err);
        }
        if (res !== false) return top.id;
      }
    }
    return null;
  }
  function getStack() {
    return _getArr().map(x => x && x.id);
  }
  let _escBound = false;
  function installGlobalEscapeListener() {
    if (_escBound || typeof window === 'undefined') return;
    _escBound = true;
    window.addEventListener('keydown', (e) => {
      if (!e || (e.key !== 'Escape' && e.keyCode !== 27) || e._stormEscHandled) return;
      if (typeof document !== 'undefined') {
        const openMenus = Array.from(document.querySelectorAll('.storm-ctx-menu:not([hidden])'))
          .filter(el => el.style.display !== 'none');
        if (openMenus.length > 0) {
          for (const el of openMenus) {
            el.hidden = true;
            el.style.display = '';
          }
          if (global.StormContextMenu && typeof global.StormContextMenu.close === 'function') {
            try { global.StormContextMenu.close(); } catch (_err) { void _err; }
          }
          e._stormEscHandled = true;
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          return;
        }
      }
      if (_getArr().length > 0) {
        const closedId = popTop();
        if (closedId) {
          e._stormEscHandled = true;
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        }
      }
    }, true);
  }
  return { push, remove, popTop, peek, getStack, installGlobalEscapeListener };
})();

const StormLivePreview = (function () {
  const THEMES = [
    { id: 't01', key: 'day',       name: 'STORM DAY',            light: true,  bg: '#f1f5fb', surf: '#ffffff', fg: '#000000', border: 'rgba(15,23,42,0.22)',  accent: '#2563eb' },
    { id: 't02', key: 'night',     name: 'STORM NIGHT',          light: false, bg: '#06070a', surf: '#10131a', fg: '#ffffff', border: 'rgba(148,163,184,0.28)', accent: '#06b6d4' },
    { id: 't03', key: 'midnight',  name: 'STORM MIDNIGHT',       light: false, bg: '#0a091c', surf: '#13122b', fg: '#ffffff', border: 'rgba(139,92,246,0.34)', accent: '#8b5cf6' },
    { id: 't04', key: 'day',       name: 'STORM DREAM',          light: true,  bg: '#e4d2fc', surf: '#f6efff', fg: '#000000', border: 'rgba(109,40,217,0.26)', accent: '#7c3aed' },
    { id: 't05', key: 'day',       name: 'STORM ELEMENTS',       light: true,  bg: '#efede4', surf: '#faf9f4', fg: '#000000', border: 'rgba(15,118,110,0.28)', accent: '#0f766e' },
    { id: 't06', key: 'midnight',  name: 'STORM GOTHIC',         light: false, bg: '#100b14', surf: '#1a1122', fg: '#ffffff', border: 'rgba(168,85,247,0.32)', accent: '#a855f7' },
    { id: 't07', key: 'storm',     name: 'STORM ENERGY',         light: false, bg: '#09121e', surf: '#101e31', fg: '#ffffff', border: 'rgba(56,189,248,0.34)', accent: '#38bdf8' },
    { id: 't08', key: 'dark',      name: 'STORM BLADE',          light: false, bg: '#0f1216', surf: '#181d24', fg: '#ffffff', border: 'rgba(59,130,246,0.30)', accent: '#3b82f6' },
    { id: 't09', key: 'elemental', name: 'STORM ELECTRO',        light: false, bg: '#061522', surf: '#0c2235', fg: '#ffffff', border: 'rgba(34,211,238,0.34)', accent: '#22d3ee' },
    { id: 't10', key: 'fantasy',   name: 'STORM FANTASY',        light: false, bg: '#130e24', surf: '#1f1638', fg: '#ffffff', border: 'rgba(245,158,11,0.34)', accent: '#f59e0b' },
    { id: 't11', key: 'cyberpunk', name: 'STORM CYBERPUNK 2077', light: false, bg: '#08070c', surf: '#15111e', fg: '#ffffff', border: 'rgba(236,72,153,0.42)', accent: '#ec4899' },
    { id: 't12', key: 'warhammer', name: 'STORM WARHAMMER 40K',  light: false, bg: '#0b0908', surf: '#1a1410', fg: '#ffffff', border: 'rgba(217,119,6,0.40)',  accent: '#d97706' },
    { id: 't13', key: 'day',       name: 'STORM CITY',           light: true,  bg: '#b9c3d1', surf: '#dbe2ec', fg: '#000000', border: 'rgba(51,65,85,0.30)',   accent: '#475569' }
  ];
  const ACCENTS = {
    default:  { label: 'По теме',  hex: null },
    violet:   { label: 'Violet',   hex: '#8b5cf6' },
    cyan:     { label: 'Cyan',     hex: '#06b6d4' },
    blue:     { label: 'Blue',     hex: '#3b82f6' },
    indigo:   { label: 'Indigo',   hex: '#6366f1' },
    teal:     { label: 'Teal',     hex: '#14b8a6' },
    emerald:  { label: 'Emerald',  hex: '#10b981' },
    lime:     { label: 'Lime',     hex: '#84cc16' },
    amber:    { label: 'Amber',    hex: '#f59e0b' },
    orange:   { label: 'Orange',   hex: '#f97316' },
    crimson:  { label: 'Crimson',  hex: '#ef4444' },
    rose:     { label: 'Rose',     hex: '#f43f5e' },
    pink:     { label: 'Pink',     hex: '#ec4899' },
    platinum: { label: 'Platinum', hex: '#e2e8f0' }
  };
  const FONTS = {
    'Century Gothic':    { css: '"Century Gothic", "URW Gothic", "AppleGothic", sans-serif', desc: 'Канонический геометрический гротеск STORM' },
    'Inter Variable':    { css: '"Inter Variable", "Inter", "Segoe UI", system-ui, sans-serif', desc: 'Нейтральный UI-гротеск с четкой кириллицей' },
    'Plus Jakarta Sans': { css: '"Plus Jakarta Sans", "Segoe UI", sans-serif', desc: 'Современный мягкий продуктовый гротеск' },
    'Geist Sans':        { css: '"Geist Sans", "Inter", "Segoe UI", sans-serif', desc: 'Контрастный минималистичный нео-гротеск' },
    'Manrope':           { css: '"Manrope", "Segoe UI", sans-serif', desc: 'Полугеометрический, удобный для плотных таблиц' },
    'Outfit':            { css: '"Outfit", "Century Gothic", sans-serif', desc: 'Открытые округлые формы заголовков' },
    'Montserrat':        { css: '"Montserrat", "Segoe UI", sans-serif', desc: 'Широкие выразительные акценты витрины' },
    'Rubik':             { css: '"Rubik", "Segoe UI", sans-serif', desc: 'Чуть скругленные углы для комфортного чтения' },
    'Orbitron':          { css: '"Orbitron", "Segoe UI", sans-serif', desc: 'Футуристичный техно-шрифт для заголовков' },
    'JetBrains Mono':    { css: '"JetBrains Mono", "Cascadia Mono", Consolas, monospace', desc: 'Моноширинный для цифр, логов и кода' },
    'Fira Code':         { css: '"Fira Code", "Cascadia Code", Consolas, monospace', desc: 'Технический моноширинный с балансом знаков' }
  };
  const LANGUAGES = {
    auto:    { label: 'Авто (Язык системы)', dir: 'ltr', sampleTitle: 'Каталог STORM', sampleBtn: 'Смотреть', sampleNum: '1 250 400,50', sampleTag: 'АВТО' },
    ru:      { label: 'Русский',             dir: 'ltr', sampleTitle: 'Каталог STORM', sampleBtn: 'Смотреть', sampleNum: '1 250 400,50', sampleTag: 'RU' },
    en:      { label: 'English',             dir: 'ltr', sampleTitle: 'STORM Catalog', sampleBtn: 'Watch',    sampleNum: '1,250,400.50', sampleTag: 'EN' },
    de:      { label: 'Deutsch',             dir: 'ltr', sampleTitle: 'STORM Katalog', sampleBtn: 'Ansehen',  sampleNum: '1.250.400,50', sampleTag: 'DE' },
    es:      { label: 'Español',             dir: 'ltr', sampleTitle: 'Catálogo STORM',sampleBtn: 'Ver',      sampleNum: '1.250.400,50', sampleTag: 'ES' },
    fr:      { label: 'Français',            dir: 'ltr', sampleTitle: 'Catalogue STORM',sampleBtn: 'Regarder',sampleNum: '1 250 400,50', sampleTag: 'FR' },
    it:      { label: 'Italiano',            dir: 'ltr', sampleTitle: 'Catalogo STORM',sampleBtn: 'Guarda',   sampleNum: '1.250.400,50', sampleTag: 'IT' },
    'pt-BR': { label: 'Português (Brasil)',  dir: 'ltr', sampleTitle: 'Catálogo STORM',sampleBtn: 'Assistir', sampleNum: '1.250.400,50', sampleTag: 'PT-BR' },
    vi:      { label: 'Tiếng Việt',          dir: 'ltr', sampleTitle: 'Danh mục STORM',sampleBtn: 'Xem',      sampleNum: '1.250.400,50', sampleTag: 'VI' },
    be:      { label: 'Беларуская',          dir: 'ltr', sampleTitle: 'Каталог STORM', sampleBtn: 'Глядзець', sampleNum: '1 250 400,50', sampleTag: 'BE' },
    uk:      { label: 'Українська',          dir: 'ltr', sampleTitle: 'Каталог STORM', sampleBtn: 'Дивитись', sampleNum: '1 250 400,50', sampleTag: 'UK' },
    ur:      { label: 'اردو (RTL)',          dir: 'rtl', sampleTitle: 'کیٹلاگ STORM',  sampleBtn: 'دیکھیں',   sampleNum: '1,250,400.50', sampleTag: 'RTL' },
    ar:      { label: 'العربية (RTL)',       dir: 'rtl', sampleTitle: 'كتالوج STORM',  sampleBtn: 'مشاهدة',   sampleNum: '1,250,400.50', sampleTag: 'RTL' },
    hi:      { label: 'हिन्दी',               dir: 'ltr', sampleTitle: 'STORM सूची',    sampleBtn: 'देखें',    sampleNum: '12,50,400.50', sampleTag: 'HI' },
    bn:      { label: 'বাংলা',                dir: 'ltr', sampleTitle: 'STORM তালিকা',  sampleBtn: 'দেখুন',    sampleNum: '12,50,400.50', sampleTag: 'BN' },
    ja:      { label: '日本語',              dir: 'ltr', sampleTitle: 'STORM カタログ',sampleBtn: '再生',     sampleNum: '1,250,400.50', sampleTag: 'JA' },
    zh:      { label: '简体中文',            dir: 'ltr', sampleTitle: 'STORM 目录',    sampleBtn: '观看',     sampleNum: '1,250,400.50', sampleTag: 'ZH' }
  };
  const VIEW_LABELS = {
    flagship: 'Флагман Призма', compact: 'Компакт', minimal: 'Минимал', cybergrid: 'Киберсетка',
    'grid-1': '1 колонка', 'grid-2': '2 колонки', 'grid-3': '3 колонки', 'grid-4': '4 колонки',
    'compact-list': 'Компактный список', 'detailed-list': 'Подробный список'
  };
  const STRUCT_LABELS = { s1: 'Боковая панель', s2: 'Верхняя панель', s3: 'Нижний док', s4: 'Двойная панель', s5: 'Остров' };
  const PACK_LABELS = {
    sculpted_toy_hd: "Точеная 3D-Миниатюра HD",
    ultra_gloss_3d: "Ультра-четкий Нео-3D Глянец",
    jewel_enamel_chrome: "Ювелирная Эмаль и Хром",
    hyper_vector_25d: "Кристальный Гипер-Вектор 2.5D",
    studio_cel_vivid: "Нео-Поп Цел-Шейдинг 3D",
    anodized_neon_precision: "Анодированный Титан и Неон",
    crisp_optical_glass: "Оптический Кристалл",
    vivid_porcelain_3d: "Глазурованная 3D-Керамика HD",
    premium_ink_vivid: "Премиум Иллюстрация (Ink and Vivid)",
    luxe_electro_3d: "Кибер-Золото и Электро"
  };

  function getThemeMeta(idOrKey) {
    const raw = String(idOrKey || 't03').trim().toLowerCase();
    for (let i = 0; i < THEMES.length; i += 1) {
      if (THEMES[i].id === raw || THEMES[i].name.toLowerCase() === raw || THEMES[i].key === raw) return THEMES[i];
    }
    return THEMES[2];
  }
  function getAccentMeta(accentKey) {
    const k = String(accentKey || 'default').trim().toLowerCase();
    return ACCENTS[k === 'magenta' ? 'pink' : k] || ACCENTS.default;
  }
  function getFontMeta(fontName) {
    return FONTS[String(fontName || 'Century Gothic').trim()] || FONTS['Century Gothic'];
  }
  function getLangMeta(code) {
    return LANGUAGES[String(code || 'ru').trim()] || LANGUAGES.ru;
  }
  function formatScalePct(scaleVal) {
    if (String(scaleVal) === 'auto') return 'AUTO';
    const num = parseFloat(scaleVal);
    return (!Number.isFinite(num) || num <= 0) ? '100%' : (Math.round(num * 100) + '%');
  }

  function renderStructWireframe(structId) {
    const id = String(structId || 's1');
    const frame = '<rect x="1" y="1" width="34" height="22" rx="3" fill="none" stroke="var(--ico-sky, #38bdf8)" stroke-opacity="0.52" stroke-width="1.2"/>';
    if (id === 's2') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="3" y="3" width="30" height="4" rx="1" fill="var(--ico-violet, #c084fc)"/><rect x="3" y="9" width="30" height="12" rx="1.5" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.22"/></svg>';
    if (id === 's3') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="3" y="3" width="30" height="13" rx="1.5" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.22"/><rect x="9" y="17.5" width="18" height="3.5" rx="1.5" fill="var(--ico-violet, #c084fc)"/></svg>';
    if (id === 's4') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="3" y="3" width="6" height="18" rx="1" fill="var(--ico-violet, #c084fc)"/><rect x="11" y="3" width="22" height="4" rx="1" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.72"/><rect x="11" y="9" width="22" height="12" rx="1.5" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.22"/></svg>';
    if (id === 's5') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="5" y="4" width="26" height="16" rx="2" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.18" stroke="var(--ico-violet, #c084fc)" stroke-width="1"/><rect x="11" y="16" width="14" height="2.8" rx="1" fill="var(--ico-cyan, #22d3ee)"/></svg>';
    return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="3" y="3" width="8" height="18" rx="1" fill="var(--ico-violet, #c084fc)"/><rect x="13" y="3" width="20" height="18" rx="1.5" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.22"/></svg>';
  }

  function renderViewWireframe(viewId) {
    const id = String(viewId || 'flagship');
    const frame = '<rect x="1" y="1" width="34" height="22" rx="3" fill="none" stroke="var(--ico-sky, #38bdf8)" stroke-opacity="0.52" stroke-width="1.1"/>';
    if (id === 'compact' || id === 'grid-4') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="3" y="4" width="6.5" height="7" rx="1" fill="var(--ico-violet, #c084fc)" fill-opacity="0.88"/><rect x="10.8" y="4" width="6.5" height="7" rx="1" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.42"/><rect x="18.6" y="4" width="6.5" height="7" rx="1" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.38"/><rect x="26.4" y="4" width="6.5" height="7" rx="1" fill="var(--ico-sky, #38bdf8)" fill-opacity="0.38"/><rect x="3" y="13" width="6.5" height="7" rx="1" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.28"/><rect x="10.8" y="13" width="6.5" height="7" rx="1" fill="var(--ico-sky, #38bdf8)" fill-opacity="0.28"/><rect x="18.6" y="13" width="6.5" height="7" rx="1" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.28"/><rect x="26.4" y="13" width="6.5" height="7" rx="1" fill="var(--ico-violet, #c084fc)" fill-opacity="0.28"/></svg>';
    if (id === 'minimal' || id === 'compact-list') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="4" y="5" width="28" height="3" rx="1" fill="var(--ico-violet, #c084fc)"/><rect x="4" y="10.5" width="28" height="3" rx="1" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.48"/><rect x="4" y="16" width="22" height="3" rx="1" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.38"/></svg>';
    if (id === 'cybergrid') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="3" y="4" width="14" height="16" rx="1.2" fill="var(--ico-violet, #c084fc)" fill-opacity="0.48" stroke="var(--ico-cyan, #22d3ee)" stroke-width="0.9"/><rect x="19" y="4" width="14" height="7" rx="1" fill="var(--ico-sky, #38bdf8)" fill-opacity="0.36"/><rect x="19" y="13" width="14" height="7" rx="1" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.32"/></svg>';
    if (id === 'grid-2') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="4" y="4" width="13" height="16" rx="1.5" fill="var(--ico-violet, #c084fc)" fill-opacity="0.82"/><rect x="19" y="4" width="13" height="16" rx="1.5" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.42"/></svg>';
    if (id === 'grid-1' || id === 'detailed-list') return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="4" y="4" width="9" height="16" rx="1.5" fill="var(--ico-violet, #c084fc)"/><rect x="15" y="5" width="17" height="3.2" rx="1" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.58"/><rect x="15" y="10.5" width="14" height="2.4" rx="1" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.38"/><rect x="15" y="15" width="10" height="4" rx="1" fill="var(--ico-emerald, #34d399)" fill-opacity="0.72"/></svg>';
    return '<svg class="storm-wf-svg" width="36" height="24" viewBox="0 0 36 24" aria-hidden="true">' + frame + '<rect x="3" y="4" width="9" height="16" rx="1.5" fill="var(--ico-violet, #c084fc)" fill-opacity="0.86"/><rect x="13.5" y="4" width="9" height="16" rx="1.5" fill="var(--ico-cyan, #22d3ee)" fill-opacity="0.42"/><rect x="24" y="4" width="9" height="16" rx="1.5" fill="var(--ico-indigo, #818cf8)" fill-opacity="0.32"/></svg>';
  }

  function renderPackSwatches(packId, size) {
    const s = Number(size) || 15;
    const icoMod = (typeof StormPrismIcons !== 'undefined' && StormPrismIcons && typeof StormPrismIcons.render === 'function') ? StormPrismIcons : null;
    if (!icoMod) return '';
    return '<span class="storm-pack-swatches">' + icoMod.render('home', s, packId) + icoMod.render('sparkles', s, packId) + icoMod.render('play', s, packId) + '</span>';
  }

  function _setSafeMarkup(el, htmlStr) {
    if (!el) return;
    if (typeof StormSafeHtml !== 'undefined' && StormSafeHtml && typeof StormSafeHtml.setSafeHtml === 'function') {
      StormSafeHtml.setSafeHtml(el, htmlStr);
    } else {
      el.replaceChildren();
    }
  }

  function renderStage(host, stateInput, opts) {
    if (!host || typeof document === 'undefined') return;
    const st = stateInput || {};
    const o = opts || {};
    const th = getThemeMeta(st.theme || 't03');
    const acc = getAccentMeta(st.accent || 'default');
    const effectiveAccent = acc.hex || th.accent;
    const fontMeta = getFontMeta(st.font || 'Century Gothic');
    const langMeta = getLangMeta(st.lang || 'ru');
    const scaleNum = String(st.scale) === 'auto' ? 1 : Math.max(0.75, Math.min(2, parseFloat(st.scale) || 1));
    const visualScale = Math.max(0.84, Math.min(1.22, 0.85 + (scaleNum - 0.75) * 0.28));
    const structId = STRUCT_LABELS[st.structId] ? st.structId : 's1';
    const viewId = VIEW_LABELS[st.viewMode] ? st.viewMode : 'flagship';
    const packId = PACK_LABELS[st.iconPack] ? st.iconPack : 'sculpted_toy_hd';
    const badgeLabel = o.isPreview ? ('Предпросмотр: ' + (o.previewLabel || '')) : 'Активно сейчас';

    const stage = document.createElement('div');
    stage.className = 'storm-live-stage';
    stage.setAttribute('dir', langMeta.dir);
    stage.setAttribute('data-preview-state', o.isPreview ? 'hover' : 'active');
    stage.setAttribute('data-live-theme', th.id);
    stage.setAttribute('data-live-accent', String(st.accent || 'default'));
    stage.setAttribute('data-live-font', String(st.font || 'Century Gothic'));
    stage.setAttribute('data-live-scale', formatScalePct(st.scale));
    stage.setAttribute('data-live-struct', structId);
    stage.setAttribute('data-live-view', viewId);
    stage.setAttribute('data-live-pack', packId);
    stage.setAttribute('data-live-lang', String(st.lang || 'ru'));
    stage.style.background = th.bg;
    stage.style.color = th.fg;
    stage.style.borderColor = th.border;
    stage.style.fontFamily = fontMeta.css;

    const head = document.createElement('div');
    head.className = 'storm-live-stage-head';
    const statusBadge = document.createElement('span');
    statusBadge.className = 'storm-live-status' + (o.isPreview ? ' is-previewing' : '');
    statusBadge.style.borderColor = effectiveAccent;
    statusBadge.style.background = o.isPreview ? effectiveAccent : th.surf;
    statusBadge.style.color = o.isPreview ? '#ffffff' : th.fg;
    statusBadge.textContent = badgeLabel;
    head.appendChild(statusBadge);

    const chips = document.createElement('div');
    chips.className = 'storm-live-meta-chips';
    const chipSpecs = [
      ['Тема', th.name, 'data-preview-theme'],
      ['Акцент', acc.label, 'data-preview-accent'],
      ['Шрифт', String(st.font || 'Century Gothic'), 'data-preview-font'],
      ['Масштаб', formatScalePct(st.scale), 'data-preview-scale']
    ];
    for (let i = 0; i < chipSpecs.length; i += 1) {
      const sp = document.createElement('span');
      sp.className = 'storm-live-chip';
      sp.style.borderColor = th.border;
      sp.style.background = th.surf;
      sp.style.color = th.fg;
      const b = document.createElement('strong');
      b.textContent = chipSpecs[i][0] + ': ';
      const v = document.createElement('span');
      v.setAttribute(chipSpecs[i][2], '');
      v.textContent = chipSpecs[i][1];
      sp.appendChild(b);
      sp.appendChild(v);
      chips.appendChild(sp);
    }
    head.appendChild(chips);
    stage.appendChild(head);

    const mini = document.createElement('div');
    mini.className = 'storm-live-mini-app is-struct-' + structId + ' is-view-' + viewId;
    mini.style.background = th.surf;
    mini.style.borderColor = th.border;
    mini.style.color = th.fg;

    const nav = document.createElement('div');
    nav.className = 'storm-live-mini-nav';
    nav.style.borderColor = th.border;
    const navIcoWrap = document.createElement('div');
    navIcoWrap.className = 'storm-live-mini-icons';
    _setSafeMarkup(navIcoWrap, renderPackSwatches(packId, 16));
    nav.appendChild(navIcoWrap);
    const navPill = document.createElement('span');
    navPill.className = 'storm-live-nav-pill';
    navPill.style.background = effectiveAccent;
    navPill.textContent = STRUCT_LABELS[structId];
    nav.appendChild(navPill);

    const body = document.createElement('div');
    body.className = 'storm-live-mini-body';
    const rowTop = document.createElement('div');
    rowTop.className = 'storm-live-mini-top';
    const flagSlot = document.createElement('span');
    flagSlot.className = 'storm-live-flag-slot';
    if (typeof StormLanguageFlags !== 'undefined' && StormLanguageFlags && typeof StormLanguageFlags.renderLanguageFlag === 'function') {
      _setSafeMarkup(flagSlot, StormLanguageFlags.renderLanguageFlag(st.lang || 'ru', 16));
    }
    const titleEl = document.createElement('span');
    titleEl.className = 'storm-live-sample-title';
    titleEl.style.fontSize = Math.round(13.5 * visualScale) + 'px';
    titleEl.textContent = langMeta.sampleTitle + ' - ' + langMeta.sampleNum;
    const cta = document.createElement('span');
    cta.className = 'storm-live-mini-cta';
    cta.style.background = effectiveAccent;
    cta.style.fontSize = Math.round(11 * visualScale) + 'px';
    cta.textContent = langMeta.sampleBtn;
    rowTop.appendChild(flagSlot);
    rowTop.appendChild(titleEl);
    rowTop.appendChild(cta);
    body.appendChild(rowTop);

    const cards = document.createElement('div');
    cards.className = 'storm-live-mini-cards';
    const cardCount = viewId === 'compact' || viewId === 'grid-4' ? 4 : (viewId === 'grid-2' ? 2 : (viewId === 'grid-1' ? 1 : 3));
    for (let c = 0; c < cardCount; c += 1) {
      const card = document.createElement('div');
      card.className = 'storm-live-mini-card';
      card.style.borderColor = c === 0 ? effectiveAccent : th.border;
      card.style.background = th.bg;
      const bar = document.createElement('span');
      bar.className = 'storm-live-mini-bar';
      bar.style.background = c === 0 ? effectiveAccent : th.fg;
      bar.style.opacity = c === 0 ? '1' : '0.28';
      const lbl = document.createElement('span');
      lbl.className = 'storm-live-mini-card-lbl';
      lbl.style.fontSize = Math.round(10 * visualScale) + 'px';
      lbl.textContent = c === 0 ? (VIEW_LABELS[viewId] || viewId) : (langMeta.sampleTag + ' #' + (c + 1));
      card.appendChild(bar);
      card.appendChild(lbl);
      cards.appendChild(card);
    }
    body.appendChild(cards);

    if (structId === 's3' || structId === 's5') {
      mini.appendChild(body);
      mini.appendChild(nav);
    } else {
      mini.appendChild(nav);
      mini.appendChild(body);
    }
    stage.appendChild(mini);

    const footerInfo = document.createElement('div');
    footerInfo.className = 'storm-live-stage-foot';
    footerInfo.textContent = 'Иконки: ' + (PACK_LABELS[packId] || packId) + ' | Структура: ' + STRUCT_LABELS[structId] + ' | Макет: ' + (VIEW_LABELS[viewId] || viewId) + ' | Язык: ' + langMeta.label;
    stage.appendChild(footerInfo);

    host.replaceChildren(stage);
  }

  function renderFocusedPreview(host, kind, value, baseState) {
    if (!host || typeof document === 'undefined') return;
    const st = Object.assign({}, baseState || {});
    let previewLabel = String(value || '');
    if (kind === 'font') { st.font = value; previewLabel = value; }
    else if (kind === 'scale') { st.scale = value; previewLabel = formatScalePct(value); }
    else if (kind === 'lang') { st.lang = value; previewLabel = getLangMeta(value).label; }
    else if (kind === 'theme') { st.theme = value; previewLabel = getThemeMeta(value).name; }
    else if (kind === 'accent') { st.accent = value; previewLabel = getAccentMeta(value).label; }
    else if (kind === 'view') { st.viewMode = value; previewLabel = VIEW_LABELS[value] || value; }
    else if (kind === 'struct') { st.structId = value; previewLabel = STRUCT_LABELS[value] || value; }
    else if (kind === 'icon-pack') { st.iconPack = value; previewLabel = PACK_LABELS[value] || value; }

    const wrap = document.createElement('div');
    wrap.className = 'storm-focused-preview';
    const stageHost = document.createElement('div');
    renderStage(stageHost, st, { isPreview: true, previewLabel });
    wrap.appendChild(stageHost);

    if (kind === 'font') {
      const fm = getFontMeta(value);
      const spec = document.createElement('div');
      spec.className = 'storm-font-specimen';
      spec.style.fontFamily = fm.css;
      const big = document.createElement('div');
      big.className = 'storm-font-specimen-big';
      big.textContent = 'Аа Бб Вв - Aa Bb Cc';
      const pangram = document.createElement('div');
      pangram.className = 'storm-font-specimen-line';
      pangram.textContent = 'Съешь еще этих мягких французских булок, да выпей чаю.';
      const nums = document.createElement('div');
      nums.className = 'storm-font-specimen-nums';
      nums.textContent = '1 250 400,50 | 4K UHD 60 FPS | 0123456789';
      const desc = document.createElement('div');
      desc.className = 'storm-font-specimen-desc';
      desc.textContent = fm.desc;
      spec.appendChild(big);
      spec.appendChild(pangram);
      spec.appendChild(nums);
      spec.appendChild(desc);
      wrap.appendChild(spec);
    } else if (kind === 'scale') {
      const pct = formatScalePct(value);
      const scNum = String(value) === 'auto' ? 1 : Math.max(0.75, Math.min(2, parseFloat(value) || 1));
      const box = document.createElement('div');
      box.className = 'storm-scale-specimen';
      const lbl = document.createElement('div');
      lbl.className = 'storm-scale-specimen-lbl';
      lbl.textContent = 'Масштаб интерфейса: ' + pct + ' (базовый текст ' + Math.round(14 * scNum) + 'px)';
      const sample = document.createElement('div');
      sample.className = 'storm-scale-specimen-sample';
      sample.style.fontSize = Math.round(14 * scNum) + 'px';
      sample.textContent = 'STORM MULTIMEDIA - Пример размера текста';
      box.appendChild(lbl);
      box.appendChild(sample);
      wrap.appendChild(box);
    } else if (kind === 'lang') {
      const lm = getLangMeta(value);
      const box = document.createElement('div');
      box.className = 'storm-lang-specimen';
      box.setAttribute('dir', lm.dir);
      const lbl = document.createElement('div');
      lbl.textContent = lm.label + ' | Направление: ' + lm.dir.toUpperCase() + ' | Числа: ' + lm.sampleNum;
      box.appendChild(lbl);
      wrap.appendChild(box);
    }

    host.replaceChildren(wrap);
  }

  return {
    THEMES, ACCENTS, FONTS, LANGUAGES, VIEW_LABELS, STRUCT_LABELS, PACK_LABELS,
    getThemeMeta, getAccentMeta, getFontMeta, getLangMeta, formatScalePct,
    renderStructWireframe, renderViewWireframe, renderPackSwatches,
    renderStage, renderFocusedPreview
  };
})();

  function getActiveAppearanceState() {
    const html = document.documentElement;
    return {
      theme: state.hyperionTheme || (html && html.getAttribute('data-hyp-theme')) || 't03',
      accent: (localStorage.getItem('storm_accent') || 'default'),
      font: (localStorage.getItem('storm_font') || 'Century Gothic'),
      scale: (localStorage.getItem('storm_ui_scale') || '1'),
      lang: (localStorage.getItem('storm_lang') || localStorage.getItem('lang') || 'ru'),
      viewMode: state.viewMode || 'flagship',
      structId: state.structId || 's1',
      iconPack: normalizeIconPack(state.iconPack)
    };
  }

  function initLiveAppearancePreview() {
    if (typeof StormLivePreview === 'undefined' || !StormLivePreview) return;
    const host = document.getElementById('appearancePreview');
    const catHost = document.getElementById('catalogLayoutLivePreview');
    if (!host && !catHost) return;

    const renderBase = () => {
      if (host) StormLivePreview.renderStage(host, getActiveAppearanceState(), { isPreview: false });
      if (catHost) {
        const curLayout = (document.body && document.body.dataset.catalogLayout) || 'grid-3';
        StormLivePreview.renderStage(catHost, Object.assign(getActiveAppearanceState(), { viewMode: curLayout }), { isPreview: false });
      }
    };
    const renderOverride = (patch, label) => {
      if (host) StormLivePreview.renderStage(host, Object.assign(getActiveAppearanceState(), patch), { isPreview: true, previewLabel: label });
    };

    renderBase();

    const modal = document.getElementById('storm-unified-settings-modal');
    if (modal && !modal.dataset.livePreviewBound) {
      modal.dataset.livePreviewBound = '1';
      const resolvePreviewFromEl = (el) => {
        if (!el || !el.closest) return null;
        const th = el.closest('[data-hyp-theme-pick]');
        if (th) {
          const id = th.getAttribute('data-hyp-theme-pick');
          return { host: 'appearance', patch: { theme: id }, label: StormLivePreview.getThemeMeta(id).name };
        }
        const ac = el.closest('#uset-accent-dots .profile-accent-dot');
        if (ac) {
          const k = ac.getAttribute('data-accent-dot') || ac.getAttribute('data-accent') || 'default';
          return { host: 'appearance', patch: { accent: k }, label: StormLivePreview.getAccentMeta(k).label };
        }
        const vw = el.closest('[data-hyp-view-pick]');
        if (vw) {
          const v = vw.getAttribute('data-hyp-view-pick');
          return { host: 'appearance', patch: { viewMode: v }, label: StormLivePreview.VIEW_LABELS[v] || v };
        }
        const st = el.closest('[data-hyp-struct-pick]');
        if (st) {
          const s = st.getAttribute('data-hyp-struct-pick');
          return { host: 'appearance', patch: { structId: s }, label: StormLivePreview.STRUCT_LABELS[s] || s };
        }
        const pk = el.closest('[data-hyp-pack-pick]');
        if (pk) {
          const p = pk.getAttribute('data-hyp-pack-pick');
          return { host: 'appearance', patch: { iconPack: p }, label: StormLivePreview.PACK_LABELS[p] || p };
        }
        const lg = el.closest('#storm-lang-flag-grid .storm-lang-item');
        if (lg) {
          const c = lg.getAttribute('data-lang') || 'ru';
          return { host: 'appearance', patch: { lang: c }, label: StormLivePreview.getLangMeta(c).label };
        }
        const lay = el.closest('#uset-grid-cols-pills .storm-uset-layout-card[data-layout]');
        if (lay) {
          const l = lay.getAttribute('data-layout');
          return { host: 'catalog', patch: { viewMode: l }, label: StormLivePreview.VIEW_LABELS[l] || l };
        }
        return null;
      };

      const onEnter = (ev) => {
        const hit = resolvePreviewFromEl(ev.target);
        if (!hit) return;
        if (hit.host === 'catalog' && catHost) {
          StormLivePreview.renderStage(catHost, Object.assign(getActiveAppearanceState(), hit.patch), { isPreview: true, previewLabel: hit.label });
        } else {
          renderOverride(hit.patch, hit.label);
        }
      };
      const onLeave = (ev) => {
        if (resolvePreviewFromEl(ev.target)) renderBase();
      };
      modal.addEventListener('pointerover', onEnter);
      modal.addEventListener('focusin', onEnter);
      modal.addEventListener('pointerout', onLeave);
      modal.addEventListener('focusout', onLeave);
      modal.addEventListener('click', (ev) => {
        if (resolvePreviewFromEl(ev.target)) setTimeout(renderBase, 30);
      });
    }

    ['storm:theme-changed', 'storm:accent-changed', 'storm:font-changed', 'storm:scale-changed', 'storm:lang-changed'].forEach((evt) => {
      window.addEventListener(evt, () => setTimeout(renderBase, 20));
    });
  }

  /* Auto-mount Law 83/84/85/86/88/89 helpers on STORM MULTIMEDIA */
  function enhanceStormPrismUi() {
    try {
      if (document.documentElement) {
        document.documentElement.setAttribute('data-storm-prism', '5.0.0');
        document.documentElement.setAttribute('data-storm-shield', 'active');
      }
    } catch (err) { void err; }
    try {
      if (typeof StormSiteShield !== 'undefined' && StormSiteShield && typeof StormSiteShield.enable === 'function') {
        StormSiteShield.enable(document.documentElement);
      }
    } catch (err) { void err; }
    try {
      if (typeof StormCookieConsent !== 'undefined' && StormCookieConsent && typeof StormCookieConsent.mount === 'function') {
        StormCookieConsent.mount({ siteName: 'STORM MULTIMEDIA', links: { cookies: '/cookies', privacy: '/privacy', terms: '/terms' } });
      }
    } catch (err) { void err; }
    try {
      if (typeof StormTooltip !== 'undefined' && StormTooltip && typeof StormTooltip.bind === 'function') {
        StormTooltip.bind(document);
      }
    } catch (err) { void err; }
    try {
      if (typeof StormCrashShield !== 'undefined' && StormCrashShield && typeof StormCrashShield.install === 'function') {
        StormCrashShield.install();
      }
    } catch (err) { void err; }
    try {
      if (typeof StormPrismIcons !== 'undefined' && StormPrismIcons && typeof StormPrismIcons.render === 'function') {
        const tabIconMap = {
          home: 'home', new: 'sparkles', popular: 'sparkles', movies: 'play', series: 'layers',
          cartoons: 'emulator', 'cartoon-series': 'remote', 'anime-movies': 'launcher',
          'anime-series': 'palette', anime: 'palette', collections: 'database',
          calendar: 'bell', bookmarks: 'tags', history: 'sync', continue: 'cloud',
          offline: 'archive'
        };
        const packId = normalizeIconPack(state.iconPack);
        document.querySelectorAll('.hyp-nav-btn[data-hyp-tab]').forEach((btn) => {
          const tab = btn.getAttribute('data-hyp-tab') || '';
          const icoKey = tabIconMap[tab];
          if (!icoKey) return;
          const icoSlot = btn.querySelector('.hyp-nav-ico');
          if (icoSlot && !icoSlot.querySelector('svg.storm-ico')) {
            const svgHtml = StormPrismIcons.render(icoKey, 18, packId);
            if (svgHtml) {
              if (typeof StormSafeHtml !== 'undefined' && StormSafeHtml.setSafeHtml) {
                StormSafeHtml.setSafeHtml(icoSlot, svgHtml);
              } else {
                icoSlot.innerHTML = svgHtml;
              }
            }
          }
        });
        // Ensure at least one visible animated svg.storm-ico inside brand / badge chrome
        renderDesignBadgeIcons();
      }
    } catch (err) { void err; }
    try {
      if (typeof StormLanguageFlags !== 'undefined' && StormLanguageFlags && typeof StormLanguageFlags.renderLanguageFlag === 'function') {
        const grid = document.getElementById('storm-lang-flag-grid');
        if (grid && grid.children.length === 0) {
          const langs = [
            ['auto', 'Авто (ОС)'], ['ru', 'Русский'], ['en', 'English'], ['de', 'Deutsch'],
            ['es', 'Español'], ['fr', 'Français'], ['it', 'Italiano'], ['pt-BR', 'Português'],
            ['vi', 'Tiếng Việt'], ['be', 'Беларуская'], ['uk', 'Українська'], ['ur', 'اردو (RTL)'],
            ['ar', 'العربية (RTL)'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['ja', '日本語'], ['zh', '中文']
          ];
          const curLang = (localStorage.getItem('storm_lang') || localStorage.getItem('lang') || 'auto');
          langs.forEach(([code, label]) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'storm-lang-item' + (curLang === code ? ' is-active' : '');
            btn.setAttribute('data-lang', code);
            const flagHtml = StormLanguageFlags.renderLanguageFlag(code, 18);
            const flagWrap = document.createElement('span');
            flagWrap.style.cssText = 'display:inline-flex;align-items:center;';
            if (typeof StormSafeHtml !== 'undefined' && StormSafeHtml.setSafeHtml) {
              StormSafeHtml.setSafeHtml(flagWrap, flagHtml);
            } else {
              flagWrap.innerHTML = flagHtml;
            }
            const txt = document.createElement('span');
            txt.textContent = label;
            btn.appendChild(flagWrap);
            btn.appendChild(txt);
            btn.addEventListener('click', () => {
              const sel = document.getElementById('uset-lang-select') || document.querySelector('select[data-lang-select]');
              if (sel) {
                sel.value = code;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
              }
              if (typeof global.setLanguage === 'function') global.setLanguage(code);
              grid.querySelectorAll('.storm-lang-item').forEach(b => b.classList.toggle('is-active', b.getAttribute('data-lang') === code));
            });
            grid.appendChild(btn);
          });
        }
      }
    } catch (err) { void err; }
    try {
      if (typeof StormPlatformIcons !== 'undefined' && StormPlatformIcons && typeof StormPlatformIcons.renderPlatformIcon === 'function') {
        document.querySelectorAll('[data-platform-slot]').forEach((slot) => {
          const pid = slot.getAttribute('data-platform-slot') || '';
          if (pid && !slot.querySelector('svg[data-platform-icon]')) {
            const svgHtml = StormPlatformIcons.renderPlatformIcon(pid, 16);
            if (svgHtml) {
              if (typeof StormSafeHtml !== 'undefined' && StormSafeHtml.setSafeHtml) {
                StormSafeHtml.setSafeHtml(slot, svgHtml);
              } else {
                slot.innerHTML = svgHtml;
              }
            }
          }
        });
      }
    } catch (err) { void err; }
  }

  const _stormPrismApi = {
    DESIGN_SYSTEM: 'STORM PRISM',
    DESIGN_SYSTEM_NAME: 'STORM PRISM',
    DESIGN_SYSTEM_VERSION: '5.0.0',
    DESIGN_BADGE_TEXT: 'STORM PRISM',
    DEFAULT_THEME_ID: 't03',
    DEFAULT_THEME_NAME: 'STORM MIDNIGHT',
    DEFAULT_INSTALLER_THEME: 'STORM MIDNIGHT',
    DEFAULT_ICON_PACK: 'sculpted_toy_hd',
    OPTICAL_DOT_GRID_STEP_PX: 22,
    version: '5.0.0',
    preset: 'STORM PRISM',
    legacySovereignPreset: 'STORM PRISM',
    legacyPredecessorPreset: 'STORM MONOLITH',
    legacyHyperionPreset: 'STORM HYPERION 2026',
    syncRangeProgress,
    initStormContextMenu,
    THEMES: HYPERION_THEMES,
    VIEW_MODES,
    STRUCTURES,
    ICON_PACKS,
    PROGRAM_ICON_CATALOG,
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
    renderIconSvg,
    ContextMenu: global.StormContextMenu || null,
    PlatformIcons: StormPlatformIcons,
    LanguageFlags: StormLanguageFlags,
    VersionBadge: StormVersionBadge,
    CookieConsent: StormCookieConsent,
    LegalFooter: StormLegalFooter,
    SiteShield: StormSiteShield,
    PrismIcons: StormPrismIcons,
    SovereignIcons: StormPrismIcons,
    MonolithIcons: StormPrismIcons,
    Motion: StormMotion,
    Tooltip: StormTooltip,
    Combobox: StormCombobox,
    Dialog: StormDialog,
    CommandPalette: StormCommandPalette,
    Toast: StormToast,
    Skeleton: StormSkeleton,
    EmptyState: StormEmptyState,
    NumberFlow: StormNumberFlow,
    TypeRuler: StormTypeRuler,
    ConsentLog: StormConsentLog,
    EulaGate: StormEulaGate,
    LicenseViewer: StormLicenseViewer,
    DmcaForm: StormDmcaForm,
    AgeRating: StormAgeRating,
    AdLabel: StormAdLabel,
    DataSubjectPanel: StormDataSubjectPanel,
    ItRequisitesCard: StormItRequisitesCard,
    ContextHelp: StormContextHelp,
    OnboardingTour: StormOnboardingTour,
    KeyboardNav: StormKeyboardNav,
    LiveRegion: StormLiveRegion,
    DualStatus: StormDualStatus,
    SafeHtml: StormSafeHtml,
    IntegrityGuard: StormIntegrityGuard,
    DlpWatermark: StormDlpWatermark,
    ClipboardGuard: StormClipboardGuard,
    SessionLock: StormSessionLock,
    ChecksumBadge: StormChecksumBadge,
    EdgeShield: StormEdgeShield,
    VirtualList: StormVirtualList,
    WorkerPool: StormWorkerPool,
    OfflineCache: StormOfflineCache,
    EcoPerf: StormEcoPerf,
    CrashShield: StormCrashShield,
    ModalStack: StormModalStack,
    LivePreview: StormLivePreview,
    getActiveAppearanceState,
    initLiveAppearancePreview,
    enhanceStormPrismUi
  };

  global.STORM_PRISM = _stormPrismApi;
  global.StormPrism = _stormPrismApi;
  global.STORM_SOVEREIGN = _stormPrismApi;
  global.StormSovereign = _stormPrismApi;
  global.STORM_MONOLITH = _stormPrismApi;
  global.StormMonolith = _stormPrismApi;
  global.STORM_HYPERION_2026 = _stormPrismApi;
  global.StormHyperion2026 = _stormPrismApi;
  global.StormHyperion = _stormPrismApi;
  global.StormPlatformIcons = StormPlatformIcons;
  global.StormLanguageFlags = StormLanguageFlags;
  global.StormVersionBadge = StormVersionBadge;
  global.StormCookieConsent = StormCookieConsent;
  global.StormLegalFooter = StormLegalFooter;
  global.StormSiteShield = StormSiteShield;
  global.StormPrismIcons = StormPrismIcons;
  global.StormSovereignIcons = StormPrismIcons;
  global.StormMonolithIcons = StormPrismIcons;
  global.StormTooltip = StormTooltip;
  global.StormCombobox = StormCombobox;
  global.StormDialog = StormDialog;
  global.StormCommandPalette = StormCommandPalette;
  global.StormToast = StormToast;
  global.StormSkeleton = StormSkeleton;
  global.StormEmptyState = StormEmptyState;
  global.StormMotion = StormMotion;
  global.StormNumberFlow = StormNumberFlow;
  global.StormTypeRuler = StormTypeRuler;
  global.StormConsentLog = StormConsentLog;
  global.StormEulaGate = StormEulaGate;
  global.StormLicenseViewer = StormLicenseViewer;
  global.StormDmcaForm = StormDmcaForm;
  global.StormAgeRating = StormAgeRating;
  global.StormAdLabel = StormAdLabel;
  global.StormDataSubjectPanel = StormDataSubjectPanel;
  global.StormItRequisitesCard = StormItRequisitesCard;
  global.StormContextHelp = StormContextHelp;
  global.StormOnboardingTour = StormOnboardingTour;
  global.StormKeyboardNav = StormKeyboardNav;
  global.StormLiveRegion = StormLiveRegion;
  global.StormDualStatus = StormDualStatus;
  global.StormSafeHtml = StormSafeHtml;
  global.StormIntegrityGuard = StormIntegrityGuard;
  global.StormDlpWatermark = StormDlpWatermark;
  global.StormClipboardGuard = StormClipboardGuard;
  global.StormSessionLock = StormSessionLock;
  global.StormChecksumBadge = StormChecksumBadge;
  global.StormEdgeShield = StormEdgeShield;
  global.StormVirtualList = StormVirtualList;
  global.StormWorkerPool = StormWorkerPool;
  global.StormOfflineCache = StormOfflineCache;
  global.StormEcoPerf = StormEcoPerf;
  global.StormCrashShield = StormCrashShield;
  global.StormModalStack = StormModalStack;
  global.StormLivePreview = StormLivePreview;
  if (typeof global.registerEscapeHandler !== 'function') {
    global.registerEscapeHandler = function (id, fn) { StormModalStack.push(id, fn); };
  }
  if (typeof global.unregisterEscapeHandler !== 'function') {
    global.unregisterEscapeHandler = function (id) { StormModalStack.remove(id); };
  }
  try { StormModalStack.installGlobalEscapeListener(); } catch (err) { void err; }

  function bootStormPrism() {
    try { initHyperion(); } catch (err) { void err; }
    try { enhanceStormPrismUi(); } catch (err) { void err; }
    try { initLiveAppearancePreview(); } catch (err) { void err; }
    if (global.StormIcons && typeof global.StormIcons.syncDomIcons === 'function') {
      try { global.StormIcons.syncDomIcons(state.iconPack); } catch (err) { void err; }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootStormPrism);
  } else {
    bootStormPrism();
  }
})(typeof window !== 'undefined' ? window : globalThis);
