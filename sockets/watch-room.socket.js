// ==========================================================================
// STORM MULTIMEDIA 1.9.5 - WATCH TOGETHER ("КИНОЗАЛ") BACKEND ENGINE
// Single source of truth for Watch Rooms, NTP sync, moderation, rate-limits,
// and universal embed iframe sync bridge.
// ==========================================================================

import nodeCrypto from 'node:crypto';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars (unbiased with byte & 31)
const ROOM_CODE_LENGTH = 6;
const MAX_MESSAGES = 150;
const MAX_MESSAGE_TEXT = 500;
const MAX_REPLY_TEXT = 140;
const MAX_USERNAME_LEN = 32;
const MAX_TITLE_LEN = 120;
export const ROOM_INACTIVITY_TTL_MS = 24 * 60 * 60 * 1000;
export const ROOM_CODE_REGEX = /^[A-Z0-9-]{4,24}$/;
export const MAX_ROOM_NAME_LEN = 80;
const ROOM_TOMBSTONE_TTL_MS = 10 * 60 * 1000;
const ACTIVE_PING_DB_SAVE_INTERVAL_MS = 5 * 60 * 1000;
const DB_SAVE_THROTTLE_MS = 2500;
const READY_CHECK_TIMEOUT_MS = 30000;
const READY_COUNTDOWN_SECONDS = 3;
const PLAYBACK_SYSTEM_MSG_THROTTLE_MS = 4000;

const RATE_LIMIT_CONFIG = {
  chat: { capacity: 5, windowMs: 5000 },
  reactions: { capacity: 8, windowMs: 4000 },
  sync: { capacity: 12, windowMs: 2000 },
  typing: { capacity: 4, windowMs: 3000 },
  control: { capacity: 10, windowMs: 5000 }
};

const QUICK_REACTION_WHITELIST = new Set([
  '❤️', '🔥', '😂', '😱', '👏', '🍿', '🚀', '💎',
  '👍', '👎', '🤩', '😍', '😭', '💀', '🎉', '⚡',
  '💯', '👑', '😎', '🤯', '🥳', '💔', '👀', '🫡',
  '🗿', '🎬', '🍕', '🥤', '🍷', '✨', '🙏', '🤝',
  '😈', '🐱', '🐸', '❤️‍🔥', '⭐', '🏆', '💥', '🌈'
]);

const graphemeSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('en', { granularity: 'grapheme' })
  : null;

function clamp(val, min, max) {
  return Math.min(Math.max(val, min), max);
}

function sanitizeText(val, maxLen = 200) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeUsername(val) {
  const clean = sanitizeText(val, MAX_USERNAME_LEN).replace(/[\r\n\t]+/g, ' ').trim();
  return clean || 'Гость';
}

export function sanitizeRoomTitle(raw) {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ROOM_NAME_LEN);
}

