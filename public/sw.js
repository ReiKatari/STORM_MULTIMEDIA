/* ==========================================================================
   STORM MULTIMEDIA - SERVICE WORKER v7 (ZERO-CHURN CACHE-FIRST + THROTTLED LRU)
   Optimized for Kickpi KP1 16 GB eMMC & 100 Mbps Ethernet (P0-1105, P2-201, P1-405)
   ========================================================================== */

const APP_VERSION = '2.2.0';
const CACHE_NAME = `storm-multimedia-v13-${APP_VERSION}`;
const RUNTIME_CACHE_NAME = `storm-multimedia-runtime-v13-${APP_VERSION}`;
const IMAGE_PROXY_CACHE_NAME = `storm-multimedia-image-proxy-v13-${APP_VERSION}`;
const MAX_STATIC_CACHE_ENTRIES = 80;
const MAX_RUNTIME_CACHE_ENTRIES = 150;
const MAX_IMAGE_PROXY_ENTRIES = 150;
const IMAGE_PROXY_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TRIM_EVERY_N_WRITES = 20;
const ACTIVE_CACHES = new Set([CACHE_NAME, RUNTIME_CACHE_NAME, IMAGE_PROXY_CACHE_NAME]);
const cacheWriteCounters = new Map();

// Минимальная оболочка при установке (< 70 КБ), без precache HTML ('/' и '/index.html' всегда Network-First)
const SHELL_ASSETS = [
  '/remote.html',
  '/assets/favicon.ico',
  '/assets/icon-brand-38.png',
  '/assets/icon-brand-76.png',
  '/assets/icon-brand-24.png',
  '/assets/icon-brand-48.png',
  '/assets/icon-192.png',
  '/assets/favicon.svg',
  '/assets/avatar_default.svg',
  '/manifest.json',
  `/styles/storm-hyper-velvet.css?v=${APP_VERSION}`,
  `/styles/storm-theme.css?v=${APP_VERSION}`,
  `/styles/storm-prism.css?v=${APP_VERSION}`,
  `/styles/components.css?v=${APP_VERSION}`,
  `/styles/main.css?v=${APP_VERSION}`,
  `/js/storm-uniform-icon-grid.js?v=${APP_VERSION}`,
  `/js/storm-icons.js?v=${APP_VERSION}`,
  `/js/storm-prism.js?v=${APP_VERSION}`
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
  } catch (swErr) { /* storm-monolith handled */ void swErr; }
}

async function putCacheBounded(cacheName, request, response, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    const nextWrites = (cacheWriteCounters.get(cacheName) || 0) + 1;
    if (nextWrites >= TRIM_EVERY_N_WRITES) {
      cacheWriteCounters.set(cacheName, 0);
      await trimCache(cacheName, maxEntries);
    } else {
      cacheWriteCounters.set(cacheName, nextWrites);
    }
  } catch (swErr) { /* storm-monolith handled */ void swErr; }
}

async function putRuntimeCacheBounded(request, response) {
  return putCacheBounded(RUNTIME_CACHE_NAME, request, response, MAX_RUNTIME_CACHE_ENTRIES);
}

async function putStaticCacheBounded(request, response) {
  return putCacheBounded(CACHE_NAME, request, response, MAX_STATIC_CACHE_ENTRIES);
}

