/* ==========================================================================
   STORM MULTIMEDIA - ВСТРОЕННЫЙ OFFLINE PWA КЭШ (INDEXEDDB)
   Предзагрузка серий и фильмов для просмотра без интернета
   ========================================================================== */

import { showToast } from './auth.js?v=1.9.3';
const openPlayerModal = (...args) => (typeof window !== 'undefined' && window.openPlayerModal ? window.openPlayerModal(...args) : console.warn('Player modal not ready'));

const DB_NAME = 'storm_offline_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'saved_media';
const LOW_STORAGE_RESERVE_BYTES = 1500 * 1024 * 1024; // 1.5 GB eMMC free-space guard on TV / 16 GB devices
const DEFAULT_STORAGE_RESERVE_BYTES = 256 * 1024 * 1024;

function isLowStorageOrTvDevice(quotaBytes = 0) {
  try {
    if (typeof window !== 'undefined') {
      const bridge = window.StormAndroidBridge || window.StormNativeApp || window.StormAndroid;
      if (typeof bridge?.isTvDevice === 'function' && bridge.isTvDevice()) return true;
      if (typeof bridge?.isLowRamDevice === 'function' && bridge.isLowRamDevice()) return true;
      if (typeof window.getStormNativeDeviceProfile === 'function') {
        const prof = window.getStormNativeDeviceProfile();
        if (prof && (prof.isTv || prof.isLowRam || prof.storage?.isLowStorage)) return true;
      }
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement?.dataset?.lowPowerPref === 'true') return true;
      if (document.body?.classList?.contains('tv-mode') || document.body?.classList?.contains('storm-low-ram-tv')) return true;
    }
    if (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 2) return true;
  } catch (_) {}
  if (quotaBytes > 0 && quotaBytes <= 16 * 1024 * 1024 * 1024) return true;
  return false;
}

export async function getOfflineStorageEstimate() {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      const usage = Math.max(0, Number(estimate?.usage) || 0);
      const quota = Math.max(0, Number(estimate?.quota) || 0);
      const freeBytes = Math.max(0, quota - usage);
      return { supported: true, usage, quota, freeBytes };
    }
  } catch (_) {}
  return { supported: false, usage: 0, quota: 0, freeBytes: 0 };
}

