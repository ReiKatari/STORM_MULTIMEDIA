/* ==========================================================================
   STORM MULTIMEDIA - СИСТЕМА ПРОВЕРКИ И УСТАНОВКИ ОБНОВЛЕНИЙ
   Интеграция с официальными релизами GitHub:
   https://github.com/ReiKatari/STORM_MULTIMEDIA/releases
   ========================================================================== */

import { showToast } from './auth.js?v=2.1.9';
import { stormIcon } from './storm-icons.js?v=2.1.9';

export const CURRENT_APP_VERSION = '2.1.9';
export const STORM_GAMES_WORLD_REPO = 'https://stormgamesworld.ru/programs?repo=STORM_MULTIMEDIA';
export const STORM_GAMES_WORLD_API = 'https://stormgamesworld.ru/api/programs?repo=STORM_MULTIMEDIA';

export function getActiveAppVersion() {
  let ver = CURRENT_APP_VERSION;
  try {
    if (typeof window !== 'undefined' && window.StormAndroidBridge && typeof window.StormAndroidBridge.getAppVersion === 'function') {
      const nativeVer = String(window.StormAndroidBridge.getAppVersion() || '').trim();
      if (nativeVer && compareVersions(nativeVer, ver) > 0) ver = nativeVer;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    const m = typeof navigator !== 'undefined' ? (navigator.userAgent || '').match(/StormMultimediaApp\/(\d+\.\d+\.\d+)/i) : null;
    if (m && m[1] && compareVersions(m[1], ver) > 0) ver = m[1];
  } catch (_) { /* storm-monolith handled */ void _; }
  return ver;
}
const GITHUB_REPO = 'ReiKatari/STORM_MULTIMEDIA';
const CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 час для пассивных проверок

/**
 * Семантическое сравнение версий (1.0.1 vs 1.0.0)
 * Возвращает:
 *  1, если v1 > v2
 * -1, если v1 < v2
 *  0, если v1 == v2
 */
export function compareVersions(v1, v2) {
  const clean = v => String(v || '').replace(/^v/i, '').trim();
  const p1 = clean(v1).split('.').map(n => parseInt(n, 10) || 0);
  const p2 = clean(v2).split('.').map(n => parseInt(n, 10) || 0);
  const maxLen = Math.max(p1.length, p2.length);

  for (let i = 0; i < maxLen; i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

/**
 * Проверка наличия свежего релиза на GitHub
 * @param {boolean} manualTrigger true, если вызов инициирован пользователем вручную
 */
export async function checkForUpdates(manualTrigger = false) {
  const isNative = typeof window !== 'undefined' && (
    /StormMultimediaApp/i.test(navigator.userAgent) ||
    window.location.protocol === 'file:' ||
    Boolean(window.StormNativeApp)
  );

  // В обычном веб-браузере (на ПК или смартфоне) автоматическое модальное окно загрузки Android APK не показывается!
  // Веб-версия обновляется непрерывно через сервер и кэш Service Worker.
  if (!isNative) {
    if (manualTrigger) {
      showToast(`Веб-версия STORM MULTIMEDIA актуальна (${CURRENT_APP_VERSION})`, 'success');
    }
    return null;
  }

  const now = Date.now();
  const lastCheck = parseInt(localStorage.getItem('storm_last_update_check') || '0', 10);

  if (!manualTrigger && (now - lastCheck < CHECK_INTERVAL_MS)) {
    return null;
  }

  if (manualTrigger) {
    showToast('Проверка наличия обновлений на GitHub...', 'info');
  }

  // 1. Первичная проверка через локальный серверный прокси (обходит лимиты и блокировки WebView)
  try {
    const activeVer = getActiveAppVersion();
    const srvRes = await fetch('/api/updates/check?client_version=' + encodeURIComponent(activeVer), { signal: AbortSignal.timeout(5000) });
    if (srvRes.ok) {
      const data = await srvRes.json();
      if (data && data.success && data.latestVersion) {
        localStorage.setItem('storm_last_update_check', String(now));
        const hasNewer = compareVersions(data.latestVersion, activeVer) > 0;
        if (hasNewer) {
          showUpdateModal({
            name: data.releaseName,
            tag_name: data.latestVersion,
            body: data.body,
            html_url: data.htmlUrl,
            assets: (data.assets || []).map(a => ({
              name: a.name,
              size: a.size,
              browser_download_url: a.downloadUrl
            }))
          }, data.latestVersion);
          return data;
        } else if (manualTrigger) {
          showToast(`У вас актуальная версия STORM MULTIMEDIA (${CURRENT_APP_VERSION})`, 'success');
          return null;
        }
        return null;
      }
    }
  } catch (_) {
    // В случае оффлайна или автономного file:// переходим к прямому запросу на GitHub
  }

  // 2. Fallback: прямой запрос к официальному API GitHub
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        'Accept': 'application/vnd.github.v3+json'
      },
      signal: AbortSignal.timeout(7000)
    });

    localStorage.setItem('storm_last_update_check', String(now));

    if (!res.ok) {
      if (manualTrigger) {
        showToast('Не удалось связаться с сервером обновлений GitHub', 'error');
      }
      return null;
    }

    const release = await res.json();
    const latestVersion = (release.tag_name || release.name || '').replace(/^v/i, '').trim();

    if (!latestVersion) {
      if (manualTrigger) {
        showToast(`У вас установлена актуальная версия STORM MULTIMEDIA (${CURRENT_APP_VERSION})`, 'success');
      }
      return null;
    }

    const hasNewer = compareVersions(latestVersion, getActiveAppVersion()) > 0;

    if (hasNewer) {
      showUpdateModal(release, latestVersion);
      return release;
    } else {
      if (manualTrigger) {
        showToast(`У вас актуальная версия STORM MULTIMEDIA (${CURRENT_APP_VERSION})`, 'success');
      }
      return null;
    }
  } catch (err) {
    if (manualTrigger) {
      showToast('Ошибка при проверке обновлений: проверьте подключение к сети', 'error');
    }
    return null;
  }
}

