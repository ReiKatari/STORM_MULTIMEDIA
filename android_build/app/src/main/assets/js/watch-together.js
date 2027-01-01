/* ==========================================================================
   STORM MULTIMEDIA 1.9.7 - КИНОЗАЛ И WATCH TOGETHER (СОВМЕСТНЫЙ ПРОСМОТР)
   NTP clock sync, 3-tier smooth playback sync (video + iframe),
   XSS-proof live chat, GPU-pooled reactions, docking & Fullscreen Top Layer,
   host moderation, ready-check 3-2-1 countdown, and resilient auto-reconnect.
   ========================================================================== */

import { getUser, getToken, showToast } from './auth.js?v=2.1.4';
import { trackClientAction } from './achievements.js?v=2.1.4';
import { t, translations, getResolvedLanguage } from './i18n.js?v=2.1.4';
import { stormIcon } from './storm-icons.js?v=2.1.4';

const openPlayerModal = (...args) => (
  typeof window !== 'undefined' && typeof window.openPlayerModal === 'function'
    ? window.openPlayerModal(...args)
    : console.warn('[WatchTogether] Player modal not ready')
);

// ==========================================================================
// CONSTANTS & LOCALIZATION HELPER
// ==========================================================================
const MAX_CHAT_MESSAGES = 150;
const REACTION_THROTTLE_MS = 250;
const BURST_COALESCE_WINDOW_MS = 700;
const HOST_HEARTBEAT_MS = 4000;
const CLOCK_SYNC_INTERVAL_MS = 30000;
const TYPING_IDLE_MS = 2500;
const TYPING_THROTTLE_MS = 1800;
const TYPING_PEER_EXPIRE_MS = 4500;
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000];
const DEFAULT_FALLBACK_ORIGIN = 'https://stormmultimedia.ru';
const DEFAULT_FALLBACK_WS = 'wss://stormmultimedia.ru';

function tr(key, fallback, vars = null) {
  let text = fallback;
  try {
    const lang = typeof getResolvedLanguage === 'function' ? getResolvedLanguage() : 'ru';
    const dict = translations && translations[lang];
    const hasKey = Boolean(
      (dict && Object.prototype.hasOwnProperty.call(dict, key)) ||
      (translations && translations.ru && Object.prototype.hasOwnProperty.call(translations.ru, key)) ||
      (translations && translations.en && Object.prototype.hasOwnProperty.call(translations.en, key))
    );
    if (hasKey) {
      const translated = t(key);
      if (translated && translated !== key) text = translated;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  if (vars && typeof text === 'string') {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return text;
}

// ==========================================================================
// XSS & URL SAFETY HELPERS (P0-905)
// ==========================================================================
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

function safeCssEscape(value) {
  const str = String(value ?? '');
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(str);
  }
  return str.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

export function isSafeMediaUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (/[\u0000-\u001F\u007F<>"'`\s]/.test(trimmed)) return false;
  if (/^(?:javascript|vbscript|data|file):/i.test(trimmed)) return false;
  if (trimmed.startsWith('assets/') || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

function toSafePosterUrl(raw) {
  if (!isSafeMediaUrl(raw)) return 'assets/favicon.svg';
  const trimmed = raw.trim();
  if (trimmed.startsWith('assets/') || trimmed.startsWith('/')) return trimmed;
  return `/api/media/image-proxy?url=${encodeURIComponent(trimmed)}`;
}

function toSafeAvatarUrl(raw) {
  if (!isSafeMediaUrl(raw)) return 'assets/favicon.svg';
  const trimmed = raw.trim();
  if (trimmed.startsWith('assets/') || trimmed.startsWith('/')) return trimmed;
  return `/api/media/image-proxy?url=${encodeURIComponent(trimmed)}`;
}

function formatLocalTime(timestamp, fallbackTime = '') {
  const num = Number(timestamp);
  if (Number.isFinite(num) && num > 0) {
    const d = new Date(num);
    if (!Number.isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    }
  }
  if (typeof fallbackTime === 'string' && /^\d{2}:\d{2}$/.test(fallbackTime.trim())) {
    return fallbackTime.trim();
  }
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function formatChatMessageText(rawText) {
  if (!rawText) return '';
  let str = escapeHtml(String(rawText).slice(0, 500));
  str = str.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  str = str.replace(/\*(.+?)\*/g, '<em>$1</em>');
  str = str.replace(/`([^`]+?)`/g, '<code class="chat-inline-code">$1</code>');
  str = str.replace(/~~(.+?)~~/g, '<del>$1</del>');
  str = str.replace(/^&gt;\s?(.*)$/gm, '<blockquote class="chat-inline-quote">$1</blockquote>');
  str = str.replace(/(@[a-zA-Z0-9_\u0400-\u04FF-]{1,32})/g, '<span class="chat-mention">$1</span>');
  return str;
}

function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

function clampRate(rate) {
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return clamp(n, 0.25, 4);
}

async function copyTextWithFallback(text) {
  const value = String(text ?? '');
  if (!value) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, value.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

function getSafeShareOrigin() {
  if (typeof window === 'undefined') return DEFAULT_FALLBACK_ORIGIN;
  const proto = String(window.location.protocol || '').toLowerCase();
  const host = String(window.location.host || '').trim();
  const isNative = proto === 'file:' || proto === 'capacitor:' || proto === 'ionic:' || proto === 'app:' || proto === 'about:';
  const isCapLocal = Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform() && (!host || host === 'localhost'));
  if (isNative || isCapLocal || !host) return DEFAULT_FALLBACK_ORIGIN;
  return `${proto}//${host}`;
}

function resolveWebSocketUrl() {
  if (typeof window === 'undefined') return DEFAULT_FALLBACK_WS;
  const proto = String(window.location.protocol || '').toLowerCase();
  const host = String(window.location.host || '').trim();
  const isNative = proto === 'file:' || proto === 'capacitor:' || proto === 'ionic:' || proto === 'app:' || proto === 'about:';
  const isCapLocal = Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform() && (!host || host === 'localhost'));
  if (isNative || isCapLocal || !host) return DEFAULT_FALLBACK_WS;
  const wsProto = proto === 'http:' ? 'ws:' : 'wss:';
  return `${wsProto}//${host}`;
}

// ==========================================================================
// WALLPAPERS, EMOJIS & STICKERS
// ==========================================================================
const ROOM_WALLPAPERS = [
  { id: 'room-bg-theme', name: 'В стиле темы', color: 'var(--accent)', isDark: false },
  { id: 'room-bg-cyberpunk', name: 'Киберпанк Найт-Сити', color: '#ff007f', isDark: true },
  { id: 'room-bg-oled', name: 'Глубокий OLED', color: '#00f0ff', isDark: true },
  { id: 'room-bg-cosmos', name: 'Звездный космос', color: '#a855f7', isDark: true },
  { id: 'room-bg-anime', name: 'Аниме закат', color: '#f59e0b', isDark: true },
  { id: 'room-bg-velvet', name: 'Бархатный кинозал', color: '#ef4444', isDark: true },
  { id: 'room-bg-matrix', name: 'Матричный изумруд', color: '#00ff66', isDark: true },
  { id: 'room-bg-gothic', name: 'Имперская готика 40K', color: '#d4af37', isDark: true },
  { id: 'room-bg-vaporwave', name: 'Неоновый Vaporwave', color: '#ec4899', isDark: true }
];

const QUICK_REACTIONS = [
  { emoji: '❤️', label: 'Любовь' },
  { emoji: '🔥', label: 'Огонь' },
  { emoji: '😂', label: 'Смех' },
  { emoji: '😱', label: 'Шок' },
  { emoji: '👏', label: 'Аплодисменты' },
  { emoji: '🍿', label: 'Попкорн' },
  { emoji: '🚀', label: 'Взлёт' },
  { emoji: '💎', label: 'Шедевр' }
];

const CHAT_EMOJI_CATEGORIES = {
  top: {
    icon: '🌟',
    title: 'Популярные',
    list: ['😂', '🔥', '🍿', '❤️', '👏', '😱', '🚀', '💀', '🤩', '🎉', '🎬', '👀', '💯', '⚡', '🤖', '🎮', '🪐', '🍕', '🍷', '✨', '🗿', '💎', '🦄', '😎']
  },
  smiles: {
    icon: '😊',
    title: 'Смайлы',
    list: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😭', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🥶', '🥵', '😵', '🥳', '😎', '🤓', '🧐']
  },
  cinema: {
    icon: '🍿',
    title: 'Кино и еда',
    list: ['🍿', '🎬', '🎞️', '📽️', '🎥', '📺', '📻', '🎟️', '🎫', '🏆', '🥇', '🍕', '🍔', '🍟', '🌭', '🥪', '🌮', '🍣', '🍫', '🍦', '🍩', '🍪', '☕', '🧃', '🥤', '🍺', '🍷', '🥂', '🍾', '🥞', '🥨', '🍰']
  },
  gestures: {
    icon: '👋',
    title: 'Жесты',
    list: ['👍', '👎', '👊', '✊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✌️', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👋', '💪', '🫡']
  },
  hearts: {
    icon: '💖',
    title: 'Сердца и магия',
    list: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '🌟', '⭐', '✨', '⚡', '🔥', '💥', '🌈', '🎉', '🎊', '🎇', '🎆']
  },
  anime: {
    icon: '⛩️',
    title: 'Аниме и манга',
    list: ['🌸', '⛩️', '👺', '👹', '🍙', '🍣', '🍥', '🍜', '🍱', '🍡', '🍵', '⚔️', '🗡️', '🪄', '🔮', '🎭', '🎐', '🏮', '🐲', '🐉', '✨', '⚡', '💫']
  },
  games: {
    icon: '🎮',
    title: 'Игры и кибер',
    list: ['🎮', '🕹️', '👾', '🎲', '♟️', '🎯', '🎰', '🎳', '🏆', '🥇', '🥈', '🥉', '👑', '💎', '🛡️', '⚔️', '💣', '⚡', '🚀', '🛸']
  }
};

const CHAT_STICKER_PACKS = {
  pepe: [
    { icon: '🐸🍿', label: 'Пепе с попкорном' },
    { icon: '🐸🕶️', label: 'Крутой Пепе' },
    { icon: '🐸🍷', label: 'Пепе с бокалом' },
    { icon: '🐸❤️', label: 'Влюбленный Пепе' },
    { icon: '🐸👍', label: 'Одобряющий Пепе' },
    { icon: '🐸😭', label: 'Плачущий Пепе' }
  ],
  cats: [
    { icon: '🐱🍿', label: 'Кот киноман' },
    { icon: '😼✨', label: 'Довольный кот' },
    { icon: '🙀💥', label: 'Шокированный кот' },
    { icon: '😻💖', label: 'Кот в восторге' },
    { icon: '😹🔥', label: 'Ржущий кот' },
    { icon: '😽💤', label: 'Спящий кот' }
  ],
  popcorn: [
    { icon: '🍿🥤', label: 'Кино-сет' },
    { icon: '🎬🎟️', label: 'Билет в кино' },
    { icon: '🎞️📽️', label: 'Пленка' },
    { icon: '⭐🏆', label: 'Оскар' },
    { icon: '🔥🚀', label: 'Шедевр' },
    { icon: '🍕🥤', label: 'Пицца-сет' }
  ],
  memes: [
    { icon: '🗿🍷', label: 'Сигма' },
    { icon: '🤡🎪', label: 'Клоунада' },
    { icon: '💀📉', label: 'Смерть' },
    { icon: '🔥📈', label: 'Хайп' },
    { icon: '👀🍿', label: 'Наблюдаю' },
    { icon: '💯👑', label: 'База' }
  ]
};

// ==========================================================================
// MODULE STATE
// ==========================================================================
let ws = null;
let currentRoom = null;
let isHost = false;
let myClientId = null;
let activeRoomCode = null;
let activeJoinMediaHint = null;
let intentionalDisconnect = false;
let reconnectAttempts = 0;
let reconnectTimer = null;
let serverRestartPending = false;

const hostSecretsMap = new Map();

// NTP clock sync state
let clockSamples = [];
let serverClockOffsetMs = 0;
let rttMs = 0;
let clockSyncInterval = null;
let clockSyncBurstTimers = [];

// Host heartbeat timer
let hostHeartbeatInterval = null;

// Chat & UI state
let currentReplyTo = null;
let isSidebarMinimized = false;
let unreadMessagesCount = 0;
let typingPeers = new Map(); // clientId -> { username, expiresAt }
let typingCleanupInterval = null;
let localTypingActive = false;
let localTypingIdleTimer = null;
let lastTypingSentAt = 0;
let lastReactionSentAt = 0;
let countdownTickTimer = null;
let activeCountdownTargetMs = 0;
let currentRoomWallpaper = (typeof localStorage !== 'undefined' && localStorage.getItem('storm_room_wallpaper')) || 'room-bg-theme';
if (!ROOM_WALLPAPERS.some(w => w.id === currentRoomWallpaper)) {
  currentRoomWallpaper = 'room-bg-theme';
}
let reactionsEnabled = typeof localStorage === 'undefined' || localStorage.getItem('storm_wt_reactions_enabled') !== '0';

// Docking, observers & global listeners (all cleaned up on leaveWatchRoom)
let modalClassObserver = null;
let wrapperChildObserver = null;
let globalListenersAttached = false;
let hudHideTimer = null;
let lastIframeMsgSig = '';
let lastIframeMsgTs = 0;

// Unified PlayerSyncAdapter state (video + iframe)
const adapter = {
  mode: null, // 'video' | 'iframe' | null
  el: null,
  cleanupListeners: null,
  lastKnownTime: 0,
  lastKnownDuration: 0,
  lastKnownPlaying: false,
  lastKnownRate: 1,
  lastKnownBuffering: false,
  lastTelemetryAt: 0,
  remoteSuppressUntil: 0,
  pendingRemoteTargetTime: null,
  pendingRemoteAction: null,
  remoteSafetyTimer: null,
  lastAppliedSeq: 0,
  roomBaseRate: 1,
  pendingInitialSync: null,
  nudgeResetTimer: null
};

// GPU-composited reaction pool state
const reactionPool = {
  stage: null,
  nodes: [],
  cursor: 0,
  burstMap: new Map(), // emoji -> { node, count, timer, lastAt }
  reducedToastTimer: null
};

// ==========================================================================
// HOST SECRET STORAGE HELPERS
// ==========================================================================
function saveHostSecret(code, secret) {
  if (!code || !secret) return;
  const norm = String(code).toUpperCase().trim();
  hostSecretsMap.set(norm, secret);
  try {
    sessionStorage.setItem(`storm_wt_host_secret_${norm}`, secret);
  } catch (_) { /* storm-monolith handled */ void _; }
}

function getHostSecret(code) {
  if (!code) return null;
  const norm = String(code).toUpperCase().trim();
  if (hostSecretsMap.has(norm)) return hostSecretsMap.get(norm);
  try {
    const stored = sessionStorage.getItem(`storm_wt_host_secret_${norm}`);
    if (stored) {
      hostSecretsMap.set(norm, stored);
      return stored;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return null;
}

function clearHostSecret(code) {
  if (!code) return;
  const norm = String(code).toUpperCase().trim();
  hostSecretsMap.delete(norm);
  try {
    sessionStorage.removeItem(`storm_wt_host_secret_${norm}`);
  } catch (_) { /* storm-monolith handled */ void _; }
}

// ==========================================================================
// PUBLIC ACCESSORS
// ==========================================================================
export function getActiveRoom() {
  return currentRoom;
}

export function isUserHost() {
  return Boolean(isHost);
}

export function isApplyingRemoteWatchSync() {
  return Date.now() < adapter.remoteSuppressUntil || adapter.pendingRemoteAction !== null;
}

export function getWatchRoomSyncState() {
  return {
    connected: Boolean(ws && ws.readyState === WebSocket.OPEN),
    roomCode: currentRoom?.code || null,
    isHost,
    controlMode: currentRoom?.controlMode || 'host_only',
    isLocked: Boolean(currentRoom?.isLocked),
    mode: adapter.mode,
    rttMs: Math.round(rttMs),
    clockOffsetMs: Math.round(serverClockOffsetMs),
    lastKnownTime: adapter.lastKnownTime,
    lastKnownPlaying: adapter.lastKnownPlaying,
    lastKnownRate: adapter.lastKnownRate
  };
}

function canControlPlayback() {
  if (!currentRoom) return false;
  return Boolean(isHost || currentRoom.controlMode === 'everyone');
}

function sendWs(payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  try {
    ws.send(JSON.stringify(payload));
    return true;
  } catch (_) {
    return false;
  }
}

// ==========================================================================
// ROOM CREATION, JOINING, PUBLIC LIST, ADMIN API & LEAVE
// ==========================================================================
function resolveAuthToken() {
  try {
    const tkn = typeof getToken === 'function' ? getToken() : '';
    if (tkn) return String(tkn).trim();
  } catch (_) { /* storm-monolith handled */ void _; }
  if (typeof localStorage !== 'undefined') {
    return String(localStorage.getItem('storm_token') || localStorage.getItem('storm_auth_token') || '').trim();
  }
  return '';
}

export async function fetchWatchRoomsSnapshot() {
  try {
    const token = resolveAuthToken();
    const res = await fetch('/api/rooms/list', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) return { rooms: [], isAdmin: false, ttlMs: 0 };
    const data = await res.json();
    return {
      rooms: Array.isArray(data?.rooms) ? data.rooms : [],
      isAdmin: Boolean(data?.isAdmin),
      ttlMs: Number(data?.ttlMs) || 0
    };
  } catch (_) {
    return { rooms: [], isAdmin: false, ttlMs: 0 };
  }
}

export async function fetchPublicWatchRooms() {
  const snapshot = await fetchWatchRoomsSnapshot();
  return snapshot.rooms;
}

export async function adminRenameWatchRoom(code, title) {
  const normalizedCode = String(code || '').toUpperCase().trim();
  const normalizedTitle = String(title || '').trim();
  if (!normalizedCode) {
    return { ok: false, error: tr('wt_room_error', 'Ошибка кинозала') };
  }
  try {
    const token = resolveAuthToken();
    const res = await fetch(`/api/rooms/${encodeURIComponent(normalizedCode)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ title: normalizedTitle })
    });
    let data = {};
    try { data = await res.json(); } catch (_) { /* storm-monolith handled */ void _; }
    if (!res.ok) {
      return { ok: false, status: res.status, error: data?.error || tr('wt_room_error', 'Ошибка кинозала') };
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('storm:watch-rooms-changed'));
    }
    return { ok: true, ...data };
  } catch (err) {
    return { ok: false, error: err?.message || tr('wt_room_error', 'Ошибка кинозала') };
  }
}

export async function adminCloseWatchRoom(code) {
  const normalizedCode = String(code || '').toUpperCase().trim();
  if (!normalizedCode) {
    return { ok: false, error: tr('wt_room_error', 'Ошибка кинозала') };
  }
  try {
    const token = resolveAuthToken();
    const res = await fetch(`/api/rooms/${encodeURIComponent(normalizedCode)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    let data = {};
    try { data = await res.json(); } catch (_) { /* storm-monolith handled */ void _; }
    if (!res.ok) {
      return { ok: false, status: res.status, error: data?.error || tr('wt_room_error', 'Ошибка кинозала') };
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('storm:watch-rooms-changed'));
    }
    return { ok: true, ...data };
  } catch (err) {
    return { ok: false, error: err?.message || tr('wt_room_error', 'Ошибка кинозала') };
  }
}

export async function adminSweepInactiveRooms(mode = 'all_empty') {
  try {
    const token = resolveAuthToken();
    const res = await fetch('/api/rooms/sweep-inactive', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ mode: mode || 'all_empty' })
    });
    let data = {};
    try { data = await res.json(); } catch (_) { /* storm-monolith handled */ void _; }
    if (!res.ok) {
      return { ok: false, status: res.status, error: data?.error || tr('wt_room_error', 'Ошибка кинозала') };
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('storm:watch-rooms-changed'));
    }
    return { ok: true, ...data };
  } catch (err) {
    return { ok: false, error: err?.message || tr('wt_room_error', 'Ошибка кинозала') };
  }
}

export async function createWatchRoom(mediaItem, options = {}) {
  try {
    const user = getUser();
    const token = resolveAuthToken();
    const res = await fetch('/api/rooms/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        media: mediaItem || null,
        title: options?.title || '',
        isPrivate: Boolean(options?.isPrivate),
        controlMode: options?.controlMode === 'everyone' ? 'everyone' : 'host_only'
      })
    });

    if (!res.ok) {
      let errMsg = tr('wt_err_create_room', 'Не удалось создать кинозал');
      try {
        const errData = await res.json();
        if (errData?.error) errMsg = errData.error;
      } catch (_) { /* storm-monolith handled */ void _; }
      throw new Error(errMsg);
    }

    const data = await res.json();
    const code = String(data.code || '').toUpperCase().trim();
    if (!code) throw new Error(tr('wt_err_create_room', 'Не удалось создать кинозал'));

    if (data.hostSecret) {
      saveHostSecret(code, data.hostSecret);
    }

    isHost = true;
    isSidebarMinimized = false;
    connectWebSocket(code, user, mediaItem, { isReconnect: false });
    trackClientAction('room_host');
    return code;
  } catch (err) {
    showToast(err.message || tr('wt_err_create_room', 'Не удалось создать кинозал'), 'error');
    return null;
  }
}