function sanitizeSafeUrl(raw, maxLen = 512) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  if (/[\u0000-\u001F\u007F<>"'`\s]/.test(trimmed)) return null;
  if (/^(?:javascript|vbscript|data|file):/i.test(trimmed)) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('assets/')) {
    if (trimmed.startsWith('//')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return null;
}

function sanitizeMedia(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  const blockedKeys = new Set(['__proto__', 'constructor', 'prototype']);
  const urlKeys = new Set(['poster', 'backdrop', 'image', 'thumbnail', 'url', 'embed_url', 'stream_url', 'iframe_url']);
  let count = 0;

  for (const [k, v] of Object.entries(raw)) {
    if (blockedKeys.has(k) || count >= 48) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') {
      if (urlKeys.has(k)) {
        const safe = sanitizeSafeUrl(v, 1024);
        if (safe) {
          out[k] = safe;
          count++;
        }
      } else {
        out[k] = sanitizeText(v, k === 'description' || k === 'overview' ? 1000 : 256);
        count++;
      }
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
      count++;
    } else if (typeof v === 'boolean') {
      out[k] = v;
      count++;
    } else if (Array.isArray(v)) {
      out[k] = v
        .slice(0, 20)
        .filter(item => typeof item === 'string' || typeof item === 'number')
        .map(item => (typeof item === 'string' ? sanitizeText(item, 100) : item));
      count++;
    }
  }

  try {
    if (JSON.stringify(out).length > 32768) {
      return {
        id: out.id || out.tmdb_id || null,
        title: out.title || 'Медиа',
        year: out.year || '',
        poster: out.poster || null,
        type: out.type || out.media_type || 'movie'
      };
    }
  } catch (_) {
    return null;
  }

  return Object.keys(out).length > 0 ? out : null;
}

function countGraphemes(str) {
  if (graphemeSegmenter) {
    let n = 0;
    for (const _ of graphemeSegmenter.segment(str)) n++;
    return n;
  }
  return Array.from(str).length;
}

function sanitizeReactionEmoji(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 32) return null;
  if (QUICK_REACTION_WHITELIST.has(trimmed)) return trimmed;
  if (/[<>&"'`a-zA-Z0-9\r\n\t]/.test(trimmed)) return null;
  if (countGraphemes(trimmed) > 8) return null;
  // Allow only Unicode emoji pictographs + modifiers/ZWJ/variation selectors
  if (!/^[\p{Extended_Pictographic}\p{Emoji_Component}\uFE0F\u200D]+$/u.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function extractTokenFromReq(req) {
  if (!req || !req.headers) return '';
  const authHeader = String(req.headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  const cookieHeader = String(req.headers.cookie || '');
  if (!cookieHeader) return '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === 'storm_token' || key === 'token' || key === 'session_token') {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch (_) {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return '';
}

function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .trim()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

function safeTimingEqual(cryptoLib, a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  try {
    return cryptoLib.timingSafeEqual(bufA, bufB);
  } catch (_) {
    return false;
  }
}

function safeSend(ws, payloadObj) {
  if (!ws || ws.readyState !== 1) return false;
  try {
    ws.send(typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj));
    return true;
  } catch (_) {
    return false;
  }
}

function broadcastRoom(room, payloadObj, excludeWs = null) {
  if (!room || !room.participants) return;
  const raw = typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);
  for (const [client] of room.participants) {
    if (excludeWs && client === excludeWs) continue;
    if (client.readyState === 1) {
      try {
        client.send(raw);
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  }
}

function createDefaultEpisodeState(prev = null) {
  const s = prev && typeof prev === 'object' ? prev : {};
  return {
    season: Math.max(1, Number(s.season) || 1),
    episode: Math.max(1, Number(s.episode) || 1),
    voiceoverId: s.voiceoverId !== undefined && s.voiceoverId !== '' ? s.voiceoverId : null,
    voiceoverName: sanitizeText(s.voiceoverName || '', 80),
    playerId: s.playerId !== undefined && s.playerId !== '' ? sanitizeText(s.playerId, 64) : null
  };
}

function createDefaultPlayback(prev = null) {
  const p = prev && typeof prev === 'object' ? prev : {};
  return {
    isPlaying: Boolean(p.isPlaying),
    currentTime: Number.isFinite(Number(p.currentTime)) ? Math.max(0, Number(p.currentTime)) : 0,
    playbackRate: clamp(Number(p.playbackRate) || 1, 0.25, 4),
    seq: Math.max(1, Number(p.seq) || 1),
    updatedAt: Number(p.updatedAt) || Date.now(),
    reason: sanitizeText(p.reason || 'init', 32) || 'init'
  };
}

function serializeParticipant(p) {
  if (!p) return null;
  return {
    clientId: p.clientId,
    id: p.id,
    username: p.username,
    avatar: p.avatar || null,
    isHost: Boolean(p.isHost),
    isBuffering: Boolean(p.isBuffering),
    bufferPercent: Number(p.bufferPercent) || 0,
    latencyMs: Number(p.latencyMs) || 0,
    isReady: typeof p.isReady === 'boolean' ? p.isReady : null,
    joinedAt: p.joinedAt
  };
}

function serializeParticipants(room) {
  if (!room || !room.participants) return [];
  return Array.from(room.participants.values()).map(serializeParticipant);
}

function serializeReadyCheck(rc) {
  if (!rc) return null;
  return {
    id: rc.id,
    startedBy: rc.startedBy,
    startedAt: rc.startedAt,
    expiresAt: rc.expiresAt,
    status: rc.status,
    countdownSec: rc.countdownSec || 0,
    countdownStartAt: rc.countdownStartAt || null,
    responses: { ...(rc.responses || {}) }
  };
}

function serializeRoomSnapshot(room) {
  return {
    code: room.code,
    title: room.title || room.name || `Комната ${room.hostName || 'Хоста'}`,
    name: room.name || room.title || `Комната ${room.hostName || 'Хоста'}`,
    hostName: room.hostName || 'Хост',
    hostClientId: room.hostClientId || null,
    isPrivate: Boolean(room.isPrivate),
    isLocked: Boolean(room.isLocked),
    controlMode: room.controlMode === 'everyone' ? 'everyone' : 'host_only',
    media: room.media || null,
    episodeState: room.episodeState,
    pinnedMessage: room.pinnedMessage || null,
    playback: { ...room.playback, serverTime: Date.now() },
    readyCheck: serializeReadyCheck(room.readyCheck),
    participantsCount: room.participants ? room.participants.size : 0,
    createdAt: room.createdAt || Date.now(),
    updatedAt: room.updatedAt || Date.now(),
    lastActivityAt: room.lastActivityAt || room.updatedAt || Date.now()
  };
}

// ==========================================================================
// MAIN FACTORY: createWatchRoomManager
// ==========================================================================
export function createWatchRoomManager({
  watchRooms,
  getUserByToken,
  getUserByTokenAsync,
  saveWatchRoomDb,
  getWatchRoomDb,
  deleteWatchRoomDb,
  deleteExpiredWatchRoomsDb,
  crypto: cryptoOverride
} = {}) {
  const roomsMap = watchRooms instanceof Map ? watchRooms : new Map();
  const cryptoLib = cryptoOverride || nodeCrypto;
  const socketBuckets = new WeakMap();
  const recentlyClosedCodes = new Map();

  function pruneTombstones(now = Date.now()) {
    for (const [c, ts] of recentlyClosedCodes.entries()) {
      if (now - ts >= ROOM_TOMBSTONE_TTL_MS) recentlyClosedCodes.delete(c);
    }
  }

  function isTombstoned(code, now = Date.now()) {
    const ts = recentlyClosedCodes.get(code);
    if (!ts) return false;
    if (now - ts >= ROOM_TOMBSTONE_TTL_MS) {
      recentlyClosedCodes.delete(code);
      return false;
    }
    return true;
  }

  function isRoomExpired(room, now = Date.now()) {
    if (!room) return true;
    const lastAct = Number(room.lastActivityAt || room.updatedAt || room.createdAt || 0);
    if (lastAct <= 0) return false;
    return (now - lastAct) >= ROOM_INACTIVITY_TTL_MS;
  }

  function consumeRateLimit(ws, bucketKey) {
    const cfg = RATE_LIMIT_CONFIG[bucketKey] || RATE_LIMIT_CONFIG.control;
    let perSocket = socketBuckets.get(ws);
    if (!perSocket) {
      perSocket = new Map();
      socketBuckets.set(ws, perSocket);
    }
    const now = Date.now();
    let bucket = perSocket.get(bucketKey);
    if (!bucket) {
      bucket = { tokens: cfg.capacity, lastRefill: now };
      perSocket.set(bucketKey, bucket);
    }
    const elapsed = Math.max(0, now - bucket.lastRefill);
    if (elapsed > 0) {
      const refill = (elapsed / cfg.windowMs) * cfg.capacity;
      bucket.tokens = Math.min(cfg.capacity, bucket.tokens + refill);
      bucket.lastRefill = now;
    }
    if (bucket.tokens < 1) {
      return false;
    }
    bucket.tokens -= 1;
    return true;
  }

  function scheduleThrottledDbSave(room, immediate = false) {
    if (typeof saveWatchRoomDb !== 'function' || !room) return;
    const persistNow = () => {
      const saveTs = Date.now();
      room.lastSavedAt = saveTs;
      room.saveTimer = null;
      const activityTs = Number(room.lastActivityAt || room.updatedAt) || saveTs;
      const hostSecretHash = room.hostSecret
        ? cryptoLib.createHash('sha256').update(String(room.hostSecret)).digest('hex')
        : (room.hostSecretHash || null);
      try {
        saveWatchRoomDb({
          id: room.code,
          name: room.title || room.name || `Комната ${room.hostName || 'Хоста'}`,
          hostId: room.hostUserId ?? null,
          hostName: room.hostName || 'Хост',
          currentMedia: room.media || null,
          isPlaying: Boolean(room.playback?.isPlaying),
          currentTime: Number(room.playback?.currentTime) || 0,
          isPrivate: Boolean(room.isPrivate),
          isLocked: Boolean(room.isLocked),
          controlMode: room.controlMode === 'everyone' ? 'everyone' : 'host_only',
          hostSecretHash,
          createdAt: Number(room.createdAt) || activityTs,
          updatedAt: activityTs,
          lastActivityAt: activityTs
        });
      } catch (_) { /* storm-monolith handled */ void _; }
    };

    const elapsed = Date.now() - (room.lastSavedAt || 0);
    if (immediate || elapsed >= DB_SAVE_THROTTLE_MS) {
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = null;
      }
      persistNow();
      return;
    }

    if (!room.saveTimer) {
      room.saveTimer = setTimeout(persistNow, DB_SAVE_THROTTLE_MS - elapsed);
      if (typeof room.saveTimer.unref === 'function') room.saveTimer.unref();
    }
  }

  function touchRoomActivity(room, { persist = false, immediate = false, now = Date.now() } = {}) {
    if (!room) return;
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    room.lastActivityAt = ts;
    room.updatedAt = ts;
    if (persist || immediate) {
      scheduleThrottledDbSave(room, immediate);
    }
  }

  function ensureRoomNormalized(rawRoom) {
    if (!rawRoom || typeof rawRoom !== 'object') return null;
    const code = normalizeRoomCode(rawRoom.code || rawRoom.id);
    if (!code) return null;

    rawRoom.code = code;
    rawRoom.hostName = sanitizeUsername(rawRoom.hostName || 'Хост');
    rawRoom.title = sanitizeRoomTitle(rawRoom.title || rawRoom.name) || sanitizeRoomTitle(`Комната ${rawRoom.hostName}`) || 'Комната';
    rawRoom.name = rawRoom.title;
    if (rawRoom.hostUserId === undefined) rawRoom.hostUserId = rawRoom.hostId ?? null;
    if (rawRoom.hostClientId === undefined) rawRoom.hostClientId = null;
    if (rawRoom.hostSecret === undefined) rawRoom.hostSecret = null;
    if (rawRoom.controlMode !== 'everyone' && rawRoom.controlMode !== 'host_only') {
      rawRoom.controlMode = 'host_only';
    }
    rawRoom.isLocked = Boolean(rawRoom.isLocked);
    rawRoom.isPrivate = Boolean(rawRoom.isPrivate);
    if (rawRoom.pinnedMessage === undefined) rawRoom.pinnedMessage = null;
    rawRoom.episodeState = createDefaultEpisodeState(rawRoom.episodeState);
    rawRoom.playback = createDefaultPlayback(rawRoom.playback);
    if (!(rawRoom.participants instanceof Map)) rawRoom.participants = new Map();
    if (!Array.isArray(rawRoom.messages)) rawRoom.messages = [];
    if (rawRoom.messages.length > MAX_MESSAGES) {
      rawRoom.messages = rawRoom.messages.slice(-MAX_MESSAGES);
    }
    if (rawRoom.readyCheck === undefined) rawRoom.readyCheck = null;
    if (rawRoom.cleanupTimer === undefined) rawRoom.cleanupTimer = null;
    if (rawRoom.saveTimer === undefined) rawRoom.saveTimer = null;
    if (typeof rawRoom.lastSavedAt !== 'number') rawRoom.lastSavedAt = 0;
    if (typeof rawRoom.lastPlaybackSystemMsgAt !== 'number') rawRoom.lastPlaybackSystemMsgAt = 0;
    if (typeof rawRoom.msgSeq !== 'number') rawRoom.msgSeq = rawRoom.messages.length;
    if (typeof rawRoom.createdAt !== 'number' || !Number.isFinite(rawRoom.createdAt)) rawRoom.createdAt = Date.now();
    if (typeof rawRoom.updatedAt !== 'number' || !Number.isFinite(rawRoom.updatedAt)) rawRoom.updatedAt = rawRoom.createdAt;
    if (typeof rawRoom.lastActivityAt !== 'number' || !Number.isFinite(rawRoom.lastActivityAt)) {
      rawRoom.lastActivityAt = rawRoom.updatedAt;
    }

    return rawRoom;
  }

  function hydrateDbRecord(dbRec, { now = Date.now() } = {}) {
    if (!dbRec || !dbRec.id) return null;
    const code = normalizeRoomCode(dbRec.id);
    if (!code) return null;
    if (isTombstoned(code, now)) return null;

    const lastActivityAt = Number(dbRec.lastActivityAt ?? dbRec.updated_at ?? dbRec.updatedAt ?? dbRec.createdAt ?? 0);
    if (lastActivityAt > 0 && (now - lastActivityAt) >= ROOM_INACTIVITY_TTL_MS) {
      if (roomsMap.has(code)) {
        const existing = roomsMap.get(code);
        if (existing?.saveTimer) clearTimeout(existing.saveTimer);
        if (existing?.cleanupTimer) clearTimeout(existing.cleanupTimer);
        roomsMap.delete(code);
      }
      recentlyClosedCodes.set(code, now);
      pruneTombstones(now);
      if (typeof deleteWatchRoomDb === 'function') {
        try { deleteWatchRoomDb(code); } catch (_) { /* storm-monolith handled */ void _; }
      }
      return null;
    }

    // Не затираем уже активную в памяти комнату с участниками или более свежим состоянием
    const liveExisting = roomsMap.get(code);
    if (liveExisting) {
      ensureRoomNormalized(liveExisting);
      if (liveExisting.participants.size > 0 || (liveExisting.lastActivityAt || 0) >= lastActivityAt) {
        return liveExisting;
      }
    }

    const createdAt = Number(dbRec.createdAt ?? dbRec.created_at) || lastActivityAt || now;
    const updatedAt = lastActivityAt || now;
    const room = ensureRoomNormalized({
      code,
      title: dbRec.name || `Комната ${dbRec.hostName || 'Хоста'}`,
      name: dbRec.name || `Комната ${dbRec.hostName || 'Хоста'}`,
      hostUserId: dbRec.hostId ?? null,
      hostName: dbRec.hostName || 'Хост',
      hostClientId: null,
      hostSecret: null,
      hostSecretHash: dbRec.hostSecretHash || dbRec.host_secret_hash || null,
      media: sanitizeMedia(dbRec.currentMedia),
      isPrivate: Boolean(dbRec.isPrivate ?? dbRec.is_private),
      isLocked: Boolean(dbRec.isLocked ?? dbRec.is_locked),
      controlMode: (dbRec.controlMode ?? dbRec.control_mode) === 'everyone' ? 'everyone' : 'host_only',
      pinnedMessage: null,
      episodeState: createDefaultEpisodeState(),
      playback: {
        isPlaying: Boolean(dbRec.isPlaying),
        currentTime: Number(dbRec.currentTime) || 0,
        playbackRate: 1,
        seq: 1,
        updatedAt,
        reason: 'restored'
      },
      participants: new Map(),
      messages: [],
      readyCheck: null,
      cleanupTimer: null,
      createdAt,
      updatedAt,
      lastActivityAt: updatedAt
    });
    if (room) roomsMap.set(code, room);
    return room;
  }

  function closeRoom(rawCode, { reason = 'closed', message = '', actor = null } = {}) {
    const code = normalizeRoomCode(rawCode);
    if (!code) return { closed: false, found: false, code: '' };

    const room = roomsMap.get(code);
    let dbExists = false;
    if (!room && typeof getWatchRoomDb === 'function') {
      try {
        dbExists = Boolean(getWatchRoomDb(code));
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    if (!room && !dbExists) {
      return { closed: false, found: false, code };
    }

    const now = Date.now();
    let disconnectedCount = 0;
    const closeMessage = sanitizeText(
      message || (reason === 'inactivity_expired'
        ? 'Кинозал автоматически закрыт после 24 часов неактивности'
        : 'Кинозал закрыт администратором'),
      240
    );

    if (room) {
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = null;
      }
      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
      }
      clearReadyCheck(room, false);

      broadcastRoom(room, {
        type: 'room_closed',
        roomCode: code,
        code,
        reason,
        message: closeMessage,
        actor: actor || null,
        timestamp: now
      });

      for (const [clientWs] of room.participants) {
        clientWs.__watchRoomCode = null;
        clientWs.__watchClientId = null;
        disconnectedCount++;
      }
      room.participants.clear();
      roomsMap.delete(code);
    }

    recentlyClosedCodes.set(code, now);
    pruneTombstones(now);

    if (typeof deleteWatchRoomDb === 'function') {
      try {
        deleteWatchRoomDb(code);
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    return {
      closed: true,
      found: true,
      code,
      reason,
      disconnectedCount
    };
  }

  function renameRoom(rawCode, rawTitle, { actor = null } = {}) {
    const code = normalizeRoomCode(rawCode);
    const cleanTitle = sanitizeRoomTitle(rawTitle);
    if (!cleanTitle) {
      return { ok: false, notFound: false, error: 'Название комнаты не может быть пустым' };
    }
    const room = getOrLoadRoom(code);
    if (!room) {
      return { ok: false, notFound: true, error: 'Комната не найдена' };
    }
    const prevTitle = room.title || room.name || '';
    const now = Date.now();
    room.title = cleanTitle;
    room.name = cleanTitle;
    touchRoomActivity(room, { persist: true, immediate: true, now });

    broadcastRoom(room, {
      type: 'room_renamed',
      roomCode: room.code,
      code: room.code,
      title: cleanTitle,
      name: cleanTitle,
      roomName: cleanTitle,
      previousTitle: prevTitle,
      actor: actor || null,
      timestamp: now
    });
    const actorName = typeof actor === 'string' && actor.trim()
      ? actor.trim()
      : (actor && typeof actor === 'object' && actor.username ? String(actor.username) : 'Администратор');
    appendAndBroadcastSystemEvent(
      room,
      `${actorName} переименовал кинозал: ${cleanTitle}`,
      'room_renamed',
      { title: cleanTitle, previousTitle: prevTitle }
    );

    return {
      ok: true,
      code: room.code,
      title: cleanTitle,
      room: serializeRoomSnapshot(room)
    };
  }

  function sweepExpiredRooms({ now = Date.now(), includeAllEmpty = false } = {}) {
    pruneTombstones(now);
    const closedCodes = [];
    for (const [code, room] of Array.from(roomsMap.entries())) {
      ensureRoomNormalized(room);
      const expired = isRoomExpired(room, now);
      const isEmpty = !room.participants || room.participants.size === 0;
      if (expired || (includeAllEmpty && isEmpty)) {
        const res = closeRoom(code, {
          reason: expired ? 'inactivity_expired' : 'admin_sweep_empty',
          message: expired
            ? 'Кинозал автоматически закрыт после 24 часов неактивности'
            : 'Неактивный кинозал закрыт администратором',
          actor: expired ? 'system' : 'admin'
        });
        if (res.closed) closedCodes.push(code);
      }
    }
    const cutoffMs = now - ROOM_INACTIVITY_TTL_MS;
    let dbDeletedCount = 0;
    if (typeof deleteExpiredWatchRoomsDb === 'function') {
      try {
        dbDeletedCount = Number(deleteExpiredWatchRoomsDb(cutoffMs)) || 0;
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    return {
      closedCount: closedCodes.length,
      closedCodes,
      dbDeletedCount,
      cutoffMs
    };
  }

  function getOrLoadRoom(rawCode) {
    const code = normalizeRoomCode(rawCode);
    if (!code || isTombstoned(code)) return null;
    const existing = roomsMap.get(code);
    if (existing) {
      ensureRoomNormalized(existing);
      if (isRoomExpired(existing)) {
        closeRoom(code, {
          reason: 'inactivity_expired',
          message: 'Кинозал автоматически закрыт после 24 часов неактивности',
          actor: 'system'
        });
        return null;
      }
      return existing;
    }
    if (typeof getWatchRoomDb === 'function') {
      try {
        const dbRec = getWatchRoomDb(code);
        if (dbRec) return hydrateDbRecord(dbRec);
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    return null;
  }

  function generateUniqueRoomCode() {
    for (let attempt = 0; attempt < 64; attempt++) {
      const bytes = cryptoLib.randomBytes(ROOM_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += ROOM_CODE_ALPHABET[bytes[i] & 31];
      }
      if (roomsMap.has(code)) continue;
      if (typeof getWatchRoomDb === 'function') {
        try {
          if (getWatchRoomDb(code)) continue;
        } catch (_) { /* storm-monolith handled */ void _; }
      }
      return code;
    }
    // Ultra-rare fallback: 8-char code
    const fallbackBytes = cryptoLib.randomBytes(8);
    let fallbackCode = '';
    for (let i = 0; i < 8; i++) {
      fallbackCode += ROOM_CODE_ALPHABET[fallbackBytes[i] & 31];
    }
    return fallbackCode;
  }

  function appendAndBroadcastSystemEvent(room, text, eventType = 'system', meta = null) {
    if (!room || !text) return null;
    const now = Date.now();
    room.msgSeq = (room.msgSeq || 0) + 1;
    const sysMsg = {
      id: `msg_${now}_${room.msgSeq}`,
      kind: 'system',
      systemEvent: eventType,
      userId: 'system',
      senderClientId: null,
      username: 'Система',
      avatar: null,
      text: sanitizeText(text, MAX_MESSAGE_TEXT),
      timestamp: now,
      meta: meta || null
    };
    room.messages.push(sysMsg);
    while (room.messages.length > MAX_MESSAGES) room.messages.shift();
    broadcastRoom(room, { type: 'chat_received', message: sysMsg, overlay: false });
    return sysMsg;
  }

  function clearReadyCheck(room, broadcastCancel = false) {
    if (!room || !room.readyCheck) return;
    if (room.readyCheck.timer) {
      clearTimeout(room.readyCheck.timer);
      room.readyCheck.timer = null;
    }
    room.readyCheck = null;
    for (const p of room.participants.values()) {
      p.isReady = null;
    }
    if (broadcastCancel) {
      broadcastRoom(room, {
        type: 'ready_check_cancelled',
        participants: serializeParticipants(room)
      });
    }
  }

  function triggerReadyCountdown(room) {
    if (!room || !room.readyCheck || room.readyCheck.status === 'countdown') return;
    if (room.readyCheck.timer) {
      clearTimeout(room.readyCheck.timer);
      room.readyCheck.timer = null;
    }
    const now = Date.now();
    room.readyCheck.status = 'countdown';
    room.readyCheck.countdownSec = READY_COUNTDOWN_SECONDS;
    room.readyCheck.countdownStartAt = now;

    broadcastRoom(room, {
      type: 'ready_check_countdown',
      seconds: READY_COUNTDOWN_SECONDS,
      startAt: now + READY_COUNTDOWN_SECONDS * 1000,
      serverTime: now,
      readyCheck: serializeReadyCheck(room.readyCheck),
      participants: serializeParticipants(room)
    });

    room.readyCheck.timer = setTimeout(() => {
      if (!roomsMap.has(room.code) || room.participants.size === 0) return;
      const startNow = Date.now();
      room.playback.seq = (room.playback.seq || 1) + 1;
      room.playback.isPlaying = true;
      room.playback.updatedAt = startNow;
      room.playback.reason = 'ready_start';
      touchRoomActivity(room, { persist: true, now: startNow });

      clearReadyCheck(room, false);

      broadcastRoom(room, {
        type: 'playback_synced',
        roomCode: room.code,
        isPlaying: room.playback.isPlaying,
        currentTime: room.playback.currentTime,
        playbackRate: room.playback.playbackRate,
        seq: room.playback.seq,
        updatedAt: room.playback.updatedAt,
        serverTime: startNow,
        reason: 'ready_start',
        actor: { clientId: null, username: 'Кинозал', isHost: true },
        sender: 'Кинозал'
      });
      broadcastRoom(room, {
        type: 'ready_check_completed',
        participants: serializeParticipants(room)
      });
      appendAndBroadcastSystemEvent(room, 'Все готовы - синхронный старт просмотра!', 'ready_start');
    }, READY_COUNTDOWN_SECONDS * 1000);
    if (typeof room.readyCheck.timer.unref === 'function') room.readyCheck.timer.unref();
  }

  function evaluateReadyCheck(room) {
    if (!room || !room.readyCheck || room.readyCheck.status !== 'active') return;
    if (room.participants.size === 0) {
      clearReadyCheck(room, false);
      return;
    }
    const allReady = Array.from(room.participants.values()).every(
      p => room.readyCheck.responses[p.clientId] === true
    );
    if (allReady) {
      triggerReadyCountdown(room);
    }
  }

  function createRoom({ media = null, user = null, title = '', isPrivate = false, controlMode = 'host_only' } = {}) {
    const code = generateUniqueRoomCode();
    recentlyClosedCodes.delete(code);
    const hostSecret = cryptoLib.randomBytes(24).toString('hex');
    const hostName = sanitizeUsername(user?.username || 'Хост');
    const roomTitle = sanitizeRoomTitle(title) || sanitizeRoomTitle(`Комната ${hostName}`) || 'Комната';
    const normalizedMode = controlMode === 'everyone' ? 'everyone' : 'host_only';
    const now = Date.now();

    const room = ensureRoomNormalized({
      code,
      title: roomTitle,
      name: roomTitle,
      hostUserId: user?.id ?? null,
      hostName,
      hostClientId: null,
      hostSecret,
      media: sanitizeMedia(media),
      isPrivate: Boolean(isPrivate),
      isLocked: false,
      controlMode: normalizedMode,
      pinnedMessage: null,
      episodeState: createDefaultEpisodeState(),
      playback: {
        isPlaying: false,
        currentTime: 0,
        playbackRate: 1,
        seq: 1,
        updatedAt: now,
        reason: 'init'
      },
      participants: new Map(),
      messages: [],
      readyCheck: null,
      cleanupTimer: null,
      createdAt: now,
      updatedAt: now,
      lastActivityAt: now
    });

    roomsMap.set(code, room);
    touchRoomActivity(room, { persist: true, immediate: true, now });

    return {
      code: room.code,
      hostSecret,
      room: serializeRoomSnapshot(room)
    };
  }

  function getRoomPublicInfo(rawCode) {
    const room = getOrLoadRoom(rawCode);
    if (!room) return null;
    return serializeRoomSnapshot(room);
  }

  function listRooms({ includePrivate = false, includeAdminMeta = false, now = Date.now() } = {}) {
    const list = [];
    const expiredCodes = [];
    for (const [code, room] of Array.from(roomsMap.entries())) {
      ensureRoomNormalized(room);
      if (isRoomExpired(room, now)) {
        expiredCodes.push(code);
        continue;
      }
      if (room.isPrivate && !includePrivate) continue;

      const viewerCount = room.participants ? room.participants.size : 0;
      const isActiveNow = viewerCount > 0;
      const lastActivityAt = Number(room.lastActivityAt || room.updatedAt || room.createdAt) || now;
      const createdAt = Number(room.createdAt) || lastActivityAt;
      const updatedAt = Number(room.updatedAt) || lastActivityAt;
      const roomTitle = room.title || room.name || `Комната ${room.hostName}`;
      const mediaTitle = room.media?.title || '';

      const item = {
        code: room.code,
        title: roomTitle,
        roomName: roomTitle,
        mediaTitle,
        hostName: room.hostName || 'Хост',
        media: room.media ? {
          id: room.media.id || room.media.tmdb_id || null,
          title: room.media.title || '',
          poster: room.media.poster || null,
          year: room.media.year || '',
          quality: room.media.quality || '',
          type: room.media.type || room.media.media_type || ''
        } : null,
        isActiveNow,
        viewerCount,
        participantsCount: viewerCount,
        isLocked: Boolean(room.isLocked),
        controlMode: room.controlMode === 'everyone' ? 'everyone' : 'host_only',
        isPlaying: Boolean(room.playback?.isPlaying),
        currentTime: Number(room.playback?.currentTime) || 0,
        createdAt,
        updatedAt,
        lastActivityAt
      };
      if (includeAdminMeta) {
        const expiresAt = lastActivityAt + ROOM_INACTIVITY_TTL_MS;
        item.isPrivate = Boolean(room.isPrivate);
        item.expiresAt = expiresAt;
        item.expiresInMs = Math.max(0, expiresAt - now);
      }
      list.push(item);
    }

    for (const code of expiredCodes) {
      closeRoom(code, {
        reason: 'inactivity_expired',
        message: 'Кинозал автоматически закрыт после 24 часов неактивности',
        actor: 'system'
      });
    }

    list.sort((a, b) =>
      (Number(b.isActiveNow) - Number(a.isActiveNow)) ||
      (b.viewerCount - a.viewerCount) ||
      (b.lastActivityAt - a.lastActivityAt)
    );
    return list;
  }

  function listPublicRooms() {
    return listRooms({ includePrivate: false, includeAdminMeta: false });
  }

  async function resolveAuthenticatedUser(data, req) {
    const token = sanitizeText(data?.token || '', 256) || extractTokenFromReq(req);
    if (!token) return null;
    try {
      let user = typeof getUserByToken === 'function' ? getUserByToken(token) : null;
      if ((!user || user.id === undefined || user.id === null) && typeof getUserByTokenAsync === 'function') {
        user = await getUserByTokenAsync(token);
      }
      return user && user.id !== undefined && user.id !== null ? user : null;
    } catch (_authErr) {
      void _authErr;
      return null;
    }
  }

  function detachSocketFromRoom(ws, { emitSystemLeave = true } = {}) {
    const roomCode = ws?.__watchRoomCode;
    if (!roomCode) return false;
    ws.__watchRoomCode = null;
    ws.__watchClientId = null;

    const room = roomsMap.get(roomCode);
    if (!room) return false;

    const participant = room.participants.get(ws);
    if (!participant) return false;

    const wasHost = Boolean(participant.isHost);
    room.participants.delete(ws);

    if (room.readyCheck && room.readyCheck.responses) {
      delete room.readyCheck.responses[participant.clientId];
    }

    if (room.participants.size === 0) {
      clearReadyCheck(room, false);
      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
      }
      // Комната живёт 24 часа с момента последней активности без 15-минутного удаления
      touchRoomActivity(room, { persist: true, immediate: true });
      return true;
    }

    if (emitSystemLeave) {
      appendAndBroadcastSystemEvent(room, `${participant.username} покинул кинозал`, 'leave');
    }

    if (wasHost) {
      // Promote oldest remaining participant to host
      let nextHost = null;
      for (const p of room.participants.values()) {
        if (!nextHost || p.joinedAt < nextHost.joinedAt) {
          nextHost = p;
        }
      }
      if (nextHost) {
        nextHost.isHost = true;
        room.hostClientId = nextHost.clientId;
        room.hostName = nextHost.username;
        room.hostUserId = nextHost.isAuthenticated ? nextHost.id : null;
        room.hostSecret = cryptoLib.randomBytes(24).toString('hex');
        touchRoomActivity(room, { persist: true });

        broadcastRoom(room, {
          type: 'host_changed',
          hostClientId: nextHost.clientId,
          hostName: nextHost.username,
          participants: serializeParticipants(room)
        });
        appendAndBroadcastSystemEvent(room, `Новый хост кинозала: ${nextHost.username}`, 'host_changed');
      }
    } else {
      touchRoomActivity(room, { persist: false });
    }

    broadcastRoom(room, {
      type: 'participant_update',
      participants: serializeParticipants(room),
      leftUser: serializeParticipant(participant)
    });

    evaluateReadyCheck(room);
    return true;
  }

  function handleDisconnect(ws) {
    socketBuckets.delete(ws);
    return detachSocketFromRoom(ws, { emitSystemLeave: true });
  }

  function getActiveContext(ws, data) {
    const code = ws?.__watchRoomCode || normalizeRoomCode(data?.roomCode || data?.code);
    if (!code) return null;
    const room = roomsMap.get(code);
    if (!room) return null;
    const participant = room.participants.get(ws);
    if (!participant) return null;
    return { room, participant };
  }

  function handleMessage(ws, data, req = null) {
    if (!ws || !data || typeof data !== 'object' || typeof data.type !== 'string') {
      return false;
    }

    switch (data.type) {
      case 'sync_ping': {
        const clientTs = Number(data.clientTs);
        const now = Date.now();
        const ctx = getActiveContext(ws, data);
        if (ctx && ctx.room) {
          const shouldPersist = (now - (ctx.room.lastSavedAt || 0)) >= ACTIVE_PING_DB_SAVE_INTERVAL_MS;
          touchRoomActivity(ctx.room, { persist: shouldPersist, now });
        }
        safeSend(ws, {
          type: 'sync_pong',
          clientTs: Number.isFinite(clientTs) ? clientTs : now,
          serverTs: now
        });
        return true;
      }

      case 'leave_room': {
        detachSocketFromRoom(ws, { emitSystemLeave: true });
        return true;
      }

      case 'join_room': {
        if (!consumeRateLimit(ws, 'control')) {
          safeSend(ws, { type: 'error', code: 'RATE_LIMITED', message: 'Слишком частые запросы' });
          return true;
        }
        const roomCode = normalizeRoomCode(data.roomCode || data.code);
        const room = getOrLoadRoom(roomCode);
        if (!room) {
          safeSend(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Комната не найдена' });
          return true;
        }

        const completeJoinRoom = (authUser) => {
          if (ws.readyState !== undefined && ws.readyState !== 1) return;
          const providedSecret = typeof data.hostSecret === 'string' ? data.hostSecret.trim() : '';
          const providedSecretHash = providedSecret
            ? cryptoLib.createHash('sha256').update(providedSecret).digest('hex')
            : '';
          const hasValidHostSecret = Boolean(
            (room.hostSecret && providedSecret && safeTimingEqual(cryptoLib, providedSecret, room.hostSecret)) ||
            (room.hostSecretHash && providedSecretHash && safeTimingEqual(cryptoLib, providedSecretHash, room.hostSecretHash))
          );
          const isAuthenticatedHost = Boolean(
            authUser &&
            room.hostUserId !== null &&
            room.hostUserId !== undefined &&
            String(authUser.id) === String(room.hostUserId)
          );
          // Security (P1-1604): Never grant host to an unverified anonymous stranger on a restored room.
          const shouldBeHost = isAuthenticatedHost || hasValidHostSecret;

          if (room.isLocked && !shouldBeHost) {
            safeSend(ws, { type: 'error', code: 'ROOM_LOCKED', message: 'Комната закрыта хостом' });
            return;
          }

          if (ws.__watchRoomCode) {
            detachSocketFromRoom(ws, { emitSystemLeave: ws.__watchRoomCode !== room.code });
          }
          if (room.cleanupTimer) {
            clearTimeout(room.cleanupTimer);
            room.cleanupTimer = null;
          }

          const clientId = `c_${cryptoLib.randomBytes(8).toString('hex')}`;
          const rawUsername = authUser?.username || data.user?.username || 'Гость';
          const rawAvatar = authUser?.avatar || data.user?.avatar || null;
          const participant = {
            clientId,
            id: authUser ? authUser.id : `guest_${clientId}`,
            username: sanitizeUsername(rawUsername),
            avatar: sanitizeSafeUrl(rawAvatar),
            isHost: shouldBeHost,
            isAuthenticated: Boolean(authUser),
            isBuffering: false,
            bufferPercent: 100,
            latencyMs: 0,
            isReady: null,
            joinedAt: Date.now()
          };

          if (shouldBeHost) {
            room.hostClientId = participant.clientId;
            room.hostName = participant.username;
            if (authUser) room.hostUserId = authUser.id;
            if (hasValidHostSecret && !room.hostSecret && providedSecret) {
              room.hostSecret = providedSecret;
            }
          }

          room.participants.set(ws, participant);
          ws.__watchRoomCode = room.code;
          ws.__watchClientId = participant.clientId;
          const now = Date.now();
          touchRoomActivity(room, { persist: true, now });
          safeSend(ws, {
            type: 'room_joined',
            roomCode: room.code,
            clientId: participant.clientId,
            isHost: participant.isHost,
            room: serializeRoomSnapshot(room),
            media: room.media,
            playback: { ...room.playback, serverTime: now },
            episodeState: room.episodeState,
            controlMode: room.controlMode,
            isLocked: room.isLocked,
            pinnedMessage: room.pinnedMessage,
            readyCheck: serializeReadyCheck(room.readyCheck),
            participants: serializeParticipants(room),
            messages: room.messages,
            serverTime: now
          });

          broadcastRoom(room, {
            type: 'participant_update',
            participants: serializeParticipants(room),
            joinedUser: serializeParticipant(participant)
          }, ws);

          appendAndBroadcastSystemEvent(room, `${participant.username} вошёл в кинозал`, 'join');
        };

        const syncUser = (() => {
          if (typeof getUserByToken !== 'function') return null;
          const token = sanitizeText(data?.token || '', 256) || extractTokenFromReq(req);
          if (!token) return null;
          try {
            const u = getUserByToken(token);
            return u && u.id !== undefined && u.id !== null ? u : undefined;
          } catch (_err) {
            void _err;
            return undefined;
          }
        })();

        if (syncUser !== undefined || typeof getUserByTokenAsync !== 'function') {
          completeJoinRoom(syncUser || null);
        } else {
          resolveAuthenticatedUser(data, req)
            .then(completeJoinRoom)
            .catch((joinErr) => {
              void joinErr;
              completeJoinRoom(null);
            });
        }
        return true;
      }

      case 'sync_playback': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'sync')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost && room.controlMode !== 'everyone') {
          safeSend(ws, {
            type: 'error',
            code: 'CONTROL_DENIED',
            message: 'Управлять воспроизведением может только хост'
          });
          return true;
        }

        const now = Date.now();
        const prevPlaying = room.playback.isPlaying;
        const prevTime = room.playback.currentTime;
        const nextPlaying = Boolean(data.isPlaying);
        const parsedTime = Number(data.currentTime);
        const nextTime = Number.isFinite(parsedTime) ? Math.max(0, parsedTime) : room.playback.currentTime;
        const parsedRate = Number(data.playbackRate);
        const nextRate = Number.isFinite(parsedRate) ? clamp(parsedRate, 0.25, 4) : (room.playback.playbackRate || 1);
        const allowedReasons = new Set(['play', 'pause', 'seek', 'rate', 'heartbeat', 'sync', 'ready_start']);
        const reason = allowedReasons.has(data.reason) ? data.reason : 'sync';

        room.playback = {
          isPlaying: nextPlaying,
          currentTime: nextTime,
          playbackRate: nextRate,
          seq: (room.playback.seq || 1) + 1,
          updatedAt: now,
          reason
        };
        touchRoomActivity(room, { persist: true, now });

        broadcastRoom(room, {
          type: 'playback_synced',
          roomCode: room.code,
          isPlaying: room.playback.isPlaying,
          currentTime: room.playback.currentTime,
          playbackRate: room.playback.playbackRate,
          seq: room.playback.seq,
          updatedAt: room.playback.updatedAt,
          serverTime: now,
          reason,
          actor: {
            clientId: participant.clientId,
            username: participant.username,
            isHost: participant.isHost
          },
          sender: participant.username
        }, ws);

        // Compact system event for explicit user pause/seek (throttled, never for heartbeat)
        if (reason !== 'heartbeat' && reason !== 'rate' && now - room.lastPlaybackSystemMsgAt >= PLAYBACK_SYSTEM_MSG_THROTTLE_MS) {
          if (reason === 'pause' && prevPlaying !== false) {
            room.lastPlaybackSystemMsgAt = now;
            appendAndBroadcastSystemEvent(room, `${participant.username}: пауза`, 'pause');
          } else if (reason === 'seek' && Math.abs(nextTime - prevTime) >= 5) {
            room.lastPlaybackSystemMsgAt = now;
            const mins = Math.floor(nextTime / 60);
            const secs = String(Math.floor(nextTime % 60)).padStart(2, '0');
            appendAndBroadcastSystemEvent(room, `${participant.username}: перемотка на ${mins}:${secs}`, 'seek');
          }
        }

        return true;
      }

      case 'sync_episode': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'sync')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost && room.controlMode !== 'everyone') {
          safeSend(ws, {
            type: 'error',
            code: 'CONTROL_DENIED',
            message: 'Переключать серии может только хост'
          });
          return true;
        }

        const now = Date.now();
        const nextEpisodeState = createDefaultEpisodeState({
          season: data.season,
          episode: data.episode,
          voiceoverId: data.voiceoverId,
          voiceoverName: data.voiceoverName,
          playerId: data.playerId
        });

        room.episodeState = nextEpisodeState;
        room.playback = {
          ...room.playback,
          currentTime: 0,
          seq: (room.playback.seq || 1) + 1,
          updatedAt: now,
          reason: 'episode'
        };
        touchRoomActivity(room, { persist: true, now });

        broadcastRoom(room, {
          type: 'episode_synced',
          roomCode: room.code,
          season: nextEpisodeState.season,
          episode: nextEpisodeState.episode,
          voiceoverId: nextEpisodeState.voiceoverId,
          voiceoverName: nextEpisodeState.voiceoverName,
          playerId: nextEpisodeState.playerId,
          episodeState: nextEpisodeState,
          playback: { ...room.playback, serverTime: now },
          actor: {
            clientId: participant.clientId,
            username: participant.username,
            isHost: participant.isHost
          },
          sender: participant.username
        }, ws);

        const voSuffix = nextEpisodeState.voiceoverName ? ` (${nextEpisodeState.voiceoverName})` : '';
        appendAndBroadcastSystemEvent(
          room,
          `${participant.username}: Сезон ${nextEpisodeState.season}, Серия ${nextEpisodeState.episode}${voSuffix}`,
          'episode'
        );

        return true;
      }

      case 'change_media': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, {
            type: 'error',
            code: 'HOST_ONLY',
            message: 'Менять фильм может только хост'
          });
          return true;
        }

        const now = Date.now();
        room.media = sanitizeMedia(data.media);
        room.episodeState = createDefaultEpisodeState();
        room.playback = {
          isPlaying: false,
          currentTime: 0,
          playbackRate: 1,
          seq: (room.playback.seq || 1) + 1,
          updatedAt: now,
          reason: 'media_change'
        };
        touchRoomActivity(room, { persist: true, immediate: true, now });
        clearReadyCheck(room, true);

        broadcastRoom(room, {
          type: 'media_changed',
          roomCode: room.code,
          media: room.media,
          episodeState: room.episodeState,
          playback: { ...room.playback, serverTime: now },
          actor: {
            clientId: participant.clientId,
            username: participant.username,
            isHost: true
          },
          sender: participant.username
        });

        const title = room.media?.title || 'Новый релиз';
        appendAndBroadcastSystemEvent(room, `Новый релиз: ${title} (${participant.username})`, 'media_changed');
        return true;
      }

      case 'chat_message':
      case 'overlay_chat': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'chat')) {
          safeSend(ws, { type: 'error', code: 'RATE_LIMITED', message: 'Слишком быстрая отправка сообщений' });
          return true;
        }

        const { room, participant } = ctx;
        const text = sanitizeText(data.text, MAX_MESSAGE_TEXT);
        if (!text) return true;

        let replyTo = null;
        if (data.replyTo && typeof data.replyTo === 'object') {
          const replyText = sanitizeText(data.replyTo.text, MAX_REPLY_TEXT);
          if (replyText) {
            replyTo = {
              id: sanitizeText(data.replyTo.id, 64),
              username: sanitizeUsername(data.replyTo.username),
              text: replyText
            };
          }
        }

        const now = Date.now();
        room.msgSeq = (room.msgSeq || 0) + 1;
        const isOverlay = data.type === 'overlay_chat' || Boolean(data.overlay);
        const newMsg = {
          id: `msg_${now}_${room.msgSeq}`,
          kind: 'user',
          userId: participant.id,
          senderClientId: participant.clientId,
          username: participant.username,
          avatar: participant.avatar,
          isHost: participant.isHost,
          text,
          timestamp: now,
          overlay: isOverlay,
          replyTo
        };

        room.messages.push(newMsg);
        while (room.messages.length > MAX_MESSAGES) room.messages.shift();
        touchRoomActivity(room, { persist: (now - (room.lastSavedAt || 0)) >= ACTIVE_PING_DB_SAVE_INTERVAL_MS, now });

        broadcastRoom(room, {
          type: 'chat_received',
          message: newMsg,
          overlay: isOverlay
        });
        return true;
      }

      case 'delete_chat_message': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        const targetId = sanitizeText(data.messageId, 64);
        if (!targetId) return true;

        const idx = room.messages.findIndex(m => String(m.id) === targetId);
        if (idx === -1) return true;

        const msg = room.messages[idx];
        const isAuthor = msg.senderClientId === participant.clientId ||
          (participant.isAuthenticated && msg.userId !== null && msg.userId !== undefined && String(msg.userId) === String(participant.id));

        if (!participant.isHost && !isAuthor) {
          safeSend(ws, { type: 'error', code: 'FORBIDDEN', message: 'Нельзя удалить чужое сообщение' });
          return true;
        }

        room.messages.splice(idx, 1);
        broadcastRoom(room, {
          type: 'chat_deleted',
          messageId: msg.id
        });

        if (room.pinnedMessage && String(room.pinnedMessage.id) === String(msg.id)) {
          room.pinnedMessage = null;
          broadcastRoom(room, {
            type: 'pinned_message_updated',
            pinnedMessage: null
          });
        }
        return true;
      }

      case 'pin_chat_message': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, { type: 'error', code: 'HOST_ONLY', message: 'Закреплять сообщения может только хост' });
          return true;
        }

        const targetId = sanitizeText(data.messageId, 64);
        const found = targetId ? room.messages.find(m => String(m.id) === targetId) : null;
        if (!found) return true;

        room.pinnedMessage = {
          id: found.id,
          username: found.username,
          text: sanitizeText(found.text, 240),
          pinnedBy: participant.username,
          pinnedAt: Date.now()
        };

        broadcastRoom(room, {
          type: 'pinned_message_updated',
          pinnedMessage: room.pinnedMessage
        });
        return true;
      }

      case 'unpin_chat_message': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, { type: 'error', code: 'HOST_ONLY', message: 'Откреплять сообщения может только хост' });
          return true;
        }

        room.pinnedMessage = null;
        broadcastRoom(room, {
          type: 'pinned_message_updated',
          pinnedMessage: null
        });
        return true;
      }

      case 'typing': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'typing')) return true;

        const { room, participant } = ctx;
        broadcastRoom(room, {
          type: 'user_typing',
          clientId: participant.clientId,
          username: participant.username,
          isTyping: Boolean(data.isTyping),
          timestamp: Date.now()
        }, ws);
        return true;
      }

      case 'live_reaction':
      case 'floating_reaction': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'reactions')) return true;

        const { room, participant } = ctx;
        const emoji = sanitizeReactionEmoji(data.emoji);
        if (!emoji) return true;

        const now = Date.now();
        room.msgSeq = (room.msgSeq || 0) + 1;
        touchRoomActivity(room, { persist: (now - (room.lastSavedAt || 0)) >= ACTIVE_PING_DB_SAVE_INTERVAL_MS, now });
        broadcastRoom(room, {
          type: 'live_reaction',
          emoji,
          username: participant.username,
          user: participant.username,
          clientId: participant.clientId,
          burstId: `rx_${now}_${room.msgSeq}`,
          timestamp: now
        });
        return true;
      }

      case 'buffer_status': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'sync')) return true;

        const { room, participant } = ctx;
        participant.isBuffering = Boolean(data.isBuffering);
        if (Number.isFinite(Number(data.bufferPercent))) {
          participant.bufferPercent = clamp(Math.round(Number(data.bufferPercent)), 0, 100);
        }
        if (Number.isFinite(Number(data.latencyMs))) {
          participant.latencyMs = clamp(Math.round(Number(data.latencyMs)), 0, 15000);
        }

        const serialized = serializeParticipants(room);
        const anyBuffering = serialized.some(p => p.isBuffering);

        broadcastRoom(room, {
          type: 'participant_status_updated',
          clientId: participant.clientId,
          username: participant.username,
          isBuffering: participant.isBuffering,
          bufferPercent: participant.bufferPercent,
          latencyMs: participant.latencyMs,
          anyBuffering,
          participants: serialized
        });
        broadcastRoom(room, {
          type: 'room_buffer_sync',
          clientId: participant.clientId,
          userId: participant.id,
          username: participant.username,
          isBuffering: participant.isBuffering,
          anyBuffering,
          participants: serialized
        });
        return true;
      }

      case 'set_control_mode': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, { type: 'error', code: 'HOST_ONLY', message: 'Менять права управления может только хост' });
          return true;
        }

        const nextMode = data.controlMode === 'everyone' ? 'everyone' : 'host_only';
        room.controlMode = nextMode;
        touchRoomActivity(room, { persist: true });

        broadcastRoom(room, {
          type: 'control_mode_changed',
          controlMode: nextMode,
          actor: { clientId: participant.clientId, username: participant.username }
        });
        appendAndBroadcastSystemEvent(
          room,
          nextMode === 'everyone'
            ? 'Управление плеером открыто для всех зрителей'
            : 'Управление плеером ограничено: только хост',
          'control_mode'
        );
        return true;
      }

      case 'toggle_room_lock': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, { type: 'error', code: 'HOST_ONLY', message: 'Закрывать комнату может только хост' });
          return true;
        }

        room.isLocked = typeof data.isLocked === 'boolean' ? data.isLocked : !room.isLocked;
        touchRoomActivity(room, { persist: true });

        broadcastRoom(room, {
          type: 'room_lock_changed',
          isLocked: room.isLocked,
          actor: { clientId: participant.clientId, username: participant.username }
        });
        appendAndBroadcastSystemEvent(
          room,
          room.isLocked ? 'Вход в кинозал закрыт хостом' : 'Вход в кинозал открыт',
          'room_lock'
        );
        return true;
      }

      case 'transfer_host': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, { type: 'error', code: 'HOST_ONLY', message: 'Передавать права хоста может только хост' });
          return true;
        }

        const targetClientId = sanitizeText(data.targetClientId, 64);
        if (!targetClientId || targetClientId === participant.clientId) return true;

        let targetParticipant = null;
        for (const p of room.participants.values()) {
          if (p.clientId === targetClientId) {
            targetParticipant = p;
            break;
          }
        }
        if (!targetParticipant) return true;

        participant.isHost = false;
        targetParticipant.isHost = true;
        room.hostClientId = targetParticipant.clientId;
        room.hostName = targetParticipant.username;
        room.hostUserId = targetParticipant.isAuthenticated ? targetParticipant.id : null;
        // Rotate hostSecret so former host cannot silently reclaim host after explicit transfer
        room.hostSecret = cryptoLib.randomBytes(24).toString('hex');
        touchRoomActivity(room, { persist: true });

        broadcastRoom(room, {
          type: 'host_changed',
          hostClientId: targetParticipant.clientId,
          hostName: targetParticipant.username,
          participants: serializeParticipants(room)
        });
        appendAndBroadcastSystemEvent(
          room,
          `${participant.username} передал права хоста участнику ${targetParticipant.username}`,
          'host_changed'
        );
        return true;
      }

      case 'kick_participant': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, { type: 'error', code: 'HOST_ONLY', message: 'Исключать участников может только хост' });
          return true;
        }

        const targetClientId = sanitizeText(data.targetClientId, 64);
        if (!targetClientId || targetClientId === participant.clientId) return true;

        let targetWs = null;
        let targetParticipant = null;
        for (const [clientWs, p] of room.participants.entries()) {
          if (p.clientId === targetClientId) {
            targetWs = clientWs;
            targetParticipant = p;
            break;
          }
        }
        if (!targetWs || !targetParticipant) return true;

        room.participants.delete(targetWs);
        targetWs.__watchRoomCode = null;
        targetWs.__watchClientId = null;

        if (room.readyCheck && room.readyCheck.responses) {
          delete room.readyCheck.responses[targetParticipant.clientId];
        }

        safeSend(targetWs, {
          type: 'kicked',
          code: 'KICKED',
          roomCode: room.code,
          message: 'Хост исключил вас из кинозала'
        });

        broadcastRoom(room, {
          type: 'participant_update',
          participants: serializeParticipants(room),
          leftUser: serializeParticipant(targetParticipant)
        });
        appendAndBroadcastSystemEvent(room, `${targetParticipant.username} исключён из кинозала`, 'kick');
        evaluateReadyCheck(room);
        return true;
      }

      case 'ready_check': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!participant.isHost) {
          safeSend(ws, { type: 'error', code: 'HOST_ONLY', message: 'Запускать проверку готовности может только хост' });
          return true;
        }

        if (data.cancel === true) {
          touchRoomActivity(room, { persist: false });
          clearReadyCheck(room, true);
          appendAndBroadcastSystemEvent(room, 'Проверка готовности отменена', 'ready_cancel');
          return true;
        }

        clearReadyCheck(room, false);
        const now = Date.now();
        touchRoomActivity(room, { persist: (now - (room.lastSavedAt || 0)) >= ACTIVE_PING_DB_SAVE_INTERVAL_MS, now });
        const rc = {
          id: `rc_${now}_${++room.msgSeq}`,
          startedBy: participant.username,
          startedAt: now,
          expiresAt: now + READY_CHECK_TIMEOUT_MS,
          status: 'active',
          countdownSec: 0,
          countdownStartAt: null,
          responses: { [participant.clientId]: true },
          timer: null
        };

        for (const p of room.participants.values()) {
          p.isReady = p.clientId === participant.clientId ? true : null;
        }

        rc.timer = setTimeout(() => {
          if (room.readyCheck && room.readyCheck.id === rc.id && room.readyCheck.status === 'active') {
            clearReadyCheck(room, true);
            appendAndBroadcastSystemEvent(room, 'Время проверки готовности истекло', 'ready_timeout');
          }
        }, READY_CHECK_TIMEOUT_MS);
        if (typeof rc.timer.unref === 'function') rc.timer.unref();

        room.readyCheck = rc;

        broadcastRoom(room, {
          type: 'ready_check_started',
          readyCheck: serializeReadyCheck(rc),
          participants: serializeParticipants(room),
          serverTime: now
        });
        appendAndBroadcastSystemEvent(room, `${participant.username} запустил проверку готовности`, 'ready_check');

        evaluateReadyCheck(room);
        return true;
      }

      case 'ready_response': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'control')) return true;

        const { room, participant } = ctx;
        if (!room.readyCheck || room.readyCheck.status !== 'active') return true;

        const isReady = Boolean(data.ready);
        const now = Date.now();
        touchRoomActivity(room, { persist: (now - (room.lastSavedAt || 0)) >= ACTIVE_PING_DB_SAVE_INTERVAL_MS, now });
        participant.isReady = isReady;
        room.readyCheck.responses[participant.clientId] = isReady;

        broadcastRoom(room, {
          type: 'ready_check_updated',
          clientId: participant.clientId,
          username: participant.username,
          ready: isReady,
          readyCheck: serializeReadyCheck(room.readyCheck),
          participants: serializeParticipants(room)
        });

        evaluateReadyCheck(room);
        return true;
      }

      case 'p2p_chunk_signal': {
        const ctx = getActiveContext(ws, data);
        if (!ctx) return true;
        if (!consumeRateLimit(ws, 'sync')) return true;
        const { room, participant } = ctx;
        broadcastRoom(room, {
          type: 'p2p_chunk_signal',
          chunkData: data.chunkData,
          senderId: participant.id,
          senderClientId: participant.clientId
        }, ws);
        return true;
      }

      default:
        return false;
    }
  }

  return {
    generateUniqueRoomCode,
    createRoom,
    handleMessage,
    handleDisconnect,
    listRooms,
    listPublicRooms,
    getRoomPublicInfo,
    getOrLoadRoom,
    hydrateDbRecord,
    isRoomExpired,
    closeRoom,
    renameRoom,
    sweepExpiredRooms
  };
}

