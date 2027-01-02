/* ==========================================================================
   STORM MULTIMEDIA - SMART TV И НАВИГАЦИЯ ГЕЙМПАДОМ (10-FOOT CONSOLE UI 2.0)
   Поддержка пультов Android TV / Smart TV, геймпадов Xbox / PlayStation,
   Leanback HUD 2.0 с динамическим авто-затуханием и полной навигацией во всех меню
   ========================================================================== */

import { showToast } from './auth.js?v=2.2.0';
import { stormIcon } from './storm-icons.js?v=2.2.0';

let _achModPromise = null;
function trackClientActionLazy(action, meta) {
  (_achModPromise ||= import('./achievements.js?v=2.2.0'))
    .then(m => m.trackClientAction?.(action, meta))
    .catch(() => {});
}

let isTvModeActive = false;
let activeInputMode = 'dpad'; // 'dpad' | 'gamepad' | 'airmouse'
let gamepadLoopId = null;
let lastButtonPressTimes = {};
let buttonHoldStartTimes = {};
let lastNativeGamepadEventMs = 0;
let currentFocusedElement = null;
let lastAirMouseElement = null;
let lastFocusBeforeOverlay = [];
let lastOverlayRef = null;
let currentHudContext = 'catalog';
let hudHideTimer = null;
let modalObserver = null;
let modalBodyObserver = null;
let _syncModalFocusStateFn = null;
const observedModalBackdrops = new WeakSet();

const FOCUSABLE_CACHE_TTL_MS = 250;
let focusableCache = { scope: null, items: null, ts: 0 };

export function invalidateFocusableCache() {
  focusableCache.scope = null;
  focusableCache.items = null;
  focusableCache.ts = 0;
}

function getFocusableCacheTtlMs() {
  return (document.documentElement?.dataset?.perfTier === 'low' || document.body?.classList.contains('storm-low-ram-tv'))
    ? 450
    : FOCUSABLE_CACHE_TTL_MS;
}

if (typeof window !== 'undefined') {
  window.__invalidateTvFocusableCache = invalidateFocusableCache;
  window.focusInitialTvElement = () => {
    try { focusInitialElement(); } catch (_) { void _; }
  };
  window.focusTvElement = (el) => {
    try {
      if (el) {
        invalidateFocusableCache();
        setFocusTo(el);
      }
    } catch (_) { void _; }
  };
  window.addEventListener('storm:cookie-banner-state', () => {
    invalidateFocusableCache();
    try { _syncModalFocusStateFn?.(); } catch (_) { void _; }
  });
}

function getTvScrollBehavior() {
  const isLowPowerOrTv = Boolean(
    isTvModeActive ||
    document.body?.classList.contains('tv-mode') ||
    document.body?.classList.contains('storm-low-ram-tv') ||
    document.documentElement?.dataset?.lowPowerPref === 'true'
  );
  return isLowPowerOrTv ? 'auto' : 'smooth';
}

// ==========================================
// 1. АУДИО-ЭФФЕКТЫ КОНСОЛИ (WEB AUDIO SYNTHESIZER)
// ==========================================
let hasUserGestureForAudio = false;
if (typeof window !== 'undefined') {
  const markGesture = () => { hasUserGestureForAudio = true; };
  window.addEventListener('pointerdown', markGesture, { once: true, capture: true, passive: true });
  window.addEventListener('keydown', markGesture, { once: true, capture: true, passive: true });
}

// P2-202: По умолчанию звуки фокуса/клика ТВ-интерфейса отключены (opt-in через storm_tv_ui_sounds === 'true'),
// чтобы исключить щелчки реле HDMI/S/PDIF AV-ресивера при навигации D-Pad.
function isTvUiAudioEnabled() {
  try {
    return localStorage.getItem('storm_tv_ui_sounds') === 'true';
  } catch (_) {
    return false;
  }
}

function getAudioContext() {
  if (!isTvUiAudioEnabled()) return null;
  const isActivated = hasUserGestureForAudio || Boolean(navigator.userActivation && navigator.userActivation.hasBeenActive);
  if (!isActivated) return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!window._tvAudioCtx) {
    window._tvAudioCtx = new AudioCtx();
  }
  if (window._tvAudioCtx.state === 'suspended') {
    if (navigator.userActivation && !navigator.userActivation.isActive) return null;
    window._tvAudioCtx.resume().catch(() => {});
  }
  if (window._tvAudioCtx.state !== 'running') return null;
  return window._tvAudioCtx;
}

function playTvFocusSound() {
  if (!isTvUiAudioEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.04);

    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

function playTvSelectSound() {
  if (!isTvUiAudioEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08); // A5

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

function playTvBackSound() {
  if (!isTvUiAudioEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

let airMouseTimer = null;
let lastMouseX = 0;
let lastMouseY = 0;
let airMouseAnchorX = 0;
let airMouseAnchorY = 0;
let airMouseAnchorTs = 0;
let lastPointerMoveTs = 0;
let airMouseListenersBound = false;

function setInputMode(mode) {
  if (mode !== 'dpad' && mode !== 'gamepad' && mode !== 'airmouse') return;
  if (activeInputMode !== mode) {
    activeInputMode = mode;
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.tvInputMode = mode;
    }
    const modeBadge = document.getElementById('tv-hud-mode-badge');
    if (modeBadge) {
      modeBadge.textContent = mode === 'gamepad' ? 'Геймпад' : (mode === 'airmouse' ? 'Аэромышка' : 'Пульт');
    }
  }
}

function triggerVoiceFromTvControl() {
  if (typeof window.triggerStormVoiceAssistant === 'function') {
    window.triggerStormVoiceAssistant();
    return;
  }
  if (window.StormVoiceControl && typeof window.StormVoiceControl.toggle === 'function') {
    window.StormVoiceControl.toggle();
    return;
  }
  const micBtn = document.getElementById('voice-search-btn');
  if (micBtn) {
    micBtn.click();
    return;
  }
  document.getElementById('global-search-input')?.focus();
}

function triggerGamepadHaptic(durationMs = 45, weak = 0.25, strong = 0.1) {
  try {
    if (document.documentElement?.dataset?.perfTier === 'low' || document.body?.classList?.contains('storm-tv-32bit')) {
      return;
    }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      const act = pads[i]?.vibrationActuator;
      if (act && typeof act.playEffect === 'function') {
        act.playEffect('dual-rumble', {
          duration: durationMs,
          weakMagnitude: weak,
          strongMagnitude: strong
        }).catch(() => {});
        break;
      }
    }
  } catch (_) { void _; }
}

function handleAirMouseMove(e) {
  if (!isTvModeActive) return;

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastPointerMoveTs < 50) return;
  lastPointerMoveTs = now;

  // Гиро-фильтр: случайный микро-дрейф лежащего на столе пульта не должен снимать фокус D-Pad
  if (!airMouseAnchorTs || (now - airMouseAnchorTs) > 320) {
    airMouseAnchorX = e.clientX;
    airMouseAnchorY = e.clientY;
    airMouseAnchorTs = now;
  }
  const hasPrev = (lastMouseX !== 0 || lastMouseY !== 0);
  const stepTravel = hasPrev ? Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) : 0;
  const anchorTravel = Math.hypot(e.clientX - airMouseAnchorX, e.clientY - airMouseAnchorY);
  const dx = Math.abs(e.clientX - lastMouseX);
  const dy = Math.abs(e.clientY - lastMouseY);
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;

  if (!document.body.classList.contains('air-mouse-active')) {
    if (Math.max(anchorTravel, stepTravel) < 12) return;
    document.body.classList.add('air-mouse-active');
    clearFocusRing();
  } else if (dx < 2 && dy < 2) {
    return;
  }

  setInputMode('airmouse');
  pokeTvHud();

  const targetEl = e.target && e.target.closest ? e.target.closest(FOCUSABLE_BASE_SELECTOR) : null;
  if (targetEl && isFastVisibleFocusable(targetEl)) {
    lastAirMouseElement = targetEl;
  }

  if (airMouseTimer) clearTimeout(airMouseTimer);
  airMouseTimer = setTimeout(() => {
    document.body.classList.remove('air-mouse-active');
  }, 5000);
}

function bindAirMouseEnhancements() {
  if (airMouseListenersBound) return;
  airMouseListenersBound = true;

  // Запоминаем последний элемент под курсором / кликом аэромышки, чтобы D-Pad продолжал с него
  document.addEventListener('pointerdown', (e) => {
    if (!isTvModeActive) return;
    const hit = e.target && e.target.closest ? e.target.closest(FOCUSABLE_BASE_SELECTOR) : null;
    if (hit && isFastVisibleFocusable(hit)) {
      lastAirMouseElement = hit;
    }
  }, { passive: true, capture: true });

  // Правая кнопка аэромышки в ТВ-режиме = «Назад / Закрыть окно» (НЕ затрагивает десктопный ПКМ DEF-034)
  document.addEventListener('contextmenu', (e) => {
    const isAndroidAppUa = typeof navigator !== 'undefined' && /StormMultimediaApp/i.test(navigator.userAgent || '');
    const isTvRightClickBack = isTvModeActive && (document.body.classList.contains('air-mouse-active') || isAndroidAppUa);
    if (!isTvRightClickBack) return;
    const tag = (e.target?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    closeActiveModalOrBack();
  }, true);

  // Плавная прокрутка открытых модалок колесиком аэромышки
  document.addEventListener('wheel', (e) => {
    if (!isTvModeActive) return;
    const topOverlay = getTopmostOpenOverlay();
    if (!topOverlay) return;
    const scrollEl = getModalScrollableContainer(topOverlay, e.target);
    if (scrollEl && scrollEl.scrollHeight > scrollEl.clientHeight + 4) {
      if (!scrollEl.contains(e.target) || e.target === topOverlay) {
        scrollEl.scrollTop += e.deltaY;
      }
    }
  }, { passive: true });
}

// ==========================================
// 2. ИНИЦИАЛИЗАЦИЯ И РЕЖИМ ТЕЛЕВИЗОРА
// ==========================================
export function initGamepadAndTvMode() {
  const formFactor = localStorage.getItem('storm_form_factor') || 'auto';
  const savedTv = localStorage.getItem('storm_tv_mode') === 'true';
  const isExplicitTv = formFactor === 'tv';
  if (savedTv && isExplicitTv) {
    toggleTvMode(true, true);
  } else if (savedTv && formFactor !== 'tv') {
    // Сбрасываем ошибочно записанный ТВ-режим на ПК
    localStorage.removeItem('storm_tv_mode');
  }

  window.addEventListener('gamepadconnected', (e) => {
    const padName = (e.gamepad?.id || 'Геймпад').split('(')[0].trim();
    trackClientActionLazy('use_gamepad');
    setInputMode('gamepad');
    if (isTvModeActive) {
      showToast(`Подключен контроллер: ${padName}`, 'success');
      startGamepadPolling();
    } else {
      showToast(`Подключен контроллер: ${padName}. Нажмите любую кнопку или включите ТВ-режим`, 'info');
      const isAndroidAppUa = typeof navigator !== 'undefined' && /StormMultimediaApp/i.test(navigator.userAgent || '');
      if (isAndroidAppUa || document.body.classList.contains('form-factor-tv')) {
        toggleTvMode(true, true);
      }
    }
  });

  window.addEventListener('gamepaddisconnected', (e) => {
    const padName = (e.gamepad?.id || 'Геймпад').split('(')[0].trim();
    showToast(`Контроллер отключен: ${padName}`, 'info');
    if (!hasConnectedGamepad()) {
      stopGamepadPolling();
    }
  });

  // Запускаем опрос только если ТВ-режим активен и уже подключен хотя бы один геймпад (P1-202)
  if (isTvModeActive && hasConnectedGamepad()) {
    startGamepadPolling();
  }

  // Клавиатурная навигация и клавиши ТВ-пульта (Стрелки, Enter, Esc, MediaKeys, Цвета)
  window.addEventListener('keydown', handleSpatialKeyboard);

  // Глобальное пробуждение панели HUD и отслеживание курсора аэромышки (только pointermove, 20 Гц, только в ТВ-режиме - P1-1105)
  window.addEventListener('pointermove', handleAirMouseMove, { passive: true });
  window.addEventListener('touchstart', pokeTvHud, { passive: true });
  bindAirMouseEnhancements();

  // Инвалидация кэша фокусируемых элементов при изменении раскладки / каталога / вкладок
  window.addEventListener('storm:layout-changed', invalidateFocusableCache, { passive: true });
  window.addEventListener('storm:catalog-rendered', invalidateFocusableCache, { passive: true });
  window.addEventListener('storm:bookmarks-updated', invalidateFocusableCache, { passive: true });
  window.addEventListener('storm:continue-watching-updated', invalidateFocusableCache, { passive: true });
  window.addEventListener('storm:tab-changed', invalidateFocusableCache, { passive: true });

  // Автоматический трекер модальных окон для HUD и фокуса
  setupModalFocusWatcher();
}

export function toggleTvMode(forceState = null, silent = false) {
  const prevActive = isTvModeActive;
  isTvModeActive = forceState !== null ? Boolean(forceState) : !isTvModeActive;
  const stateChanged = prevActive !== isTvModeActive;
  document.body.classList.toggle('tv-mode', isTvModeActive);
  localStorage.setItem('storm_tv_mode', isTvModeActive ? 'true' : 'false');
  invalidateFocusableCache();

  const tvBtn = document.getElementById('toggle-tv-mode-btn');
  if (tvBtn) {
    tvBtn.classList.toggle('active', isTvModeActive);
    tvBtn.innerHTML = isTvModeActive
      ? `${stormIcon('tv', 15)} <span>ТВ-режим: Вкл</span>`
      : `${stormIcon('tv', 15)} <span>ТВ-режим</span>`;
  }

  const drawerTvBtn = document.getElementById('drawer-tv-mode-btn');
  if (drawerTvBtn) {
    drawerTvBtn.classList.toggle('active', isTvModeActive);
    const titleEl = drawerTvBtn.querySelector('.mobile-nav-title');
    if (titleEl) {
      titleEl.textContent = isTvModeActive ? 'ТВ-режим (Включен)' : 'ТВ-режим';
    }
  }

  const ffIcon = document.getElementById('form-factor-icon');
  const ffLabel = document.getElementById('form-factor-label');
  if (ffIcon || ffLabel) {
    if (isTvModeActive) {
      if (ffIcon) ffIcon.innerHTML = stormIcon('tv', 15);
      if (ffLabel) ffLabel.textContent = 'ТВ';
    } else {
      const savedFf = localStorage.getItem('storm_form_factor');
      const isMob = savedFf === 'mobile' || document.body.classList.contains('form-factor-mobile');
      if (ffIcon) ffIcon.innerHTML = stormIcon(isMob ? 'smartphone' : 'monitor', 15);
      if (ffLabel) ffLabel.textContent = isMob ? 'Телефон' : 'ПК';
    }
  }

  if (typeof window.stormOnTvModeChanged === 'function') {
    try { window.stormOnTvModeChanged(isTvModeActive); } catch (_) { /* storm-monolith handled */ void _; }
  }

  if (isTvModeActive) {
    bindAirMouseEnhancements();
    if (!silent && stateChanged) {
      showToast('Активирован режим Smart TV (удобная сетка для пульта)', 'info');
      playTvSelectSound();
    }
    renderTvHudBar();
    setTimeout(() => focusInitialElement(), 40);
    if (hasConnectedGamepad()) {
      startGamepadPolling();
    }
    trackClientActionLazy('use_gamepad');
  } else {
    if (!silent && stateChanged) {
      showToast('Режим Smart TV выключен', 'info');
      playTvBackSound();
    }
    removeTvHudBar();
    clearFocusRing();
    stopGamepadPolling();
  }
}

export function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      showToast('Полноэкранный режим включен', 'info');
    } else {
      document.exitFullscreen().catch(() => {});
      showToast('Полноэкранный режим выключен', 'info');
    }
    playTvSelectSound();
  } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
}