async function buildStampedImageProxyResponse(netRes) {
  try {
    const body = await netRes.clone().arrayBuffer();
    const headers = new Headers(netRes.headers);
    headers.set('X-Storm-Sw-Cached-At', String(Date.now()));
    return new Response(body, {
      status: netRes.status,
      statusText: netRes.statusText,
      headers
    });
  } catch (swErr) { void swErr; return netRes.clone();
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        SHELL_ASSETS.map((assetUrl) => cache.add(assetUrl).catch((err) => { void err; }))
      );
      await trimCache(CACHE_NAME, MAX_STATIC_CACHE_ENTRIES);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => {
          const isStaleStormCache = !ACTIVE_CACHES.has(key) || (key.includes('image-proxy') && key !== IMAGE_PROXY_CACHE_NAME);
          return isStaleStormCache ? caches.delete(key) : Promise.resolve();
        })
      );
      cacheWriteCounters.clear();
      await Promise.all([
        trimCache(CACHE_NAME, MAX_STATIC_CACHE_ENTRIES),
        trimCache(RUNTIME_CACHE_NAME, MAX_RUNTIME_CACHE_ENTRIES),
        trimCache(IMAGE_PROXY_CACHE_NAME, MAX_IMAGE_PROXY_ENTRIES)
      ]);
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data === 'skipWaiting' || (data && data.type === 'SKIP_WAITING')) {
    self.skipWaiting();
  } else if (data && data.type === 'PURGE_ALL_CACHES') {
    cacheWriteCounters.clear();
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

  // 1. API-запросы: каталог (Stale-While-Revalidate + 5s timeout fallback) и прокси постеров (Pure Cache-First при fresh + revalidation при stale)
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname === '/api/media/catalog') {
      event.respondWith(
        (async () => {
          const normUrl = new URL(event.request.url);
          const keepParams = ['category', 'type', 'page', 'limit', 'source', 'sort', 'genre', 'country', 'year', 'quality', 'q'];
          const normParams = new URLSearchParams();
          for (const k of keepParams) {
            const v = normUrl.searchParams.get(k);
            if (v !== null && v !== '') normParams.set(k, v);
          }
          const normKey = `${normUrl.origin}${normUrl.pathname}?${normParams.toString()}`;
          const cache = await caches.open(RUNTIME_CACHE_NAME);
          const exactCached = await cache.match(event.request);
          const cached = exactCached || await cache.match(normKey);

          const fetchWithTimeout = () => {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 5000);
            return fetch(event.request, { signal: ctrl.signal })
              .then((netRes) => {
                clearTimeout(timer);
                if (netRes && netRes.status === 200) {
                  const cloneExact = netRes.clone();
                  const cloneNorm = netRes.clone();
                  putRuntimeCacheBounded(event.request, cloneExact).catch((err) => { void err; });
                  putRuntimeCacheBounded(normKey, cloneNorm).catch((err) => { void err; });
                }
                return netRes;
              })
              .catch((err) => {
                clearTimeout(timer);
                throw err;
              });
          };

          if (cached && cached.ok && cached.status === 200) {
            event.waitUntil(fetchWithTimeout().catch((err) => { void err; }));
            return cached;
          }

          try {
            return await fetchWithTimeout();
          } catch (swErr) { void swErr; if (cached) return cached;
            return new Response(JSON.stringify({ items: [], total_items: 0, offline_fallback: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' }
            });
          }
        })()
      );
      return;
    }

    if (url.pathname === '/api/media/image-proxy') {
      event.respondWith(
        (async () => {
          const cache = await caches.open(IMAGE_PROXY_CACHE_NAME);
          const cached = await cache.match(event.request);
          const cachedAt = Number(cached?.headers?.get('X-Storm-Sw-Cached-At') || 0);
          const age = cachedAt > 0 ? (Date.now() - cachedAt) : Number.POSITIVE_INFINITY;
          const isFresh = Boolean(
            cached &&
            cached.ok &&
            cached.status === 200 &&
            cachedAt > 0 &&
            age < IMAGE_PROXY_MAX_AGE_MS
          );

          // P0-1105: Fresh cache hit returns immediately with ZERO fetch(), ZERO arrayBuffer() copy, ZERO eMMC write
          if (isFresh) {
            return cached;
          }

          // Revalidate only on miss or when stale (age >= IMAGE_PROXY_MAX_AGE_MS)
          const revalidatePromise = fetch(event.request)
            .then(async (netRes) => {
              const ct = (netRes.headers.get('content-type') || '').toLowerCase();
              if (netRes && netRes.ok && netRes.status === 200 && ct.startsWith('image/')) {
                const stamped = await buildStampedImageProxyResponse(netRes);
                await putCacheBounded(IMAGE_PROXY_CACHE_NAME, event.request, stamped, MAX_IMAGE_PROXY_ENTRIES);
              } else if (netRes && !netRes.ok) {
                await cache.delete(event.request).catch((err) => { void err; });
              }
              return netRes;
            })
            .catch(() => null);

          if (cached && cached.ok && cached.status === 200) {
            event.waitUntil(revalidatePromise);
            return cached;
          }

          const freshRes = await revalidatePromise;
          if (freshRes) return freshRes;
          const fallbackImg = await caches.match(event.request, { ignoreSearch: true });
          if (fallbackImg) return fallbackImg;
          return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        })()
      );
      return;
    }

    return;
  }

  // 2. HTML-страницы и навигация: всегда свежий Network-First (резерв из кэша с ignoreSearch только при обрыве сети)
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
            event.waitUntil(putStaticCacheBounded(event.request, clone));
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

  // 3. Иммутабельные версионированные скрипты и стили (?v=2.2.0):
  // Истинный Cache-First с валидацией isValidCacheableAsset, bounded CACHE_NAME и ignoreSearch офлайн-резервом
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
            event.waitUntil(putStaticCacheBounded(event.request, netRes.clone()));
          }
          return netRes;
        } catch (swErr) { void swErr; const offlineCached = await caches.match(event.request, { ignoreSearch: true });
          if (offlineCached && isValidCacheableAsset(offlineCached, url.pathname)) {
            return offlineCached;
          }
          return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        }
      })
    );
    return;
  }

  // 4. Иконки, шрифты, локальные обложки: истинный Cache-First с 150-entry LRU лимитом (ZERO refetch/rewrite on hit)
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/manifest.json' ||
    /\.(svg|png|webp|jpg|jpeg|ico|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cachedExact = await caches.match(event.request);
        if (cachedExact && cachedExact.ok && cachedExact.status === 200) {
          return cachedExact;
        }
        try {
          const netRes = await fetch(event.request);
          if (netRes && netRes.ok && netRes.status === 200) {
            event.waitUntil(putRuntimeCacheBounded(event.request, netRes.clone()));
          }
          return netRes;
        } catch (swErr) { void swErr; const offlineAsset = await caches.match(event.request, { ignoreSearch: true });
          return offlineAsset || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        }
      })()
    );
  }
});