/**
 * Преобразование Markdown-описания релиза в стилизованный HTML
 */
function formatReleaseNotesHtml(rawText) {
  if (!rawText) return '<div>Новые улучшения интерфейса, повышение плавности и обновление каталога.</div>';
  const lines = rawText.split('\n');
  const formatted = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('>') || trimmed.startsWith('---') || trimmed.startsWith('<details') || trimmed.startsWith('</details') || trimmed.startsWith('<summary')) {
      continue;
    }
    if (trimmed.startsWith('###')) {
      formatted.push(`<div style="font-weight: 700; color: var(--accent); margin: 8px 0 4px; font-size: 13.5px;">${escapeHtml(trimmed.replace(/^###\s*/, ''))}</div>`);
    } else if (trimmed.startsWith('- 🌟') || trimmed.startsWith('- 🔹') || trimmed.startsWith('- 🔸') || trimmed.startsWith('*') || trimmed.startsWith('-')) {
      const cleanLine = trimmed.replace(/^[-*]\s*(?:[🌟🔹🔸]\s*)?/, '');
      const withBold = escapeHtml(cleanLine).replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--text-primary);">$1</strong>');
      formatted.push(`<div style="display: flex; gap: 8px; margin: 4px 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary);"><span style="display:inline-flex;align-items:center;margin-top:2px;flex-shrink:0;">${stormIcon('sparkle', 13)}</span><div>${withBold}</div></div>`);
    }
    if (formatted.length >= 6) break;
  }
  return formatted.join('') || '<div>Новые улучшения интерфейса, повышение плавности и обновление каталога.</div>';
}

/**
 * Отображение фирменного модального окна обновления STORM (только для Android APK)
 */
