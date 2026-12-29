/**
 * STORM MULTIMEDIA 1.9.5 - Balancer Health Monitor & HTTP Keep-Alive Daemon
 * Maintains persistent connections (maxSockets: 64) and tracks live balancer availability
 * including ISP-bypass Lift probes, TMDB CloudFront probes, AniXart, AniLibria, and Kinobox.
 */
import http from 'node:http';
import https from 'node:https';

export const globalHttpAgent = new http.Agent({
  keepAlive: true,
  keepAliveMsecs: 30000,
  maxSockets: 64,
  maxFreeSockets: 16
});

export const globalHttpsAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 30000,
  maxSockets: 64,
  maxFreeSockets: 16
});

const BALANCER_TARGETS = [
  { id: 'lift_adfree', name: 'Lift Ad-Free', url: 'https://api.liftw.ws/search?q=test', probeType: 'lift' },
  { id: 'fanfilm4k_uhd', name: 'FanFilm4K', url: 'https://v17.fanfilm4k.media', probeType: 'http' },
  { id: 'anilibria_cdn', name: 'AniLibria Fast Edge CDN', url: 'https://cache-rfn.libria.fun/robots.txt', probeType: 'http' },
  { id: 'aniliberty_api', name: 'AniLiberty Mirror API', url: 'https://aniliberty.top/api/v1/anime/schedule/week', probeType: 'http' },
  { id: 'yummyanime_api', name: 'YummyAnime Multi-Balancer', url: 'https://api.yani.tv/search?q=test', probeType: 'http' },
  { id: 'animevost_api', name: 'AnimeVost Direct MP4', url: 'https://api.animetop.info/v1/last?page=1&quantity=1', probeType: 'http' },
  { id: 'tmdb_meta', name: 'TMDB API', url: '/configuration', probeType: 'tmdb' },
  { id: 'anixart_stream', name: 'AniXart API', url: 'https://api-s.anixsekai.com/config/toggles', probeType: 'anixart' },
  { id: 'anilibria_hls', name: 'AniLibria HLS API', url: 'https://anilibria.top/api/v1/anime/schedule/week', probeType: 'http' },
  { id: 'kinobox_universal', name: 'Kinobox Multi-Balancer', url: 'https://kinobox.tv/api/players?kinopoisk=326', probeType: 'http' }
];

const BALANCER_ALIAS_MAP = new Map([
  ['lift', 'lift_adfree'],
  ['lift_adfree', 'lift_adfree'],
  ['fanfilm', 'fanfilm4k_uhd'],
  ['fanfilm4k', 'fanfilm4k_uhd'],
  ['fanfilm_4k', 'fanfilm4k_uhd'],
  ['fanfilm4k_uhd', 'fanfilm4k_uhd'],
  ['anilibria_cdn', 'anilibria_cdn'],
  ['cache_rfn', 'anilibria_cdn'],
  ['aniliberty', 'aniliberty_api'],
  ['aniliberty_api', 'aniliberty_api'],
  ['yummyanime', 'yummyanime_api'],
  ['yummyanime_api', 'yummyanime_api'],
  ['yani', 'yummyanime_api'],
  ['kodik', 'yummyanime_api'],
  ['kodik_direct', 'yummyanime_api'],
  ['animevost', 'animevost_api'],
  ['animevost_api', 'animevost_api'],
  ['animetop', 'animevost_api'],
  ['tmdb', 'tmdb_meta'],
  ['tmdb_meta', 'tmdb_meta'],
  ['anixart', 'anixart_stream'],
  ['anixart_stream', 'anixart_stream'],
  ['anilibria', 'anilibria_hls'],
  ['anilibria_hls', 'anilibria_hls'],
  ['kinobox', 'kinobox_universal'],
  ['kinobox_universal', 'kinobox_universal'],
  ['kinobox_all', 'kinobox_universal']
]);

const balancerStatusMap = new Map(
  BALANCER_TARGETS.map(b => [
    b.id,
    { id: b.id, name: b.name, status: 'healthy', latency: 35, lastCheck: Date.now(), failures: 0 }
  ])
);

let healthInterval = null;
let preprobeInterval = null;
let cachedLiftMod = null;
let cachedTmdbMod = null;

function resolveCanonicalBalancerId(id) {
  const key = String(id || '').toLowerCase().trim();
  if (!key) return '';
  if (balancerStatusMap.has(key)) return key;
  return BALANCER_ALIAS_MAP.get(key) || key;
}