function formatStorageSize(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} МБ`;
  if (b >= 1024) return `${Math.round(b / 1024)} КБ`;
  return `${Math.round(b)} Б`;
}

function estimateEntryByteSize(entryObj, explicitSizeBytes = 0) {
  const explicit = Number(explicitSizeBytes);
  if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);
  try {
    const serialized = JSON.stringify(entryObj);
    if (typeof Blob === 'function') return new Blob([serialized]).size;
    return serialized.length * 2;
  } catch (_) {
    return 4096;
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaForOffline(mediaItem, progressCb = null) {
  try {
    const draftEntry = {
      id: String(mediaItem.id || Date.now()),
      title: mediaItem.title,
      year: mediaItem.year,
      poster: mediaItem.poster,
      media_type: mediaItem.media_type,
      source: mediaItem.source,
      savedAt: Date.now()
    };
    const payloadBytes = estimateEntryByteSize(draftEntry, mediaItem.sizeBytes || mediaItem.estimatedBytes || 0);

    // Проверка свободного места через navigator.storage.estimate() (защита 16 ГБ eMMC на ТВ-приставках)
    const storageEstimate = await getOfflineStorageEstimate();
    const lowStorageDevice = isLowStorageOrTvDevice(storageEstimate.quota);
    const reserveBytes = lowStorageDevice ? LOW_STORAGE_RESERVE_BYTES : DEFAULT_STORAGE_RESERVE_BYTES;

    if (storageEstimate.supported && storageEstimate.quota > 0) {
      const freeAfterSave = storageEstimate.freeBytes - payloadBytes;
      if (freeAfterSave < reserveBytes) {
        showToast(
          `Недостаточно свободной памяти (${formatStorageSize(storageEstimate.freeBytes)} свободно, требуется резерв ${formatStorageSize(reserveBytes)} для стабильной работы системы)`,
          'warning'
        );
        return false;
      }
    }

    showToast(`Начато кэширование для офлайна: ${mediaItem.title}`, 'info');
    if (typeof progressCb === 'function') progressCb(25);
    const db = await openDb();

    // Сохраняем карточку и реальные метрики хранилища
    const entry = {
      ...draftEntry,
      sizeBytes: payloadBytes,
      storageUsageAtSave: storageEstimate.supported ? storageEstimate.usage : null
    };

    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(entry);

    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = rej;
    });

    if (typeof progressCb === 'function') progressCb(100);
    showToast(`✅ ${mediaItem.title} сохранен в офлайн-кэш (${formatStorageSize(payloadBytes)})`, 'success');
    return true;
  } catch (err) {
    showToast(`Ошибка кэширования: ${err.message}`, 'error');
    return false;
  }
}

export async function getOfflineMediaList() {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteOfflineMedia(id) {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(String(id));
    await new Promise(res => { tx.oncomplete = res; });
    showToast('Медиа удалено из офлайн-хранилища', 'info');
    return true;
  } catch {
    return false;
  }
}

export async function renderOfflineLibrary(container) {
  if (!container) return;
  const [items, storageEstimate] = await Promise.all([
    getOfflineMediaList(),
    getOfflineStorageEstimate()
  ]);

  const totalItemsBytes = items.reduce((acc, it) => acc + (Number(it?.sizeBytes) || 0), 0);
  const lowStorageDevice = isLowStorageOrTvDevice(storageEstimate.quota);
  const storageSummaryText = storageEstimate.supported && storageEstimate.quota > 0
    ? `Хранилище: ${formatStorageSize(storageEstimate.usage)} / ${formatStorageSize(storageEstimate.quota)} (свободно ${formatStorageSize(storageEstimate.freeBytes)}${lowStorageDevice ? ', резерв 1.5 ГБ' : ''})`
    : `Оценка кэша записей: ${formatStorageSize(totalItemsBytes)}`;

  if (items.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; width: 100%; max-width: 580px; margin: 50px auto; padding: 36px 28px; background: var(--hyp-surf, var(--bg-secondary)); border: 1px solid var(--hyp-border, var(--border)); border-radius: 8px; box-shadow: var(--hyp-shadow, 0 12px 36px rgba(0, 0, 0, 0.25)); text-align: center;">
        <div style="font-size: 44px; margin-bottom: 14px; filter: drop-shadow(0 0 12px var(--accent-glow));">💾</div>
        <h3 style="font-size: 18px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); margin: 0 0 10px 0;">Офлайн-медиатека пуста</h3>
        <p style="font-size: 13px; line-height: 1.6; color: var(--text-muted); margin: 0 0 10px 0; word-break: normal; overflow-wrap: break-word;">Вы можете скачать любой фильм или серию в память браузера для комфортного просмотра без подключения к интернету.</p>
        <div style="font-size: 11.5px; color: var(--text-muted);">${storageSummaryText}</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div style="grid-column: 1 / -1; width: 100%;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; padding: 0 4px;">
        <span style="font-size: 13px; color: var(--text-muted);">Сохранено релизов: <b style="color: var(--hyp-fg, var(--text-primary));">${items.length}</b> - ${storageSummaryText}</span>
        <span style="font-size: 12px; color: var(--accent); font-weight: 600;">⚡ Офлайн-режим PWA активен</span>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px;">
        ${items.map(item => `
          <div class="storm-card" style="padding: 12px; border-radius: 8px; background: var(--hyp-surf, var(--bg-secondary)); border: 1px solid var(--hyp-border, var(--border-subtle));">
            <img src="${item.poster || 'assets/favicon.svg'}" style="width: 100%; height: 160px; object-fit: cover; border-radius: 6px; margin-bottom: 10px;" onerror="this.src='assets/favicon.svg'">
            <div style="font-weight: 700; font-size: 13px; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${item.title}</div>
            <div style="font-size: 11px; color: var(--text-muted); margin-bottom: 10px;">${item.year || ''} - ${formatStorageSize(item.sizeBytes || 0)} - Доступно офлайн</div>
            <div style="display: flex; gap: 6px;">
              <button type="button" class="storm-btn storm-btn-primary storm-btn-sm play-offline-btn" data-id="${item.id}" style="flex: 1; border-radius: 6px;">▶ Смотреть</button>
              <button type="button" class="storm-btn storm-btn-danger storm-btn-sm del-offline-btn" data-id="${item.id}" title="Удалить" style="border-radius: 6px;">🗑️</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('.play-offline-btn').forEach(btn => {
    btn.onclick = () => {
      const it = items.find(x => x.id === btn.dataset.id);
      if (it) openPlayerModal(it);
    };
  });

  container.querySelectorAll('.del-offline-btn').forEach(btn => {
    btn.onclick = async () => {
      await deleteOfflineMedia(btn.dataset.id);
      renderOfflineLibrary(container);
    };
  });
}