export function showUpdateModal(release, latestVersion) {
  let modal = document.getElementById('storm-update-modal');
  const isNewModal = !modal;
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'storm-update-modal';
    modal.className = 'storm-modal-backdrop is-open';
  }

  // Поиск бинарного APK файла в ассетах
  const apkAsset = (release.assets || []).find(a => a.name && a.name.endsWith('.apk'));
  const downloadUrl = apkAsset ? apkAsset.browser_download_url : (release.html_url || `https://github.com/${GITHUB_REPO}/releases`);
  const mirrorUrl = 'https://stormgamesworld.ru/programs?repo=STORM_MULTIMEDIA';
  const apkSizeMb = apkAsset ? (apkAsset.size / (1024 * 1024)).toFixed(2) + ' МБ' : '';
  const changelogHtml = formatReleaseNotesHtml(release.body || '');

  modal.innerHTML = `
    <div class="storm-modal storm-update-modal-dialog" style="border: 1px solid var(--accent-glow); box-shadow: 0 0 32px var(--accent-glow); border-radius: 8px; overflow: hidden; background: var(--bg-secondary);">
      <div class="storm-modal-header" style="justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.08); padding: 18px 24px;">
        <div style="display: flex; align-items: center; gap: 12px;">
          <span style="display: inline-flex; align-items: center;">${stormIcon('rocket', 26)}</span>
          <div>
            <h3 style="margin: 0; font-size: 18px; font-weight: 800; color: var(--text-primary);">Доступно обновление</h3>
            <div style="font-size: 12px; color: var(--accent); margin-top: 2px;">Версия ${latestVersion} (текущая: ${CURRENT_APP_VERSION})</div>
          </div>
        </div>
        <button type="button" class="storm-modal-close storm-focusable" id="storm-update-modal-close" tabindex="0" title="Закрыть" aria-label="Закрыть" style="background: none; border: none; color: var(--text-muted); cursor: pointer; display: inline-flex; align-items: center; justify-content: center;">${stormIcon('close', 18)}</button>
      </div>
      <div class="storm-modal-body" style="padding: 22px 24px;">
        <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; padding: 14px 18px; margin-bottom: 18px;">
          <div style="font-weight: 700; font-size: 12px; color: var(--text-muted); margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">Ключевые новшества:</div>
          <div style="max-height: 240px; overflow-y: auto;">${changelogHtml}</div>
        </div>
        ${apkAsset ? `
        <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; color: var(--text-muted); margin-bottom: 20px; padding: 0 4px;">
          <span style="display: inline-flex; align-items: center; gap: 6px;">${stormIcon('package', 15)} Установочный пакет Android: <strong>${escapeHtml(apkAsset.name)}</strong></span>
          <span>${apkSizeMb}</span>
        </div>` : ''}
        <div style="display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap;">
          <button type="button" class="storm-btn storm-btn-secondary storm-focusable" id="storm-update-later-btn" tabindex="0" style="padding: 10px 18px; border-radius: 6px; font-size: 13.5px;">Позже</button>
          <button type="button" class="storm-btn storm-btn-secondary storm-focusable" id="storm-update-mirror-btn" tabindex="0" style="padding: 10px 16px; border-radius: 6px; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; border-color: rgba(0,210,255,0.4);">
            ${stormIcon('globe', 15)} Зеркало STORM GIT
          </button>
          <button type="button" class="storm-btn storm-btn-primary storm-focusable" id="storm-update-download-btn" tabindex="0" style="padding: 10px 22px; border-radius: 6px; font-size: 13.5px; display: inline-flex; align-items: center; gap: 8px;">
            ${stormIcon('download', 15)} Обновить сейчас
          </button>
        </div>
      </div>
    </div>
  `;

  if (isNewModal) {
    document.body.appendChild(modal);
  } else {
    modal.classList.add('is-open');
  }

  const openExternal = (url) => {
    try {
      if (window.StormAndroidBridge && typeof window.StormAndroidBridge.openExternalUrl === 'function') {
        window.StormAndroidBridge.openExternalUrl(url);
        return;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    try {
      const opened = window.open(url, '_blank', 'noopener');
      if (!opened) window.location.href = url;
    } catch (_) {
      window.location.href = url;
    }
  };

  const closeBtn = modal.querySelector('#storm-update-modal-close');
  const laterBtn = modal.querySelector('#storm-update-later-btn');
  const mirrorBtn = modal.querySelector('#storm-update-mirror-btn');
  const downloadBtn = modal.querySelector('#storm-update-download-btn');

  const closeModal = () => {
    modal.classList.remove('is-open');
    if (typeof window.unregisterEscapeHandler === 'function') {
      window.unregisterEscapeHandler('storm-update-modal');
    }
    if (typeof window.__invalidateTvFocusableCache === 'function') {
      window.__invalidateTvFocusableCache();
    }
    return true;
  };

  if (typeof window.registerEscapeHandler === 'function') {
    window.registerEscapeHandler('storm-update-modal', closeModal);
  }

  if (closeBtn) closeBtn.onclick = closeModal;
  if (laterBtn) {
    laterBtn.onclick = () => {
      localStorage.setItem('storm_dismissed_update', latestVersion);
      closeModal();
    };
  }
  if (mirrorBtn) {
    mirrorBtn.onclick = () => {
      openExternal(mirrorUrl);
    };
  }
  if (downloadBtn) {
    downloadBtn.onclick = () => {
      showToast('Загрузка установочного пакета начата...', 'info');
      openExternal(downloadUrl);
      setTimeout(closeModal, 1500);
    };
  }

  if (typeof window.__invalidateTvFocusableCache === 'function') {
    window.__invalidateTvFocusableCache();
  }
  requestAnimationFrame(() => {
    if (downloadBtn) {
      if (typeof window.focusTvElement === 'function') {
        window.focusTvElement(downloadBtn);
      } else {
        try { downloadBtn.focus({ preventScroll: true }); } catch (_) { downloadBtn.focus(); }
      }
    }
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