export async function pingSingleBalancer(target) {
  const start = Date.now();
  try {
    let statusCode = 0;

    if (target.probeType === 'lift') {
      if (!cachedLiftMod) {
        cachedLiftMod = await import('./lift-service.js');
      }
      const res = await cachedLiftMod.liftRequestRaw(target.url, { timeout: 3500 }).catch(() => null);
      statusCode = res ? Number(res.status || 0) : 0;
    } else if (target.probeType === 'tmdb') {
      if (!cachedTmdbMod) {
        cachedTmdbMod = await import('./tmdb-service.js');
      }
      const tmdbKey = process.env.TMDB_API_KEY || cachedTmdbMod.TMDB_API_KEY || '';
      const pathWithKey = tmdbKey ? `${target.url}?api_key=${encodeURIComponent(tmdbKey)}` : target.url;
      const res = await cachedTmdbMod.tmdbFetch(pathWithKey, { timeout: 3500 }).catch(() => null);
      statusCode = res ? Number(res.status || 0) : 0;
    } else {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      const headers = target.probeType === 'anixart'
        ? { 'User-Agent': 'AnixartApp/9.0 BETA 19-26073118 (Android 9; SDK 28; x86_64; ROG ASUS AI2201_B; ru)', 'Accept': 'application/json' }
        : { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
      const method = (
        target.probeType === 'anixart' ||
        target.id === 'kinobox_universal' ||
        target.id === 'anilibria_hls' ||
        target.id === 'aniliberty_api' ||
        target.id === 'yummyanime_api' ||
        target.id === 'animevost_api'
      ) ? 'GET' : 'HEAD';
      const res = await fetch(target.url, { method, headers, signal: ctrl.signal }).catch(() => null);
      clearTimeout(timer);
      statusCode = res ? Number(res.status || 0) : 0;
    }

    const latency = Date.now() - start;
    const prev = balancerStatusMap.get(target.id) || { failures: 0 };
    if (statusCode >= 200 && statusCode < 400) {
      const entry = { id: target.id, name: target.name, status: 'healthy', statusCode, latency, lastCheck: Date.now(), failures: 0 };
      balancerStatusMap.set(target.id, entry);
      return entry;
    }
    const failures = (prev.failures || 0) + 1;
    const isDeterministicHttpError = statusCode >= 400;
    const entry = {
      id: target.id,
      name: target.name,
      status: (isDeterministicHttpError || failures >= 3) ? 'degraded' : 'healthy',
      statusCode,
      latency,
      lastCheck: Date.now(),
      failures
    };
    balancerStatusMap.set(target.id, entry);
    return entry;
  } catch {
    const prev = balancerStatusMap.get(target.id) || { failures: 0 };
    const failures = (prev.failures || 0) + 1;
    const entry = {
      id: target.id,
      name: target.name,
      status: failures >= 3 ? 'degraded' : 'healthy',
      latency: 999,
      lastCheck: Date.now(),
      failures
    };
    balancerStatusMap.set(target.id, entry);
    return entry;
  }
}

export function isBalancerDegraded(id) {
  const canonicalId = resolveCanonicalBalancerId(id);
  const entry = balancerStatusMap.get(canonicalId);
  return Boolean(entry && entry.status === 'degraded');
}

export function getBalancerHealthPenalty(id) {
  const canonicalId = resolveCanonicalBalancerId(id);
  const entry = balancerStatusMap.get(canonicalId);
  if (!entry) return 0;
  if (entry.status === 'degraded') return 200;
  if ((entry.failures || 0) >= 2) return 100;
  if ((entry.latency || 0) > 2500) return 50;
  return 0;
}

export async function runBalancerHealthChecks() {
  await Promise.allSettled(BALANCER_TARGETS.map(t => pingSingleBalancer(t)));
  return getBalancerHealthSnapshot();
}

export const checkAllBalancersHealth = runBalancerHealthChecks;

export function getBalancerHealthSnapshot() {
  const out = {};
  for (const [k, v] of balancerStatusMap.entries()) {
    out[k] = { ...v };
  }
  return out;
}

export const getBalancerHealthOverview = getBalancerHealthSnapshot;

export function getPreferredBalancerOrder() {
  return Array.from(balancerStatusMap.values())
    .sort((a, b) => {
      if (a.status === 'healthy' && b.status !== 'healthy') return -1;
      if (a.status !== 'healthy' && b.status === 'healthy') return 1;
      return (a.latency || 50) - (b.latency || 50);
    })
    .map(x => x.id);
}

export function startBalancerDaemons(preprobeCallback) {
  if (healthInterval) clearInterval(healthInterval);
  if (preprobeInterval) clearInterval(preprobeInterval);

  healthInterval = setInterval(() => {
    runBalancerHealthChecks().catch(() => {});
  }, 1000 * 60 * 5);
  healthInterval.unref?.();

  if (typeof preprobeCallback === 'function') {
    preprobeInterval = setInterval(() => {
      Promise.resolve(preprobeCallback()).catch(() => {});
    }, 1000 * 60 * 15);
    preprobeInterval.unref?.();
  }
}

export function stopBalancerDaemons() {
  if (healthInterval) {
    clearInterval(healthInterval);
    healthInterval = null;
  }
  if (preprobeInterval) {
    clearInterval(preprobeInterval);
    preprobeInterval = null;
  }
}
