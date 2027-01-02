/* ==========================================================================
   STORM MULTIMEDIA - ВСТРОЕННЫЙ OFFLINE PWA КЭШ (INDEXEDDB)
   Предзагрузка серий и фильмов для просмотра без интернета
   ========================================================================== */

import { showToast } from './auth.js?v=2.1.9';
import { stormIcon } from './storm-icons.js?v=2.1.9';
const openPlayerModal = (...args) => (typeof window !== 'undefined' && window.openPlayerModal ? window.openPlayerModal(...args) : console.warn('Player modal not ready'));

const DB_NAME = 'storm_offline_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'saved_media';
const POSTER_CACHE_NAME = 'storm-offline-posters-v1';
const STREAM_CACHE_NAME = 'storm-offline-streams-v1';
const LOW_STORAGE_RESERVE_BYTES = 1500 * 1024 * 1024; // 1.5 GB eMMC free-space guard on TV / 16 GB devices
const DEFAULT_STORAGE_RESERVE_BYTES = 256 * 1024 * 1024;
const MAX_SINGLE_STREAM_CACHE_BYTES = 128 * 1024 * 1024;

let activePosterObjectUrls = [];

function escapeOfflineHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isDirectStreamUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  const clean = url.trim();
  if (!/^https?:\/\//i.test(clean) && !clean.startsWith('/')) return false;
  return /\.(mp4|m3u8|webm|mkv)(\?|#|$)/i.test(clean);
}

async function cachePosterInCacheApi(posterUrl) {
  if (!posterUrl || typeof posterUrl !== 'string') return { cached: false, sizeBytes: 0 };
  const clean = posterUrl.trim();
  if (!clean || clean.startsWith('data:') || clean.startsWith('blob:') || clean.startsWith('assets/') || clean.startsWith('/assets/')) {
    return { cached: false, sizeBytes: 0 };
  }
  if (typeof caches === 'undefined') return { cached: false, sizeBytes: 0 };
  try {
    const cache = await caches.open(POSTER_CACHE_NAME);
    const res = await fetch(clean, {
      credentials: 'same-origin',
      signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(8000) : undefined
    });
    if (!res.ok) return { cached: false, sizeBytes: 0 };
    const clone = res.clone();
    await cache.put(clean, res);
    let sizeBytes = 0;
    try {
      const blob = await clone.blob();
      sizeBytes = blob.size || 0;
    } catch (_) { /* storm-monolith handled */ void _; }
    return { cached: true, sizeBytes };
  } catch (_) {
    return { cached: false, sizeBytes: 0 };
  }
}

async function cacheDirectStreamInCacheApi(streamUrl, freeBytes, reserveBytes) {
  if (!isDirectStreamUrl(streamUrl) || typeof caches === 'undefined') {
    return { cached: false, sizeBytes: 0 };
  }
  try {
    const res = await fetch(streamUrl, {
      credentials: 'same-origin',
      signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(12000) : undefined
    });
    if (!res.ok) return { cached: false, sizeBytes: 0 };
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_SINGLE_STREAM_CACHE_BYTES) {
      return { cached: false, sizeBytes: 0 };
    }
    if (freeBytes > 0 && contentLength > 0 && (freeBytes - contentLength) < reserveBytes) {
      return { cached: false, sizeBytes: 0 };
    }
    const clone = res.clone();
    const blob = await clone.blob();
    if (blob.size > MAX_SINGLE_STREAM_CACHE_BYTES || (freeBytes > 0 && (freeBytes - blob.size) < reserveBytes)) {
      return { cached: false, sizeBytes: 0 };
    }
    const cache = await caches.open(STREAM_CACHE_NAME);
    await cache.put(streamUrl, res);
    return { cached: true, sizeBytes: blob.size || contentLength || 0 };
  } catch (_) {
    return { cached: false, sizeBytes: 0 };
  }
}