// ==========================================
// 3. ПАНЕЛЬ ПОДСКАЗОК LEANBACK HUD 2.0
// ==========================================
export function pokeTvHud() {
  const hud = document.getElementById('storm-tv-hud-bar');
  if (!hud) return;
  hud.classList.remove('is-dimmed');

  if (hudHideTimer) clearTimeout(hudHideTimer);
  hudHideTimer = setTimeout(() => {
    if (document.body.classList.contains('tv-mode')) {
      hud.classList.add('is-dimmed');
    }
  }, 4000);
}

function getTopmostOpenOverlay() {
  const selector = [
    '#stormCookieBanner:not([hidden])',
    '.storm-ctx-menu:not([hidden])',
    '.storm-dialog-backdrop:not([hidden])',
    '.storm-cmdk-backdrop.is-open',
    '.storm-cmdk-backdrop.open',
    '.storm-modal-backdrop.is-open',
    '.storm-exit-modal-backdrop.is-open',
    '.filter-sheet-backdrop.is-open',
    '.action-sheet-backdrop.is-open',
    '#hypCmdOverlay.open',
    '#hypHotkeysOverlay.open',
    '#storm-unified-settings-modal.is-open',
    '#player-studio-modal-backdrop',
    '#lift-download-modal',
    '#storm-voice-live-hud',
    '[role="dialog"]:not([hidden])',
    '[role="alertdialog"]:not([hidden])'
  ].join(', ');
  const candidates = Array.from(document.querySelectorAll(selector)).filter(el => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    if (el.matches('[role="dialog"], [role="alertdialog"]') && !el.closest('body')) return false;
    return el.offsetParent !== null || cs.position === 'fixed' || el.getClientRects().length > 0;
  });
  if (candidates.length === 0) return null;
  // Exclude inner dialog box when its backdrop is also matched
  const outer = candidates.filter(el => !candidates.some(other => other !== el && other.contains(el)));
  const pool = outer.length > 0 ? outer : candidates;
  let topEl = pool[0];
  let topZ = parseInt(window.getComputedStyle(topEl).zIndex, 10);
  if (Number.isNaN(topZ)) topZ = 0;
  for (let i = 1; i < pool.length; i++) {
    const el = pool[i];
    let z = parseInt(window.getComputedStyle(el).zIndex, 10);
    if (Number.isNaN(z)) z = 0;
    if (z >= topZ) {
      topZ = z;
      topEl = el;
    }
  }
  return topEl;
}

function getModalScrollableContainer(modalEl, focusedEl = null) {
  if (!modalEl) return null;
  const scrollableSelector = [
    '.storm-modal-body',
    '.storm-settings-content',
    '.storm-settings-body',
    '.storm-settings-layout',
    '.release-calendar-modal-dialog',
    '.epg-grid-wrap',
    '.epg-scroll-container',
    '.profile-modal-dialog',
    '.filter-sheet-body',
    '.filter-sheet-container',
    '.cinema-modal-dialog',
    '.studio-drawer-body',
    '.series-episodes-grid',
    '.storm-modal'
  ].join(', ');

  if (focusedEl && modalEl.contains(focusedEl)) {
    let cur = focusedEl.parentElement;
    while (cur && cur !== modalEl) {
      if (cur.matches(scrollableSelector) && cur.scrollHeight > cur.clientHeight + 4) {
        return cur;
      }
      cur = cur.parentElement;
    }
  }

  const candidates = Array.from(modalEl.querySelectorAll(scrollableSelector));
  const scrollable = candidates.find(el => el.scrollHeight > el.clientHeight + 4);
  if (scrollable) return scrollable;
  return modalEl.querySelector('.storm-modal-body, .storm-settings-content, .filter-sheet-container, .studio-drawer-body, .storm-modal') || modalEl;
}

function detectTvHudContext() {
  const topOverlay = getTopmostOpenOverlay();
  if (topOverlay) {
    if (topOverlay.id === 'cinema-modal') return 'player';
    if (topOverlay.id === 'profile-modal') return 'profile';
    if (topOverlay.id === 'filter-sheet-modal') return 'filter';
    return 'modal';
  }
  const cinemaModal = document.getElementById('cinema-modal');
  if (cinemaModal && (cinemaModal.classList.contains('is-open') || document.body.classList.contains('cinema-open'))) {
    return 'player';
  }
  return 'catalog';
}

export function updateTvHudContext(forceContext = null) {
  if (!isTvModeActive && !document.body.classList.contains('tv-mode')) return;

  const context = forceContext || detectTvHudContext();
  currentHudContext = context;

  const hud = document.getElementById('storm-tv-hud-bar');
  if (!hud) return;

  let html = '';

  const modeLabel = activeInputMode === 'gamepad' ? 'Геймпад' : (activeInputMode === 'airmouse' ? 'Аэромышка' : 'Пульт');
  if (context === 'player') {
    html = `
      <div class="tv-hud-inner">
        <span class="tv-hud-mode-badge" id="tv-hud-mode-badge">${modeLabel}</span>
        <div class="tv-hud-item" id="tv-hud-btn-play"><span class="tv-key-badge btn-a">A / OK</span> <span class="tv-hud-label">Пауза / Плей</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-seek"><span class="tv-key-badge btn-dpad">◄ ►</span> <span class="tv-hud-label">Перемотка</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-vol"><span class="tv-key-badge btn-dpad">▲ ▼</span> <span class="tv-hud-label">Громкость</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-episodes"><span class="tv-key-badge btn-x">X</span> <span class="tv-hud-label">Серии</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-voice"><span class="tv-key-badge btn-y">L3 / MIC</span> <span class="tv-hud-label">Голос</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-ambilight"><span class="tv-key-badge btn-y">Y</span> <span class="tv-hud-label">Ambilight</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-back"><span class="tv-key-badge btn-b">B</span> <span class="tv-hud-label">Закрыть</span></div>
        <div class="tv-hud-item" id="tv-hud-fs-btn"><span class="tv-key-badge btn-menu">START</span> <span class="tv-hud-label">Экран</span></div>
      </div>
    `;
  } else if (context === 'profile') {
    html = `
      <div class="tv-hud-inner">
        <span class="tv-hud-mode-badge" id="tv-hud-mode-badge">${modeLabel}</span>
        <div class="tv-hud-item" id="tv-hud-btn-select"><span class="tv-key-badge btn-a">A / OK</span> <span class="tv-hud-label">Выбрать</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-ptabs"><span class="tv-key-badge btn-bumper">LB / RB</span> <span class="tv-hud-label">Вкладки профиля</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-voice"><span class="tv-key-badge btn-y">Y / MIC</span> <span class="tv-hud-label">Голос</span></div>
        <div class="tv-hud-item"><span class="tv-key-badge btn-dpad">▲ ▼ ◄ ►</span> <span class="tv-hud-label">Навигация</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-back"><span class="tv-key-badge btn-b">B</span> <span class="tv-hud-label">Закрыть</span></div>
      </div>
    `;
  } else if (context === 'filter') {
    html = `
      <div class="tv-hud-inner">
        <span class="tv-hud-mode-badge" id="tv-hud-mode-badge">${modeLabel}</span>
        <div class="tv-hud-item" id="tv-hud-btn-select"><span class="tv-key-badge btn-a">A / OK</span> <span class="tv-hud-label">Применить</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-voice"><span class="tv-key-badge btn-y">Y / MIC</span> <span class="tv-hud-label">Голос</span></div>
        <div class="tv-hud-item"><span class="tv-key-badge btn-dpad">▲ ▼ ◄ ►</span> <span class="tv-hud-label">Выбор фильтра</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-back"><span class="tv-key-badge btn-b">B</span> <span class="tv-hud-label">Закрыть</span></div>
      </div>
    `;
  } else if (context === 'modal') {
    html = `
      <div class="tv-hud-inner">
        <span class="tv-hud-mode-badge" id="tv-hud-mode-badge">${modeLabel}</span>
        <div class="tv-hud-item" id="tv-hud-btn-select"><span class="tv-key-badge btn-a">A / OK</span> <span class="tv-hud-label">Выбрать</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-voice"><span class="tv-key-badge btn-y">Y / MIC</span> <span class="tv-hud-label">Голос</span></div>
        <div class="tv-hud-item"><span class="tv-key-badge btn-dpad">▲ ▼ ◄ ►</span> <span class="tv-hud-label">Навигация</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-back"><span class="tv-key-badge btn-b">B</span> <span class="tv-hud-label">Закрыть</span></div>
      </div>
    `;
  } else {
    // Каталог
    html = `
      <div class="tv-hud-inner">
        <span class="tv-hud-mode-badge" id="tv-hud-mode-badge">${modeLabel}</span>
        <div class="tv-hud-item" id="tv-hud-btn-select"><span class="tv-key-badge btn-a">A / OK</span> <span class="tv-hud-label">Смотреть</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-back"><span class="tv-key-badge btn-b">B</span> <span class="tv-hud-label">Назад</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-bookmarks"><span class="tv-key-badge btn-x">X</span> <span class="tv-hud-label">Закладки</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-search"><span class="tv-key-badge btn-y">Y / MIC</span> <span class="tv-hud-label">Голос / Поиск</span></div>
        <div class="tv-hud-item" id="tv-hud-btn-tabs"><span class="tv-key-badge btn-bumper">LB / RB</span> <span class="tv-hud-label">Вкладки</span></div>
        <div class="tv-hud-item" id="tv-hud-fs-btn"><span class="tv-key-badge btn-menu">START</span> <span class="tv-hud-label">Экран</span></div>
      </div>
    `;
  }

  hud.innerHTML = html;
  attachTvHudListeners(hud);
  pokeTvHud();
}

function attachTvHudListeners(hud) {
  hud.querySelector('#tv-hud-fs-btn')?.addEventListener('click', () => toggleFullscreen());
  hud.querySelector('#tv-hud-btn-select')?.addEventListener('click', () => pressFocusedElement());
  hud.querySelector('#tv-hud-btn-back')?.addEventListener('click', () => closeActiveModalOrBack());
  hud.querySelector('#tv-hud-btn-bookmarks')?.addEventListener('click', () => {
    window.switchTab?.('bookmarks');
    playTvSelectSound();
  });
  hud.querySelector('#tv-hud-btn-search')?.addEventListener('click', () => {
    triggerVoiceFromTvControl();
    playTvSelectSound();
  });
  hud.querySelector('#tv-hud-btn-voice')?.addEventListener('click', () => {
    triggerVoiceFromTvControl();
    playTvSelectSound();
  });
  hud.querySelector('#tv-hud-btn-tabs')?.addEventListener('click', () => switchAdjacentTab(1));
  hud.querySelector('#tv-hud-btn-ptabs')?.addEventListener('click', () => switchAdjacentProfileTab(1));
  hud.querySelector('#tv-hud-btn-play')?.addEventListener('click', () => handlePlayerTvPlayPause());
  hud.querySelector('#tv-hud-btn-episodes')?.addEventListener('click', () => focusPlayerEpisodes());
  hud.querySelector('#tv-hud-btn-ambilight')?.addEventListener('click', () => {
    (document.getElementById('studio-tab-ambilight') || document.getElementById('toggle-ambilight-btn'))?.click();
  });
}

