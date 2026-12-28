/* ==========================================================================
   STORM MULTIMEDIA - АДАПТИВНЫЙ ТРИУМВИРАТ ИНТЕРФЕЙСОВ
   (ADAPTIVE FORM FACTOR ENGINE: DESKTOP, MOBILE TOUCH, 10-FOOT TV)
   ========================================================================== */

import { toggleTvMode } from './gamepad-tv.js?v=1.9.3';
import { showToast } from './auth.js?v=1.9.3';

let currentProfile = 'auto'; // 'auto', 'desktop', 'mobile', 'tv'
let activeEffectiveProfile = 'desktop';

export function detectNativeDeviceType() {
  // 0. Приоритет нативного Android TV / Kickpi KP1 моста (работает даже при подключенной аэромышке)
  try {
    if (typeof window !== 'undefined') {
      if (typeof window.StormAndroidBridge?.isTvDevice === 'function' && window.StormAndroidBridge.isTvDevice()) {
        return 'tv';
      }
      if (typeof window.StormNativeApp?.isTvDevice === 'function' && window.StormNativeApp.isTvDevice()) {
        return 'tv';
      }
      const bridge = window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid;
      if (bridge && typeof bridge.getDeviceProfile === 'function') {
        const rawProfile = bridge.getDeviceProfile();
        const parsedProfile = typeof rawProfile === 'string' ? JSON.parse(rawProfile) : rawProfile;
        if (parsedProfile && parsedProfile.isTv === true) {
          return 'tv';
        }
      }
    }
  } catch (_) {}

  const ua = (navigator.userAgent || '').toLowerCase();
  
  // Приоритетная защита для ПК: Windows, macOS, Desktop Linux
  const isDesktopOs = /windows nt|macintosh|x11;\s*linux\s*x86_64/i.test(ua) && !/smart[-_]?tv|googletv|tizen|web0s|webos|netcast/i.test(ua);
  if (isDesktopOs) {
    return 'desktop';
  }

  // 1. Сигнатуры Smart TV, Android TV, TV-приставок, Tizen, WebOS, FireTV, Apple TV, консолей
  const isTvUa = /smart[-_]?tv|googletv|appletv|android[-_ ]?tv|tizen|web0s|webos|netcast|viera|roku|firetv|fire[-_]tv|\baft[a-z0-9]+\b|pov_tv|hbbtv|mibox|mi[-_ ]?box|chromecast|bravia|leanback|kickpi|kp1|s905y4/i.test(ua);
  
  // 2. Android-приставка или Smart TV без сенсорного экрана (Android + maxTouchPoints === 0)
  const isAndroidTvBox = /android/i.test(ua) && (navigator.maxTouchPoints === 0 || !('ontouchstart' in window));
  
  // 3. Широкоэкранные ТВ-устройства (1080p, 4K) при наличии ТВ-маркеров
  const isTvScreen = (window.innerWidth >= 1280 || window.screen?.width >= 1280) && (isTvUa || isAndroidTvBox);

  if (isTvUa || isAndroidTvBox || isTvScreen) return 'tv';

  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const shortSide = Math.min(window.innerWidth || 0, window.innerHeight || 0);
  const isPhoneOrTablet = isTouch && (shortSide <= 768 || window.innerWidth <= 768);
  if (isPhoneOrTablet) return 'mobile';

  return 'desktop';
}

