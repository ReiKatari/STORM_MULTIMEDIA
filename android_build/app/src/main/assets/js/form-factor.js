/* ==========================================================================
   STORM MULTIMEDIA - АДАПТИВНЫЙ ТРИУМВИРАТ ИНТЕРФЕЙСОВ
   (ADAPTIVE FORM FACTOR ENGINE: DESKTOP, MOBILE TOUCH, 10-FOOT TV)
   ========================================================================== */

import { showToast } from './auth.js?v=2.1.9';
import { t } from './i18n.js?v=2.1.9';
import { stormIcon } from './storm-icons.js?v=2.1.9';

let currentProfile = 'auto'; // 'auto', 'desktop', 'mobile', 'tv'
let activeEffectiveProfile = 'desktop';
let _gamepadTvModPromise = null;
let _gamepadTvLoaded = false;
let _cachedNativeBridgeState = null;

function loadGamepadTvModule() {
  if (!_gamepadTvModPromise) {
    _gamepadTvModPromise = import('./gamepad-tv.js?v=2.1.9').then(mod => {
      _gamepadTvLoaded = true;
      return mod;
    });
  }
  return _gamepadTvModPromise;
}

export function getCachedDeviceProfile() {
  return getCachedNativeBridgeState().profile;
}

function getCachedNativeBridgeState() {
  if (_cachedNativeBridgeState !== null) return _cachedNativeBridgeState;
  const state = {
    hasBridge: false,
    isTv: null,
    isLowRam: null,
    is32BitOnly: null,
    is64Bit: null,
    profile: null,
    perfTier: null
  };
  try {
    if (typeof window !== 'undefined') {
      const bridge = window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid || null;
      if (bridge) {
        state.hasBridge = true;
        if (typeof bridge.getDeviceProfile === 'function') {
          const rawProfile = bridge.getDeviceProfile();
          const parsedProfile = typeof rawProfile === 'string' ? JSON.parse(rawProfile) : rawProfile;
          if (parsedProfile && typeof parsedProfile === 'object') {
            state.profile = parsedProfile;
            if (parsedProfile.isTv !== undefined) state.isTv = Boolean(parsedProfile.isTv);
            if (parsedProfile.isLowRam !== undefined) state.isLowRam = Boolean(parsedProfile.isLowRam);
            if (parsedProfile.is32BitOnly !== undefined) state.is32BitOnly = Boolean(parsedProfile.is32BitOnly);
            if (parsedProfile.is64Bit !== undefined) state.is64Bit = Boolean(parsedProfile.is64Bit);
            if (typeof parsedProfile.perfTier === 'string') {
              const tier = parsedProfile.perfTier.toLowerCase().trim();
              if (tier === 'low' || tier === 'mid' || tier === 'high') {
                state.perfTier = tier;
              }
            }
          }
        }
        if (state.isTv === null && typeof bridge.isTvDevice === 'function') {
          state.isTv = Boolean(bridge.isTvDevice());
        }
        if (state.isLowRam === null && typeof bridge.isLowRamDevice === 'function') {
          state.isLowRam = Boolean(bridge.isLowRamDevice());
        }
        if (state.is32BitOnly === null && typeof bridge.is32BitDevice === 'function') {
          state.is32BitOnly = Boolean(bridge.is32BitDevice());
        }
        if (state.is64Bit === null && typeof bridge.is64BitDevice === 'function') {
          state.is64Bit = Boolean(bridge.is64BitDevice());
        } else if (state.is64Bit === null && state.is32BitOnly !== null) {
          state.is64Bit = !state.is32BitOnly;
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  _cachedNativeBridgeState = state;
  return _cachedNativeBridgeState;
}

function getExplicitLowPowerPref() {
  try {
    const v = localStorage.getItem('storm_hyp_low_power');
    if (v === '1') return true;
    if (v === '0') return false;
  } catch (_) { /* storm-monolith handled */ void _; }
  return null;
}

export function detectNativeDeviceType() {
  // 0. Приоритет нативного Android TV / Kickpi KP1 моста (однократный кэшированный JNI вызов)
  const nativeState = getCachedNativeBridgeState();
  if (nativeState.isTv === true) {
    return 'tv';
  }

  const ua = (navigator.userAgent || '').toLowerCase();

  // 1. Безусловные сигнатуры Smart TV, Android TV, TV-приставок (AOSP, 32/64-bit, старых и новых), Tizen, WebOS, FireTV
  const isTvUa = /androidtv|android[-_ ]?tv|smart[-_]?tv|googletv|appletv|tizen|web0s|webos|netcast|viera|roku|firetv|fire[-_]tv|\baft[a-z0-9]+\b|pov_tv|hbbtv|mibox|mi[-_ ]?box|chromecast|bravia|leanback|kickpi|kp1|rk3229|rk3318|rk3328|rk3528|rk3566|rk3588|h313|h616|h618|x96|h96|tx3|tx6|tx9|t95|mxq|ugoos|beelink|mecool|homatics|sberbox|s905|s905y4|s912|s922/i.test(ua);
  if (isTvUa) return 'tv';

  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const shortSide = Math.min(window.innerWidth || 0, window.innerHeight || 0);
  const isLandscapeMobile = isTouch && (window.innerHeight <= 500 && window.innerWidth <= 960);

  // Приоритетная защита для ПК: Windows, macOS, Desktop Linux (кроме touch landscape мобильной эмуляции)
  const isDesktopOs = /windows nt|macintosh|x11;\s*linux\s*x86_64/i.test(ua) && !isTvUa;
  if (isDesktopOs && !isLandscapeMobile) {
    return 'desktop';
  }

  // 2. Android-приставка или Smart TV без сенсорного экрана (Android + maxTouchPoints === 0)
  const isAndroidTvBox = /android/i.test(ua) && (navigator.maxTouchPoints === 0 || !('ontouchstart' in window));
  if (isAndroidTvBox) return 'tv';

  // 3. Мобильные устройства в портретной и альбомной ориентации (включая 844x390 landscape)
  const isPhoneOrTablet = isTouch && (shortSide <= 768 || window.innerWidth <= 768 || isLandscapeMobile);
  if (isPhoneOrTablet) return 'mobile';

  return 'desktop';
}

function resolvePerfTier(nativeState, effectiveProfile) {
  if (nativeState.is32BitOnly === true || nativeState.isLowRam === true) return 'low';
  if (nativeState.perfTier) return nativeState.perfTier;
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  if (/armeabi|armv7|android [4-8]\./i.test(ua)) return 'low';
  const memGb = typeof navigator !== 'undefined' && Number(navigator.deviceMemory) > 0 ? Number(navigator.deviceMemory) : 0;
  const cores = typeof navigator !== 'undefined' && Number(navigator.hardwareConcurrency) > 0 ? Number(navigator.hardwareConcurrency) : 0;
  if ((memGb > 0 && memGb <= 2) || ((nativeState.isTv === true || effectiveProfile === 'tv') && cores > 0 && cores <= 4 && memGb > 0 && memGb <= 3)) {
    return 'low';
  }
  if ((memGb > 0 && memGb <= 4) || (cores > 0 && cores <= 4)) {
    return 'mid';
  }
  return 'high';
}

function applyLowRamTvDocumentFlags(effectiveProfile) {
  const nativeState = getCachedNativeBridgeState();
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const is32BitArch = nativeState.is32BitOnly === true || (nativeState.is32BitOnly === null && /armeabi|armv7/i.test(ua));
  const nativeIsLowRam = nativeState.isLowRam === true;
  const memLow = typeof navigator !== 'undefined' && Boolean(navigator.deviceMemory && navigator.deviceMemory <= 2);
  const perfTier = resolvePerfTier(nativeState, effectiveProfile);
  // 64-bit mid/high TV boxes keep smooth rendering; only true low-tier / 32-bit / low-RAM devices get aggressive strip-down
  const autoLowPower = Boolean(perfTier === 'low' || is32BitArch || nativeIsLowRam || memLow);
  const explicitEcoPref = getExplicitLowPowerPref();

  if (document.documentElement) {
    document.documentElement.dataset.perfTier = perfTier;
    document.documentElement.dataset.arch = is32BitArch ? '32bit' : '64bit';
    const shouldSetLowPower = explicitEcoPref !== null ? explicitEcoPref : autoLowPower;
    if (shouldSetLowPower) {
      document.documentElement.dataset.lowPowerPref = 'true';
    } else if (document.documentElement.dataset.lowPowerPref === 'true') {
      delete document.documentElement.dataset.lowPowerPref;
    }
  }
  if (document.body) {
    document.body.classList.toggle('storm-low-ram-tv', autoLowPower);
    document.body.classList.toggle('storm-tv-32bit', Boolean(is32BitArch));
  }
}

export function getCurrentEffectiveProfile() {
  return activeEffectiveProfile;
}

export function setFormFactorProfile(profile, showNotification = true) {
  currentProfile = profile;
  localStorage.setItem('storm_form_factor', profile);

  if (profile === 'auto') {
    activeEffectiveProfile = detectNativeDeviceType();
  } else {
    activeEffectiveProfile = profile;
  }

  applyEffectiveProfile(activeEffectiveProfile, showNotification);
}

function applyEffectiveProfile(effective, notify = false) {
  const normalized = (effective === 'mobile' || effective === 'tv') ? effective : 'desktop';
  document.body.classList.remove('form-factor-desktop', 'form-factor-mobile', 'form-factor-tv');
  document.body.classList.add(`form-factor-${normalized}`);
  applyLowRamTvDocumentFlags(normalized);

  // Ленивая загрузка gamepad-tv.js строго при включении ТВ-режима (P1-1108)
  const silent = !notify;
  if (normalized === 'tv') {
    loadGamepadTvModule()
      .then(mod => {
        if (typeof mod?.toggleTvMode === 'function') {
          mod.toggleTvMode(true, silent);
        }
      })
      .catch(() => {});
  } else {
    document.body.classList.remove('tv-mode');
    localStorage.setItem('storm_tv_mode', 'false');
    if (_gamepadTvLoaded && _gamepadTvModPromise) {
      _gamepadTvModPromise
        .then(mod => {
          if (typeof mod?.toggleTvMode === 'function') {
            mod.toggleTvMode(false, silent);
          }
        })
        .catch(() => {});
    } else if (typeof window !== 'undefined' && typeof window.toggleTvMode === 'function') {
      window.toggleTvMode(false, silent);
    }
  }

  // Обновляем бейджи и кнопки в интерфейсе
  updateSwitcherButtonUI(normalized);

  if (notify) {
    const labels = {
      desktop: t('ff_desktop_toast'),
      mobile: t('ff_mobile_toast'),
      tv: t('ff_tv_toast')
    };
    showToast(labels[normalized] || t('ff_updated_toast'), 'info');
  }
}

function updateSwitcherButtonUI(effective) {
  const btn = document.getElementById('form-factor-switcher-btn');
  const iconEl = document.getElementById('form-factor-icon');
  const labelEl = document.getElementById('form-factor-label');

  const iconNames = { desktop: 'monitor', mobile: 'smartphone', tv: 'tv' };
  const labels = {
    desktop: t('ff_label_desktop'),
    mobile: t('ff_label_mobile'),
    tv: t('ff_label_tv')
  };

  if (iconEl) iconEl.innerHTML = stormIcon(iconNames[effective] || 'monitor', 15);
  if (labelEl) labelEl.textContent = labels[effective] || labels.desktop;
  if (btn) btn.title = `${t('ff_title_prefix')}: ${labels[effective] || labels.desktop}`;

  const tvBtn = document.getElementById('toggle-tv-mode-btn');
  if (tvBtn && effective !== 'tv') {
    tvBtn.classList.remove('active');
  }
}

export function openFormFactorModal() {
  let modal = document.getElementById('form-factor-modal');
  const buildModalMarkup = () => `
      <div class="storm-modal form-factor-dialog">
        <div class="storm-modal-header form-factor-fullscreen-header">
          <div style="display:flex;align-items:center;gap:12px;">
            <span class="storm-inline-ico" style="display:inline-flex;align-items:center;">${stormIcon('sliders', 24)}</span>
            <div>
              <h3 style="margin:0;font-size:20px;font-weight:800;color:var(--text-primary);">${t('ff_modal_title')}</h3>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">${t('ff_modal_sub')}</div>
            </div>
          </div>
          <button type="button" class="storm-modal-close" id="form-factor-close-btn" aria-label="${t('ff_modal_close')}">${stormIcon('close', 16)}</button>
        </div>
        <div class="storm-modal-body form-factor-fullscreen-body">
          <p style="font-size:14px;color:var(--text-secondary);margin:0 0 6px 0;line-height:1.5;text-align:center;">
            ${t('ff_modal_prompt')}
          </p>

          <div class="form-factor-options-grid">
            <div class="form-factor-card" data-profile="desktop">
              <div class="form-factor-card-icon">${stormIcon('monitor', 32)}</div>
              <div class="form-factor-card-title">${t('ff_card_desktop_title')}</div>
              <div class="form-factor-card-desc">${t('ff_card_desktop_desc')}</div>
            </div>

            <div class="form-factor-card" data-profile="mobile">
              <div class="form-factor-card-icon">${stormIcon('smartphone', 32)}</div>
              <div class="form-factor-card-title">${t('ff_card_mobile_title')}</div>
              <div class="form-factor-card-desc">${t('ff_card_mobile_desc')}</div>
            </div>

            <div class="form-factor-card" data-profile="tv">
              <div class="form-factor-card-icon">${stormIcon('tv', 32)}</div>
              <div class="form-factor-card-title">${t('ff_card_tv_title')}</div>
              <div class="form-factor-card-desc">${t('ff_card_tv_desc')}</div>
            </div>

            <div class="form-factor-card" data-profile="auto">
              <div class="form-factor-card-icon">${stormIcon('bolt', 32)}</div>
              <div class="form-factor-card-title">${t('ff_card_auto_title')}</div>
              <div class="form-factor-card-desc">${t('ff_card_auto_desc')}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  const wireModalHandlers = (targetModal) => {
    const closeFF = () => {
      if (typeof window !== 'undefined' && typeof window.unregisterEscapeHandler === 'function') {
        window.unregisterEscapeHandler('form-factor-modal');
      }
      targetModal.classList.remove('is-open');
      if (!document.querySelector('.storm-modal-backdrop.is-open')) document.body.classList.remove('modal-open');
    };
    targetModal.querySelector('#form-factor-close-btn')?.addEventListener('click', closeFF);
    targetModal.querySelectorAll('.form-factor-card').forEach(card => {
      card.addEventListener('click', () => {
        const p = card.dataset.profile;
        localStorage.setItem('storm_form_factor_user_explicit', 'true');
        setFormFactorProfile(p, true);
        closeFF();
      });
    });
  };
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop form-factor-fullscreen-backdrop';
    modal.id = 'form-factor-modal';
    modal.innerHTML = buildModalMarkup();
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        if (typeof window !== 'undefined' && typeof window.unregisterEscapeHandler === 'function') {
          window.unregisterEscapeHandler('form-factor-modal');
        }
        modal.classList.remove('is-open');
        if (!document.querySelector('.storm-modal-backdrop.is-open')) document.body.classList.remove('modal-open');
      }
    });
    wireModalHandlers(modal);
  } else {
    modal.innerHTML = buildModalMarkup();
    wireModalHandlers(modal);
  }

  // Подсветка активной карточки
  modal.querySelectorAll('.form-factor-card').forEach(card => {
    const isAct = card.dataset.profile === currentProfile;
    card.classList.toggle('active', isAct);
    card.classList.toggle('is-active', isAct);
  });
  modal.classList.add('is-open');
  document.body.classList.add('modal-open');
  if (typeof window !== 'undefined' && typeof window.registerEscapeHandler === 'function') {
    window.registerEscapeHandler('form-factor-modal', () => {
      if (!modal.classList.contains('is-open')) return false;
      modal.classList.remove('is-open');
      if (!document.querySelector('.storm-modal-backdrop.is-open')) document.body.classList.remove('modal-open');
      return true;
    });
  }
}

export function initFormFactorEngine() {
  const native = detectNativeDeviceType();
  const saved = localStorage.getItem('storm_form_factor') || 'auto';
  const isExplicitUserChoice = localStorage.getItem('storm_form_factor_user_explicit') === 'true';
  const nativeBridgeIsTv = getCachedNativeBridgeState().isTv === true;

  // На Android TV / Kickpi KP1 всегда включаем профиль 'tv', даже если в localStorage остался устаревший 'desktop'/'mobile'
  if (nativeBridgeIsTv || (native === 'tv' && !isExplicitUserChoice)) {
    currentProfile = 'tv';
    activeEffectiveProfile = 'tv';
    localStorage.setItem('storm_form_factor', 'tv');
    localStorage.setItem('storm_tv_mode', 'true');
  } else if (native === 'desktop' && !isExplicitUserChoice && (saved === 'tv' || localStorage.getItem('storm_tv_mode') === 'true')) {
    // Если на ПК был сохранен ошибочный профиль 'tv' или storm_tv_mode без явного выбора пользователем - сбрасываем на desktop
    currentProfile = 'desktop';
    activeEffectiveProfile = 'desktop';
    localStorage.setItem('storm_form_factor', 'desktop');
    localStorage.removeItem('storm_tv_mode');
  } else if (saved === 'auto') {
    currentProfile = 'auto';
    activeEffectiveProfile = native;
  } else {
    currentProfile = saved;
    activeEffectiveProfile = saved;
  }

  applyEffectiveProfile(activeEffectiveProfile, false);

  // Слушатель кнопки переключения
  const btn = document.getElementById('form-factor-switcher-btn');
  if (btn) {
    btn.onclick = (e) => {
      e.stopPropagation();
      openFormFactorModal();
    };
  }

  if (typeof window !== 'undefined') {
    window.openFormFactorModal = openFormFactorModal;
  }

  const drawerFactorBtn = document.getElementById('drawer-form-factor-btn');
  if (drawerFactorBtn) {
    drawerFactorBtn.onclick = () => {
      if (typeof window.closeMobileDrawer === 'function') {
        window.closeMobileDrawer();
      } else {
        const backdrop = document.getElementById('mobile-drawer-backdrop');
        if (backdrop) backdrop.classList.remove('is-open');
        document.body.classList.remove('drawer-open');
      }
      document.getElementById('storm-unified-settings-modal')?.classList.remove('is-open');
      if (!document.querySelector('.storm-modal-backdrop.is-open')) {
        document.body.classList.remove('modal-open');
      }
      openFormFactorModal();
    };
  }

  // Горячие клавиши для режима Desktop
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

    // Горячая клавиша '/' - быстрый фокус строки поиска
    if (e.key === '/' && activeEffectiveProfile === 'desktop') {
      e.preventDefault();
      const searchInput = document.getElementById('global-search-input');
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    }

    // Горячая клавиша 'F' - полноэкранный режим
    if ((e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (document.body.classList.contains('cinema-open') || activeEffectiveProfile === 'desktop') {
        e.preventDefault();
        try {
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
          } else {
            document.exitFullscreen().catch(() => {});
          }
        } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
      }
    }
  });

  // Автоматическая реакция на изменение ориентации или размера окна в режиме 'auto'
  window.addEventListener('resize', () => {
    if (currentProfile === 'auto') {
      const newEffective = detectNativeDeviceType();
      if (newEffective !== activeEffectiveProfile) {
        activeEffectiveProfile = newEffective;
        applyEffectiveProfile(newEffective, false);
      }
    }
  }, { passive: true });

  // Уведомляем нативный Android TV мост о фокусе текстовых полей, чтобы D-Pad не перехватывал ввод клавиатуры
  if (typeof window !== 'undefined' && !window._stormTextFocusBridgeBound) {
    window._stormTextFocusBridgeBound = true;
    const isEditableTarget = (el) => {
      if (!el || el.nodeType !== 1) return false;
      if (el.isContentEditable) return true;
      const tag = (el.tagName || '').toUpperCase();
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const type = String(el.type || 'text').toLowerCase();
        return ['text', 'search', 'password', 'email', 'url', 'number', 'tel'].includes(type);
      }
      return false;
    };
    const notifyNativeInputFocus = (focused) => {
      try {
        const br = window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid || null;
        if (br && typeof br.setTextInputFocused === 'function') {
          br.setTextInputFocused(Boolean(focused));
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    };
    document.addEventListener('focusin', (ev) => {
      if (isEditableTarget(ev.target)) notifyNativeInputFocus(true);
    }, true);
    document.addEventListener('focusout', () => {
      setTimeout(() => {
        notifyNativeInputFocus(isEditableTarget(document.activeElement));
      }, 20);
    }, true);
  }
}
