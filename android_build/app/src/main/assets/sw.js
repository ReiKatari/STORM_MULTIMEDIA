/* ==========================================================================
   STORM MULTIMEDIA - SERVICE WORKER v5 (CACHE-FIRST IMMUTABLE + 150-ENTRY LRU)
   Optimized for Kickpi KP1 16 GB eMMC & 100 Mbps Ethernet (P2-201, P2-205)
   ========================================================================== */

const APP_VERSION = '1.9.3';
const CACHE_NAME = `storm-multimedia-v5-${APP_VERSION}`;
const RUNTIME_CACHE_NAME = `storm-multimedia-runtime-v5-${APP_VERSION}`;
const MAX_RUNTIME_CACHE_ENTRIES = 150;
const ACTIVE_CACHES = new Set([CACHE_NAME, RUNTIME_CACHE_NAME]);

// Минимальная оболочка при установке (< 70 КБ), чтобы не нагружать сеть и процессор при старте
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/remote.html',
  '/assets/favicon.svg',
  '/assets/avatar_default.svg',
  '/manifest.json',
  `/styles/storm-hyper-velvet.css?v=${APP_VERSION}`,
  `/styles/storm-theme.css?v=${APP_VERSION}`,
  `/styles/storm-hyperion-2026.css?v=${APP_VERSION}`,
  `/styles/components.css?v=${APP_VERSION}`,
  `/styles/main.css?v=${APP_VERSION}`,
  `/js/storm-uniform-icon-grid.js?v=${APP_VERSION}`,
  `/js/storm-hyperion-2026.js?v=${APP_VERSION}`
];

async function trimCache(cacheName, maxEntries = MAX_RUNTIME_CACHE_ENTRIES) {
  try {
    const limit = Math.max(1, Number(maxEntries) || MAX_RUNTIME_CACHE_ENTRIES);
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= limit) return;
    const excess = keys.length - limit;
    for (let i = 0; i < excess; i++) {
      await cache.delete(keys[i]);
    }
  } catch (_) {}
}

async function putRuntimeCacheBounded(request, response) {
  try {
    const cache = await caches.open(RUNTIME_CACHE_NAME);
    // Refresh recency order before putting so trimCache evicts least-recently-used entries
    await cache.delete(request).catch(() => {});
    await cache.put(request, response);
    await trimCache(RUNTIME_CACHE_NAME, MAX_RUNTIME_CACHE_ENTRIES);
  } catch (_) {}
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        SHELL_ASSETS.map((assetUrl) => cache.add(assetUrl).catch(() => {}))
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => (!ACTIVE_CACHES.has(key) ? caches.delete(key) : Promise.resolve()))
      );
      await trimCache(RUNTIME_CACHE_NAME, MAX_RUNTIME_CACHE_ENTRIES);
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data === 'skipWaiting' || (data && data.type === 'SKIP_WAITING')) {
    self.skipWaiting();
  } else if (data && data.type === 'PURGE_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
    );
  }
});

function isValidCacheableAsset(response, pathname) {
  if (!response || !response.ok || response.status !== 200 || response.type === 'error') {
    return false;
  }
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (pathname.endsWith('.js') && !ct.includes('javascript') && !ct.includes('ecmascript')) {
    return false;
  }
  if (pathname.endsWith('.css') && !ct.includes('css')) {
    return false;
  }
  return true;
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Не перехватываем сторонние кросс-доменные запросы и сам sw.js
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') {
    return;
  }

  // 1. API-запросы: каталог (Network-First + LRU 150) и прокси постеров (Cache-First + LRU 150)
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname === '/api/media/catalog') {
      event.respondWith(
        fetch(event.request)
          .then((netRes) => {
            if (netRes && netRes.status === 200) {
              const clone = netRes.clone();
              event.waitUntil(putRuntimeCacheBounded(event.request, clone));
            }
            return netRes;
          })
          .catch(async () => {
            const cached = await caches.match(event.request, { ignoreSearch: true });
            if (cached) return cached;
            return new Response(JSON.stringify({ items: [], total_items: 0 }), {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' }
            });
          })
      );
      return;
    }

    if (url.pathname === '/api/media/image-proxy') {
      event.respondWith(
        caches.open(RUNTIME_CACHE_NAME).then(async (cache) => {
          const cached = await cache.match(event.request);
          if (cached && cached.ok && cached.status === 200) {
            return cached;
          }
          try {
            const netRes = await fetch(event.request);
            const ct = (netRes.headers.get('content-type') || '').toLowerCase();
            if (netRes && netRes.ok && netRes.status === 200 && ct.startsWith('image/')) {
              event.waitUntil(putRuntimeCacheBounded(event.request, netRes.clone()));
            }
            return netRes;
          } catch (_) {
            const fallbackImg = await caches.match(event.request, { ignoreSearch: true });
            if (fallbackImg) return fallbackImg;
            return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
          }
        })
      );
      return;
    }

    return;
  }

  // 2. HTML-страницы и навигация: всегда свежий Network-First (резерв из кэша с ignoreSearch при обрыве сети)
  if (
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('.html')
  ) {
    event.respondWith(
      fetch(event.request)
        .then((netRes) => {
          if (netRes && netRes.status === 200) {
            const clone = netRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return netRes;
        })
        .catch(async () => {
          const exact = await caches.match(event.request, { ignoreSearch: true });
          if (exact) return exact;
          const fallbackIndex = await caches.match('/index.html', { ignoreSearch: true });
          if (fallbackIndex) return fallbackIndex;
          return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        })
    );
    return;
  }

  // 3. Иммутабельные версионированные скрипты и стили (?v=1.9.3 / ?v=1.9.3):
  // Истинный Cache-First с валидацией isValidCacheableAsset и ignoreSearch офлайн-резервом
  if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    const hasVersionTag = url.searchParams.has('v') && !url.searchParams.has('retry');
    if (!hasVersionTag) {
      // Неверсионированные или retry-запросы идут напрямую в сеть
      return;
    }

    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached && isValidCacheableAsset(cached, url.pathname)) {
          return cached;
        }
        try {
          const netRes = await fetch(event.request);
          if (isValidCacheableAsset(netRes, url.pathname)) {
            cache.put(event.request, netRes.clone()).catch(() => {});
          }
          return netRes;
        } catch (_) {
          const offlineCached = await caches.match(event.request, { ignoreSearch: true });
          if (offlineCached && isValidCacheableAsset(offlineCached, url.pathname)) {
            return offlineCached;
          }
          return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        }
      })
    );
    return;
  }

  // 4. Иконки, шрифты, локальные обложки: Cache-First с фоновым обновлением и 150-entry LRU лимитом
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/manifest.json' ||
    /\.(svg|png|webp|jpg|jpeg|ico|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cachedExact = await caches.match(event.request);
        const fetchPromise = fetch(event.request)
          .then((netRes) => {
            if (netRes && netRes.status === 200) {
              event.waitUntil(putRuntimeCacheBounded(event.request, netRes.clone()));
            }
            return netRes;
          })
          .catch(async () => {
            if (cachedExact) return cachedExact;
            const offlineAsset = await caches.match(event.request, { ignoreSearch: true });
            return offlineAsset || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
          });
        return cachedExact || fetchPromise;
      })()
    );
  }
});