async function resolveOfflinePosterSrc(posterUrl) {
  const clean = String(posterUrl || '').trim();
  if (!clean) return 'assets/favicon.svg';
  if (clean.startsWith('data:') || clean.startsWith('blob:') || clean.startsWith('assets/') || clean.startsWith('/assets/')) {
    return clean;
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(POSTER_CACHE_NAME);
      const matched = await cache.match(clean);
      if (matched) {
        const blob = await matched.blob();
        if (blob && blob.size > 0) {
          const objUrl = URL.createObjectURL(blob);
          activePosterObjectUrls.push(objUrl);
          return objUrl;
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  return clean;
}

function dispatchOfflineUpdated(action, id = '', item = null) {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('storm:offline-updated', {
        detail: { action, id: String(id || ''), item }
      }));
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}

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
  } catch (_) { /* storm-monolith handled */ void _; }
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
  } catch (_) { /* storm-monolith handled */ void _; }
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
  if (!mediaItem) return false;
  try {
    const resolvedStreamUrl = String(mediaItem.streamUrl || mediaItem.stream_url || mediaItem.video_url || '').trim();
    const resolvedPoster = String(mediaItem.poster || mediaItem.poster_url || '').trim();
    const draftEntry = {
      id: String(mediaItem.id || mediaItem.media_id || Date.now()),
      media_id: String(mediaItem.media_id || mediaItem.id || ''),
      title: String(mediaItem.title || 'Без названия').trim(),
      original_title: String(mediaItem.original_title || '').trim(),
      kp_id: mediaItem.kp_id || null,
      imdb_id: mediaItem.imdb_id || null,
      description: String(mediaItem.description || '').trim(),
      seasons: Array.isArray(mediaItem.seasons) ? mediaItem.seasons : (typeof mediaItem.seasons === 'number' ? mediaItem.seasons : null),
      streamUrl: resolvedStreamUrl,
      quality: String(mediaItem.quality || '').trim(),
      rating: mediaItem.rating || '',
      genres: mediaItem.genres || '',
      year: String(mediaItem.year || '').trim(),
      poster: resolvedPoster,
      poster_url: resolvedPoster,
      media_type: String(mediaItem.media_type || 'movie').trim(),
      source: String(mediaItem.source || 'tmdb').trim(),
      savedAt: Date.now()
    };
    let payloadBytes = estimateEntryByteSize(draftEntry, mediaItem.sizeBytes || mediaItem.estimatedBytes || 0);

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

    showToast(`Сохранение в офлайн-медиатеку: ${draftEntry.title}`, 'info');
    if (typeof progressCb === 'function') progressCb(25);

    // Кэшируем постер через Cache API (storm-offline-posters-v1) для 100% работы без сети
    const posterRes = await cachePosterInCacheApi(resolvedPoster);
    if (posterRes.sizeBytes > 0) payloadBytes += posterRes.sizeBytes;
    if (typeof progressCb === 'function') progressCb(55);

    // Если указан прямой поток MP4/M3U8, пробуем кэшировать медиапоток с контролем лимита
    let videoCached = false;
    if (isDirectStreamUrl(resolvedStreamUrl)) {
      const streamRes = await cacheDirectStreamInCacheApi(
        resolvedStreamUrl,
        storageEstimate.supported ? storageEstimate.freeBytes : 0,
        reserveBytes
      );
      videoCached = Boolean(streamRes.cached);
      if (streamRes.sizeBytes > 0) payloadBytes += streamRes.sizeBytes;
    }
    if (typeof progressCb === 'function') progressCb(80);

    const db = await openDb();

    // Сохраняем карточку с полными метаданными и честным статусом кэша
    const entry = {
      ...draftEntry,
      posterCached: Boolean(posterRes.cached),
      videoCached,
      hasDirectStream: isDirectStreamUrl(resolvedStreamUrl),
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
    const kindLabel = entry.videoCached ? 'видео кэшировано' : 'офлайн-карточка';
    showToast(`${entry.title} сохранен (${kindLabel}, ${formatStorageSize(payloadBytes)})`, 'success');
    dispatchOfflineUpdated('save', entry.id, entry);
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
    const targetId = String(id);
    const existingList = await getOfflineMediaList();
    const targetItem = existingList.find(x => String(x?.id) === targetId) || null;
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(targetId);
    await new Promise(res => { tx.oncomplete = res; });

    if (targetItem && typeof caches !== 'undefined') {
      const otherItems = existingList.filter(x => String(x?.id) !== targetId);
      if (targetItem.poster && !otherItems.some(x => x?.poster === targetItem.poster)) {
        caches.open(POSTER_CACHE_NAME).then(c => c.delete(targetItem.poster)).catch(() => {});
      }
      if (targetItem.streamUrl && !otherItems.some(x => x?.streamUrl === targetItem.streamUrl)) {
        caches.open(STREAM_CACHE_NAME).then(c => c.delete(targetItem.streamUrl)).catch(() => {});
      }
    }

    showToast('Медиа удалено из офлайн-хранилища', 'info');
    dispatchOfflineUpdated('delete', targetId, targetItem);
    return true;
  } catch {
    return false;
  }
}