export function joinWatchRoom(roomCode, mediaItem = null) {
  const code = String(roomCode || '').toUpperCase().trim().replace(/[^A-Z0-9-]/g, '');
  if (!code) {
    showToast(tr('wt_enter_room_code', 'Введите код комнаты'), 'warning');
    return;
  }

  isHost = false;
  isSidebarMinimized = false;
  const user = getUser();
  connectWebSocket(code, user, mediaItem, { isReconnect: false });
  trackClientAction('room_guest');
}

export function leaveWatchRoom({ silent = false, skipServerNotify = false } = {}) {
  const prevCode = activeRoomCode || currentRoom?.code || null;
  intentionalDisconnect = true;
  activeRoomCode = null;
  activeJoinMediaHint = null;
  reconnectAttempts = 0;
  serverRestartPending = false;

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  stopClockSync();
  stopHostHeartbeat();
  stopTypingTimers();
  clearCountdownOverlay();
  detachPlayerFromRoom();
  teardownRoomObserversAndHud();
  destroyReactionsStage();

  if (ws) {
    try {
      if (!skipServerNotify && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'leave_room', roomCode: prevCode }));
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    try {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.close(1000, 'Left watch room');
    } catch (_) { /* storm-monolith handled */ void _; }
    ws = null;
  }

  if (prevCode) {
    clearHostSecret(prevCode);
  }

  currentRoom = null;
  isHost = false;
  myClientId = null;
  currentReplyTo = null;
  isSidebarMinimized = false;
  unreadMessagesCount = 0;
  adapter.lastAppliedSeq = 0;
  adapter.pendingInitialSync = null;
  adapter.lastKnownTime = 0;
  adapter.lastKnownDuration = 0;
  adapter.lastKnownPlaying = false;
  adapter.lastKnownRate = 1;
  adapter.lastKnownBuffering = false;
  adapter.roomBaseRate = 1;

  restoreSidebarToBody();
  renderRoomUi(null);

  if (!silent) {
    showToast(tr('wt_left_room', 'Вы покинули кинозал'), 'info');
  }
}

// ==========================================================================
// WEBSOCKET CONNECTION & AUTO-RECONNECT (P0-906, P2-901)
// ==========================================================================
function connectWebSocket(roomCode, user, mediaItem, { isReconnect = false } = {}) {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  if (ws) {
    try {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.close(1000, 'Reconnecting');
    } catch (_) { /* storm-monolith handled */ void _; }
    ws = null;
  }

  intentionalDisconnect = false;
  activeRoomCode = roomCode;
  if (mediaItem) activeJoinMediaHint = mediaItem;

  const wsUrl = resolveWebSocketUrl();
  updateSyncStatus(isReconnect ? 'reconnecting' : 'syncing');

  let socket;
  try {
    socket = new WebSocket(wsUrl);
  } catch (err) {
    console.error('[WatchTogether] WebSocket init error:', err);
    scheduleReconnect();
    return;
  }
  ws = socket;

  socket.onopen = () => {
    if (ws !== socket) return;
    reconnectAttempts = 0;
    serverRestartPending = false;

    const latestUser = getUser() || user || null;
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('storm_token') : null;
    const hostSecret = getHostSecret(roomCode);

    sendWs({
      type: 'join_room',
      roomCode,
      token: token || undefined,
      hostSecret: hostSecret || undefined,
      user: latestUser
        ? { id: latestUser.id, username: latestUser.username, avatar: latestUser.avatar }
        : { username: tr('wt_guest', 'Гость') }
    });
  };

  socket.onmessage = (event) => {
    if (ws !== socket) return;
    try {
      const data = JSON.parse(event.data);
      handleSocketMessage(data);
    } catch (err) {
      console.error('[WatchTogether] WS parse error:', err);
    }
  };

  socket.onclose = (ev) => {
    if (ws !== socket) return;
    stopClockSync();
    stopHostHeartbeat();

    if (intentionalDisconnect || !activeRoomCode) {
      updateSyncStatus('disconnected');
      return;
    }

    const isRestart = serverRestartPending || ev?.code === 1012;
    updateSyncStatus('reconnecting');
    scheduleReconnect({ instantRestart: isRestart });
  };

  socket.onerror = () => {
    if (ws !== socket) return;
    updateSyncStatus('reconnecting');
  };
}

function scheduleReconnect({ instantRestart = false } = {}) {
  if (intentionalDisconnect || !activeRoomCode) return;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  let delayMs;
  if (instantRestart) {
    delayMs = 2000;
  } else {
    const idx = Math.min(reconnectAttempts, RECONNECT_DELAYS_MS.length - 1);
    const base = RECONNECT_DELAYS_MS[idx];
    const jitter = 0.85 + Math.random() * 0.3;
    delayMs = Math.round(base * jitter);
    reconnectAttempts += 1;
  }

  updateSyncStatus('reconnecting');
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (intentionalDisconnect || !activeRoomCode) return;
    connectWebSocket(activeRoomCode, getUser(), activeJoinMediaHint, { isReconnect: true });
  }, delayMs);
}

// ==========================================================================
// NTP CLOCK SYNC (P0-903)
// ==========================================================================
function sendClockPing() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  sendWs({ type: 'sync_ping', clientTs: Date.now() });
}

function startClockSync() {
  stopClockSync();
  clockSamples = [];
  // 3 rapid samples on join for accurate median offset
  [0, 250, 550].forEach(delay => {
    const tmr = setTimeout(() => sendClockPing(), delay);
    clockSyncBurstTimers.push(tmr);
  });
  clockSyncInterval = setInterval(() => {
    sendClockPing();
  }, CLOCK_SYNC_INTERVAL_MS);
}

function stopClockSync() {
  clockSyncBurstTimers.forEach(tmr => clearTimeout(tmr));
  clockSyncBurstTimers = [];
  if (clockSyncInterval) {
    clearInterval(clockSyncInterval);
    clockSyncInterval = null;
  }
}

function handleSyncPong(data) {
  const now = Date.now();
  const clientTs = Number(data.clientTs);
  const serverTs = Number(data.serverTs);
  if (!Number.isFinite(clientTs) || !Number.isFinite(serverTs)) return;

  const sampleRtt = Math.max(0, now - clientTs);
  const sampleOffset = serverTs - (clientTs + sampleRtt / 2);

  clockSamples.push({ rtt: sampleRtt, offset: sampleOffset });
  if (clockSamples.length > 7) clockSamples.shift();

  const sortedByRtt = [...clockSamples].sort((a, b) => a.rtt - b.rtt);
  const bestCount = Math.max(1, Math.ceil(sortedByRtt.length / 2));
  const bestHalf = sortedByRtt.slice(0, bestCount);
  const sortedOffsets = bestHalf.map(s => s.offset).sort((a, b) => a - b);
  const mid = Math.floor(sortedOffsets.length / 2);

  serverClockOffsetMs = sortedOffsets.length % 2 === 1
    ? sortedOffsets[mid]
    : (sortedOffsets[mid - 1] + sortedOffsets[mid]) / 2;
  rttMs = bestHalf[0].rtt;

  updateSyncStatus('synced');
}

// ==========================================================================
// HOST HEARTBEAT (4s)
// ==========================================================================
function startHostHeartbeat() {
  stopHostHeartbeat();
  hostHeartbeatInterval = setInterval(() => {
    if (!currentRoom || !isHost || !ws || ws.readyState !== WebSocket.OPEN) return;
    const snap = readLocalPlaybackSnapshot();
    if (!snap.hasLiveSource) return;
    sendWs({
      type: 'sync_playback',
      roomCode: currentRoom.code,
      isPlaying: snap.isPlaying,
      currentTime: snap.currentTime,
      playbackRate: snap.playbackRate,
      reason: 'heartbeat'
    });
  }, HOST_HEARTBEAT_MS);
}

function stopHostHeartbeat() {
  if (hostHeartbeatInterval) {
    clearInterval(hostHeartbeatInterval);
    hostHeartbeatInterval = null;
  }
}

// ==========================================================================
// UNIFIED PLAYER SYNC ADAPTER: <video> + <iframe> (P0-902, P0-903)
// ==========================================================================
function clearRemoteSuppression() {
  adapter.remoteSuppressUntil = 0;
  adapter.pendingRemoteTargetTime = null;
  adapter.pendingRemoteAction = null;
  if (adapter.remoteSafetyTimer) {
    clearTimeout(adapter.remoteSafetyTimer);
    adapter.remoteSafetyTimer = null;
  }
}

function beginRemoteSuppression(action, targetTime = null, timeoutMs = 1500) {
  adapter.remoteSuppressUntil = Math.max(adapter.remoteSuppressUntil, Date.now() + timeoutMs);
  adapter.pendingRemoteAction = action;
  adapter.pendingRemoteTargetTime = typeof targetTime === 'number' && Number.isFinite(targetTime) ? targetTime : null;
  if (adapter.remoteSafetyTimer) clearTimeout(adapter.remoteSafetyTimer);
  adapter.remoteSafetyTimer = setTimeout(() => {
    clearRemoteSuppression();
  }, timeoutMs);
}

function maybeClearRemoteSuppression(eventType, actualTime) {
  if (!adapter.pendingRemoteAction) return;
  if (eventType === 'seeked' && adapter.pendingRemoteTargetTime !== null) {
    if (Math.abs((Number(actualTime) || 0) - adapter.pendingRemoteTargetTime) <= 1.25) {
      adapter.pendingRemoteTargetTime = null;
      adapter.pendingRemoteAction = null;
      adapter.remoteSuppressUntil = Math.min(adapter.remoteSuppressUntil, Date.now() + 250);
    }
  } else if (eventType === 'play' && (adapter.pendingRemoteAction === 'play' || adapter.pendingRemoteAction === 'sync')) {
    adapter.pendingRemoteAction = null;
    adapter.remoteSuppressUntil = Math.min(adapter.remoteSuppressUntil, Date.now() + 250);
  } else if (eventType === 'pause' && (adapter.pendingRemoteAction === 'pause' || adapter.pendingRemoteAction === 'sync')) {
    adapter.pendingRemoteAction = null;
    adapter.remoteSuppressUntil = Math.min(adapter.remoteSuppressUntil, Date.now() + 250);
  }
}

function postCommandToIframe(iframeEl, cmd) {
  if (!iframeEl || !iframeEl.contentWindow) return false;
  try {
    iframeEl.contentWindow.postMessage(cmd, '*');
    return true;
  } catch (_) {
    return false;
  }
}

function findCurrentPlayerElement() {
  if (typeof document === 'undefined') return null;
  const video = document.getElementById('storm-video-player') || document.querySelector('#cinema-player-wrapper video');
  if (video) return video;
  const iframe = document.querySelector('#cinema-player-wrapper iframe.cinema-player-iframe, #cinema-player-wrapper iframe, .cinema-player-iframe');
  if (iframe) return iframe;
  return null;
}

function readLocalPlaybackSnapshot() {
  if (adapter.mode === 'video' && adapter.el && adapter.el.isConnected) {
    const v = adapter.el;
    return {
      hasLiveSource: v.readyState >= 1 || v.currentTime > 0,
      isPlaying: !v.paused,
      currentTime: Number.isFinite(v.currentTime) ? v.currentTime : adapter.lastKnownTime,
      playbackRate: clampRate(v.playbackRate)
    };
  }
  if (adapter.mode === 'iframe' && adapter.el && adapter.el.isConnected) {
    const fresh = adapter.lastTelemetryAt > 0 && (Date.now() - adapter.lastTelemetryAt) < 15000;
    return {
      hasLiveSource: fresh,
      isPlaying: adapter.lastKnownPlaying,
      currentTime: adapter.lastKnownTime,
      playbackRate: clampRate(adapter.lastKnownRate)
    };
  }
  const fallbackPb = currentRoom?.playback;
  return {
    hasLiveSource: false,
    isPlaying: Boolean(fallbackPb?.isPlaying),
    currentTime: Number(fallbackPb?.currentTime) || adapter.lastKnownTime || 0,
    playbackRate: clampRate(fallbackPb?.playbackRate || adapter.lastKnownRate || 1)
  };
}