function applyLowRamTvDocumentFlags(effectiveProfile) {
  let nativeIsTv = false;
  let nativeIsLowRam = false;
  try {
    if (typeof window !== 'undefined') {
      const bridge = window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid;
      if (typeof window.StormAndroidBridge?.isTvDevice === 'function') {
        nativeIsTv = Boolean(window.StormAndroidBridge.isTvDevice());
      } else if (typeof window.StormNativeApp?.isTvDevice === 'function') {
        nativeIsTv = Boolean(window.StormNativeApp.isTvDevice());
      }
      if (typeof window.StormAndroidBridge?.isLowRamDevice === 'function') {
        nativeIsLowRam = Boolean(window.StormAndroidBridge.isLowRamDevice());
      } else if (typeof window.StormNativeApp?.isLowRamDevice === 'function') {
        nativeIsLowRam = Boolean(window.StormNativeApp.isLowRamDevice());
      }
      if ((!nativeIsTv || !nativeIsLowRam) && bridge && typeof bridge.getDeviceProfile === 'function') {
        const raw = bridge.getDeviceProfile();
        const prof = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (prof) {
          if (prof.isTv) nativeIsTv = true;
          if (prof.isLowRam) nativeIsLowRam = true;
        }
      }
    }
  } catch (_) {}

  const memLow = typeof navigator !== 'undefined' && Boolean(navigator.deviceMemory && navigator.deviceMemory <= 2);
  const enableLowPowerTv = Boolean(nativeIsLowRam || nativeIsTv || memLow || effectiveProfile === 'tv');

  if (document.documentElement) {
    if (enableLowPowerTv) {
      document.documentElement.dataset.lowPowerPref = 'true';
    } else if (document.documentElement.dataset.lowPowerPref === 'true') {
      delete document.documentElement.dataset.lowPowerPref;
    }
  }
  if (document.body) {
    document.body.classList.toggle('storm-low-ram-tv', enableLowPowerTv);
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

  // Синхронизируем состояние ТВ-режима (10-foot Leanback) без лишних уведомлений при инициализации
  const silent = !notify;
  toggleTvMode(normalized === 'tv', silent);

  // Обновляем бейджи и кнопки в интерфейсе
  updateSwitcherButtonUI(normalized);

  if (notify) {
    const labels = {
      desktop: '🖥️ Активирован режим ПК (Высокая плотность и горячие клавиши)',
      mobile: '📱 Активирован режим Смартфона (Сенсорный интерфейс и шторки)',
      tv: '📺 Активирован режим Smart TV (10-Foot Leanback и пространственный фокус)'
    };
    showToast(labels[normalized] || 'Режим интерфейса обновлен', 'info');
  }
}

function updateSwitcherButtonUI(effective) {
  const btn = document.getElementById('form-factor-switcher-btn');
  const iconEl = document.getElementById('form-factor-icon');
  const labelEl = document.getElementById('form-factor-label');

  const icons = { desktop: '🖥️', mobile: '📱', tv: '📺' };
  const labels = { desktop: 'ПК', mobile: 'Мобильный', tv: 'ТВ-режим' };

  if (iconEl) iconEl.textContent = icons[effective] || '🖥️';
  if (labelEl) labelEl.textContent = labels[effective] || 'ПК';
  if (btn) btn.title = `Текущий профиль: ${labels[effective]} (нажмите для смены)`;

  const tvBtn = document.getElementById('toggle-tv-mode-btn');
  if (tvBtn && effective !== 'tv') {
    tvBtn.classList.remove('active');
  }
}

export function openFormFactorModal() {
  let modal = document.getElementById('form-factor-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'storm-modal-backdrop form-factor-fullscreen-backdrop';
    modal.id = 'form-factor-modal';
    modal.innerHTML = `
      <div class="storm-modal form-factor-dialog">
        <div class="storm-modal-header form-factor-fullscreen-header">
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="font-size:26px;">📐</span>
            <div>
              <h3 style="margin:0;font-size:20px;font-weight:800;color:var(--text-primary);">Режим отображения интерфейса</h3>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Адаптивный триумвират интерфейсов STORM MULTIMEDIA</div>
            </div>
          </div>
          <button type="button" class="storm-modal-close" id="form-factor-close-btn" aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ico-rose, #fb7185)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18" stroke="var(--ico-orange, #fb923c)"/></svg></button>
        </div>
        <div class="storm-modal-body form-factor-fullscreen-body">
          <p style="font-size:14px;color:var(--text-secondary);margin:0 0 6px 0;line-height:1.5;text-align:center;">
            Выберите оптимизацию интерфейса под ваше устройство или включите автоматическое определение:
          </p>

          <div class="form-factor-options-grid">
            <div class="form-factor-card" data-profile="desktop">
              <div class="form-factor-card-icon">🖥️</div>
              <div class="form-factor-card-title">ПК (Desktop)</div>
              <div class="form-factor-card-desc">Высокая плотность сетки, предпросмотр при наведении, мультиоконность, горячие клавиши <b>/</b> и <b>F</b>.</div>
            </div>

            <div class="form-factor-card" data-profile="mobile">
              <div class="form-factor-card-icon">📱</div>
              <div class="form-factor-card-title">Мобильный (Touch)</div>
              <div class="form-factor-card-desc">Нижняя панель навигации, сенсорные жесты в плеере, крупные кнопки действий, тактильная отдача.</div>
            </div>

            <div class="form-factor-card" data-profile="tv">
              <div class="form-factor-card-icon">📺</div>
              <div class="form-factor-card-title">Smart TV (Leanback)</div>
              <div class="form-factor-card-desc">Крупный 10-foot шрифт, неоновое кольцо пространственного фокуса D-Pad, увеличение карточек scale(1.08).</div>
            </div>

            <div class="form-factor-card" data-profile="auto">
              <div class="form-factor-card-icon">⚡</div>
              <div class="form-factor-card-title">Автоматический режим</div>
              <div class="form-factor-card-desc">Автоподстройка под разрешение экрана, сенсорный ввод и платформу в реальном времени.</div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeFF = () => {
      modal.classList.remove('is-open');
      if (!document.querySelector('.storm-modal-backdrop.is-open')) document.body.classList.remove('modal-open');
    };
    modal.querySelector('#form-factor-close-btn')?.addEventListener('click', closeFF);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeFF(); });

    modal.querySelectorAll('.form-factor-card').forEach(card => {
      card.addEventListener('click', () => {
        const p = card.dataset.profile;
        localStorage.setItem('storm_form_factor_user_explicit', 'true');
        setFormFactorProfile(p, true);
        closeFF();
      });
    });
  }

  // Подсветка активной карточки
  modal.querySelectorAll('.form-factor-card').forEach(card => {
    const isAct = card.dataset.profile === currentProfile;
    card.classList.toggle('active', isAct);
  });

  modal.classList.add('is-open');
}

export function initFormFactorEngine() {
  const native = detectNativeDeviceType();
  const saved = localStorage.getItem('storm_form_factor') || 'auto';
  const isExplicitUserChoice = localStorage.getItem('storm_form_factor_user_explicit') === 'true';

  // Если на ПК был сохранен ошибочный профиль 'tv' без явного выбора пользователем через меню - сбрасываем на desktop
  if (native === 'desktop' && saved === 'tv' && !isExplicitUserChoice) {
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
        } catch {}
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
}