function renderTvHudBar() {
  let hud = document.getElementById('storm-tv-hud-bar');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'storm-tv-hud-bar';
    hud.className = 'storm-tv-hud-bar';
    document.body.appendChild(hud);
  }
  updateTvHudContext();
  pokeTvHud();
}

function removeTvHudBar() {
  const hud = document.getElementById('storm-tv-hud-bar');
  if (hud) hud.remove();
  if (hudHideTimer) clearTimeout(hudHideTimer);
}

function setupModalFocusWatcher() {
  if (modalObserver) return;
  let lastState = '';

  const syncModalFocusState = () => {
    const openModal = getTopmostOpenOverlay();
    const playerOpen = document.body.classList.contains('cinema-open') || Boolean(document.getElementById('cinema-modal')?.classList.contains('is-open'));
    const currentState = (openModal ? (openModal.id || openModal.className) : '') + ':' + (playerOpen ? 'cinema' : '');

    if (currentState !== lastState) {
      const prevOverlay = lastOverlayRef;
      lastState = currentState;
      lastOverlayRef = openModal;
      invalidateFocusableCache();
      updateTvHudContext();

      if (isTvModeActive) {
        if (openModal && openModal !== prevOverlay) {
          if (currentFocusedElement && (!prevOverlay || !openModal.contains(currentFocusedElement))) {
            lastFocusBeforeOverlay.push(currentFocusedElement);
            if (lastFocusBeforeOverlay.length > 8) lastFocusBeforeOverlay.shift();
          }
          focusInitialElementInContainer(openModal);
        } else if (!openModal && prevOverlay) {
          let restored = null;
          while (lastFocusBeforeOverlay.length > 0 && !restored) {
            const cand = lastFocusBeforeOverlay.pop();
            if (cand && document.body.contains(cand) && isFastVisibleFocusable(cand)) {
              restored = cand;
            }
          }
          if (restored) setFocusTo(restored);
          else focusInitialElement();
        } else if (!currentFocusedElement || !document.body.contains(currentFocusedElement)) {
          focusInitialElement();
        }
      }
    }
  };
  _syncModalFocusStateFn = syncModalFocusState;

  // P1-202: Точечное наблюдение только за элементами .storm-modal-backdrop (childList: false, subtree: false)
  // вместо тяжелого document.body subtree: true наблюдателя.
  modalObserver = new MutationObserver(syncModalFocusState);

  const observeBackdropElement = (el) => {
    if (!el || el.nodeType !== 1 || observedModalBackdrops.has(el)) return;
    observedModalBackdrops.add(el);
    const isStyleOverlay = el.id === 'player-studio-modal-backdrop' || el.id === 'lift-download-modal' || el.id === 'storm-voice-live-hud';
    modalObserver.observe(el, {
      attributes: true,
      childList: false,
      subtree: false,
      attributeFilter: isStyleOverlay ? ['class', 'style'] : ['class', 'hidden']
    });
  };

  const MODAL_BACKDROP_SELECTOR = [
    '#stormCookieBanner',
    '.storm-ctx-menu',
    '.storm-dialog-backdrop',
    '.storm-cmdk-backdrop',
    '.storm-modal-backdrop',
    '.storm-exit-modal-backdrop',
    '.filter-sheet-backdrop',
    '.action-sheet-backdrop',
    '#hypCmdOverlay',
    '#hypHotkeysOverlay',
    '#storm-unified-settings-modal',
    '#player-studio-modal-backdrop',
    '#lift-download-modal',
    '#storm-voice-live-hud',
    '[role="dialog"]',
    '[role="alertdialog"]'
  ].join(', ');

  document.querySelectorAll(MODAL_BACKDROP_SELECTOR).forEach(observeBackdropElement);

  // Наблюдаем только прямых потомков document.body (subtree: false) для динамически добавляемых модалок и класса cinema-open
  modalBodyObserver = new MutationObserver((mutations) => {
    let shouldSync = false;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'attributes') {
        shouldSync = true;
      } else if (m.type === 'childList') {
        m.addedNodes.forEach((node) => {
          if (node && node.nodeType === 1) {
            if (node.matches && node.matches(MODAL_BACKDROP_SELECTOR)) {
              observeBackdropElement(node);
              shouldSync = true;
            }
          }
        });
      }
    }
    if (shouldSync) syncModalFocusState();
  });

  const observerTarget = document.getElementById('storm-unified-settings-modal');
  if (observerTarget) observeBackdropElement(observerTarget);
  modalBodyObserver.observe(document.body, {
    childList: true,
    subtree: false,
    attributes: true,
    attributeFilter: ['class']
  });
}

function focusInitialElementInContainer(container) {
  if (!container) return;

  // Если открыт диалог обновления - сразу фокусируем кнопку «Обновить сейчас»
  if (container.id === 'storm-update-modal') {
    const updateBtn = container.querySelector('#storm-update-download-btn') || container.querySelector('.storm-btn-primary') || container.querySelector('button');
    if (updateBtn) {
      setFocusTo(updateBtn);
      return;
    }
  }

  // Если открыт диалог подтверждения (StormDialog: «Принять» / «Отмена» / «Подтвердить»)
  if (container.classList && container.classList.contains('storm-dialog-backdrop')) {
    const okBtn = container.querySelector('[data-confirm], .st-btn-primary, .storm-btn-primary, .hyp-btn-primary') || container.querySelector('button');
    if (okBtn) {
      setFocusTo(okBtn);
      return;
    }
  }

  // Если открыт голосовой HUD
  if (container.id === 'storm-voice-live-hud') {
    const finishBtn = container.querySelector('#storm-voice-finish-btn') || container.querySelector('button');
    if (finishBtn) {
      setFocusTo(finishBtn);
      return;
    }
  }

  // Если открыты Единые настройки STORM PRISM
  if (container.id === 'storm-unified-settings-modal') {
    const activeSettingsTab = container.querySelector('.storm-settings-tab.active') || container.querySelector('.storm-settings-tab') || container.querySelector('button');
    if (activeSettingsTab) {
      setFocusTo(activeSettingsTab);
      return;
    }
  }

  // Если открыт баннер Cookies - фокусируем кнопку «Принять» (или закрытия)
  if (container.id === 'stormCookieBanner') {
    const cookieBtn = container.querySelector('.storm-cookie-btn.is-primary') || container.querySelector('.storm-cookie-btn') || container.querySelector('.storm-cookie-close');
    if (cookieBtn) {
      setFocusTo(cookieBtn);
      return;
    }
  }

  // Если это окно профиля - фокусируем активную вкладку
  if (container.id === 'profile-modal') {
    const activeTab = container.querySelector('.profile-tab-link.active') || container.querySelector('.profile-tab-link');
    if (activeTab) {
      setFocusTo(activeTab);
      return;
    }
  }

  // Если это шторка фильтров - фокусируем активный чип или кнопку применить
  if (container.id === 'filter-sheet-modal') {
    const activeChip = container.querySelector('.filter-chip.is-active') || container.querySelector('.filter-chip') || document.getElementById('filter-sheet-apply-btn');
    if (activeChip) {
      setFocusTo(activeChip);
      return;
    }
  }

  // Если это карточка быстрых действий - фокусируем кнопку «Смотреть»
  if (container.id === 'card-action-sheet-modal') {
    const playBtn = container.querySelector('.action-sheet-btn') || container.querySelector('button');
    if (playBtn) {
      setFocusTo(playBtn);
      return;
    }
  }

  // Если это кинотеатр - фокусируем контейнер видео в первую очередь (isDirectVideoFocus === true)
  if (container.id === 'cinema-modal') {
    const videoContainer = document.getElementById('cinema-player-container') || container.querySelector('.cinema-player-container, .player-video-box');
    if (videoContainer && window.getComputedStyle(videoContainer).display !== 'none') {
      setFocusTo(videoContainer);
      return;
    }
    const trigger = document.getElementById('player-source-trigger');
    if (trigger) {
      setFocusTo(trigger);
      return;
    }
  }

  const focusables = getFocusableElements();
  const inside = focusables.filter(el => container.contains(el));
  if (inside.length > 0) {
    setFocusTo(inside[0]);
  }
}

// ==========================================
// 4. УПРАВЛЕНИЕ ВИДЕОПЛЕЕРОМ В ТВ-РЕЖИМЕ
// ==========================================
function isElementVisibleForTv(el) {
  if (!el) return false;
  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function isElementOnDirectVideo(el) {
  if (!el) return false;
  return Boolean(
    el.tagName === 'VIDEO' ||
    el.id === 'cinema-player-container' ||
    el.classList.contains('cinema-player-iframe') ||
    el.classList.contains('cinema-player-container') ||
    el.classList.contains('cinema-player-wrapper') ||
    el.classList.contains('player-video-box') ||
    el.id === 'cinema-modal'
  );
}

function hasOpenPlayerDropdownMenu() {
  const menuIds = ['player-source-menu', 'quick-season-menu', 'quick-episode-menu', 'quick-voiceover-menu', 'player-collection-menu'];
  return menuIds.some(id => isElementVisibleForTv(document.getElementById(id)));
}

function isElementOnTvPlayerControlBar(el) {
  if (!el) return false;
  if (el.closest('#player-source-menu, #quick-season-menu, #quick-episode-menu, #quick-voiceover-menu, #player-collection-menu')) {
    return false;
  }
  return Boolean(
    el.matches('#player-source-trigger, #player-fallback-btn, #under-player-lift-download-btn, #quick-season-trigger, #quick-episode-trigger, #quick-voiceover-trigger, #quick-wheel-picker-btn, #cinema-modal-close') ||
    el.closest('.player-fallback-bar, .player-selector-dropdown-wrap, .tv-player-control-bar, .player-series-quick-bar, #player-utility-actions')
  );
}

function revealTvPlayerControls() {
  pokeTvHud();
  if (typeof window.showInPlayerControls === 'function') {
    try { window.showInPlayerControls(); } catch (_) { /* storm-monolith handled */ void _; }
  }
}

function focusTvPlayerControlBar() {
  revealTvPlayerControls();
  const prioritySelectors = [
    '#player-source-trigger',
    '#player-fallback-btn',
    '#under-player-lift-download-btn',
    '#quick-season-trigger',
    '#quick-episode-trigger',
    '#quick-voiceover-trigger',
    '#cinema-modal-close',
    '#cinema-modal .storm-modal-close'
  ];
  for (const sel of prioritySelectors) {
    const el = document.querySelector(sel);
    if (isElementVisibleForTv(el)) {
      setFocusTo(el);
      playTvFocusSound();
      return true;
    }
  }
  moveFocus('down');
  return true;
}

function focusControlAboveVideoOrVolumeUp() {
  revealTvPlayerControls();
  const videoContainer = document.getElementById('cinema-player-container') || document.querySelector('.cinema-player-container, .player-video-box');
  const vRect = videoContainer ? videoContainer.getBoundingClientRect() : null;
  const aboveSelectors = [
    '#quick-season-trigger',
    '#quick-episode-trigger',
    '#quick-voiceover-trigger',
    '#quick-wheel-picker-btn',
    '#cinema-modal-close',
    '#cinema-modal .storm-modal-header button:not([disabled])'
  ];
  for (const sel of aboveSelectors) {
    const candidates = Array.from(document.querySelectorAll(sel)).filter(isElementVisibleForTv);
    const above = candidates.find(el => !vRect || el.getBoundingClientRect().bottom <= vRect.top + 20);
    if (above) {
      setFocusTo(above);
      playTvFocusSound();
      return true;
    }
  }
  handlePlayerTvVolume(0.1);
  return false;
}

function getAllPlayerIframes() {
  return Array.from(document.querySelectorAll('.cinema-player-iframe, #cinema-player-wrapper iframe'));
}

function handlePlayerTvSeek(deltaSeconds) {
  revealTvPlayerControls();
  const video = document.querySelector('.cinema-player-wrapper video') || document.getElementById('storm-video-player');
  if (video) {
    video.currentTime = Math.max(0, Math.min(video.duration || 999999, video.currentTime + deltaSeconds));
    showToast(deltaSeconds > 0 ? `+${deltaSeconds} сек` : `${deltaSeconds} сек`, 'info');
    playTvFocusSound();
    return;
  }
  const iframes = getAllPlayerIframes();
  let sent = false;
  iframes.forEach(iframe => {
    try {
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'STORM_SEEK_DELTA', delta: deltaSeconds, event: 'seek', val: deltaSeconds }, '*');
        sent = true;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  });
  if (sent) {
    showToast(deltaSeconds > 0 ? `+${deltaSeconds} сек` : `${deltaSeconds} сек`, 'info');
    playTvFocusSound();
  }
}