export function detachPlayerFromRoom() {
  if (typeof adapter.cleanupListeners === 'function') {
    try {
      adapter.cleanupListeners();
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  adapter.cleanupListeners = null;
  adapter.mode = null;
  adapter.el = null;
  clearRemoteSuppression();
  if (adapter.nudgeResetTimer) {
    clearTimeout(adapter.nudgeResetTimer);
    adapter.nudgeResetTimer = null;
  }
}

export function attachPlayerToRoom(videoOrIframeEl = null) {
  const target = videoOrIframeEl || findCurrentPlayerElement();
  if (!target) return false;
  if (adapter.el === target && adapter.cleanupListeners) {
    // Already attached; hydrate pending initial sync if ready
    tryHydratePendingSync();
    return true;
  }

  detachPlayerFromRoom();
  const tagName = String(target.tagName || '').toUpperCase();

  if (tagName === 'VIDEO') {
    adapter.mode = 'video';
    adapter.el = target;

    const onPlay = () => {
      adapter.lastKnownPlaying = true;
      adapter.lastKnownTime = target.currentTime || 0;
      adapter.lastKnownRate = clampRate(target.playbackRate);
      adapter.lastTelemetryAt = Date.now();
      maybeClearRemoteSuppression('play', target.currentTime);
      if (isApplyingRemoteWatchSync() || !currentRoom || !canControlPlayback()) return;
      broadcastPlaybackState(true, target.currentTime, target.playbackRate, 'play');
    };

    const onPause = () => {
      adapter.lastKnownPlaying = false;
      adapter.lastKnownTime = target.currentTime || 0;
      adapter.lastTelemetryAt = Date.now();
      maybeClearRemoteSuppression('pause', target.currentTime);
      if (isApplyingRemoteWatchSync() || !currentRoom || !canControlPlayback()) return;
      broadcastPlaybackState(false, target.currentTime, target.playbackRate, 'pause');
    };

    const onSeeked = () => {
      adapter.lastKnownTime = target.currentTime || 0;
      adapter.lastTelemetryAt = Date.now();
      maybeClearRemoteSuppression('seeked', target.currentTime);
      if (isApplyingRemoteWatchSync() || !currentRoom || !canControlPlayback()) return;
      broadcastPlaybackState(!target.paused, target.currentTime, target.playbackRate, 'seek');
    };

    const onRateChange = () => {
      adapter.lastKnownRate = clampRate(target.playbackRate);
      if (isApplyingRemoteWatchSync() || !currentRoom || !canControlPlayback()) return;
      // Only broadcast explicit user speed changes (not micro-sync nudges)
      if (Math.abs(adapter.lastKnownRate - adapter.roomBaseRate) > 0.12) {
        adapter.roomBaseRate = adapter.lastKnownRate;
        broadcastPlaybackState(!target.paused, target.currentTime, adapter.lastKnownRate, 'rate');
      }
    };

    const onTimeUpdate = () => {
      adapter.lastKnownTime = Number.isFinite(target.currentTime) ? target.currentTime : adapter.lastKnownTime;
      adapter.lastKnownDuration = Number.isFinite(target.duration) ? target.duration : adapter.lastKnownDuration;
      adapter.lastKnownPlaying = !target.paused;
      adapter.lastKnownRate = clampRate(target.playbackRate);
      adapter.lastTelemetryAt = Date.now();
    };

    const onWaiting = () => {
      adapter.lastKnownBuffering = true;
      sendBufferStatus(true, computeVideoBufferPercent(target));
    };

    const onPlaying = () => {
      if (adapter.lastKnownBuffering) {
        adapter.lastKnownBuffering = false;
        sendBufferStatus(false, computeVideoBufferPercent(target));
      }
    };

    const onLoadedMetadata = () => {
      adapter.lastKnownDuration = Number.isFinite(target.duration) ? target.duration : 0;
      tryHydratePendingSync();
    };

    target.addEventListener('play', onPlay);
    target.addEventListener('pause', onPause);
    target.addEventListener('seeked', onSeeked);
    target.addEventListener('ratechange', onRateChange);
    target.addEventListener('timeupdate', onTimeUpdate);
    target.addEventListener('waiting', onWaiting);
    target.addEventListener('playing', onPlaying);
    target.addEventListener('loadedmetadata', onLoadedMetadata);

    adapter.cleanupListeners = () => {
      target.removeEventListener('play', onPlay);
      target.removeEventListener('pause', onPause);
      target.removeEventListener('seeked', onSeeked);
      target.removeEventListener('ratechange', onRateChange);
      target.removeEventListener('timeupdate', onTimeUpdate);
      target.removeEventListener('waiting', onWaiting);
      target.removeEventListener('playing', onPlaying);
      target.removeEventListener('loadedmetadata', onLoadedMetadata);
    };

    if (target.readyState >= 1) {
      tryHydratePendingSync();
    }
    return true;
  }

  if (tagName === 'IFRAME') {
    adapter.mode = 'iframe';
    adapter.el = target;
    adapter.lastTelemetryAt = 0;

    const onLoad = () => {
      setTimeout(() => {
        if (adapter.el === target) tryHydratePendingSync();
      }, 650);
    };

    target.addEventListener('load', onLoad);
    adapter.cleanupListeners = () => {
      target.removeEventListener('load', onLoad);
    };

    return true;
  }

  return false;
}

function computeVideoBufferPercent(video) {
  try {
    if (!video || !video.buffered || !video.buffered.length || !video.duration) return 0;
    const end = video.buffered.end(video.buffered.length - 1);
    return clamp(Math.round((end / video.duration) * 100), 0, 100);
  } catch (_) {
    return 0;
  }
}

function sendBufferStatus(isBuffering, bufferPercent = 0) {
  if (!currentRoom || !ws || ws.readyState !== WebSocket.OPEN) return;
  sendWs({
    type: 'buffer_status',
    roomCode: currentRoom.code,
    isBuffering: Boolean(isBuffering),
    bufferPercent: clamp(Number(bufferPercent) || 0, 0, 100),
    latencyMs: Math.round(rttMs)
  });
}

export function handleIframeSyncTelemetry(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type !== 'STORM_IFRAME_TIME' && msg.type !== 'STORM_IFRAME_STATE') return;

  // Deduplicate if both player.js and internal window listener pass the exact same event
  const sig = `${msg.type}:${msg.event || ''}:${msg.ts || ''}:${Math.round((Number(msg.currentTime) || 0) * 20)}:${msg.paused ? 1 : 0}`;
  const now = Date.now();
  if (sig === lastIframeMsgSig && now - lastIframeMsgTs < 80) return;
  lastIframeMsgSig = sig;
  lastIframeMsgTs = now;

  if (currentRoom && (!adapter.el || !adapter.el.isConnected)) {
    const iframeEl = document.querySelector('#cinema-player-wrapper iframe.cinema-player-iframe, #cinema-player-wrapper iframe, .cinema-player-iframe');
    if (iframeEl) attachPlayerToRoom(iframeEl);
  }

  const curTime = Number(msg.currentTime);
  if (Number.isFinite(curTime) && curTime >= 0) {
    adapter.lastKnownTime = curTime;
  }
  const dur = Number(msg.duration);
  if (Number.isFinite(dur) && dur > 0) {
    adapter.lastKnownDuration = dur;
  }
  if (typeof msg.paused === 'boolean') {
    adapter.lastKnownPlaying = !msg.paused;
  }
  if (Number.isFinite(Number(msg.playbackRate)) && Number(msg.playbackRate) > 0) {
    adapter.lastKnownRate = clampRate(msg.playbackRate);
  }
  adapter.lastTelemetryAt = now;

  if (adapter.pendingInitialSync && (adapter.lastKnownDuration > 0 || adapter.lastKnownTime > 0 || msg.type === 'STORM_IFRAME_STATE')) {
    tryHydratePendingSync();
  }

  if (msg.type === 'STORM_IFRAME_STATE' && currentRoom) {
    const ev = String(msg.event || '');
    maybeClearRemoteSuppression(ev, adapter.lastKnownTime);

    if (ev === 'waiting' || ev === 'playing') {
      const nextBuf = ev === 'waiting' || Boolean(msg.buffering);
      if (nextBuf !== adapter.lastKnownBuffering) {
        adapter.lastKnownBuffering = nextBuf;
        sendBufferStatus(nextBuf, nextBuf ? 0 : 100);
      }
      return;
    }

    if (ev === 'play' || ev === 'pause' || ev === 'seeked' || ev === 'ratechange') {
      if (isApplyingRemoteWatchSync() || !canControlPlayback()) return;
      const reason = ev === 'seeked' ? 'seek' : (ev === 'ratechange' ? 'rate' : ev);
      if (reason === 'rate') {
        if (Math.abs(adapter.lastKnownRate - adapter.roomBaseRate) <= 0.12) return;
        adapter.roomBaseRate = adapter.lastKnownRate;
      }
      broadcastPlaybackState(adapter.lastKnownPlaying, adapter.lastKnownTime, adapter.lastKnownRate, reason);
    }
  }
}

function tryHydratePendingSync() {
  if (!adapter.pendingInitialSync || !currentRoom) return;
  if (!adapter.el || !adapter.el.isConnected) return;
  if (adapter.mode === 'video' && adapter.el.readyState < 1) return;

  const pending = adapter.pendingInitialSync;
  adapter.pendingInitialSync = null;
  applyRemotePlaybackSync({ ...pending, reason: pending.reason || 'init' });
}

function broadcastPlaybackState(isPlaying, currentTime, playbackRate = 1, reason = 'sync') {
  if (!currentRoom || !ws || ws.readyState !== WebSocket.OPEN) return;
  if (!canControlPlayback()) return;
  const safeTime = Number.isFinite(Number(currentTime)) ? Math.max(0, Number(currentTime)) : 0;
  const safeRate = clampRate(playbackRate);
  currentRoom.playback = {
    ...(currentRoom.playback || {}),
    isPlaying: Boolean(isPlaying),
    currentTime: safeTime,
    playbackRate: safeRate,
    updatedAt: Date.now()
  };
  sendWs({
    type: 'sync_playback',
    roomCode: currentRoom.code,
    isPlaying: Boolean(isPlaying),
    currentTime: safeTime,
    playbackRate: safeRate,
    reason
  });
}

function applyRemotePlaybackSync(data) {
  if (!data || !currentRoom) return;

  const incomingSeq = Number(data.seq);
  if (Number.isFinite(incomingSeq) && incomingSeq > 0) {
    if (incomingSeq < adapter.lastAppliedSeq && data.reason !== 'init') return;
    adapter.lastAppliedSeq = incomingSeq;
  }

  // Skip self-originated playback updates (except synchronized ready_start)
  if (data.actor && data.actor.clientId && data.actor.clientId === myClientId && data.reason !== 'ready_start') {
    return;
  }

  const roomRate = clampRate(data.playbackRate || 1);
  adapter.roomBaseRate = roomRate;
  const baseTime = Number.isFinite(Number(data.currentTime)) ? Math.max(0, Number(data.currentTime)) : 0;
  const isPlaying = Boolean(data.isPlaying);
  const serverNow = Date.now() + serverClockOffsetMs;
  const refTs = Number(data.updatedAt || data.serverTime || serverNow);
  const elapsedSec = isPlaying ? clamp((serverNow - refTs) / 1000, 0, 30) : 0;
  const expectedTime = Math.max(0, baseTime + roomRate * elapsedSec);

  currentRoom.playback = {
    isPlaying,
    currentTime: expectedTime,
    playbackRate: roomRate,
    seq: Number.isFinite(incomingSeq) ? incomingSeq : adapter.lastAppliedSeq,
    updatedAt: refTs
  };

  // Auto-discover player if not attached yet
  if (!adapter.el || !adapter.el.isConnected) {
    attachPlayerToRoom();
  }

  const playerReady = Boolean(
    adapter.el &&
    adapter.el.isConnected &&
    (adapter.mode === 'video' ? adapter.el.readyState >= 1 : (adapter.lastTelemetryAt > 0 || data.reason !== 'init'))
  );

  if (!playerReady) {
    adapter.pendingInitialSync = { ...data, currentTime: baseTime, updatedAt: refTs, playbackRate: roomRate, isPlaying };
    adapter.lastKnownTime = expectedTime;
    adapter.lastKnownPlaying = isPlaying;
    adapter.lastKnownRate = roomRate;
    updateSyncStatus('syncing');
    return;
  }

  const localTime = adapter.mode === 'video' ? (adapter.el.currentTime || 0) : adapter.lastKnownTime;
  const localPlaying = adapter.mode === 'video' ? !adapter.el.paused : adapter.lastKnownPlaying;
  const drift = expectedTime - localTime;
  const absDrift = Math.abs(drift);
  const forceSeek = data.reason === 'seek' || data.reason === 'init' || data.reason === 'ready_start';

  // 3-Tier Smooth Sync (P0-903)
  if (!forceSeek && absDrift <= 0.18) {
    // Tier 1: Deadband (<= 0.18s) - zero seek, restore base playbackRate
    if (adapter.nudgeResetTimer) {
      clearTimeout(adapter.nudgeResetTimer);
      adapter.nudgeResetTimer = null;
    }
    applyRateAndPlayState(roomRate, isPlaying, localPlaying);
    updateSyncStatus('synced');
    return;
  }

  if (!forceSeek && isPlaying && absDrift > 0.18 && absDrift <= 1.8) {
    // Tier 2: Smooth micro-sync via gentle playbackRate nudge (no stutter/rebuffering)
    const nudgedRate = Number(clamp(roomRate * (1 + drift * 0.08), roomRate * 0.94, roomRate * 1.06).toFixed(3));
    applyRateAndPlayState(nudgedRate, true, localPlaying);
    if (adapter.nudgeResetTimer) clearTimeout(adapter.nudgeResetTimer);
    adapter.nudgeResetTimer = setTimeout(() => {
      adapter.nudgeResetTimer = null;
      if (adapter.el && adapter.el.isConnected) {
        applyRateOnly(adapter.roomBaseRate);
      }
    }, 2500);
    updateSyncStatus('synced');
    return;
  }

  // Tier 3: Hard seek (> 1.8s drift, explicit seek, init, ready_start, or paused mismatch)
  if (adapter.nudgeResetTimer) {
    clearTimeout(adapter.nudgeResetTimer);
    adapter.nudgeResetTimer = null;
  }
  beginRemoteSuppression('sync', expectedTime, 1500);

  if (adapter.mode === 'video' && adapter.el) {
    try {
      adapter.el.playbackRate = roomRate;
      const maxDur = Number.isFinite(adapter.el.duration) && adapter.el.duration > 0 ? adapter.el.duration : expectedTime;
      adapter.el.currentTime = clamp(expectedTime, 0, maxDur);
      if (isPlaying && adapter.el.paused) {
        adapter.el.play().catch(() => {});
      } else if (!isPlaying && !adapter.el.paused) {
        adapter.el.pause();
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  } else if (adapter.mode === 'iframe' && adapter.el) {
    postCommandToIframe(adapter.el, {
      type: 'STORM_WT_CMD',
      action: 'sync',
      time: expectedTime,
      rate: roomRate,
      isPlaying
    });
  }

  adapter.lastKnownTime = expectedTime;
  adapter.lastKnownPlaying = isPlaying;
  adapter.lastKnownRate = roomRate;
  updateSyncStatus('synced');
}

function applyRateOnly(rate) {
  const safeRate = clampRate(rate);
  if (adapter.mode === 'video' && adapter.el) {
    if (Math.abs((adapter.el.playbackRate || 1) - safeRate) > 0.004) {
      beginRemoteSuppression('rate', null, 600);
      try { adapter.el.playbackRate = safeRate; } catch (_) { /* storm-monolith handled */ void _; }
    }
  } else if (adapter.mode === 'iframe' && adapter.el) {
    if (Math.abs((adapter.lastKnownRate || 1) - safeRate) > 0.004) {
      beginRemoteSuppression('rate', null, 600);
      postCommandToIframe(adapter.el, { type: 'STORM_WT_CMD', action: 'rate', rate: safeRate });
    }
  }
  adapter.lastKnownRate = safeRate;
}

function applyRateAndPlayState(rate, targetPlaying, localPlaying) {
  const safeRate = clampRate(rate);
  const needPlayToggle = targetPlaying !== localPlaying;
  const needRateUpdate = Math.abs((adapter.mode === 'video' ? (adapter.el?.playbackRate || 1) : adapter.lastKnownRate) - safeRate) > 0.004;
  if (!needPlayToggle && !needRateUpdate) return;

  beginRemoteSuppression(needPlayToggle ? (targetPlaying ? 'play' : 'pause') : 'rate', null, 900);

  if (adapter.mode === 'video' && adapter.el) {
    if (needRateUpdate) {
      try { adapter.el.playbackRate = safeRate; } catch (_) { /* storm-monolith handled */ void _; }
    }
    if (targetPlaying && adapter.el.paused) {
      adapter.el.play().catch(() => {});
    } else if (!targetPlaying && !adapter.el.paused) {
      adapter.el.pause();
    }
  } else if (adapter.mode === 'iframe' && adapter.el) {
    if (needPlayToggle) {
      postCommandToIframe(adapter.el, {
        type: 'STORM_WT_CMD',
        action: targetPlaying ? 'play' : 'pause',
        rate: safeRate,
        isPlaying: targetPlaying
      });
    } else if (needRateUpdate) {
      postCommandToIframe(adapter.el, {
        type: 'STORM_WT_CMD',
        action: 'rate',
        rate: safeRate
      });
    }
  }
  adapter.lastKnownPlaying = targetPlaying;
  adapter.lastKnownRate = safeRate;
}

// ==========================================================================
// EPISODE & MEDIA CHANGE BROADCASTS
// ==========================================================================
export function broadcastEpisodeSync(seasonOrData, episode, voiceoverId = '', voiceoverName = '', playerId = '') {
  if (!ws || ws.readyState !== WebSocket.OPEN || !currentRoom) return;
  if (!canControlPlayback()) return;

  let payload;
  if (seasonOrData && typeof seasonOrData === 'object') {
    payload = {
      type: 'sync_episode',
      roomCode: currentRoom.code,
      season: Number(seasonOrData.season) || 1,
      episode: Number(seasonOrData.episode) || 1,
      voiceoverId: seasonOrData.voiceoverId ?? null,
      voiceoverName: String(seasonOrData.voiceoverName || ''),
      playerId: seasonOrData.playerId ?? null
    };
  } else {
    payload = {
      type: 'sync_episode',
      roomCode: currentRoom.code,
      season: Number(seasonOrData) || 1,
      episode: Number(episode) || 1,
      voiceoverId: voiceoverId || null,
      voiceoverName: String(voiceoverName || ''),
      playerId: playerId || null
    };
  }

  currentRoom.episodeState = {
    season: payload.season,
    episode: payload.episode,
    voiceoverId: payload.voiceoverId,
    voiceoverName: payload.voiceoverName,
    playerId: payload.playerId
  };
  adapter.lastKnownTime = 0;
  sendWs(payload);
}

export function broadcastMediaChange(media) {
  if (!ws || ws.readyState !== WebSocket.OPEN || !currentRoom || !isHost) return false;
  sendWs({
    type: 'change_media',
    roomCode: currentRoom.code,
    media: media || null
  });
  return true;
}

// ==========================================================================
// HOST MODERATION & READY CHECK ACTIONS (P1-904)
// ==========================================================================
export function setWatchRoomControlMode(mode) {
  if (!currentRoom || !isHost) return;
  const next = mode === 'everyone' ? 'everyone' : 'host_only';
  sendWs({ type: 'set_control_mode', roomCode: currentRoom.code, controlMode: next });
}

export function toggleWatchRoomLock() {
  if (!currentRoom || !isHost) return;
  sendWs({ type: 'toggle_room_lock', roomCode: currentRoom.code, isLocked: !currentRoom.isLocked });
}

export function transferWatchRoomHost(targetClientId) {
  if (!currentRoom || !isHost || !targetClientId) return;
  sendWs({ type: 'transfer_host', roomCode: currentRoom.code, targetClientId });
}

export function kickWatchRoomParticipant(targetClientId) {
  if (!currentRoom || !isHost || !targetClientId) return;
  sendWs({ type: 'kick_participant', roomCode: currentRoom.code, targetClientId });
}

export function sendReadyCheck(cancel = false) {
  if (!currentRoom || !isHost) return;
  sendWs({ type: 'ready_check', roomCode: currentRoom.code, cancel: Boolean(cancel) });
}

export function respondReadyCheck(ready) {
  if (!currentRoom) return;
  sendWs({ type: 'ready_response', roomCode: currentRoom.code, ready: Boolean(ready) });
}

export function pinRoomChatMessage(messageId) {
  if (!currentRoom || !isHost || !messageId) return;
  sendWs({ type: 'pin_chat_message', roomCode: currentRoom.code, messageId });
}

export function unpinRoomChatMessage() {
  if (!currentRoom || !isHost) return;
  sendWs({ type: 'unpin_chat_message', roomCode: currentRoom.code });
}

export function sendRoomChatMessage(text, replyTo = null) {
  if (!ws || ws.readyState !== WebSocket.OPEN || !currentRoom) return;
  const clean = String(text || '').trim().slice(0, 500);
  if (!clean) return;

  stopLocalTypingSignal();
  sendWs({
    type: 'chat_message',
    roomCode: currentRoom.code,
    text: clean,
    replyTo: replyTo ? {
      id: replyTo.id,
      username: replyTo.username,
      text: String(replyTo.text || '').slice(0, 140)
    } : null
  });
}

export function deleteRoomChatMessage(messageId) {
  if (!ws || ws.readyState !== WebSocket.OPEN || !currentRoom || !messageId) return;
  sendWs({
    type: 'delete_chat_message',
    roomCode: currentRoom.code,
    messageId
  });
}

// ==========================================================================
// WEBSOCKET INCOMING MESSAGE ROUTER
// ==========================================================================
function handleSocketMessage(data) {
  if (!data || typeof data !== 'object') return;

  switch (data.type) {
    case 'sync_pong':
      handleSyncPong(data);
      break;

    case 'server_restarting':
      serverRestartPending = true;
      updateSyncStatus('reconnecting');
      showToast(tr('wt_server_restarting', 'Сервер перезапускается - переподключение...'), 'info');
      break;

    case 'room_joined': {
      myClientId = data.clientId || null;
      isHost = Boolean(data.isHost);
      const msgs = Array.isArray(data.messages) ? data.messages.slice(-MAX_CHAT_MESSAGES) : [];
      const roomTitle = String(data.room?.title || data.room?.name || data.title || '').trim();
      currentRoom = {
        code: data.roomCode || data.room?.code || activeRoomCode,
        title: roomTitle,
        name: roomTitle,
        media: data.media || data.room?.media || activeJoinMediaHint || null,
        participants: Array.isArray(data.participants) ? data.participants : [],
        messages: msgs,
        playback: data.playback || data.room?.playback || { isPlaying: false, currentTime: 0, playbackRate: 1, seq: 1 },
        episodeState: data.episodeState || data.room?.episodeState || { season: 1, episode: 1, voiceoverId: null, voiceoverName: '', playerId: null },
        controlMode: data.controlMode || data.room?.controlMode || 'host_only',
        isLocked: Boolean(data.isLocked ?? data.room?.isLocked),
        pinnedMessage: data.pinnedMessage ?? data.room?.pinnedMessage ?? null,
        readyCheck: data.readyCheck ?? data.room?.readyCheck ?? null
      };

      adapter.lastAppliedSeq = Number(currentRoom.playback?.seq) || 1;
      adapter.roomBaseRate = clampRate(currentRoom.playback?.playbackRate || 1);

      startClockSync();
      if (isHost) startHostHeartbeat();
      else stopHostHeartbeat();

      renderRoomUi(currentRoom);
      setupRoomObserversAndHud();
      syncWatchRoomDocking();
      updateSyncStatus('synced');

      showToast(tr('wt_joined_toast', 'Вы подключились к кинозалу {code}', { code: currentRoom.code }), 'success');

      // Open player modal if room has media and modal is not open yet
      if (currentRoom.media && !document.getElementById('cinema-modal')?.classList.contains('is-open')) {
        openPlayerModal(currentRoom.media);
      }

      // Immediately attach any already-mounted player & hydrate late-joiner state
      const attached = attachPlayerToRoom();
      if (!isHost && currentRoom.episodeState && (currentRoom.episodeState.season > 1 || currentRoom.episodeState.episode > 1 || currentRoom.episodeState.voiceoverId)) {
        window.dispatchEvent(new CustomEvent('storm:watch-room-episode-sync', { detail: currentRoom.episodeState }));
      }
      if (!isHost && currentRoom.playback && (currentRoom.playback.currentTime > 0 || currentRoom.playback.isPlaying)) {
        const initSyncData = {
          ...currentRoom.playback,
          serverTime: data.serverTime || Date.now(),
          reason: 'init'
        };
        if (attached) {
          applyRemotePlaybackSync(initSyncData);
        } else {
          adapter.pendingInitialSync = initSyncData;
        }
      }
      break;
    }

    case 'participant_update':
      if (!currentRoom) break;
      currentRoom.participants = Array.isArray(data.participants) ? data.participants : [];
      renderParticipants(currentRoom.participants);
      updateHostControlsUi();
      if (data.joinedUser && data.joinedUser.clientId !== myClientId) {
        showToast(tr('wt_user_joined', 'В кинозал вошёл: {name}', { name: data.joinedUser.username }), 'info');
      }
      break;

    case 'participant_status_updated':
    case 'room_buffer_sync':
      if (!currentRoom) break;
      if (Array.isArray(data.participants)) {
        currentRoom.participants = data.participants;
        renderParticipants(currentRoom.participants);
      }
      break;

    case 'playback_synced':
    case 'playback_sync':
      applyRemotePlaybackSync(data);
      break;

    case 'episode_synced':
      if (!currentRoom) break;
      currentRoom.episodeState = data.episodeState || {
        season: Number(data.season) || 1,
        episode: Number(data.episode) || 1,
        voiceoverId: data.voiceoverId ?? null,
        voiceoverName: data.voiceoverName || '',
        playerId: data.playerId ?? null
      };
      adapter.lastKnownTime = 0;
      if (data.actor?.clientId !== myClientId && data.episode) {
        const vo = data.voiceoverName ? ` (${data.voiceoverName})` : '';
        showToast(
          tr('wt_episode_switched', 'Переключение: Сезон {season}, Серия {episode}{vo}', {
            season: data.season || 1,
            episode: data.episode,
            vo
          }),
          'info'
        );
        window.dispatchEvent(new CustomEvent('storm:watch-room-episode-sync', { detail: data }));
      }
      break;

    case 'media_changed':
      if (!currentRoom) break;
      currentRoom.media = data.media || null;
      currentRoom.episodeState = data.episodeState || { season: 1, episode: 1, voiceoverId: null, voiceoverName: '', playerId: null };
      currentRoom.playback = data.playback || { isPlaying: false, currentTime: 0, playbackRate: 1, seq: 1 };
      adapter.lastKnownTime = 0;
      adapter.pendingInitialSync = null;
      updateRoomMediaCard(currentRoom.media);
      if (data.media && data.actor?.clientId !== myClientId) {
        showToast(tr('wt_media_changed', 'Новый релиз в кинозале: {title}', { title: data.media.title || 'Видео' }), 'info');
        openPlayerModal(data.media);
      }
      break;

    case 'chat_received':
    case 'chat_message': {
      if (!currentRoom || !data.message) break;
      const msg = data.message;
      // Avoid duplicates on reconnect
      if (currentRoom.messages.some(m => String(m.id) === String(msg.id))) break;
      currentRoom.messages.push(msg);
      while (currentRoom.messages.length > MAX_CHAT_MESSAGES) {
        currentRoom.messages.shift();
      }
      appendChatMessage(msg);
      break;
    }

    case 'chat_deleted': {
      if (!currentRoom) break;
      const targetId = String(data.messageId || '');
      currentRoom.messages = (currentRoom.messages || []).filter(m => String(m.id) !== targetId);
      const el = document.querySelector(`.watch-chat-msg[data-msg-id="${safeCssEscape(targetId)}"]`);
      if (el) {
        el.style.opacity = '0';
        el.style.transform = 'scale(0.92)';
        setTimeout(() => el.remove(), 180);
      }
      break;
    }

    case 'pinned_message_updated':
      if (!currentRoom) break;
      currentRoom.pinnedMessage = data.pinnedMessage || null;
      renderPinnedMessageBanner();
      break;

    case 'user_typing':
      if (!currentRoom || !data.clientId || data.clientId === myClientId) break;
      if (data.isTyping) {
        typingPeers.set(data.clientId, {
          username: String(data.username || 'Зритель').slice(0, 32),
          expiresAt: Date.now() + TYPING_PEER_EXPIRE_MS
        });
      } else {
        typingPeers.delete(data.clientId);
      }
      renderTypingIndicator();
      break;

    case 'live_reaction':
    case 'floating_reaction':
      renderFloatingReaction(data.emoji, data.username || data.user || '', {
        burstId: data.burstId,
        clientId: data.clientId
      });
      break;

    case 'control_mode_changed':
      if (!currentRoom) break;
      currentRoom.controlMode = data.controlMode === 'everyone' ? 'everyone' : 'host_only';
      updateHostControlsUi();
      showToast(
        currentRoom.controlMode === 'everyone'
          ? tr('wt_control_everyone_toast', 'Управление плеером открыто для всех')
          : tr('wt_control_host_toast', 'Управление плеером: только хост'),
        'info'
      );
      break;

    case 'room_lock_changed':
      if (!currentRoom) break;
      currentRoom.isLocked = Boolean(data.isLocked);
      updateHostControlsUi();
      showToast(
        currentRoom.isLocked
          ? tr('wt_room_locked_toast', 'Вход в кинозал закрыт')
          : tr('wt_room_unlocked_toast', 'Вход в кинозал открыт'),
        'info'
      );
      break;

    case 'host_changed': {
      if (!currentRoom) break;
      const wasHost = isHost;
      isHost = Boolean(myClientId && data.hostClientId === myClientId);
      if (Array.isArray(data.participants)) {
        currentRoom.participants = data.participants;
      }
      if (isHost && !wasHost) {
        startHostHeartbeat();
        showToast(tr('wt_became_host', 'Вы стали хостом кинозала!'), 'success');
      } else if (!isHost && wasHost) {
        stopHostHeartbeat();
        showToast(tr('wt_host_transferred', 'Новый хост: {name}', { name: data.hostName || 'Участник' }), 'info');
      } else if (data.hostName) {
        showToast(tr('wt_host_transferred', 'Новый хост: {name}', { name: data.hostName }), 'info');
      }
      renderParticipants(currentRoom.participants);
      updateHostControlsUi();
      renderPinnedMessageBanner();
      if (wasHost !== isHost) {
        renderAllChatMessages(currentRoom.messages);
      }
      break;
    }

    case 'ready_check_started':
    case 'ready_check_updated':
      if (!currentRoom) break;
      currentRoom.readyCheck = data.readyCheck || null;
      if (Array.isArray(data.participants)) {
        currentRoom.participants = data.participants;
        renderParticipants(currentRoom.participants);
      }
      renderReadyCheckBanner();
      break;

    case 'ready_check_countdown':
      if (!currentRoom) break;
      currentRoom.readyCheck = data.readyCheck || null;
      if (Array.isArray(data.participants)) {
        currentRoom.participants = data.participants;
        renderParticipants(currentRoom.participants);
      }
      renderReadyCheckBanner();
      startCountdownOverlay(Number(data.seconds) || 3, Number(data.startAt) || (Date.now() + 3000));
      break;

    case 'ready_check_cancelled':
    case 'ready_check_completed':
      if (!currentRoom) break;
      currentRoom.readyCheck = null;
      if (Array.isArray(data.participants)) {
        currentRoom.participants = data.participants;
        renderParticipants(currentRoom.participants);
      }
      renderReadyCheckBanner();
      clearCountdownOverlay();
      break;

    case 'kicked':
      showToast(data.message || tr('wt_kicked_toast', 'Хост исключил вас из кинозала'), 'warning');
      leaveWatchRoom({ silent: true, skipServerNotify: true });
      break;

    case 'room_closed':
      intentionalDisconnect = true;
      activeRoomCode = null;
      showToast(data.message || tr('wt_room_closed_toast', 'Кинозал был закрыт'), 'warning');
      leaveWatchRoom({ silent: true, skipServerNotify: true });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('storm:watch-rooms-changed'));
      }
      break;

    case 'room_renamed': {
      if (!currentRoom) break;
      const nextTitle = String(data.title || data.name || '').trim();
      currentRoom.title = nextTitle || currentRoom.title || '';
      currentRoom.name = currentRoom.title;
      const titleDisplay = document.getElementById('wt-room-title-display');
      if (titleDisplay) {
        const displayLabel = currentRoom.title || tr('watch_together', 'Кинозал');
        titleDisplay.textContent = displayLabel;
        titleDisplay.title = displayLabel;
      }
      showToast(
        tr('wt_room_renamed_toast', 'Кинозал переименован: {title}', { title: currentRoom.title || currentRoom.code }),
        'info'
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('storm:watch-rooms-changed'));
      }
      break;
    }

    case 'storm_remote_action':
      import('./storm-remote.js?v=2.1.4').then(m => m.handleIncomingRemoteAction?.(data)).catch(() => {});
      break;

    case 'error':
      showToast(data.message || tr('wt_room_error', 'Ошибка кинозала'), 'error');
      if (data.code === 'ROOM_NOT_FOUND' || data.code === 'ROOM_LOCKED') {
        intentionalDisconnect = true;
        activeRoomCode = null;
        if (!currentRoom) {
          updateSyncStatus('disconnected');
        }
      }
      break;

    default:
      break;
  }
}