// ==========================================================================
// BACKWARD-COMPATIBLE THIN DELEGATOR
// ==========================================================================
const legacyManagerByMap = new WeakMap();

export function handleWatchTogether2SocketEvent({ ws, data, currentRoomCode, currentUser, watchRooms }) {
  if (!ws || !data || !watchRooms) return false;
  let mgr = legacyManagerByMap.get(watchRooms);
  if (!mgr) {
    mgr = createWatchRoomManager({ watchRooms });
    legacyManagerByMap.set(watchRooms, mgr);
  }
  const code = normalizeRoomCode(ws.__watchRoomCode || currentRoomCode || data.roomCode);
  if (code) {
    const room = watchRooms.get(code);
    if (room && room.participants instanceof Map && !ws.__watchRoomCode && room.participants.has(ws)) {
      ws.__watchRoomCode = code;
      const existing = room.participants.get(ws);
      if (existing && !existing.clientId) {
        existing.clientId = `c_legacy_${Date.now()}`;
        ws.__watchClientId = existing.clientId;
      } else if (existing) {
        ws.__watchClientId = existing.clientId;
      }
    } else if (room && room.participants instanceof Map && currentUser && !room.participants.has(ws)) {
      const clientId = `c_legacy_${Date.now()}`;
      room.participants.set(ws, {
        clientId,
        id: currentUser.id || `guest_${clientId}`,
        username: sanitizeUsername(currentUser.username || 'Зритель'),
        avatar: sanitizeSafeUrl(currentUser.avatar),
        isHost: Boolean(currentUser.isHost),
        isAuthenticated: false,
        isBuffering: Boolean(currentUser.isBuffering),
        bufferPercent: Number(currentUser.bufferPercent) || 0,
        latencyMs: 0,
        isReady: null,
        joinedAt: Date.now()
      });
      ws.__watchRoomCode = code;
      ws.__watchClientId = clientId;
    }
  }
  return mgr.handleMessage(ws, data);
}