function handlePlayerTvVolume(deltaVolume) {
  revealTvPlayerControls();
  const video = document.querySelector('.cinema-player-wrapper video') || document.getElementById('storm-video-player');
  let newVolume = null;
  if (video) {
    video.volume = Math.max(0, Math.min(1, video.volume + deltaVolume));
    newVolume = video.volume;
  }

  const proNode = window.StormProMediaEngine?.getProAudioMasterNode?.();
  if (proNode && proNode.ctx && proNode.masterGain) {
    const currentGain = Number(proNode.masterGain.gain.value);
    const baseGain = Number.isFinite(currentGain) ? currentGain : 1.0;
    const nextGain = Math.max(0, Math.min(2.0, baseGain + deltaVolume));
    try {
      proNode.masterGain.gain.setTargetAtTime(nextGain, proNode.ctx.currentTime, 0.04);
    } catch (_) {
      proNode.masterGain.gain.value = nextGain;
    }
    if (newVolume === null) {
      newVolume = Math.max(0, Math.min(1, nextGain));
    }
  }

  if (!video) {
    if (newVolume === null) {
      const prevVol = typeof window._stormTvIframeVolume === 'number' ? window._stormTvIframeVolume : 0.8;
      newVolume = Math.max(0, Math.min(1, prevVol + deltaVolume));
    }
    window._stormTvIframeVolume = newVolume;
    const iframes = getAllPlayerIframes();
    iframes.forEach(iframe => {
      try {
        if (iframe && iframe.contentWindow) {
          iframe.contentWindow.postMessage({ type: 'STORM_SET_VOLUME', volume: newVolume }, '*');
          iframe.contentWindow.postMessage({ key: 'kodik_player_api', value: { method: 'volume', volume: newVolume } }, '*');
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    });
  }

  if (newVolume !== null) {
    const percent = Math.round(newVolume * 100);
    showToast(`Громкость: ${percent}%`, 'info');
    playTvFocusSound();
  }
}

function handlePlayerTvPlayPause() {
  revealTvPlayerControls();
  const video = document.querySelector('.cinema-player-wrapper video') || document.getElementById('storm-video-player');
  if (video) {
    if (video.paused) {
      video.play().catch(() => {});
      showToast('Воспроизведение', 'info');
    } else {
      video.pause();
      showToast('Пауза', 'info');
    }
    playTvSelectSound();
    return;
  }
  const iframes = getAllPlayerIframes();
  let sent = false;
  iframes.forEach(iframe => {
    try {
      if (iframe && iframe.contentWindow) {
        const src = String(iframe.getAttribute('src') || '');
        const isLiftIframe = src.includes('/api/player/lift-embed') || src.includes('liftw.ws');
        iframe.contentWindow.postMessage({ type: 'STORM_PLAY_PAUSE', event: 'toggle' }, '*');
        if (!isLiftIframe) {
          iframe.contentWindow.postMessage({ key: 'kodik_player_api', value: { method: 'play_pause' } }, '*');
        }
        sent = true;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  });
  if (sent) {
    playTvSelectSound();
  }
}

function focusPlayerEpisodes() {
  const episode = document.querySelector('.series-episode-card.active') ||
                  document.querySelector('.series-episode-card') ||
                  document.querySelector('.episode-pill.active') ||
                  document.querySelector('.episode-pill');
  if (episode) {
    setFocusTo(episode);
    playTvFocusSound();
    return;
  }
  // Если блок свернут - разворачиваем его
  const collapseBtn = document.getElementById('series-collapse-btn');
  if (collapseBtn) {
    collapseBtn.click();
    setTimeout(() => {
      const ep = document.querySelector('.series-episode-card');
      if (ep) setFocusTo(ep);
    }, 200);
  }
}

function switchAdjacentPlayerEpisode(direction) {
  const episodes = Array.from(document.querySelectorAll('.series-episode-card, .episode-pill'));
  if (episodes.length === 0) return;

  const activeIndex = episodes.findIndex(ep => ep.classList.contains('active') || ep.classList.contains('current'));
  let newIndex = activeIndex >= 0 ? activeIndex + direction : 0;
  if (newIndex < 0) newIndex = 0;
  if (newIndex >= episodes.length) newIndex = episodes.length - 1;

  episodes[newIndex].click();
  invalidateFocusableCache();
  setFocusTo(episodes[newIndex]);
  playTvSelectSound();
}

function switchAdjacentProfileTab(direction) {
  const tabs = Array.from(document.querySelectorAll('.profile-tab-link'));
  if (tabs.length === 0) return;

  const activeIndex = tabs.findIndex(t => t.classList.contains('active'));
  let newIndex = activeIndex >= 0 ? activeIndex + direction : 0;
  if (newIndex < 0) newIndex = tabs.length - 1;
  if (newIndex >= tabs.length) newIndex = 0;

  tabs[newIndex].click();
  invalidateFocusableCache();
  setFocusTo(tabs[newIndex]);
  playTvSelectSound();
}

// ==========================================
// 5. ЦИКЛ ОПРОСА ГЕЙМПАДА
// ==========================================
function hasConnectedGamepad() {
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) return true;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return false;
}

function stopGamepadPolling() {
  if (gamepadLoopId) {
    cancelAnimationFrame(gamepadLoopId);
    gamepadLoopId = null;
  }
}

function startGamepadPolling() {
  if (!isTvModeActive || !hasConnectedGamepad()) {
    stopGamepadPolling();
    return;
  }
  if (gamepadLoopId) return;

  function poll() {
    if (!isTvModeActive) {
      gamepadLoopId = null;
      return;
    }
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    let connectedPad = null;
    for (let i = 0; i < gamepads.length; i++) {
      const gp = gamepads[i];
      if (gp && gp.connected) {
        connectedPad = gp;
        break;
      }
    }
    if (!connectedPad) {
      gamepadLoopId = null;
      return;
    }
    handleGamepadInput(connectedPad);
    gamepadLoopId = requestAnimationFrame(poll);
  }

  gamepadLoopId = requestAnimationFrame(poll);
}

function handleGamepadInput(gp) {
  if (!isTvModeActive) {
    const anyPressed = gp.buttons.some(b => b?.pressed || (b?.value || 0) > 0.5);
    if (anyPressed) {
      setInputMode('gamepad');
      toggleTvMode(true, true);
    }
    return;
  }
  const now = Date.now();
  const deadzone = 0.45;

  const canTrigger = (btnIndex, cooldownMs = 220, adaptiveHold = false) => {
    const last = lastButtonPressTimes[btnIndex] || 0;
    let effCooldown = cooldownMs;
    if (adaptiveHold) {
      const holdStart = buttonHoldStartTimes[btnIndex] || now;
      if (!buttonHoldStartTimes[btnIndex]) buttonHoldStartTimes[btnIndex] = now;
      const heldMs = now - holdStart;
      if (heldMs > 900) effCooldown = 85;
      else if (heldMs > 420) effCooldown = 140;
    }
    if (now - last > effCooldown) {
      lastButtonPressTimes[btnIndex] = now;
      return true;
    }
    return false;
  };
  const resetHold = (btnIndex) => {
    delete buttonHoldStartTimes[btnIndex];
  };

  // Support standard D-Pad, Left Stick AND non-standard Android HID POV Hat axes (6/7/9)
  const hatX = (typeof gp.axes[6] === 'number' && Math.abs(gp.axes[6]) > deadzone) ? gp.axes[6] : 0;
  const hatY = (typeof gp.axes[7] === 'number' && Math.abs(gp.axes[7]) > deadzone) ? gp.axes[7] : 0;
  const up = Boolean(gp.buttons[12]?.pressed || gp.axes[1] < -deadzone || hatY < -deadzone);
  const down = Boolean(gp.buttons[13]?.pressed || gp.axes[1] > deadzone || hatY > deadzone);
  const left = Boolean(gp.buttons[14]?.pressed || gp.axes[0] < -deadzone || hatX < -deadzone);
  const right = Boolean(gp.buttons[15]?.pressed || gp.axes[0] > deadzone || hatX > deadzone);
  const rx = Math.abs(gp.axes[2] || 0) > deadzone ? (gp.axes[2] || 0) : 0;
  const ry = Math.abs(gp.axes[3] || 0) > deadzone ? (gp.axes[3] || 0) : 0;
  const ltPressed = Boolean(gp.buttons[6]?.pressed || (gp.buttons[6]?.value || 0) > 0.35);
  const rtPressed = Boolean(gp.buttons[7]?.pressed || (gp.buttons[7]?.value || 0) > 0.35);

  if (!up) resetHold('dpad_up');
  if (!down) resetHold('dpad_down');
  if (!left) resetHold('dpad_left');
  if (!right) resetHold('dpad_right');

  if (up || down || left || right || rx !== 0 || ry !== 0 || ltPressed || rtPressed || gp.buttons.some(b => b?.pressed)) {
    setInputMode('gamepad');
    pokeTvHud();
  }

  // Right analog stick smooth scroll (active modal or window) or player volume
  if (ry !== 0 && canTrigger('rstick_y', 65)) {
    const topOv = getTopmostOpenOverlay();
    const isCinemaTop = Boolean((document.body.classList.contains('cinema-open') || document.getElementById('cinema-modal')?.classList.contains('is-open')) && (!topOv || topOv.id === 'cinema-modal'));
    if (isCinemaTop && isElementOnDirectVideo(currentFocusedElement)) {
      handlePlayerTvVolume(ry < 0 ? 0.08 : -0.08);
    } else if (topOv) {
      const scrollEl = getModalScrollableContainer(topOv, currentFocusedElement);
      if (scrollEl) scrollEl.scrollTop += Math.round(ry * 95);
    } else {
      window.scrollBy(0, Math.round(ry * 120));
    }
  }

  // Voice Assistant trigger from Gamepad ANYWHERE: L3 (10) or Select (8) when Start isn't held
  if (gp.buttons[10]?.pressed && canTrigger('voice_l3', 450)) {
    triggerVoiceFromTvControl();
    playTvSelectSound();
    triggerGamepadHaptic(40, 0.3, 0.1);
    return;
  }
  if (gp.buttons[8]?.pressed && !gp.buttons[9]?.pressed && canTrigger('voice_select', 450)) {
    triggerVoiceFromTvControl();
    playTvSelectSound();
    triggerGamepadHaptic(40, 0.3, 0.1);
    return;
  }

  const topOverlay = getTopmostOpenOverlay();
  const isPlayerOpen = Boolean(document.body.classList.contains('cinema-open') || (document.getElementById('cinema-modal') || document.getElementById('cinema-modal-backdrop'))?.classList.contains('is-open'));
  const isCinemaTopmost = isPlayerOpen && (!topOverlay || topOverlay.id === 'cinema-modal');

  // Проверяем, находится ли фокус прямо на видео или контейнере плеера
  const isDirectVideoFocus = isElementOnDirectVideo(currentFocusedElement) || (
    isCinemaTopmost &&
    (!currentFocusedElement || !document.getElementById('cinema-modal')?.contains(currentFocusedElement))
  );

  // 1. Управление в открытом плеере (только если поверх cinema-modal нет другого оверлея)
  if (isCinemaTopmost) {
    // Аппаратные триггеры LT / RT (buttons 6 и 7, включая аналоговый ход) всегда перематывают видео
    if (ltPressed && canTrigger('lt_seek', 300)) {
      handlePlayerTvSeek(-10);
      return;
    }
    if (rtPressed && canTrigger('rt_seek', 300)) {
      handlePlayerTvSeek(10);
      return;
    }

    // Кнопка X (Серии)
    if (gp.buttons[2]?.pressed && canTrigger(2, 350)) {
      focusPlayerEpisodes();
      return;
    }

    // Кнопка Y (Ambilight)
    if (gp.buttons[3]?.pressed && canTrigger(3, 350)) {
      (document.getElementById('studio-tab-ambilight') || document.getElementById('toggle-ambilight-btn'))?.click();
      return;
    }

    // LB / RB: Переключение серий
    if (gp.buttons[4]?.pressed && canTrigger(4, 280)) {
      switchAdjacentPlayerEpisode(-1);
      return;
    }
    if (gp.buttons[5]?.pressed && canTrigger(5, 280)) {
      switchAdjacentPlayerEpisode(1);
      return;
    }

    // Кнопка B: Закрыть плеер
    if (gp.buttons[1]?.pressed && canTrigger(1, 350)) {
      closeActiveModalOrBack();
      return;
    }

    // Если фокус на видео: стрелки управляют перемоткой и переходом к панели плеера
    if (isDirectVideoFocus) {
      if (left && canTrigger('seek_left', 300)) {
        handlePlayerTvSeek(-10);
        return;
      }
      if (right && canTrigger('seek_right', 300)) {
        handlePlayerTvSeek(10);
        return;
      }
      if (up && canTrigger('vol_up', 220)) {
        focusControlAboveVideoOrVolumeUp();
        return;
      }
      if (down && canTrigger('dpad_down', 250)) {
        // Смещение фокуса с видео на видимую ТВ-панель управления плеером
        focusTvPlayerControlBar();
        return;
      }
      // Кнопка A на видео - Плей/Пауза
      if (gp.buttons[0]?.pressed && canTrigger(0, 350)) {
        handlePlayerTvPlayPause();
        return;
      }
    } else {
      // Фокус на органах управления плеера (серии, озвучка, селектор плеера, закладки)
      if (up && canTrigger('dpad_up')) {
        const videoContainer = document.getElementById('cinema-player-container');
        if (videoContainer && isElementOnTvPlayerControlBar(currentFocusedElement) && !hasOpenPlayerDropdownMenu()) {
          const vRect = videoContainer.getBoundingClientRect();
          const cRect = currentFocusedElement.getBoundingClientRect();
          if (cRect.top >= vRect.bottom - 20) {
            setFocusTo(videoContainer);
            playTvFocusSound();
            return;
          }
        }
        moveFocus('up');
      }
      if (down && canTrigger('dpad_down')) moveFocus('down');
      if (left && canTrigger('dpad_left')) moveFocus('left');
      if (right && canTrigger('dpad_right')) moveFocus('right');

      if (gp.buttons[0]?.pressed && canTrigger(0, 300)) {
        pressFocusedElement();
        return;
      }
    }
    return;
  }

  // 2. Управление в окне профиля пользователя (только когда профиль является верхним окном)
  const isProfileOpen = Boolean(topOverlay && topOverlay.id === 'profile-modal');
  if (isProfileOpen) {
    if (gp.buttons[4]?.pressed && canTrigger(4, 250)) {
      switchAdjacentProfileTab(-1);
      return;
    }
    if (gp.buttons[5]?.pressed && canTrigger(5, 250)) {
      switchAdjacentProfileTab(1);
      return;
    }
  }

  // 3. Стандартная пространственная навигация с адаптивным повтором при удержании
  if (up && canTrigger('dpad_up', 220, true)) moveFocus('up');
  if (down && canTrigger('dpad_down', 220, true)) moveFocus('down');
  if (left && canTrigger('dpad_left', 220, true)) moveFocus('left');
  if (right && canTrigger('dpad_right', 220, true)) moveFocus('right');

  // Кнопка A (Клик)
  if (gp.buttons[0]?.pressed && canTrigger(0, 300)) {
    pressFocusedElement();
    triggerGamepadHaptic(35, 0.25, 0.1);
  }

  // Кнопка B (Назад / Закрыть)
  if (gp.buttons[1]?.pressed && canTrigger(1, 300)) {
    closeActiveModalOrBack();
  }

  // Кнопка X (Закладки) - только если нет открытого модального окна
  if (gp.buttons[2]?.pressed && canTrigger(2, 300) && !getTopmostOpenOverlay()) {
    window.switchTab?.('bookmarks');
    playTvSelectSound();
  }

  // Кнопка Y (Голосовой поиск / управление) - работает везде вне плеера (включая диалоги!)
  if (gp.buttons[3]?.pressed && canTrigger(3, 350)) {
    triggerVoiceFromTvControl();
    playTvSelectSound();
    triggerGamepadHaptic(40, 0.3, 0.1);
  }

  // LB (Предыдущая вкладка) - только в каталоге
  if (gp.buttons[4]?.pressed && canTrigger(4, 250) && !getTopmostOpenOverlay()) {
    switchAdjacentTab(-1);
  }

  // RB (Следующая вкладка) - только в каталоге
  if (gp.buttons[5]?.pressed && canTrigger(5, 250) && !getTopmostOpenOverlay()) {
    switchAdjacentTab(1);
  }

  // Start + Select (Кнопки 9 + 8) - Командная палитра или переключение ТВ-режима
  if (gp.buttons[8]?.pressed && gp.buttons[9]?.pressed && canTrigger('start_select', 450)) {
    if (typeof window.StormHyperion?.openCommandPalette === 'function') {
      window.StormHyperion.openCommandPalette();
    } else {
      toggleTvMode();
    }
    playTvSelectSound();
    return;
  }

  // Start (Кнопка 9) - Полноэкранный режим
  if (gp.buttons[9]?.pressed && canTrigger(9, 450)) {
    toggleFullscreen();
  }
}

// ==========================================
// 6. КЛАВИАТУРНАЯ И ДИСТАНЦИОННАЯ НАВИГАЦИЯ (SMART TV ПУЛЬТ)
// ==========================================
function handleSpatialKeyboard(e) {
  pokeTvHud();

  // При нажатии любых клавиш пульта/клавиатуры сбрасываем режим парения аэромышки
  if (document.body.classList.contains('air-mouse-active')) {
    document.body.classList.remove('air-mouse-active');
  }
  if (airMouseTimer) {
    clearTimeout(airMouseTimer);
    airMouseTimer = null;
  }

  const topOverlay = getTopmostOpenOverlay();
  const isPlayerOpen = Boolean(document.body.classList.contains('cinema-open') || (document.getElementById('cinema-modal') || document.getElementById('cinema-modal-backdrop'))?.classList.contains('is-open'));
  const isCinemaTopmost = isPlayerOpen && (!topOverlay || topOverlay.id === 'cinema-modal');
  const isProfileOpen = Boolean(topOverlay && topOverlay.id === 'profile-modal');

  if (e._stormEscHandled) return;

  // Захват Tab строго внутри самого верхнего активного модального окна / оверлея
  if (e.key === 'Tab') {
    const activeOverlay = topOverlay;
    if (activeOverlay) {
      const focusables = getFocusableElements();
      if (focusables.length > 0) {
        e.preventDefault();
        const idx = focusables.indexOf(document.activeElement);
        const nextIdx = e.shiftKey
          ? (idx <= 0 ? focusables.length - 1 : idx - 1)
          : (idx === -1 || idx >= focusables.length - 1 ? 0 : idx + 1);
        if (isTvModeActive) setFocusTo(focusables[nextIdx]);
        else focusables[nextIdx].focus();
      }
      return;
    }
  }

  // Alt+B - переключение ТВ-режима
  if (e.altKey && (e.key === 'b' || e.key === 'B' || e.code === 'KeyB') && !e.defaultPrevented) {
    e.preventDefault();
    toggleTvMode();
    return;
  }

  // Проверяем, находится ли фокус прямо на текстовом поле ввода
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
    // Разрешаем закрытие модального окна по Escape/Back
    const isNativeInputBack = Boolean(e._isNativeAndroidKey) && e.keyCode === 4;
    if (e.key === 'Escape' || isNativeInputBack || e.keyCode === 27) {
      e.target.blur();
      if (typeof window.closeTopmostStormModalOnEscape === 'function' && window.closeTopmostStormModalOnEscape(e)) {
        return;
      }
      if (isTvModeActive) {
        closeActiveModalOrBack();
      }
      return;
    }
    // Нажатие стрелки вниз переводит фокус из поисковой строки в результаты каталога (только в ТВ-режиме)
    const isNativeInputDown = Boolean(e._isNativeAndroidKey) && e.keyCode === 20;
    if (isTvModeActive && (e.key === 'ArrowDown' || isNativeInputDown || e.keyCode === 40)) {
      e.target.blur();
      e.preventDefault();
      moveFocus('down');
      return;
    }
    return;
  }

  // НИКОГДА не перехватываем системные комбинации клавиш браузера/ПК (Ctrl+R, Ctrl+F, Alt+Tab и т.д.)
  if (e.ctrlKey || e.metaKey || e.altKey) {
    return;
  }

  const k = e.key;
  const c = e.keyCode;
  const isNativeAndroidKey = Boolean(e._isNativeAndroidKey);

  // Определение клавиш пульта ТВ / D-Pad (числовые коды Android KeyEvent разрешены СТРОГО для нативного моста!)
  const isDpadOrRemoteKey = [
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Up', 'Down', 'Left', 'Right',
    'Select', 'GoBack', 'Back', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue',
    'ChannelUp', 'ChannelDown', 'MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop',
    'MediaFastForward', 'MediaRewind', 'MediaTrackNext', 'MediaTrackPrevious'
  ].includes(k) || [
    403, 404, 405, 406, 10009, 461
  ].includes(c) || (isNativeAndroidKey && [
    19, 20, 21, 22, 23, 66, 4, 85, 126, 127, 86, 87, 88, 89, 90,
    166, 167, 176, 177, 178, 179, 227, 228
  ].includes(c));

  // Если ТВ-режим не активен - при реальных клавишах пульта автоматически включаем его
  if (!isTvModeActive) {
    const isAndroidAppUa = typeof navigator !== 'undefined' && /StormMultimediaApp/i.test(navigator.userAgent || '');
    const isFormFactorTv = Boolean(document.body.classList.contains('form-factor-tv') || document.body.classList.contains('tv-mode'));
    const isRemoteTrigger = isNativeAndroidKey ||
      ['GoBack', 'Back', 'Select', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'ChannelUp', 'ChannelDown'].includes(k) ||
      [403, 404, 405, 406, 10009, 461].includes(c) ||
      (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Up', 'Down', 'Left', 'Right'].includes(k) && (isAndroidAppUa || isFormFactorTv));
    if (isRemoteTrigger) {
      toggleTvMode(true, true);
    } else {
      if (e.key === 'Escape' || e.keyCode === 27) {
        if (typeof window.closeTopmostStormModalOnEscape === 'function') {
          window.closeTopmostStormModalOnEscape(e);
        }
      }
      return;
    }
  }

  const isDirectVideoFocus = isElementOnDirectVideo(currentFocusedElement) || (
    isCinemaTopmost &&
    (!currentFocusedElement || !document.getElementById('cinema-modal')?.contains(currentFocusedElement))
  );

  // 1. Выделенные аппаратные мультимедийные клавиши ТВ-пультов и громкость
  if (k === 'AudioVolumeUp' || (isNativeAndroidKey && c === 24)) {
    e.preventDefault();
    handlePlayerTvVolume(0.1);
    return;
  }
  if (k === 'AudioVolumeDown' || (isNativeAndroidKey && c === 25)) {
    e.preventDefault();
    handlePlayerTvVolume(-0.1);
    return;
  }
  if (k === 'MediaPlayPause' || k === 'MediaPlay' || k === 'MediaPause' || (isNativeAndroidKey && (c === 85 || c === 179 || c === 126 || c === 127))) {
    e.preventDefault();
    handlePlayerTvPlayPause();
    return;
  }
  if (k === 'MediaFastForward' || k === 'MediaTrackNext' || (isNativeAndroidKey && (c === 228 || c === 176 || c === 90 || c === 87))) {
    e.preventDefault();
    if (isCinemaTopmost) handlePlayerTvSeek(10);
    return;
  }
  if (k === 'MediaRewind' || k === 'MediaTrackPrevious' || (isNativeAndroidKey && (c === 227 || c === 177 || c === 89 || c === 88))) {
    e.preventDefault();
    if (isCinemaTopmost) handlePlayerTvSeek(-10);
    return;
  }

  // 2. Цветные функциональные кнопки пульта Smart TV
  // Красная кнопка (Red, 403): Закладки
  if (k === 'ColorF0Red' || c === 403) {
    e.preventDefault();
    window.switchTab?.('bookmarks');
    playTvSelectSound();
    return;
  }
  // Зеленая кнопка (Green, 404): Шторка фильтров
  if (k === 'ColorF1Green' || c === 404) {
    e.preventDefault();
    const filterTrigger = document.getElementById('mobile-filter-sheet-trigger');
    if (filterTrigger) filterTrigger.click();
    else if (typeof window.toggleFiltersCollapsible === 'function') window.toggleFiltersCollapsible();
    playTvSelectSound();
    return;
  }
  // Желтая кнопка (Yellow, 405): Озвучка / Плеер / Ambilight
  if (k === 'ColorF2Yellow' || c === 405) {
    e.preventDefault();
    if (isCinemaTopmost) {
      (document.getElementById('studio-tab-ambilight') || document.getElementById('toggle-ambilight-btn'))?.click();
    } else {
      const micBtn = document.getElementById('voice-search-btn');
      if (micBtn) micBtn.click();
    }
    playTvSelectSound();
    return;
  }
  // Синяя кнопка (Blue, 406): Поиск
  if (k === 'ColorF3Blue' || c === 406) {
    e.preventDefault();
    document.getElementById('global-search-input')?.focus();
    playTvSelectSound();
    return;
  }

  // 3. Клавиши каналов (ChannelUp / ChannelDown) и PageUp / PageDown
  if (k === 'ChannelUp' || k === 'PageUp' || c === 33 || (isNativeAndroidKey && c === 166)) {
    e.preventDefault();
    if (isProfileOpen) switchAdjacentProfileTab(1);
    else if (isCinemaTopmost) switchAdjacentPlayerEpisode(1);
    else switchAdjacentTab(1);
    return;
  }
  if (k === 'ChannelDown' || k === 'PageDown' || c === 34 || (isNativeAndroidKey && c === 167)) {
    e.preventDefault();
    if (isProfileOpen) switchAdjacentProfileTab(-1);
    else if (isCinemaTopmost) switchAdjacentPlayerEpisode(-1);
    else switchAdjacentTab(-1);
    return;
  }

  // 4. Кнопка меню ТВ-пульта (Menu / ContextMenu / нативный KEYCODE_MENU 82)
  if (k === 'ContextMenu' || k === 'Menu' || c === 93 || (isNativeAndroidKey && (c === 82 || c === 18))) {
    e.preventDefault();
    if (isCinemaTopmost) {
      document.getElementById('player-source-trigger')?.click();
    } else {
      document.getElementById('mobile-filter-sheet-trigger')?.click();
    }
    playTvSelectSound();
    return;
  }

  // 5. Навигационные стрелки пульта и D-Pad (Вверх, Вниз, Влево, Вправо)
  if (k === 'ArrowUp' || k === 'Up' || (isNativeAndroidKey && c === 19) || c === 38) {
    e.preventDefault();
    if (isCinemaTopmost && isDirectVideoFocus) {
      focusControlAboveVideoOrVolumeUp();
    } else if (isCinemaTopmost && isElementOnTvPlayerControlBar(currentFocusedElement) && !hasOpenPlayerDropdownMenu()) {
      const videoContainer = document.getElementById('cinema-player-container') || document.querySelector('.cinema-player-container, .player-video-box');
      const vRect = videoContainer ? videoContainer.getBoundingClientRect() : null;
      const cRect = currentFocusedElement ? currentFocusedElement.getBoundingClientRect() : null;
      if (videoContainer && vRect && cRect && cRect.top >= vRect.bottom - 20) {
        setFocusTo(videoContainer);
        playTvFocusSound();
      } else {
        moveFocus('up');
      }
    } else {
      moveFocus('up');
    }
    return;
  }
  if (k === 'ArrowDown' || k === 'Down' || (isNativeAndroidKey && c === 20) || c === 40) {
    e.preventDefault();
    if (isCinemaTopmost && isDirectVideoFocus) {
      focusTvPlayerControlBar();
    } else if (isCinemaTopmost && !hasOpenPlayerDropdownMenu() && currentFocusedElement && currentFocusedElement.closest('.player-series-quick-bar, #cinema-modal .storm-modal-header')) {
      const videoContainer = document.getElementById('cinema-player-container') || document.querySelector('.cinema-player-container, .player-video-box');
      if (videoContainer && isElementVisibleForTv(videoContainer)) {
        setFocusTo(videoContainer);
        playTvFocusSound();
      } else {
        moveFocus('down');
      }
    } else {
      moveFocus('down');
    }
    return;
  }
  if (k === 'ArrowLeft' || k === 'Left' || (isNativeAndroidKey && c === 21) || c === 37) {
    e.preventDefault();
    if (isCinemaTopmost && isDirectVideoFocus) handlePlayerTvSeek(-10);
    else moveFocus('left');
    return;
  }
  if (k === 'ArrowRight' || k === 'Right' || (isNativeAndroidKey && c === 22) || c === 39) {
    e.preventDefault();
    if (isCinemaTopmost && isDirectVideoFocus) handlePlayerTvSeek(10);
    else moveFocus('right');
    return;
  }

  // 6. Пробел (Пауза в плеере)
  if (k === ' ' || c === 32) {
    if (isCinemaTopmost) {
      e.preventDefault();
      handlePlayerTvPlayPause();
      return;
    }
  }

  // 7. Подтверждение / Клик (Enter, Select, нативные DPAD_CENTER 23 / KEYCODE_ENTER 66)
  if (k === 'Enter' || k === 'Select' || c === 13 || (isNativeAndroidKey && (c === 23 || c === 66))) {
    e.preventDefault();
    if (isCinemaTopmost && isDirectVideoFocus) {
      handlePlayerTvPlayPause();
      return;
    }
    pressFocusedElement();
    return;
  }

  // 8. Назад (Escape, Backspace, GoBack, Back, нативный Android KeyCode 4, Tizen 10009, WebOS 461)
  if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'Back' || c === 27 || c === 8 || (isNativeAndroidKey && c === 4) || c === 10009 || c === 461) {
    e.preventDefault();
    closeActiveModalOrBack();
    return;
  }

  // 9. Полноэкранный режим (Клавиша F)
  if (k === 'f' || k === 'F' || k === 'а' || k === 'А') {
    if (isTvModeActive) {
      e.preventDefault();
      toggleFullscreen();
      return;
    }
  }
}

// ==========================================
// 7. ДВИЖОК ПРОСТРАНСТВЕННОГО ФОКУСА (SPATIAL ENGINE)
// ==========================================
const SCOPED_DROPDOWN_MENUS = [
  { id: 'player-source-menu', itemSelector: '.player-dropdown-item, button:not([disabled])' },
  { id: 'quick-season-menu', itemSelector: '.quick-dropdown-item, button:not([disabled]), [tabindex="0"]' },
  { id: 'quick-episode-menu', itemSelector: '.quick-dropdown-item, button:not([disabled]), [tabindex="0"]' },
  { id: 'quick-voiceover-menu', itemSelector: '.quick-dropdown-item, button:not([disabled]), [tabindex="0"]' },
  { id: 'player-collection-menu', itemSelector: '.storm-dropdown-item, input:not([disabled]), button:not([disabled]), [tabindex="0"]' }
];

const FOCUSABLE_BASE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  '.storm-btn',
  '[role="button"]',
  '[tabindex="0"]',
  '.media-card',
  '.media-compact-row',
  '.media-detailed-card',
  '.media-table-table tbody tr',
  '.view-mode-btn',
  '#tv-quick-view-btn',
  '.storm-uset-layout-card',
  '.series-episode-card',
  '.series-season-tab',
  '.episode-pill',
  '.voiceover-pill',
  '.filter-chip',
  '.cinema-actor-chip',
  '.quick-genre-chip',
  '.profile-tab-link',
  '.profile-avatar-preset-item',
  '.action-sheet-btn',
  '.cal-card',
  '.epg-show-card',
  '.rail-card',
  '.hero-slide',
  '.hero-btn-play',
  '.hero-btn-bookmark',
  '.hero-btn-trailer',
  '.storm-tab-btn',
  '.storm-filters-toggle-btn',
  '.quick-dropdown-trigger',
  '.player-dropdown-trigger',
  '.player-dropdown-item',
  '.player-fallback-btn',
  '#under-player-lift-download-btn',
  '.storm-modal-tool-btn',
  '.storm-modal-fullscreen-btn',
  '.storm-cookie-btn',
  '.storm-cookie-close',
  '.storm-cookie-link',
  '.storm-modal-close',
  '.storm-focusable',
  '.storm-theme-card',
  '.storm-accent-swatch',
  '.storm-icon-pack-tile',
  '.storm-switch',
  '.storm-settings-tab',
  '.form-factor-card',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  'input[type="checkbox"]:not([disabled])',
  'input[type="range"]:not([disabled])',
  'select:not([disabled])',
  'input:not([disabled])'
].join(', ');

const FOCUSABLE_CINEMA_SELECTOR = '.cinema-player-container, .player-video-box, ' + FOCUSABLE_BASE_SELECTOR;

function isFastVisibleFocusable(el) {
  if (!el || el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.offsetParent !== null) return true;
  if (el.closest && el.closest('#stormCookieBanner, .storm-cookie-banner, .storm-modal-backdrop, .storm-exit-modal-backdrop, .storm-dialog-backdrop, .storm-cmdk-backdrop, .storm-ctx-menu, #storm-voice-live-hud')) {
    return el.getClientRects().length > 0;
  }
  return false;
}

function getFocusableElements() {
  const activeModal = getTopmostOpenOverlay();
  const root = activeModal || document;
  const cacheTtl = getFocusableCacheTtlMs();

  // Если открыто выпадающее меню выбора плеера, сезона, серии, озвучки или коллекций - ограничиваем фокус его элементами
  for (let i = 0; i < SCOPED_DROPDOWN_MENUS.length; i++) {
    const menuDef = SCOPED_DROPDOWN_MENUS[i];
    const menuEl = document.getElementById(menuDef.id);
    if (menuEl && (!activeModal || activeModal.contains(menuEl)) && isFastVisibleFocusable(menuEl)) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (focusableCache.items && focusableCache.scope === menuEl && (now - focusableCache.ts) < cacheTtl) {
        return focusableCache.items;
      }
      const menuItems = Array.from(menuEl.querySelectorAll(menuDef.itemSelector)).filter(isFastVisibleFocusable);
      if (menuItems.length > 0) {
        focusableCache = { scope: menuEl, items: menuItems, ts: now };
        return menuItems;
      }
    }
  }

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (focusableCache.items && focusableCache.scope === root && (now - focusableCache.ts) < cacheTtl) {
    return focusableCache.items;
  }

  const isCinemaModalOpen = Boolean(activeModal && activeModal.id === 'cinema-modal');
  const selector = isCinemaModalOpen ? FOCUSABLE_CINEMA_SELECTOR : FOCUSABLE_BASE_SELECTOR;
  const rawNodes = root.querySelectorAll(selector);
  const result = [];

  for (let i = 0; i < rawNodes.length; i++) {
    const el = rawNodes[i];
    if (!isFastVisibleFocusable(el)) continue;
    if (el.classList.contains('media-card-menu-btn')) continue;
    if (el.classList.contains('inplayer-ctrl-btn') && el.closest('.storm-inplayer-overlay:not(.controls-visible)')) continue;
    if (el.classList.contains('player-video-box')) {
      const parentContainer = el.closest('.cinema-player-container');
      if (parentContainer && isFastVisibleFocusable(parentContainer)) continue;
    }
    result.push(el);
  }

  focusableCache = { scope: root, items: result, ts: now };
  return result;
}