// ==========================================================================
// DOCKING & FULLSCREEN TOP LAYER (P0-901)
// ==========================================================================
function getFullscreenMountTarget() {
  if (typeof document === 'undefined') return null;
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
  if (!fsEl) return null;
  if (String(fsEl.tagName || '').toUpperCase() === 'VIDEO') return null;
  const modal = document.getElementById('cinema-modal');
  if (modal && (fsEl === modal || modal.contains(fsEl))) {
    return fsEl;
  }
  return null;
}

function syncWatchRoomDocking() {
  if (typeof document === 'undefined') return;
  const sidebar = document.getElementById('watch-together-sidebar');
  const pill = document.getElementById('watch-together-mini-pill');
  const modal = document.getElementById('cinema-modal');
  if (!sidebar) return;

  if (!currentRoom) {
    restoreSidebarToBody();
    return;
  }

  const fsTarget = getFullscreenMountTarget();
  const isModalOpen = Boolean(modal && modal.classList.contains('is-open'));
  const desiredHost = fsTarget || (isModalOpen ? modal : document.body);

  if (sidebar.parentElement !== desiredHost) {
    desiredHost.appendChild(sidebar);
  }
  if (pill && pill.parentElement !== desiredHost) {
    desiredHost.appendChild(pill);
  }

  sidebar.classList.toggle('is-docked-cinema', isModalOpen && !fsTarget);
  sidebar.classList.toggle('is-fullscreen-docked', Boolean(fsTarget));

  if (modal) {
    const dockedOpen = isModalOpen && !isSidebarMinimized;
    modal.classList.toggle('has-watch-room', dockedOpen);
    modal.classList.toggle('has-watch-room-minimized', isModalOpen && isSidebarMinimized);
  }

  mountFullscreenHud();
  ensureReactionsStage();
}