// ==========================================================================
// GRACEFUL RESTART NOTIFICATION
// ==========================================================================
export function notifyAllSocketsServerRestarting(wss) {
  if (!wss || !wss.clients) return;
  const msg = JSON.stringify({
    type: 'server_restarting',
    message: 'Сервер перезапускается, переподключение через 2 секунды...',
    timestamp: Date.now()
  });
  for (const client of wss.clients) {
    try {
      if (client.readyState === 1) {
        client.send(msg);
      }
      client.close(1012, 'Server Restarting');
    } catch (_) { /* storm-monolith handled */ void _; }
  }
}

// ==========================================================================
// UNIVERSAL IFRAME SYNC BRIDGE SCRIPT (P0-902)
// Inject into lift-embed, fanfilm-embed, rutube-embed, adblock-proxy,
// kodik-embed, and vpn-proxy for bidirectional Watch Together sync.
// ==========================================================================
export function buildStormIframeSyncBridgeScript() {
  return `(function(){
  if (window.__stormWtSyncBridgeInstalled) return;
  window.__stormWtSyncBridgeInstalled = true;

  var hookedVideo = null;
  var suppressUntil = 0;
  var pendingCmd = null;
  var lastStateSentAt = 0;
  var lastStateSig = '';

  function clampRate(r) {
    var n = Number(r);
    if (!isFinite(n) || n <= 0) return 1;
    return Math.min(4, Math.max(0.25, n));
  }

  function markRemote(ms) {
    var until = Date.now() + (ms || 1200);
    if (until > suppressUntil) suppressUntil = until;
  }

  function postToHost(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
    } catch (_) { /* storm-monolith handled */ void _; }
    try {
      if (window.top && window.top !== window && window.top !== window.parent) {
        window.top.postMessage(payload, '*');
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  function pickActiveVideo() {
    var videos = document.querySelectorAll('video');
    if (!videos || videos.length === 0) return null;
    if (videos.length === 1) return videos[0];
    var best = null;
    var bestScore = -1;
    for (var i = 0; i < videos.length; i++) {
      var v = videos[i];
      var score = 0;
      if (v.readyState >= 2) score += 100;
      else if (v.readyState >= 1) score += 40;
      if (!v.paused) score += 80;
      if (v.currentSrc || v.src) score += 30;
      var rect = v.getBoundingClientRect ? v.getBoundingClientRect() : null;
      if (rect && rect.width > 50 && rect.height > 50) score += 50;
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best || videos[0];
  }

  function buildTelemetry(v, type, evName) {
    var cur = isFinite(v.currentTime) ? Number(v.currentTime) : 0;
    var dur = isFinite(v.duration) ? Number(v.duration) : 0;
    var rate = clampRate(v.playbackRate);
    var buffering = evName === 'waiting' || (!v.paused && v.readyState < 3);
    var out = {
      type: type,
      currentTime: cur,
      duration: dur,
      paused: Boolean(v.paused),
      playbackRate: rate,
      buffering: Boolean(buffering),
      videoWidth: Number(v.videoWidth) || 0,
      videoHeight: Number(v.videoHeight) || 0,
      ts: Date.now()
    };
    if (evName) out.event = evName;
    return out;
  }

  function onVideoEvent(ev) {
    var v = ev && ev.currentTarget ? ev.currentTarget : hookedVideo;
    if (!v) return;
    var evName = ev.type;
    var now = Date.now();
    if (now < suppressUntil && (evName === 'play' || evName === 'pause' || evName === 'seeked' || evName === 'ratechange')) {
      return;
    }
    var sig = evName + ':' + Math.round((v.currentTime || 0) * 10) + ':' + (v.paused ? '1' : '0') + ':' + Math.round((v.playbackRate || 1) * 100);
    if (sig === lastStateSig && now - lastStateSentAt < 120) return;
    lastStateSig = sig;
    lastStateSentAt = now;
    postToHost(buildTelemetry(v, 'STORM_IFRAME_STATE', evName));
  }

  var boundEvents = ['play', 'pause', 'seeked', 'waiting', 'playing', 'ratechange'];

  function unhookVideo() {
    if (!hookedVideo) return;
    for (var i = 0; i < boundEvents.length; i++) {
      try { hookedVideo.removeEventListener(boundEvents[i], onVideoEvent, true); } catch (_) { /* storm-monolith handled */ void _; }
    }
    try { hookedVideo.removeEventListener('loadedmetadata', onVideoReady, true); } catch (_) { /* storm-monolith handled */ void _; }
    hookedVideo = null;
  }

  function onVideoReady() {
    if (pendingCmd && hookedVideo) {
      var cmd = pendingCmd;
      pendingCmd = null;
      applyCommandToVideo(hookedVideo, cmd);
    }
  }

  function ensureVideoHooked() {
    var v = pickActiveVideo();
    if (v === hookedVideo) return hookedVideo;
    unhookVideo();
    if (!v) return null;
    hookedVideo = v;
    for (var i = 0; i < boundEvents.length; i++) {
      try { hookedVideo.addEventListener(boundEvents[i], onVideoEvent, true); } catch (_) { /* storm-monolith handled */ void _; }
    }
    try { hookedVideo.addEventListener('loadedmetadata', onVideoReady, true); } catch (_) { /* storm-monolith handled */ void _; }
    if (pendingCmd && hookedVideo.readyState >= 1) {
      onVideoReady();
    }
    return hookedVideo;
  }

  function applyCommandToVideo(v, d) {
    if (!v || !d) return;
    markRemote(1200);
    var t = d.type;

    if (t === 'STORM_WT_CMD') {
      var action = String(d.action || 'sync');
      if (typeof d.rate === 'number' && isFinite(d.rate)) {
        try { v.playbackRate = clampRate(d.rate); } catch (_) { /* storm-monolith handled */ void _; }
      }
      if (typeof d.time === 'number' && isFinite(d.time) && d.time >= 0) {
        var maxDur = isFinite(v.duration) && v.duration > 0 ? v.duration : d.time;
        var targetT = Math.max(0, Math.min(maxDur, d.time));
        if (action === 'seek' || (action === 'sync' && Math.abs((v.currentTime || 0) - targetT) > 0.2)) {
          try { v.currentTime = targetT; } catch (_) { /* storm-monolith handled */ void _; }
        }
      }
      if (action === 'play' || (action === 'sync' && d.isPlaying === true)) {
        if (v.paused) { try { var p1 = v.play(); if (p1 && p1.catch) p1.catch(function(err) { /* storm-monolith handled */ void err; }); } catch (_) { /* storm-monolith handled */ void _; } }
      } else if (action === 'pause' || (action === 'sync' && d.isPlaying === false)) {
        if (!v.paused) { try { v.pause(); } catch (_) { /* storm-monolith handled */ void _; } }
      } else if (action === 'seek' && typeof d.isPlaying === 'boolean') {
        if (d.isPlaying && v.paused) { try { var p2 = v.play(); if (p2 && p2.catch) p2.catch(function(err) { /* storm-monolith handled */ void err; }); } catch (_) { /* storm-monolith handled */ void _; } }
        else if (!d.isPlaying && !v.paused) { try { v.pause(); } catch (_) { /* storm-monolith handled */ void _; } }
      }
      return;
    }

    if (t === 'STORM_SEEK_TO' && d.time !== undefined) {
      var seekSec = Math.max(0, Number(d.time) || 0);
      try { v.currentTime = seekSec; } catch (_) { /* storm-monolith handled */ void _; }
      // Do NOT call v.play() unconditionally on seek
      return;
    }

    if (t === 'STORM_SET_SPEED' || t === 'STORM_SET_PLAYBACK_RATE') {
      var spd = d.speed !== undefined ? d.speed : d.rate;
      if (spd !== undefined) {
        try { v.playbackRate = clampRate(spd); } catch (_) { /* storm-monolith handled */ void _; }
      }
      return;
    }

    if (t === 'PLAY' || (t === 'STORM_PLAY_PAUSE' && d.action === 'play')) {
      if (v.paused) { try { var p3 = v.play(); if (p3 && p3.catch) p3.catch(function(err) { /* storm-monolith handled */ void err; }); } catch (_) { /* storm-monolith handled */ void _; } }
      return;
    }

    if (t === 'PAUSE' || (t === 'STORM_PLAY_PAUSE' && d.action === 'pause')) {
      if (!v.paused) { try { v.pause(); } catch (_) { /* storm-monolith handled */ void _; } }
      return;
    }

    if (t === 'STORM_PLAY_PAUSE') {
      if (v.paused) { try { var p4 = v.play(); if (p4 && p4.catch) p4.catch(function(err) { /* storm-monolith handled */ void err; }); } catch (_) { /* storm-monolith handled */ void _; } }
      else { try { v.pause(); } catch (_) { /* storm-monolith handled */ void _; } }
    }
  }

  function forwardToChildIframes(d) {
    if (!d || d.__stormWtDepth > 2) return;
    var frames = document.querySelectorAll('iframe');
    if (!frames || !frames.length) return;
    var copy = {};
    for (var k in d) {
      if (Object.prototype.hasOwnProperty.call(d, k)) copy[k] = d[k];
    }
    copy.__stormWtDepth = (Number(d.__stormWtDepth) || 0) + 1;
    for (var i = 0; i < frames.length; i++) {
      try {
        if (frames[i].contentWindow) frames[i].contentWindow.postMessage(copy, '*');
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  }

  var handledTypes = {
    STORM_WT_CMD: 1,
    STORM_SEEK_TO: 1,
    STORM_PLAY_PAUSE: 1,
    PLAY: 1,
    PAUSE: 1,
    STORM_SET_SPEED: 1,
    STORM_SET_PLAYBACK_RATE: 1
  };

  window.addEventListener('message', function(ev) {
    try {
      var d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      if (!d || typeof d !== 'object' || !handledTypes[d.type]) return;
      var v = ensureVideoHooked();
      if (v) {
        applyCommandToVideo(v, d);
      } else {
        pendingCmd = d;
        forwardToChildIframes(d);
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  });

  setInterval(function() {
    var v = ensureVideoHooked();
    if (!v) return;
    if (isFinite(v.currentTime) && (v.currentTime > 0 || v.readyState >= 1)) {
      postToHost(buildTelemetry(v, 'STORM_IFRAME_TIME', null));
    }
  }, 1000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureVideoHooked, { once: true });
  } else {
    ensureVideoHooked();
  }
  try {
    document.addEventListener('loadedmetadata', ensureVideoHooked, true);
    document.addEventListener('play', ensureVideoHooked, true);
  } catch (_) { /* storm-monolith handled */ void _; }
})();`;
}

export function buildStormIframeSyncBridgeTag() {
  return `<script data-storm-wt-sync="1">${buildStormIframeSyncBridgeScript()}</script>`;
}