function moveFocus(direction) {
  const focusables = getFocusableElements();
  if (focusables.length === 0) return;

  const topOverlay = getTopmostOpenOverlay();

  if (!currentFocusedElement || !document.body.contains(currentFocusedElement) || (topOverlay && !topOverlay.contains(currentFocusedElement))) {
    if (lastAirMouseElement && document.body.contains(lastAirMouseElement) && isFastVisibleFocusable(lastAirMouseElement) && (!topOverlay || topOverlay.contains(lastAirMouseElement))) {
      setFocusTo(lastAirMouseElement);
      playTvFocusSound();
      return;
    }
    if (topOverlay) focusInitialElementInContainer(topOverlay);
    else focusInitialElement();
    return;
  }

  let bestCandidate = null;
  let bestDistance = Infinity;
  let currentRect = null;
  let currCenter = 0;
  let measured = null;

  // 1. Приоритетная последовательная навигация по сетке постеров, вкладкам и каруселям (без замеров геометрии)
  if (direction === 'left' || direction === 'right') {
    const parentRail = currentFocusedElement.closest('#media-render-container.view-grid, #media-render-container.view-compact-grid, .view-modes-group, .rail-carousel, .storm-tabs-inner, .bookmarks-subnav-container, .series-seasons-tabs, .player-series-quick-bar, .storm-quick-genres-container, .inplayer-season-chips-bar, .profile-tab-links, .cinema-cast-scroll');
    if (parentRail) {
      const railItems = focusables.filter(el => parentRail.contains(el));
      const currIdx = railItems.indexOf(currentFocusedElement);
      if (currIdx !== -1) {
        const nextIdx = direction === 'right' ? currIdx + 1 : currIdx - 1;
        if (nextIdx >= 0 && nextIdx < railItems.length) {
          bestCandidate = railItems[nextIdx];
        }
      }
    }
  } else if (direction === 'up' || direction === 'down') {
    const parentList = currentFocusedElement.closest('#media-render-container.view-compact-list, #media-render-container.view-detailed-list, #media-render-container.view-table tbody');
    if (parentList) {
      const listRows = Array.from(parentList.querySelectorAll('.media-compact-row, .media-detailed-card, tr')).filter(isFastVisibleFocusable);
      const currRow = currentFocusedElement.closest('.media-compact-row, .media-detailed-card, tr');
      const currIdx = currRow ? listRows.indexOf(currRow) : -1;
      if (currIdx !== -1) {
        const nextIdx = direction === 'down' ? currIdx + 1 : currIdx - 1;
        if (nextIdx >= 0 && nextIdx < listRows.length) {
          bestCandidate = listRows[nextIdx];
        }
      }
    }
  }

  // Однократный пакетный замер getBoundingClientRect() (P0-1101: 0 вызовов getBoundingClientRect внутри filter/sort)
  if (!bestCandidate) {
    currentRect = currentFocusedElement.getBoundingClientRect();
    currCenter = currentRect.left + currentRect.width / 2;
    measured = new Array(focusables.length);
    for (let i = 0; i < focusables.length; i++) {
      const el = focusables[i];
      measured[i] = {
        el,
        rect: el === currentFocusedElement ? currentRect : el.getBoundingClientRect()
      };
    }

    // 2. Геометрический поиск кандидатов для перемещения фокуса
    for (let i = 0; i < measured.length; i++) {
      const item = measured[i];
      if (item.el === currentFocusedElement) continue;
      const rect = item.rect;

      let isMatch = false;
      let dist = Infinity;

      if (direction === 'up' && rect.bottom <= currentRect.top + 10) {
        isMatch = true;
        dist = Math.hypot(currentRect.left - rect.left, (currentRect.top - rect.bottom) * 2);
      } else if (direction === 'down' && rect.top >= currentRect.bottom - 10) {
        isMatch = true;
        dist = Math.hypot(currentRect.left - rect.left, (rect.top - currentRect.bottom) * 2);
      } else if (direction === 'left' && rect.right <= currentRect.left + 10) {
        isMatch = true;
        dist = Math.hypot((currentRect.top - rect.top) * 2, currentRect.left - rect.right);
      } else if (direction === 'right' && rect.left >= currentRect.right - 10) {
        isMatch = true;
        dist = Math.hypot((currentRect.top - rect.top) * 2, rect.left - currentRect.right);
      }

      if (isMatch && dist < bestDistance) {
        bestDistance = dist;
        bestCandidate = item.el;
      }
    }
  }

  // 2.5. Гарантированный последовательный цикл по всем 4 направлениям внутри любого модального окна / диалога
  if (!bestCandidate && topOverlay && focusables.length > 1) {
    const currIdx = focusables.indexOf(currentFocusedElement);
    if (currIdx !== -1) {
      const stepForward = (direction === 'right' || direction === 'down');
      const nextIdx = stepForward
        ? (currIdx + 1) % focusables.length
        : (currIdx - 1 + focusables.length) % focusables.length;
      bestCandidate = focusables[nextIdx];
    } else {
      bestCandidate = focusables[0];
    }
  }

  // 3. Умный переход между зонами экрана (Шапка/Тулбар/Подменю закладок <-> Основной контент) или скролл активного модального окна
  if (!bestCandidate && direction === 'down' && measured && currentRect) {
    const scrollBehavior = getTvScrollBehavior();
    if (topOverlay) {
      const modalScrollEl = getModalScrollableContainer(topOverlay, currentFocusedElement);
      const modalBelow = measured.filter(m => m.el !== currentFocusedElement && topOverlay.contains(m.el) && m.rect.top > currentRect.top + 15);
      if (modalBelow.length > 0) {
        modalBelow.sort((a, b) =>
          Math.hypot(a.rect.left - currentRect.left, a.rect.top - currentRect.top) -
          Math.hypot(b.rect.left - currentRect.left, b.rect.top - currentRect.top)
        );
        bestCandidate = modalBelow[0].el;
      } else if (modalScrollEl) {
        modalScrollEl.scrollBy({ top: 240, behavior: scrollBehavior });
      }
    } else {
      const mainArea = document.querySelector('.storm-main-container') || document.getElementById('media-render-container');
      const isTopArea = currentFocusedElement.closest('.storm-navbar, .storm-sticky-header-container, .storm-header, .storm-tabs-bar, .storm-toolbar, .storm-filters-collapsible, .storm-quick-genres-container, .bookmarks-subnav-container, #bookmarks-subnav-container');

      const bSubnav = document.getElementById('bookmarks-subnav-container');
      const isInsideSubnav = currentFocusedElement.closest('.bookmarks-subnav-container, #bookmarks-subnav-container');
      if (!isInsideSubnav && bSubnav && bSubnav.style.display !== 'none' && bSubnav.offsetHeight > 0) {
        const subnavChips = measured.filter(m => bSubnav.contains(m.el));
        if (subnavChips.length > 0) {
          const activeChip = subnavChips.find(c => c.el.classList.contains('active')) || subnavChips[0];
          bestCandidate = activeChip.el;
        }
      }

      if (!bestCandidate && mainArea && isTopArea) {
        const candidates = measured.filter(m => mainArea.contains(m.el));
        if (candidates.length > 0) {
          let minTop = Infinity;
          for (let i = 0; i < candidates.length; i++) {
            if (candidates[i].rect.top < minTop) minTop = candidates[i].rect.top;
          }
          const topRowCandidates = candidates.filter(c => c.rect.top <= minTop + 60);
          topRowCandidates.sort((a, b) => {
            const aCenter = a.rect.left + a.rect.width / 2;
            const bCenter = b.rect.left + b.rect.width / 2;
            return Math.abs(aCenter - currCenter) - Math.abs(bCenter - currCenter);
          });
          bestCandidate = topRowCandidates[0].el;
          if (typeof window.toggleFiltersCollapsible === 'function' && document.body.classList.contains('tv-mode')) {
            window.toggleFiltersCollapsible(true);
          }
        }
      } else if (mainArea && mainArea.contains(currentFocusedElement)) {
        const belowCandidates = measured.filter(m => m.el !== currentFocusedElement && mainArea.contains(m.el) && m.rect.top > currentRect.top + 15);
        if (belowCandidates.length > 0) {
          belowCandidates.sort((a, b) =>
            Math.hypot(a.rect.left - currentRect.left, a.rect.top - currentRect.top) -
            Math.hypot(b.rect.left - currentRect.left, b.rect.top - currentRect.top)
          );
          bestCandidate = belowCandidates[0].el;
        } else {
          window.scrollBy({ top: 320, behavior: scrollBehavior });
        }
      }
    }
  }

  if (!bestCandidate && direction === 'up' && measured && currentRect) {
    const scrollBehavior = getTvScrollBehavior();
    const mainArea = document.querySelector('.storm-main-container') || document.getElementById('media-render-container');
    if (topOverlay) {
      const modalScrollEl = getModalScrollableContainer(topOverlay, currentFocusedElement);
      const modalAbove = measured.filter(m => m.el !== currentFocusedElement && topOverlay.contains(m.el) && m.rect.bottom < currentRect.bottom - 15);
      if (modalAbove.length > 0) {
        modalAbove.sort((a, b) =>
          Math.hypot(a.rect.left - currentRect.left, currentRect.bottom - a.rect.bottom) -
          Math.hypot(b.rect.left - currentRect.left, currentRect.bottom - b.rect.bottom)
        );
        bestCandidate = modalAbove[0].el;
      } else if (modalScrollEl) {
        modalScrollEl.scrollBy({ top: -240, behavior: scrollBehavior });
      }
    } else if (mainArea && mainArea.contains(currentFocusedElement)) {
      const aboveCandidates = measured.filter(m => m.el !== currentFocusedElement && mainArea.contains(m.el) && m.rect.bottom < currentRect.bottom - 15);
      if (aboveCandidates.length > 0) {
        aboveCandidates.sort((a, b) =>
          Math.hypot(a.rect.left - currentRect.left, currentRect.bottom - a.rect.bottom) -
          Math.hypot(b.rect.left - currentRect.left, currentRect.bottom - b.rect.bottom)
        );
        bestCandidate = aboveCandidates[0].el;
      } else {
        const bSubnav = document.getElementById('bookmarks-subnav-container');
        if (bSubnav && bSubnav.style.display !== 'none' && bSubnav.offsetHeight > 0) {
          const subnavChips = measured.filter(m => bSubnav.contains(m.el));
          if (subnavChips.length > 0) {
            subnavChips.sort((a, b) => {
              const aCenter = a.rect.left + a.rect.width / 2;
              const bCenter = b.rect.left + b.rect.width / 2;
              return Math.abs(aCenter - currCenter) - Math.abs(bCenter - currCenter);
            });
            bestCandidate = subnavChips[0].el;
          }
        }

        if (!bestCandidate) {
          const topArea = document.querySelector('.storm-toolbar') || document.querySelector('.storm-tabs-bar') || document.querySelector('.storm-navbar');
          if (topArea) {
            const candidates = measured.filter(m => topArea.contains(m.el));
            if (candidates.length > 0) {
              candidates.sort((a, b) => {
                const aCenter = a.rect.left + a.rect.width / 2;
                const bCenter = b.rect.left + b.rect.width / 2;
                return Math.abs(aCenter - currCenter) - Math.abs(bCenter - currCenter);
              });
              bestCandidate = candidates[0].el;
            }
          }
        }
      }
    }
  }

  if (bestCandidate) {
    setFocusTo(bestCandidate);
    playTvFocusSound();
  }
}