function restoreSidebarToBody() {
  if (typeof document === 'undefined') return;
  const sidebar = document.getElementById('watch-together-sidebar');
  const pill = document.getElementById('watch-together-mini-pill');
  const modal = document.getElementById('cinema-modal');

  if (modal) {
    modal.classList.remove('has-watch-room', 'has-watch-room-minimized');
  }
  if (sidebar) {
    sidebar.classList.remove('is-docked-cinema', 'is-fullscreen-docked');
    if (sidebar.parentElement !== document.body) {
      document.body.appendChild(sidebar);
    }
  }
  if (pill && pill.parentElement !== document.body) {
    document.body.appendChild(pill);
  }
}

function mountFullscreenHud() {
  if (typeof document === 'undefined' || !currentRoom) return;
  const playerContainer = document.getElementById('cinema-player-container');
  if (!playerContainer) return;

  let hud = document.getElementById('wt-fullscreen-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'wt-fullscreen-hud';
    hud.className = 'wt-fullscreen-hud';
    hud.setAttribute('aria-label', tr('wt_quick_hud_label', 'Быстрые реакции и чат кинозала'));

    const quickHtml = QUICK_REACTIONS.slice(0, 6).map(r => (
      `<button type="button" class="wt-fs-hud-rx-btn" data-emoji="${escapeHtml(r.emoji)}" title="${escapeHtml(r.label)}">${escapeHtml(r.emoji)}</button>`
    )).join('');

    hud.innerHTML = `
      <div class="wt-fs-hud-reactions">${quickHtml}</div>
      <button type="button" class="wt-fs-hud-chat-btn" id="wt-fs-hud-chat-btn" title="${escapeHtml(tr('wt_toggle_chat', 'Чат кинозала'))}">
        <span class="wt-fs-hud-dot"></span>
        <span>${escapeHtml(tr('wt_chat_short', 'Чат'))}</span>
        <span class="wt-fs-hud-unread" id="wt-fs-hud-unread" style="display:none;">0</span>
      </button>
    `;

    hud.querySelectorAll('.wt-fs-hud-rx-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sendLiveReaction(btn.dataset.emoji);
        revealFullscreenHud();
      });
    });

    const chatToggleBtn = hud.querySelector('#wt-fs-hud-chat-btn');
    if (chatToggleBtn) {
      chatToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleWatchRoomMinimize();
        revealFullscreenHud();
      });
    }

    playerContainer.appendChild(hud);
  } else if (hud.parentElement !== playerContainer) {
    playerContainer.appendChild(hud);
  }

  updateUnreadIndicators();
}

function revealFullscreenHud() {
  const hud = document.getElementById('wt-fullscreen-hud');
  if (!hud) return;
  hud.classList.add('is-visible');
  if (hudHideTimer) clearTimeout(hudHideTimer);
  hudHideTimer = setTimeout(() => {
    hud.classList.remove('is-visible');
  }, 3500);
}

function onPlayerContainerActivity() {
  if (!currentRoom) return;
  revealFullscreenHud();
}

function onWindowMessageBridge(ev) {
  if (!currentRoom) return;
  let data = ev?.data;
  if (typeof data === 'string') {
    if (!data.includes('STORM_IFRAME_')) return;
    try { data = JSON.parse(data); } catch (_) { return; }
  }
  if (data && (data.type === 'STORM_IFRAME_TIME' || data.type === 'STORM_IFRAME_STATE')) {
    handleIframeSyncTelemetry(data);
  }
}

function onWindowOnline() {
  if (!currentRoom && !activeRoomCode) return;
  if (!ws || ws.readyState === WebSocket.CLOSED) {
    reconnectAttempts = 0;
    scheduleReconnect({ instantRestart: false });
  }
}

function onDocumentClickOutside(ev) {
  const target = ev.target;
  const stickersPop = document.getElementById('chat-stickers-popover');
  const stickersBtn = document.getElementById('toggle-stickers-btn');
  if (stickersPop && stickersPop.style.display !== 'none') {
    if (!stickersPop.contains(target) && (!stickersBtn || !stickersBtn.contains(target))) {
      stickersPop.style.display = 'none';
    }
  }
  const wpPop = document.getElementById('room-wallpapers-popover');
  const wpBtn = document.getElementById('room-wallpaper-btn');
  if (wpPop && wpPop.style.display !== 'none') {
    if (!wpPop.contains(target) && (!wpBtn || !wpBtn.contains(target))) {
      wpPop.style.display = 'none';
    }
  }
}

function onDocumentKeyDown(ev) {
  if (ev.key !== 'Escape') return;
  const stickersPop = document.getElementById('chat-stickers-popover');
  if (stickersPop && stickersPop.style.display !== 'none') {
    stickersPop.style.display = 'none';
  }
  const wpPop = document.getElementById('room-wallpapers-popover');
  if (wpPop && wpPop.style.display !== 'none') {
    wpPop.style.display = 'none';
  }
}

function setupRoomObserversAndHud() {
  if (typeof document === 'undefined') return;

  if (!globalListenersAttached) {
    globalListenersAttached = true;
    document.addEventListener('fullscreenchange', syncWatchRoomDocking);
    document.addEventListener('webkitfullscreenchange', syncWatchRoomDocking);
    document.addEventListener('click', onDocumentClickOutside, true);
    document.addEventListener('keydown', onDocumentKeyDown);
    window.addEventListener('message', onWindowMessageBridge);
    window.addEventListener('online', onWindowOnline);
  }

  const modal = document.getElementById('cinema-modal');
  if (modal && !modalClassObserver && typeof MutationObserver === 'function') {
    modalClassObserver = new MutationObserver(() => {
      syncWatchRoomDocking();
      if (modal.classList.contains('is-open')) {
        attachPlayerToRoom();
      }
    });
    modalClassObserver.observe(modal, { attributes: true, attributeFilter: ['class'] });
  }

  const wrapper = document.getElementById('cinema-player-wrapper');
  if (wrapper && !wrapperChildObserver && typeof MutationObserver === 'function') {
    wrapperChildObserver = new MutationObserver(() => {
      if (!currentRoom) return;
      const el = findCurrentPlayerElement();
      if (el && el !== adapter.el) {
        attachPlayerToRoom(el);
      }
    });
    wrapperChildObserver.observe(wrapper, { childList: true, subtree: true });
  }

  const playerContainer = document.getElementById('cinema-player-container');
  if (playerContainer) {
    playerContainer.removeEventListener('pointermove', onPlayerContainerActivity);
    playerContainer.removeEventListener('touchstart', onPlayerContainerActivity);
    playerContainer.addEventListener('pointermove', onPlayerContainerActivity, { passive: true });
    playerContainer.addEventListener('touchstart', onPlayerContainerActivity, { passive: true });
  }

  if (!typingCleanupInterval) {
    typingCleanupInterval = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [cid, info] of typingPeers.entries()) {
        if (info.expiresAt <= now) {
          typingPeers.delete(cid);
          changed = true;
        }
      }
      if (changed) renderTypingIndicator();
    }, 1000);
  }
}

function teardownRoomObserversAndHud() {
  if (typeof document === 'undefined') return;
  if (globalListenersAttached) {
    globalListenersAttached = false;
    document.removeEventListener('fullscreenchange', syncWatchRoomDocking);
    document.removeEventListener('webkitfullscreenchange', syncWatchRoomDocking);
    document.removeEventListener('click', onDocumentClickOutside, true);
    document.removeEventListener('keydown', onDocumentKeyDown);
    window.removeEventListener('message', onWindowMessageBridge);
    window.removeEventListener('online', onWindowOnline);
  }
  if (modalClassObserver) {
    modalClassObserver.disconnect();
    modalClassObserver = null;
  }
  if (wrapperChildObserver) {
    wrapperChildObserver.disconnect();
    wrapperChildObserver = null;
  }
  const playerContainer = document.getElementById('cinema-player-container');
  if (playerContainer) {
    playerContainer.removeEventListener('pointermove', onPlayerContainerActivity);
    playerContainer.removeEventListener('touchstart', onPlayerContainerActivity);
  }
  if (hudHideTimer) {
    clearTimeout(hudHideTimer);
    hudHideTimer = null;
  }
  const hud = document.getElementById('wt-fullscreen-hud');
  if (hud) hud.remove();
}

// ==========================================================================
// GPU-COMPOSITED POOLED REACTIONS (P1-902)
// ==========================================================================
function isLowPowerDevice() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (document.body.classList.contains('tv-mode') || document.body.classList.contains('form-factor-mobile')) return true;
  if (window.innerWidth > 0 && window.innerWidth < 768) return true;
  if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) return true;
  return false;
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

function ensureReactionsStage() {
  if (typeof document === 'undefined') return null;
  const playerContainer = document.getElementById('cinema-player-container');
  const targetHost = (playerContainer && document.getElementById('cinema-modal')?.classList.contains('is-open'))
    ? playerContainer
    : document.body;

  if (!reactionPool.stage || !reactionPool.stage.isConnected) {
    const existing = document.querySelector('.wt-reactions-stage');
    if (existing) {
      reactionPool.stage = existing;
    } else {
      const stage = document.createElement('div');
      stage.className = 'wt-reactions-stage';
      stage.setAttribute('aria-hidden', 'true');
      stage.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:45;contain:layout style paint;';
      reactionPool.stage = stage;
    }
  }

  if (reactionPool.stage.parentElement !== targetHost) {
    if (targetHost === document.body) {
      reactionPool.stage.style.position = 'fixed';
    } else {
      reactionPool.stage.style.position = 'absolute';
    }
    targetHost.appendChild(reactionPool.stage);
  }

  const desiredPoolSize = isLowPowerDevice() ? 8 : 18;
  while (reactionPool.nodes.length < desiredPoolSize) {
    const el = document.createElement('div');
    el.className = 'wt-reaction-bubble';
    el.style.cssText = 'position:absolute;left:0;bottom:0;opacity:0;pointer-events:none;will-change:transform,opacity;display:flex;flex-direction:column;align-items:center;transform:translate3d(-9999px,0,0);';
    el.innerHTML = '<span class="wt-reaction-glyph" style="font-size:32px;line-height:1;"></span><span class="wt-reaction-count" style="display:none;font-size:11px;font-weight:800;padding:1px 6px;border-radius:10px;background:var(--accent);color:#fff;margin-top:2px;"></span><span class="wt-reaction-user" style="font-size:10px;font-weight:700;background:rgba(10,11,16,0.78);color:#fff;padding:1px 6px;border-radius:6px;margin-top:2px;white-space:nowrap;"></span>';
    reactionPool.stage.appendChild(el);
    reactionPool.nodes.push(el);
  }
  while (reactionPool.nodes.length > desiredPoolSize) {
    const popped = reactionPool.nodes.pop();
    if (popped) popped.remove();
  }

  return reactionPool.stage;
}

function destroyReactionsStage() {
  for (const entry of reactionPool.burstMap.values()) {
    if (entry.timer) clearTimeout(entry.timer);
  }
  reactionPool.burstMap.clear();
  if (reactionPool.reducedToastTimer) {
    clearTimeout(reactionPool.reducedToastTimer);
    reactionPool.reducedToastTimer = null;
  }
  if (reactionPool.stage) {
    reactionPool.stage.remove();
    reactionPool.stage = null;
  }
  reactionPool.nodes = [];
  reactionPool.cursor = 0;
}

export function sendLiveReaction(emoji) {
  const cleanEmoji = String(emoji || '').trim();
  if (!cleanEmoji) return;
  const now = Date.now();
  if (now - lastReactionSentAt < REACTION_THROTTLE_MS) return;
  lastReactionSentAt = now;

  if (!ws || ws.readyState !== WebSocket.OPEN || !currentRoom) {
    renderFloatingReaction(cleanEmoji, tr('wt_you', 'Вы'));
    return;
  }
  sendWs({
    type: 'live_reaction',
    roomCode: currentRoom.code,
    emoji: cleanEmoji
  });
}

