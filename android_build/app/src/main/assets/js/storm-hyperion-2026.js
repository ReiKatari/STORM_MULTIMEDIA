/* ============================================================================
   STORM HYPERION 2026 - Interactive Flagship Engine for STORM MULTIMEDIA
   - 13 HYPERION Themes (t01..t13) synced with 9 canonical SSOT themes
   - 4 View Modes (flagship | compact | minimal | cybergrid)
   - 5 Navigation Structures (s1..s5, Alt+1..5) + Law 75 Bounded Resizable Sidebar
   - 5 Law-61 Multi-Color Icon Packs (zero inline SVG gradient ID collisions)
   - 2-Layer Adaptive Background Shader Canvas (#hypShaderCanvas + Eco + reduced-motion)
   - Command Palette (Ctrl+K) + Big Picture 10-Foot (Alt+B) + Hotkeys (?)
   - Opt-In Web Audio Tactile UI Sound Synthesizer (StormUiAudio)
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
    { id: 'studio_3d',   label: 'Studio 3D' },
    { id: 'minimal',     label: 'Minimal' },
    { id: 'neo_enamel',  label: 'Neo Enamel' },
    { id: 'vector_ink',  label: 'Vector Ink' },
    { id: 'duotone_pro', label: 'Duotone Pro' }
  ];

  const NAV_ITEMS = [
    { tab: 'home',         label: 'Главная',    ico: 'home' },
    { tab: 'movies',       label: 'Фильмы',     ico: 'play' },
    { tab: 'series',       label: 'Сериалы',    ico: 'layers' },
    { tab: 'anime-series', label: 'Аниме',      ico: 'palette' },
    { tab: 'continue',     label: 'Продолжить', ico: 'cloud' },
    { tab: 'bookmarks',    label: 'Закладки',   ico: 'shield' }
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
    hyperionTheme: readStore('storm_hyp_theme', 't03'),
    viewMode: readStore('storm_hyp_view', 'flagship'),
    structId: readStore('storm_hyp_struct', 's1'),
    iconPack: readStore('storm_hyp_icon_pack', 'studio_3d'),
    glassDepth: Math.min(3, Math.max(1, parseInt(readStore('storm_hyp_glass', '2'), 10) || 2)),
    lowPower: readStore('storm_hyp_low_power', '0') === '1',
    soundOn: readStore('storm_hyp_sound', '0') === '1',
    iconOnly: readStore('storm_hyp_icon_only', '0') === '1',
    sidebarWidth: Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, parseInt(readStore('storm_hyp_sidebar_w', String(SIDEBAR_DEFAULT)), 10) || SIDEBAR_DEFAULT)),
    bpIndex: 0,
    cmdIndex: 0
  };

  /* --------------------------------------------------------------------------
     Law 61 Multi-Color Icon Pack Generator (ZERO inline SVG gradient IDs)
     -------------------------------------------------------------------------- */
  function renderIconSvg(name, size) {
    const s = size || 16;
    const pack = state.iconPack;
    const sw = pack === 'vector_ink' ? '2.2' : (pack === 'minimal' ? '1.6' : '1.9');
    const fillOp = pack === 'duotone_pro' ? '0.26' : (pack === 'studio_3d' ? '0.20' : (pack === 'neo_enamel' ? '0.32' : '0.08'));

    const glyphs = {
      home: `<path d="M3 10.5L12 3l9 7.5" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 9.8V20h13V9.8" fill="var(--ico-violet, #c084fc)" fill-opacity="${fillOp}" stroke="var(--ico-violet, #c084fc)" stroke-width="${sw}" stroke-linejoin="round"/>`,
      play: `<circle cx="12" cy="12" r="9.5" fill="var(--ico-emerald, #34d399)" fill-opacity="${fillOp}" stroke="var(--ico-emerald, #34d399)" stroke-width="${sw}"/><polygon points="10,8 17,12 10,16" fill="var(--ico-cyan, #22d3ee)"/>`,
      layers: `<polygon points="12,3 21,8 12,13 3,8" fill="var(--ico-indigo, #818cf8)" fill-opacity="${fillOp}" stroke="var(--ico-indigo, #818cf8)" stroke-width="${sw}" stroke-linejoin="round"/><polyline points="3,13 12,18 21,13" stroke="var(--ico-sky, #38bdf8)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/><polyline points="3,17 12,21.5 21,17" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
      palette: `<circle cx="12" cy="12" r="9" fill="var(--ico-pink, #f472b6)" fill-opacity="${fillOp}" stroke="var(--ico-violet, #c084fc)" stroke-width="${sw}"/><circle cx="9" cy="10" r="1.4" fill="var(--ico-amber, #fbbf24)"/><circle cx="14.5" cy="9" r="1.4" fill="var(--ico-cyan, #22d3ee)"/><circle cx="15" cy="14" r="1.4" fill="var(--ico-emerald, #34d399)"/>`,
      cloud: `<path d="M6.5 18h11a4 4 0 0 0 .5-7.95A5.5 5.5 0 0 0 7.2 8.7 3.8 3.8 0 0 0 6.5 18Z" fill="var(--ico-sky, #38bdf8)" fill-opacity="${fillOp}" stroke="var(--ico-sky, #38bdf8)" stroke-width="${sw}" stroke-linejoin="round"/><path d="M12 11v5m0 0-2-2m2 2 2-2" stroke="var(--ico-emerald, #34d399)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
      shield: `<path d="M12 3l7.5 3v6c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9V6L12 3Z" fill="var(--ico-rose, #fb7185)" fill-opacity="${fillOp}" stroke="var(--ico-pink, #f472b6)" stroke-width="${sw}" stroke-linejoin="round"/><path d="M9 12.2l2 2 4-4.2" stroke="var(--ico-amber, #fbbf24)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
      search: `<circle cx="11" cy="11" r="7" fill="var(--ico-cyan, #22d3ee)" fill-opacity="${fillOp}" stroke="var(--ico-cyan, #22d3ee)" stroke-width="${sw}"/><path d="M20 20l-4.2-4.2" stroke="var(--ico-violet, #c084fc)" stroke-width="${sw}" stroke-linecap="round"/>`,
      settings: `<circle cx="12" cy="12" r="3.2" fill="var(--ico-amber, #fbbf24)" fill-opacity="${fillOp}" stroke="var(--ico-amber, #fbbf24)" stroke-width="${sw}"/><path d="M12 2.8v2.4M12 18.8v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7" stroke="var(--ico-sky, #38bdf8)" stroke-width="${sw}" stroke-linecap="round"/>`
    };
    return `<svg class="hyp-pack-svg" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${glyphs[name] || glyphs.home}</svg>`;
  }

  /* --------------------------------------------------------------------------
     Team 60: Web Audio Tactile UI Sound Synthesizer (Opt-In)
     -------------------------------------------------------------------------- */
  let audioCtx = null;
  function playUiTone(kind) {
    if (!state.soundOn) return;
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      if (kind === 'open') {
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.085);
      } else {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(780, now + 0.055);
      }
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } catch (_) {}
  }

  /* --------------------------------------------------------------------------
     Team 26: 2-Layer Adaptive Background Shader Canvas (#hypShaderCanvas)
     -------------------------------------------------------------------------- */
  let shaderRaf = null;
  let shaderParticles = [];
  let reducedMotion = false;

  function isReducedMotion() {
    try {
      return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function initShaderParticles(w, h) {
    shaderParticles = [];
    for (let i = 0; i < 24; i++) {
      shaderParticles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.5 + Math.random() * 3.2,
        vx: (Math.random() - 0.5) * 0.32,
        vy: (Math.random() - 0.5) * 0.28,
        a: 0.14 + Math.random() * 0.24
      });
    }
  }

  function drawShaderFrame(ts) {
    const canvas = document.getElementById('hypShaderCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(1.5, global.devicePixelRatio || 1);
    const w = Math.max(320, Math.floor(global.innerWidth || 1280));
    const h = Math.max(240, Math.floor(global.innerHeight || 720));
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      initShaderParticles(w, h);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const th = HYPERION_THEMES.find(x => x.id === state.hyperionTheme) || HYPERION_THEMES[2];
    const t = (ts || 0) * 0.00035;

    if (state.viewMode !== 'minimal') {
      const orbs = [
        { cx: w * (0.22 + 0.08 * Math.sin(t * 1.1)), cy: h * (0.24 + 0.07 * Math.cos(t * 0.9)), r: Math.max(w, h) * 0.34, color: th.accent },
        { cx: w * (0.78 + 0.07 * Math.cos(t * 0.8)), cy: h * (0.30 + 0.08 * Math.sin(t * 1.2)), r: Math.max(w, h) * 0.30, color: th.light ? '#38bdf8' : '#22d3ee' },
        { cx: w * (0.50 + 0.09 * Math.sin(t * 0.6)), cy: h * (0.78 + 0.06 * Math.cos(t * 1.0)), r: Math.max(w, h) * 0.28, color: th.light ? '#c084fc' : '#6366f1' }
      ];
      for (const orb of orbs) {
        const g = ctx.createRadialGradient(orb.cx, orb.cy, 0, orb.cx, orb.cy, orb.r);
        g.addColorStop(0, orb.color + (th.light ? '26' : '30'));
        g.addColorStop(1, orb.color + '00');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    }

    if (state.viewMode === 'cybergrid') {
      ctx.strokeStyle = th.light ? 'rgba(15, 23, 42, 0.08)' : 'rgba(56, 189, 248, 0.10)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 44) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += 44) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }

    if (!state.lowPower && !reducedMotion && state.viewMode !== 'minimal') {
      ctx.fillStyle = th.light ? 'rgba(37, 99, 235, 0.20)' : 'rgba(255, 255, 255, 0.22)';
      for (const p of shaderParticles) {
        p.x = (p.x + p.vx + w) % w;
        p.y = (p.y + p.vy + h) % h;
        ctx.globalAlpha = p.a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      shaderRaf = global.requestAnimationFrame(drawShaderFrame);
    } else {
      shaderRaf = null;
    }
  }

  function startOrRefreshShader() {
    reducedMotion = isReducedMotion();
    if (shaderRaf) {
      global.cancelAnimationFrame(shaderRaf);
      shaderRaf = null;
    }
    drawShaderFrame(performance.now());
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

  function persistEcosystemProfile() {
    try {
      if (global.__STORM_BACKEND_ONLINE__ === false) return;
      if (global.location && global.location.protocol === 'file:') return;
      fetch('/api/user/ecosystem-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          design_system: 'STORM HYPERION 2026',
          design_system_version: '2.0.0',
          theme: (HYPERION_THEMES.find(x => x.id === state.hyperionTheme) || HYPERION_THEMES[2]).ssot,
          hyperionTheme: state.hyperionTheme,
          viewMode: state.viewMode,
          structId: state.structId,
          iconPack: state.iconPack,
          glassDepth: state.glassDepth,
          lowPower: state.lowPower,
          soundOn: state.soundOn,
          iconOnly: state.iconOnly,
          sidebarWidth: state.sidebarWidth
        })
      }).catch(() => {});
    } catch (_) {}
  }

  function applyStateToDom(syncRemote) {
    const root = document.documentElement;
    const th = HYPERION_THEMES.find(x => x.id === state.hyperionTheme) || HYPERION_THEMES[2];
    root.setAttribute('data-hyp-theme', th.id);
    root.setAttribute('data-theme', th.ssot);
    root.setAttribute('data-hyp-view', state.viewMode);
    root.setAttribute('data-hyp-struct', state.structId);
    root.setAttribute('data-hyp-icon-pack', state.iconPack);
    root.setAttribute('data-low-power-pref', state.lowPower ? 'true' : 'false');
    root.setAttribute('data-hyp-icon-only', state.iconOnly ? 'true' : 'false');
    root.style.setProperty('--lg-depth', String(state.glassDepth));
    root.style.setProperty('--sidebar-width', state.sidebarWidth + 'px');

    if (document.body) {
      ['midnight', 'night', 'dark', 'day', 'fantasy', 'cyberpunk', 'warhammer', 'elemental', 'storm'].forEach(k => {
        document.body.classList.remove('theme-' + k);
      });
      document.body.classList.add('theme-' + th.ssot);
    }

    syncAndroidSystemBars(th);
    syncControlsUi();
    renderNavigationShellIcons();
    startOrRefreshShader();
    if (syncRemote) persistEcosystemProfile();
  }

  function setHyperionTheme(themeId, opts) {
    const found = HYPERION_THEMES.find(x => x.id === themeId || x.ssot === themeId || x.name.toLowerCase() === String(themeId || '').toLowerCase());
    if (!found) return;
    state.hyperionTheme = found.id;
    writeStore('storm_hyp_theme', found.id);
    writeStore('storm_theme', found.ssot);
    applyStateToDom(Boolean(opts && opts.fromUser));
    playUiTone('click');
  }

  function setViewMode(mode, opts) {
    if (!VIEW_MODES.some(v => v.id === mode)) return;
    state.viewMode = mode;
    writeStore('storm_hyp_view', mode);
    applyStateToDom(Boolean(opts && opts.fromUser));
    playUiTone('click');
  }

  function setStructure(structId, opts) {
    if (!STRUCTURES.some(s => s.id === structId)) return;
    state.structId = structId;
    writeStore('storm_hyp_struct', structId);
    applyStateToDom(Boolean(opts && opts.fromUser));
    playUiTone('click');
  }

  function setIconPack(packId, opts) {
    if (!ICON_PACKS.some(p => p.id === packId)) return;
    state.iconPack = packId;
    writeStore('storm_hyp_icon_pack', packId);
    applyStateToDom(Boolean(opts && opts.fromUser));
    playUiTone('click');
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
    playUiTone('click');
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    writeStore('storm_hyp_sound', state.soundOn ? '1' : '0');
    applyStateToDom(true);
    if (state.soundOn) playUiTone('open');
  }

  function toggleIconOnly() {
    state.iconOnly = !state.iconOnly;
    writeStore('storm_hyp_icon_only', state.iconOnly ? '1' : '0');
    applyStateToDom(true);
    playUiTone('click');
  }

  function stepUiScale(delta) {
    const cur = parseFloat(readStore('storm_ui_scale', '1')) || 1;
    const next = delta === 0 ? 1 : Math.min(1.5, Math.max(0.75, Math.round((cur + delta) * 20) / 20));
    writeStore('storm_ui_scale', String(next));
    document.documentElement.style.setProperty('--storm-ui-scale', String(next));
    const sel = document.getElementById('profile-scale-select');
    if (sel) sel.value = String(next);
    syncControlsUi();
    playUiTone('click');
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

    const onMove = (e) => {
      if (!dragging) return;
      const clientX = typeof e.clientX === 'number' ? e.clientX : 0;
      const isRtl = document.documentElement.getAttribute('dir') === 'rtl';
      const dx = isRtl ? (startX - clientX) : (clientX - startX);
      const clamped = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(startW + dx)));
      state.sidebarWidth = clamped;
      document.documentElement.style.setProperty('--sidebar-width', clamped + 'px');
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove('dragging');
      document.body.style.userSelect = '';
      writeStore('storm_hyp_sidebar_w', state.sidebarWidth);
      persistEcosystemProfile();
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
      persistEcosystemProfile();
      playUiTone('click');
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
    playUiTone('click');
  }

  function renderNavigationShellIcons() {
    const buildButtons = (container) => {
      if (!container) return;
      const activeTab = document.body?.getAttribute('data-active-tab') || 'home';
      container.innerHTML = NAV_ITEMS.map(it =>
        `<button type="button" class="hyp-nav-btn ${activeTab === it.tab ? 'is-active' : ''}" data-hyp-tab="${it.tab}" aria-label="${it.label}" title="${it.label}">${renderIconSvg(it.ico, 17)}<span class="hyp-nav-label">${it.label}</span></button>`
      ).join('');
    };
    buildButtons(document.getElementById('hypSidebarNav'));
    buildButtons(document.getElementById('hypBottomDock'));
  }

  /* --------------------------------------------------------------------------
     Command Palette (Ctrl+K), Big Picture (Alt+B), Hotkeys (?)
     -------------------------------------------------------------------------- */
  function buildCommandItems() {
    const items = [];
    NAV_ITEMS.forEach(n => items.push({ label: `Раздел: ${n.label}`, hint: 'Навигация', run: () => navigateToTab(n.tab) }));
    VIEW_MODES.forEach(v => items.push({ label: `Вид макета: ${v.label}`, hint: v.id, run: () => setViewMode(v.id, { fromUser: true }) }));
    STRUCTURES.forEach(s => items.push({ label: `Структура: ${s.label}`, hint: s.key, run: () => setStructure(s.id, { fromUser: true }) }));
    HYPERION_THEMES.forEach(t => items.push({ label: `Тема: ${t.name}`, hint: t.light ? 'Светлая' : 'Темная', run: () => setHyperionTheme(t.id, { fromUser: true }) }));
    ICON_PACKS.forEach(p => items.push({ label: `Иконки: ${p.label}`, hint: p.id, run: () => setIconPack(p.id, { fromUser: true }) }));
    items.push({ label: 'Режим Big Picture (10-футовый ТВ)', hint: 'Alt+B', run: () => toggleBigPicture() });
    items.push({ label: 'Переключить Эко-режим шейдера', hint: 'Low-Power', run: () => toggleLowPower() });
    items.push({ label: 'Переключить тактильный звук UI', hint: 'Web Audio', run: () => toggleSound() });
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

  function openCommandPalette() {
    const ov = document.getElementById('hypCmdOverlay');
    if (!ov) return;
    closeAllOverlays();
    ov.classList.add('open');
    state.cmdIndex = 0;
    const inp = document.getElementById('hypCmdInput');
    if (inp) {
      inp.value = '';
      renderCmdList('');
      setTimeout(() => inp.focus(), 20);
    }
    playUiTone('open');
  }

  function openHotkeysModal() {
    const ov = document.getElementById('hypHotkeysOverlay');
    if (!ov) return;
    closeAllOverlays();
    ov.classList.add('open');
    playUiTone('open');
  }

  function toggleBigPicture(forceState) {
    const ov = document.getElementById('hypBPOverlay');
    if (!ov) return;
    const next = typeof forceState === 'boolean' ? forceState : !ov.classList.contains('open');
    if (next) {
      closeAllOverlays();
      ov.classList.add('open');
      state.bpIndex = 0;
      focusBigPictureTile(0);
      playUiTone('open');
    } else {
      ov.classList.remove('open');
      playUiTone('click');
    }
    syncControlsUi();
  }

  function focusBigPictureTile(idx) {
    const tiles = Array.from(document.querySelectorAll('#hypBPGrid .hyp-bp-tile'));
    if (!tiles.length) return;
    state.bpIndex = (idx + tiles.length) % tiles.length;
    tiles.forEach((t, i) => t.classList.toggle('is-focused', i === state.bpIndex));
    tiles[state.bpIndex].focus();
  }

  function closeAllOverlays() {
    ['hypCmdOverlay', 'hypBPOverlay', 'hypHotkeysOverlay'].forEach(id => {
      document.getElementById(id)?.classList.remove('open');
    });
    syncControlsUi();
  }

  function syncControlsUi() {
    const scaleVal = document.getElementById('hypScaleVal');
    if (scaleVal) {
      const s = parseFloat(readStore('storm_ui_scale', '1')) || 1;
      scaleVal.textContent = Math.round(s * 100) + '%';
    }
    const ecoBtn = document.getElementById('hypEcoBtn');
    if (ecoBtn) {
      ecoBtn.classList.toggle('active', state.lowPower);
      ecoBtn.textContent = state.lowPower ? 'Эко: ВКЛ' : 'Эко';
    }
    const sndBtn = document.getElementById('hypSoundBtn');
    if (sndBtn) {
      sndBtn.classList.toggle('active', state.soundOn);
      sndBtn.textContent = state.soundOn ? 'Звук: ВКЛ' : 'Звук';
    }
    const bpBtn = document.getElementById('hypBPBtn');
    if (bpBtn) {
      const open = Boolean(document.getElementById('hypBPOverlay')?.classList.contains('open'));
      bpBtn.classList.toggle('active', open);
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

      const bpTile = e.target?.closest?.('.hyp-bp-tile[data-bp-tab]');
      if (bpTile) {
        const tab = bpTile.getAttribute('data-bp-tab');
        toggleBigPicture(false);
        if (tab === 'settings') {
          document.getElementById('desktop-unified-settings-btn')?.click();
        } else {
          navigateToTab(tab);
        }
        return;
      }

      const act = e.target?.closest?.('[data-hyp-act]')?.getAttribute('data-hyp-act');
      if (act === 'openCmd') openCommandPalette();
      else if (act === 'toggleBP') toggleBigPicture();
      else if (act === 'openHotkeys') openHotkeysModal();
      else if (act === 'toggleEco') toggleLowPower();
      else if (act === 'toggleSound') toggleSound();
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

    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        openCommandPalette();
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleBigPicture();
        return;
      }
      if (e.altKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
        e.preventDefault();
        setStructure('s' + e.key, { fromUser: true });
        return;
      }
      if (!typing && e.key === '?') {
        e.preventDefault();
        openHotkeysModal();
        return;
      }

      const cmdOpen = document.getElementById('hypCmdOverlay')?.classList.contains('open');
      if (cmdOpen) {
        if (e.key === 'Escape') { e.preventDefault(); closeAllOverlays(); return; }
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

      const bpOpen = document.getElementById('hypBPOverlay')?.classList.contains('open');
      if (bpOpen) {
        if (e.key === 'Escape') { e.preventDefault(); toggleBigPicture(false); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); focusBigPictureTile(state.bpIndex + 1); return; }
        if (e.key === 'ArrowLeft') { e.preventDefault(); focusBigPictureTile(state.bpIndex - 1); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); focusBigPictureTile(state.bpIndex + 3); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); focusBigPictureTile(state.bpIndex - 3); return; }
      }

      if (e.key === 'Escape' && document.getElementById('hypHotkeysOverlay')?.classList.contains('open')) {
        e.preventDefault();
        closeAllOverlays();
      }
    }, true);

    window.addEventListener('resize', () => {
      if (state.lowPower || reducedMotion) drawShaderFrame(performance.now());
    });
  }

  function syncStickyHeaderOffset() {
    const hdr = document.getElementById('storm-sticky-header-container');
    if (!hdr) return;
    const h = Math.max(48, Math.ceil(hdr.getBoundingClientRect().height));
    document.documentElement.style.setProperty('--storm-sticky-h', h + 'px');
  }

  function syncActiveSidebarTab() {
    const activeTab = (document.body && document.body.getAttribute('data-active-tab')) || 'home';
    document.querySelectorAll('.hyp-nav-btn[data-hyp-tab]').forEach(btn => {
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
    applyStateToDom(false);
    syncActiveSidebarTab();
    syncStickyHeaderOffset();
    const hdr = document.getElementById('storm-sticky-header-container');
    if (hdr && typeof ResizeObserver === 'function') {
      new ResizeObserver(() => syncStickyHeaderOffset()).observe(hdr);
    }
    if (document.body && typeof MutationObserver === 'function') {
      new MutationObserver(() => syncActiveSidebarTab()).observe(document.body, {
        attributes: true,
        attributeFilter: ['data-active-tab']
      });
    }
    window.addEventListener('resize', syncStickyHeaderOffset);
  }

  global.StormHyperion = {
    THEMES: HYPERION_THEMES,
    VIEW_MODES,
    STRUCTURES,
    ICON_PACKS,
    getState: () => ({ ...state }),
    setTheme: setHyperionTheme,
    setViewMode,
    setStructure,
    setIconPack,
    setGlassDepth,
    toggleLowPower,
    toggleSound,
    toggleIconOnly,
    stepUiScale,
    openCommandPalette,
    openHotkeysModal,
    toggleBigPicture,
    closeAllOverlays,
    playUiTone,
    renderIconSvg
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHyperion);
  } else {
    initHyperion();
  }
})(typeof window !== 'undefined' ? window : globalThis);