function setFocusTo(element) {
  if (!element) return;

  // READ PHASE: считываем все необходимые rect ДО мутации .tv-focused и вызова focus() (P0-1101)
  const scrollBehavior = getTvScrollBehavior();
  const eRect = element.getBoundingClientRect();

  const railContainer = element.closest('.rail-carousel, .storm-tabs-inner, .bookmarks-subnav-container, .series-seasons-tabs, .player-series-quick-bar, .inplayer-season-chips-bar, .profile-tab-links, .cinema-cast-scroll, .storm-quick-genres-container');
  let railScrollLeftTarget = null;
  if (railContainer) {
    const pRect = railContainer.getBoundingClientRect();
    railScrollLeftTarget = Math.max(0, railContainer.scrollLeft + (eRect.left - pRect.left) - (pRect.width / 2) + (eRect.width / 2));
  }

  const topOverlay = getTopmostOpenOverlay();
  let modalBody = null;
  let modalDeltaY = 0;
  let shouldScrollWindowTop = false;
  let windowDeltaY = 0;

  if (topOverlay && topOverlay.contains(element)) {
    modalBody = getModalScrollableContainer(topOverlay, element);
    if (modalBody) {
      const mbRect = modalBody.getBoundingClientRect();
      const d = (eRect.top + eRect.height / 2) - (mbRect.top + mbRect.height / 2);
      if (Math.abs(d) > 16) modalDeltaY = d;
    }
  } else {
    const isTopHeader = Boolean(element.closest('.storm-sticky-header-container, .storm-navbar, .storm-tabs-bar, .storm-toolbar, #bookmarks-subnav-container'));
    if (isTopHeader) {
      shouldScrollWindowTop = true;
    } else {
      const cardRect = eRect;
      const stickyHeader = document.querySelector('.storm-sticky-header-container');
      const headerH = stickyHeader ? stickyHeader.getBoundingClientRect().height : 110;
      const vh = window.innerHeight;
      const hudEl = document.getElementById('storm-tv-hud-bar');
      const hudReserve = vh <= 640
        ? Math.max(62, hudEl ? Math.ceil(hudEl.getBoundingClientRect().height) + 10 : 62)
        : 100;
      const safeTop = headerH + 8;
      const safeBottom = vh - hudReserve;
      const availableBand = Math.max(80, safeBottom - safeTop);

      let deltaY = 0;
      if (vh <= 640) {
        if (cardRect.height >= availableBand) {
          deltaY = cardRect.top - safeTop;
        } else {
          const desiredTop = safeTop + (availableBand - cardRect.height) / 2;
          const clampedTop = Math.max(safeTop, Math.min(safeBottom - cardRect.height, desiredTop));
          deltaY = cardRect.top - clampedTop;
        }
      } else {
        const railOrCard = element.closest('.storm-media-rail, .hero-showcase-container, .media-detailed-card') || element;
        const rRect = railOrCard === element ? cardRect : railOrCard.getBoundingClientRect();
        const targetCenterY = safeTop + (availableBand / 2);
        const currentCenterY = rRect.top + (rRect.height / 2);
        deltaY = currentCenterY - targetCenterY;
        const projectedBottom = cardRect.bottom - deltaY;
        if (projectedBottom > safeBottom) {
          deltaY += (projectedBottom - safeBottom);
        }
        if (cardRect.top - deltaY < safeTop) {
          deltaY = cardRect.top - safeTop;
        }
      }
      if (Math.abs(deltaY) > 6) {
        windowDeltaY = deltaY;
      }
    }
  }

  // WRITE PHASE: мутируем .tv-focused, вызываем focus({ preventScroll: true }) и скроллим
  if (currentFocusedElement && currentFocusedElement !== element) {
    currentFocusedElement.classList.remove('tv-focused');
  }
  currentFocusedElement = element;
  element.classList.add('tv-focused');
  if (!element.getAttribute('tabindex') && !['BUTTON', 'SELECT', 'INPUT', 'A'].includes(element.tagName)) {
    element.setAttribute('tabindex', '0');
  }
  try {
    element.focus({ preventScroll: true });
  } catch (_) {
    element.focus();
  }

  if (railContainer && railScrollLeftTarget !== null) {
    railContainer.scrollTo({ left: railScrollLeftTarget, behavior: scrollBehavior });
  }
  if (modalBody && modalDeltaY !== 0) {
    modalBody.scrollBy({ top: modalDeltaY, behavior: scrollBehavior });
  } else if (shouldScrollWindowTop) {
    window.scrollTo({ top: 0, behavior: scrollBehavior });
  } else if (windowDeltaY !== 0) {
    window.scrollBy({ top: windowDeltaY, behavior: scrollBehavior });
  }
}