export function renderFloatingReaction(emoji, username = '', _meta = {}) {
  if (!reactionsEnabled) return;
  const safeEmoji = String(emoji || '').trim().slice(0, 16);
  if (!safeEmoji || /[<>&"'`]/.test(safeEmoji)) return;
  const safeUser = String(username || '').trim().slice(0, 32);

  const stage = ensureReactionsStage();
  if (!stage) return;

  // Coalesce rapid bursts of identical emoji within 700ms (max 1.4s per active bubble)
  const now = Date.now();
  const existingBurst = reactionPool.burstMap.get(safeEmoji);
  if (
    existingBurst &&
    now - existingBurst.lastAt <= BURST_COALESCE_WINDOW_MS &&
    now - existingBurst.createdAt <= 1400 &&
    existingBurst.node &&
    existingBurst.node.isConnected
  ) {
    existingBurst.count += 1;
    existingBurst.lastAt = now;
    const countEl = existingBurst.node.querySelector('.wt-reaction-count');
    if (countEl) {
      countEl.textContent = `x${existingBurst.count}`;
      countEl.style.display = 'inline-block';
    }
    const userEl = existingBurst.node.querySelector('.wt-reaction-user');
    if (userEl && safeUser) {
      userEl.textContent = safeUser;
      userEl.style.display = 'inline-block';
    }
    return;
  }

  // Accessible fallback when prefers-reduced-motion is enabled
  if (prefersReducedMotion()) {
    let toast = stage.querySelector('.wt-reaction-reduced-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'wt-reaction-reduced-toast';
      toast.style.cssText = 'position:absolute;right:16px;bottom:16px;padding:6px 12px;border-radius:8px;background:rgba(10,11,16,0.85);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;gap:6px;opacity:0;transition:opacity 0.2s ease;';
      stage.appendChild(toast);
    }
    toast.textContent = safeUser ? `${safeEmoji} ${safeUser}` : safeEmoji;
    toast.style.opacity = '1';
    if (reactionPool.reducedToastTimer) clearTimeout(reactionPool.reducedToastTimer);
    reactionPool.reducedToastTimer = setTimeout(() => {
      if (toast) toast.style.opacity = '0';
    }, 1800);
    return;
  }

  if (!reactionPool.nodes.length) return;
  const node = reactionPool.nodes[reactionPool.cursor % reactionPool.nodes.length];
  reactionPool.cursor = (reactionPool.cursor + 1) % reactionPool.nodes.length;

  const glyphEl = node.querySelector('.wt-reaction-glyph');
  const countEl = node.querySelector('.wt-reaction-count');
  const userEl = node.querySelector('.wt-reaction-user');
  if (glyphEl) glyphEl.textContent = safeEmoji;
  if (countEl) {
    countEl.textContent = '';
    countEl.style.display = 'none';
  }
  if (userEl) {
    userEl.textContent = safeUser;
    userEl.style.display = safeUser ? 'inline-block' : 'none';
  }

  const stageRect = stage.getBoundingClientRect();
  const stageW = Math.max(240, stageRect.width || window.innerWidth || 640);
  const stageH = Math.max(220, stageRect.height || window.innerHeight || 360);
  const startX = Math.round(stageW * (0.14 + Math.random() * 0.72));
  const driftX = Math.round((Math.random() - 0.5) * 64);
  const startY = -56;
  const endY = -Math.round(Math.min(340, stageH * 0.72));

  if (typeof node.getAnimations === 'function') {
    node.getAnimations().forEach(anim => anim.cancel());
  }

  const durationMs = 2200;
  if (typeof node.animate === 'function') {
    const anim = node.animate([
      { opacity: 0, transform: `translate3d(${startX}px, ${startY + 24}px, 0) scale(0.6)` },
      { opacity: 1, transform: `translate3d(${startX + Math.round(driftX * 0.35)}px, ${Math.round(endY * 0.35)}px, 0) scale(1.08)`, offset: 0.22 },
      { opacity: 0.95, transform: `translate3d(${startX + Math.round(driftX * 0.75)}px, ${Math.round(endY * 0.75)}px, 0) scale(1.0)`, offset: 0.72 },
      { opacity: 0, transform: `translate3d(${startX + driftX}px, ${endY}px, 0) scale(0.92)` }
    ], {
      duration: durationMs,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards'
    });
    anim.onfinish = () => {
      node.style.opacity = '0';
      node.style.transform = 'translate3d(-9999px,0,0)';
    };
  } else {
    node.style.transition = 'none';
    node.style.opacity = '1';
    node.style.transform = `translate3d(${startX}px, ${startY}px, 0) scale(1)`;
    requestAnimationFrame(() => {
      node.style.transition = `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${durationMs}ms ease-out`;
      node.style.opacity = '0';
      node.style.transform = `translate3d(${startX + driftX}px, ${endY}px, 0) scale(0.95)`;
    });
  }

  const burstEntry = {
    node,
    count: 1,
    createdAt: now,
    lastAt: now,
    timer: setTimeout(() => {
      const cur = reactionPool.burstMap.get(safeEmoji);
      if (cur && cur.node === node) {
        reactionPool.burstMap.delete(safeEmoji);
      }
    }, BURST_COALESCE_WINDOW_MS + 100)
  };
  reactionPool.burstMap.set(safeEmoji, burstEntry);
}

// ==========================================================================
// COUNTDOWN 3-2-1 OVERLAY (P1-904)
// ==========================================================================
function startCountdownOverlay(seconds = 3, startAtMs = Date.now() + 3000) {
  clearCountdownOverlay();
  if (typeof document === 'undefined') return;
  const host = document.getElementById('cinema-player-container') || document.body;
  const overlay = document.createElement('div');
  overlay.id = 'wt-countdown-overlay';
  overlay.className = 'wt-countdown-overlay';
  overlay.style.cssText = 'position:absolute;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(10,11,16,0.55);pointer-events:none;';
  overlay.innerHTML = `<div class="wt-countdown-num" style="font-size:72px;font-weight:900;color:#fff;line-height:1;">${escapeHtml(seconds)}</div><div class="wt-countdown-label" style="font-size:13px;font-weight:700;color:#fff;margin-top:8px;">${escapeHtml(tr('wt_ready_starting', 'Синхронный старт...'))}</div>`;
  host.appendChild(overlay);

  activeCountdownTargetMs = startAtMs;
  const updateNum = () => {
    const serverNow = Date.now() + serverClockOffsetMs;
    const rem = Math.ceil((activeCountdownTargetMs - serverNow) / 1000);
    const numEl = overlay.querySelector('.wt-countdown-num');
    if (rem <= 0) {
      if (numEl) numEl.innerHTML = stormIcon('play', 56);
      clearCountdownOverlay();
      return;
    }
    if (numEl) numEl.textContent = String(rem);
  };
  updateNum();
  countdownTickTimer = setInterval(updateNum, 200);
}

function clearCountdownOverlay() {
  if (countdownTickTimer) {
    clearInterval(countdownTickTimer);
    countdownTickTimer = null;
  }
  activeCountdownTargetMs = 0;
  if (typeof document !== 'undefined') {
    const el = document.getElementById('wt-countdown-overlay');
    if (el) el.remove();
  }
}

// ==========================================================================
// TYPING INDICATOR HELPERS (P1-901)
// ==========================================================================
function notifyLocalTyping() {
  if (!currentRoom || !ws || ws.readyState !== WebSocket.OPEN) return;
  const now = Date.now();
  if (!localTypingActive || now - lastTypingSentAt >= TYPING_THROTTLE_MS) {
    localTypingActive = true;
    lastTypingSentAt = now;
    sendWs({ type: 'typing', roomCode: currentRoom.code, isTyping: true });
  }
  if (localTypingIdleTimer) clearTimeout(localTypingIdleTimer);
  localTypingIdleTimer = setTimeout(() => {
    stopLocalTypingSignal();
  }, TYPING_IDLE_MS);
}

function stopLocalTypingSignal() {
  if (localTypingIdleTimer) {
    clearTimeout(localTypingIdleTimer);
    localTypingIdleTimer = null;
  }
  if (localTypingActive && currentRoom && ws && ws.readyState === WebSocket.OPEN) {
    sendWs({ type: 'typing', roomCode: currentRoom.code, isTyping: false });
  }
  localTypingActive = false;
}

function stopTypingTimers() {
  stopLocalTypingSignal();
  typingPeers.clear();
  if (typingCleanupInterval) {
    clearInterval(typingCleanupInterval);
    typingCleanupInterval = null;
  }
}

function renderTypingIndicator() {
  const bar = document.getElementById('wt-typing-indicator');
  if (!bar) return;
  const names = Array.from(typingPeers.values()).map(p => p.username);
  if (names.length === 0) {
    bar.style.display = 'none';
    bar.textContent = '';
    return;
  }
  bar.style.display = 'block';
  if (names.length === 1) {
    bar.textContent = tr('wt_typing_one', '{name} печатает...', { name: names[0] });
  } else if (names.length === 2) {
    bar.textContent = tr('wt_typing_two', '{a} и {b} печатают...', { a: names[0], b: names[1] });
  } else {
    bar.textContent = tr('wt_typing_many', '{count} участника печатают...', { count: names.length });
  }
}

// ==========================================================================
// UI RENDERING: SIDEBAR, MEDIA CARD, HOST TOOLBAR, CHAT, PARTICIPANTS
// ==========================================================================
function updateSyncStatus(status) {
  const badge = document.getElementById('room-sync-badge');
  if (!badge) return;

  const rttSuffix = rttMs > 0 ? ` (${Math.round(rttMs)} мс)` : '';
  if (status === 'synced') {
    badge.className = 'room-sync-badge synced';
    badge.textContent = `${tr('wt_status_synced', 'Синхронизировано')}${rttSuffix}`;
  } else if (status === 'reconnecting') {
    badge.className = 'room-sync-badge syncing';
    badge.textContent = tr('wt_status_reconnecting', 'Переподключение...');
  } else if (status === 'syncing') {
    badge.className = 'room-sync-badge syncing';
    badge.textContent = tr('wt_status_syncing', 'Синхронизация...');
  } else {
    badge.className = 'room-sync-badge offline';
    badge.textContent = tr('wt_status_offline', 'Отключено');
  }
}

function applyWallpaperClasses(container) {
  if (!container) return;
  const wpObj = ROOM_WALLPAPERS.find(w => w.id === currentRoomWallpaper) || ROOM_WALLPAPERS[0];
  const isDocked = container.classList.contains('is-docked-cinema');
  const isFsDocked = container.classList.contains('is-fullscreen-docked');
  container.className = `watch-together-sidebar ${wpObj.id}${wpObj.isDark ? ' wt-dark-wallpaper' : ''}${isDocked ? ' is-docked-cinema' : ''}${isFsDocked ? ' is-fullscreen-docked' : ''}`;
}

function updateRoomMediaCard(media) {
  const img = document.getElementById('wt-media-thumb');
  const titleEl = document.getElementById('wt-media-title');
  const yearEl = document.getElementById('wt-media-year');
  const safeTitle = media?.title ? String(media.title) : tr('wt_media_none', 'Медиа не выбрано');
  if (img) {
    img.src = toSafePosterUrl(media?.poster);
    img.alt = safeTitle;
  }
  if (titleEl) {
    titleEl.textContent = safeTitle;
    titleEl.title = safeTitle;
  }
  if (yearEl) {
    yearEl.textContent = media?.year ? `${media.year} г.` : tr('wt_sync_screening', 'Синхронный показ');
  }
}

function updateHostControlsUi() {
  if (!currentRoom) return;
  const hostToolbar = document.getElementById('wt-host-toolbar');
  if (hostToolbar) {
    hostToolbar.style.display = isHost ? 'flex' : 'none';
  }

  const modeBtn = document.getElementById('room-control-mode-btn');
  if (modeBtn) {
    const isAll = currentRoom.controlMode === 'everyone';
    modeBtn.textContent = isAll
      ? tr('wt_control_everyone', 'Права: все')
      : tr('wt_control_host_only', 'Права: только хост');
    modeBtn.className = `storm-btn storm-btn-sm ${isAll ? 'storm-btn-primary' : 'storm-btn-secondary'}`;
  }

  const lockBtn = document.getElementById('room-lock-btn');
  if (lockBtn) {
    lockBtn.innerHTML = currentRoom.isLocked
      ? `${stormIcon('lock', 12)} ${escapeHtml(tr('wt_room_locked_btn', 'Закрыта'))}`
      : `${stormIcon('unlock', 12)} ${escapeHtml(tr('wt_room_unlocked_btn', 'Открыта'))}`;
    lockBtn.className = `storm-btn storm-btn-sm ${currentRoom.isLocked ? 'storm-btn-danger' : 'storm-btn-secondary'}`;
  }

  const roleBadge = document.getElementById('wt-control-mode-pill');
  if (roleBadge) {
    const isAll = currentRoom.controlMode === 'everyone';
    roleBadge.textContent = isAll
      ? tr('wt_mode_badge_all', 'Управление: все')
      : tr('wt_mode_badge_host', 'Управление: хост');
  }

  const playPauseBtn = document.getElementById('room-play-pause-btn');
  const syncBtn = document.getElementById('room-sync-timecode-btn');
  const allowed = canControlPlayback();
  if (playPauseBtn) {
    playPauseBtn.disabled = !allowed;
    playPauseBtn.style.opacity = allowed ? '1' : '0.55';
  }
  if (syncBtn) {
    syncBtn.disabled = !allowed;
    syncBtn.style.opacity = allowed ? '1' : '0.55';
  }
}

function renderPinnedMessageBanner() {
  const banner = document.getElementById('wt-pinned-banner');
  if (!banner) return;
  const pin = currentRoom?.pinnedMessage;
  if (!pin || !pin.text) {
    banner.style.display = 'none';
    banner.innerHTML = '';
    return;
  }
  banner.style.display = 'flex';
  banner.innerHTML = `
    <div class="wt-pinned-content" style="flex:1;min-width:0;overflow:hidden;">
      <span class="wt-pinned-label" style="font-weight:800;color:var(--accent);margin-right:4px;display:inline-flex;align-items:center;gap:4px;vertical-align:middle;">${stormIcon('pin', 12)} ${escapeHtml(pin.username)}:</span>
      <span class="wt-pinned-text">${escapeHtml(pin.text)}</span>
    </div>
    ${isHost ? `<button type="button" class="storm-btn storm-btn-sm wt-unpin-btn" id="wt-unpin-btn" title="${escapeHtml(tr('wt_unpin', 'Открепить сообщение'))}" style="padding:2px 6px;font-size:10px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;">${stormIcon('close', 11)}</button>` : ''}
  `;
  const unpinBtn = banner.querySelector('#wt-unpin-btn');
  if (unpinBtn) {
    unpinBtn.addEventListener('click', () => unpinRoomChatMessage());
  }
}

function renderReadyCheckBanner() {
  const banner = document.getElementById('wt-ready-check-banner');
  if (!banner) return;
  const rc = currentRoom?.readyCheck;
  if (!rc || (rc.status !== 'active' && rc.status !== 'countdown')) {
    banner.style.display = 'none';
    banner.innerHTML = '';
    return;
  }

  const total = Math.max(1, (currentRoom.participants || []).length);
  const readyCount = (currentRoom.participants || []).filter(p => rc.responses && rc.responses[p.clientId] === true).length;
  const myResp = myClientId && rc.responses ? rc.responses[myClientId] : undefined;

  banner.style.display = 'flex';
  banner.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;width:100%;">
      <div style="font-size:11px;font-weight:800;">
        ${rc.status === 'countdown'
          ? escapeHtml(tr('wt_ready_all_go', 'Все готовы - старт!'))
          : escapeHtml(tr('wt_ready_check_progress', 'Проверка готовности: {ready}/{total}', { ready: readyCount, total }))}
      </div>
      ${isHost && rc.status === 'active'
        ? `<button type="button" class="storm-btn storm-btn-sm" id="wt-ready-cancel-btn" style="padding:2px 6px;font-size:10px;display:inline-flex;align-items:center;justify-content:center;">${stormIcon('close', 11)}</button>`
        : ''}
    </div>
    ${rc.status === 'active' ? `
      <div style="display:flex;gap:6px;width:100%;margin-top:6px;">
        <button type="button" class="storm-btn storm-btn-sm ${myResp === true ? 'storm-btn-primary' : 'storm-btn-secondary'}" id="wt-ready-yes-btn" style="flex:1;font-size:11px;display:inline-flex;align-items:center;justify-content:center;gap:5px;">
          ${stormIcon('check-circle', 13)} ${escapeHtml(tr('wt_ready_yes', 'Я готов'))}
        </button>
        <button type="button" class="storm-btn storm-btn-sm ${myResp === false ? 'storm-btn-danger' : 'storm-btn-secondary'}" id="wt-ready-no-btn" style="flex:1;font-size:11px;display:inline-flex;align-items:center;justify-content:center;gap:5px;">
          ${stormIcon('hourglass', 13)} ${escapeHtml(tr('wt_ready_wait', 'Подождите'))}
        </button>
      </div>
    ` : ''}
  `;

  banner.querySelector('#wt-ready-yes-btn')?.addEventListener('click', () => respondReadyCheck(true));
  banner.querySelector('#wt-ready-no-btn')?.addEventListener('click', () => respondReadyCheck(false));
  banner.querySelector('#wt-ready-cancel-btn')?.addEventListener('click', () => sendReadyCheck(true));
}

function updateUnreadIndicators() {
  const pill = document.getElementById('wt-unread-pill');
  if (pill) {
    if (unreadMessagesCount > 0) {
      pill.style.display = 'inline-flex';
      pill.innerHTML = `${stormIcon('arrow-down', 12)} <span>${escapeHtml(tr('wt_new_messages', 'Новые сообщения ({count})', { count: unreadMessagesCount }))}</span>`;
    } else {
      pill.style.display = 'none';
    }
  }
  const hudUnread = document.getElementById('wt-fs-hud-unread');
  if (hudUnread) {
    if (unreadMessagesCount > 0 && isSidebarMinimized) {
      hudUnread.style.display = 'inline-flex';
      hudUnread.textContent = String(Math.min(99, unreadMessagesCount));
    } else {
      hudUnread.style.display = 'none';
    }
  }
  const miniText = document.getElementById('watch-together-mini-text');
  if (miniText && currentRoom) {
    const suffix = unreadMessagesCount > 0 && isSidebarMinimized ? ` (${unreadMessagesCount})` : '';
    miniText.textContent = `${tr('watch_together', 'Кинозал')}: ${currentRoom.code}${suffix}`;
  }
}

export function renderRoomUi(room) {
  const container = document.getElementById('watch-together-sidebar');
  if (!container) return;

  if (!room) {
    container.style.display = 'none';
    const pill = document.getElementById('watch-together-mini-pill');
    if (pill) pill.style.display = 'none';
    currentReplyTo = null;
    unreadMessagesCount = 0;
    return;
  }

  applyWallpaperClasses(container);
  container.style.display = isSidebarMinimized ? 'none' : 'flex';

  const media = room.media || null;
  const safeCode = escapeHtml(room.code);
  const rawRoomTitle = String(room.title || room.name || '').trim();
  const safeRoomTitle = escapeHtml(rawRoomTitle || tr('watch_together', 'Кинозал'));
  const safeTitle = escapeHtml(media?.title || tr('wt_media_none', 'Медиа не выбрано'));
  const safePoster = escapeHtml(toSafePosterUrl(media?.poster));
  const safeYear = media?.year ? `${escapeHtml(media.year)} г.` : escapeHtml(tr('wt_sync_screening', 'Синхронный показ'));

  container.innerHTML = `
    <div class="watch-room-header">
      <div style="min-width:0;flex:1;">
        <div id="wt-room-title-display" class="watch-room-title-label" title="${safeRoomTitle}" style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.8px; color: var(--accent); font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${safeRoomTitle}</div>
        <div style="font-size: 14px; font-weight: 800; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span>${escapeHtml(tr('wt_code_label', 'Код:'))}</span>
          <span id="room-code-display" style="color: var(--accent); cursor: pointer; letter-spacing: 0.8px;" title="${escapeHtml(tr('wt_copy_code_hint', 'Скопировать код комнаты'))}">${safeCode}</span>
          <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="room-copy-invite-btn" title="${escapeHtml(tr('wt_copy_invite', 'Скопировать ссылку-приглашение'))}" aria-label="${escapeHtml(tr('wt_copy_invite', 'Скопировать ссылку-приглашение'))}" style="padding: 2px 7px; font-size: 11px; display:inline-flex; align-items:center; justify-content:center;">${stormIcon('link', 13)}</button>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
        <button type="button" class="storm-btn storm-btn-sm" id="room-minimize-btn" title="${escapeHtml(tr('wt_minimize', 'Свернуть панель кинозала'))}" aria-label="${escapeHtml(tr('wt_minimize', 'Свернуть панель кинозала'))}" style="padding: 4px 8px; font-size: 12px; display:inline-flex; align-items:center; justify-content:center;">${stormIcon('chevron-down', 13)}</button>
        <button type="button" class="storm-btn storm-btn-sm" id="room-wallpaper-btn" title="${escapeHtml(tr('wt_wallpapers', 'Обои кинозала'))}" aria-label="${escapeHtml(tr('wt_wallpapers', 'Обои кинозала'))}" style="padding: 4px 8px; font-size: 12px; display:inline-flex; align-items:center; justify-content:center;">${stormIcon('image', 13)}</button>
        <button type="button" class="storm-btn storm-btn-danger storm-btn-sm" id="leave-room-btn" title="${escapeHtml(tr('wt_leave', 'Покинуть кинозал'))}" aria-label="${escapeHtml(tr('wt_leave', 'Покинуть кинозал'))}" style="padding: 4px 8px; font-size: 11px; display:inline-flex; align-items:center; justify-content:center;">${stormIcon('close', 12)}</button>
      </div>
    </div>

    <div id="room-wallpapers-popover" class="wt-popover" style="display: none; background: var(--hyp-surf-2, var(--bg-tertiary)); padding: 10px; border-radius: 8px; margin-bottom: 8px; border: 1px solid var(--hyp-border, var(--border-subtle));">
      <div style="font-size: 11px; font-weight: 700; color: var(--text-muted); margin-bottom: 6px;">${escapeHtml(tr('wt_wallpapers_title', 'Обои кинозала:'))}</div>
      <div class="hyp-option-grid" style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;">
        ${ROOM_WALLPAPERS.map(wp => `
          <button type="button" class="storm-btn storm-btn-sm set-wallpaper-btn ${currentRoomWallpaper === wp.id ? 'storm-btn-primary' : 'storm-btn-secondary'}" data-wp="${escapeHtml(wp.id)}" style="font-size: 11px; padding: 4px 8px; border-radius: 6px; justify-content: center;">
            ${escapeHtml(wp.name)}
          </button>
        `).join('')}
      </div>
    </div>

    <div class="watch-room-media-card">
      <img id="wt-media-thumb" src="${safePoster}" alt="${safeTitle}" class="watch-room-media-thumb">
      <div class="watch-room-media-info">
        <div id="wt-media-title" class="watch-room-media-title" title="${safeTitle}">${safeTitle}</div>
        <div class="watch-room-media-sub">
          <span id="wt-media-year">${safeYear}</span> - <span id="room-sync-badge" class="room-sync-badge synced" style="display: inline-block;">${escapeHtml(tr('wt_status_synced', 'Синхронизировано'))}</span>
        </div>
        <div style="margin-top:3px;font-size:10px;color:var(--text-muted);display:flex;gap:6px;align-items:center;">
          <span id="wt-control-mode-pill"></span>
        </div>
      </div>
    </div>

    <div class="watch-room-controls-bar">
      <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="room-play-pause-btn" style="flex: 1; font-size: 11px; border-radius: 6px; display:inline-flex; align-items:center; justify-content:center; gap:5px;">
        ${stormIcon('play-pause', 13)} ${escapeHtml(tr('wt_play_pause', 'Пауза / Плей'))}
      </button>
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="room-sync-timecode-btn" style="flex: 1; font-size: 11px; border-radius: 6px; display:inline-flex; align-items:center; justify-content:center; gap:5px;" title="${escapeHtml(tr('wt_sync_now_hint', 'Синхронизировать текущий таймкод со всеми'))}">
        ${stormIcon('clock', 13)} ${escapeHtml(tr('wt_sync_now', 'Синхронизация'))}
      </button>
    </div>

    <div class="wt-host-toolbar" id="wt-host-toolbar" style="display: ${isHost ? 'flex' : 'none'}; gap: 5px; flex-wrap: wrap; margin-bottom: 8px;">
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="room-control-mode-btn" style="flex:1;font-size:10px;padding:4px 6px;"></button>
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="room-lock-btn" style="font-size:10px;padding:4px 8px;display:inline-flex;align-items:center;gap:4px;"></button>
      <button type="button" class="storm-btn storm-btn-primary storm-btn-sm" id="room-ready-check-btn" style="font-size:10px;padding:4px 8px;display:inline-flex;align-items:center;gap:4px;" title="${escapeHtml(tr('wt_ready_check_hint', 'Проверить готовность зрителей и запустить отсчёт 3-2-1'))}">
        ${stormIcon('flag', 12)} ${escapeHtml(tr('wt_ready_check_btn', 'Готовы?'))}
      </button>
    </div>

    <div class="wt-ready-check-banner" id="wt-ready-check-banner" style="display:none;flex-direction:column;padding:8px 10px;margin-bottom:8px;border-radius:8px;background:var(--hyp-surf-2, var(--bg-tertiary));border:1px solid var(--accent);"></div>

    <div class="watch-room-participants" id="watch-room-participants"></div>

    <div class="wt-pinned-banner" id="wt-pinned-banner" style="display:none;align-items:center;gap:6px;padding:6px 8px;margin-bottom:6px;border-radius:6px;background:var(--hyp-surf-2, var(--bg-tertiary));border-left:3px solid var(--accent);font-size:11px;"></div>

    <div class="wt-chat-scroll-wrap" style="position:relative;flex:1;min-height:120px;display:flex;flex-direction:column;overflow:hidden;">
      <div class="watch-room-chat-messages" id="watch-room-chat-messages"></div>
      <button type="button" class="wt-unread-pill storm-btn storm-btn-primary storm-btn-sm" id="wt-unread-pill" style="display:none;position:absolute;left:50%;bottom:8px;transform:translateX(-50%);z-index:5;border-radius:16px;font-size:11px;padding:4px 12px;"></button>
    </div>

    <div class="wt-typing-indicator" id="wt-typing-indicator" style="display:none;font-size:11px;color:var(--text-muted);padding:3px 2px;font-style:italic;"></div>

    <div class="watch-chat-stickers-popover" id="chat-stickers-popover" style="display: none;">
      <div class="stickers-tabs-header">
        <button type="button" class="stickers-tab-btn active" data-tab="top" title="Популярные" aria-label="Популярные">${stormIcon('star', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="smiles" title="Смайлы" aria-label="Смайлы">${stormIcon('smile', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="cinema" title="Кино и еда" aria-label="Кино и еда">${stormIcon('popcorn', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="gestures" title="Жесты" aria-label="Жесты">${stormIcon('thumbs-up', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="hearts" title="Сердца" aria-label="Сердца">${stormIcon('heart', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="anime" title="Аниме" aria-label="Аниме">${stormIcon('anime', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="games" title="Игры" aria-label="Игры">${stormIcon('gamepad', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="pepe" title="Пепе" aria-label="Пепе">${stormIcon('sparkle', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="cats" title="Котики" aria-label="Котики">${stormIcon('kid', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="popcorn" title="Попкорн" aria-label="Попкорн">${stormIcon('film', 14)}</button>
        <button type="button" class="stickers-tab-btn" data-tab="memes" title="Мемы" aria-label="Мемы">${stormIcon('theater', 14)}</button>
      </div>
      <div class="stickers-grid" id="stickers-grid-content"></div>
    </div>

    <div id="chat-reply-banner" class="chat-reply-banner" style="display: none;">
      <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0;">
        <span>${escapeHtml(tr('wt_reply_to', 'Ответ для'))} <b id="reply-author-name" style="color: var(--accent);"></b>: </span>
        <span id="reply-text-preview" style="color: var(--text-muted);"></span>
      </div>
      <button type="button" id="cancel-reply-btn" class="storm-btn storm-btn-sm" style="padding: 1px 6px; font-size: 10px; margin-left: 6px; display:inline-flex; align-items:center; justify-content:center;" aria-label="Отменить ответ">${stormIcon('close', 11)}</button>
    </div>

    <div class="watch-room-reactions-bar" id="watch-room-reactions-bar">
      <button type="button" class="storm-btn storm-btn-sm ${reactionsEnabled ? 'storm-btn-secondary' : 'storm-btn-danger'}" id="room-reactions-toggle-btn" title="${escapeHtml(tr('wt_reactions_toggle', 'Показ реакций поверх видео'))}" style="padding:2px 6px;font-size:10px;flex-shrink:0;">
        ${escapeHtml(reactionsEnabled ? tr('wt_reactions_on', 'Реакции: Вкл') : tr('wt_reactions_off', 'Реакции: Выкл'))}
      </button>
      ${QUICK_REACTIONS.map(r => (
        `<button type="button" class="reaction-trigger-btn" data-emoji="${escapeHtml(r.emoji)}" title="${escapeHtml(r.label)}">${escapeHtml(r.emoji)}</button>`
      )).join('')}
    </div>

    <div class="chat-format-toolbar">
      <button type="button" class="chat-format-btn" data-tag="bold" title="Жирный шрифт (**текст**)"><b>B</b></button>
      <button type="button" class="chat-format-btn" data-tag="italic" title="Курсив (*текст*)"><i>I</i></button>
      <button type="button" class="chat-format-btn" data-tag="code" title="Моноширинный код"><code>&lt;/&gt;</code></button>
      <button type="button" class="chat-format-btn" data-tag="strike" title="Зачеркнутый (~~текст~~)"><s>S</s></button>
      <button type="button" class="chat-format-btn" data-tag="quote" title="Цитата (&gt; цитата)" aria-label="Цитата">${stormIcon('quote', 13)}</button>
    </div>

    <form class="watch-room-chat-form" id="watch-room-chat-form">
      <button type="button" class="storm-btn storm-btn-secondary storm-btn-sm" id="toggle-stickers-btn" style="padding: 6px 10px; display:inline-flex; align-items:center; justify-content:center;" title="${escapeHtml(tr('wt_stickers_hint', 'Смайлы и стикеры'))}" aria-label="${escapeHtml(tr('wt_stickers_hint', 'Смайлы и стикеры'))}">${stormIcon('smile', 15)}</button>
      <input type="text" class="storm-input" id="watch-chat-input" maxlength="500" placeholder="${escapeHtml(tr('wt_chat_placeholder', 'Написать зрителям...'))}" autocomplete="off" style="font-size: 12px; padding: 6px 10px;">
      <button type="submit" class="storm-btn storm-btn-primary storm-btn-sm" style="padding: 6px 12px; display:inline-flex; align-items:center; justify-content:center;" title="${escapeHtml(tr('wt_send', 'Отправить'))}" aria-label="${escapeHtml(tr('wt_send', 'Отправить'))}">${stormIcon('send', 14)}</button>
    </form>
  `;

  // Safe image fallback without inline JS attribute
  const thumbImg = container.querySelector('#wt-media-thumb');
  if (thumbImg) {
    thumbImg.addEventListener('error', () => {
      if (!thumbImg.src.endsWith('assets/favicon.svg')) thumbImg.src = 'assets/favicon.svg';
    });
  }

  // Copy room code
  container.querySelector('#room-code-display')?.addEventListener('click', async () => {
    const ok = await copyTextWithFallback(room.code);
    showToast(
      ok ? tr('wt_code_copied', 'Код комнаты скопирован!') : tr('wt_copy_failed', 'Не удалось скопировать'),
      ok ? 'success' : 'warning'
    );
  });

  // Copy invite URL
  container.querySelector('#room-copy-invite-btn')?.addEventListener('click', async () => {
    const inviteUrl = `${getSafeShareOrigin()}/?room=${encodeURIComponent(room.code)}`;
    const ok = await copyTextWithFallback(inviteUrl);
    showToast(
      ok ? tr('wt_invite_copied', 'Ссылка-приглашение скопирована!') : tr('wt_copy_failed', 'Не удалось скопировать'),
      ok ? 'success' : 'warning'
    );
  });

  // Wallpapers popover
  const wpBtn = container.querySelector('#room-wallpaper-btn');
  const wpPopover = container.querySelector('#room-wallpapers-popover');
  if (wpBtn && wpPopover) {
    wpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      wpPopover.style.display = wpPopover.style.display === 'none' ? 'block' : 'none';
    });
  }

  container.querySelectorAll('.set-wallpaper-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentRoomWallpaper = btn.dataset.wp || 'room-bg-theme';
      try { localStorage.setItem('storm_room_wallpaper', currentRoomWallpaper); } catch (_) { /* storm-monolith handled */ void _; }
      applyWallpaperClasses(container);
      container.querySelectorAll('.set-wallpaper-btn').forEach(b => {
        b.className = `storm-btn storm-btn-sm set-wallpaper-btn ${b.dataset.wp === currentRoomWallpaper ? 'storm-btn-primary' : 'storm-btn-secondary'}`;
      });
      if (wpPopover) wpPopover.style.display = 'none';
    });
  });

  // Minimize / restore
  container.querySelector('#room-minimize-btn')?.addEventListener('click', () => toggleWatchRoomMinimize(true));
  const miniPill = document.getElementById('watch-together-mini-pill');
  if (miniPill) {
    miniPill.style.display = isSidebarMinimized ? 'inline-flex' : 'none';
    miniPill.onclick = () => toggleWatchRoomMinimize(false);
  }

  // Leave room
  container.querySelector('#leave-room-btn')?.addEventListener('click', () => leaveWatchRoom());

  // Unified Play/Pause button (works for both <video> and <iframe> using live mirror state)
  container.querySelector('#room-play-pause-btn')?.addEventListener('click', () => {
    if (!canControlPlayback()) {
      showToast(tr('wt_host_only_control', 'Управлять воспроизведением может только хост'), 'warning');
      return;
    }
    if (!adapter.el || !adapter.el.isConnected) attachPlayerToRoom();
    const snap = readLocalPlaybackSnapshot();
    const nextPlay = !snap.isPlaying;
    const targetTime = snap.currentTime;
    const rate = snap.playbackRate;

    beginRemoteSuppression(nextPlay ? 'play' : 'pause', null, 1200);
    if (adapter.mode === 'video' && adapter.el) {
      if (nextPlay) adapter.el.play().catch(() => {});
      else adapter.el.pause();
    } else if (adapter.mode === 'iframe' && adapter.el) {
      postCommandToIframe(adapter.el, {
        type: 'STORM_WT_CMD',
        action: nextPlay ? 'play' : 'pause',
        time: targetTime,
        rate,
        isPlaying: nextPlay
      });
    }
    adapter.lastKnownPlaying = nextPlay;
    broadcastPlaybackState(nextPlay, targetTime, rate, nextPlay ? 'play' : 'pause');
    showToast(
      nextPlay
        ? tr('wt_play_all', 'Воспроизведение запущено для всех')
        : tr('wt_pause_all', 'Пауза установлена для всех'),
      'info'
    );
  });

  // Unified Sync Timecode button (NEVER resets peers to 00:00 when video === null!)
  container.querySelector('#room-sync-timecode-btn')?.addEventListener('click', () => {
    if (!canControlPlayback()) {
      showToast(tr('wt_host_only_control', 'Управлять воспроизведением может только хост'), 'warning');
      return;
    }
    if (!adapter.el || !adapter.el.isConnected) attachPlayerToRoom();
    const snap = readLocalPlaybackSnapshot();
    if (!snap.hasLiveSource && snap.currentTime <= 0) {
      showToast(tr('wt_player_not_ready', 'Дождитесь загрузки видео для синхронизации'), 'warning');
      return;
    }
    broadcastPlaybackState(snap.isPlaying, snap.currentTime, snap.playbackRate, 'seek');
    showToast(tr('wt_synced_timecode', 'Таймкод синхронизирован со всеми участниками'), 'info');
  });

  // Host moderation controls
  container.querySelector('#room-control-mode-btn')?.addEventListener('click', () => {
    setWatchRoomControlMode(currentRoom?.controlMode === 'everyone' ? 'host_only' : 'everyone');
  });
  container.querySelector('#room-lock-btn')?.addEventListener('click', () => toggleWatchRoomLock());
  container.querySelector('#room-ready-check-btn')?.addEventListener('click', () => sendReadyCheck(false));

  // Reactions toggle & reaction triggers
  const rxToggleBtn = container.querySelector('#room-reactions-toggle-btn');
  if (rxToggleBtn) {
    rxToggleBtn.addEventListener('click', () => {
      reactionsEnabled = !reactionsEnabled;
      try { localStorage.setItem('storm_wt_reactions_enabled', reactionsEnabled ? '1' : '0'); } catch (_) { /* storm-monolith handled */ void _; }
      rxToggleBtn.textContent = reactionsEnabled
        ? tr('wt_reactions_on', 'Реакции: Вкл')
        : tr('wt_reactions_off', 'Реакции: Выкл');
      rxToggleBtn.className = `storm-btn storm-btn-sm ${reactionsEnabled ? 'storm-btn-secondary' : 'storm-btn-danger'}`;
    });
  }

  container.querySelectorAll('.reaction-trigger-btn').forEach(btn => {
    btn.addEventListener('click', () => sendLiveReaction(btn.dataset.emoji));
  });

  // Formatting buttons
  container.querySelectorAll('.chat-format-btn').forEach(btn => {
    btn.addEventListener('click', () => applyTextFormatting(btn.dataset.tag));
  });

  // Cancel reply
  container.querySelector('#cancel-reply-btn')?.addEventListener('click', () => {
    currentReplyTo = null;
    const banner = document.getElementById('chat-reply-banner');
    if (banner) banner.style.display = 'none';
  });

  // Smart scroll & unread pill
  const msgContainer = container.querySelector('#watch-room-chat-messages');
  const unreadPill = container.querySelector('#wt-unread-pill');
  if (msgContainer) {
    msgContainer.addEventListener('scroll', () => {
      if (isNearBottom(msgContainer) && unreadMessagesCount > 0) {
        unreadMessagesCount = 0;
        updateUnreadIndicators();
      }
    }, { passive: true });
  }
  if (unreadPill && msgContainer) {
    unreadPill.addEventListener('click', () => {
      msgContainer.scrollTop = msgContainer.scrollHeight;
      unreadMessagesCount = 0;
      updateUnreadIndicators();
    });
  }

  // Stickers & emojis popover (cursor-aware insertion)
  const stickersBtn = container.querySelector('#toggle-stickers-btn');
  const stickersPopover = container.querySelector('#chat-stickers-popover');
  const stickersContent = container.querySelector('#stickers-grid-content');
  const chatInput = container.querySelector('#watch-chat-input');

  const renderStickersTab = (tab) => {
    if (!stickersContent) return;
    stickersContent.innerHTML = '';
    if (CHAT_EMOJI_CATEGORIES[tab]) {
      CHAT_EMOJI_CATEGORIES[tab].list.forEach(emoji => {
        const div = document.createElement('button');
        div.type = 'button';
        div.className = 'sticker-item';
        div.textContent = emoji;
        div.addEventListener('click', () => {
          insertAtCursor(chatInput, emoji);
          if (stickersPopover) stickersPopover.style.display = 'none';
        });
        stickersContent.appendChild(div);
      });
    } else {
      (CHAT_STICKER_PACKS[tab] || []).forEach(st => {
        const div = document.createElement('button');
        div.type = 'button';
        div.className = 'sticker-item';
        div.textContent = st.icon;
        div.title = st.label;
        div.addEventListener('click', () => {
          sendRoomChatMessage(st.icon, currentReplyTo);
          currentReplyTo = null;
          const banner = document.getElementById('chat-reply-banner');
          if (banner) banner.style.display = 'none';
          if (stickersPopover) stickersPopover.style.display = 'none';
        });
        stickersContent.appendChild(div);
      });
    }
  };

  if (stickersBtn && stickersPopover) {
    stickersBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isVisible = stickersPopover.style.display === 'block';
      stickersPopover.style.display = isVisible ? 'none' : 'block';
      if (!isVisible) renderStickersTab('top');
    });

    container.querySelectorAll('.stickers-tab-btn').forEach(tabBtn => {
      tabBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        container.querySelectorAll('.stickers-tab-btn').forEach(b => b.classList.remove('active'));
        tabBtn.classList.add('active');
        renderStickersTab(tabBtn.dataset.tab);
      });
    });
  }

  // Typing & Chat form submission
  if (chatInput) {
    chatInput.addEventListener('input', () => {
      if (chatInput.value.trim().length > 0) notifyLocalTyping();
      else stopLocalTypingSignal();
    });
  }

  const chatForm = container.querySelector('#watch-room-chat-form');
  if (chatForm && chatInput) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      sendRoomChatMessage(chatInput.value, currentReplyTo);
      chatInput.value = '';
      currentReplyTo = null;
      const banner = document.getElementById('chat-reply-banner');
      if (banner) banner.style.display = 'none';
      if (stickersPopover) stickersPopover.style.display = 'none';
    });
  }

  updateHostControlsUi();
  renderReadyCheckBanner();
  renderPinnedMessageBanner();
  renderParticipants(room.participants);
  renderAllChatMessages(room.messages);
  renderTypingIndicator();
  updateUnreadIndicators();
}

function insertAtCursor(input, snippet) {
  if (!input) return;
  const val = input.value || '';
  const start = typeof input.selectionStart === 'number' ? input.selectionStart : val.length;
  const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : val.length;
  input.value = val.slice(0, start) + snippet + val.slice(end);
  const nextPos = start + snippet.length;
  input.focus();
  try {
    input.setSelectionRange(nextPos, nextPos);
  } catch (_) { /* storm-monolith handled */ void _; }
  notifyLocalTyping();
}

function applyTextFormatting(tag) {
  const input = document.getElementById('watch-chat-input');
  if (!input) return;

  const start = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
  const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : input.value.length;
  const sel = input.value.substring(start, end);

  let before = '';
  let after = '';
  switch (tag) {
    case 'bold': before = '**'; after = '**'; break;
    case 'italic': before = '*'; after = '*'; break;
    case 'code': before = '`'; after = '`'; break;
    case 'strike': before = '~~'; after = '~~'; break;
    case 'quote': before = '> '; after = ''; break;
    default: return;
  }

  const defaultText = tag === 'quote' ? 'Цитата' : 'текст';
  const replacement = before + (sel || defaultText) + after;
  input.value = input.value.substring(0, start) + replacement + input.value.substring(end);
  input.focus();
  const newStart = start + before.length;
  const newEnd = newStart + (sel.length || defaultText.length);
  try {
    input.setSelectionRange(newStart, newEnd);
  } catch (_) { /* storm-monolith handled */ void _; }
}

function mentionParticipant(username) {
  const input = document.getElementById('watch-chat-input');
  if (!input || !username) return;
  const mention = `@${username}, `;
  if (!input.value.includes(mention)) {
    insertAtCursor(input, mention);
  } else {
    input.focus();
  }
}

function renderParticipants(participants) {
  const container = document.getElementById('watch-room-participants');
  if (!container) return;
  const list = Array.isArray(participants) ? participants : [];

  container.innerHTML = `
    <div style="font-size: 11px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px;">
      ${escapeHtml(tr('wt_viewers_count', 'Зрители ({count}):', { count: list.length }))}
    </div>
    <div class="participants-avatars-row">
      ${list.map(p => {
        const safeName = escapeHtml(p.username || 'Гость');
        const safeAvatar = escapeHtml(toSafeAvatarUrl(p.avatar));
        const safeCid = escapeHtml(p.clientId || '');
        const isSelf = Boolean(myClientId && p.clientId === myClientId);
        const canModerate = Boolean(isHost && !isSelf && p.clientId);
        const latTitle = p.latencyMs > 0 ? ` - ${p.latencyMs} мс` : '';
        const statusIcons = [
          p.isHost ? `<span class="host-crown" title="Хост" style="display:inline-flex;align-items:center;">${stormIcon('crown', 12)}</span>` : '',
          p.isBuffering ? `<span class="wt-p-buffering" title="Буферизация" style="display:inline-flex;align-items:center;">${stormIcon('hourglass', 12)}</span>` : '',
          p.isReady === true ? `<span class="wt-p-ready" title="Готов" style="display:inline-flex;align-items:center;">${stormIcon('check-circle', 12)}</span>` : '',
          p.isReady === false ? `<span class="wt-p-not-ready" title="Не готов" style="display:inline-flex;align-items:center;">${stormIcon('pause', 12)}</span>` : ''
        ].join('');

        return `
          <div class="participant-badge ${p.isHost ? 'is-host' : ''} ${p.isBuffering ? 'is-buffering' : ''}" data-client-id="${safeCid}" data-username="${safeName}" title="${safeName}${p.isHost ? ' (Хост)' : ''}${escapeHtml(latTitle)}" style="cursor:pointer;">
            <img class="wt-p-avatar" src="${safeAvatar}" alt="${safeName}">
            <span class="wt-p-name">${safeName}</span>
            ${statusIcons}
            ${canModerate ? `
              <span class="wt-p-mod-actions" style="display:inline-flex;gap:2px;margin-left:3px;">
                <button type="button" class="wt-p-mod-btn wt-transfer-host-btn" data-cid="${safeCid}" title="${escapeHtml(tr('wt_transfer_host', 'Передать права хоста'))}" aria-label="${escapeHtml(tr('wt_transfer_host', 'Передать права хоста'))}" style="background:transparent;border:none;cursor:pointer;padding:0 2px;display:inline-flex;align-items:center;">${stormIcon('crown', 12)}</button>
                <button type="button" class="wt-p-mod-btn wt-kick-btn" data-cid="${safeCid}" title="${escapeHtml(tr('wt_kick_user', 'Исключить из кинозала'))}" aria-label="${escapeHtml(tr('wt_kick_user', 'Исключить из кинозала'))}" style="background:transparent;border:none;cursor:pointer;padding:0 2px;display:inline-flex;align-items:center;">${stormIcon('ban', 12)}</button>
              </span>
            ` : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('.wt-p-avatar').forEach(img => {
    img.addEventListener('error', () => {
      if (!img.src.endsWith('assets/favicon.svg')) img.src = 'assets/favicon.svg';
    });
  });

  container.querySelectorAll('.participant-badge').forEach(badge => {
    badge.addEventListener('click', (e) => {
      if (e.target.closest('.wt-p-mod-btn')) return;
      mentionParticipant(badge.dataset.username);
    });
  });

  container.querySelectorAll('.wt-transfer-host-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      transferWatchRoomHost(btn.dataset.cid);
    });
  });

  container.querySelectorAll('.wt-kick-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      kickWatchRoomParticipant(btn.dataset.cid);
    });
  });
}

function isNearBottom(el) {
  if (!el) return true;
  return (el.scrollHeight - el.scrollTop - el.clientHeight) < 64;
}

function renderAllChatMessages(messages) {
  const container = document.getElementById('watch-room-chat-messages');
  if (!container) return;
  container.innerHTML = '';
  const list = (Array.isArray(messages) ? messages : []).slice(-MAX_CHAT_MESSAGES);
  list.forEach(msg => appendChatMessage(msg, { forceScroll: true, isHydrate: true }));
  container.scrollTop = container.scrollHeight;
  unreadMessagesCount = 0;
  updateUnreadIndicators();
}

function appendChatMessage(msg, { forceScroll = false, isHydrate = false } = {}) {
  const container = document.getElementById('watch-room-chat-messages');
  if (!container || !msg) return;

  const wasNearBottom = forceScroll || isNearBottom(container);
  const row = document.createElement('div');
  row.dataset.msgId = String(msg.id || '');
  const localTime = formatLocalTime(msg.timestamp, msg.time);

  if (msg.kind === 'system') {
    row.className = 'watch-chat-msg is-system';
    row.style.cssText = 'font-size:11px;color:var(--text-muted);text-align:center;padding:3px 8px;border-radius:10px;background:var(--hyp-surf-2, rgba(255,255,255,0.04));align-self:center;max-width:95%;';
    row.innerHTML = `<span class="chat-msg-time">${escapeHtml(localTime)}</span><span>${escapeHtml(msg.text)}</span>`;
  } else {
    const currentUser = getUser();
    const isAuthor = Boolean(
      (myClientId && msg.senderClientId && msg.senderClientId === myClientId) ||
      (currentUser && msg.userId !== undefined && msg.userId !== null && String(msg.userId) === String(currentUser.id))
    );
    const canDelete = isAuthor || isHost;

    row.className = 'watch-chat-msg';
    const formattedContent = formatChatMessageText(msg.text);
    const safeAuthor = escapeHtml(msg.username || 'Гость');
    const quoteHtml = msg.replyTo
      ? `<div class="chat-msg-quote">${stormIcon('reply', 12)} <b>@${escapeHtml(msg.replyTo.username)}:</b> ${escapeHtml(msg.replyTo.text)}</div>`
      : '';

    row.innerHTML = `
      ${quoteHtml}
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
        <div style="flex:1;min-width:0;">
          <span class="chat-msg-time">${escapeHtml(localTime)}</span>
          <span class="chat-msg-author">${safeAuthor}${msg.isHost ? ` <span class="host-crown" title="Хост" style="display:inline-flex;align-items:center;vertical-align:middle;">${stormIcon('crown', 12)}</span>` : ''}:</span>
          <span class="chat-msg-text">${formattedContent}</span>
        </div>
        <div class="chat-msg-actions" style="display:inline-flex;gap:3px;flex-shrink:0;">
          <button type="button" class="chat-msg-action-btn reply-btn" title="${escapeHtml(tr('wt_reply', 'Ответить'))}" aria-label="${escapeHtml(tr('wt_reply', 'Ответить'))}" style="min-width:26px;min-height:26px;display:inline-flex;align-items:center;justify-content:center;">${stormIcon('chat', 13)}</button>
          ${isHost ? `<button type="button" class="chat-msg-action-btn pin-btn" title="${escapeHtml(tr('wt_pin', 'Закрепить сообщение'))}" aria-label="${escapeHtml(tr('wt_pin', 'Закрепить сообщение'))}" style="min-width:26px;min-height:26px;display:inline-flex;align-items:center;justify-content:center;">${stormIcon('pin', 13)}</button>` : ''}
          ${canDelete ? `<button type="button" class="chat-msg-action-btn delete-btn" title="${escapeHtml(tr('wt_delete', 'Удалить сообщение'))}" aria-label="${escapeHtml(tr('wt_delete', 'Удалить сообщение'))}" style="min-width:26px;min-height:26px;display:inline-flex;align-items:center;justify-content:center;">${stormIcon('trash', 13)}</button>` : ''}
        </div>
      </div>
    `;

    row.querySelector('.reply-btn')?.addEventListener('click', () => {
      currentReplyTo = {
        id: msg.id,
        username: msg.username || 'Гость',
        text: String(msg.text || '').slice(0, 140)
      };
      const banner = document.getElementById('chat-reply-banner');
      const authorName = document.getElementById('reply-author-name');
      const textPreview = document.getElementById('reply-text-preview');
      if (banner && authorName && textPreview) {
        authorName.textContent = `@${currentReplyTo.username}`;
        textPreview.textContent = currentReplyTo.text.length > 42
          ? `${currentReplyTo.text.slice(0, 42)}...`
          : currentReplyTo.text;
        banner.style.display = 'flex';
      }
      document.getElementById('watch-chat-input')?.focus();
    });

    row.querySelector('.pin-btn')?.addEventListener('click', () => {
      pinRoomChatMessage(msg.id);
    });

    row.querySelector('.delete-btn')?.addEventListener('click', () => {
      deleteRoomChatMessage(msg.id);
    });
  }

  container.appendChild(row);
  while (container.children.length > MAX_CHAT_MESSAGES) {
    container.firstElementChild?.remove();
  }

  if (wasNearBottom && !isSidebarMinimized) {
    container.scrollTop = container.scrollHeight;
  } else if (!isHydrate && msg.kind !== 'system') {
    unreadMessagesCount += 1;
    updateUnreadIndicators();
  }
}

// ==========================================================================
// MINIMIZE / EXPAND / FOCUS HELPERS
// ==========================================================================
export function toggleWatchRoomMinimize(forceMinimize) {
  const sidebar = document.getElementById('watch-together-sidebar');
  const pill = document.getElementById('watch-together-mini-pill');
  if (!sidebar) return;

  const shouldMin = typeof forceMinimize === 'boolean'
    ? forceMinimize
    : sidebar.style.display !== 'none';

  isSidebarMinimized = shouldMin;
  if (shouldMin) {
    sidebar.style.display = 'none';
    if (pill && currentRoom) {
      pill.style.display = 'inline-flex';
    }
  } else {
    sidebar.style.display = 'flex';
    if (pill) pill.style.display = 'none';
    const msgContainer = document.getElementById('watch-room-chat-messages');
    if (msgContainer) {
      msgContainer.scrollTop = msgContainer.scrollHeight;
    }
    unreadMessagesCount = 0;
  }

  syncWatchRoomDocking();
  updateUnreadIndicators();
}

export function openOrFocusWatchRoomPanel() {
  if (!currentRoom) return false;
  toggleWatchRoomMinimize(false);
  const input = document.getElementById('watch-chat-input');
  if (input) {
    try { input.focus(); } catch (_) { /* storm-monolith handled */ void _; }
  }
  return true;
}

if (typeof window !== 'undefined') {
  window.toggleWatchRoomMinimize = toggleWatchRoomMinimize;
  window.openOrFocusWatchRoomPanel = openOrFocusWatchRoomPanel;
}