export async function renderOfflineLibrary(container) {
  if (!container) return;
  for (const prevUrl of activePosterObjectUrls) {
    try { URL.revokeObjectURL(prevUrl); } catch (_) { /* storm-monolith handled */ void _; }
  }
  activePosterObjectUrls = [];

  const [items, storageEstimate] = await Promise.all([
    getOfflineMediaList(),
    getOfflineStorageEstimate()
  ]);

  const totalItemsBytes = items.reduce((acc, it) => acc + (Number(it?.sizeBytes) || 0), 0);
  const lowStorageDevice = isLowStorageOrTvDevice(storageEstimate.quota);
  const quotaUsedPct = storageEstimate.supported && storageEstimate.quota > 0
    ? Math.min(100, Math.max(1, Math.round((storageEstimate.usage / storageEstimate.quota) * 100)))
    : 0;
  const storageSummaryText = storageEstimate.supported && storageEstimate.quota > 0
    ? `Хранилище: ${formatStorageSize(storageEstimate.usage)} / ${formatStorageSize(storageEstimate.quota)} (свободно ${formatStorageSize(storageEstimate.freeBytes)}${lowStorageDevice ? ', резерв 1.5 ГБ' : ''})`
    : `Оценка кэша записей: ${formatStorageSize(totalItemsBytes)}`;

  if (items.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; width: 100%; max-width: 580px; margin: 50px auto; padding: 36px 28px; background: var(--hyp-surf, var(--bg-secondary)); border: 1px solid var(--hyp-border, var(--border)); border-radius: 8px; box-shadow: var(--hyp-shadow, 0 12px 36px rgba(0, 0, 0, 0.25)); text-align: center;">
        <div style="margin-bottom: 14px; display: inline-flex; align-items: center; justify-content: center; filter: drop-shadow(0 0 12px var(--accent-glow));">${stormIcon('save', 42)}</div>
        <h3 style="font-size: 18px; font-weight: 700; color: var(--hyp-fg, var(--text-primary)); margin: 0 0 10px 0;">Офлайн-медиатека пуста</h3>
        <p style="font-size: 13px; line-height: 1.6; color: var(--text-muted); margin: 0 0 12px 0; word-break: normal; overflow-wrap: break-word;">Сохраняйте фильмы, сериалы и прямые видеопотоки через меню карточки для быстрого доступа и офлайн-просмотра.</p>
        <div style="font-size: 11.5px; color: var(--text-muted);">${escapeOfflineHtml(storageSummaryText)}</div>
        ${storageEstimate.supported && storageEstimate.quota > 0 ? `
          <div style="margin: 10px auto 0; max-width: 340px; height: 6px; border-radius: 999px; background: var(--hyp-surf-2, var(--bg-tertiary)); overflow: hidden; border: 1px solid var(--hyp-border, var(--border-subtle));">
            <div style="height: 100%; width: ${quotaUsedPct}%; background: var(--accent);"></div>
          </div>
        ` : ''}
      </div>
    `;
    return;
  }

  const resolvedPosters = await Promise.all(items.map(it => resolveOfflinePosterSrc(it.poster || it.poster_url || '')));

  container.innerHTML = `
    <div style="grid-column: 1 / -1; width: 100%;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; padding: 10px 14px; border-radius: 8px; background: var(--hyp-surf, var(--bg-secondary)); border: 1px solid var(--hyp-border, var(--border-subtle));">
        <div style="display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 240px;">
          <span style="font-size: 13px; color: var(--text-muted);">Сохранено релизов: <b style="color: var(--hyp-fg, var(--text-primary));">${items.length}</b> - ${escapeOfflineHtml(storageSummaryText)}</span>
          ${storageEstimate.supported && storageEstimate.quota > 0 ? `
            <div style="width: 100%; max-width: 380px; height: 6px; border-radius: 999px; background: var(--hyp-surf-2, var(--bg-tertiary)); overflow: hidden; border: 1px solid var(--hyp-border, var(--border-subtle));" title="${escapeOfflineHtml(storageSummaryText)}">
              <div style="height: 100%; width: ${quotaUsedPct}%; background: var(--accent);"></div>
            </div>
          ` : ''}
        </div>
        <span style="font-size: 12px; color: var(--accent); font-weight: 600; display: inline-flex; align-items: center; gap: 5px;">${stormIcon('bolt', 14)} Офлайн-режим PWA активен</span>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px;">
        ${items.map((item, idx) => {
          const safeId = escapeOfflineHtml(item.id);
          const safeTitle = escapeOfflineHtml(item.title || 'Без названия');
          const safeYear = escapeOfflineHtml(item.year || '');
          const safeMediaType = escapeOfflineHtml(item.media_type || 'movie');
          const safePoster = escapeOfflineHtml(resolvedPosters[idx] || 'assets/favicon.svg');
          const safeSize = escapeOfflineHtml(formatStorageSize(item.sizeBytes || 0));
          const isVideoCached = Boolean(item.videoCached);
          const storageBadgeLabel = isVideoCached ? 'Видео кэшировано' : 'Офлайн-карточка';
          const storageBadgeColor = isVideoCached ? 'var(--ico-emerald, #34d399)' : 'var(--ico-sky, #38bdf8)';
          const metaParts = [safeYear, safeSize].filter(Boolean).join(' - ');
          return `
          <div class="storm-card" data-media-type="${safeMediaType}" style="padding: 12px; border-radius: 8px; background: var(--hyp-surf, var(--bg-secondary)); border: 1px solid var(--hyp-border, var(--border-subtle));">
            <div style="position: relative; margin-bottom: 10px;">
              <img src="${safePoster}" alt="${safeTitle}" style="width: 100%; height: 160px; object-fit: cover; border-radius: 6px; display: block;" onerror="this.onerror=null;this.src='assets/favicon.svg'">
              <span style="position: absolute; top: 8px; left: 8px; padding: 2px 7px; border-radius: 4px; font-size: 10.5px; font-weight: 700; background: rgba(10, 14, 24, 0.86); color: ${storageBadgeColor}; border: 1px solid ${storageBadgeColor};">${escapeOfflineHtml(storageBadgeLabel)}</span>
            </div>
            <div style="font-weight: 700; font-size: 13px; color: var(--hyp-fg, var(--text-primary)); margin-bottom: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${safeTitle}">${safeTitle}</div>
            <div style="font-size: 11px; color: var(--text-muted); margin-bottom: 10px;">${metaParts || safeSize}</div>
            <div style="display: flex; gap: 6px;">
              <button type="button" class="storm-btn storm-btn-primary storm-btn-sm play-offline-btn" data-id="${safeId}" style="flex: 1; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">${stormIcon('play', 13)} Смотреть</button>
              <button type="button" class="storm-btn storm-btn-danger storm-btn-sm del-offline-btn" data-id="${safeId}" title="Удалить" aria-label="Удалить" style="border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;">${stormIcon('trash', 14)}</button>
            </div>
          </div>
        `;
        }).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('.play-offline-btn').forEach(btn => {
    btn.onclick = () => {
      const it = items.find(x => String(x.id) === String(btn.dataset.id));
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