function focusInitialElement() {
  const openModal = getTopmostOpenOverlay();
  if (openModal) {
    focusInitialElementInContainer(openModal);
    return;
  }
  const firstCard = document.querySelector('#media-render-container .media-card');
  if (firstCard && firstCard.offsetParent !== null) {
    setFocusTo(firstCard);
    return;
  }
  const activeTab = document.querySelector('.storm-tab-btn.active');
  if (activeTab && activeTab.offsetParent !== null) {
    setFocusTo(activeTab);
    return;
  }
  const focusables = getFocusableElements();
  if (focusables.length > 0) {
    setFocusTo(focusables[0]);
  }
}

function clearFocusRing() {
  if (currentFocusedElement) {
    currentFocusedElement.classList.remove('tv-focused');
    currentFocusedElement = null;
  }
}

function pressFocusedElement() {
  if (currentFocusedElement) {
    playTvSelectSound();
    invalidateFocusableCache();
    currentFocusedElement.click();
  }
}

function closeActiveModalOrBack() {
  playTvBackSound();
  invalidateFocusableCache();

  const cookieBanner = document.getElementById('stormCookieBanner');
  if (cookieBanner && !cookieBanner.hidden && cookieBanner.style.display !== 'none') {
    const cbClose = cookieBanner.querySelector('.storm-cookie-close');
    if (cbClose) {
      cbClose.click();
    } else if (window.StormCookieConsent && typeof window.StormCookieConsent.dismissEssential === 'function') {
      window.StormCookieConsent.dismissEssential();
    } else {
      cookieBanner.hidden = true;
      cookieBanner.style.display = 'none';
    }
    return;
  }

  const topOverlay = getTopmostOpenOverlay();
  if (topOverlay) {
    if (topOverlay.classList && topOverlay.classList.contains('storm-ctx-menu')) {
      if (window.StormContextMenu && typeof window.StormContextMenu.close === 'function') {
        window.StormContextMenu.close();
      } else {
        topOverlay.hidden = true;
      }
      return;
    }
    if (topOverlay.id === 'storm-voice-live-hud') {
      if (window.StormVoiceControl && typeof window.StormVoiceControl.stop === 'function') {
        window.StormVoiceControl.stop();
      } else {
        const hudClose = topOverlay.querySelector('#storm-voice-hud-close');
        if (hudClose) hudClose.click();
        else topOverlay.style.display = 'none';
      }
      return;
    }
    if (topOverlay.classList && topOverlay.classList.contains('storm-dialog-backdrop')) {
      const dlgCancel = topOverlay.querySelector('[data-cancel], .st-btn:not(.st-btn-primary), .storm-btn-secondary, button');
      if (dlgCancel) dlgCancel.click();
      else if (window.StormModalStack && typeof window.StormModalStack.popTop === 'function') window.StormModalStack.popTop();
      else topOverlay.remove();
      return;
    }
    if (topOverlay.classList && topOverlay.classList.contains('storm-cmdk-backdrop')) {
      if (window.StormCommandPalette && typeof window.StormCommandPalette.close === 'function') {
        window.StormCommandPalette.close();
      } else {
        topOverlay.classList.remove('is-open');
        topOverlay.classList.remove('open');
      }
      return;
    }
    if (topOverlay.id === 'stormCookieBanner') {
      const cbClose = topOverlay.querySelector('.storm-cookie-close');
      if (cbClose) cbClose.click();
      else if (window.StormCookieConsent && typeof window.StormCookieConsent.dismissEssential === 'function') window.StormCookieConsent.dismissEssential();
      return;
    }
    if (topOverlay.id === 'player-studio-modal-backdrop') {
      topOverlay.style.display = 'none';
      return;
    }
    if (topOverlay.id === 'lift-download-modal') {
      topOverlay.style.display = 'none';
      return;
    }
    if (topOverlay.id === 'hypCmdOverlay' || topOverlay.id === 'hypHotkeysOverlay') {
      topOverlay.classList.remove('open');
      return;
    }
    if (topOverlay.id === 'cinema-modal') {
      if (typeof window.closePlayerModal === 'function') {
        window.closePlayerModal();
        return;
      }
    }
    const closeBtn = topOverlay.querySelector('.storm-modal-close, #filter-sheet-close-btn, .hyp-close-btn, [data-close]');
    if (closeBtn) {
      closeBtn.click();
      return;
    }
    topOverlay.classList.remove('is-open');
    topOverlay.classList.remove('open');
    if (!document.querySelector('.storm-modal-backdrop.is-open')) {
      document.body.classList.remove('modal-open');
    }
    return;
  }

  // Используем единый обработчик навигации назад приложения
  if (typeof window.handleStormBackNavigation === 'function') {
    const handled = window.handleStormBackNavigation();
    if (handled) return;
  }

  window.history.back();
}

function switchAdjacentTab(direction) {
  const tabs = Array.from(document.querySelectorAll('.storm-tab-btn'));
  const activeIndex = tabs.findIndex(t => t.classList.contains('active'));
  if (activeIndex === -1) return;

  let newIndex = activeIndex + direction;
  if (newIndex < 0) newIndex = tabs.length - 1;
  if (newIndex >= tabs.length) newIndex = 0;

  playTvFocusSound();
  invalidateFocusableCache();
  tabs[newIndex].click();
  setFocusTo(tabs[newIndex]);
}

function handleIframeForwardedKey(rawKey, rawKeyCode, handledLocally = false) {
  const modal = document.getElementById('cinema-modal');
  const isCinemaOpen = Boolean(
    document.body.classList.contains('cinema-open') ||
    (modal && modal.classList.contains('is-open'))
  );
  if (!isCinemaOpen) return false;

  const k = String(rawKey || '');
  const c = Number(rawKeyCode) || 0;

  pokeTvHud();

  if (k === 'Escape' || k === 'Back' || k === 'GoBack' || k === 'Backspace' || c === 4 || c === 8 || c === 27 || c === 461 || c === 10009) {
    closeActiveModalOrBack();
    return true;
  }
  if (k === 'ArrowDown' || k === 'Down' || c === 20 || c === 40) {
    if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
      try { document.activeElement.blur(); } catch (_) { /* storm-monolith handled */ void _; }
    }
    focusTvPlayerControlBar();
    return true;
  }
  if (k === 'ArrowUp' || k === 'Up' || c === 19 || c === 38) {
    if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
      try { document.activeElement.blur(); } catch (_) { /* storm-monolith handled */ void _; }
    }
    focusControlAboveVideoOrVolumeUp();
    return true;
  }
  if (k === 'ArrowLeft' || k === 'Left' || c === 21 || c === 37 || k === 'MediaRewind' || c === 89 || c === 227) {
    handlePlayerTvSeek(-10);
    return true;
  }
  if (k === 'ArrowRight' || k === 'Right' || c === 22 || c === 39 || k === 'MediaFastForward' || c === 90 || c === 228) {
    handlePlayerTvSeek(10);
    return true;
  }
  if (k === 'Enter' || k === 'Select' || k === ' ' || k === 'MediaPlayPause' || k === 'MediaPlay' || k === 'MediaPause' || c === 13 || c === 23 || c === 32 || c === 66 || c === 85 || c === 126 || c === 127 || c === 179) {
    if (handledLocally) {
      return true;
    }
    handlePlayerTvPlayPause();
    return true;
  }
  if (k === 'AudioVolumeUp' || c === 24) {
    handlePlayerTvVolume(0.1);
    return true;
  }
  if (k === 'AudioVolumeDown' || c === 25) {
    handlePlayerTvVolume(-0.1);
    return true;
  }
  return false;
}

const ANDROID_KEYCODE_TO_KEY = {
  4: 'Escape',
  19: 'ArrowUp',
  20: 'ArrowDown',
  21: 'ArrowLeft',
  22: 'ArrowRight',
  23: 'Enter',
  24: 'AudioVolumeUp',
  25: 'AudioVolumeDown',
  66: 'Enter',
  82: 'ContextMenu',
  85: 'MediaPlayPause',
  87: 'MediaTrackNext',
  88: 'MediaTrackPrevious',
  89: 'MediaRewind',
  90: 'MediaFastForward',
  126: 'MediaPlay',
  127: 'MediaPause',
  160: 'Enter',
  165: 'Info',
  166: 'ChannelUp',
  167: 'ChannelDown',
  183: 'ColorF0Red',
  184: 'ColorF1Green',
  185: 'ColorF2Yellow',
  186: 'ColorF3Blue',
  227: 'MediaRewind',
  228: 'MediaFastForward'
};

function handleNativeTvKeyBridge(keyCode, explicitKey = '') {
  const c = Number(keyCode) || 0;
  const k = explicitKey || ANDROID_KEYCODE_TO_KEY[c] || '';
  if (!k && !c) return false;

  setInputMode('dpad');
  const isDpadNav = [19, 20, 21, 22, 23, 66, 160].includes(c);
  if (isDpadNav && !isTvModeActive && document.body.classList.contains('tv-mode')) {
    isTvModeActive = true;
  } else if (isDpadNav && !isTvModeActive) {
    toggleTvMode(true, true);
  }

  const cinemaModal = document.getElementById('cinema-modal');
  const isCinemaOpen = Boolean(cinemaModal && cinemaModal.classList.contains('is-open'));
  if (isCinemaOpen && document.activeElement && document.activeElement.tagName === 'IFRAME') {
    const videoContainer = document.getElementById('cinema-player-container');
    if (videoContainer) {
      currentFocusedElement = videoContainer;
    }
  }

  let prevented = false;
  const syntheticEvent = {
    key: k,
    keyCode: c,
    code: k,
    _isNativeAndroidKey: true,
    target: (document.activeElement && document.activeElement.tagName !== 'IFRAME') ? document.activeElement : document.body,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    defaultPrevented: false,
    preventDefault() { prevented = true; this.defaultPrevented = true; },
    stopPropagation() {}
  };
  handleSpatialKeyboard(syntheticEvent);
  return prevented;
}

function handleNativeGamepadEventBridge(keyCode, pressed = true) {
  if (!pressed) return false;
  const now = Date.now();
  if (now - lastNativeGamepadEventMs < 65) return false;
  lastNativeGamepadEventMs = now;
  setInputMode('gamepad');
  if (!isTvModeActive) toggleTvMode(true, true);
  pokeTvHud();

  const kc = Number(keyCode) || 0;
  const topOverlay = getTopmostOpenOverlay();
  const isCinemaTop = Boolean((document.body.classList.contains('cinema-open') || document.getElementById('cinema-modal')?.classList.contains('is-open')) && (!topOverlay || topOverlay.id === 'cinema-modal'));

  // Android KeyEvent.KEYCODE_BUTTON_*
  if (kc === 96) { pressFocusedElement(); return true; } // BUTTON_A
  if (kc === 97) { closeActiveModalOrBack(); return true; } // BUTTON_B
  if (kc === 99) { // BUTTON_X
    if (isCinemaTop) focusPlayerEpisodes();
    else if (!topOverlay) window.switchTab?.('bookmarks');
    playTvSelectSound();
    return true;
  }
  if (kc === 100) { // BUTTON_Y
    if (isCinemaTop) (document.getElementById('studio-tab-ambilight') || document.getElementById('toggle-ambilight-btn'))?.click();
    else triggerVoiceFromTvControl();
    playTvSelectSound();
    return true;
  }
  if (kc === 102) { // BUTTON_L1
    if (isCinemaTop) switchAdjacentPlayerEpisode(-1);
    else if (topOverlay?.id === 'profile-modal') switchAdjacentProfileTab(-1);
    else if (!topOverlay) switchAdjacentTab(-1);
    return true;
  }
  if (kc === 103) { // BUTTON_R1
    if (isCinemaTop) switchAdjacentPlayerEpisode(1);
    else if (topOverlay?.id === 'profile-modal') switchAdjacentProfileTab(1);
    else if (!topOverlay) switchAdjacentTab(1);
    return true;
  }
  if (kc === 104 && isCinemaTop) { handlePlayerTvSeek(-10); return true; } // BUTTON_L2
  if (kc === 105 && isCinemaTop) { handlePlayerTvSeek(10); return true; } // BUTTON_R2
  if (kc === 106 || kc === 109) { triggerVoiceFromTvControl(); playTvSelectSound(); return true; } // L3 / SELECT -> Voice
  if (kc === 108) { toggleFullscreen(); return true; } // START
  return false;
}

function handleNativeGamepadAxisBridge(lx = 0, ly = 0, rx = 0, ry = 0, lt = 0, rt = 0) {
  setInputMode('gamepad');
  if (!isTvModeActive) toggleTvMode(true, true);
  pokeTvHud();
  const dz = 0.45;
  const topOverlay = getTopmostOpenOverlay();
  const isCinemaTop = Boolean((document.body.classList.contains('cinema-open') || document.getElementById('cinema-modal')?.classList.contains('is-open')) && (!topOverlay || topOverlay.id === 'cinema-modal'));

  if (lt > 0.35 && isCinemaTop) { handlePlayerTvSeek(-10); return true; }
  if (rt > 0.35 && isCinemaTop) { handlePlayerTvSeek(10); return true; }
  if (ly < -dz) { moveFocus('up'); return true; }
  if (ly > dz) { moveFocus('down'); return true; }
  if (lx < -dz) { moveFocus('left'); return true; }
  if (lx > dz) { moveFocus('right'); return true; }
  if (Math.abs(ry) > dz) {
    if (isCinemaTop && isElementOnDirectVideo(currentFocusedElement)) {
      handlePlayerTvVolume(ry < 0 ? 0.08 : -0.08);
    } else if (topOverlay) {
      const sc = getModalScrollableContainer(topOverlay, currentFocusedElement);
      if (sc) sc.scrollTop += Math.round(ry * 95);
    } else {
      window.scrollBy(0, Math.round(ry * 120));
    }
    return true;
  }
  return false;
}

if (typeof window !== 'undefined') {
  if (!window._stormIframeKeyBridgeAttached) {
    window._stormIframeKeyBridgeAttached = true;
    window.addEventListener('message', (event) => {
      let data = event?.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (_) { return; }
      }
      if (!data || data.type !== 'STORM_IFRAME_KEY') return;
      handleIframeForwardedKey(data.key, data.keyCode, Boolean(data.handledLocally));
    });
  }
  window.__stormHandleNativeTvKey = handleNativeTvKeyBridge;
  window.__stormHandleNativeGamepadEvent = handleNativeGamepadEventBridge;
  window.__stormHandleNativeGamepadAxis = handleNativeGamepadAxisBridge;
  window.__stormTvActions = {
    moveFocus,
    pressFocusedElement,
    closeActiveModalOrBack,
    getTopmostOpenOverlay,
    focusInitialElement,
    toggleFullscreen,
    handlePlayerTvPlayPause,
    handlePlayerTvSeek,
    handlePlayerTvVolume,
    switchAdjacentPlayerEpisode,
    switchAdjacentTab,
    getInputMode: () => activeInputMode
  };
  window.toggleTvMode = toggleTvMode;
  window.stormFocusFirstCatalogCard = () => {
    const firstCard = document.querySelector('#media-render-container .media-card');
    if (firstCard && firstCard.offsetParent !== null) setFocusTo(firstCard);
  };
  window.updateTvHudContext = updateTvHudContext;
  window.pokeTvHud = pokeTvHud;
  window.invalidateStormTvFocusableCache = invalidateFocusableCache;
}
