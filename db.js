import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolveCanonicalMediaType, resolveCanonicalYear, resolveCanonicalGenres } from './services/canonical-media-intel.js';
import {
  normalizeCanonicalMediaType,
  sanitizeMediaRating,
  normalizeQualityTier,
  getQualityTierRank,
  getCanonicalQualityBadge
} from './services/quality-intel.js';
import { l1Cache } from './services/lru-cache.js';
import { parseDeviceNameFromUserAgent } from './middlewares/security.middleware.js';
import {
  initMariaDb,
  isMariaDbActive,
  getMariaDbHost,
  getMariaDbDiagnostics,
  lookupUserFromMariaDb,
  lookupSessionFromMariaDb,
  normalizeIdentity,
  syncFromMariaDbToSqlite,
  mariaSaveUser,
  mariaUpdateUserSettings,
  mariaSaveSession,
  mariaDeleteSession,
  mariaDeleteUserSessions,
  mariaSaveBookmark,
  mariaDeleteBookmark,
  mariaSaveWatchHistory,
  mariaDeleteWatchHistory,
  mariaClearUserWatchHistory,
  mariaPurgeUserData,
  mariaDeleteUserAccount,
  mariaSaveCustomList,
  mariaDeleteCustomList,
  mariaSaveCustomListItem,
  mariaDeleteCustomListItem,
  mariaSaveReview,
  mariaDeleteReview,
  mariaSaveReviewLike,
  mariaDeleteReviewLike,
  mariaSaveAchievement,
  mariaSaveWatchRoom,
  mariaDeleteWatchRoom,
  mariaDeleteExpiredWatchRooms,
  mariaSaveCache,
  mariaDeleteCache,
  registerSqliteQueuePersister,
  replayPendingMariaDbQueue,
  mariaSaveSessionExtended,
  mariaSaveWatchHistoryBatch,
  mariaSaveReleaseSubscription,
  mariaDeleteReleaseSubscription,
  mariaUpsertCatalogItems,
  mariaRepairCatalogRatingsAndQuality,
  closeMariaDbPool,
  mariaTouchSessionActivity
} from './mariadb.js';

export {
  initMariaDb,
  isMariaDbActive,
  getMariaDbHost,
  getMariaDbDiagnostics,
  lookupUserFromMariaDb,
  lookupSessionFromMariaDb,
  normalizeIdentity,
  syncFromMariaDbToSqlite,
  closeMariaDbPool,
  l1Cache
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isTestRunner = Boolean(
  process.env.NODE_ENV === 'test' ||
  process.env.NODE_TEST_CONTEXT ||
  process.execArgv.includes('--test') ||
  process.argv.some(a => a.includes('.test.'))
);
const explicitDbPath = isTestRunner
  ? (process.env.STORM_DB_PATH || '')
  : (process.env.STORM_DB_PATH || process.env.DB_PATH || '');
const dbPath = explicitDbPath
  ? path.resolve(explicitDbPath)
  : (isTestRunner
      ? path.join(os.tmpdir(), `storm_multimedia_test_${process.pid}.db`)
      : path.join(__dirname, 'storm_multimedia.db'));
export const ACTIVE_DB_PATH = dbPath;

function sleepSyncMs(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(1, ms));
  } catch (_) {
    const end = Date.now() + Math.max(1, ms);
    while (Date.now() < end) { /* fallback spin */ }
  }
}

function isTransientSqliteLockError(err) {
  const code = String(err?.code || err?.errcode || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code.includes('SQLITE_BUSY') ||
    code.includes('SQLITE_LOCKED') ||
    msg.includes('database is locked') ||
    msg.includes('database is busy') ||
    msg.includes('sqlite_busy') ||
    msg.includes('sqlite_locked')
  );
}

function isRealSqliteCorruptionError(err) {
  const code = String(err?.code || err?.errcode || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code.includes('SQLITE_CORRUPT') ||
    code.includes('SQLITE_NOTADB') ||
    msg.includes('database disk image is malformed') ||
    msg.includes('file is not a database') ||
    msg.includes('sqlite_corrupt') ||
    msg.includes('sqlite_notadb')
  );
}

function openHealthySqliteDatabase(targetPath) {
  let candidate = null;
  let confirmedCorrupt = false;
  let lastError = null;
  const maxBusyRetries = 5;

  for (let attempt = 1; attempt <= maxBusyRetries; attempt++) {
    try {
      candidate = new DatabaseSync(targetPath);
      candidate.exec('PRAGMA busy_timeout = 10000;');
      const checkRows = candidate.prepare('PRAGMA quick_check(1)').all();
      const isOk = Array.isArray(checkRows) && checkRows.length === 1 && String(checkRows[0]?.quick_check || '').toLowerCase() === 'ok';
      if (isOk) {
        return candidate;
      }
      console.warn('[STORM DB Self-Heal] PRAGMA quick_check выявил повреждение локального файла SQLite:', JSON.stringify(checkRows));
      confirmedCorrupt = true;
      break;
    } catch (err) {
      lastError = err;
      try { if (candidate) candidate.close(); } catch (_) { /* storm-monolith handled */ void _; }
      candidate = null;

      if (isTransientSqliteLockError(err)) {
        if (attempt < maxBusyRetries) {
          const backoffMs = 200 * attempt;
          console.warn(`[STORM DB] SQLite занят (попытка ${attempt}/${maxBusyRetries}), повтор через ${backoffMs} мс...`);
          sleepSyncMs(backoffMs);
          continue;
        }
        throw new Error(`[STORM DB] Не удалось открыть SQLite после ${maxBusyRetries} попыток из-за блокировки: ${err.message}`);
      }

      if (isRealSqliteCorruptionError(err)) {
        console.warn('[STORM DB Self-Heal] Обнаружено реальное повреждение локального файла SQLite:', err.message);
        confirmedCorrupt = true;
        break;
      }

      throw err;
    }
  }

  try {
    if (candidate) candidate.close();
  } catch (_) { /* storm-monolith handled */ void _; }

  if (!confirmedCorrupt) {
    throw lastError || new Error('[STORM DB] Не удалось открыть базу SQLite');
  }

  const ts = Date.now();
  for (const suffix of ['', '-wal', '-shm']) {
    const src = targetPath + suffix;
    if (fs.existsSync(src)) {
      const backupPath = `${targetPath}.corrupt.${ts}${suffix}.bak`;
      try {
        fs.renameSync(src, backupPath);
      } catch (renameErr) {
        // НИКОГДА не удаляем БД при ошибке резервного переименования!
        throw new Error(`[STORM DB Self-Heal] Не удалось безопасно переименовать поврежденный файл ${src} в ${backupPath}: ${renameErr.message}`);
      }
    }
  }
  console.log('[STORM DB Self-Heal] Поврежденный файл перенесен в .bak, создана чистая локальная база SQLite для восстановления из MariaDB 10.');
  const fresh = new DatabaseSync(targetPath);
  fresh.exec('PRAGMA busy_timeout = 10000;');
  return fresh;
}

export const db = openHealthySqliteDatabase(dbPath);

if (typeof db.function === 'function') {
  try {
    db.function('unicode_lower', (val) => String(val ?? '').toLowerCase().replace(/ё/g, 'е'));
  } catch (_) { /* storm-monolith handled */ void _; }
}

let sqliteClosed = false;
export function flushSqliteWalAndClose() {
  if (sqliteClosed) return;
  try {
    flushWatchProgressBatch();
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (_) { /* storm-monolith handled */ void _; }
  try {
    db.close();
    sqliteClosed = true;
  } catch (_) { /* storm-monolith handled */ void _; }
}

let initialSyncDone = isTestRunner;
let initialSyncPromise = null;

// Автоматическая инициализация MariaDB 10 (Synology NAS phpMyAdmin) с автопереподключением
if (!isTestRunner) {
  initialSyncPromise = (async () => {
    try {
      await initMariaDb();
      if (isMariaDbActive()) {
        await syncFromMariaDbToSqlite(db);
        try { await cleanupDuplicateDatabaseRecords(); } catch (cleanErr) { console.warn('[STORM DB] Ошибка пост-синхр. очистки дубликатов:', cleanErr?.message || cleanErr); }
      }
    } catch (err) {
      console.warn('[MariaDB 10] Инициализация:', err.message);
    } finally {
      initialSyncDone = true;
    }
  })();

  // Периодическая фоновая двусторонняя синхронизация каждые 5 минут (с автопереподключением после сбоя)
  setInterval(async () => {
    try {
      if (!isMariaDbActive()) {
        await initMariaDb();
      }
      if (isMariaDbActive()) {
        await syncFromMariaDbToSqlite(db);
        try { await cleanupDuplicateDatabaseRecords(); } catch (cleanErr) { console.warn('[STORM DB] Ошибка периодической очистки дубликатов:', cleanErr?.message || cleanErr); }
      }
    } catch (syncErr) {
      console.warn('[MariaDB 10] Ошибка фоновой синхронизации:', syncErr?.message || syncErr);
    }
  }, 300000).unref();
}

export async function ensureInitialDbSyncReady({ timeoutMs = 5000 } = {}) {
  if (initialSyncDone || !initialSyncPromise) return true;
  const ms = Math.max(0, Number(timeoutMs) || 5000);
  if (ms === 0) return initialSyncDone;
  let timer = null;
  try {
    await Promise.race([
      initialSyncPromise,
      new Promise(resolve => {
        timer = setTimeout(resolve, ms);
        if (timer && typeof timer.unref === 'function') timer.unref();
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
  return initialSyncDone;
}

export function getDbHealthSnapshot() {
  let sqliteOk = false;
  let users = 0;
  let pendingQueue = 0;
  try {
    const probe = db.prepare('SELECT 1 AS ok').get();
    sqliteOk = Number(probe?.ok) === 1;
    users = Number(db.prepare('SELECT COUNT(*) AS users FROM users').get()?.users || 0);
    pendingQueue = Number(db.prepare('SELECT COUNT(*) AS pendingQueue FROM mariadb_sync_queue').get()?.pendingQueue || 0);
  } catch (_) {
    sqliteOk = false;
  }
  const mariadbConnected = isMariaDbActive();
  const diag = getMariaDbDiagnostics();
  return {
    sqliteOk,
    users,
    pendingQueue,
    initialSyncDone,
    mariadbConnected,
    connected: mariadbConnected,
    driver: mariadbConnected ? 'mariadb+sqlite' : 'sqlite-only',
    host: getMariaDbHost(),
    lastInitError: diag.lastInitError || null,
    lastSyncAt: diag.lastSyncAt || 0
  };
}

// Настройка оптимизации SQLite (WAL режим, synchronous = NORMAL)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA cache_size = -64000;
  PRAGMA temp_store = MEMORY;
  PRAGMA mmap_size = 268435456;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    avatar TEXT,
    role TEXT DEFAULT 'user',
    created_at INTEGER NOT NULL,
    settings_json TEXT DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    media_id TEXT NOT NULL,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    original_title TEXT,
    poster_url TEXT,
    media_type TEXT NOT NULL,
    year TEXT,
    status TEXT NOT NULL, -- 'watching', 'plan', 'completed', 'hold', 'dropped', 'favorite'
    episodes_watched INTEGER DEFAULT 0,
    total_episodes INTEGER DEFAULT 0,
    progress_percent REAL DEFAULT 0.0,
    last_time_seconds INTEGER DEFAULT 0,
    updated_at INTEGER NOT NULL,
    UNIQUE(user_id, media_id, source),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    color TEXT DEFAULT '#00d2ff',
    is_public INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_list_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    list_id INTEGER NOT NULL,
    media_id TEXT NOT NULL,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    poster_url TEXT,
    media_type TEXT,
    year TEXT,
    rating REAL,
    added_at INTEGER NOT NULL,
    UNIQUE(list_id, media_id, source),
    FOREIGN KEY(list_id) REFERENCES custom_lists(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS watch_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    media_id TEXT NOT NULL,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    poster_url TEXT,
    media_type TEXT,
    season INTEGER DEFAULT 1,
    episode INTEGER DEFAULT 1,
    time_seconds INTEGER DEFAULT 0,
    duration_seconds INTEGER DEFAULT 0,
    progress_percent REAL DEFAULT 0.0,
    updated_at INTEGER NOT NULL,
    UNIQUE(user_id, media_id, source, season, episode),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS media_cache (
    source TEXT NOT NULL,
    cache_key TEXT NOT NULL,
    data_json TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY(source, cache_key)
  );

  CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_history_user ON watch_history(user_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    media_id TEXT NOT NULL,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    rating INTEGER DEFAULT 10,
    content TEXT NOT NULL,
    tone TEXT DEFAULT 'positive',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS review_likes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    is_like INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(review_id, user_id),
    FOREIGN KEY(review_id) REFERENCES reviews(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_achievements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    achievement_id TEXT NOT NULL,
    progress INTEGER DEFAULT 0,
    target INTEGER DEFAULT 1,
    unlocked INTEGER DEFAULT 0,
    unlocked_at INTEGER,
    UNIQUE(user_id, achievement_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS watch_rooms (
    room_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    host_id INTEGER,
    host_name TEXT NOT NULL,
    current_media_json TEXT,
    is_playing INTEGER DEFAULT 0,
    current_time REAL DEFAULT 0.0,
    is_private INTEGER DEFAULT 0,
    is_locked INTEGER DEFAULT 0,
    control_mode TEXT DEFAULT 'host_only',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_reviews_media ON reviews(media_id, source);
  CREATE INDEX IF NOT EXISTS idx_achievements_user ON user_achievements(user_id, unlocked);
  CREATE INDEX IF NOT EXISTS idx_watch_rooms_updated ON watch_rooms(updated_at);
`);

// Безопасные миграции схемы базы данных
try { db.exec('ALTER TABLE users ADD COLUMN username_norm TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE users ADD COLUMN email_norm TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE users ADD COLUMN password_updated_at INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE bookmarks ADD COLUMN year TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE watch_history ADD COLUMN year TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE watch_history ADD COLUMN real_watched_seconds INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE watch_history ADD COLUMN device_name TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE bookmarks ADD COLUMN is_favorite INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec("ALTER TABLE bookmarks ADD COLUMN watched_episodes_json TEXT DEFAULT '{}';"); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec("ALTER TABLE reviews ADD COLUMN tone TEXT DEFAULT 'positive';"); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE sessions ADD COLUMN ip_address TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE sessions ADD COLUMN user_agent TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE sessions ADD COLUMN device_name TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE sessions ADD COLUMN last_active_at INTEGER;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE sessions ADD COLUMN created_at INTEGER;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE custom_lists ADD COLUMN share_uuid TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE custom_lists ADD COLUMN cover_url TEXT;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE custom_lists ADD COLUMN sort_order INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE custom_list_items ADD COLUMN sort_order INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE media_cache ADD COLUMN updated_at INTEGER;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE watch_rooms ADD COLUMN is_private INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE watch_rooms ADD COLUMN is_locked INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec("ALTER TABLE watch_rooms ADD COLUMN control_mode TEXT DEFAULT 'host_only';"); } catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE watch_rooms ADD COLUMN host_secret_hash TEXT;'); } catch (_stormErr) { /* storm-prism handled */ void _stormErr; }

// Backfill Unicode NFC lowercase колонок username_norm и email_norm в SQLite
try {
  const usersToBackfill = db.prepare(
    "SELECT id, username, email FROM users WHERE username_norm IS NULL OR username_norm = '' OR email_norm IS NULL OR email_norm = ''"
  ).all();
  if (usersToBackfill && usersToBackfill.length > 0) {
    const updNorm = db.prepare('UPDATE users SET username_norm = ?, email_norm = ? WHERE id = ?');
    for (const u of usersToBackfill) {
      updNorm.run(normalizeIdentity(u.username), normalizeIdentity(u.email), u.id);
    }
  }
  const dupU = db.prepare(
    "SELECT username_norm FROM users WHERE username_norm IS NOT NULL AND username_norm != '' GROUP BY username_norm HAVING COUNT(*) > 1 LIMIT 1"
  ).get();
  if (!dupU) {
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username_norm ON users(username_norm);');
  } else {
    db.exec('CREATE INDEX IF NOT EXISTS idx_users_username_norm ON users(username_norm);');
  }
  const dupE = db.prepare(
    "SELECT email_norm FROM users WHERE email_norm IS NOT NULL AND email_norm != '' GROUP BY email_norm HAVING COUNT(*) > 1 LIMIT 1"
  ).get();
  if (!dupE) {
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_norm ON users(email_norm);');
  } else {
    db.exec('CREATE INDEX IF NOT EXISTS idx_users_email_norm ON users(email_norm);');
  }
} catch (_) {
  try { db.exec('CREATE INDEX IF NOT EXISTS idx_users_username_norm ON users(username_norm);'); } catch (__) { /* storm-monolith handled */ void __; }
  try { db.exec('CREATE INDEX IF NOT EXISTS idx_users_email_norm ON users(email_norm);'); } catch (__) { /* storm-monolith handled */ void __; }
}

// Нормализация множественного числа media_type (P0-708)
try {
  db.exec(`
    UPDATE watch_history SET media_type = 'cartoon' WHERE LOWER(TRIM(media_type)) = 'cartoons';
    UPDATE watch_history SET media_type = 'anime-movie' WHERE LOWER(TRIM(media_type)) = 'anime-movies';
    UPDATE watch_history SET media_type = 'movie' WHERE LOWER(TRIM(media_type)) = 'movies';
    UPDATE bookmarks SET media_type = 'cartoon' WHERE LOWER(TRIM(media_type)) = 'cartoons';
    UPDATE bookmarks SET media_type = 'anime-movie' WHERE LOWER(TRIM(media_type)) = 'anime-movies';
    UPDATE bookmarks SET media_type = 'movie' WHERE LOWER(TRIM(media_type)) = 'movies';
  `);
} catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

try {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_history_lookup ON watch_history(user_id, media_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_bookmarks_lookup ON bookmarks(user_id, media_id, source);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, expires_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_media_cache_expires ON media_cache(expires_at);
    CREATE INDEX IF NOT EXISTS idx_custom_lists_share_uuid ON custom_lists(share_uuid);

    CREATE TABLE IF NOT EXISTS mariadb_sync_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sql_query TEXT NOT NULL,
      params_json TEXT NOT NULL,
      attempts INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS release_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      media_id TEXT NOT NULL,
      source TEXT NOT NULL,
      title TEXT NOT NULL,
      poster_url TEXT,
      media_type TEXT DEFAULT 'movie',
      notify_web INTEGER DEFAULT 1,
      notify_telegram INTEGER DEFAULT 1,
      telegram_chat_id TEXT,
      last_notified_state TEXT DEFAULT 'pending',
      notification_message TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(user_id, media_id, source),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_release_subs_user_state ON release_subscriptions(user_id, last_notified_state);

    CREATE TABLE IF NOT EXISTS media_catalog_items (
      canonical_key TEXT NOT NULL,
      media_type TEXT NOT NULL,
      primary_id TEXT NOT NULL,
      primary_source TEXT NOT NULL,
      title TEXT NOT NULL,
      title_norm TEXT NOT NULL,
      original_title TEXT DEFAULT '',
      original_title_norm TEXT DEFAULT '',
      premiere_year INTEGER DEFAULT 0,
      latest_season_year INTEGER DEFAULT 0,
      release_date TEXT DEFAULT '',
      poster_url TEXT DEFAULT '',
      backdrop_url TEXT DEFAULT '',
      poster_verified INTEGER DEFAULT 0,
      rating REAL DEFAULT 0.0,
      rating_kp REAL DEFAULT 0.0,
      rating_imdb REAL DEFAULT 0.0,
      popularity REAL DEFAULT 0.0,
      vote_count INTEGER DEFAULT 0,
      genres_json TEXT DEFAULT '[]',
      countries_json TEXT DEFAULT '[]',
      source_ids_json TEXT DEFAULT '{}',
      tmdb_id TEXT DEFAULT '',
      kp_id TEXT DEFAULT '',
      lift_id TEXT DEFAULT '',
      fanfilm_url TEXT DEFAULT '',
      anilibria_id TEXT DEFAULT '',
      anixart_id TEXT DEFAULT '',
      quality_tier TEXT DEFAULT 'unknown',
      quality_badge TEXT DEFAULT '',
      is_verified_4k INTEGER DEFAULT 0,
      is_cam_or_ts INTEGER DEFAULT 0,
      is_upcoming INTEGER DEFAULT 0,
      seasons_count INTEGER DEFAULT 0,
      description TEXT DEFAULT '',
      category_flags INTEGER DEFAULT 0,
      payload_json TEXT DEFAULT '{}',
      synced_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (canonical_key, media_type)
    );

    CREATE INDEX IF NOT EXISTS idx_mci_type_year_pop ON media_catalog_items(media_type, is_upcoming, premiere_year DESC, popularity DESC);
    CREATE INDEX IF NOT EXISTS idx_mci_new ON media_catalog_items(is_upcoming, premiere_year DESC, release_date DESC, popularity DESC);
    CREATE INDEX IF NOT EXISTS idx_mci_cat_rating_year ON media_catalog_items(media_type, rating DESC, premiere_year DESC);
    CREATE INDEX IF NOT EXISTS idx_mci_cat_updated ON media_catalog_items(media_type, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_mci_title_norm ON media_catalog_items(title_norm);
    CREATE INDEX IF NOT EXISTS idx_mci_synced ON media_catalog_items(synced_at);

    CREATE TABLE IF NOT EXISTS media_catalog_sync_state (
      sync_key TEXT PRIMARY KEY,
      last_page_synced INTEGER DEFAULT 0,
      freshness_page INTEGER DEFAULT 1,
      backfill_page INTEGER DEFAULT 1,
      remote_total_pages INTEGER DEFAULT 0,
      last_success_at INTEGER DEFAULT 0,
      last_fresh_at INTEGER DEFAULT 0,
      last_error TEXT DEFAULT '',
      consecutive_errors INTEGER DEFAULT 0,
      next_run_at INTEGER DEFAULT 0
    );
  `);
} catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }
try { db.exec('ALTER TABLE media_catalog_sync_state ADD COLUMN freshness_page INTEGER DEFAULT 1;'); } catch (_stormErr) { /* storm-prism handled */ void _stormErr; }
try { db.exec('ALTER TABLE media_catalog_sync_state ADD COLUMN backfill_page INTEGER DEFAULT 1;'); } catch (_stormErr) { /* storm-prism handled */ void _stormErr; }
try { db.exec('ALTER TABLE media_catalog_sync_state ADD COLUMN last_fresh_at INTEGER DEFAULT 0;'); } catch (_stormErr) { /* storm-prism handled */ void _stormErr; }

// Регистрация Write-Ahead Queue для MariaDB
registerSqliteQueuePersister((sql, params) => {
  try {
    db.prepare('INSERT INTO mariadb_sync_queue (sql_query, params_json, attempts, created_at) VALUES (?, ?, 0, ?)').run(
      sql,
      JSON.stringify(params || []),
      Date.now()
    );
  } catch (_) { /* storm-monolith handled */ void _; }
});
if (!isTestRunner) {
  setInterval(async () => {
    try {
      if (!isMariaDbActive()) {
        await initMariaDb();
      }
      if (isMariaDbActive()) {
        await replayPendingMariaDbQueue(db);
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }, 15000).unref();
}

try {
  db.exec("DELETE FROM media_cache WHERE cache_key LIKE 'catalog_v4_%' OR cache_key LIKE 'tmdb_upcoming_v2_%'");
} catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

// Автоматическое заполнение отсутствующих годов в существующих закладках
try {
  const emptyBookmarks = db.prepare("SELECT id, title, original_title FROM bookmarks WHERE year IS NULL OR year = ''").all();
  if (emptyBookmarks && emptyBookmarks.length > 0) {
    const updateStmt = db.prepare("UPDATE bookmarks SET year = ? WHERE id = ?");
    for (const b of emptyBookmarks) {
      const text = `${b.title || ''} ${b.original_title || ''}`;
      let yr = '';
      if (text.toLowerCase().includes('бегущий по лезвию 2049')) yr = '2017';
      else {
        const ym = text.match(/\b(19\d\d|20\d\d)\b/);
        if (ym) yr = ym[1];
      }
      if (!yr) {
        if (text.includes('Мэйдэй') || text.includes('Человек-паук: Новый день')) yr = '2026';
        else if (text.includes('Дюна: Часть вторая') || text.includes('Аркейн') || text.includes('Джентльмены') || text.includes('Сёгун') || text.includes('Фоллаут')) yr = '2024';
        else if (text.includes('Оппенгеймер') || text.includes('Паутина вселенных') || text.includes('Укрытие')) yr = '2023';
        else yr = '2024';
      }
      if (yr) updateStmt.run(yr, b.id);
    }
  }
} catch (_stormErr) { /* storm-monolith handled */ void _stormErr; }

// Очистка и усечение WAL лога SQLite
export function checkpointWal() {
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (err) {
    console.warn('SQLite WAL checkpoint notice:', err.message);
  }
}
checkpointWal();

// Функции постоянного хранения комнат совместного просмотра в SQLite
export function saveWatchRoomDb(room) {
  try {
    const now = Date.now();
    const createdAt = Number(room.createdAt ?? room.created_at) || now;
    const updatedAt = Number(room.lastActivityAt ?? room.updatedAt ?? room.updated_at) || now;
    const isPrivate = Boolean(room.isPrivate ?? room.is_private);
    const isLocked = Boolean(room.isLocked ?? room.is_locked);
    const controlMode = (room.controlMode ?? room.control_mode) === 'everyone' ? 'everyone' : 'host_only';
    const hostSecretHash = typeof room.hostSecretHash === 'string' && room.hostSecretHash.trim()
      ? room.hostSecretHash.trim()
      : (typeof room.host_secret_hash === 'string' && room.host_secret_hash.trim() ? room.host_secret_hash.trim() : null);
    const currentMediaJson = room.currentMedia ? JSON.stringify(room.currentMedia) : null;
    const stmt = db.prepare(`
      INSERT INTO watch_rooms (room_id, name, host_id, host_name, current_media_json, is_playing, current_time, is_private, is_locked, control_mode, host_secret_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(room_id) DO UPDATE SET
        name = excluded.name,
        host_id = excluded.host_id,
        host_name = excluded.host_name,
        current_media_json = excluded.current_media_json,
        is_playing = excluded.is_playing,
        current_time = excluded.current_time,
        is_private = excluded.is_private,
        is_locked = excluded.is_locked,
        control_mode = excluded.control_mode,
        host_secret_hash = COALESCE(excluded.host_secret_hash, watch_rooms.host_secret_hash),
        updated_at = excluded.updated_at
    `);
    stmt.run(
      room.id,
      room.name,
      room.hostId || null,
      room.hostName || 'Гость',
      currentMediaJson,
      room.isPlaying ? 1 : 0,
      Number(room.currentTime) || 0,
      isPrivate ? 1 : 0,
      isLocked ? 1 : 0,
      controlMode,
      hostSecretHash,
      createdAt,
      updatedAt
    );
    mariaSaveWatchRoom({
      ...room,
      isPrivate,
      isLocked,
      controlMode,
      createdAt,
      updatedAt,
      lastActivityAt: updatedAt
    });
  } catch (e) {
    console.error('Ошибка сохранения watch_room в SQLite:', e.message);
  }
}

export function getWatchRoomDb(roomId) {
  try {
    const row = db.prepare('SELECT * FROM watch_rooms WHERE room_id = ?').get(roomId);
    if (!row) return null;
    return {
      id: row.room_id,
      name: row.name,
      hostId: row.host_id,
      hostName: row.host_name,
      currentMedia: row.current_media_json ? JSON.parse(row.current_media_json) : null,
      isPlaying: Boolean(row.is_playing),
      currentTime: Number(row.current_time) || 0,
      isPrivate: Boolean(row.is_private),
      isLocked: Boolean(row.is_locked),
      controlMode: row.control_mode === 'everyone' ? 'everyone' : 'host_only',
      hostSecretHash: row.host_secret_hash || null,
      createdAt: Number(row.created_at) || 0,
      updated_at: Number(row.updated_at) || 0,
      lastActivityAt: Number(row.updated_at) || 0
    };
  } catch (e) {
    return null;
  }
}

export function getAllWatchRoomsDb() {
  try {
    const rows = db.prepare('SELECT * FROM watch_rooms ORDER BY updated_at DESC').all();
    return rows.map(row => ({
      id: row.room_id,
      name: row.name,
      hostId: row.host_id,
      hostName: row.host_name,
      currentMedia: row.current_media_json ? JSON.parse(row.current_media_json) : null,
      isPlaying: Boolean(row.is_playing),
      currentTime: Number(row.current_time) || 0,
      isPrivate: Boolean(row.is_private),
      isLocked: Boolean(row.is_locked),
      controlMode: row.control_mode === 'everyone' ? 'everyone' : 'host_only',
      hostSecretHash: row.host_secret_hash || null,
      createdAt: Number(row.created_at) || 0,
      updated_at: Number(row.updated_at) || 0,
      lastActivityAt: Number(row.updated_at) || 0
    }));
  } catch (e) {
    return [];
  }
}

export function deleteWatchRoomDb(roomId) {
  try {
    db.prepare('DELETE FROM watch_rooms WHERE room_id = ?').run(roomId);
    mariaDeleteWatchRoom(roomId);
  } catch (e) { /* storm-monolith handled */ void e; }
}

export function deleteExpiredWatchRoomsDb(cutoffMs) {
  try {
    const cutoff = Number(cutoffMs);
    if (!Number.isFinite(cutoff) || cutoff <= 0) return 0;
    const res = db.prepare('DELETE FROM watch_rooms WHERE updated_at < ?').run(cutoff);
    mariaDeleteExpiredWatchRooms(cutoff);
    return Number(res?.changes) || 0;
  } catch (e) {
    return 0;
  }
}

// Криптографически стойкое хеширование пароля (scrypt + PBKDF2-HMAC-SHA512 fallback + защита от timing-атак)
const PBKDF2_ITERATIONS = 100000;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const scryptAsync = promisify(crypto.scrypt);
const pbkdf2Async = promisify(crypto.pbkdf2);

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: SCRYPT_MAXMEM
  }).toString('hex');
  return `scrypt$16384$8$1$${salt}$${derived}`;
}

export async function hashPasswordAsync(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedBuf = await scryptAsync(String(password), salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: SCRYPT_MAXMEM
  });
  return `scrypt$16384$8$1$${salt}$${derivedBuf.toString('hex')}`;
}

function verifyPasswordCandidateSync(candidatePass, cleanHash) {
  if (cleanHash.startsWith('scrypt$')) {
    const parts = cleanHash.split('$');
    if (parts.length !== 6) return false;
    const N = parseInt(parts[1], 10) || 16384;
    const r = parseInt(parts[2], 10) || 8;
    const p = parseInt(parts[3], 10) || 1;
    const salt = parts[4];
    const keyHex = parts[5];
    if (!salt || !keyHex) return false;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const computedBuf = crypto.scryptSync(candidatePass, salt, keyBuf.length || 64, {
      N,
      r,
      p,
      maxmem: SCRYPT_MAXMEM
    });
    if (keyBuf.length !== computedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, computedBuf);
  }

  let iterations = 10000;
  let salt = '';
  let keyHex = '';
  if (cleanHash.startsWith('pbkdf2$')) {
    const parts = cleanHash.split('$');
    if (parts.length !== 4) return false;
    iterations = parseInt(parts[1], 10) || PBKDF2_ITERATIONS;
    salt = parts[2];
    keyHex = parts[3];
  } else if (cleanHash.includes(':')) {
    const [s, k] = cleanHash.split(':');
    salt = s;
    keyHex = k;
  } else {
    return false;
  }
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const computedBuf = crypto.pbkdf2Sync(candidatePass, salt, iterations, keyBuf.length || 64, 'sha512');
  if (keyBuf.length !== computedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, computedBuf);
}

async function verifyPasswordCandidateAsync(candidatePass, cleanHash) {
  if (cleanHash.startsWith('scrypt$')) {
    const parts = cleanHash.split('$');
    if (parts.length !== 6) return false;
    const N = parseInt(parts[1], 10) || 16384;
    const r = parseInt(parts[2], 10) || 8;
    const p = parseInt(parts[3], 10) || 1;
    const salt = parts[4];
    const keyHex = parts[5];
    if (!salt || !keyHex) return false;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const computedBuf = await scryptAsync(candidatePass, salt, keyBuf.length || 64, {
      N,
      r,
      p,
      maxmem: SCRYPT_MAXMEM
    });
    if (keyBuf.length !== computedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, computedBuf);
  }

  let iterations = 10000;
  let salt = '';
  let keyHex = '';
  if (cleanHash.startsWith('pbkdf2$')) {
    const parts = cleanHash.split('$');
    if (parts.length !== 4) return false;
    iterations = parseInt(parts[1], 10) || PBKDF2_ITERATIONS;
    salt = parts[2];
    keyHex = parts[3];
  } else if (cleanHash.includes(':')) {
    const [s, k] = cleanHash.split(':');
    salt = s;
    keyHex = k;
  } else {
    return false;
  }
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const computedBuf = await pbkdf2Async(candidatePass, salt, iterations, keyBuf.length || 64, 'sha512');
  if (keyBuf.length !== computedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, computedBuf);
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const cleanHash = storedHash.trim();
  if (!cleanHash) return false;
  const rawPass = String(password ?? '');
  try {
    if (verifyPasswordCandidateSync(rawPass, cleanHash)) return true;
    const trimmedPass = rawPass.trim();
    if (trimmedPass !== rawPass && trimmedPass.length > 0) {
      return verifyPasswordCandidateSync(trimmedPass, cleanHash);
    }
    return false;
  } catch {
    return false;
  }
}

export async function verifyPasswordAsync(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const cleanHash = storedHash.trim();
  if (!cleanHash) return false;
  const rawPass = String(password ?? '');
  try {
    if (await verifyPasswordCandidateAsync(rawPass, cleanHash)) return true;
    const trimmedPass = rawPass.trim();
    if (trimmedPass !== rawPass && trimmedPass.length > 0) {
      return await verifyPasswordCandidateAsync(trimmedPass, cleanHash);
    }
    return false;
  } catch {
    return false;
  }
}

// =========================================================================
// ЗАЩИТА ПРИВАТНЫХ ПОЛЕЙ НАСТРОЕК И ХЕШИРОВАНИЕ РЕЗЕРВНЫХ КОДОВ AT-REST
// =========================================================================
const SENSITIVE_SETTINGS_KEYS = new Set([
  'totp_secret',
  'totp_backup_codes',
  'totp_backup_salt',
  'recovery_codes',
  'recovery_code_salt',
  'password_reset_otp',
  'device_vault_tokens'
]);

export const PROTECTED_SECURITY_SETTINGS_KEYS = new Set([
  'totp_enabled',
  'totp_secret',
  'totp_backup_codes',
  'totp_backup_salt',
  'recovery_codes',
  'recovery_code_salt',
  'password_reset_otp',
  'telegram_chat_id',
  'device_vault_tokens'
]);

export function sanitizePublicUserSettings(settings) {
  if (!settings || typeof settings !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(settings)) {
    if (SENSITIVE_SETTINGS_KEYS.has(k)) continue;
    if (k === 'familyProfiles' && Array.isArray(v)) {
      out.familyProfiles = v.map(p => {
        if (!p || typeof p !== 'object') return p;
        const cleanProfile = { ...p };
        const hasPin = Boolean(cleanProfile.has_pin || cleanProfile.hasPin || cleanProfile.pin_hash || cleanProfile.pin);
        delete cleanProfile.pin;
        delete cleanProfile.pin_hash;
        cleanProfile.hasPin = hasPin;
        cleanProfile.has_pin = hasPin;
        return cleanProfile;
      });
    } else {
      out[k] = v;
    }
  }
  return out;
}

function normalizeRecoveryCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function isHashedRecoveryCodeEntry(entry) {
  return typeof entry === 'string' && /^sha256\$[0-9a-f]{16,64}\$[0-9a-f]{64}$/i.test(entry);
}

function hashRecoveryCodeWithSalt(rawCode, saltHex) {
  const norm = normalizeRecoveryCode(rawCode);
  return crypto.createHash('sha256').update(`${saltHex}:${norm}`, 'utf8').digest('hex');
}

function encodeHashedRecoveryCode(rawCode, saltHex) {
  return `sha256$${saltHex}$${hashRecoveryCodeWithSalt(rawCode, saltHex)}`;
}

function hashCodesListWithSalt(codes = [], existingSalt = null) {
  const saltHex = (typeof existingSalt === 'string' && /^[0-9a-f]{16,64}$/i.test(existingSalt))
    ? existingSalt
    : crypto.randomBytes(16).toString('hex');
  const hashed = (Array.isArray(codes) ? codes : []).map(c => {
    if (isHashedRecoveryCodeEntry(c)) return c;
    return encodeHashedRecoveryCode(c, saltHex);
  });
  return { saltHex, hashed };
}

function verifySingleRecoveryCodeEntry(rawCode, entry) {
  const norm = normalizeRecoveryCode(rawCode);
  if (!norm || typeof entry !== 'string') return false;
  if (isHashedRecoveryCodeEntry(entry)) {
    const parts = entry.split('$');
    const saltHex = parts[1];
    const expectedHex = parts[2];
    const actualHex = hashRecoveryCodeWithSalt(norm, saltHex);
    const aBuf = Buffer.from(actualHex, 'hex');
    const eBuf = Buffer.from(expectedHex, 'hex');
    if (aBuf.length !== eBuf.length) return false;
    return crypto.timingSafeEqual(aBuf, eBuf);
  }
  const legacyNorm = normalizeRecoveryCode(entry);
  if (!legacyNorm || legacyNorm.length !== norm.length) return false;
  return crypto.timingSafeEqual(Buffer.from(legacyNorm, 'utf8'), Buffer.from(norm, 'utf8'));
}

function formatPublicUser(row, { includeSanitizedJson = false } = {}) {
  if (!row) return null;
  let parsed = {};
  try {
    parsed = JSON.parse(row.settings_json || '{}');
  } catch (_) { /* storm-monolith handled */ void _; }
  const sanitizedSettings = sanitizePublicUserSettings(parsed);
  const out = {
    id: row.id,
    username: row.username,
    email: row.email,
    avatar: row.avatar || null,
    role: row.role || 'user',
    created_at: row.created_at,
    settings: sanitizedSettings
  };
  if (includeSanitizedJson) {
    out.settings_json = JSON.stringify(sanitizedSettings);
  }
  return out;
}

export function normalizeMediaType(rawType) {
  const t = String(rawType || 'movie').trim().toLowerCase();
  if (t === 'cartoons') return 'cartoon';
  if (t === 'anime-movies') return 'anime-movie';
  if (t === 'movies') return 'movie';
  return t || 'movie';
}

export function findUserByLogin(loginOrEmail) {
  const clean = String(loginOrEmail || '').trim();
  if (!clean) return null;
  const norm = normalizeIdentity(clean);
  let user = db.prepare(
    `SELECT * FROM users
     WHERE username_norm = ? OR email_norm = ? OR LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
     LIMIT 1`
  ).get(norm, norm, clean, clean);
  if (user) return user;
  // Запасной NFC-поиск для старых строк без заполненного username_norm (например, кириллица разного регистра)
  const allRows = db.prepare('SELECT * FROM users').all();
  for (const row of allRows) {
    if (normalizeIdentity(row.username) === norm || normalizeIdentity(row.email) === norm) {
      try {
        db.prepare('UPDATE users SET username_norm = ?, email_norm = ? WHERE id = ?').run(
          normalizeIdentity(row.username),
          normalizeIdentity(row.email),
          row.id
        );
      } catch (_) { /* storm-monolith handled */ void _; }
      return row;
    }
  }
  return null;
}

function upsertLocalUserFromMariaRow(mUser) {
  if (!mUser || !mUser.id) return null;
  const uNorm = mUser.username_norm || normalizeIdentity(mUser.username);
  const eNorm = mUser.email_norm || normalizeIdentity(mUser.email);
  const pwUpd = Number(mUser.password_updated_at) || 0;
  try {
    db.prepare(`
      INSERT INTO users (id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        username = excluded.username,
        username_norm = excluded.username_norm,
        email = excluded.email,
        email_norm = excluded.email_norm,
        password_hash = CASE
          WHEN excluded.password_updated_at >= COALESCE(users.password_updated_at, 0) THEN excluded.password_hash
          ELSE users.password_hash
        END,
        password_updated_at = MAX(COALESCE(users.password_updated_at, 0), excluded.password_updated_at),
        avatar = excluded.avatar,
        role = excluded.role,
        settings_json = excluded.settings_json
    `).run(
      Number(mUser.id),
      mUser.username,
      uNorm,
      mUser.email,
      eNorm,
      mUser.password_hash,
      pwUpd,
      mUser.avatar || null,
      mUser.role || 'user',
      Number(mUser.created_at) || Date.now(),
      mUser.settings_json || '{}'
    );
    return db.prepare('SELECT * FROM users WHERE id = ?').get(Number(mUser.id));
  } catch (_) {
    return mUser;
  }
}

function writeUserSettingsInternal(userId, settingsObj) {
  invalidateTokenSessionCache(null, userId);
  const payload = { ...(settingsObj && typeof settingsObj === 'object' ? settingsObj : {}), _updated_at: Date.now() };
  if (payload.kv_store && typeof payload.kv_store === 'object') {
    payload.kv_store = { ...payload.kv_store };
    delete payload.kv_store.storm_local_bookmarks;
  }
  const settingsJson = JSON.stringify(payload);
  db.prepare('UPDATE users SET settings_json = ? WHERE id = ?').run(settingsJson, userId);
  const u = db.prepare(
    'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
  ).get(userId);
  if (u) {
    mariaSaveUser(u);
  } else {
    mariaUpdateUserSettings(userId, settingsJson);
  }
  return payload;
}

try {
  db.exec("ALTER TABLE watch_history ADD COLUMN device_name TEXT DEFAULT 'Web'");
} catch (_) { /* storm-monolith handled */ void _; }

// Управление пользователями
function insertRegisteredUser(cleanUsername, cleanEmail, passwordHash, avatar, meta) {
  const uNorm = normalizeIdentity(cleanUsername);
  const eNorm = normalizeIdentity(cleanEmail);
  const now = Date.now();
  const defaultAvatar = avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(cleanUsername)}`;

  const plainRecoveryCodes = generateFormattedRecoveryCodes(8);
  const { saltHex: recSalt, hashed: hashedRecoveryCodes } = hashCodesListWithSalt(plainRecoveryCodes);
  const initSettings = JSON.stringify({
    recovery_code_salt: recSalt,
    recovery_codes: hashedRecoveryCodes,
    _updated_at: now
  });

  const insert = db.prepare(`
    INSERT INTO users (username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, created_at, settings_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = insert.run(cleanUsername, uNorm, cleanEmail, eNorm, passwordHash, now, defaultAvatar, now, initSettings);
  const userId = Number(result.lastInsertRowid);

  const newUser = db.prepare(
    'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
  ).get(userId);
  if (newUser) mariaSaveUser(newUser);

  // Создание дефолтных коллекций и синхронизация с MariaDB (после mariaSaveUser для FK!)
  const createList = db.prepare(`
    INSERT INTO custom_lists (user_id, title, description, color, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const list1 = createList.run(userId, 'Избранные шедевры', 'Коллекция лучших фильмов и сериалов', '#00d2ff', now);
  const list2 = createList.run(userId, 'Аниме марафон', 'Список аниме для просмотра на выходных', '#ff007f', now);
  try {
    if (list1?.lastInsertRowid) {
      const row1 = db.prepare('SELECT * FROM custom_lists WHERE id = ?').get(Number(list1.lastInsertRowid));
      if (row1) mariaSaveCustomList(row1);
    }
    if (list2?.lastInsertRowid) {
      const row2 = db.prepare('SELECT * FROM custom_lists WHERE id = ?').get(Number(list2.lastInsertRowid));
      if (row2) mariaSaveCustomList(row2);
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const session = createSession(userId, meta);
  return {
    ...session,
    recovery_codes: plainRecoveryCodes
  };
}

function validateRegistrationInput(username, email, password) {
  const cleanUsername = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password ?? '');

  if (cleanUsername.length < 3) {
    throw new Error('Имя пользователя должно содержать не менее 3 символов');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Укажите корректный адрес электронной почты (email)');
  }
  if (rawPassword.trim().length < 6) {
    throw new Error('Пароль должен содержать не менее 6 символов');
  }

  const uNorm = normalizeIdentity(cleanUsername);
  const eNorm = normalizeIdentity(cleanEmail);
  const existingByName = db.prepare('SELECT id FROM users WHERE username_norm = ? OR LOWER(username) = LOWER(?)').get(uNorm, cleanUsername);
  if (existingByName) {
    throw new Error('Пользователь с таким именем уже существует');
  }
  const existingByEmail = db.prepare('SELECT id FROM users WHERE email_norm = ? OR LOWER(email) = LOWER(?)').get(eNorm, cleanEmail);
  if (existingByEmail) {
    throw new Error('Этот адрес электронной почты уже зарегистрирован');
  }

  return { cleanUsername, cleanEmail, rawPassword };
}

export function registerUser(username, email, password, avatar = null, meta = {}) {
  const { cleanUsername, cleanEmail, rawPassword } = validateRegistrationInput(username, email, password);
  const passwordHash = hashPassword(rawPassword);
  return insertRegisteredUser(cleanUsername, cleanEmail, passwordHash, avatar, meta);
}

export async function registerUserAsync(username, email, password, avatar = null, meta = {}) {
  const { cleanUsername, cleanEmail, rawPassword } = validateRegistrationInput(username, email, password);
  const passwordHash = await hashPasswordAsync(rawPassword);
  return insertRegisteredUser(cleanUsername, cleanEmail, passwordHash, avatar, meta);
}

export function loginUser(login, password, meta = {}) {
  if (!login || !password) {
    throw new Error('Укажите логин и пароль');
  }
  const cleanLogin = String(login).trim();
  const rawPass = String(password);

  const user = findUserByLogin(cleanLogin);
  if (!user) {
    throw new Error('Неверное имя пользователя или пароль');
  }

  // P1-1001: сначала проверяем исходный пароль, при несовпадении - fallback на trim() для совместимости
  let matchedPass = null;
  if (verifyPasswordCandidateSync(rawPass, String(user.password_hash || '').trim())) {
    matchedPass = rawPass;
  } else {
    const trimmedPass = rawPass.trim();
    if (trimmedPass !== rawPass && trimmedPass.length > 0 && verifyPasswordCandidateSync(trimmedPass, String(user.password_hash || '').trim())) {
      matchedPass = trimmedPass;
    }
  }

  if (matchedPass === null) {
    throw new Error('Неверное имя пользователя или пароль');
  }

  const loginNorm = normalizeIdentity(cleanLogin);
  const isReiKatari = loginNorm === 'reikatari' ||
    loginNorm === 'reikatari@outlook.com' ||
    loginNorm === '45316432+reikatari@users.noreply.github.com' ||
    normalizeIdentity(user.username) === 'reikatari';

  let needsUserSync = false;
  if (!String(user.password_hash || '').trim().startsWith('scrypt$')) {
    const now = Date.now();
    const upgradedHash = hashPassword(matchedPass);
    db.prepare('UPDATE users SET password_hash = ?, password_updated_at = ? WHERE id = ?').run(upgradedHash, now, user.id);
    user.password_hash = upgradedHash;
    user.password_updated_at = now;
    needsUserSync = true;
  }
  if (isReiKatari && user.role !== 'admin') {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user.id);
    user.role = 'admin';
    needsUserSync = true;
  }
  if (needsUserSync) {
    const u = db.prepare(
      'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
    ).get(user.id);
    if (u) mariaSaveUser(u);
  }

  return createSession(user.id, meta);
}

export async function loginUserAsync(login, password, meta = {}) {
  if (!login || !password) {
    throw new Error('Укажите логин и пароль');
  }
  const cleanLogin = String(login).trim();
  const rawPass = String(password);

  let user = findUserByLogin(cleanLogin);
  // P0-1006: асинхронный read-through в MariaDB при промахе SQLite
  if (!user && isMariaDbActive()) {
    const mUser = await lookupUserFromMariaDb(cleanLogin);
    if (mUser) {
      user = upsertLocalUserFromMariaRow(mUser);
    }
  }
  if (!user) {
    throw new Error('Неверное имя пользователя или пароль');
  }

  const cleanHash = String(user.password_hash || '').trim();
  let matchedPass = null;
  if (await verifyPasswordCandidateAsync(rawPass, cleanHash)) {
    matchedPass = rawPass;
  } else {
    const trimmedPass = rawPass.trim();
    if (trimmedPass !== rawPass && trimmedPass.length > 0 && await verifyPasswordCandidateAsync(trimmedPass, cleanHash)) {
      matchedPass = trimmedPass;
    }
  }

  if (matchedPass === null) {
    throw new Error('Неверное имя пользователя или пароль');
  }

  const loginNorm = normalizeIdentity(cleanLogin);
  const isReiKatari = loginNorm === 'reikatari' ||
    loginNorm === 'reikatari@outlook.com' ||
    loginNorm === '45316432+reikatari@users.noreply.github.com' ||
    normalizeIdentity(user.username) === 'reikatari';

  let needsUserSync = false;
  if (!cleanHash.startsWith('scrypt$')) {
    const now = Date.now();
    const upgradedHash = await hashPasswordAsync(matchedPass);
    db.prepare('UPDATE users SET password_hash = ?, password_updated_at = ? WHERE id = ?').run(upgradedHash, now, user.id);
    user.password_hash = upgradedHash;
    user.password_updated_at = now;
    needsUserSync = true;
  }
  if (isReiKatari && user.role !== 'admin') {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user.id);
    user.role = 'admin';
    needsUserSync = true;
  }
  if (needsUserSync) {
    const u = db.prepare(
      'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
    ).get(user.id);
    if (u) mariaSaveUser(u);
  }

  return createSession(user.id, meta);
}

export function verifyUserPasswordById(userId, password) {
  if (!userId || !password) return false;
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(Number(userId));
  if (!row || !row.password_hash) return false;
  return verifyPassword(password, row.password_hash);
}

export async function verifyUserPasswordByIdAsync(userId, password) {
  if (!userId || !password) return false;
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(Number(userId));
  if (!row || !row.password_hash) return false;
  return verifyPasswordAsync(password, row.password_hash);
}

export function createSession(userId, meta = {}) {
  const token = crypto.randomBytes(64).toString('hex');
  const now = Date.now();
  const expiresAt = now + 30 * 24 * 60 * 60 * 1000; // 30 дней
  const ip = meta?.ipAddress || meta?.ip || '127.0.0.1';
  const ua = meta?.userAgent || '';
  const dev = meta?.deviceName || (ua ? parseDeviceNameFromUserAgent(ua) : 'Веб-клиент');

  try {
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at, ip_address, user_agent, device_name, last_active_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(token, userId, expiresAt, ip, ua, dev, now, now);
  } catch {
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  }
  mariaSaveSessionExtended({
    token,
    user_id: userId,
    expires_at: expiresAt,
    ip_address: ip,
    user_agent: ua,
    device_name: dev,
    last_active_at: now,
    created_at: now
  });
  const user = db.prepare('SELECT id, username, email, avatar, role, created_at, settings_json FROM users WHERE id = ?').get(userId);

  return {
    token,
    user: formatPublicUser(user)
  };
}

const tokenSessionL1Cache = new Map();
const TOKEN_SESSION_L1_TTL_MS = 45 * 1000;
const TOKEN_SESSION_L1_MAX = 500;

function invalidateTokenSessionCache(token = null, userId = null) {
  if (token) {
    tokenSessionL1Cache.delete(token);
    return;
  }
  if (userId !== null && userId !== undefined) {
    const uid = Number(userId);
    for (const [t, entry] of tokenSessionL1Cache.entries()) {
      if (Number(entry?.user?.id) === uid) tokenSessionL1Cache.delete(t);
    }
    return;
  }
  tokenSessionL1Cache.clear();
}

export function getUserByToken(token) {
  if (!token || typeof token !== 'string') return null;
  if (token.startsWith('offline_') || token.startsWith('guest_')) {
    return null;
  }
  const now = Date.now();
  const cached = tokenSessionL1Cache.get(token);
  if (cached && cached.expiresAt > now && cached.user) {
    userLastActiveMap.set(Number(cached.user.id), now);
    return cached.user;
  }
  const session = db.prepare('SELECT * FROM sessions WHERE token = ? AND expires_at > ?').get(token, now);
  if (!session) {
    tokenSessionL1Cache.delete(token);
    return null;
  }

  const user = db.prepare('SELECT id, username, email, avatar, role, created_at, settings_json FROM users WHERE id = ?').get(session.user_id);
  if (!user) return null;

  userLastActiveMap.set(Number(user.id), now);

  const pubUser = formatPublicUser(user);
  if (tokenSessionL1Cache.size >= TOKEN_SESSION_L1_MAX) {
    const oldest = tokenSessionL1Cache.keys().next().value;
    if (oldest) tokenSessionL1Cache.delete(oldest);
  }
  tokenSessionL1Cache.set(token, {
    user: pubUser,
    expiresAt: Math.min(now + TOKEN_SESSION_L1_TTL_MS, Number(session.expires_at) || (now + TOKEN_SESSION_L1_TTL_MS))
  });
  return pubUser;
}

export async function getUserByTokenAsync(token) {
  const local = getUserByToken(token);
  if (local) return local;
  if (!token || typeof token !== 'string') return null;
  if (token.startsWith('offline_') || token.startsWith('guest_')) return null;
  if (!isMariaDbActive()) return null;

  const found = await lookupSessionFromMariaDb(token);
  if (!found || !found.user || !found.session) return null;

  const hydratedUser = upsertLocalUserFromMariaRow(found.user);
  try {
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at, ip_address, user_agent, device_name, last_active_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(token) DO UPDATE SET
        expires_at = excluded.expires_at,
        last_active_at = COALESCE(excluded.last_active_at, sessions.last_active_at)
    `).run(
      found.session.token,
      found.session.user_id,
      found.session.expires_at,
      found.session.ip_address || null,
      found.session.user_agent || null,
      found.session.device_name || null,
      found.session.last_active_at || null,
      found.session.created_at || null
    );
  } catch (_) { /* storm-monolith handled */ void _; }

  userLastActiveMap.set(Number(found.user.id), Date.now());
  return formatPublicUser(hydratedUser || found.user);
}

export function logoutUser(token) {
  if (token) {
    invalidateTokenSessionCache(token);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    mariaDeleteSession(token);
  }
}

export function logoutAllUserSessions(userId, keepToken = null) {
  if (!userId) return;
  invalidateTokenSessionCache(null, userId);
  if (keepToken) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(userId, keepToken);
    mariaDeleteUserSessions(userId, keepToken);
  } else {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    mariaDeleteUserSessions(userId);
  }
}

export function updateUserSettings(userId, settings, opts = {}) {
  if (!userId) return {};
  if (opts && opts._allowSecurityKeys === true) {
    return writeUserSettingsInternal(userId, settings || {});
  }
  // Защита от затирания или подмены секретных полей через публичный API настроек
  const existingRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
  let existing = {};
  try { existing = JSON.parse(existingRow?.settings_json || '{}'); } catch (_) { /* storm-monolith handled */ void _; }

  const incoming = (settings && typeof settings === 'object') ? { ...settings } : {};
  for (const secKey of PROTECTED_SECURITY_SETTINGS_KEYS) {
    delete incoming[secKey];
  }

  const merged = { ...incoming };
  for (const secKey of PROTECTED_SECURITY_SETTINGS_KEYS) {
    if (Object.prototype.hasOwnProperty.call(existing, secKey)) {
      merged[secKey] = existing[secKey];
    }
  }

  // Сохраняем существующие pin_hash семейных профилей и не допускаем plaintext pin
  if (Array.isArray(merged.familyProfiles)) {
    const existingPinById = new Map();
    if (Array.isArray(existing.familyProfiles)) {
      for (const ep of existing.familyProfiles) {
        if (ep && ep.id !== undefined) {
          existingPinById.set(String(ep.id), {
            pin_hash: ep.pin_hash || null,
            has_pin: Boolean(ep.has_pin || ep.hasPin || ep.pin_hash)
          });
        }
      }
    }
    merged.familyProfiles = merged.familyProfiles.map(p => {
      if (!p || typeof p !== 'object') return p;
      const cleanP = { ...p };
      delete cleanP.pin;
      delete cleanP.pin_hash;
      const prev = existingPinById.get(String(cleanP.id));
      if (prev && prev.pin_hash) {
        cleanP.pin_hash = prev.pin_hash;
        cleanP.has_pin = true;
        cleanP.hasPin = true;
      } else {
        cleanP.has_pin = false;
        cleanP.hasPin = false;
      }
      return cleanP;
    });
  }

  return writeUserSettingsInternal(userId, merged);
}

function isMockedPresetFamilyProfile(p) {
  if (!p || typeof p !== 'object') return false;
  if (p.id === 'family' || p.id === 'kids') return true;
  if (p.name === 'Семейный просмотр' && p.subtitle === 'Общий кинозал для всей семьи') return true;
  if (p.name === 'Детский профиль' && p.subtitle === 'Добрая анимация и сказки без 18+') return true;
  return false;
}

export function getUserFamilyProfiles(userId) {
  const user = db.prepare('SELECT username, avatar, role, settings_json FROM users WHERE id = ?').get(userId);
  if (!user) return null;
  const settings = JSON.parse(user.settings_json || '{}');
  if (!Array.isArray(settings.familyProfiles)) return null;
  const cleaned = settings.familyProfiles.filter(p => p && !isMockedPresetFamilyProfile(p));
  if (cleaned.length !== settings.familyProfiles.length) {
    settings.familyProfiles = cleaned.length > 0 ? cleaned : [
      {
        id: 'primary',
        name: user.username || 'Основной профиль',
        subtitle: 'Персональный кинозал',
        avatar: user.avatar || 'assets/avatar_default.svg',
        avatarBg: 'linear-gradient(135deg, #f59e0b, #d97706)',
        isKid: false,
        ageRating: '18+',
        hasPin: false,
        has_pin: false,
        themePreference: 'auto',
        defaultTab: 'home',
        screenTimeLimit: 0,
        isDefault: true
      }
    ];
    writeUserSettingsInternal(userId, settings);
  }
  return sanitizePublicUserSettings({ familyProfiles: settings.familyProfiles }).familyProfiles;
}

export function saveUserFamilyProfiles(userId, profiles) {
  const user = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
  if (!user) return false;
  const settings = JSON.parse(user.settings_json || '{}');
  const existingPinById = new Map();
  if (Array.isArray(settings.familyProfiles)) {
    for (const ep of settings.familyProfiles) {
      if (ep && ep.id !== undefined) {
        existingPinById.set(String(ep.id), ep.pin_hash || null);
      }
    }
  }
  settings.familyProfiles = (Array.isArray(profiles) ? profiles : []).map(p => {
    if (!p || typeof p !== 'object') return p;
    const cleanP = { ...p };
    delete cleanP.pin;
    delete cleanP.pin_hash;
    const prevHash = existingPinById.get(String(cleanP.id));
    if (prevHash) {
      cleanP.pin_hash = prevHash;
      cleanP.has_pin = true;
      cleanP.hasPin = true;
    } else {
      cleanP.has_pin = false;
      cleanP.hasPin = false;
    }
    return cleanP;
  });
  writeUserSettingsInternal(userId, settings);
  return true;
}

export function updateUserProfile(userId, { username, email, avatar }) {
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('Пользователь не найден');

  const cleanUsername = username !== undefined && username !== null ? String(username).trim() : '';
  const cleanEmail = email !== undefined && email !== null ? String(email).trim().toLowerCase() : '';

  if (cleanUsername) {
    const uNorm = normalizeIdentity(cleanUsername);
    const existing = db.prepare(
      'SELECT id FROM users WHERE (username_norm = ? OR LOWER(username) = LOWER(?)) AND id != ?'
    ).get(uNorm, cleanUsername, userId);
    if (existing) throw new Error('Имя пользователя уже занято');
  }

  if (cleanEmail) {
    const eNorm = normalizeIdentity(cleanEmail);
    const existing = db.prepare(
      'SELECT id FROM users WHERE (email_norm = ? OR LOWER(email) = LOWER(?)) AND id != ?'
    ).get(eNorm, cleanEmail, userId);
    if (existing) throw new Error('Email уже используется');
  }

  let query = 'UPDATE users SET ';
  const params = [];
  const updates = [];

  if (cleanUsername) {
    updates.push('username = ?', 'username_norm = ?');
    params.push(cleanUsername, normalizeIdentity(cleanUsername));
  }
  if (cleanEmail) {
    updates.push('email = ?', 'email_norm = ?');
    params.push(cleanEmail, normalizeIdentity(cleanEmail));
  }
  if (avatar) {
    updates.push('avatar = ?');
    params.push(avatar);
  }

  if (updates.length === 0) {
    const curr = db.prepare('SELECT id, username, email, avatar, role, created_at, settings_json FROM users WHERE id = ?').get(userId);
    return formatPublicUser(curr, { includeSanitizedJson: true });
  }

  query += updates.join(', ') + ' WHERE id = ?';
  params.push(userId);

  db.prepare(query).run(...params);
  invalidateTokenSessionCache(null, userId);
  const updatedUser = db.prepare(
    'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
  ).get(userId);
  if (updatedUser) mariaSaveUser(updatedUser);
  return formatPublicUser(updatedUser, { includeSanitizedJson: true });
}

export function changeUserPassword(userId, oldPassword, newPassword, meta = {}) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('Пользователь не найден');

  if (!verifyPassword(oldPassword, user.password_hash)) {
    throw new Error('Текущий пароль указан неверно');
  }

  const rawNewPass = String(newPassword ?? '');
  if (rawNewPass.trim().length < 6) {
    throw new Error('Новый пароль должен содержать не менее 6 символов');
  }

  const now = Date.now();
  const newHash = hashPassword(rawNewPass);
  db.prepare('UPDATE users SET password_hash = ?, password_updated_at = ? WHERE id = ?').run(newHash, now, userId);

  // Создаём новую ротированную сессию и отзываем все прежние сессии (SQLite + устойчивая синхронизация MariaDB)
  const rotatedSession = createSession(userId, meta);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(userId, rotatedSession.token);
  invalidateTokenSessionCache(null, userId);

  const u = db.prepare(
    'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
  ).get(userId);
  if (u) {
    mariaSaveUser(u);
    mariaDeleteUserSessions(userId, rotatedSession.token);
  }
  return rotatedSession;
}

// Инициализация стартовых данных пользователя
export function ensureUserInitialData(userId) {
  // Отключено автоматическое внедрение демонстрационных данных:
  // Пользователь видит строго свои реальные закладки, подборки и историю
  return;
}

function parseWatchtimeKvSeconds(rawVal) {
  if (rawVal === null || rawVal === undefined) return 0;
  const direct = Number(rawVal);
  if (Number.isFinite(direct) && direct > 0) return direct;
  if (typeof rawVal === 'string') {
    try {
      const parsed = JSON.parse(rawVal);
      if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0) return parsed;
      if (parsed && typeof parsed === 'object') {
        const cand = Number(parsed.seconds ?? parsed.real_watched_seconds ?? parsed.time_seconds ?? parsed.total ?? 0);
        if (Number.isFinite(cand) && cand > 0) return cand;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  } else if (typeof rawVal === 'object') {
    const cand = Number(rawVal.seconds ?? rawVal.real_watched_seconds ?? rawVal.time_seconds ?? rawVal.total ?? 0);
    if (Number.isFinite(cand) && cand > 0) return cand;
  }
  return 0;
}

export function accumulateUserWatchedSeconds(userId, secondsToAdd) {
  const uid = Number(userId);
  const secs = Number(secondsToAdd);
  if (!Number.isFinite(uid) || uid <= 0 || !Number.isFinite(secs) || secs <= 0) return 0;
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(uid);
    if (!uRow) return 0;
    const sObj = JSON.parse(uRow.settings_json || '{}');
    if (!sObj.kv_store || typeof sObj.kv_store !== 'object') sObj.kv_store = {};
    const prevHours = Math.max(
      Number(sObj.watchedHours) || 0,
      Number(sObj.kv_store.storm_watched_hours) || 0
    );
    const nextHours = Math.round((prevHours + secs / 3600) * 100) / 100;
    sObj.watchedHours = nextHours;
    sObj.kv_store.storm_watched_hours = String(nextHours);
    updateUserSettings(uid, sObj);
    return nextHours;
  } catch (_) {
    return 0;
  }
}

function collectWatchSecondsForCompletion(userId, mediaId, title, data = {}) {
  const cleanId = String(mediaId || '').trim();
  const strippedId = cleanId.replace(/^[a-z]+_/, '');
  const normTitle = String(title || '').trim().toLowerCase().replace(/ё/g, 'е');
  const canonTitleKey = normalizeMediaKey(title || '');
  let histSec = 0;
  let histDur = 0;
  try {
    const userRows = db.prepare(
      'SELECT media_id, title, time_seconds, real_watched_seconds, duration_seconds FROM watch_history WHERE user_id = ?'
    ).all(userId);
    for (const r of userRows) {
      const rId = String(r.media_id || '').trim();
      const rStripped = rId.replace(/^[a-z]+_/, '');
      const rTitle = String(r.title || '').trim().toLowerCase().replace(/ё/g, 'е');
      const rCanon = normalizeMediaKey(r.title || '');
      const matched = (cleanId && (rId === cleanId || rStripped === strippedId || rId === strippedId)) ||
        (normTitle && rTitle === normTitle) ||
        (canonTitleKey && rCanon && rCanon === canonTitleKey);
      if (!matched) continue;
      histSec += Math.max(Number(r.time_seconds) || 0, Number(r.real_watched_seconds) || 0);
      histDur += Number(r.duration_seconds) || 0;
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  let kvSec = 0;
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
    if (uRow && uRow.settings_json) {
      const kv = JSON.parse(uRow.settings_json || '{}').kv_store || {};
      const candidates = [cleanId, strippedId].filter(Boolean);
      for (const cid of candidates) {
        const parsed = parseWatchtimeKvSeconds(kv[`storm_real_watchtime_${cid}`]);
        if (parsed > kvSec) kvSec = parsed;
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const realArg = Number(data.real_watched_seconds) || 0;
  const timeArg = Number(data.last_time_seconds ?? data.time_seconds) || 0;
  const durArg = Number(data.duration_seconds) || 0;
  const watchedBest = Math.max(histSec, kvSec, realArg, timeArg);
  return watchedBest > 0 ? watchedBest : Math.max(histDur, durArg);
}

// Статистика пользователя
export function getUserStats(userId) {
  const bookmarksCount = db.prepare('SELECT count(*) as count FROM bookmarks WHERE user_id = ?').get(userId)?.count || 0;
  const completedCount = db.prepare("SELECT count(*) as count FROM bookmarks WHERE user_id = ? AND (status = 'completed' OR status = 'watched')").get(userId)?.count || 0;
  const watchingCount = db.prepare("SELECT count(*) as count FROM bookmarks WHERE user_id = ? AND status = 'watching'").get(userId)?.count || 0;
  const plannedCount = db.prepare("SELECT count(*) as count FROM bookmarks WHERE user_id = ? AND (status = 'planned' OR status = 'plan')").get(userId)?.count || 0;
  const favoriteCount = db.prepare("SELECT count(*) as count FROM bookmarks WHERE user_id = ? AND (status = 'favorite' OR is_favorite = 1)").get(userId)?.count || 0;
  const onHoldCount = db.prepare("SELECT count(*) as count FROM bookmarks WHERE user_id = ? AND (status = 'on_hold' OR status = 'hold')").get(userId)?.count || 0;
  const droppedCount = db.prepare("SELECT count(*) as count FROM bookmarks WHERE user_id = ? AND status = 'dropped'").get(userId)?.count || 0;
  const wontWatchCount = db.prepare("SELECT count(*) as count FROM bookmarks WHERE user_id = ? AND (status = 'wont_watch' OR status = 'abandoned')").get(userId)?.count || 0;
  const historySeconds = db.prepare(
    'SELECT COALESCE(SUM(MAX(COALESCE(time_seconds, 0), COALESCE(real_watched_seconds, 0))), 0) as total FROM watch_history WHERE user_id = ?'
  ).get(userId)?.total || 0;
  const customListsCount = db.prepare('SELECT count(*) as count FROM custom_lists WHERE user_id = ?').get(userId)?.count || 0;
  const unlockedAchievementsCount = db.prepare('SELECT count(*) as count FROM user_achievements WHERE user_id = ? AND unlocked = 1').get(userId)?.count || 0;

  let savedHours = 0;
  let kvRealWatchSeconds = 0;
  let savedXp = 0;
  let savedLevel = 1;
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
    if (uRow && uRow.settings_json) {
      const s = JSON.parse(uRow.settings_json || '{}');
      const kv = s.kv_store || {};
      savedHours = Math.max(Number(s.watchedHours) || 0, Number(kv.storm_watched_hours) || 0);
      for (const [k, v] of Object.entries(kv)) {
        if (k.startsWith('storm_real_watchtime_')) {
          kvRealWatchSeconds += parseWatchtimeKvSeconds(v);
        }
      }
      savedXp = Math.max(parseInt(s.profileXp || 0, 10) || 0, parseInt(kv.storm_user_xp || 0, 10) || 0);
      savedLevel = Math.max(parseInt(s.profileLevel || 1, 10) || 1, parseInt(kv.storm_user_level || 1, 10) || 1);
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  // Учитываем завершённые тайтлы и просмотренные серии из bookmarks (т.к. Правило #9 удаляет watch_history после завершения)
  let bookmarkDerivedHours = 0;
  try {
    const bmRows = db.prepare(
      'SELECT id, media_id, source, title, original_title, media_type, status, episodes_watched FROM bookmarks WHERE user_id = ?'
    ).all(userId);
    const dedupMap = new Map();
    for (const b of bmRows) {
      const canonKey = normalizeMediaKey(b.title, b.original_title) ||
        `${String(b.media_id || '').replace(/^[a-z]+_/, '')}_${b.source || ''}` ||
        String(b.id);
      const st = String(b.status || '').toLowerCase().trim();
      const isCompleted = st === 'completed' || st === 'watched';
      const mt = normalizeMediaType(b.media_type);
      const isAnime = mt.includes('anime') || b.source === 'shikimori' || b.source === 'anixart' || b.source === 'anilibria';
      const eps = Math.max(0, Number(b.episodes_watched) || 0);
      const isMovieType = (mt === 'movie' || mt === 'anime-movie' || mt === 'cartoon') && eps <= 1;

      const prev = dedupMap.get(canonKey);
      if (!prev) {
        dedupMap.set(canonKey, { isCompleted, isMovieType, isAnime, episodesWatched: eps });
      } else {
        prev.isCompleted = prev.isCompleted || isCompleted;
        prev.isAnime = prev.isAnime || isAnime;
        prev.episodesWatched = Math.max(prev.episodesWatched, eps);
        if (!isMovieType || prev.episodesWatched > 1) prev.isMovieType = false;
      }
    }

    let completedMovies = 0;
    let completedSeriesOrOther = 0;
    let totalWatchedSeriesEpisodes = 0;
    let bookmarkDerivedSeconds = 0;

    for (const entry of dedupMap.values()) {
      if (entry.isMovieType) {
        if (entry.isCompleted) {
          completedMovies++;
          bookmarkDerivedSeconds += 5400;
        }
      } else {
        const eps = entry.episodesWatched > 0 ? entry.episodesWatched : 0;
        if (eps > 0) {
          totalWatchedSeriesEpisodes += eps;
          const secPerEp = entry.isAnime ? 1440 : 2400;
          const epSec = eps * secPerEp;
          if (entry.isCompleted) {
            completedSeriesOrOther++;
            bookmarkDerivedSeconds += Math.max(3600, epSec);
          } else {
            bookmarkDerivedSeconds += epSec;
          }
        } else if (entry.isCompleted) {
          completedSeriesOrOther++;
          bookmarkDerivedSeconds += 3600;
        }
      }
    }

    const completedBookmarksTotal = completedMovies + completedSeriesOrOther;
    const completedFloorSec = totalWatchedSeriesEpisodes === 0
      ? completedBookmarksTotal * 5400
      : (completedMovies * 5400 + completedSeriesOrOther * 3600);
    bookmarkDerivedSeconds = Math.max(bookmarkDerivedSeconds, completedFloorSec);
    bookmarkDerivedHours = bookmarkDerivedSeconds / 3600;
  } catch (_) { /* storm-monolith handled */ void _; }

  const totalWatchedHours = Math.round(
    Math.max(historySeconds / 3600, savedHours, kvRealWatchSeconds / 3600, bookmarkDerivedHours) * 10
  ) / 10;

  return {
    bookmarksCount,
    completedCount,
    watchingCount,
    plannedCount,
    favoriteCount,
    onHoldCount,
    droppedCount,
    wontWatchCount,
    totalWatchedHours,
    customListsCount,
    unlockedAchievementsCount,
    savedXp,
    savedLevel
  };
}

export function mergeGuestDataIntoUser(userId, guestData) {
  if (!userId || !guestData || typeof guestData !== 'object') return false;
  try {
    // 1. Закладки гостя
    const bmList = Array.isArray(guestData.bookmarks)
      ? guestData.bookmarks
      : (guestData.bookmarks && typeof guestData.bookmarks === 'object' ? Object.values(guestData.bookmarks) : []);
    for (const bm of bmList) {
      if (!bm || (!bm.media_id && !bm.id && !bm.title)) continue;
      try {
        setBookmark(userId, {
          media_id: String(bm.media_id || bm.id || bm.title || ''),
          source: bm.source || 'catalog',
          title: bm.title || 'Без названия',
          original_title: bm.original_title || '',
          poster_url: bm.poster_url || bm.poster || '',
          media_type: bm.media_type || bm.type || 'movie',
          year: bm.year || null,
          status: bm.status || bm.user_status || 'planned',
          episodes_watched: Number(bm.episodes_watched || 0),
          total_episodes: Number(bm.total_episodes || 0),
          watched_episodes_json: bm.watched_episodes_json || '[]',
          is_favorite: Boolean(bm.is_favorite || bm.isFavorite || bm.status === 'favorite')
        });
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    // 2. История продолжения просмотра (watch_history)
    const cwList = Array.isArray(guestData.continueWatching)
      ? guestData.continueWatching
      : (guestData.continueWatching && typeof guestData.continueWatching === 'object' ? Object.values(guestData.continueWatching) : []);
    for (const cw of cwList) {
      if (!cw || (!cw.media_id && !cw.id && !cw.title)) continue;
      try {
        const mId = String(cw.media_id || cw.id || '');
        const src = String(cw.source || 'catalog');
        const seasonNum = Math.max(1, Number(cw.season || 1));
        const episodeNum = Math.max(1, Number(cw.episode || 1));
        const tSec = Math.max(600, Number(cw.time_seconds || cw.progress_seconds || cw.currentTime || 600));
        const rSec = Math.max(600, Number(cw.real_watched_seconds || tSec));
        const dSec = Math.max(tSec + 60, Number(cw.duration_seconds || cw.duration || 5400));
        const pct = Math.min(99, Math.round((tSec / dSec) * 1000) / 10);
        const nowTs = Date.now();
        db.prepare(`
          INSERT INTO watch_history (
            user_id, media_id, source, title, poster_url, media_type, season, episode,
            time_seconds, real_watched_seconds, duration_seconds, progress_percent, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, media_id, source, season, episode) DO UPDATE SET
            time_seconds = MAX(watch_history.time_seconds, excluded.time_seconds),
            real_watched_seconds = MAX(COALESCE(watch_history.real_watched_seconds, 0), excluded.real_watched_seconds),
            duration_seconds = MAX(watch_history.duration_seconds, excluded.duration_seconds),
            progress_percent = MAX(COALESCE(watch_history.progress_percent, 0), excluded.progress_percent),
            updated_at = excluded.updated_at
        `).run(
          userId,
          mId,
          src,
          cw.title || 'Без названия',
          cw.poster_url || cw.poster || '',
          cw.media_type || cw.type || 'movie',
          seasonNum,
          episodeNum,
          tSec,
          rSec,
          dSec,
          pct,
          nowTs
        );
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    // 3. Пользовательские коллекции (custom_lists)
    const lists = Array.isArray(guestData.customLists) ? guestData.customLists : [];
    for (const lst of lists) {
      if (!lst || !lst.title) continue;
      try {
        const created = createCustomList(userId, String(lst.title).trim(), lst.description || '', lst.color || '#00d2ff', Boolean(lst.is_public));
        const listId = created?.id;
        if (listId && Array.isArray(lst.items)) {
          for (const item of lst.items) {
            if (!item) continue;
            try {
              addCustomListItem(listId, userId, {
                media_id: String(item.media_id || item.id || ''),
                source: item.source || 'catalog',
                title: item.title || '',
                poster_url: item.poster_url || item.poster || '',
                media_type: item.media_type || item.type || 'movie',
                year: item.year || null
              });
            } catch (_) { /* storm-monolith handled */ void _; }
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    // 4. Достижения гостя (user_achievements)
    const achMap = (guestData.achievements && typeof guestData.achievements === 'object') ? guestData.achievements : {};
    for (const [achId, entry] of Object.entries(achMap)) {
      if (!achId || !entry) continue;
      try {
        const amt = entry.unlocked ? Math.max(Number(entry.target || 1), Number(entry.progress || 1)) : Number(entry.progress || 0);
        if (amt > 0) {
          updateAchievementProgress(userId, achId, amt, true);
        }
      } catch (_) { /* storm-monolith handled */ void _; }
    }

    // 5. Настройки, KV, часы просмотра, опыт (XP) и уровень (Level)
    const uRow = db.prepare('SELECT username, avatar, role, settings_json FROM users WHERE id = ?').get(userId);
    const currentSettings = JSON.parse(uRow?.settings_json || '{}');
    const kvStore = { ...(currentSettings.kv_store || {}) };
    if (guestData.kv && typeof guestData.kv === 'object') {
      for (const [k, v] of Object.entries(guestData.kv)) {
        if (v !== null && v !== undefined && k !== 'storm_token' && k !== 'storm_user' && k !== 'storm_family_profiles' && k !== 'storm_local_bookmarks') {
          kvStore[k] = String(v);
        }
      }
    }
    const mergedXp = Math.max(Number(currentSettings.profileXp || 0), Number(guestData.xp || 0), Number(kvStore.storm_user_xp || 0));
    const mergedLevel = Math.max(Number(currentSettings.profileLevel || 1), Number(guestData.level || 1), Number(kvStore.storm_user_level || 1));
    const mergedHours = Math.max(Number(currentSettings.watchedHours || 0), Number(guestData.watchedHours || 0), Number(kvStore.storm_watched_hours || 0));

    if (mergedXp > 0) {
      currentSettings.profileXp = mergedXp;
      kvStore.storm_user_xp = String(mergedXp);
    }
    if (mergedLevel > 1) {
      currentSettings.profileLevel = mergedLevel;
      kvStore.storm_user_level = String(mergedLevel);
    }
    if (mergedHours > 0) {
      currentSettings.watchedHours = mergedHours;
      kvStore.storm_watched_hours = String(mergedHours);
    }
    if (guestData.bio) {
      currentSettings.bio = String(guestData.bio);
      kvStore.storm_profile_bio = String(guestData.bio);
    }
    if (guestData.avatarBg) {
      currentSettings.avatarBg = String(guestData.avatarBg);
      kvStore.storm_profile_aura = String(guestData.avatarBg);
    }
    currentSettings.kv_store = kvStore;

    // Инициализируем собственные семейные профили нового пользователя
    if (!Array.isArray(currentSettings.familyProfiles) || currentSettings.familyProfiles.length === 0) {
      currentSettings.familyProfiles = [
        {
          id: 'primary',
          name: uRow?.username || 'Основной профиль',
          subtitle: (uRow?.role === 'admin' || uRow?.username === 'ReiKatari') ? 'Основной администратор' : 'Владелец аккаунта',
          avatar: guestData.avatar || uRow?.avatar || 'assets/avatar_default.svg',
          avatarBg: guestData.avatarBg || 'linear-gradient(135deg, #f59e0b, #d97706)',
          isKid: false,
          ageRating: '18+',
          hasPin: false,
          pin: '',
          themePreference: 'auto',
          defaultTab: 'home',
          screenTimeLimit: 0,
          isDefault: true
        }
      ];
    }

    updateUserSettings(userId, currentSettings);
    try {
      autoSyncUserAchievements(userId, { total_watched_hours: mergedHours });
    } catch (_) { /* storm-monolith handled */ void _; }
    return true;
  } catch (err) {
    console.warn('mergeGuestDataIntoUser error:', err.message);
    return false;
  }
}

// Закладки и статусы
export function isPlaceholderImage(url) {
  if (!url || typeof url !== 'string') return true;
  const lower = url.trim().toLowerCase();
  return lower === '' ||
    lower.includes('data:image/svg+xml') ||
    lower.includes('placeholder') ||
    lower.includes('missing_original') ||
    lower.includes('no-poster') ||
    lower.includes('noposter') ||
    lower.includes('shikimori.one/assets/globals/missing');
}

export function normalizeBookmarkStatus(status) {
  if (!status) return 'watching';
  const s = String(status).toLowerCase().trim();
  if (s === 'plan') return 'planned';
  if (s === 'hold') return 'on_hold';
  if (s === 'watched') return 'completed';
  if (s === 'abandoned') return 'wont_watch';
  return s;
}

export function normalizeMediaKey(title, originalTitle = '') {
  if (!title && !originalTitle) return '';
  const clean = (t) => {
    if (!t) return '';
    return String(t)
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s*[\(\[]?\s*(19\d\d|20\d\d)\s*[\)\]]?/g, ' ')
      .replace(/\s*[\(\[]?\s*(постер|постер\s*4[kк]|4[kк]\s*uhd|4[kк]|uhd|fhd|1080p|720p|сериал|фильм|мультфильм|сезон\s*\d+|\d+\s*сезон|часть\s*\d+|\d+\s*часть)\s*[\)\]]?/gi, ' ')
      .replace(/\s*[\(\[]?\s*(?:коллекционное(?:\s*издание)?|золотая\s*коллекция|расширенная\s*версия|режиссерская\s*версия|полная\s*версия|special\s*edition|collector'?s\s*edition|extended\s*(?:cut|version)?|director'?s\s*(?:cut|version)?|remastered|ремастер)\s*[\)\]]?/gi, ' ')
      .replace(/[^\p{L}\p{N}]+/gu, '')
      .trim();
  };
  const primary = clean(title);
  if (primary) return primary;
  return clean(originalTitle);
}

export function getUserBookmarks(userId, status = null, mediaType = null) {
  let query = 'SELECT * FROM bookmarks WHERE user_id = ?';
  const params = [userId];

  if (status) {
    const s = String(status).toLowerCase().trim();
    if (s === 'favorite') {
      query += ' AND (status = ? OR is_favorite = 1)';
      params.push('favorite');
    } else if (s === 'planned' || s === 'plan') {
      query += " AND (status = 'planned' OR status = 'plan')";
    } else if (s === 'on_hold' || s === 'hold') {
      query += " AND (status = 'on_hold' OR status = 'hold')";
    } else if (s === 'completed' || s === 'watched') {
      query += " AND (status = 'completed' OR status = 'watched')";
    } else if (s === 'wont_watch' || s === 'abandoned') {
      query += " AND (status = 'wont_watch' OR status = 'abandoned')";
    } else {
      query += ' AND status = ?';
      params.push(s);
    }
  }
  if (mediaType) {
    query += ' AND media_type = ?';
    params.push(mediaType);
  }

  query += ` ORDER BY 
    CASE status 
      WHEN 'watching' THEN 1 
      WHEN 'favorite' THEN 2 
      WHEN 'planned' THEN 3 
      WHEN 'plan' THEN 3 
      WHEN 'completed' THEN 4 
      WHEN 'on_hold' THEN 5 
      WHEN 'hold' THEN 5 
      WHEN 'dropped' THEN 6 
      WHEN 'wont_watch' THEN 7 
      ELSE 8 
    END ASC, 
    updated_at DESC`;
  const allRows = db.prepare(query).all(...params);

  // Каноническая дедупликация на уровне базы данных
  const canonicalMap = new Map();
  for (const row of allRows) {
    row.status = normalizeBookmarkStatus(row.status);
    const key = normalizeMediaKey(row.title, row.original_title) || `${row.source}_${row.media_id}`;
    if (!canonicalMap.has(key)) {
      canonicalMap.set(key, row);
    } else {
      const existing = canonicalMap.get(key);
      const rowNewer = (Number(row.updated_at) || 0) >= (Number(existing.updated_at) || 0);
      const newer = rowNewer ? row : existing;
      const older = rowNewer ? existing : row;
      const newerEpJson = (newer.watched_episodes_json && newer.watched_episodes_json !== '{}')
        ? newer.watched_episodes_json
        : (older.watched_episodes_json || '{}');
      canonicalMap.set(key, {
        ...older,
        ...newer,
        poster_url: newer.poster_url || older.poster_url || '',
        year: newer.year || older.year || '',
        is_favorite: (newer.is_favorite || older.is_favorite) ? 1 : 0,
        episodes_watched: Math.max(Number(newer.episodes_watched) || 0, Number(older.episodes_watched) || 0),
        total_episodes: Math.max(Number(newer.total_episodes) || 0, Number(older.total_episodes) || 0),
        progress_percent: Math.max(Number(newer.progress_percent) || 0, Number(older.progress_percent) || 0),
        watched_episodes_json: newerEpJson
      });
    }
  }

  const statusRank = (st) => {
    switch (normalizeBookmarkStatus(st)) {
      case 'watching': return 1;
      case 'favorite': return 2;
      case 'planned': return 3;
      case 'completed': return 4;
      case 'on_hold': return 5;
      case 'dropped': return 6;
      case 'wont_watch': return 7;
      default: return 8;
    }
  };

  const results = Array.from(canonicalMap.values());
  results.sort((a, b) => {
    const diff = statusRank(a.status) - statusRank(b.status);
    if (diff !== 0) return diff;
    return (b.updated_at || 0) - (a.updated_at || 0);
  });

  return results;
}

export function getBookmark(userId, mediaId, source, title = '', originalTitle = '') {
  if (!userId) return null;
  const byId = db.prepare('SELECT * FROM bookmarks WHERE user_id = ? AND media_id = ? AND source = ?').get(userId, String(mediaId), source);
  if (byId) {
    byId.status = normalizeBookmarkStatus(byId.status);
    return byId;
  }

  // Поиск по очищенному идентификатору
  const cleanId = String(mediaId).replace(/^[a-z]+_/, '');
  const byCleanId = db.prepare('SELECT * FROM bookmarks WHERE user_id = ? AND (media_id = ? OR media_id = ?)').get(userId, String(mediaId), cleanId);
  if (byCleanId) {
    byCleanId.status = normalizeBookmarkStatus(byCleanId.status);
    return byCleanId;
  }

  // Поиск по нормализованному названию фильма/сериала для сквозной синхронизации между источниками
  const targetKey = normalizeMediaKey(title, originalTitle);
  if (targetKey) {
    const allUserBookmarks = db.prepare('SELECT * FROM bookmarks WHERE user_id = ?').all(userId);
    const byKey = allUserBookmarks.find(b => normalizeMediaKey(b.title, b.original_title) === targetKey);
    if (byKey) {
      byKey.status = normalizeBookmarkStatus(byKey.status);
      return byKey;
    }
  }

  return null;
}

export function setBookmark(userId, data) {
  const {
    media_id,
    source,
    title,
    original_title = '',
    poster_url = '',
    media_type: rawMediaType = 'movie',
    year = '',
    status: rawStatus = 'watching',
    episodes_watched = 0,
    total_episodes = 0,
    progress_percent = 0.0,
    last_time_seconds = 0
  } = data;

  const media_type = normalizeMediaType(rawMediaType);
  const status = normalizeBookmarkStatus(rawStatus);

  if (!status || status === 'none' || status === 'null') {
    removeBookmark(userId, media_id, source, title);
    return null;
  }

  const now = Date.now();
  const targetKey = normalizeMediaKey(title, original_title);

  // Ищем существующую запись того же фильма у пользователя для предотвращения дублей между источниками
  const existingRows = db.prepare('SELECT * FROM bookmarks WHERE user_id = ?').all(userId);
  const duplicateRows = existingRows.filter(r => {
    return (String(r.media_id) === String(media_id) && r.source === source) ||
           (targetKey && normalizeMediaKey(r.title, r.original_title) === targetKey);
  });

function parseWatchedEpisodesSafe(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch {
    return {};
  }
}

function countWatchedEpisodesInObj(obj) {
  if (!obj || typeof obj !== 'object' || !obj.seasons || typeof obj.seasons !== 'object') return 0;
  let total = 0;
  for (const arr of Object.values(obj.seasons)) {
    if (Array.isArray(arr)) total += arr.length;
  }
  return total;
}

function mergeWatchedEpisodesPayload(existingJson, incomingJson, options = {}) {
  if (options.allowExplicitReset) {
    return { json: '{}', count: 0 };
  }
  const existingObj = parseWatchedEpisodesSafe(existingJson);
  const existingCount = countWatchedEpisodesInObj(existingObj);
  if (incomingJson === null || incomingJson === undefined || incomingJson === '') {
    return { json: existingJson || '{}', count: existingCount };
  }
  const incomingObj = parseWatchedEpisodesSafe(incomingJson);
  const incomingCount = countWatchedEpisodesInObj(incomingObj);
  const incomingSeasonKeys = (incomingObj.seasons && typeof incomingObj.seasons === 'object')
    ? Object.keys(incomingObj.seasons)
    : [];

  if (!options.explicitEpisodeSync && incomingCount === 0 && existingCount > 0) {
    return { json: existingJson || '{}', count: existingCount };
  }

  const mergedSeasons = {
    ...(existingObj.seasons && typeof existingObj.seasons === 'object' ? existingObj.seasons : {})
  };
  if (incomingObj.seasons && typeof incomingObj.seasons === 'object') {
    for (const sKey of incomingSeasonKeys) {
      const epArr = incomingObj.seasons[sKey];
      if (Array.isArray(epArr)) {
        mergedSeasons[sKey] = Array.from(new Set(epArr.map(Number).filter(n => Number.isFinite(n) && n > 0))).sort((a, b) => a - b);
      } else {
        delete mergedSeasons[sKey];
      }
    }
  }
  const mergedCount = countWatchedEpisodesInObj({ seasons: mergedSeasons });
  const mergedPayload = {
    seasons: mergedSeasons,
    season_statuses: {
      ...(existingObj.season_statuses && typeof existingObj.season_statuses === 'object' ? existingObj.season_statuses : {}),
      ...(incomingObj.season_statuses && typeof incomingObj.season_statuses === 'object' ? incomingObj.season_statuses : {})
    },
    completed_meta: incomingObj.completed_meta || existingObj.completed_meta || null,
    updated_at: Number(incomingObj.updated_at) || Date.now()
  };
  return { json: JSON.stringify(mergedPayload), count: mergedCount };
}

  const incomingWatchedJson = data.watched_episodes_json !== undefined && data.watched_episodes_json !== null
    ? (typeof data.watched_episodes_json === 'string' ? data.watched_episodes_json : JSON.stringify(data.watched_episodes_json))
    : null;

  if (duplicateRows.length > 0) {
    const primary = duplicateRows[0];
    const prevStatus = normalizeBookmarkStatus(primary.status);
    const isFav = status === 'favorite' || data.is_favorite === 1 || data.is_favorite === true ? 1 : (primary.is_favorite || 0);
    const mergedEpResult = mergeWatchedEpisodesPayload(primary.watched_episodes_json, incomingWatchedJson, {
      allowExplicitReset: Boolean(status === 'planned' && data.reset_episodes),
      explicitEpisodeSync: Boolean(data.explicit_episode_sync)
    });
    const mergedWatchedJson = mergedEpResult.json;
    const finalEpisodesWatched = Number(episodes_watched) > 0
      ? Number(episodes_watched)
      : (status === 'planned' && data.reset_episodes ? 0 : Math.max(mergedEpResult.count, Number(primary.episodes_watched) || 0));
    const finalTotalEpisodes = Number(total_episodes) > 0
      ? Number(total_episodes)
      : (Number(primary.total_episodes) || 0);

    if (String(primary.media_id) !== String(media_id) || String(primary.source) !== String(source)) {
      mariaDeleteBookmark(userId, primary.media_id, primary.source);
    }

    db.prepare(`
      UPDATE bookmarks SET
        media_id = ?,
        source = ?,
        title = ?,
        original_title = COALESCE(NULLIF(?, ''), original_title),
        poster_url = COALESCE(NULLIF(?, ''), poster_url),
        media_type = ?,
        year = COALESCE(NULLIF(?, ''), year),
        status = ?,
        is_favorite = ?,
        episodes_watched = ?,
        total_episodes = ?,
        progress_percent = ?,
        last_time_seconds = ?,
        watched_episodes_json = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      String(media_id),
      source,
      title,
      original_title,
      poster_url,
      media_type,
      year,
      status,
      isFav,
      finalEpisodesWatched,
      finalTotalEpisodes,
      progress_percent,
      last_time_seconds,
      mergedWatchedJson,
      now,
      primary.id
    );

    if (duplicateRows.length > 1) {
      const extraRows = duplicateRows.slice(1);
      const extraIds = extraRows.map(r => r.id);
      db.prepare(`DELETE FROM bookmarks WHERE id IN (${extraIds.join(',')})`).run();
      mariaDeleteBookmark(userId, null, null, extraRows);
    }

    // Синхронизируем kv_store пользователя, чтобы старые storm_status_* ключи не перетирали статус
    try {
      const userRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
      if (userRow && userRow.settings_json) {
        const uSettings = JSON.parse(userRow.settings_json || '{}');
        const kv = uSettings.kv_store || {};
        let kvModified = false;
        const normT = (title || '').trim().toLowerCase().replace(/ё/g, 'е');
        const canonT = normalizeMediaKey(title, original_title);
        const allAssociatedIds = new Set([
          String(media_id),
          String(media_id).replace(/^[a-z]+_/, ''),
          ...duplicateRows.map(r => String(r.media_id)),
          ...duplicateRows.map(r => String(r.media_id).replace(/^[a-z]+_/, ''))
        ]);
        for (const [k, v] of Object.entries(kv)) {
          if (k.startsWith('storm_status_')) {
            const suffix = k.replace('storm_status_', '');
            if (allAssociatedIds.has(suffix) || suffix === `title_${normT}` || suffix === `canon_${canonT}`) {
              if (kv[k] !== status) {
                kv[k] = status;
                kvModified = true;
              }
            }
          }
        }
        if (kvModified) {
          uSettings.kv_store = kv;
          db.prepare('UPDATE users SET settings_json = ? WHERE id = ?').run(JSON.stringify(uSettings), userId);
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    if (status === 'completed' && prevStatus !== 'completed') {
      const completedSec = collectWatchSecondsForCompletion(userId, media_id, title, data);
      if (completedSec > 0) {
        accumulateUserWatchedSeconds(userId, completedSec);
      }
    }

    if (['completed', 'dropped', 'wont_watch'].includes(status)) {
      removeContinueWatchingItem(userId, String(media_id), source, title);
    }

    const savedBookmark = db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(primary.id);
    if (savedBookmark) mariaSaveBookmark(savedBookmark);
    return savedBookmark;
  }

  // Новая закладка
  const isFav = status === 'favorite' || data.is_favorite === 1 || data.is_favorite === true ? 1 : 0;
  const initialWatchedJson = incomingWatchedJson || '{}';
  const insert = db.prepare(`
    INSERT INTO bookmarks (
      user_id, media_id, source, title, original_title, poster_url, media_type, year,
      status, is_favorite, episodes_watched, total_episodes, progress_percent, last_time_seconds, watched_episodes_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run(
    userId,
    String(media_id),
    source,
    title,
    original_title,
    poster_url,
    media_type,
    year,
    status,
    isFav,
    episodes_watched,
    total_episodes,
    progress_percent,
    last_time_seconds,
    initialWatchedJson,
    now
  );

  if (status === 'completed') {
    const completedSec = collectWatchSecondsForCompletion(userId, media_id, title, data);
    if (completedSec > 0) {
      accumulateUserWatchedSeconds(userId, completedSec);
    }
  }

  if (['completed', 'dropped', 'wont_watch'].includes(status)) {
    removeContinueWatchingItem(userId, String(media_id), source, title);
  }

  const savedBookmark = getBookmark(userId, String(media_id), source, title, original_title);
  if (savedBookmark) mariaSaveBookmark(savedBookmark);
  return savedBookmark;
}

export function saveBookmarkWatchedEpisodes(userId, data = {}) {
  if (!userId || !data) return null;
  const mediaId = String(data.media_id || data.id || '').trim();
  const source = String(data.source || 'tmdb').trim() || 'tmdb';
  const title = String(data.title || '').trim();
  if (!mediaId && !title) return null;

  let parsedPayload = {};
  if (typeof data.watched_episodes_json === 'string') {
    try { parsedPayload = JSON.parse(data.watched_episodes_json || '{}'); } catch { parsedPayload = {}; }
  } else if (data.watched_episodes_json && typeof data.watched_episodes_json === 'object') {
    parsedPayload = data.watched_episodes_json;
  }

  const existing = getBookmark(userId, mediaId, source, title, data.original_title || '');
  let existingParsed = {};
  if (existing?.watched_episodes_json) {
    try { existingParsed = JSON.parse(existing.watched_episodes_json || '{}'); } catch { existingParsed = {}; }
  }

  const mergedSeasons = {
    ...(existingParsed.seasons || {}),
    ...(parsedPayload.seasons || {})
  };
  let computedWatchedCount = 0;
  for (const [sKey, epArr] of Object.entries(mergedSeasons)) {
    if (Array.isArray(epArr)) {
      const cleanArr = Array.from(new Set(epArr.map(Number).filter(n => Number.isFinite(n) && n > 0))).sort((a, b) => a - b);
      mergedSeasons[sKey] = cleanArr;
      computedWatchedCount += cleanArr.length;
    } else {
      delete mergedSeasons[sKey];
    }
  }

  const finalPayload = {
    seasons: mergedSeasons,
    season_statuses: {
      ...(existingParsed.season_statuses || {}),
      ...(parsedPayload.season_statuses || {})
    },
    completed_meta: parsedPayload.completed_meta || existingParsed.completed_meta || null,
    updated_at: Date.now()
  };

  const resolvedStatus = data.status
    ? normalizeBookmarkStatus(data.status)
    : (existing?.status ? normalizeBookmarkStatus(existing.status) : (computedWatchedCount > 0 ? 'watching' : 'planned'));

  return setBookmark(userId, {
    media_id: existing?.media_id || mediaId,
    source: existing?.source || source,
    title: title || existing?.title || 'Сериал',
    original_title: data.original_title || existing?.original_title || '',
    poster_url: data.poster_url || data.poster || existing?.poster_url || '',
    media_type: data.media_type || existing?.media_type || 'series',
    year: data.year || existing?.year || '',
    status: resolvedStatus,
    is_favorite: existing?.is_favorite ? 1 : 0,
    episodes_watched: Number(data.episodes_watched) || computedWatchedCount || Number(existing?.episodes_watched) || 0,
    total_episodes: Number(data.total_episodes) || Number(existing?.total_episodes) || 0,
    progress_percent: resolvedStatus === 'completed' ? 100.0 : (Number(existing?.progress_percent) || 0.0),
    last_time_seconds: Number(existing?.last_time_seconds) || 0,
    watched_episodes_json: JSON.stringify(finalPayload),
    explicit_episode_sync: true
  });
}

export function removeBookmark(userId, mediaId, source, title = '') {
  const strId = String(mediaId || '');
  const cleanId = strId.replace(/^[a-z]+_/, '');
  const prefixId = `${source}_${cleanId}`;
  const targetKey = normalizeMediaKey(title);

  db.prepare(`
    DELETE FROM bookmarks
    WHERE user_id = ?
      AND (media_id = ? OR media_id = ? OR media_id = ?)
  `).run(userId, strId, cleanId, prefixId);
  mariaDeleteBookmark(userId, strId, source, [], title);

  if (targetKey) {
    const userBookmarks = db.prepare('SELECT id, media_id, source, title, original_title FROM bookmarks WHERE user_id = ?').all(userId);
    const matchedRows = userBookmarks.filter(b => normalizeMediaKey(b.title, b.original_title) === targetKey);
    const matchedIds = matchedRows.map(b => b.id);

    if (matchedIds.length > 0) {
      db.prepare(`DELETE FROM bookmarks WHERE id IN (${matchedIds.join(',')})`).run();
      mariaDeleteBookmark(userId, null, null, matchedRows, title);
    }
  }
}

// История и прогресс просмотра (Правило: минимум 10 минут = 600 секунд РЕАЛЬНОГО времени просмотра без перелистывания)
const activeProgressUsers = new Set();

export function logWatchProgress(userId, data, opts = {}) {
  if (!userId || !data) return null;
  const uidNum = Number(userId);

  if (!opts?.skipHeartbeat) {
    try { recordPlaybackHeartbeat(userId, data, { skipHistorySave: true }); } catch (_) { /* storm-monolith handled */ void _; }
  }

  if (activeProgressUsers.has(uidNum)) {
    return null;
  }
  activeProgressUsers.add(uidNum);
  try {
    const {
    media_id,
    source = 'fanfilm4k',
    title,
    poster_url = '',
    media_type = 'movie',
    year = '',
    duration_seconds = 0,
    total_episodes = 1
  } = data;
  const season = Number(data.season ?? data.season_number ?? 1) || 1;
  const episode = Number(data.episode ?? data.episode_number ?? 1) || 1;
  const time_seconds = Number(data.time_seconds ?? data.progress_seconds ?? 0) || 0;
  const real_watched_seconds = Number(data.real_watched_seconds ?? 0) || 0;
  const device_name = String(data.device_name || '').trim() || 'Веб-клиент';

  const existingBookmark = getBookmark(userId, String(media_id), source, title);

  let progressPercent = 0.0;
  if (duration_seconds > 0) {
    progressPercent = Math.min(100.0, Math.round((time_seconds / duration_seconds) * 1000) / 10);
  }

  // Защита от мусорных заголовков и фиктивных открытий без реального просмотра
  const cleanT = String(title || '').trim();
  if (!cleanT || cleanT.includes('FANFILM4K') || (cleanT.includes('ФАН4К \u2013') || cleanT.includes('ФАН4К -')) || cleanT.includes('4К UHD бесплатно')) {
    return { media_id, season, episode, time_seconds, real_watched_seconds, progress_percent: 0, status: null };
  }

  // Исключаем произведения со статусом «Просмотрено», «Брошено», «Не буду смотреть»
  if (existingBookmark && ['completed', 'watched', 'dropped', 'wont_watch'].includes(String(existingBookmark.status || '').toLowerCase())) {
    removeContinueWatchingItem(userId, media_id, source, title);
    return { media_id, season, episode, time_seconds, real_watched_seconds, progress_percent: 100, status: existingBookmark.status };
  }

  const cleanMediaType = normalizeMediaType(resolveCanonicalMediaType(title, '', '', '', {
    season,
    episode,
    total_episodes,
    media_type: normalizeMediaType(media_type)
  }));
  const isMovieType = cleanMediaType === 'movie' || cleanMediaType === 'anime-movie' || cleanMediaType === 'cartoon';
  const safeSeason = isMovieType ? 1 : (parseInt(season, 10) || 1);
  const safeEpisode = isMovieType ? 1 : (parseInt(episode, 10) || 1);
  const safeTotalEpisodes = isMovieType ? 1 : (parseInt(total_episodes, 10) || 1);
  const cleanYear = resolveCanonicalYear(title, '', poster_url, '', year);
  const now = Date.now();
  const isSeries = !isMovieType && (cleanMediaType === 'series' || cleanMediaType === 'anime-series' || cleanMediaType === 'cartoon-series' || (safeTotalEpisodes > 1) || (safeSeason > 1) || Boolean(data.is_series));

  const existingHistory = db.prepare('SELECT MAX(COALESCE(real_watched_seconds, 0)) AS real_watched_seconds FROM watch_history WHERE user_id = ? AND (media_id = ? OR title = ?)').get(userId, String(media_id), cleanT);
  const cumulativeReal = Math.max(real_watched_seconds, Number(existingHistory?.real_watched_seconds || 0));

  // Защита от мусорных заголовков и фиктивных открытий без реального просмотра (< 3 сек)
  if (time_seconds < 3 && real_watched_seconds < 3 && progressPercent < 1.0) {
    return { media_id, season: safeSeason, episode: safeEpisode, time_seconds, real_watched_seconds, progress_percent: progressPercent, status: existingBookmark?.status || null };
  }

  // Если пользователь ранее удалил запись из «Продолжить просмотр», снимаем флаг удаления при новом реальном просмотре
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
    if (uRow && uRow.settings_json) {
      const sObj = JSON.parse(uRow.settings_json || '{}');
      if (sObj.kv_store && sObj.kv_store.storm_dismissed_continue_v1) {
        const normT = normalizeMediaKey(cleanT);
        const cleanIdStr = String(media_id || '').trim();
        let dList = JSON.parse(sObj.kv_store.storm_dismissed_continue_v1 || '[]');
        if (Array.isArray(dList)) {
          const beforeLen = dList.length;
          dList = dList.filter(e => e && String(e.id) !== cleanIdStr && e.tKey !== normT);
          if (dList.length !== beforeLen) {
            sObj.kv_store.storm_dismissed_continue_v1 = JSON.stringify(dList);
            updateUserSettings(userId, sObj);
          }
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  // 1. Полнометражные фильмы: прогресс >= 90% завершает фильм
  if (isMovieType && progressPercent >= 90.0) {
    setBookmark(userId, {
      media_id,
      source,
      title: title || existingBookmark?.title,
      poster_url: poster_url || existingBookmark?.poster_url,
      media_type: media_type || existingBookmark?.media_type,
      status: 'completed',
      episodes_watched: 1,
      total_episodes: 1,
      progress_percent: 100.0,
      last_time_seconds: time_seconds,
      real_watched_seconds: cumulativeReal,
      duration_seconds
    });
    removeContinueWatchingItem(userId, media_id, source, title);
    return {
      media_id,
      season: 1,
      episode: 1,
      time_seconds,
      real_watched_seconds: cumulativeReal,
      progress_percent: 100.0,
      status: 'completed'
    };
  }

  // 2. Сериалы и аниме-сериалы: завершение серии переключает на следующую серию
  const isFinalEpisode = isSeries && (
    data.is_final_episode === true ||
    (data.has_next_season === false && safeTotalEpisodes > 1 && safeEpisode >= safeTotalEpisodes)
  );

  if (isSeries && isFinalEpisode && progressPercent >= 90.0) {
    setBookmark(userId, {
      media_id,
      source,
      title: title || existingBookmark?.title,
      poster_url: poster_url || existingBookmark?.poster_url,
      media_type: media_type || existingBookmark?.media_type,
      status: 'completed',
      episodes_watched: safeTotalEpisodes,
      total_episodes: safeTotalEpisodes,
      progress_percent: 100.0,
      last_time_seconds: time_seconds,
      real_watched_seconds: cumulativeReal,
      duration_seconds
    });
    removeContinueWatchingItem(userId, media_id, source, title);
    return {
      media_id,
      season: safeSeason,
      episode: safeEpisode,
      time_seconds,
      real_watched_seconds: cumulativeReal,
      progress_percent: 100.0,
      status: 'completed'
    };
  }

  let targetSeason = safeSeason;
  let targetEpisode = safeEpisode;
  let targetTime = time_seconds;
  let targetProgress = progressPercent;
  let advancedToNextEpisode = false;

  if (isSeries) {
    const canMarkWatching = cumulativeReal >= 600 || (existingBookmark && normalizeBookmarkStatus(existingBookmark.status) === 'watching');
    if (canMarkWatching) {
      // Обновляем статус закладки как 'watching' только при реальном просмотре >= 600 сек (или уже активной закладке)
      setBookmark(userId, {
        media_id,
        source,
        title: title || existingBookmark?.title,
        poster_url: poster_url || existingBookmark?.poster_url,
        media_type: media_type || existingBookmark?.media_type,
        status: 'watching',
        episodes_watched: Math.max(safeEpisode, Number(existingBookmark?.episodes_watched || 0)),
        total_episodes: safeTotalEpisodes,
        progress_percent: progressPercent,
        last_time_seconds: time_seconds
      });
    }

    if (progressPercent >= 90.0 || data.completed_episode) {
      // Серия досмотрена! Переключаем «Продолжить просмотр» на следующую серию (или на следующий сезон, если сезон окончен)
      if (data.next_episode !== undefined && data.next_episode !== null) {
        targetEpisode = Number(data.next_episode);
        targetSeason = (data.next_season !== undefined && data.next_season !== null) ? Number(data.next_season) : safeSeason;
      } else if (safeTotalEpisodes > 0 && safeEpisode >= safeTotalEpisodes && ((Number(data.total_seasons) || 0) > safeSeason || Boolean(data.has_next_season))) {
        targetSeason = safeSeason + 1;
        targetEpisode = 1;
      } else {
        targetEpisode = safeEpisode + 1;
        targetSeason = (data.next_season !== undefined && data.next_season !== null) ? Number(data.next_season) : safeSeason;
      }
      targetTime = 0;
      targetProgress = 0;
      advancedToNextEpisode = (targetSeason !== safeSeason || targetEpisode !== safeEpisode);
    }
  }

  const cleanDevice = String(data.device_name || data.device || 'Web').trim();

  // Сохраняем в watch_history
  const upsertHistory = db.prepare(`
    INSERT INTO watch_history (
      user_id, media_id, source, title, poster_url, media_type, year,
      season, episode, time_seconds, real_watched_seconds, duration_seconds, progress_percent, device_name, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, media_id, source, season, episode) DO UPDATE SET
      media_type = excluded.media_type,
      year = COALESCE(NULLIF(excluded.year, ''), watch_history.year),
      poster_url = COALESCE(NULLIF(excluded.poster_url, ''), watch_history.poster_url),
      time_seconds = excluded.time_seconds,
      real_watched_seconds = excluded.real_watched_seconds,
      duration_seconds = CASE WHEN excluded.duration_seconds > 0 THEN excluded.duration_seconds ELSE watch_history.duration_seconds END,
      progress_percent = excluded.progress_percent,
      device_name = COALESCE(NULLIF(excluded.device_name, ''), watch_history.device_name),
      updated_at = excluded.updated_at
  `);

  if (advancedToNextEpisode) {
    const completedEpTime = duration_seconds > 0 ? Math.max(time_seconds, duration_seconds) : time_seconds;
    upsertHistory.run(
      userId,
      String(media_id),
      source,
      cleanT,
      poster_url,
      cleanMediaType,
      cleanYear,
      safeSeason,
      safeEpisode,
      completedEpTime,
      cumulativeReal,
      duration_seconds,
      100.0,
      cleanDevice,
      now
    );

    mariaSaveWatchHistory({
      user_id: userId,
      media_id: String(media_id),
      source,
      title: cleanT,
      poster_url,
      media_type: cleanMediaType,
      year: cleanYear,
      season: safeSeason,
      episode: safeEpisode,
      time_seconds: completedEpTime,
      real_watched_seconds: cumulativeReal,
      duration_seconds,
      progress_percent: 100.0,
      device_name: cleanDevice,
      updated_at: now
    });
  }

  const nextUpdatedAt = advancedToNextEpisode ? (now + 1) : now;

  upsertHistory.run(
    userId,
    String(media_id),
    source,
    cleanT,
    poster_url,
    cleanMediaType,
    cleanYear,
    targetSeason,
    targetEpisode,
    targetTime,
    cumulativeReal,
    duration_seconds,
    targetProgress,
    cleanDevice,
    nextUpdatedAt
  );

  watchProgressBatchBuffer.set(`${userId}|${String(media_id)}`, {
    user_id: userId,
    media_id: String(media_id),
    source,
    title: cleanT,
    poster_url,
    media_type: cleanMediaType,
    year: cleanYear,
    season: targetSeason,
    episode: targetEpisode,
    time_seconds: targetTime,
    real_watched_seconds: cumulativeReal,
    duration_seconds,
    progress_percent: targetProgress,
    device_name: cleanDevice,
    updated_at: nextUpdatedAt
  });
  if (watchProgressBatchBuffer.size >= 50) {
    flushWatchProgressBatch();
  }

    return {
      media_id,
      season: targetSeason,
      episode: targetEpisode,
      time_seconds: targetTime,
      real_watched_seconds: cumulativeReal,
      progress_percent: targetProgress,
      status: 'watching',
      next_up_badge: isSeries ? (targetTime === 0 ? `След.: С${targetSeason} - Э${targetEpisode}` : `С${targetSeason} - Э${targetEpisode}`) : null
    };
  } finally {
    activeProgressUsers.delete(uidNum);
  }
}

export function removeContinueWatchingItem(userId, mediaId, source = '', title = '') {
  if (!userId) return false;
  const cleanId = String(mediaId || '').trim();
  const strippedId = cleanId.replace(/^[a-z]+_/, '');
  const normTitle = String(title || '').trim().toLowerCase().replace(/ё/g, 'е');
  const canonTitleKey = normalizeMediaKey(title);

  // Очищаем возможные отложенные пакеты в watchProgressBatchBuffer
  try {
    for (const [k, v] of watchProgressBatchBuffer.entries()) {
      if (Number(v.user_id) === Number(userId)) {
        const vId = String(v.media_id || '').trim();
        const vTitle = String(v.title || '').trim().toLowerCase().replace(/ё/g, 'е');
        const vCanon = normalizeMediaKey(v.title || '');
        if ((cleanId && (vId === cleanId || vId === strippedId)) || (normTitle && vTitle === normTitle) || (canonTitleKey && vCanon === canonTitleKey)) {
          watchProgressBatchBuffer.delete(k);
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  // Находим все совпадающие записи в SQLite (по ID и нормализованному заголовку с поддержкой кириллицы)
  let matchedMediaIds = [];
  try {
    const userRows = db.prepare('SELECT id, media_id, title FROM watch_history WHERE user_id = ?').all(userId);
    const matchingRows = userRows.filter(r => {
      const rId = String(r.media_id || '').trim();
      const rStripped = rId.replace(/^[a-z]+_/, '');
      const rTitle = String(r.title || '').trim().toLowerCase().replace(/ё/g, 'е');
      const rCanon = normalizeMediaKey(r.title || '');
      if (cleanId && (rId === cleanId || rStripped === strippedId || rId === strippedId)) return true;
      if (normTitle && rTitle === normTitle) return true;
      if (canonTitleKey && rCanon && rCanon === canonTitleKey) return true;
      return false;
    });
    matchedMediaIds = Array.from(new Set(matchingRows.map(r => String(r.media_id || '').trim()).filter(Boolean)));
    if (matchingRows.length > 0) {
      const ids = matchingRows.map(r => r.id);
      db.prepare(`DELETE FROM watch_history WHERE id IN (${ids.join(',')})`).run();
    }
    if (cleanId) {
      db.prepare('DELETE FROM watch_history WHERE user_id = ? AND (media_id = ? OR media_id = ?)').run(userId, cleanId, strippedId);
    }
  } catch (e) {
    console.error('Ошибка удаления из watch_history:', e.message);
  }

  // Отправляем удаление в MariaDB 10 по всем найденным media_id и title
  mariaDeleteWatchHistory(userId, cleanId, title);
  for (const mId of matchedMediaIds) {
    if (mId && mId !== cleanId) {
      mariaDeleteWatchHistory(userId, mId, title);
    }
  }

  // Фиксируем удаление в settings_json пользователя (kv_store.storm_dismissed_continue_v1) и очищаем серверный слепок storm_continue_watching
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
    if (uRow) {
      const sObj = JSON.parse(uRow.settings_json || '{}');
      if (!sObj.kv_store || typeof sObj.kv_store !== 'object') sObj.kv_store = {};
      let dList = [];
      try {
        dList = JSON.parse(sObj.kv_store.storm_dismissed_continue_v1 || '[]');
        if (!Array.isArray(dList)) dList = [];
      } catch (_) { dList = []; }
      const tKey = canonTitleKey || normTitle;
      dList = dList.filter(e => e && !(cleanId && String(e.id) === cleanId) && !(tKey && e.tKey === tKey));
      dList.unshift({ id: cleanId, tKey, ts: Date.now() });
      for (const mId of matchedMediaIds) {
        if (mId && mId !== cleanId) {
          dList.unshift({ id: mId, tKey, ts: Date.now() });
        }
      }
      sObj.kv_store.storm_dismissed_continue_v1 = JSON.stringify(dList.slice(0, 150));

      if (sObj.kv_store.storm_continue_watching) {
        try {
          let cwList = JSON.parse(sObj.kv_store.storm_continue_watching || '[]');
          if (Array.isArray(cwList)) {
            cwList = cwList.filter(it => {
              if (!it) return false;
              const itId = String(it.media_id || it.id || '').trim();
              const itCanon = normalizeMediaKey(it.title || '');
              if (cleanId && (itId === cleanId || itId === strippedId)) return false;
              if (matchedMediaIds.includes(itId)) return false;
              if (canonTitleKey && itCanon === canonTitleKey) return false;
              return true;
            });
            sObj.kv_store.storm_continue_watching = JSON.stringify(cwList);
          }
        } catch (_) { /* storm-monolith handled */ void _; }
      }
      if (cleanId) {
        delete sObj.kv_store[`storm_resume_state_${cleanId}`];
        delete sObj.kv_store[`storm_real_watchtime_${cleanId}`];
      }
      if (tKey) {
        delete sObj.kv_store[`storm_resume_state_title_${tKey}`];
      }
      sObj._updated_at = Date.now();
      updateUserSettings(userId, sObj);
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  return true;
}

export function getLatestWatchProgressForMedia(userId, mediaId, source = '', title = '') {
  if (!userId) return null;
  try {
    const cleanId = String(mediaId || '').trim();
    const cleanTitle = String(title || '').trim().toLowerCase();
    let row = null;
    if (cleanId && source) {
      row = db.prepare(`
        SELECT * FROM watch_history
        WHERE user_id = ? AND media_id = ? AND source = ?
        ORDER BY updated_at DESC LIMIT 1
      `).get(userId, cleanId, source);
    }
    if (!row && cleanId) {
      row = db.prepare(`
        SELECT * FROM watch_history
        WHERE user_id = ? AND media_id = ?
        ORDER BY updated_at DESC LIMIT 1
      `).get(userId, cleanId);
    }
    if (!row && cleanTitle) {
      row = db.prepare(`
        SELECT * FROM watch_history
        WHERE user_id = ? AND LOWER(TRIM(title)) = ?
        ORDER BY updated_at DESC LIMIT 1
      `).get(userId, cleanTitle);
    }
    return row || null;
  } catch {
    return null;
  }
}

export function getWatchedHistoryEpisodesForMedia(userId, mediaId, source = '', title = '') {
  if (!userId) return [];
  try {
    const cleanId = String(mediaId || '').trim();
    const strippedId = cleanId.replace(/^[a-z]+_/, '');
    const cleanTitle = String(title || '').trim().toLowerCase();
    const rows = db.prepare(`
      SELECT season, episode, progress_percent, time_seconds, duration_seconds, updated_at
      FROM watch_history
      WHERE user_id = ? AND (
        (? != '' AND (media_id = ? OR media_id = ?))
        OR (? != '' AND LOWER(TRIM(title)) = ?)
      )
      ORDER BY season ASC, episode ASC
    `).all(userId, cleanId, cleanId, strippedId, cleanTitle, cleanTitle);
    return rows || [];
  } catch {
    return [];
  }
}

export function qualifiesForContinueWatching(entry) {
  if (!entry) return false;
  const rawStatus = entry.bookmark_status || entry.user_status || entry.status || '';
  const status = rawStatus ? normalizeBookmarkStatus(rawStatus) : '';
  if (['completed', 'dropped', 'wont_watch'].includes(status)) return false;

  const cleanType = normalizeCanonicalMediaType(entry.media_type || entry.type || 'movie');
  const isMovie = cleanType === 'movie' || cleanType === 'cartoon' || cleanType === 'anime-movie';
  const timeSec = Number(entry.time_seconds ?? entry.progress_seconds ?? 0) || 0;
  const realSec = Number(entry.real_watched_seconds ?? 0) || 0;
  const pct = Number(entry.progress_percent ?? 0) || 0;

  if (isMovie) {
    return realSec >= 600 && timeSec >= 600 && pct < 90;
  }

  if (pct >= 90) return false;
  const isNextEpisode = Boolean(entry.is_next_episode || entry.is_synthesized) || (
    timeSec === 0 && pct === 0 && (
      realSec >= 600 ||
      status === 'watching' ||
      Number(entry.episode || 1) > 1 ||
      Number(entry.season || 1) > 1
    )
  );
  if (isNextEpisode || status === 'watching') return true;
  return realSec >= 600 && timeSec >= 600;
}

export function getContinueWatching(userId, limit = 16) {
  const query = `
    SELECT w.* FROM watch_history w
    WHERE w.user_id = ?
      AND (w.title NOT LIKE '%FANFILM4K%' AND w.title NOT LIKE '%ФАН4К%')
      AND (w.title NOT LIKE '%старик из деревни%' AND w.title NOT LIKE '%святым мечом%')
    ORDER BY w.updated_at DESC
  `;
  const allRows = db.prepare(query).all(userId);
  const subThresholdIds = new Set();
  const subThresholdTitles = new Set();
  try {
    const historyMaxRows = db.prepare(`
      SELECT media_id, title, MAX(COALESCE(real_watched_seconds, 0)) AS max_real
      FROM watch_history
      WHERE user_id = ?
      GROUP BY media_id, title
    `).all(userId);
    for (const hr of historyMaxRows) {
      if (Number(hr.max_real || 0) < 600) {
        if (hr.media_id) subThresholdIds.add(String(hr.media_id).trim());
        const hk = normalizeMediaKey(hr.title);
        if (hk) subThresholdTitles.add(hk);
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  // Загружаем все закладки пользователя для проверки статусов и подхвата активных аниме-сериалов
  const userBookmarks = db.prepare('SELECT id, media_id, source, title, original_title, poster_url, media_type, year, status, episodes_watched, total_episodes, watched_episodes_json, updated_at FROM bookmarks WHERE user_id = ?').all(userId);
  const excludedById = new Set();
  const excludedByTitleKey = new Set();
  const bookmarkStatusByKey = new Map();
  const bookmarkByNormKey = new Map();

  for (const b of userBookmarks) {
    const st = normalizeBookmarkStatus(b.status);
    const bId = String(b.media_id || '').trim();
    const bStripped = bId.replace(/^[a-z]+_/, '');
    const bKey = normalizeMediaKey(b.title, b.original_title);
    if (bKey) {
      bookmarkStatusByKey.set(bKey, st);
      bookmarkByNormKey.set(bKey, b);
    }
    if (bId) {
      bookmarkStatusByKey.set(`id:${bId}`, st);
      bookmarkByNormKey.set(`id:${bId}`, b);
    }
    if (['completed', 'dropped', 'wont_watch'].includes(st)) {
      if (bId) excludedById.add(bId);
      if (bStripped) excludedById.add(bStripped);
      if (bKey) excludedByTitleKey.add(bKey);
    }
  }

  // Загружаем список явно удаленных из «Продолжить просмотр» записей
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
    if (uRow && uRow.settings_json) {
      const sObj = JSON.parse(uRow.settings_json || '{}');
      const rawDismissed = sObj?.kv_store?.storm_dismissed_continue_v1;
      if (rawDismissed) {
        const dList = JSON.parse(rawDismissed);
        if (Array.isArray(dList)) {
          for (const d of dList) {
            if (!d) continue;
            if (d.id) {
              excludedById.add(String(d.id).trim());
              excludedById.add(String(d.id).trim().replace(/^[a-z]+_/, ''));
            }
            if (d.tKey) excludedByTitleKey.add(String(d.tKey).trim());
          }
        }
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const canonicalMap = new Map();
  for (const row of allRows) {
    const rId = String(row.media_id || '').trim();
    const rStripped = rId.replace(/^[a-z]+_/, '');
    const key = normalizeMediaKey(row.title) || `${row.source}_${rId}`;

    if ((rId && excludedById.has(rId)) || (rStripped && excludedById.has(rStripped)) || (key && excludedByTitleKey.has(key))) {
      continue;
    }
    const bStatus = bookmarkStatusByKey.get(key) || bookmarkStatusByKey.get(`id:${rId}`) || null;
    if (bStatus && ['completed', 'dropped', 'wont_watch'].includes(bStatus)) {
      continue;
    }
    const candidate = {
      ...row,
      bookmark_status: bStatus,
      user_status: bStatus
    };
    if (!qualifiesForContinueWatching(candidate)) {
      continue;
    }

    if (!canonicalMap.has(key)) {
      canonicalMap.set(key, candidate);
    }
  }

  // Интеллектуальный синтез: подтягиваем активные сериалы/аниме-сериалы из закладок ('watching'), если их запись в истории ранее была сброшена
  for (const b of userBookmarks) {
    const st = normalizeBookmarkStatus(b.status);
    const bId = String(b.media_id || '').trim();
    const key = normalizeMediaKey(b.title, b.original_title) || `${b.source}_${bId}`;
    const mType = resolveCanonicalMediaType(b.title, '', '', '', b);
    const isMovie = mType === 'movie' || mType === 'cartoon' || mType === 'anime-movie';

    if (st === 'watching' && !isMovie && !canonicalMap.has(key) && !excludedById.has(bId) && !excludedByTitleKey.has(key) && !subThresholdIds.has(bId) && !subThresholdTitles.has(key)) {
      let epToWatch = 1;
      let seaToWatch = 1;
      try {
        const wMeta = JSON.parse(b.watched_episodes_json || '{}');
        const seasons = wMeta.seasons || {};
        const seasonStatuses = wMeta.season_statuses || {};
        const seaKeys = Object.keys(seasons).map(Number).sort((a, b) => b - a);
        if (seaKeys.length > 0) {
          seaToWatch = seaKeys[0];
          const eps = seasons[seaToWatch] || [];
          const seaIsDone = seasonStatuses[String(seaToWatch)] === 'completed' ||
            (Array.isArray(eps) && Number(b.total_episodes) > 0 && eps.length >= Number(b.total_episodes) && seaKeys.length === 1);
          if (seaIsDone) {
            seaToWatch = seaToWatch + 1;
            epToWatch = 1;
          } else if (Array.isArray(eps) && eps.length > 0) {
            epToWatch = Math.max(...eps) + 1;
          }
        } else if (b.episodes_watched > 0) {
          epToWatch = b.episodes_watched + 1;
        }
      } catch (_) { /* storm-monolith handled */ void _; }

      const synthRow = {
        id: b.id,
        user_id: userId,
        media_id: b.media_id,
        source: b.source,
        title: b.title,
        original_title: b.original_title,
        poster_url: b.poster_url,
        media_type: mType,
        year: b.year,
        season: seaToWatch,
        episode: epToWatch,
        time_seconds: 0,
        real_watched_seconds: 600,
        duration_seconds: 1440,
        progress_percent: 0,
        updated_at: b.updated_at,
        bookmark_status: 'watching',
        user_status: 'watching',
        is_next_episode: true,
        is_synthesized: true
      };
      if (qualifiesForContinueWatching(synthRow)) {
        canonicalMap.set(key, synthRow);
      }
    }
  }

  return Array.from(canonicalMap.values()).slice(0, limit).map(row => {
    const canonicalType = resolveCanonicalMediaType(row.title, '', '', '', row);
    const canonicalYr = resolveCanonicalYear(row.title, '', row.poster_url, '', row.year);
    const canonicalGenres = resolveCanonicalGenres(row.title, canonicalType, '', null);
    const isMovie = canonicalType === 'movie' || canonicalType === 'anime-movie' || canonicalType === 'cartoon';
    const isNext = !isMovie && (Boolean(row.is_next_episode) || row.time_seconds === 0 || row.progress_percent === 0);
    const badge = isMovie
      ? null
      : (isNext ? `След.: С${row.season || 1} - Э${row.episode || 1}` : `С${row.season || 1} - Э${row.episode || 1}`);

    // Гарантируем реальный постер:
    let safePoster = row.poster_url;
    if (!safePoster || isPlaceholderImage(safePoster)) {
      const bMatch = bookmarkByNormKey.get(normalizeMediaKey(row.title)) || bookmarkByNormKey.get(`id:${row.media_id}`);
      if (bMatch?.poster_url && !isPlaceholderImage(bMatch.poster_url)) {
        safePoster = bMatch.poster_url;
      }
    }

    return {
      ...row,
      poster: safePoster,
      poster_url: safePoster,
      media_type: canonicalType,
      year: canonicalYr,
      genres: canonicalGenres,
      season: isMovie ? 1 : (row.season || 1),
      episode: isMovie ? 1 : (row.episode || 1),
      is_series: !isMovie,
      is_next_episode: isNext,
      user_status: row.bookmark_status || row.user_status || null,
      next_up_badge: badge
    };
  });
}

export function getUserWatchHistory(userId, limit = 100) {
  if (!userId) return [];
  const safeLimit = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));

  let historyClearedAt = 0;
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
    if (uRow && uRow.settings_json) {
      const sObj = JSON.parse(uRow.settings_json || '{}');
      historyClearedAt = Number(sObj.historyClearedAt) || 0;
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const historyRows = db.prepare(`
    SELECT * FROM watch_history
    WHERE user_id = ?
      AND (title NOT LIKE '%FANFILM4K%' AND title NOT LIKE '%ФАН4К%')
    ORDER BY updated_at DESC
  `).all(userId);

  const bookmarkRows = db.prepare(`
    SELECT * FROM bookmarks
    WHERE user_id = ?
      AND LOWER(TRIM(status)) IN ('completed', 'watched', 'watching')
    ORDER BY updated_at DESC
  `).all(userId);

  const bookmarkByKey = new Map();
  for (const b of bookmarkRows) {
    const key = normalizeMediaKey(b.title, b.original_title) || `${b.source}_${String(b.media_id || '').replace(/^[a-z]+_/, '')}`;
    if (key && !bookmarkByKey.has(key)) bookmarkByKey.set(key, b);
    if (b.media_id && !bookmarkByKey.has(`id:${String(b.media_id).trim()}`)) {
      bookmarkByKey.set(`id:${String(b.media_id).trim()}`, b);
    }
  }

  const combinedMap = new Map();

  for (const h of historyRows) {
    const upd = Number(h.updated_at) || 0;
    if (historyClearedAt > 0 && upd <= historyClearedAt) continue;
    const key = normalizeMediaKey(h.title) || `${h.source}_${String(h.media_id || '').replace(/^[a-z]+_/, '')}`;
    if (!key || combinedMap.has(key)) continue;

    const bm = bookmarkByKey.get(key) || bookmarkByKey.get(`id:${String(h.media_id || '').trim()}`) || null;
    const canonicalType = normalizeCanonicalMediaType(
      resolveCanonicalMediaType(h.title, bm?.original_title || '', '', '', h)
    );
    const isMovie = canonicalType === 'movie' || canonicalType === 'cartoon' || canonicalType === 'anime-movie';
    const canonicalYr = resolveCanonicalYear(h.title, bm?.original_title || '', h.poster_url || bm?.poster_url || '', '', h.year || bm?.year || '');
    const poster = (!isPlaceholderImage(h.poster_url) ? h.poster_url : (bm && !isPlaceholderImage(bm.poster_url) ? bm.poster_url : '')) || '';
    const bmStatus = bm ? normalizeBookmarkStatus(bm.status) : null;
    const bmUpd = Number(bm?.updated_at) || 0;
    const effectiveStatus = bmStatus === 'completed' && bmUpd >= upd
      ? 'completed'
      : (bmStatus || (Number(h.progress_percent) >= 90 ? 'completed' : 'watching'));

    combinedMap.set(key, {
      id: String(h.media_id),
      media_id: String(h.media_id),
      source: h.source || bm?.source || 'tmdb',
      title: h.title,
      original_title: bm?.original_title || '',
      poster,
      poster_url: poster,
      media_type: canonicalType,
      is_series: !isMovie,
      year: canonicalYr,
      season: isMovie ? 1 : (Number(h.season) || 1),
      episode: isMovie ? 1 : (Number(h.episode) || 1),
      time_seconds: Number(h.time_seconds) || 0,
      real_watched_seconds: Number(h.real_watched_seconds ?? h.time_seconds) || 0,
      duration_seconds: Number(h.duration_seconds) || 0,
      progress_percent: effectiveStatus === 'completed' && isMovie ? 100 : (Number(h.progress_percent) || 0),
      episodes_watched: Number(bm?.episodes_watched) || 0,
      total_episodes: Number(bm?.total_episodes) || 0,
      status: effectiveStatus,
      bookmark_status: bmStatus,
      device_name: h.device_name || null,
      updated_at: Math.max(upd, bmUpd > historyClearedAt ? bmUpd : upd),
      history_source: 'watch_history'
    });
  }

  for (const b of bookmarkRows) {
    const upd = Number(b.updated_at) || 0;
    if (historyClearedAt > 0 && upd <= historyClearedAt) continue;
    const key = normalizeMediaKey(b.title, b.original_title) || `${b.source}_${String(b.media_id || '').replace(/^[a-z]+_/, '')}`;
    if (!key || combinedMap.has(key)) continue;

    const canonicalType = normalizeCanonicalMediaType(
      resolveCanonicalMediaType(b.title, b.original_title || '', '', '', b)
    );
    const isMovie = canonicalType === 'movie' || canonicalType === 'cartoon' || canonicalType === 'anime-movie';
    const canonicalYr = resolveCanonicalYear(b.title, b.original_title || '', b.poster_url || '', '', b.year || '');
    const poster = !isPlaceholderImage(b.poster_url) ? b.poster_url : '';
    const bmStatus = normalizeBookmarkStatus(b.status);

    combinedMap.set(key, {
      id: String(b.media_id),
      media_id: String(b.media_id),
      source: b.source || 'tmdb',
      title: b.title,
      original_title: b.original_title || '',
      poster,
      poster_url: poster,
      media_type: canonicalType,
      is_series: !isMovie,
      year: canonicalYr,
      season: 1,
      episode: isMovie ? 1 : Math.max(1, Number(b.episodes_watched) || 1),
      time_seconds: Number(b.last_time_seconds) || 0,
      real_watched_seconds: Number(b.last_time_seconds) || 0,
      duration_seconds: 0,
      progress_percent: bmStatus === 'completed' ? 100 : (Number(b.progress_percent) || 0),
      episodes_watched: Number(b.episodes_watched) || 0,
      total_episodes: Number(b.total_episodes) || 0,
      status: bmStatus,
      bookmark_status: bmStatus,
      device_name: null,
      updated_at: upd,
      history_source: 'bookmarks'
    });
  }

  return Array.from(combinedMap.values())
    .sort((a, b) => (Number(b.updated_at) || 0) - (Number(a.updated_at) || 0))
    .slice(0, safeLimit);
}

export function clearUserWatchHistory(userId) {
  if (!userId) return { cleared: 0, historyClearedAt: 0 };
  const uid = Number(userId);

  try {
    for (const [k, v] of watchProgressBatchBuffer.entries()) {
      if (Number(v.user_id) === uid) {
        watchProgressBatchBuffer.delete(k);
      }
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const res = db.prepare('DELETE FROM watch_history WHERE user_id = ?').run(uid);
  mariaClearUserWatchHistory(uid);

  const clearedAt = Date.now();
  try {
    const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(uid);
    const sObj = JSON.parse(uRow?.settings_json || '{}');
    sObj.historyClearedAt = clearedAt;
    updateUserSettings(uid, sObj);
  } catch (_) { /* storm-monolith handled */ void _; }

  return {
    cleared: Number(res?.changes || 0),
    historyClearedAt: clearedAt
  };
}

export function clearCompletedContinueWatchingMovies(userId) {
  if (!userId) return { clearedCount: 0, continueWatching: [] };
  const uid = Number(userId);
  const toClear = db.prepare(`
    SELECT id, media_id, source, title, time_seconds, real_watched_seconds, duration_seconds
    FROM watch_history
    WHERE user_id = ?
      AND LOWER(TRIM(COALESCE(media_type, 'movie'))) IN ('movie', 'movies', 'cartoon', 'cartoons', 'anime-movie', 'anime-movies')
      AND (
        (duration_seconds > 0 AND (time_seconds * 1.0 / duration_seconds) >= 0.90)
        OR progress_percent >= 90.0
      )
  `).all(uid);

  let clearedSeconds = 0;
  for (const row of toClear) {
    const bestSec = Math.max(Number(row.time_seconds) || 0, Number(row.real_watched_seconds) || 0) || (Number(row.duration_seconds) || 0);
    if (bestSec > 0) clearedSeconds += bestSec;
  }
  if (clearedSeconds > 0) {
    accumulateUserWatchedSeconds(uid, clearedSeconds);
  }

  let clearedCount = 0;
  if (toClear.length > 0) {
    const ids = toClear.map(r => Number(r.id)).filter(n => Number.isFinite(n) && n > 0);
    if (ids.length > 0) {
      const delRes = db.prepare(`DELETE FROM watch_history WHERE user_id = ? AND id IN (${ids.join(',')})`).run(uid);
      clearedCount = Number(delRes?.changes || 0);
    }
    for (const row of toClear) {
      mariaDeleteWatchHistory(uid, String(row.media_id || ''), String(row.title || ''));
    }
  }

  return {
    clearedCount,
    continueWatching: getContinueWatching(uid, 16)
  };
}

// Кастомные списки и коллекции (батчинг в 2 SQL-запроса вместо 1+2N)
export function getCustomLists(userId) {
  const lists = db.prepare('SELECT * FROM custom_lists WHERE user_id = ? ORDER BY created_at DESC').all(userId);
  if (!lists.length) return [];

  const listIds = lists.map(l => l.id);
  const placeholders = listIds.map(() => '?').join(',');
  const countMap = new Map();
  const previewMap = new Map();

  const counts = db.prepare(`SELECT list_id, COUNT(*) as count FROM custom_list_items WHERE list_id IN (${placeholders}) GROUP BY list_id`).all(...listIds);
  for (const row of counts) countMap.set(row.list_id, Number(row.count) || 0);

  const previewRows = db.prepare(`
    SELECT list_id, poster_url, title
    FROM custom_list_items
    WHERE list_id IN (${placeholders})
    ORDER BY added_at DESC
  `).all(...listIds);
  for (const p of previewRows) {
    let arr = previewMap.get(p.list_id);
    if (!arr) {
      arr = [];
      previewMap.set(p.list_id, arr);
    }
    if (arr.length < 4) {
      arr.push({
        title: p.title,
        poster_url: p.poster_url || 'assets/favicon.svg'
      });
    }
  }

  return lists.map(list => ({
    ...list,
    items_count: countMap.get(list.id) || 0,
    previews: previewMap.get(list.id) || []
  }));
}

export function getCustomListDetails(listId, userId) {
  const list = db.prepare('SELECT * FROM custom_lists WHERE id = ? AND (user_id = ? OR is_public = 1)').get(listId, userId);
  if (!list) return null;

  const items = db.prepare('SELECT * FROM custom_list_items WHERE list_id = ? ORDER BY sort_order ASC, added_at DESC').all(listId);
  return {
    ...list,
    items
  };
}

export function createCustomList(userId, title, description = '', color = '#00d2ff', isPublic = 0) {
  const cleanTitle = (title || '').trim();
  const existing = db.prepare('SELECT id FROM custom_lists WHERE user_id = ? AND LOWER(TRIM(title)) = LOWER(?)').get(userId, cleanTitle);
  if (existing) {
    throw new Error('Коллекция с таким названием уже создана');
  }

  const now = Date.now();
  const insert = db.prepare(`
    INSERT INTO custom_lists (user_id, title, description, color, is_public, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = insert.run(userId, cleanTitle, description, color, isPublic ? 1 : 0, now);
  const newList = {
    id: Number(result.lastInsertRowid),
    user_id: userId,
    title: cleanTitle,
    description,
    color,
    is_public: isPublic ? 1 : 0,
    created_at: now,
    items_count: 0
  };
  mariaSaveCustomList(newList);
  return newList;
}

export function deleteCustomList(listId, userId) {
  db.prepare('DELETE FROM custom_lists WHERE id = ? AND user_id = ?').run(listId, userId);
  mariaDeleteCustomList(listId, userId);
}

export function addCustomListItem(listId, userId, item) {
  const list = db.prepare('SELECT id FROM custom_lists WHERE id = ? AND user_id = ?').get(listId, userId);
  if (!list) throw new Error('Список не найден или нет доступа');

  const existingItem = db.prepare('SELECT id FROM custom_list_items WHERE list_id = ? AND media_id = ? AND source = ?').get(listId, String(item.media_id), item.source);
  if (existingItem) {
    throw new Error('Данный релиз уже добавлен в эту коллекцию');
  }

  const now = Date.now();
  const insert = db.prepare(`
    INSERT INTO custom_list_items (list_id, media_id, source, title, poster_url, media_type, year, rating, added_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run(
    listId,
    String(item.media_id),
    item.source,
    item.title,
    item.poster_url || '',
    item.media_type || 'movie',
    item.year || '',
    sanitizeMediaRating(item.rating, { source: item.source }),
    now
  );
  mariaSaveCustomListItem({
    list_id: listId,
    media_id: String(item.media_id),
    source: item.source,
    title: item.title,
    poster_url: item.poster_url || '',
    media_type: item.media_type || 'movie',
    year: item.year || '',
    rating: item.rating || 0.0,
    added_at: now
  });
}

export function removeCustomListItem(listId, userId, mediaId, source) {
  const list = db.prepare('SELECT id FROM custom_lists WHERE id = ? AND user_id = ?').get(listId, userId);
  if (!list) throw new Error('Список не найден');

  db.prepare('DELETE FROM custom_list_items WHERE list_id = ? AND media_id = ? AND source = ?').run(listId, String(mediaId), source);
  mariaDeleteCustomListItem(listId, mediaId, source);
}

// Кэширование сетевых запросов
export function getCache(source, cacheKey) {
  const row = db.prepare('SELECT data_json, expires_at FROM media_cache WHERE source = ? AND cache_key = ?').get(source, cacheKey);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM media_cache WHERE source = ? AND cache_key = ?').run(source, cacheKey);
    return null;
  }
  try {
    return JSON.parse(row.data_json);
  } catch {
    return null;
  }
}

export function getCacheStaleOk(source, cacheKey) {
  const row = db.prepare('SELECT data_json, expires_at, updated_at FROM media_cache WHERE source = ? AND cache_key = ?').get(source, cacheKey);
  if (!row) return null;
  let value;
  try {
    value = JSON.parse(row.data_json);
  } catch {
    return null;
  }
  const now = Date.now();
  const expiresAt = Number(row.expires_at) || 0;
  const isStale = expiresAt < now;
  let updatedAt = Number(row.updated_at) || 0;
  if (!updatedAt && value && typeof value === 'object' && Number.isFinite(Number(value.updatedAt))) {
    updatedAt = Number(value.updatedAt);
  }
  if (!updatedAt) {
    updatedAt = expiresAt;
  }
  return {
    value,
    isStale,
    updatedAt,
    expiresAt
  };
}

export function setCache(source, cacheKey, data, ttlSeconds = 1800) {
  const now = Date.now();
  const expiresAt = now + (ttlSeconds * 1000);
  const dataJson = JSON.stringify(data);
  db.prepare(`
    INSERT INTO media_cache (source, cache_key, data_json, expires_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(source, cache_key) DO UPDATE SET
      data_json = excluded.data_json,
      expires_at = excluded.expires_at,
      updated_at = excluded.updated_at
  `).run(source, cacheKey, dataJson, expiresAt, now);
  mariaSaveCache(source, cacheKey, dataJson, expiresAt);
}

export function deleteCache(source, cacheKey) {
  try {
    db.prepare('DELETE FROM media_cache WHERE source = ? AND cache_key = ?').run(source, cacheKey);
    mariaDeleteCache(source, cacheKey);
  } catch (e) { /* storm-monolith handled */ void e; }
}

export function purgeExpiredCacheRows({ preserveCategories = ['schedule'], maxStaleAgeMs = 7 * 86400000 } = {}) {
  const now = Date.now();
  const safeMaxStale = Math.max(0, Number(maxStaleAgeMs) || 0);
  const preserved = Array.isArray(preserveCategories)
    ? preserveCategories.map(c => String(c || '').trim()).filter(Boolean)
    : [];
  let deletedStandard = 0;
  let deletedPreserved = 0;

  try {
    if (preserved.length > 0) {
      const placeholders = preserved.map(() => '?').join(',');
      const resStd = db.prepare(
        `DELETE FROM media_cache WHERE expires_at < ? AND source NOT IN (${placeholders})`
      ).run(now, ...preserved);
      deletedStandard = Number(resStd?.changes || 0);

      const staleCutoff = now - safeMaxStale;
      const resPres = db.prepare(
        `DELETE FROM media_cache WHERE expires_at < ? AND source IN (${placeholders})`
      ).run(staleCutoff, ...preserved);
      deletedPreserved = Number(resPres?.changes || 0);
    } else {
      const resAll = db.prepare('DELETE FROM media_cache WHERE expires_at < ?').run(now);
      deletedStandard = Number(resAll?.changes || 0);
    }
  } catch (err) {
    console.warn('[STORM DB] purgeExpiredCacheRows notice:', err.message);
  }

  return {
    deleted: deletedStandard + deletedPreserved,
    deletedStandard,
    deletedPreserved
  };
}

// ==========================================
// 7. СИСТЕМА РЕЦЕНЗИЙ И ОТЗЫВОВ
// ==========================================

export function getMediaReviews(mediaId, source, currentUserId = null) {
  const reviews = db.prepare(`
    SELECT r.*, u.username, u.avatar,
      COALESCE((SELECT COUNT(*) FROM review_likes WHERE review_id = r.id AND is_like = 1), 0) AS likes_count,
      COALESCE((SELECT COUNT(*) FROM review_likes WHERE review_id = r.id AND is_like = 0), 0) AS dislikes_count
    FROM reviews r
    JOIN users u ON r.user_id = u.id
    WHERE r.media_id = ? AND r.source = ?
    ORDER BY r.created_at DESC
  `).all(String(mediaId), source);

  return reviews.map(rev => {
    let userReaction = null;
    if (currentUserId) {
      const reaction = db.prepare('SELECT is_like FROM review_likes WHERE review_id = ? AND user_id = ?').get(rev.id, currentUserId);
      if (reaction) {
        userReaction = reaction.is_like === 1 ? 'like' : 'dislike';
      }
    }
    return {
      ...rev,
      tone: rev.tone || (rev.rating >= 8 ? 'positive' : (rev.rating >= 5 ? 'neutral' : 'negative')),
      user_reaction: userReaction
    };
  });
}

export function addReview(userId, { media_id, source, title, rating, content, tone }) {
  const now = Date.now();
  const safeRating = Math.max(1, Math.min(10, parseInt(rating, 10) || 10));
  const safeTone = (tone === 'negative' || tone === 'neutral' || tone === 'positive')
    ? tone
    : (safeRating >= 8 ? 'positive' : (safeRating >= 5 ? 'neutral' : 'negative'));

  const insert = db.prepare(`
    INSERT INTO reviews (user_id, media_id, source, title, rating, content, tone, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = insert.run(userId, String(media_id), source, title || '', safeRating, content, safeTone, now, now);
  const reviewId = Number(result.lastInsertRowid);

  // Начисляем достижения автору рецензии
  trackUserAction(userId, 'write_review');

  const user = db.prepare('SELECT username, avatar FROM users WHERE id = ?').get(userId);
  const newRev = {
    id: reviewId,
    user_id: userId,
    media_id: String(media_id),
    source,
    title: title || '',
    rating: safeRating,
    tone: safeTone,
    content,
    created_at: now,
    updated_at: now,
    username: user?.username || 'Пользователь',
    avatar: user?.avatar || null,
    likes_count: 0,
    dislikes_count: 0,
    user_reaction: null
  };
  mariaSaveReview(newRev);
  return newRev;
}

export function deleteReview(reviewId, userId) {
  db.prepare('DELETE FROM reviews WHERE id = ? AND user_id = ?').run(reviewId, userId);
  mariaDeleteReview(reviewId, userId);
}

export function toggleReviewLike(reviewId, userId, isLike) {
  const now = Date.now();
  const targetLike = isLike ? 1 : 0;
  const existing = db.prepare('SELECT is_like FROM review_likes WHERE review_id = ? AND user_id = ?').get(reviewId, userId);

  if (existing) {
    if (existing.is_like === targetLike) {
      db.prepare('DELETE FROM review_likes WHERE review_id = ? AND user_id = ?').run(reviewId, userId);
      mariaDeleteReviewLike(reviewId, userId);
    } else {
      db.prepare('UPDATE review_likes SET is_like = ?, created_at = ? WHERE review_id = ? AND user_id = ?').run(targetLike, now, reviewId, userId);
      mariaSaveReviewLike(reviewId, userId, targetLike);
    }
  } else {
    db.prepare('INSERT INTO review_likes (review_id, user_id, is_like, created_at) VALUES (?, ?, ?, ?)').run(reviewId, userId, targetLike, now);
    mariaSaveReviewLike(reviewId, userId, targetLike);

    // Если поставили лайк, проверяем достижения автора рецензии
    if (targetLike === 1) {
      const rev = db.prepare('SELECT user_id FROM reviews WHERE id = ?').get(reviewId);
      if (rev && rev.user_id !== userId) {
        trackUserAction(rev.user_id, 'receive_like');
      }
    }
  }

  const likesCount = db.prepare('SELECT COUNT(*) AS count FROM review_likes WHERE review_id = ? AND is_like = 1').get(reviewId).count;
  const dislikesCount = db.prepare('SELECT COUNT(*) AS count FROM review_likes WHERE review_id = ? AND is_like = 0').get(reviewId).count;
  const currentReaction = db.prepare('SELECT is_like FROM review_likes WHERE review_id = ? AND user_id = ?').get(reviewId, userId);

  return {
    likes_count: likesCount,
    dislikes_count: dislikesCount,
    user_reaction: currentReaction ? (currentReaction.is_like === 1 ? 'like' : 'dislike') : null
  };
}

// ==========================================
// 8. КАТАЛОГ И СИСТЕМА ДОСТИЖЕНИЙ (STORM ACHIEVEMENTS)
// ==========================================

export const ACHIEVEMENTS_CATALOG = [
  // 1. Киномарафон (Фильмы и сериалы)
  { id: 'cinema_first', title: 'Первый сеанс', desc: 'Посмотреть 1 фильм или серию', category: 'cinema', rarity: 'bronze', icon: '🎬', target: 1 },
  { id: 'cinema_novice', title: 'Кинолюбитель', desc: 'Посмотреть 5 тайтлов', category: 'cinema', rarity: 'bronze', icon: '🍿', target: 5 },
  { id: 'cinema_veteran', title: 'Киноман', desc: 'Посмотреть 15 тайтлов', category: 'cinema', rarity: 'silver', icon: '🎟️', target: 15 },
  { id: 'cinema_master', title: 'Синефил со стажем', desc: 'Посмотреть 30 тайтлов', category: 'cinema', rarity: 'gold', icon: '📽️', target: 30 },
  { id: 'cinema_legend', title: 'Архивариус кинематографа', desc: 'Посмотреть 60 тайтлов', category: 'cinema', rarity: 'platinum', icon: '🏆', target: 60 },
  { id: 'cinema_god', title: 'Владыка киноэкрана', desc: 'Посмотреть 100 тайтлов', category: 'cinema', rarity: 'cyber', icon: '👑', target: 100 },
  { id: 'series_first_ep', title: 'Сериальный старт', desc: 'Посмотреть 1 серию любого сериала', category: 'cinema', rarity: 'bronze', icon: '📺', target: 1 },
  { id: 'series_binge_5', title: 'Сериальный марафон', desc: 'Посмотреть 5 серий сериалов', category: 'cinema', rarity: 'silver', icon: '🛋️', target: 5 },
  { id: 'series_binge_25', title: 'Сериаломан', desc: 'Посмотреть 25 серий сериалов', category: 'cinema', rarity: 'gold', icon: '🍿', target: 25 },
  { id: 'series_season_done', title: 'Завершённый сезон', desc: 'Полностью посмотреть сезон сериала', category: 'cinema', rarity: 'gold', icon: '🏁', target: 1 },
  { id: 'series_three_seasons', title: 'Повелитель сезонов', desc: 'Полностью посмотреть 3 сезона сериалов', category: 'cinema', rarity: 'platinum', icon: '👑', target: 3 },

  // 2. Отаку и аниме-культура
  { id: 'anime_first', title: 'Первый кохай', desc: 'Посмотреть 1 аниме', category: 'anime', rarity: 'bronze', icon: '⛩️', target: 1 },
  { id: 'anime_genin', title: 'Путь шиноби', desc: 'Посмотреть 5 аниме-релизов', category: 'anime', rarity: 'bronze', icon: '🍙', target: 5 },
  { id: 'anime_chunin', title: 'Опытный отаку', desc: 'Посмотреть 15 аниме-релизов', category: 'anime', rarity: 'silver', icon: '🌸', target: 15 },
  { id: 'anime_jonin', title: 'Мастер ниндзюцу', desc: 'Посмотреть 30 аниме-релизов', category: 'anime', rarity: 'gold', icon: '⚡', target: 30 },
  { id: 'anime_hokage', title: 'Легендарный хокаге', desc: 'Посмотреть 50 аниме-релизов', category: 'anime', rarity: 'platinum', icon: '🔥', target: 50 },
  { id: 'anime_kami', title: 'Аниме-божество', desc: 'Посмотреть 100 аниме-релизов', category: 'anime', rarity: 'cyber', icon: '✨', target: 100 },
  { id: 'anime_anilibria', title: 'Голос Анилибрии', desc: 'Посмотреть аниме в озвучке AniLibria', category: 'anime', rarity: 'bronze', icon: '🎙️', target: 1 },
  { id: 'anime_season_pass', title: 'Онгоинг-мастер', desc: 'Посмотреть 12 серий аниме', category: 'anime', rarity: 'silver', icon: '⚡', target: 12 },

  // 3. Жанровые эксперты
  { id: 'genre_scifi', title: 'В глубинах космоса', desc: 'Посмотреть фантастику или научпоп', category: 'genres', rarity: 'bronze', icon: '🚀', target: 1 },
  { id: 'genre_action', title: 'Адреналиновый шквал', desc: 'Посмотреть боевик или остросюжетный триллер', category: 'genres', rarity: 'bronze', icon: '💥', target: 1 },
  { id: 'genre_comedy', title: 'Искренний смех', desc: 'Посмотреть комедию или ситком', category: 'genres', rarity: 'bronze', icon: '😄', target: 1 },
  { id: 'genre_horror', title: 'Стальные нервы', desc: 'Посмотреть хоррор или фильм ужасов', category: 'genres', rarity: 'silver', icon: '👻', target: 1 },
  { id: 'genre_drama', title: 'Глубокие эмоции', desc: 'Посмотреть драматическую картину', category: 'genres', rarity: 'bronze', icon: '🎭', target: 1 },
  { id: 'genre_detective', title: 'Шерлок Холмс', desc: 'Посмотреть детектив или расследование', category: 'genres', rarity: 'silver', icon: '🔍', target: 1 },

  // 4. Хранитель времени
  { id: 'time_1h', title: 'Первый час в Шторме', desc: 'Провести 1 час за просмотром', category: 'time', rarity: 'bronze', icon: '⏱️', target: 1 },
  { id: 'time_5h', title: 'Погружение в поток', desc: 'Провести 5 часов за просмотром', category: 'time', rarity: 'bronze', icon: '⌛', target: 5 },
  { id: 'time_20h', title: 'Ночной марафонец', desc: 'Провести 20 часов за просмотром', category: 'time', rarity: 'silver', icon: '🌙', target: 20 },
  { id: 'time_50h', title: 'Неутомимый зритель', desc: 'Провести 50 часов за просмотром', category: 'time', rarity: 'gold', icon: '🌟', target: 50 },
  { id: 'time_100h', title: 'Повелитель хроноса', desc: 'Провести 100 часов за просмотром', category: 'time', rarity: 'platinum', icon: '🌌', target: 100 },
  { id: 'time_250h', title: 'Вечный житель кибервселенной', desc: 'Провести 250 часов за просмотром', category: 'time', rarity: 'cyber', icon: '🪐', target: 250 },
  { id: 'time_500h', title: 'Хранитель вечности', desc: 'Провести 500 часов за просмотром', category: 'time', rarity: 'cyber', icon: '⏳', target: 500 },

  // 5. Кинокритика и сообщество
  { id: 'review_first', title: 'Первое мнение', desc: 'Оставить свой первый отзыв', category: 'social', rarity: 'bronze', icon: '✍️', target: 1 },
  { id: 'review_3', title: 'Внимательный критик', desc: 'Оставить 3 рецензии', category: 'social', rarity: 'silver', icon: '📝', target: 3 },
  { id: 'review_10', title: 'Золотое перо Шторма', desc: 'Оставить 10 развернутых рецензий', category: 'social', rarity: 'gold', icon: '✒️', target: 10 },
  { id: 'review_liked', title: 'Голос народа', desc: 'Получить первый лайк на свой отзыв', category: 'social', rarity: 'bronze', icon: '👍', target: 1 },
  { id: 'review_popular', title: 'Признание зала', desc: 'Собрать 5 лайков на рецензиях', category: 'social', rarity: 'gold', icon: '💖', target: 5 },
  { id: 'review_rating', title: 'Строгий цензор', desc: 'Поставить 5 личных оценок релизам', category: 'social', rarity: 'silver', icon: '⭐', target: 5 },
  { id: 'room_host', title: 'Капитан кинозала', desc: 'Создать комнату совместного просмотра', category: 'social', rarity: 'silver', icon: '👥', target: 1 },
  { id: 'room_guest', title: 'Кино-компания', desc: 'Присоединиться к кинокомнате', category: 'social', rarity: 'bronze', icon: '🤝', target: 1 },
  { id: 'sync_master', title: 'Синхронизатор данных', desc: 'Синхронизировать или экспортировать библиотеку', category: 'social', rarity: 'silver', icon: '🔄', target: 1 },

  // 6. Коллекционер и архивариус
  { id: 'bookmark_first', title: 'Первая закладка', desc: 'Добавить релиз в закладки', category: 'collection', rarity: 'bronze', icon: '🔖', target: 1 },
  { id: 'bookmark_20', title: 'Личная фильмотека', desc: 'Собрать 20 релизов в закладках', category: 'collection', rarity: 'silver', icon: '📁', target: 20 },
  { id: 'bookmark_50', title: 'Великая коллекция', desc: 'Собрать 50 релизов в закладках', category: 'collection', rarity: 'gold', icon: '🏛️', target: 50 },
  { id: 'bookmark_100', title: 'Золотой фонд', desc: 'Собрать 100 релизов в закладках', category: 'collection', rarity: 'platinum', icon: '💎', target: 100 },
  { id: 'status_watching', title: 'В процессе', desc: 'Добавить 3 релиза в статус «Смотрю»', category: 'collection', rarity: 'bronze', icon: '👀', target: 3 },
  { id: 'status_completed', title: 'Досмотрено до конца', desc: 'Отметить 5 релизов статусом «Просмотрено»', category: 'collection', rarity: 'silver', icon: '✅', target: 5 },
  { id: 'status_planned', title: 'Большие планы', desc: 'Добавить 5 релизов в «Запланировано»', category: 'collection', rarity: 'bronze', icon: '📅', target: 5 },
  { id: 'list_first', title: 'Куратор списков', desc: 'Создать пользовательский список', category: 'collection', rarity: 'bronze', icon: '📋', target: 1 },
  { id: 'list_pro', title: 'Архитектор коллекций', desc: 'Создать 3 тематических списка', category: 'collection', rarity: 'gold', icon: '📚', target: 3 },

  // 7. Кибер-технологии и инновации
  { id: 'tech_4k', title: 'Ценитель 4K Ultra HD', desc: 'Запустить фильм или серию в качестве 4K Ultra HD', category: 'tech', rarity: 'bronze', icon: '💎', target: 1 },
  { id: 'tech_4k_ultra', title: 'Абсолютный ультра-четкий', desc: 'Посмотреть 5 релизов в качестве 4K Ultra HD', category: 'tech', rarity: 'gold', icon: '🔮', target: 5 },
  { id: 'tech_audio_pro', title: 'Аудиофил', desc: 'Включить профессиональный эквалайзер или объемный звук', category: 'tech', rarity: 'silver', icon: '🎧', target: 1 },
  { id: 'tech_video_pro', title: 'Мастер калибровки', desc: 'Настроить профессиональное видео (HDR, резкость или контраст)', category: 'tech', rarity: 'silver', icon: '🎛️', target: 1 },
  { id: 'tech_voiceover_fan', title: 'Голосовой гурман', desc: 'Переключить 3 разные студийные озвучки', category: 'tech', rarity: 'bronze', icon: '📻', target: 3 },
  { id: 'tech_xray', title: 'Рентгеновское зрение', desc: 'Изучить актерский состав через X-Ray', category: 'tech', rarity: 'bronze', icon: '👁️', target: 1 },
  { id: 'tech_torrent', title: 'P2P-пионер', desc: 'Запустить стриминг через WebTorrent', category: 'tech', rarity: 'silver', icon: '🧲', target: 1 },
  { id: 'tech_night', title: 'Ночной охотник', desc: 'Смотреть кино ночью между 02:00 и 05:00', category: 'tech', rarity: 'silver', icon: '🦉', target: 1 },
  { id: 'tech_chameleon', title: 'Хамелеон киберпространства', desc: 'Опробовать все 8 тем оформления', category: 'tech', rarity: 'gold', icon: '🎨', target: 8 },
  { id: 'tech_polyglot', title: 'Полиглот Шторма', desc: 'Переключить 3 языка интерфейса', category: 'tech', rarity: 'silver', icon: '🌐', target: 3 },
  { id: 'tech_voice', title: 'Кибер-голос', desc: 'Использовать голосового ассистента', category: 'tech', rarity: 'bronze', icon: '🎙️', target: 1 },
  { id: 'tech_gamepad', title: 'Штурман геймпада', desc: 'Использовать геймпад или ТВ-режим', category: 'tech', rarity: 'silver', icon: '🎮', target: 1 },
  { id: 'tech_subtitles', title: 'Свои титры', desc: 'Загрузить внешние субтитры или дорожку', category: 'tech', rarity: 'bronze', icon: '💬', target: 1 },
  { id: 'tech_ambilight', title: 'Неоновая аура', desc: 'Включить динамический Ambilight эффект', category: 'tech', rarity: 'bronze', icon: '🌈', target: 1 },
  { id: 'tech_skip', title: 'Мастер таймкодов', desc: 'Пропустить интро или титры по кнопке', category: 'tech', rarity: 'bronze', icon: '⏭️', target: 1 },
  { id: 'tech_pip', title: 'Картинка в картинке', desc: 'Воспроизвести видео в режиме PiP', category: 'tech', rarity: 'bronze', icon: '🖼️', target: 1 },
  { id: 'tech_pwa', title: 'Всегда со мной', desc: 'Установить веб-приложение на устройство', category: 'tech', rarity: 'gold', icon: '📲', target: 1 }
];

export function getUserAchievements(userId) {
  if (userId) {
    try {
      const uRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
      if (uRow && uRow.settings_json) {
        const sObj = JSON.parse(uRow.settings_json);
        const rawLocalAch = sObj?.kv_store?.storm_local_achievements;
        if (rawLocalAch) {
          const parsedLocal = typeof rawLocalAch === 'string' ? JSON.parse(rawLocalAch) : rawLocalAch;
          if (parsedLocal && typeof parsedLocal === 'object') {
            for (const [achId, val] of Object.entries(parsedLocal)) {
              if (val && (val.unlocked || (val.target > 0 && val.progress >= val.target))) {
                const meta = ACHIEVEMENTS_CATALOG.find(a => a.id === achId);
                if (meta) updateAchievementProgress(userId, achId, meta.target || 1, true);
              }
            }
          }
        }
      }
      autoSyncUserAchievements(userId);
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  const userRows = userId ? db.prepare('SELECT achievement_id, progress, target, unlocked, unlocked_at FROM user_achievements WHERE user_id = ?').all(userId) : [];
  const map = new Map();
  userRows.forEach(row => map.set(row.achievement_id, row));

  return ACHIEVEMENTS_CATALOG.map(ach => {
    const userAch = map.get(ach.id);
    const isUnl = userAch ? Boolean(userAch.unlocked || (ach.target > 0 && userAch.progress >= ach.target)) : false;
    return {
      ...ach,
      progress: isUnl ? ach.target : (userAch ? userAch.progress : 0),
      unlocked: isUnl,
      unlocked_at: userAch ? userAch.unlocked_at : null
    };
  });
}

export function updateAchievementProgress(userId, achievementId, amount = 1, isSet = false) {
  const achMeta = ACHIEVEMENTS_CATALOG.find(a => a.id === achievementId);
  if (!achMeta) return null;

  const target = achMeta.target;
  const existing = db.prepare('SELECT progress, unlocked FROM user_achievements WHERE user_id = ? AND achievement_id = ?').get(userId, achievementId);

  let newProgress = 0;
  if (existing) {
    if (existing.unlocked) return null; // Уже разблокировано
    newProgress = isSet ? amount : existing.progress + amount;
  } else {
    newProgress = amount;
  }

  const isUnlocked = newProgress >= target ? 1 : 0;
  const now = isUnlocked ? Date.now() : null;

  db.prepare(`
    INSERT INTO user_achievements (user_id, achievement_id, progress, target, unlocked, unlocked_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, achievement_id) DO UPDATE SET
      progress = excluded.progress,
      unlocked = excluded.unlocked,
      unlocked_at = excluded.unlocked_at
  `).run(userId, achievementId, Math.min(newProgress, target), target, isUnlocked, now);

  mariaSaveAchievement({
    user_id: userId,
    achievement_id: achievementId,
    progress: Math.min(newProgress, target),
    target,
    unlocked: isUnlocked,
    unlocked_at: now
  });

  if (isUnlocked && (!existing || !existing.unlocked)) {
    return {
      unlocked: true,
      achievement: {
        ...achMeta,
        progress: target,
        unlocked: true,
        unlocked_at: now
      }
    };
  }

  return {
    unlocked: false,
    progress: newProgress,
    target
  };
}

export function trackUserAction(userId, actionType, meta = {}) {
  if (!userId) return [];
  const unlockedAchievements = [];

  const tryUnlock = (achId, amount = 1, isSet = false) => {
    const res = updateAchievementProgress(userId, achId, amount, isSet);
    if (res && res.unlocked) {
      unlockedAchievements.push(res.achievement);
    }
  };

  switch (actionType) {
    case 'watch_complete':
      tryUnlock('cinema_first', 1);
      tryUnlock('cinema_novice', 1);
      tryUnlock('cinema_veteran', 1);
      tryUnlock('cinema_master', 1);
      tryUnlock('cinema_legend', 1);
      tryUnlock('cinema_god', 1);
      if (meta.is_anime) {
        tryUnlock('anime_first', 1);
        tryUnlock('anime_genin', 1);
        tryUnlock('anime_chunin', 1);
        tryUnlock('anime_jonin', 1);
        tryUnlock('anime_hokage', 1);
        tryUnlock('anime_kami', 1);
      }
      break;

    case 'watch_time':
      const hours = meta.total_hours || 1;
      tryUnlock('time_1h', hours, true);
      tryUnlock('time_5h', hours, true);
      tryUnlock('time_20h', hours, true);
      tryUnlock('time_50h', hours, true);
      tryUnlock('time_100h', hours, true);
      tryUnlock('time_250h', hours, true);
      tryUnlock('time_500h', hours, true);
      break;

    case 'watch_series_episode':
      tryUnlock('series_first_ep', 1);
      tryUnlock('series_binge_5', 1);
      tryUnlock('series_binge_25', 1);
      break;

    case 'complete_season':
      tryUnlock('series_season_done', 1);
      tryUnlock('series_three_seasons', 1);
      break;

    case 'watch_genre':
      const genre = (meta.genre || '').toLowerCase();
      if (genre.includes('фантастик') || genre.includes('космос') || genre.includes('науч')) tryUnlock('genre_scifi', 1);
      if (genre.includes('боевик') || genre.includes('триллер') || genre.includes('экшен')) tryUnlock('genre_action', 1);
      if (genre.includes('комед')) tryUnlock('genre_comedy', 1);
      if (genre.includes('ужас') || genre.includes('хоррор')) tryUnlock('genre_horror', 1);
      if (genre.includes('драм')) tryUnlock('genre_drama', 1);
      if (genre.includes('детектив') || genre.includes('криминал')) tryUnlock('genre_detective', 1);
      break;

    case 'write_review':
      tryUnlock('review_first', 1);
      tryUnlock('review_3', 1);
      tryUnlock('review_10', 1);
      break;

    case 'rate_media':
      tryUnlock('review_rating', 1);
      break;

    case 'receive_like':
      tryUnlock('review_liked', 1);
      tryUnlock('review_popular', 1);
      break;

    case 'room_host':
      tryUnlock('room_host', 1);
      break;

    case 'room_guest':
      tryUnlock('room_guest', 1);
      break;

    case 'sync_data':
      tryUnlock('sync_master', 1);
      break;

    case 'add_bookmark':
      const totalBookmarks = db.prepare('SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ?').get(userId).count;
      tryUnlock('bookmark_first', totalBookmarks, true);
      tryUnlock('bookmark_20', totalBookmarks, true);
      tryUnlock('bookmark_50', totalBookmarks, true);
      tryUnlock('bookmark_100', totalBookmarks, true);
      break;

    case 'update_status':
      const watchingCnt = db.prepare("SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ? AND status = 'watching'").get(userId)?.count || 0;
      if (watchingCnt > 0) tryUnlock('status_watching', watchingCnt, true);
      const completedCnt = db.prepare("SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ? AND status = 'completed'").get(userId)?.count || 0;
      if (completedCnt > 0) {
        tryUnlock('status_completed', completedCnt, true);
        tryUnlock('cinema_first', completedCnt, true);
        tryUnlock('cinema_novice', completedCnt, true);
        tryUnlock('cinema_veteran', completedCnt, true);
        tryUnlock('cinema_master', completedCnt, true);
        tryUnlock('cinema_legend', completedCnt, true);
        tryUnlock('cinema_god', completedCnt, true);
      }
      const plannedCnt = db.prepare("SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ? AND status = 'planned'").get(userId)?.count || 0;
      if (plannedCnt > 0) tryUnlock('status_planned', plannedCnt, true);
      break;

    case 'create_list':
      const totalLists = db.prepare('SELECT COUNT(*) AS count FROM custom_lists WHERE user_id = ?').get(userId).count;
      tryUnlock('list_first', totalLists, true);
      tryUnlock('list_pro', totalLists, true);
      break;

    case 'use_4k':
      tryUnlock('tech_4k', 1);
      tryUnlock('tech_4k_ultra', 1);
      break;

    case 'use_pro_audio':
      tryUnlock('tech_audio_pro', 1);
      break;

    case 'use_pro_video':
      tryUnlock('tech_video_pro', 1);
      break;

    case 'switch_voiceover':
      tryUnlock('tech_voiceover_fan', 1);
      break;

    case 'use_xray':
      tryUnlock('tech_xray', 1);
      break;

    case 'use_torrent':
      tryUnlock('tech_torrent', 1);
      break;

    case 'night_watch':
      tryUnlock('tech_night', 1);
      break;

    case 'switch_theme':
      if (meta.themes_count) {
        tryUnlock('tech_chameleon', meta.themes_count, true);
      }
      break;

    case 'switch_lang':
      if (meta.langs_count) {
        tryUnlock('tech_polyglot', meta.langs_count, true);
      }
      break;

    case 'use_voice':
      tryUnlock('tech_voice', 1);
      break;

    case 'use_gamepad':
      tryUnlock('tech_gamepad', 1);
      break;

    case 'use_subtitles':
      tryUnlock('tech_subtitles', 1);
      break;

    case 'use_ambilight':
      tryUnlock('tech_ambilight', 1);
      break;

    case 'use_skip':
      tryUnlock('tech_skip', 1);
      break;

    case 'use_pip':
      tryUnlock('tech_pip', 1);
      break;

    case 'install_pwa':
      tryUnlock('tech_pwa', 1);
      break;

    default:
      break;
  }

  return unlockedAchievements;
}

export function autoSyncUserAchievements(userId, clientState = {}) {
  if (!userId) return [];
  const unlockedAchievements = [];

  const tryUnlock = (achId, amount = 1, isSet = false) => {
    const res = updateAchievementProgress(userId, achId, amount, isSet);
    if (res && res.unlocked) {
      unlockedAchievements.push(res.achievement);
    }
  };

  // 1. Закладки и коллекции
  const totalBookmarks = db.prepare('SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ?').get(userId)?.count || 0;
  if (totalBookmarks > 0) {
    tryUnlock('bookmark_first', totalBookmarks, true);
    tryUnlock('bookmark_20', totalBookmarks, true);
    tryUnlock('bookmark_50', totalBookmarks, true);
    tryUnlock('bookmark_100', totalBookmarks, true);
  }

  // 2. Статусы
  const watchingCnt = db.prepare("SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ? AND status = 'watching'").get(userId)?.count || 0;
  if (watchingCnt > 0) tryUnlock('status_watching', watchingCnt, true);
  const completedCnt = db.prepare("SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ? AND status = 'completed'").get(userId)?.count || 0;
  if (completedCnt > 0) {
    tryUnlock('status_completed', completedCnt, true);
    tryUnlock('cinema_first', completedCnt, true);
    tryUnlock('cinema_novice', completedCnt, true);
    tryUnlock('cinema_veteran', completedCnt, true);
    tryUnlock('cinema_master', completedCnt, true);
    tryUnlock('cinema_legend', completedCnt, true);
    tryUnlock('cinema_god', completedCnt, true);
  }
  const plannedCnt = db.prepare("SELECT COUNT(*) AS count FROM bookmarks WHERE user_id = ? AND status = 'planned'").get(userId)?.count || 0;
  if (plannedCnt > 0) tryUnlock('status_planned', plannedCnt, true);

  // 3. Пользовательские списки
  const totalLists = db.prepare('SELECT COUNT(*) AS count FROM custom_lists WHERE user_id = ?').get(userId)?.count || 0;
  if (totalLists > 0) {
    tryUnlock('list_first', totalLists, true);
    tryUnlock('list_pro', totalLists, true);
  }

  // 4. Рецензии и лайки
  const totalReviews = db.prepare('SELECT COUNT(*) AS count FROM reviews WHERE user_id = ?').get(userId)?.count || 0;
  if (totalReviews > 0) {
    tryUnlock('review_first', totalReviews, true);
    tryUnlock('review_3', totalReviews, true);
    tryUnlock('review_10', totalReviews, true);
  }

  const reviewLikes = db.prepare(`
    SELECT COUNT(*) AS count FROM review_likes rl
    JOIN reviews r ON rl.review_id = r.id
    WHERE r.user_id = ? AND rl.is_like = 1
  `).get(userId)?.count || 0;
  if (reviewLikes > 0) {
    tryUnlock('review_liked', reviewLikes, true);
    tryUnlock('review_popular', reviewLikes, true);
  }

  // 5. Синхронизация из клиентского хранилища
  if (clientState.watched_episodes) {
    tryUnlock('series_first_ep', clientState.watched_episodes, true);
    tryUnlock('series_binge_5', clientState.watched_episodes, true);
    tryUnlock('series_binge_25', clientState.watched_episodes, true);
  }
  if (clientState.completed_seasons) {
    tryUnlock('series_season_done', clientState.completed_seasons, true);
    tryUnlock('series_three_seasons', clientState.completed_seasons, true);
  }
  if (clientState.total_watched_hours) {
    const hours = clientState.total_watched_hours;
    tryUnlock('time_1h', hours, true);
    tryUnlock('time_5h', hours, true);
    tryUnlock('time_20h', hours, true);
    tryUnlock('time_50h', hours, true);
    tryUnlock('time_100h', hours, true);
    tryUnlock('time_250h', hours, true);
    tryUnlock('time_500h', hours, true);
  }
  if (clientState.themes_count) {
    tryUnlock('tech_chameleon', clientState.themes_count, true);
  }
  if (clientState.langs_count) {
    tryUnlock('tech_polyglot', clientState.langs_count, true);
  }
  if (clientState.used_4k_count) {
    tryUnlock('tech_4k', clientState.used_4k_count, true);
    tryUnlock('tech_4k_ultra', clientState.used_4k_count, true);
  }
  if (clientState.used_pro_audio) {
    tryUnlock('tech_audio_pro', 1);
  }
  if (clientState.used_pro_video) {
    tryUnlock('tech_video_pro', 1);
  }
  if (clientState.voiceovers_count) {
    tryUnlock('tech_voiceover_fan', clientState.voiceovers_count, true);
  }
  if (clientState.used_xray) {
    tryUnlock('tech_xray', 1);
  }

  return unlockedAchievements;
}

export function claimAchievement(userId, achievementId) {
  if (!userId || !achievementId) return null;
  const achMeta = ACHIEVEMENTS_CATALOG.find(a => a.id === achievementId);
  if (!achMeta) return null;

  const existing = db.prepare('SELECT progress, target, unlocked FROM user_achievements WHERE user_id = ? AND achievement_id = ?').get(userId, achievementId);
  const target = achMeta.target;
  const now = Date.now();

  if (existing && existing.progress >= target) {
    db.prepare('UPDATE user_achievements SET unlocked = 1, unlocked_at = COALESCE(unlocked_at, ?) WHERE user_id = ? AND achievement_id = ?').run(now, userId, achievementId);
    mariaSaveAchievement({
      user_id: userId,
      achievement_id: achievementId,
      progress: target,
      target,
      unlocked: 1,
      unlocked_at: now
    });
    return {
      unlocked: true,
      achievement: {
        ...achMeta,
        progress: target,
        unlocked: true,
        unlocked_at: now
      }
    };
  }

  db.prepare(`
    INSERT INTO user_achievements (user_id, achievement_id, progress, target, unlocked, unlocked_at)
    VALUES (?, ?, ?, ?, 1, ?)
    ON CONFLICT(user_id, achievement_id) DO UPDATE SET
      progress = excluded.progress,
      unlocked = 1,
      unlocked_at = COALESCE(user_achievements.unlocked_at, excluded.unlocked_at)
  `).run(userId, achievementId, target, target, now);

  mariaSaveAchievement({
    user_id: userId,
    achievement_id: achievementId,
    progress: target,
    target,
    unlocked: 1,
    unlocked_at: now
  });

  return {
    unlocked: true,
    achievement: {
      ...achMeta,
      progress: target,
      unlocked: true,
      unlocked_at: now
    }
  };
}

// ==========================================
// 9. СИНХРОНИЗАЦИЯ И РЕЗЕРВНОЕ КОПИРОВАНИЕ ДАННЫХ
// ==========================================

export function exportUserData(userId) {
  const userRow = db.prepare('SELECT id, username, email, avatar, role, created_at, settings_json FROM users WHERE id = ?').get(userId);
  if (!userRow) throw new Error('Пользователь не найден');
  const user = formatPublicUser(userRow, { includeSanitizedJson: true });

  const bookmarks = db.prepare('SELECT * FROM bookmarks WHERE user_id = ?').all(userId);
  const customLists = db.prepare('SELECT * FROM custom_lists WHERE user_id = ?').all(userId);
  const customListItems = db.prepare(`
    SELECT cli.* FROM custom_list_items cli
    JOIN custom_lists cl ON cli.list_id = cl.id
    WHERE cl.user_id = ?
  `).all(userId);
  const history = db.prepare('SELECT * FROM watch_history WHERE user_id = ?').all(userId);
  const achievements = db.prepare('SELECT * FROM user_achievements WHERE user_id = ?').all(userId);
  const reviews = db.prepare('SELECT * FROM reviews WHERE user_id = ?').all(userId);

  trackUserAction(userId, 'sync_data');

  return {
    version: '1.2',
    exported_at: Date.now(),
    system: 'STORM MULTIMEDIA',
    user,
    bookmarks,
    custom_lists: customLists.map(list => ({
      ...list,
      items: customListItems.filter(item => item.list_id === list.id)
    })),
    history,
    achievements,
    reviews
  };
}

export function importUserData(userId, data) {
  if (!data || typeof data !== 'object') throw new Error('Некорректный формат данных резервной копии');

  let importedCount = 0;
  const now = Date.now();

  // Импорт закладок (с полной записью в SQLite + MariaDB)
  if (Array.isArray(data.bookmarks)) {
    data.bookmarks.forEach(b => {
      if (!b || !b.media_id) return;
      setBookmark(userId, {
        media_id: String(b.media_id),
        source: b.source || 'fanfilm4k',
        title: b.title || 'Без названия',
        original_title: b.original_title || '',
        poster_url: b.poster_url || '',
        media_type: b.media_type || 'movie',
        year: b.year || '',
        status: b.status || 'watching',
        is_favorite: b.is_favorite ? 1 : 0,
        episodes_watched: b.episodes_watched || 0,
        total_episodes: b.total_episodes || 0,
        progress_percent: b.progress_percent || 0.0,
        last_time_seconds: b.last_time_seconds || 0,
        watched_episodes_json: b.watched_episodes_json || '{}'
      });
      importedCount++;
    });
  }

  // Импорт кастомных списков (SQLite + MariaDB)
  if (Array.isArray(data.custom_lists)) {
    const listStmt = db.prepare(`
      INSERT INTO custom_lists (user_id, title, description, color, is_public, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const itemStmt = db.prepare(`
      INSERT INTO custom_list_items (list_id, media_id, source, title, poster_url, media_type, year, rating, added_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(list_id, media_id, source) DO NOTHING
    `);

    data.custom_lists.forEach(list => {
      if (!list || !list.title) return;
      const res = listStmt.run(userId, list.title, list.description || '', list.color || '#00d2ff', list.is_public ? 1 : 0, now);
      const newListId = Number(res.lastInsertRowid);
      mariaSaveCustomList({
        id: newListId,
        user_id: userId,
        title: list.title,
        description: list.description || '',
        color: list.color || '#00d2ff',
        is_public: list.is_public ? 1 : 0,
        created_at: now
      });
      if (Array.isArray(list.items)) {
        list.items.forEach(item => {
          const itemRes = itemStmt.run(newListId, String(item.media_id), item.source || 'fanfilm4k', item.title || '', item.poster_url || '', item.media_type || 'movie', item.year || '', item.rating || 0.0, now);
          mariaSaveCustomListItem({
            id: Number(itemRes.lastInsertRowid) || null,
            list_id: newListId,
            media_id: String(item.media_id),
            source: item.source || 'fanfilm4k',
            title: item.title || '',
            poster_url: item.poster_url || '',
            media_type: item.media_type || 'movie',
            year: item.year || '',
            rating: item.rating || 0.0,
            added_at: now
          });
        });
      }
    });
  }

  trackUserAction(userId, 'sync_data');
  return { success: true, imported_count: importedCount };
}

// Автоматическая фоновая очистка дубликатов в базе данных SQLite (с зеркалированием в MariaDB)
export function cleanupDuplicateDatabaseRecords() {
  try {
    // 1. Очистка дубликатов в таблице bookmarks (сохраняем строгий паритет SQLite <-> MariaDB)
    const allBookmarks = db.prepare(
      'SELECT id, user_id, media_id, source, title, original_title, updated_at, progress_percent FROM bookmarks ORDER BY updated_at DESC'
    ).all();
    const seenUserBookmarks = new Map();
    const duplicateBookmarkRows = [];
    const survivingIdsToResync = new Set();

    for (const b of allBookmarks) {
      const normKey = normalizeMediaKey(b.title, b.original_title);
      if (!normKey) continue;
      const key = `${b.user_id}:::${normKey}`;
      if (seenUserBookmarks.has(key)) {
        const kept = seenUserBookmarks.get(key);
        duplicateBookmarkRows.push(b);
        const keptClean = String(kept.media_id || '').replace(/^[a-z]+_/, '');
        const dupClean = String(b.media_id || '').replace(/^[a-z]+_/, '');
        if (keptClean && dupClean && keptClean === dupClean) {
          survivingIdsToResync.add(kept.id);
        }
      } else {
        seenUserBookmarks.set(key, b);
      }
    }

    const mariaSyncPromises = [];
    if (duplicateBookmarkRows.length > 0) {
      const dupIds = duplicateBookmarkRows.map(r => Number(r.id)).filter(n => Number.isFinite(n) && n > 0);
      if (dupIds.length > 0) {
        db.prepare(`DELETE FROM bookmarks WHERE id IN (${dupIds.join(',')})`).run();
      }
      for (const row of duplicateBookmarkRows) {
        const p = mariaDeleteBookmark(row.user_id, row.media_id, row.source);
        if (p && typeof p.then === 'function') mariaSyncPromises.push(p);
      }
      for (const keptId of survivingIdsToResync) {
        const fullKept = db.prepare('SELECT * FROM bookmarks WHERE id = ?').get(keptId);
        if (fullKept) {
          const p = mariaSaveBookmark(fullKept);
          if (p && typeof p.then === 'function') mariaSyncPromises.push(p);
        }
      }
    }

    // 2. Очистка дубликатов в таблице watch_history (с сохранением разных сезонов и серий)
    const allHistory = db.prepare('SELECT id, user_id, title, season, episode, updated_at, progress_percent FROM watch_history ORDER BY updated_at DESC').all();
    const seenUserHistory = new Map();
    const historyToDelete = [];

    for (const h of allHistory) {
      const seasonNum = Number(h.season) || 1;
      const episodeNum = Number(h.episode) || 1;
      const key = `${h.user_id}:::${normalizeMediaKey(h.title)}:::s${seasonNum}e${episodeNum}`;
      if (seenUserHistory.has(key)) {
        historyToDelete.push(h.id);
      } else {
        seenUserHistory.set(key, h.id);
      }
    }

    if (historyToDelete.length > 0) {
      db.prepare(`DELETE FROM watch_history WHERE id IN (${historyToDelete.join(',')})`).run();
    }
    return mariaSyncPromises.length > 0 ? Promise.allSettled(mariaSyncPromises) : Promise.resolve([]);
  } catch (err) {
    console.warn('[STORM DB] Примечание очистки дубликатов:', err.message);
    return Promise.resolve([]);
  }
}

// Запуск дедупликации при старте сервера
cleanupDuplicateDatabaseRecords();

export function isMockOrTestUserRecord(u) {
  if (!u) return false;
  const uname = normalizeIdentity(u.username);
  const email = normalizeIdentity(u.email);
  if (uname === 'reikatari') return false;
  if (
    uname === 'stormtester' ||
    email.endsWith('@storm-test.local') ||
    email.endsWith('@storm.test')
  ) {
    return true;
  }
  if (isTestRunner) {
    return uname.startsWith('e2e_') || uname.startsWith('storm_reg_test');
  }
  return false;
}

export function cleanupMockAndTestUsers() {
  try {
    const allUsers = db.prepare('SELECT id, username, email FROM users').all();
    const mockUsers = allUsers.filter(isMockOrTestUserRecord);
    for (const mu of mockUsers) {
      deleteUserAccountById(mu.id);
    }
    // Очищаем преднастроенные замоканные семейные профили (family / kids) у всех реальных пользователей
    const realUsers = db.prepare('SELECT id FROM users').all();
    for (const ru of realUsers) {
      try { getUserFamilyProfiles(ru.id); } catch (_) { /* storm-monolith handled */ void _; }
    }
    return mockUsers.length;
  } catch (err) {
    console.warn('[DB Cleanup] Ошибка удаления тестовых пользователей:', err.message);
    return 0;
  }
}

export function deleteUserAccountById(userId) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid <= 0) return false;
  const row = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(uid);
  if (row && String(row.username || '').toLowerCase() === 'reikatari') {
    throw new Error('Нельзя удалить аккаунт владельца ReiKatari');
  }
  purgeUserData(uid);
  invalidateTokenSessionCache(null, uid);
  try { db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid); } catch (_) { /* storm-monolith handled */ void _; }
  try { db.prepare('DELETE FROM users WHERE id = ?').run(uid); } catch (_) { /* storm-monolith handled */ void _; }
  try { mariaDeleteUserAccount(uid); } catch (_) { /* storm-monolith handled */ void _; }
  return true;
}

export const userLastActiveMap = new Map();
export const livePlaybackTracker = new Map();

export function recordUserActivity(userId) {
  if (!userId) return;
  userLastActiveMap.set(Number(userId), Date.now());
}

export function recordPlaybackHeartbeat(userId, data = {}, opts = {}) {
  if (!userId) return null;
  const now = Date.now();
  userLastActiveMap.set(Number(userId), now);

  const rawTitle = String(data.title || '').trim();
  if (!rawTitle) return null;

  const rawMediaType = String(data.media_type || '').toLowerCase();
  const isMovie = rawMediaType === 'movie' || rawMediaType === 'cartoon' || rawMediaType === 'anime-movie';
  const season = isMovie ? null : (parseInt(data.season, 10) || null);
  const episode = isMovie ? null : (parseInt(data.episode, 10) || null);

  const entry = {
    user_id: Number(userId),
    media_id: String(data.media_id || ''),
    source: String(data.source || 'player'),
    title: rawTitle,
    poster_url: String(data.poster_url || data.poster || ''),
    media_type: isMovie ? (rawMediaType || 'movie') : (rawMediaType || 'series'),
    season,
    episode,
    time_seconds: Math.max(0, Math.round(Number(data.time_seconds || 0))),
    real_watched_seconds: Math.max(0, Math.round(Number(data.real_watched_seconds || 0))),
    duration_seconds: Math.max(0, Math.round(Number(data.duration_seconds || 0))),
    progress_percent: Math.min(100, Math.max(0, Math.round(Number(data.progress_percent || 0)))),
    is_playing: data.is_playing !== false,
    updated_at: now
  };

  livePlaybackTracker.set(Number(userId), entry);

  // Автоматически сохраняем в watch_history при воспроизведении от 5 секунд
  if (!opts?.skipHistorySave && entry.title && (entry.real_watched_seconds >= 5 || entry.time_seconds >= 5)) {
    try {
      logWatchProgress(userId, {
        media_id: entry.media_id,
        source: entry.source,
        title: entry.title,
        poster_url: entry.poster_url,
        media_type: entry.media_type,
        season: entry.season || 1,
        episode: entry.episode || 1,
        time_seconds: entry.time_seconds,
        real_watched_seconds: entry.real_watched_seconds,
        duration_seconds: entry.duration_seconds
      }, { skipHeartbeat: true });
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  return entry;
}

export function clearPlaybackHeartbeat(userId) {
  if (!userId) return;
  const curr = livePlaybackTracker.get(Number(userId));
  if (curr) {
    curr.is_playing = false;
    curr.updated_at = Date.now();
  }
}

export function getAdminUsersOverview() {
  cleanupMockAndTestUsers();
  try {
    db.prepare("DELETE FROM media_cache WHERE cache_key LIKE 'shikimori_related_%' AND cache_key NOT LIKE 'shikimori_related_v4_%'").run();
  } catch (_) { /* storm-monolith handled */ void _; }

  const users = db.prepare('SELECT id, username, email, avatar, role, created_at, settings_json FROM users ORDER BY id ASC')
    .all()
    .filter(u => !isMockOrTestUserRecord(u));

  const historyStmt = db.prepare(`
    SELECT media_id, source, title, poster_url, media_type, season, episode, time_seconds, duration_seconds, progress_percent, updated_at
    FROM watch_history
    WHERE user_id = ?
    ORDER BY updated_at DESC
  `);

  const bookmarksStmt = db.prepare(`
    SELECT media_id, source, title, original_title, poster_url, media_type, status, progress_percent, updated_at
    FROM bookmarks
    WHERE user_id = ?
    ORDER BY updated_at DESC
  `);

  const customListsStmt = db.prepare('SELECT id, title, created_at FROM custom_lists WHERE user_id = ?');
  const nowMs = Date.now();
  const activeSessionsStmt = db.prepare(`
    SELECT token, user_id, expires_at, ip_address, user_agent, device_name, last_active_at, created_at
    FROM sessions
    WHERE user_id = ? AND expires_at > ?
    ORDER BY COALESCE(last_active_at, expires_at) DESC
  `);

  const statusBreakdown = {
    watching: 0,
    plan: 0,
    completed: 0,
    favorite: 0,
    hold: 0,
    dropped: 0,
    wont_watch: 0
  };

  const typeBreakdown = {
    anime: 0,
    movie: 0,
    series: 0,
    cartoon: 0
  };

  const titlePopMap = new Map();
  const activeSessionsList = [];
  let totalCustomLists = 0;
  let totalSecondsAllUsers = 0;

  const resultUsers = users.map(u => {
    const history = historyStmt.all(u.id);
    const bookmarks = bookmarksStmt.all(u.id);
    const customLists = customListsStmt.all(u.id);
    const userSessions = activeSessionsStmt.all(u.id, nowMs);
    totalCustomLists += customLists.length;

    let settingsObj = {};
    try { settingsObj = JSON.parse(u.settings_json || '{}'); } catch (_) { /* storm-monolith handled */ void _; }
    const sessionMetaMap = settingsObj.session_meta || {};

    for (const s of userSessions) {
      const meta = sessionMetaMap[s.token.slice(0, 16)] || {};
      const devName = s.device_name || meta.deviceName || (s.user_agent ? parseDeviceNameFromUserAgent(s.user_agent) : 'Web Browser (STORM Client)');
      const ipAddr = s.ip_address || meta.ipAddress || 'local-lan';
      const sessCreatedAt = Number(s.created_at || meta.createdAt || u.created_at || 0);
      const sessLastActive = Number(s.last_active_at || meta.lastActiveAt || sessCreatedAt || 0);

      activeSessionsList.push({
        token_prefix: s.token.slice(0, 12),
        user_id: u.id,
        username: u.username,
        avatar: u.avatar,
        role: u.role || 'user',
        device: devName,
        ip: ipAddr,
        created_at: sessCreatedAt,
        last_active_at: sessLastActive,
        expires_at: s.expires_at
      });
    }

    const userStatusCounts = { watching: 0, plan: 0, completed: 0, favorite: 0, hold: 0, dropped: 0, wont_watch: 0 };
    for (const b of bookmarks) {
      let st = String(b.status || 'plan').toLowerCase().trim();
      if (st === 'planned') st = 'plan';
      if (st === 'wontwatch') st = 'wont_watch';
      if (st in statusBreakdown) statusBreakdown[st]++;
      if (st in userStatusCounts) userStatusCounts[st]++;

      const mt = String(b.media_type || '').toLowerCase();
      const tLow = String(b.title || '').toLowerCase();
      if (mt.includes('anime') || b.source === 'shikimori' || b.source === 'anixart' || b.source === 'anilibria') {
        typeBreakdown.anime++;
      } else if (mt.includes('cartoon') || tLow.includes('мульт')) {
        typeBreakdown.cartoon++;
      } else if (mt.includes('series') || mt.includes('tv')) {
        typeBreakdown.series++;
      } else {
        typeBreakdown.movie++;
      }

      if (b.title) {
        const key = b.title.trim().toLowerCase();
        const prev = titlePopMap.get(key) || { title: b.title, poster_url: b.poster_url, media_type: b.media_type || 'movie', count: 0, statuses: [] };
        prev.count++;
        if (!prev.poster_url && b.poster_url) prev.poster_url = b.poster_url;
        titlePopMap.set(key, prev);
      }
    }

    for (const h of history) {
      if (h.title) {
        const key = h.title.trim().toLowerCase();
        const prev = titlePopMap.get(key) || { title: h.title, poster_url: h.poster_url, media_type: h.media_type || 'movie', count: 0, statuses: [] };
        prev.count++;
        if (!prev.poster_url && h.poster_url) prev.poster_url = h.poster_url;
        titlePopMap.set(key, prev);
      }
    }

    // Подсчет времени в эфире: суммируем текущую историю просмотров + завершенные релизы (для которых запись в watch_history удалена согласно правилу 9)
    const historySeconds = history.reduce((sum, h) => sum + Math.max(Number(h.time_seconds) || 0, Number(h.real_watched_seconds) || 0), 0);
    const completedBookmarks = bookmarks.filter(b => {
      const st = String(b.status || '').toLowerCase().trim();
      return st === 'completed' || st === 'watched';
    });
    const historyMediaKeys = new Set(history.map(h => `${h.media_id}_${h.source}`));
    const prunedCompleted = completedBookmarks.filter(b => !historyMediaKeys.has(`${b.media_id}_${b.source}`));
    const estimatedCompletedSeconds = prunedCompleted.length * 5400; // в среднем 1.5 часа на завершенный фильм/тайтл
    const kvObjAdmin = settingsObj.kv_store || {};
    const savedHoursAdmin = Math.max(Number(settingsObj.watchedHours) || 0, Number(kvObjAdmin.storm_watched_hours) || 0);

    const userTotalSeconds = Math.max(historySeconds + estimatedCompletedSeconds, Math.round(savedHoursAdmin * 3600));
    totalSecondsAllUsers += userTotalSeconds;
    const totalHours = Math.round((userTotalSeconds / 3600) * 10) / 10;
    const totalMinutes = Math.round(userTotalSeconds / 60);
    const totalViews = history.length + prunedCompleted.length;

    const latestItem = history.length > 0 ? history[0] : null;

    // Онлайн-телеметрия активного плеера
    const liveTelemetry = livePlaybackTracker.get(u.id);
    const hasLiveHeartbeat = Boolean(
      liveTelemetry &&
      liveTelemetry.title &&
      liveTelemetry.is_playing !== false &&
      (nowMs - liveTelemetry.updated_at < 90000)
    );

    let watchingNow = null;
    if (hasLiveHeartbeat) {
      const isMovie = liveTelemetry.media_type === 'movie' || liveTelemetry.media_type === 'cartoon' || liveTelemetry.media_type === 'anime-movie';
      watchingNow = {
        title: liveTelemetry.title,
        poster_url: liveTelemetry.poster_url,
        media_type: liveTelemetry.media_type || (isMovie ? 'movie' : 'series'),
        season: isMovie ? null : liveTelemetry.season,
        episode: isMovie ? null : liveTelemetry.episode,
        progress_percent: liveTelemetry.progress_percent,
        time_seconds: liveTelemetry.time_seconds,
        duration_seconds: liveTelemetry.duration_seconds,
        updated_at: liveTelemetry.updated_at,
        is_active: true,
        is_live: true
      };
    } else if (latestItem) {
      const isMovie = latestItem.media_type === 'movie' || latestItem.media_type === 'cartoon' || latestItem.media_type === 'anime-movie';
      watchingNow = {
        title: latestItem.title,
        poster_url: latestItem.poster_url,
        media_type: latestItem.media_type || (isMovie ? 'movie' : 'series'),
        season: isMovie ? null : latestItem.season,
        episode: isMovie ? null : latestItem.episode,
        progress_percent: latestItem.progress_percent,
        time_seconds: latestItem.time_seconds,
        duration_seconds: latestItem.duration_seconds,
        updated_at: latestItem.updated_at,
        is_active: Boolean(nowMs - latestItem.updated_at < 3600 * 1000 * 3),
        is_live: false
      };
    } else {
      // 1. Проверяем сохраненный прогресс воспроизведения из kv_store (storm_resume_state_*)
      let resumeStateItem = null;
      const kvStore = settingsObj.kv_store || {};
      let latestResumeTs = 0;
      for (const [k, v] of Object.entries(kvStore)) {
        if (k.startsWith('storm_resume_state_') && !k.startsWith('storm_resume_state_title_') && v) {
          try {
            const parsed = typeof v === 'string' ? JSON.parse(v) : v;
            const ts = Number(parsed.updated_at || 0);
            if (parsed.title && ts > latestResumeTs) {
              latestResumeTs = ts;
              resumeStateItem = parsed;
            }
          } catch (_) { /* storm-monolith handled */ void _; }
        }
      }

      if (resumeStateItem && (nowMs - latestResumeTs < 3600 * 1000 * 24 * 30)) {
        const isMovie = resumeStateItem.media_type === 'movie' || resumeStateItem.media_type === 'cartoon' || resumeStateItem.media_type === 'anime-movie';
        watchingNow = {
          title: resumeStateItem.title,
          poster_url: resumeStateItem.poster_url,
          media_type: resumeStateItem.media_type || (isMovie ? 'movie' : 'series'),
          season: isMovie ? null : resumeStateItem.season,
          episode: isMovie ? null : resumeStateItem.episode,
          progress_percent: resumeStateItem.progress_percent || 0,
          time_seconds: resumeStateItem.time_seconds || 0,
          duration_seconds: resumeStateItem.duration_seconds || 0,
          updated_at: latestResumeTs,
          is_active: Boolean(nowMs - latestResumeTs < 3600 * 1000 * 3),
          is_live: false
        };
      } else {
        // 2. Fallback на самый последний обновленный тайтл из закладок (ORDER BY updated_at DESC)
        const latestBookmark = bookmarks.length > 0 ? bookmarks[0] : null;
        if (latestBookmark) {
          const isMovie = latestBookmark.media_type === 'movie' || latestBookmark.media_type === 'cartoon' || latestBookmark.media_type === 'anime-movie';
          const isComp = latestBookmark.status === 'completed';
          watchingNow = {
            title: latestBookmark.title,
            poster_url: latestBookmark.poster_url,
            media_type: latestBookmark.media_type || (isMovie ? 'movie' : 'series'),
            season: null,
            episode: null,
            status: latestBookmark.status,
            status_label: isComp ? 'Просмотрено' : (latestBookmark.status === 'watching' ? 'Смотрю' : 'В планах'),
            progress_percent: isComp ? 100 : (Number(latestBookmark.progress_percent) || 0),
            time_seconds: 0,
            duration_seconds: 0,
            updated_at: latestBookmark.updated_at,
            is_active: false,
            is_live: false,
            is_bookmark_fallback: true
          };
        }
      }
    }

    const lastBookmarkAt = bookmarks.length > 0 ? (bookmarks[0].updated_at || 0) : 0;
    const lastHistoryAt = latestItem ? (latestItem.updated_at || 0) : 0;
    const sessionLastActive = userSessions.reduce((max, s) => {
      const act = Number(s.last_active_at || s.created_at || 0);
      return Math.max(max, act);
    }, 0);
    const inMemLastActive = userLastActiveMap.get(u.id) || 0;
    const liveTelemetryAt = liveTelemetry ? Number(liveTelemetry.updated_at || 0) : 0;

    const lastActiveAt = Math.max(
      Number(u.created_at) || 0,
      lastBookmarkAt,
      lastHistoryAt,
      sessionLastActive,
      inMemLastActive,
      liveTelemetryAt,
      Number(settingsObj._updated_at) || 0
    );

    const isLiveWatching = Boolean(watchingNow && watchingNow.is_live);
    const isRecentlyActive = Boolean(nowMs - lastActiveAt < 3 * 60 * 1000); // 3 мин
    const isOnline = isLiveWatching || isRecentlyActive;

    return {
      id: u.id,
      username: u.username,
      email: u.email,
      avatar: u.avatar,
      role: u.role || 'user',
      created_at: u.created_at,
      last_active_at: lastActiveAt,
      is_online: isOnline,
      is_live_watching: isLiveWatching,
      active_sessions_count: userSessions.length,
      custom_lists_count: customLists.length,
      status_counts: userStatusCounts,
      watching_now: watchingNow,
      history_count: history.length,
      total_views: totalViews,
      history: history.slice(0, 50),
      bookmarks_count: bookmarks.length,
      bookmarks: bookmarks.slice(0, 200),
      total_hours: totalHours,
      total_minutes: totalMinutes
    };
  });

  const totalUsers = resultUsers.length;
  const activeNowCount = resultUsers.filter(u => u.watching_now && u.watching_now.is_active).length;
  const totalBookmarksCount = resultUsers.reduce((sum, u) => sum + u.bookmarks_count, 0);
  const totalHistoryCount = resultUsers.reduce((sum, u) => sum + u.history_count, 0);
  const totalViewsAllUsers = resultUsers.reduce((sum, u) => sum + (u.total_views || u.history_count), 0);
  const topTitles = Array.from(titlePopMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    summary: {
      total_users: totalUsers,
      active_now: activeNowCount,
      active_sessions: activeSessionsList.length,
      total_bookmarks: totalBookmarksCount,
      total_custom_lists: totalCustomLists,
      total_history_views: totalViewsAllUsers,
      total_watch_hours: Math.round((totalSecondsAllUsers / 3600) * 10) / 10,
      total_watch_minutes: Math.round(totalSecondsAllUsers / 60),
      status_breakdown: statusBreakdown,
      type_breakdown: typeBreakdown,
      top_titles: topTitles
    },
    active_sessions_list: activeSessionsList,
    users: resultUsers
  };
}


export function purgeUserData(userId) {
  if (!userId) return false;
  try {
    db.prepare('DELETE FROM bookmarks WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM watch_history WHERE user_id = ?').run(userId);
    const userLists = db.prepare('SELECT id FROM custom_lists WHERE user_id = ?').all(userId);
    if (userLists && userLists.length > 0) {
      const listIds = userLists.map(l => l.id);
      db.prepare(`DELETE FROM custom_list_items WHERE list_id IN (${listIds.join(',')})`).run();
    }
    db.prepare('DELETE FROM custom_lists WHERE user_id = ?').run(userId);
    mariaPurgeUserData(userId);
    return true;
  } catch (err) {
    console.error('Ошибка очистки данных пользователя:', err);
    return false;
  }
}





// Однократная миграция безопасности: сброс ранее утёкших авто-сессий и исправление типа «Уличный боец»
try {
  db.exec(`
    UPDATE watch_history SET media_type = 'movie', season = 1, episode = 1
    WHERE LOWER(title) LIKE '%уличный боец%' OR LOWER(title) LIKE '%street fighter%';
    UPDATE bookmarks SET media_type = 'movie', total_episodes = 1
    WHERE LOWER(title) LIKE '%уличный боец%' OR LOWER(title) LIKE '%street fighter%';
  `);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  const secMig = db.prepare("SELECT data_json FROM media_cache WHERE source = 'system' AND cache_key = 'security_session_purge_v4'").get();
  if (!secMig) {
    db.exec('DELETE FROM sessions;');
    db.exec("DELETE FROM watch_history WHERE user_id = 2 AND title IN ('Посвященный', 'Пасть', 'Её личный ад', 'Меченая', 'Мортал Комбат', 'Одинокий рейнджер', 'Крикуны');");
    db.prepare("INSERT OR REPLACE INTO media_cache (source, cache_key, data_json, expires_at) VALUES ('system', 'security_session_purge_v4', ?, ?)").run(
      JSON.stringify({ purgedAt: Date.now() }),
      Date.now() + 86400000 * 3650
    );
    console.log('[Security SQLite] Все ранее выданные сессии отозваны, чужие записи истории очищены.');
  }
} catch (e) {
  console.warn('[Security Migration Warning]:', e.message);
}


// ============================================================================
// STORM MULTIMEDIA 1.2.0 - РАСШИРЕННЫЕ ФУНКЦИИ БЕЗОПАСНОСТИ, ПРОФИЛЕЙ И БД
// ============================================================================

// 1. Монитор активных сессий и управление подключёнными устройствами (с троттлингом <= 1 раз в 60 сек - P1-1005)
const sessionLastTouchMap = new Map();

export function touchSessionActivity(token, meta = {}) {
  if (!token) return;
  try {
    const now = Date.now();
    const prevTouch = sessionLastTouchMap.get(token) || 0;
    if (now - prevTouch < 60000) return;
    sessionLastTouchMap.set(token, now);
    if (sessionLastTouchMap.size > 5000) {
      for (const [k, ts] of sessionLastTouchMap.entries()) {
        if (now - ts > 600000) sessionLastTouchMap.delete(k);
      }
    }
    const ip = meta.ip ? String(meta.ip).slice(0, 64) : null;
    const ua = meta.userAgent ? String(meta.userAgent).slice(0, 512) : null;
    const dev = meta.deviceName || (ua ? parseDeviceNameFromUserAgent(ua) : null);
    db.prepare(`
      UPDATE sessions SET
        last_active_at = ?,
        ip_address = COALESCE(?, ip_address),
        user_agent = COALESCE(?, user_agent),
        device_name = COALESCE(?, device_name)
      WHERE token = ?
    `).run(now, ip, ua, dev, token);
    mariaTouchSessionActivity(token, now, ip, ua, dev);
  } catch (_) { /* storm-monolith handled */ void _; }
}

export function getUserActiveSessions(userId, currentToken = '') {
  if (!userId) return [];
  const now = Date.now();
  const rows = db.prepare(`
    SELECT token, user_id, expires_at, ip_address, user_agent, device_name, last_active_at, created_at
    FROM sessions
    WHERE user_id = ? AND expires_at > ?
    ORDER BY COALESCE(last_active_at, expires_at) DESC
  `).all(userId, now);

  return rows.map(r => ({
    session_id: String(r.token).slice(0, 12),
    token_prefix: String(r.token).slice(0, 12),
    is_current: Boolean(currentToken && r.token === currentToken),
    device_name: r.device_name || parseDeviceNameFromUserAgent(r.user_agent || ''),
    ip_address: r.ip_address || '127.0.0.1',
    user_agent: r.user_agent || '',
    last_active_at: r.last_active_at || (r.expires_at - 30 * 86400 * 1000),
    created_at: r.created_at || (r.expires_at - 30 * 86400 * 1000),
    expires_at: r.expires_at
  }));
}

export function revokeUserSessionByPrefix(userId, sessionPrefix) {
  if (!userId || !sessionPrefix) return false;
  const cleanPrefix = String(sessionPrefix).trim();
  if (cleanPrefix.length < 6) return false;
  const rows = db.prepare('SELECT token FROM sessions WHERE user_id = ?').all(userId);
  for (const r of rows) {
    if (String(r.token).startsWith(cleanPrefix)) {
      invalidateTokenSessionCache(r.token);
      db.prepare('DELETE FROM sessions WHERE token = ? AND user_id = ?').run(r.token, userId);
      mariaDeleteSession(r.token);
      return true;
    }
  }
  return false;
}

// 2. Двухфакторная аутентификация (2FA / TOTP) для администраторов и пользователей
export function getUserTotpConfig(userId) {
  const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
  if (!row) return { enabled: false, secret: null, backupCodes: [] };
  const s = JSON.parse(row.settings_json || '{}');
  return {
    enabled: Boolean(s.totp_enabled && s.totp_secret),
    secret: s.totp_secret || null,
    backupCodes: Array.isArray(s.totp_backup_codes) ? s.totp_backup_codes : []
  };
}

export function saveUserTotpConfig(userId, { secret, enabled, backupCodes }) {
  const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
  if (!row) return false;
  const s = JSON.parse(row.settings_json || '{}');
  if (secret !== undefined) s.totp_secret = secret;
  if (enabled !== undefined) s.totp_enabled = Boolean(enabled);
  if (backupCodes !== undefined) {
    if (Array.isArray(backupCodes) && backupCodes.length > 0) {
      const { saltHex, hashed } = hashCodesListWithSalt(backupCodes, s.totp_backup_salt);
      s.totp_backup_salt = saltHex;
      s.totp_backup_codes = hashed;
    } else {
      s.totp_backup_codes = [];
      delete s.totp_backup_salt;
    }
  }
  writeUserSettingsInternal(userId, s);
  return true;
}

export function consumeTwoFactorBackupCode(userId, rawCode) {
  const norm = normalizeRecoveryCode(rawCode);
  if (!userId || !norm) return false;
  const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(Number(userId));
  if (!row) return false;
  const s = JSON.parse(row.settings_json || '{}');
  if (!Array.isArray(s.totp_backup_codes) || s.totp_backup_codes.length === 0) return false;
  const idx = s.totp_backup_codes.findIndex(entry => verifySingleRecoveryCodeEntry(norm, entry));
  if (idx === -1) return false;
  s.totp_backup_codes.splice(idx, 1);
  writeUserSettingsInternal(Number(userId), s);
  return true;
}

// 3. Детский безопасный режим и PIN-защита семейных профилей
export function setFamilyProfilePin(userId, profileId, pinCode, ageRating = undefined, kidsSafeMode = undefined) {
  const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
  if (!row) throw new Error('Пользователь не найден');
  const s = JSON.parse(row.settings_json || '{}');
  const profiles = Array.isArray(s.familyProfiles) ? s.familyProfiles : [];
  const target = profiles.find(p => String(p.id) === String(profileId));
  if (!target) throw new Error('Семейный профиль не найден');
  delete target.pin;
  if (!pinCode) {
    delete target.pin_hash;
    target.has_pin = false;
    target.hasPin = false;
  } else {
    const cleanPin = String(pinCode).trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      throw new Error('PIN-код должен состоять ровно из 4 цифр');
    }
    target.pin_hash = hashPassword(cleanPin);
    target.has_pin = true;
    target.hasPin = true;
  }
  if (ageRating !== undefined && ageRating !== null && ageRating !== '') {
    target.ageRating = String(ageRating).slice(0, 16);
  }
  if (kidsSafeMode !== undefined) {
    target.isKid = Boolean(kidsSafeMode);
  }
  s.familyProfiles = profiles;
  writeUserSettingsInternal(userId, s);
  return sanitizePublicUserSettings({ familyProfiles: profiles }).familyProfiles;
}

export function verifyFamilyProfilePin(userId, profileId, pinCode) {
  const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(userId);
  if (!row) return { valid: false, profile: null };
  const s = JSON.parse(row.settings_json || '{}');
  const profiles = Array.isArray(s.familyProfiles) ? s.familyProfiles : [];
  const target = profiles.find(p => String(p.id) === String(profileId));
  if (!target) return { valid: false, profile: null };
  const sanitizedProfile = sanitizePublicUserSettings({ familyProfiles: [target] }).familyProfiles[0];
  if (!target.pin_hash && !target.pin) {
    return { valid: true, profile: sanitizedProfile };
  }
  const cleanPin = String(pinCode || '').trim();
  const isValid = target.pin_hash
    ? verifyPassword(cleanPin, target.pin_hash)
    : (cleanPin === String(target.pin || '').trim());
  return { valid: Boolean(isValid), profile: isValid ? sanitizedProfile : null };
}

// 4. Батчинг сохранения прогресса просмотра (сброс в MariaDB раз в 5 сек)
const watchProgressBatchBuffer = new Map();

export function flushWatchProgressBatch() {
  if (watchProgressBatchBuffer.size === 0) return 0;
  const batch = Array.from(watchProgressBatchBuffer.values());
  watchProgressBatchBuffer.clear();
  try {
    mariaSaveWatchHistoryBatch(batch);
  } catch (_) { /* storm-monolith handled */ void _; }
  return batch.length;
}

setInterval(() => {
  flushWatchProgressBatch();
}, 5000).unref();

export function logWatchProgressBatch(userId, items = []) {
  if (!userId || !Array.isArray(items)) return [];
  const results = [];
  for (const item of items) {
    if (!item || !item.media_id) continue;
    results.push(logWatchProgress(userId, item));
  }
  return results;
}

// 5. Бесшовная эстафета воспроизведения между устройствами (Device Handoff)
export function getLatestHandoffState(userId, excludeDeviceName = '') {
  if (!userId) return null;
  const cw = getContinueWatching(userId, 5);
  const row = cw.find(r => !excludeDeviceName || !r.device_name || r.device_name !== excludeDeviceName) || cw[0];
  if (!row) return null;
  return {
    media_id: row.media_id,
    source: row.source,
    title: row.title,
    poster_url: row.poster_url || '',
    media_type: row.media_type || 'movie',
    year: row.year || '',
    season: row.season || 1,
    season_number: row.season || 1,
    episode: row.episode || 1,
    episode_number: row.episode || 1,
    time_seconds: row.time_seconds || 0,
    progress_seconds: row.time_seconds || 0,
    duration_seconds: row.duration_seconds || 0,
    progress_percent: row.progress_percent || 0,
    device_name: row.device_name || 'Smart TV',
    updated_at: row.updated_at
  };
}

// 6. Публичные ссылки пользовательских коллекций (/list/:uuid) и Drag-and-Drop сортировка
export function ensureCustomListShareUuid(listId, userId) {
  const list = db.prepare('SELECT * FROM custom_lists WHERE id = ? AND user_id = ?').get(listId, userId);
  if (!list) return null;
  let uuid = list.share_uuid;
  if (!uuid) {
    uuid = crypto.randomUUID();
    db.prepare('UPDATE custom_lists SET share_uuid = ?, is_public = 1 WHERE id = ? AND user_id = ?').run(uuid, listId, userId);
  } else if (!list.is_public) {
    db.prepare('UPDATE custom_lists SET is_public = 1 WHERE id = ? AND user_id = ?').run(listId, userId);
  }
  const updated = db.prepare('SELECT * FROM custom_lists WHERE id = ? AND user_id = ?').get(listId, userId);
  if (updated) mariaSaveCustomList(updated);
  return uuid;
}

export function getCustomListByShareUuid(shareUuid) {
  if (!shareUuid) return null;
  const list = db.prepare('SELECT l.*, u.username as author_name, u.avatar as author_avatar FROM custom_lists l LEFT JOIN users u ON l.user_id = u.id WHERE l.share_uuid = ? OR (CAST(l.id AS TEXT) = ? AND l.is_public = 1)').get(String(shareUuid), String(shareUuid));
  if (!list) return null;
  const items = db.prepare('SELECT * FROM custom_list_items WHERE list_id = ? ORDER BY sort_order ASC, added_at DESC').all(list.id);
  return { ...list, items };
}

export function reorderCustomListItems(listId, userId, orderedMediaIds = []) {
  const list = db.prepare('SELECT id FROM custom_lists WHERE id = ? AND user_id = ?').get(listId, userId);
  if (!list) return false;
  if (!Array.isArray(orderedMediaIds)) return false;
  const stmtById = db.prepare('UPDATE custom_list_items SET sort_order = ? WHERE list_id = ? AND media_id = ?');
  const stmtByIdSrc = db.prepare('UPDATE custom_list_items SET sort_order = ? WHERE list_id = ? AND media_id = ? AND source = ?');
  orderedMediaIds.forEach((entry, index) => {
    const order = index + 1;
    if (entry && typeof entry === 'object') {
      const mId = String(entry.media_id || entry.id || '').trim();
      const src = String(entry.source || '').trim();
      if (!mId) return;
      if (src) {
        stmtByIdSrc.run(order, listId, mId, src);
      } else {
        stmtById.run(order, listId, mId);
      }
      return;
    }
    const raw = String(entry || '').trim();
    if (!raw) return;
    const res = stmtById.run(order, listId, raw);
    if (!res || !res.changes) {
      const sepIdx = raw.indexOf('::');
      if (sepIdx > 0) {
        const partA = raw.slice(0, sepIdx);
        const partB = raw.slice(sepIdx + 2);
        const r1 = stmtByIdSrc.run(order, listId, partA, partB);
        if (!r1 || !r1.changes) stmtByIdSrc.run(order, listId, partB, partA);
      }
    }
  });
  try {
    const updatedItems = db.prepare('SELECT * FROM custom_list_items WHERE list_id = ? ORDER BY sort_order ASC, added_at DESC').all(listId);
    for (const item of updatedItems) {
      mariaSaveCustomListItem(item);
    }
  } catch (_) { /* storm-monolith handled */ void _; }
  return true;
}

// 7. Уведомления о цифровых релизах и новых сериях (Release Subscriptions)
export function getReleaseSubscriptions(userId) {
  if (!userId) return [];
  return db.prepare('SELECT * FROM release_subscriptions WHERE user_id = ? ORDER BY created_at DESC').all(userId);
}

export function toggleReleaseSubscription(userId, data = {}) {
  if (!userId || !data.media_id) throw new Error('Не указан идентификатор релиза');
  const mediaId = String(data.media_id);
  const source = String(data.source || 'tmdb');
  const existing = db.prepare('SELECT * FROM release_subscriptions WHERE user_id = ? AND media_id = ? AND source = ?').get(userId, mediaId, source);

  if (existing && data.action !== 'subscribe') {
    db.prepare('DELETE FROM release_subscriptions WHERE id = ? AND user_id = ?').run(existing.id, userId);
    mariaDeleteReleaseSubscription(userId, mediaId, source);
    return { subscribed: false, media_id: mediaId, source };
  }

  const now = Date.now();
  const sub = {
    user_id: userId,
    media_id: mediaId,
    source,
    title: String(data.title || 'Релиз').trim(),
    poster_url: data.poster_url || data.poster || '',
    media_type: data.media_type || 'movie',
    notify_web: data.notify_web !== false ? 1 : 0,
    notify_telegram: data.notify_telegram !== false ? 1 : 0,
    telegram_chat_id: data.telegram_chat_id || null,
    last_notified_state: 'pending',
    notification_message: null,
    created_at: now,
    updated_at: now
  };

  db.prepare(`
    INSERT INTO release_subscriptions (
      user_id, media_id, source, title, poster_url, media_type,
      notify_web, notify_telegram, telegram_chat_id, last_notified_state, notification_message, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, media_id, source) DO UPDATE SET
      title = excluded.title,
      poster_url = excluded.poster_url,
      notify_web = excluded.notify_web,
      notify_telegram = excluded.notify_telegram,
      telegram_chat_id = COALESCE(excluded.telegram_chat_id, release_subscriptions.telegram_chat_id),
      updated_at = excluded.updated_at
  `).run(
    sub.user_id, sub.media_id, sub.source, sub.title, sub.poster_url, sub.media_type,
    sub.notify_web, sub.notify_telegram, sub.telegram_chat_id, sub.last_notified_state,
    sub.notification_message, sub.created_at, sub.updated_at
  );
  mariaSaveReleaseSubscription(sub);
  return { subscribed: true, subscription: sub };
}

export function getAllActiveReleaseSubscriptions() {
  try {
    return db.prepare("SELECT * FROM release_subscriptions WHERE last_notified_state != 'released'").all();
  } catch {
    return [];
  }
}

export function markReleaseSubscriptionNotified(subId, state = 'released', message = '') {
  try {
    const now = Date.now();
    db.prepare('UPDATE release_subscriptions SET last_notified_state = ?, notification_message = ?, updated_at = ? WHERE id = ?').run(state, message, now, subId);
    const updated = db.prepare('SELECT * FROM release_subscriptions WHERE id = ?').get(subId);
    if (updated) mariaSaveReleaseSubscription(updated);
  } catch (_) { /* storm-monolith handled */ void _; }
}

// 8. Векторный гибридный рекомендательный движок (Cosine Affinity Scoring)
export function getVectorRecommendationsForUser(userId, candidateItems = [], limit = 20) {
  if (typeof candidateItems === 'number') {
    limit = candidateItems;
    candidateItems = [];
  }
  if (!Array.isArray(candidateItems) || candidateItems.length === 0) {
    try {
      const fb = queryCatalogItems({ limit: Math.min(200, Math.max(40, Number(limit) * 6 || 120)) });
      candidateItems = Array.isArray(fb?.items) ? fb.items : [];
    } catch (_vecErr) {
      void _vecErr;
      candidateItems = [];
    }
  }
  if (!Array.isArray(candidateItems) || candidateItems.length === 0) return [];
  const bookmarks = userId ? db.prepare('SELECT * FROM bookmarks WHERE user_id = ?').all(userId) : [];
  const history = userId ? db.prepare('SELECT * FROM watch_history WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100').all(userId) : [];
  const reviews = userId ? db.prepare('SELECT * FROM reviews WHERE user_id = ?').all(userId) : [];

  const watchedKeys = new Set();
  const genreWeights = new Map();
  const typeWeights = new Map();
  const decadeWeights = new Map();
  let anchorTitle = '';

  for (const b of bookmarks) {
    const key = normalizeMediaKey(b.title, b.original_title);
    if (key && ['completed', 'dropped', 'wont_watch'].includes(b.status)) {
      watchedKeys.add(key);
    }
    const w = b.status === 'favorite' || b.is_favorite ? 3.0 : (b.status === 'completed' ? 2.2 : (b.status === 'watching' ? 1.8 : 0.5));
    if (w >= 2.0 && !anchorTitle && b.title) anchorTitle = b.title;
    if (b.media_type) typeWeights.set(b.media_type, (typeWeights.get(b.media_type) || 0) + w);
    if (b.year) {
      const dec = String(b.year).slice(0, 3) + '0';
      decadeWeights.set(dec, (decadeWeights.get(dec) || 0) + w * 0.5);
    }
    const gList = resolveCanonicalGenres(b.title, b.media_type, '', null) || [];
    for (const g of gList) {
      genreWeights.set(g.toLowerCase(), (genreWeights.get(g.toLowerCase()) || 0) + w);
    }
  }

  for (const h of history) {
    const key = normalizeMediaKey(h.title);
    if (key && h.progress_percent >= 85) watchedKeys.add(key);
    const w = Math.max(0.5, (Number(h.progress_percent) || 20) / 50);
    if (!anchorTitle && h.title) anchorTitle = h.title;
    if (h.media_type) typeWeights.set(h.media_type, (typeWeights.get(h.media_type) || 0) + w);
    const gList = resolveCanonicalGenres(h.title, h.media_type, '', null) || [];
    for (const g of gList) {
      genreWeights.set(g.toLowerCase(), (genreWeights.get(g.toLowerCase()) || 0) + w);
    }
  }

  for (const r of reviews) {
    if (r.rating >= 8 && r.title && !anchorTitle) anchorTitle = r.title;
  }

  const scored = [];
  for (const item of candidateItems) {
    if (!item || !item.title) continue;
    const key = normalizeMediaKey(item.title, item.original_title);
    if (key && watchedKeys.has(key)) continue;

    let score = (parseFloat(item.rating) || 7.0) * 1.2;
    const itemGenres = Array.isArray(item.genres)
      ? item.genres
      : (typeof item.genre === 'string' ? item.genre.split(',').map(s => s.trim()) : []);

    let matchedGenreCount = 0;
    for (const g of itemGenres) {
      const gw = genreWeights.get(String(g).toLowerCase());
      if (gw) {
        score += gw * 2.5;
        matchedGenreCount++;
      }
    }

    const mType = item.media_type || item.type || 'movie';
    if (typeWeights.has(mType)) {
      score += Math.min(8, typeWeights.get(mType) * 0.6);
    }

    if (item.year) {
      const dec = String(item.year).slice(0, 3) + '0';
      if (decadeWeights.has(dec)) score += Math.min(4, decadeWeights.get(dec));
    }

    if (item.is4K && !item.is_upcoming) score += 2.0;

    const matchPercent = Math.min(99, Math.max(68, Math.round(72 + Math.min(27, score * 0.8))));
    scored.push({
      ...item,
      vector_score: Math.round(score * 100) / 100,
      match_percent: matchPercent,
      because_watched: anchorTitle || null,
      matched_genres_count: matchedGenreCount
    });
  }

  scored.sort((a, b) => b.vector_score - a.vector_score);
  return scored.slice(0, limit);
}


// =========================================================================
// 4. БЫСТРОЕ ПЕРЕКЛЮЧЕНИЕ АККАУНТОВ (ACCOUNT SWITCHER) И ВОССТАНОВЛЕНИЕ ПАРОЛЯ
// =========================================================================
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateFormattedRecoveryCodes(count = 8) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let p1 = '';
    let p2 = '';
    for (let j = 0; j < 4; j++) {
      p1 += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
      p2 += RECOVERY_ALPHABET[bytes[j + 4] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${p1}-${p2}`);
  }
  return codes;
}

export function getSavedAccountsByTokens(candidateTokens = [], currentUserId = null) {
  const rawTokens = Array.isArray(candidateTokens) ? candidateTokens : [];
  const expandedTokens = new Set();
  for (const t of rawTokens) {
    const clean = String(t || '').trim();
    if (clean && clean.length >= 16) expandedTokens.add(clean);
  }

  // Используем строго локальные токены текущего браузера без кросс-девайс слияния через БД
  const validPairs = []; // { user, token }
  const seenUserIds = new Set();

  for (const tok of expandedTokens) {
    const u = getUserByToken(tok);
    if (u && u.id && !seenUserIds.has(Number(u.id))) {
      seenUserIds.add(Number(u.id));
      validPairs.push({ user: u, token: tok });
    }
  }

  const validTokens = validPairs.map(p => p.token).slice(0, 8);

  const accounts = validPairs.map(({ user }) => ({
    id: user.id,
    username: user.username,
    email: user.email,
    avatar: user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user.username)}`,
    role: user.role || 'user',
    created_at: user.created_at,
    isCurrent: currentUserId ? Number(user.id) === Number(currentUserId) : false
  }));

  return { accounts, validTokens, validPairs };
}

export function removeAccountFromDeviceVault(targetUserId, candidateTokens = []) {
  const { validPairs } = getSavedAccountsByTokens(candidateTokens, null);
  const remainingPairs = validPairs.filter(p => Number(p.user.id) !== Number(targetUserId));
  const removedPairs = validPairs.filter(p => Number(p.user.id) === Number(targetUserId));
  const remainingTokens = remainingPairs.map(p => p.token);

  for (const { user } of validPairs) {
    try {
      const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(user.id);
      const s = JSON.parse(row?.settings_json || '{}');
      s.device_vault_tokens = Number(user.id) === Number(targetUserId) ? [] : remainingTokens;
      writeUserSettingsInternal(user.id, s);
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  for (const { token } of removedPairs) {
    try { logoutUser(token); } catch (_) { /* storm-monolith handled */ void _; }
  }

  return remainingTokens;
}

export function ensureUserRecoveryConfig(userId) {
  const row = db.prepare('SELECT id, username, email, settings_json FROM users WHERE id = ?').get(Number(userId));
  if (!row) {
    return {
      recoveryCodes: [],
      recoveryCodesCount: 0,
      recoveryCodesHashed: true,
      telegramChatId: '',
      totpEnabled: false,
      totpBackupCodesCount: 0
    };
  }
  const s = JSON.parse(row.settings_json || '{}');
  let changed = false;
  let newlyGeneratedPlainCodes = [];

  if (!Array.isArray(s.recovery_codes) || s.recovery_codes.length === 0) {
    newlyGeneratedPlainCodes = generateFormattedRecoveryCodes(8);
    const { saltHex, hashed } = hashCodesListWithSalt(newlyGeneratedPlainCodes);
    s.recovery_code_salt = saltHex;
    s.recovery_codes = hashed;
    changed = true;
  }

  if (!s.telegram_chat_id) {
    try {
      const subRow = db.prepare(
        "SELECT telegram_chat_id FROM release_subscriptions WHERE user_id = ? AND telegram_chat_id IS NOT NULL AND telegram_chat_id != '' LIMIT 1"
      ).get(Number(userId));
      if (subRow?.telegram_chat_id) {
        s.telegram_chat_id = String(subRow.telegram_chat_id).trim();
        changed = true;
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  if (changed) {
    writeUserSettingsInternal(Number(userId), s);
  }

  const allHashed = Array.isArray(s.recovery_codes) && s.recovery_codes.every(isHashedRecoveryCodeEntry);

  return {
    // Открытые коды выдаются ТОЛЬКО один раз в момент генерации; хеши наружу не раскрываются
    recoveryCodes: newlyGeneratedPlainCodes,
    recoveryCodesCount: Array.isArray(s.recovery_codes) ? s.recovery_codes.length : 0,
    recoveryCodesHashed: allHashed,
    telegramChatId: s.telegram_chat_id || '',
    totpEnabled: Boolean(s.totp_enabled && s.totp_secret),
    totpBackupCodesCount: Array.isArray(s.totp_backup_codes) ? s.totp_backup_codes.length : 0
  };
}

export function regenerateUserRecoveryCodes(userId) {
  const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(Number(userId));
  if (!row) throw new Error('Пользователь не найден');
  const s = JSON.parse(row.settings_json || '{}');
  const plainCodes = generateFormattedRecoveryCodes(8);
  const { saltHex, hashed } = hashCodesListWithSalt(plainCodes);
  s.recovery_code_salt = saltHex;
  s.recovery_codes = hashed;
  writeUserSettingsInternal(Number(userId), s);
  return plainCodes;
}

export function saveUserRecoveryTelegram(userId, telegramChatId) {
  const row = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(Number(userId));
  if (!row) throw new Error('Пользователь не найден');
  const cleanChatId = String(telegramChatId || '').trim();
  const s = JSON.parse(row.settings_json || '{}');
  s.telegram_chat_id = cleanChatId;
  writeUserSettingsInternal(Number(userId), s);
  if (cleanChatId) {
    try {
      db.prepare('UPDATE release_subscriptions SET telegram_chat_id = ? WHERE user_id = ?').run(cleanChatId, Number(userId));
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  return cleanChatId;
}

export function createTelegramPasswordResetOtp(loginOrEmail) {
  const cleanLogin = String(loginOrEmail || '').trim();
  if (!cleanLogin) throw new Error('Укажите имя пользователя или email');
  const user = findUserByLogin(cleanLogin);
  if (!user) {
    throw new Error('Пользователь с таким именем или email не найден');
  }
  const cfg = ensureUserRecoveryConfig(user.id);
  if (!cfg.telegramChatId) {
    throw new Error('К этому аккаунту не привязан Telegram Chat ID. Используйте резервный код восстановления или код 2FA TOTP.');
  }
  const otpNum = 100000 + (crypto.randomBytes(4).readUInt32BE(0) % 900000);
  const code = String(otpNum);
  const freshRow = db.prepare('SELECT settings_json FROM users WHERE id = ?').get(user.id);
  const s = JSON.parse(freshRow?.settings_json || '{}');
  s.password_reset_otp = {
    codeHash: hashPassword(code),
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0
  };
  writeUserSettingsInternal(user.id, s);
  return { user: formatPublicUser(user), telegramChatId: cfg.telegramChatId, code };
}

export function resetUserPasswordWithCode(loginOrEmail, rawCode, newPassword, verifyTotpFn = null, meta = {}) {
  const cleanLogin = String(loginOrEmail || '').trim();
  const normCode = normalizeRecoveryCode(rawCode);
  const rawNewPass = String(newPassword ?? '');

  if (!cleanLogin) throw new Error('Укажите имя пользователя или email');
  if (!normCode) throw new Error('Введите резервный код или код из Telegram / 2FA');
  if (rawNewPass.trim().length < 6) throw new Error('Новый пароль должен содержать не менее 6 символов');

  const user = findUserByLogin(cleanLogin);
  if (!user) {
    throw new Error('Пользователь с таким именем или email не найден');
  }

  ensureUserRecoveryConfig(user.id);
  const freshRow = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  const s = JSON.parse(freshRow.settings_json || '{}');

  let methodUsed = null;

  // 1. Проверка одноразовых резервных кодов восстановления (хешированные + legacy plaintext fallback)
  if (Array.isArray(s.recovery_codes)) {
    const idx = s.recovery_codes.findIndex(entry => verifySingleRecoveryCodeEntry(normCode, entry));
    if (idx !== -1) {
      methodUsed = 'recovery_code';
      s.recovery_codes.splice(idx, 1);
      if (s.recovery_codes.length === 0) {
        const replacement = generateFormattedRecoveryCodes(8);
        const { saltHex, hashed } = hashCodesListWithSalt(replacement);
        s.recovery_code_salt = saltHex;
        s.recovery_codes = hashed;
      }
    }
  }

  // 2. Проверка резервных кодов 2FA TOTP (хешированные + legacy plaintext fallback)
  if (!methodUsed && Array.isArray(s.totp_backup_codes)) {
    const idx = s.totp_backup_codes.findIndex(entry => verifySingleRecoveryCodeEntry(normCode, entry));
    if (idx !== -1) {
      methodUsed = 'totp_backup_code';
      s.totp_backup_codes.splice(idx, 1);
    }
  }

  // 3. Проверка 6-значного кода приложения-аутентификатора 2FA TOTP
  if (!methodUsed && s.totp_secret && typeof verifyTotpFn === 'function') {
    if (verifyTotpFn(s.totp_secret, normCode, 1)) {
      methodUsed = 'totp_app';
    }
  }

  // 4. Проверка одноразового кода из Telegram-бота
  if (!methodUsed && s.password_reset_otp) {
    const otp = s.password_reset_otp;
    if (Date.now() <= Number(otp.expiresAt || 0) && Number(otp.attempts || 0) < 5) {
      if (verifyPassword(normCode, otp.codeHash)) {
        methodUsed = 'telegram_otp';
        delete s.password_reset_otp;
      } else {
        otp.attempts = Number(otp.attempts || 0) + 1;
        writeUserSettingsInternal(user.id, s);
      }
    }
  }

  if (!methodUsed) {
    throw new Error('Неверный или просроченный резервный код / код восстановления');
  }

  delete s.password_reset_otp;
  writeUserSettingsInternal(user.id, s);

  const now = Date.now();
  const newHash = hashPassword(rawNewPass);
  db.prepare('UPDATE users SET password_hash = ?, password_updated_at = ? WHERE id = ?').run(newHash, now, user.id);

  const session = createSession(user.id, meta);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(user.id, session.token);
  invalidateTokenSessionCache(null, user.id);

  const updatedUser = db.prepare(
    'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
  ).get(user.id);
  if (updatedUser) {
    mariaSaveUser(updatedUser);
    mariaDeleteUserSessions(user.id, session.token);
  }

  return { session, methodUsed };
}

// =========================================================================
// 5. ВСТРОЕННЫЙ ПЕРСИСТЕНТНЫЙ КАТАЛОГ МЕДИА (P0-1301)
// =========================================================================

const CATALOG_SAFE_PAYLOAD_KEYS = [
  'url',
  'category',
  'season',
  'episodes_count',
  'episodes_released',
  'original_language',
  'status',
  'slug',
  'imdb_id',
  'shikimori_id',
  'kinopoisk_id',
  'age_rating',
  'runtime',
  'duration',
  'studio',
  'voiceovers',
  'tagline',
  'trailers',
  'stream_verified',
  'quality_verified',
  'release_window'
];

function escapeSqlLike(val) {
  return String(val || '').replace(/[\\%_]/g, '\\$&');
}

function normalizeCatalogSearchText(str) {
  return String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 191);
}

function normalizeCatalogMediaType(item, fallbackType = 'movie') {
  const raw = item?.media_type ?? item?.type ?? item?.category ?? '';
  const rawLower = String(raw || '').trim().toLowerCase();
  if (rawLower === 'anime' || rawLower === 'аниме') {
    return item?.is_series === false ? 'anime-movie' : 'anime-series';
  }
  const normalized = normalizeCanonicalMediaType(raw, fallbackType);
  if (normalized === 'cartoon' && (item?.is_series === true || Number(item?.seasons_count) > 1)) {
    return 'cartoon-series';
  }
  if (
    normalized === 'movie' &&
    item?.is_series === true &&
    !rawLower.includes('movie') &&
    !rawLower.includes('фильм')
  ) {
    return 'series';
  }
  return normalized;
}

function buildCatalogCanonicalKey(title, originalTitle = '', mediaType = 'movie', fallbackId = '') {
  const isSeriesType =
    mediaType === 'series' ||
    mediaType === 'cartoon-series' ||
    mediaType === 'anime-series' ||
    mediaType === 'show';

  const clean = (t) => {
    if (!t) return '';
    let s = String(t)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s*[\(\[]?\s*(?:19\d\d|20\d\d)\s*[\)\]]?/g, ' ')
      .replace(/\s*[\(\[]?\s*(?:постер|постер\s*4[kк]|4[kк]\s*uhd|4[kк]|uhd|fhd|1080p|720p|сериал|фильм|мультфильм)\s*[\)\]]?/gi, ' ');
    if (isSeriesType) {
      s = s.replace(/\s*[\(\[]?\s*(?:сезон\s*\d+|\d+\s*сезон|season\s*\d+|\d+\s*season|часть\s*\d+|\d+\s*часть|part\s*\d+|\d+\s*part)\s*[\)\]]?/gi, ' ');
    }
    return s.replace(/[^\p{L}\p{N}]+/gu, '').trim();
  };

  const primary = clean(title) || clean(originalTitle) || String(fallbackId || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '');
  return (primary || 'unknown').slice(0, 191);
}

function parseCatalogYear(val, maxYear = new Date().getFullYear() + 6) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    const n = Math.trunc(val);
    return (n >= 1900 && n <= maxYear) ? n : 0;
  }
  const m = String(val).match(/\b(19\d\d|20\d\d)\b/);
  if (!m) return 0;
  const n = parseInt(m[1], 10);
  return (n >= 1900 && n <= maxYear) ? n : 0;
}

function mergeCatalogPremiereYear(existingYear, incomingYear) {
  const e = parseCatalogYear(existingYear);
  const i = parseCatalogYear(incomingYear);
  if (e >= 1900 && i >= 1900) return Math.min(e, i);
  return e >= 1900 ? e : i;
}

function normalizeCatalogStringArray(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch (_) {
        list = trimmed.split(',');
      }
    } else if (trimmed) {
      list = trimmed.split(',');
    }
  }
  const seen = new Set();
  const out = [];
  for (const el of list) {
    const s = typeof el === 'object' && el !== null
      ? String(el.name || el.title || el.country || '').trim()
      : String(el || '').trim();
    if (!s) continue;
    const low = s.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(s);
  }
  return out;
}

function mergeCatalogStringArrays(existingJson, incomingArr) {
  const existingArr = normalizeCatalogStringArray(existingJson);
  const seen = new Set(existingArr.map(s => s.toLowerCase()));
  const merged = [...existingArr];
  for (const s of incomingArr) {
    const low = s.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      merged.push(s);
    }
  }
  return merged;
}

function parseSafeJsonObject(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return { ...raw };
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (_) { /* storm-monolith handled */ void _; }
  }
  return {};
}

function extractIncomingCatalogRecord(item, now) {
  if (!item || typeof item !== 'object') return null;
  const title = String(item.title || item.name || item.original_title || '').trim();
  const originalTitle = String(item.original_title || item.original_name || '').trim();
  if (!title && !originalTitle) return null;

  const finalTitle = title || originalTitle;
  const mediaType = normalizeCatalogMediaType(item);
  const primarySource = String(item.primary_source || item.source || 'tmdb').trim().toLowerCase().slice(0, 64) || 'tmdb';
  const rawId = item.primary_id ?? item.id ?? item.media_id ?? '';
  const primaryId = String(rawId || `${primarySource}_${buildCatalogCanonicalKey(finalTitle, originalTitle, mediaType)}`).trim().slice(0, 191);

  const canonicalKey = item.canonical_key
    ? String(item.canonical_key).trim().toLowerCase().slice(0, 191)
    : buildCatalogCanonicalKey(finalTitle, originalTitle, mediaType, primaryId);

  const titleNorm = normalizeCatalogSearchText(finalTitle);
  const originalTitleNorm = normalizeCatalogSearchText(originalTitle);

  const releaseDate = String(item.release_date || item.first_air_date || '').trim().slice(0, 32);
  const premiereYear = parseCatalogYear(item.premiere_year ?? item.year) || parseCatalogYear(releaseDate);
  const latestSeasonYear = Math.max(
    parseCatalogYear(item.latest_season_year),
    premiereYear
  );

  const rawPoster = String(item.poster_url || item.poster || '').trim();
  const posterUrl = isPlaceholderImage(rawPoster) ? '' : rawPoster;
  const rawBackdrop = String(item.backdrop_url || item.backdrop || '').trim();
  const backdropUrl = isPlaceholderImage(rawBackdrop) ? '' : rawBackdrop;
  const posterVerified = (posterUrl && (item.poster_verified === 1 || item.poster_verified === true)) ? 1 : 0;

  const isSeriesType = ['series', 'cartoon-series', 'anime-series', 'show'].includes(mediaType);
  const ratingKp = sanitizeMediaRating(item.rating_kp ?? item.kp_rating, { source: 'kinopoisk' });
  const ratingImdb = sanitizeMediaRating(item.rating_imdb ?? item.imdb_rating, { source: 'imdb' });
  const rawRating = sanitizeMediaRating(item.rating ?? item.vote_average, {
    source: primarySource,
    isSeries: isSeriesType,
    allowExactTen: primarySource !== 'fanfilm4k'
  });
  const rating = ratingKp > 0 ? ratingKp : (ratingImdb > 0 ? ratingImdb : rawRating);
  const popularity = Math.max(0, Number(item.popularity ?? 0) || 0);
  const voteCount = Math.max(0, parseInt(item.vote_count ?? 0, 10) || 0);

  const genres = normalizeCatalogStringArray(item.genres ?? item.genres_json);
  const countries = normalizeCatalogStringArray(item.countries ?? item.country ?? item.countries_json);

  const sourceIds = parseSafeJsonObject(item.source_ids ?? item.source_ids_json);
  if (primarySource && primaryId) {
    sourceIds[primarySource] = primaryId;
  }

  let tmdbId = String(item.tmdb_id || '').trim();
  if (!tmdbId && (primarySource === 'tmdb' || primaryId.startsWith('tmdb_'))) {
    tmdbId = primaryId.replace(/^tmdb_/, '');
  }
  let kpId = String(item.kp_id || item.kinopoisk_id || '').trim();
  if (!kpId && (primarySource === 'kinopoisk' || primaryId.startsWith('kp_'))) {
    kpId = primaryId.replace(/^kp_/, '');
  }
  let liftId = String(item.lift_id || '').trim();
  if (!liftId && (primarySource === 'lift' || primaryId.startsWith('lift_'))) {
    liftId = primaryId.replace(/^lift_/, '');
  }
  let fanfilmUrl = String(item.fanfilm_url || '').trim();
  if (!fanfilmUrl && primarySource === 'fanfilm4k' && typeof item.url === 'string') {
    fanfilmUrl = item.url.trim();
  }
  let anilibriaId = String(item.anilibria_id || '').trim();
  if (!anilibriaId && (primarySource === 'anilibria' || primaryId.startsWith('anilibria_'))) {
    anilibriaId = primaryId.replace(/^anilibria_/, '');
  }
  let anixartId = String(item.anixart_id || '').trim();
  if (!anixartId && (primarySource === 'anixart' || primaryId.startsWith('anixart_') || primaryId.startsWith('anix_'))) {
    anixartId = primaryId.replace(/^anix(?:art)?_/, '');
  }

  if (tmdbId) sourceIds.tmdb = tmdbId;
  if (kpId) sourceIds.kinopoisk = kpId;
  if (liftId) sourceIds.lift = liftId;
  if (fanfilmUrl) sourceIds.fanfilm4k = fanfilmUrl;
  if (anilibriaId) sourceIds.anilibria = anilibriaId;
  if (anixartId) sourceIds.anixart = anixartId;

  const isCamOrTs = (item.is_cam_or_ts === true || item.is_cam_or_ts === 1) ? 1 : 0;
  const isUpcoming = (item.is_upcoming === true || item.is_upcoming === 1) ? 1 : 0;
  const isVerified4k = (!isCamOrTs && !isUpcoming && (item.is_verified_4k === true || item.is_verified_4k === 1)) ? 1 : 0;
  const rawQualityBadge = String(item.quality_badge ?? item.quality ?? '').trim().slice(0, 64);
  const qualityTier = normalizeQualityTier(item.quality_tier, {
    qualityBadge: rawQualityBadge,
    isVerified4k: Boolean(isVerified4k),
    isCamOrTs: Boolean(isCamOrTs),
    isUpcoming: Boolean(isUpcoming)
  });
  const qualityBadge = rawQualityBadge || getCanonicalQualityBadge(qualityTier);

  const seasonsCount = Math.max(0, parseInt(item.seasons_count ?? item.season ?? 0, 10) || 0);
  const description = String(item.description || item.overview || '').trim();
  const categoryFlags = Math.max(0, parseInt(item.category_flags ?? 0, 10) || 0);

  const payload = parseSafeJsonObject(item.payload_json);
  for (const k of CATALOG_SAFE_PAYLOAD_KEYS) {
    if (item[k] !== undefined && item[k] !== null && item[k] !== '') {
      payload[k] = item[k];
    }
  }

  return {
    canonical_key: canonicalKey,
    media_type: mediaType,
    primary_id: primaryId,
    primary_source: primarySource,
    title: finalTitle.slice(0, 500),
    title_norm: titleNorm,
    original_title: originalTitle.slice(0, 500),
    original_title_norm: originalTitleNorm,
    premiere_year: premiereYear,
    latest_season_year: latestSeasonYear,
    release_date: releaseDate,
    poster_url: posterUrl,
    backdrop_url: backdropUrl,
    poster_verified: posterVerified,
    rating,
    rating_kp: ratingKp,
    rating_imdb: ratingImdb,
    popularity,
    vote_count: voteCount,
    genres,
    countries,
    source_ids: sourceIds,
    tmdb_id: tmdbId.slice(0, 64),
    kp_id: kpId.slice(0, 64),
    lift_id: liftId.slice(0, 64),
    fanfilm_url: fanfilmUrl,
    anilibria_id: anilibriaId.slice(0, 64),
    anixart_id: anixartId.slice(0, 64),
    quality_tier: qualityTier,
    quality_badge: qualityBadge,
    is_verified_4k: isVerified4k,
    is_cam_or_ts: isCamOrTs,
    is_upcoming: isUpcoming,
    has_explicit_upcoming: item.is_upcoming !== undefined,
    force_poster_update: item.force_poster_update === true,
    seasons_count: seasonsCount,
    description,
    category_flags: categoryFlags,
    payload,
    synced_at: Number(item.synced_at) || now,
    updated_at: Number(item.updated_at) || now
  };
}

function buildCatalogCategoryWhere(category, currentYear, where, params) {
  const cat = String(category || 'all').trim().toLowerCase();
  const safeYear = parseInt(currentYear, 10) || new Date().getFullYear();

  switch (cat) {
    case 'movies':
    case 'movie':
      where.push("media_type = 'movie'");
      break;
    case 'series':
      where.push("media_type = 'series'");
      break;
    case 'cartoons':
    case 'cartoon':
      where.push("media_type = 'cartoon'");
      break;
    case 'cartoon-series':
      where.push("media_type = 'cartoon-series'");
      break;
    case 'anime-movies':
    case 'anime-movie':
      where.push("media_type = 'anime-movie'");
      break;
    case 'anime-series':
      where.push("media_type = 'anime-series'");
      break;
    case 'anime':
      where.push("media_type IN ('anime-series', 'anime-movie')");
      break;
    case 'shows':
    case 'show':
      where.push("media_type = 'show'");
      break;
    case 'new':
      where.push('is_upcoming = 0 AND premiere_year >= ?');
      params.push(safeYear - 1);
      break;
    case 'upcoming':
    case 'soon':
    case 'expected':
      where.push('is_upcoming = 1');
      break;
    case 'popular':
    case 'home':
    case 'all':
    default:
      where.push('is_upcoming = 0');
      break;
  }
}

function mapCatalogRowToFrontendItem(row) {
  const payload = parseSafeJsonObject(row.payload_json);
  const genres = normalizeCatalogStringArray(row.genres_json);
  const countries = normalizeCatalogStringArray(row.countries_json);
  const sourceIds = parseSafeJsonObject(row.source_ids_json);
  const mediaType = row.media_type || 'movie';
  const isSeries =
    mediaType === 'series' ||
    mediaType === 'cartoon-series' ||
    mediaType === 'anime-series' ||
    mediaType === 'show';
  const isVerified4k = Boolean(row.is_verified_4k) && !Boolean(row.is_cam_or_ts) && !Boolean(row.is_upcoming);

  const safePayload = {};
  for (const [k, v] of Object.entries(payload)) {
    if (v !== undefined && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
      safePayload[k] = v;
    }
  }

  const safeKp = sanitizeMediaRating(row.rating_kp, { source: 'kinopoisk' });
  const safeImdb = sanitizeMediaRating(row.rating_imdb, { source: 'imdb' });
  const safeRawRating = sanitizeMediaRating(row.rating, {
    source: row.primary_source,
    isSeries,
    allowExactTen: String(row.primary_source || '').toLowerCase() !== 'fanfilm4k'
  });
  const safeRating = (safeRawRating === 10 && (safeKp > 0 || safeImdb > 0))
    ? (safeKp > 0 ? safeKp : safeImdb)
    : (safeRawRating > 0 ? safeRawRating : (safeKp > 0 ? safeKp : safeImdb));
  const normTier = normalizeQualityTier(row.quality_tier, {
    qualityBadge: row.quality_badge || '',
    isVerified4k,
    isCamOrTs: Boolean(row.is_cam_or_ts),
    isUpcoming: Boolean(row.is_upcoming)
  });
  const finalBadge = String(row.quality_badge || '').trim() || getCanonicalQualityBadge(normTier);

  return {
    ...safePayload,
    canonical_key: row.canonical_key,
    id: row.primary_id,
    source: row.primary_source,
    title: row.title,
    original_title: row.original_title || '',
    year: String(row.premiere_year || ''),
    premiere_year: Number(row.premiere_year) || 0,
    latest_season_year: Number(row.latest_season_year) || 0,
    release_date: row.release_date || '',
    poster: row.poster_url || '',
    poster_url: row.poster_url || '',
    backdrop: row.backdrop_url || '',
    backdrop_url: row.backdrop_url || '',
    poster_verified: Boolean(row.poster_verified),
    rating: safeRating,
    kp_rating: safeKp,
    imdb_rating: safeImdb,
    popularity: Number(row.popularity) || 0,
    vote_count: Number(row.vote_count) || 0,
    media_type: mediaType,
    is_series: isSeries,
    genres,
    countries,
    source_ids: sourceIds,
    description: row.description || '',
    quality: finalBadge,
    quality_tier: normTier,
    quality_badge: finalBadge,
    is_4k: isVerified4k,
    is4K: isVerified4k,
    is_verified_4k: isVerified4k,
    is_cam_or_ts: Boolean(row.is_cam_or_ts),
    is_upcoming: Boolean(row.is_upcoming),
    seasons_count: Number(row.seasons_count) || 0,
    tmdb_id: row.tmdb_id || '',
    kp_id: row.kp_id || '',
    lift_id: row.lift_id || '',
    fanfilm_url: row.fanfilm_url || '',
    anilibria_id: row.anilibria_id || '',
    anixart_id: row.anixart_id || '',
    synced_at: Number(row.synced_at) || 0,
    updated_at: Number(row.updated_at) || 0
  };
}

export function upsertCatalogItems(items = []) {
  if (!Array.isArray(items) || items.length === 0) return 0;

  const now = Date.now();
  const selectExisting = db.prepare(
    'SELECT * FROM media_catalog_items WHERE canonical_key = ? AND media_type = ?'
  );
  const upsertStmt = db.prepare(`
    INSERT INTO media_catalog_items (
      canonical_key, media_type, primary_id, primary_source, title, title_norm,
      original_title, original_title_norm, premiere_year, latest_season_year, release_date,
      poster_url, backdrop_url, poster_verified, rating, rating_kp, rating_imdb,
      popularity, vote_count, genres_json, countries_json, source_ids_json,
      tmdb_id, kp_id, lift_id, fanfilm_url, anilibria_id, anixart_id,
      quality_tier, quality_badge, is_verified_4k, is_cam_or_ts, is_upcoming,
      seasons_count, description, category_flags, payload_json, synced_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(canonical_key, media_type) DO UPDATE SET
      primary_id = excluded.primary_id,
      primary_source = excluded.primary_source,
      title = excluded.title,
      title_norm = excluded.title_norm,
      original_title = excluded.original_title,
      original_title_norm = excluded.original_title_norm,
      premiere_year = excluded.premiere_year,
      latest_season_year = excluded.latest_season_year,
      release_date = excluded.release_date,
      poster_url = excluded.poster_url,
      backdrop_url = excluded.backdrop_url,
      poster_verified = excluded.poster_verified,
      rating = excluded.rating,
      rating_kp = excluded.rating_kp,
      rating_imdb = excluded.rating_imdb,
      popularity = excluded.popularity,
      vote_count = excluded.vote_count,
      genres_json = excluded.genres_json,
      countries_json = excluded.countries_json,
      source_ids_json = excluded.source_ids_json,
      tmdb_id = excluded.tmdb_id,
      kp_id = excluded.kp_id,
      lift_id = excluded.lift_id,
      fanfilm_url = excluded.fanfilm_url,
      anilibria_id = excluded.anilibria_id,
      anixart_id = excluded.anixart_id,
      quality_tier = excluded.quality_tier,
      quality_badge = excluded.quality_badge,
      is_verified_4k = excluded.is_verified_4k,
      is_cam_or_ts = excluded.is_cam_or_ts,
      is_upcoming = excluded.is_upcoming,
      seasons_count = excluded.seasons_count,
      description = excluded.description,
      category_flags = excluded.category_flags,
      payload_json = excluded.payload_json,
      synced_at = excluded.synced_at,
      updated_at = excluded.updated_at
  `);

  const mergedBatchMap = new Map();
  let upsertedCount = 0;
  let startedTx = false;

  try {
    try {
      db.exec('BEGIN IMMEDIATE');
      startedTx = true;
    } catch (_) {
      startedTx = false;
    }

    for (const rawItem of items) {
      const inc = extractIncomingCatalogRecord(rawItem, now);
      if (!inc) continue;

      const existing = selectExisting.get(inc.canonical_key, inc.media_type);
      let finalRow;

      if (existing) {
        const existingPosterValid = Boolean(existing.poster_url && !isPlaceholderImage(existing.poster_url));
        const existingPosterVerified = Boolean(existing.poster_verified && existingPosterValid);

        let mergedPosterUrl = existing.poster_url || '';
        let mergedPosterVerified = existingPosterVerified ? 1 : 0;

        if (existingPosterVerified) {
          if (inc.poster_verified && inc.poster_url && inc.force_poster_update) {
            mergedPosterUrl = inc.poster_url;
            mergedPosterVerified = 1;
          }
        } else if (inc.poster_url) {
          mergedPosterUrl = inc.poster_url;
          mergedPosterVerified = inc.poster_verified ? 1 : 0;
        }

        const mergedBackdropUrl = inc.backdrop_url || existing.backdrop_url || '';
        const mergedSourceIds = {
          ...parseSafeJsonObject(existing.source_ids_json)
        };
        for (const [k, v] of Object.entries(inc.source_ids)) {
          if (v !== undefined && v !== null && String(v).trim() !== '') {
            mergedSourceIds[k] = v;
          }
        }

        const mergedGenres = mergeCatalogStringArrays(existing.genres_json, inc.genres);
        const mergedCountries = mergeCatalogStringArrays(existing.countries_json, inc.countries);
        const mergedPayload = {
          ...parseSafeJsonObject(existing.payload_json),
          ...inc.payload
        };

        const mergedPremiereYear = mergeCatalogPremiereYear(existing.premiere_year, inc.premiere_year);
        const mergedLatestSeasonYear = Math.max(
          parseCatalogYear(existing.latest_season_year),
          inc.latest_season_year,
          mergedPremiereYear
        );

        const mergedIsCam = inc.is_cam_or_ts ? 1 : (inc.is_verified_4k ? 0 : (Number(existing.is_cam_or_ts) ? 1 : 0));
        const mergedIsUpcoming = inc.has_explicit_upcoming
          ? inc.is_upcoming
          : (Number(existing.is_upcoming) ? 1 : 0);
        const mergedIs4k = (mergedIsCam || mergedIsUpcoming)
          ? 0
          : ((Number(existing.is_verified_4k) || inc.is_verified_4k) ? 1 : 0);

        const existingNormTier = normalizeQualityTier(existing.quality_tier, {
          qualityBadge: existing.quality_badge || '',
          isVerified4k: Boolean(Number(existing.is_verified_4k)),
          isCamOrTs: Boolean(Number(existing.is_cam_or_ts)),
          isUpcoming: Boolean(Number(existing.is_upcoming))
        });
        let mergedQualityTier = existingNormTier;
        let mergedQualityBadge = existing.quality_badge || getCanonicalQualityBadge(existingNormTier);
        if (mergedIsUpcoming) {
          mergedQualityTier = 'upcoming';
          mergedQualityBadge = 'ОЖИДАЕТСЯ';
        } else if (mergedIsCam) {
          mergedQualityTier = 'cam_ts';
          mergedQualityBadge = inc.quality_badge || existing.quality_badge || 'CAM / Экранка';
        } else if (mergedIs4k) {
          mergedQualityTier = '4k_uhd';
          mergedQualityBadge = '4K UHD';
        } else if (getQualityTierRank(inc.quality_tier) > getQualityTierRank(existingNormTier)) {
          mergedQualityTier = inc.quality_tier;
          mergedQualityBadge = inc.quality_badge || getCanonicalQualityBadge(inc.quality_tier);
        } else if (!mergedQualityBadge && mergedQualityTier !== 'unknown') {
          mergedQualityBadge = getCanonicalQualityBadge(mergedQualityTier);
        }

        const isMergedSeries = ['series', 'cartoon-series', 'anime-series', 'show'].includes(inc.media_type);
        const exKp = sanitizeMediaRating(existing.rating_kp, { source: 'kinopoisk' });
        const exImdb = sanitizeMediaRating(existing.rating_imdb, { source: 'imdb' });
        const exRating = sanitizeMediaRating(existing.rating, {
          source: existing.primary_source,
          isSeries: isMergedSeries,
          allowExactTen: String(existing.primary_source || '').toLowerCase() !== 'fanfilm4k'
        });
        const mergedKp = Math.max(exKp, inc.rating_kp);
        const mergedImdb = Math.max(exImdb, inc.rating_imdb);
        const mergedVotes = Math.max(Number(existing.vote_count) || 0, inc.vote_count);
        let mergedRating = 0;
        if (mergedKp > 0) {
          mergedRating = mergedKp;
        } else if (mergedImdb > 0) {
          mergedRating = mergedImdb;
        } else if (exRating > 0 && inc.rating > 0) {
          if (exRating === 10 && inc.rating < 10 && mergedVotes < 25) {
            mergedRating = inc.rating;
          } else if (inc.rating === 10 && exRating < 10 && mergedVotes < 25) {
            mergedRating = exRating;
          } else {
            mergedRating = Math.max(exRating, inc.rating);
          }
        } else {
          mergedRating = exRating || inc.rating || 0;
        }

        const existingDesc = String(existing.description || '');
        const mergedDesc = inc.description.length > existingDesc.length ? inc.description : existingDesc;

        const existingTitleHasCyr = /[а-яё]/i.test(String(existing.title || ''));
        const incTitleHasCyr = /[а-яё]/i.test(inc.title);
        const mergedTitle = (incTitleHasCyr && !existingTitleHasCyr)
          ? inc.title
          : (existing.title || inc.title);
        const mergedOriginalTitle = existing.original_title || inc.original_title || '';

        finalRow = {
          canonical_key: inc.canonical_key,
          media_type: inc.media_type,
          primary_id: existing.primary_id || inc.primary_id,
          primary_source: existing.primary_source || inc.primary_source,
          title: mergedTitle,
          title_norm: normalizeCatalogSearchText(mergedTitle),
          original_title: mergedOriginalTitle,
          original_title_norm: normalizeCatalogSearchText(mergedOriginalTitle),
          premiere_year: mergedPremiereYear,
          latest_season_year: mergedLatestSeasonYear,
          release_date: existing.release_date || inc.release_date || '',
          poster_url: mergedPosterUrl,
          backdrop_url: mergedBackdropUrl,
          poster_verified: mergedPosterVerified,
          rating: mergedRating,
          rating_kp: mergedKp,
          rating_imdb: mergedImdb,
          popularity: Math.max(Number(existing.popularity) || 0, inc.popularity),
          vote_count: mergedVotes,
          genres_json: JSON.stringify(mergedGenres),
          countries_json: JSON.stringify(mergedCountries),
          source_ids_json: JSON.stringify(mergedSourceIds),
          tmdb_id: inc.tmdb_id || existing.tmdb_id || '',
          kp_id: inc.kp_id || existing.kp_id || '',
          lift_id: inc.lift_id || existing.lift_id || '',
          fanfilm_url: inc.fanfilm_url || existing.fanfilm_url || '',
          anilibria_id: inc.anilibria_id || existing.anilibria_id || '',
          anixart_id: inc.anixart_id || existing.anixart_id || '',
          quality_tier: mergedQualityTier,
          quality_badge: mergedQualityBadge,
          is_verified_4k: mergedIs4k,
          is_cam_or_ts: mergedIsCam,
          is_upcoming: mergedIsUpcoming,
          seasons_count: Math.max(Number(existing.seasons_count) || 0, inc.seasons_count),
          description: mergedDesc,
          category_flags: ((Number(existing.category_flags) || 0) | inc.category_flags) >>> 0,
          payload_json: JSON.stringify(mergedPayload),
          synced_at: Math.max(Number(existing.synced_at) || 0, inc.synced_at),
          updated_at: Math.max(Number(existing.updated_at) || 0, inc.updated_at)
        };
      } else {
        finalRow = {
          canonical_key: inc.canonical_key,
          media_type: inc.media_type,
          primary_id: inc.primary_id,
          primary_source: inc.primary_source,
          title: inc.title,
          title_norm: inc.title_norm,
          original_title: inc.original_title,
          original_title_norm: inc.original_title_norm,
          premiere_year: inc.premiere_year,
          latest_season_year: inc.latest_season_year,
          release_date: inc.release_date,
          poster_url: inc.poster_url,
          backdrop_url: inc.backdrop_url,
          poster_verified: inc.poster_verified,
          rating: inc.rating,
          rating_kp: inc.rating_kp,
          rating_imdb: inc.rating_imdb,
          popularity: inc.popularity,
          vote_count: inc.vote_count,
          genres_json: JSON.stringify(inc.genres),
          countries_json: JSON.stringify(inc.countries),
          source_ids_json: JSON.stringify(inc.source_ids),
          tmdb_id: inc.tmdb_id,
          kp_id: inc.kp_id,
          lift_id: inc.lift_id,
          fanfilm_url: inc.fanfilm_url,
          anilibria_id: inc.anilibria_id,
          anixart_id: inc.anixart_id,
          quality_tier: inc.quality_tier,
          quality_badge: inc.quality_badge,
          is_verified_4k: inc.is_verified_4k,
          is_cam_or_ts: inc.is_cam_or_ts,
          is_upcoming: inc.is_upcoming,
          seasons_count: inc.seasons_count,
          description: inc.description,
          category_flags: inc.category_flags >>> 0,
          payload_json: JSON.stringify(inc.payload),
          synced_at: inc.synced_at,
          updated_at: inc.updated_at
        };
      }

      upsertStmt.run(
        finalRow.canonical_key,
        finalRow.media_type,
        finalRow.primary_id,
        finalRow.primary_source,
        finalRow.title,
        finalRow.title_norm,
        finalRow.original_title,
        finalRow.original_title_norm,
        finalRow.premiere_year,
        finalRow.latest_season_year,
        finalRow.release_date,
        finalRow.poster_url,
        finalRow.backdrop_url,
        finalRow.poster_verified,
        finalRow.rating,
        finalRow.rating_kp,
        finalRow.rating_imdb,
        finalRow.popularity,
        finalRow.vote_count,
        finalRow.genres_json,
        finalRow.countries_json,
        finalRow.source_ids_json,
        finalRow.tmdb_id,
        finalRow.kp_id,
        finalRow.lift_id,
        finalRow.fanfilm_url,
        finalRow.anilibria_id,
        finalRow.anixart_id,
        finalRow.quality_tier,
        finalRow.quality_badge,
        finalRow.is_verified_4k,
        finalRow.is_cam_or_ts,
        finalRow.is_upcoming,
        finalRow.seasons_count,
        finalRow.description,
        finalRow.category_flags,
        finalRow.payload_json,
        finalRow.synced_at,
        finalRow.updated_at
      );

      mergedBatchMap.set(`${finalRow.canonical_key}::${finalRow.media_type}`, finalRow);
      upsertedCount++;
    }

    if (startedTx) {
      db.exec('COMMIT');
      startedTx = false;
    }
  } catch (err) {
    if (startedTx) {
      try { db.exec('ROLLBACK'); } catch (_) { /* storm-monolith handled */ void _; }
    }
    throw err;
  }

  if (!isTestRunner && mergedBatchMap.size > 0) {
    try {
      mariaUpsertCatalogItems(Array.from(mergedBatchMap.values()));
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  return upsertedCount;
}

const catalogCountLruCache = new Map();

export function queryCatalogItems(opts = {}) {
  const {
    category = 'all',
    source = '',
    genre = '',
    country = '',
    exceptCountry = '',
    year = '',
    yearFrom = '',
    yearTo = '',
    rating = '',
    quality = '',
    q = '',
    sort = 'popular',
    page = 1,
    limit = 24,
    currentYear = new Date().getFullYear()
  } = opts || {};

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 24));
  const offset = (safePage - 1) * safeLimit;
  const where = [];
  const params = [];

  buildCatalogCategoryWhere(category, currentYear, where, params);

  const srcLow = String(source || '').trim().toLowerCase();
  if (srcLow && srcLow !== 'all' && srcLow !== 'any') {
    const likeSrc = `%"${escapeSqlLike(srcLow)}"%`;
    where.push("(LOWER(primary_source) = ? OR LOWER(source_ids_json) LIKE ? ESCAPE '\\')");
    params.push(srcLow, likeSrc);
  }

  const useUnicodeLower = typeof db.function === 'function';
  const lowerFn = useUnicodeLower ? 'unicode_lower' : 'LOWER';

  const genresFilter = normalizeCatalogStringArray(genre);
  if (genresFilter.length > 0) {
    const gClauses = [];
    for (const g of genresFilter) {
      const gNorm = g.toLowerCase().replace(/ё/g, 'е');
      gClauses.push(`${lowerFn}(COALESCE(genres_json, '[]')) LIKE ? ESCAPE '\\'`);
      params.push(`%${escapeSqlLike(gNorm)}%`);
    }
    where.push(`(${gClauses.join(' AND ')})`);
  }

  const countriesFilter = normalizeCatalogStringArray(country);
  if (countriesFilter.length > 0) {
    const cClauses = [];
    for (const c of countriesFilter) {
      const cNorm = c.toLowerCase().replace(/ё/g, 'е');
      cClauses.push(`${lowerFn}(COALESCE(countries_json, '[]')) LIKE ? ESCAPE '\\'`);
      params.push(`%${escapeSqlLike(cNorm)}%`);
    }
    where.push(`(${cClauses.join(' OR ')})`);
  }

  const exceptCountriesFilter = normalizeCatalogStringArray(exceptCountry);
  if (exceptCountriesFilter.length > 0) {
    for (const ec of exceptCountriesFilter) {
      const ecNorm = ec.toLowerCase().replace(/ё/g, 'е');
      where.push(`NOT (${lowerFn}(COALESCE(countries_json, '[]')) LIKE ? ESCAPE '\\')`);
      params.push(`%${escapeSqlLike(ecNorm)}%`);
    }
  }

  const yearStr = String(year || '').trim();
  if (yearStr) {
    const rangeMatch = yearStr.match(/^(\d{4})\s*-\s*(\d{4})$/);
    if (rangeMatch) {
      const yA = parseInt(rangeMatch[1], 10);
      const yB = parseInt(rangeMatch[2], 10);
      where.push('premiere_year >= ? AND premiere_year <= ?');
      params.push(Math.min(yA, yB), Math.max(yA, yB));
    } else {
      const exactYr = parseCatalogYear(yearStr);
      if (exactYr > 0) {
        where.push('premiere_year = ?');
        params.push(exactYr);
      }
    }
  }

  const yf = parseCatalogYear(yearFrom);
  if (yf > 0) {
    where.push('premiere_year >= ?');
    params.push(yf);
  }
  const yt = parseCatalogYear(yearTo);
  if (yt > 0) {
    where.push('premiere_year > 0 AND premiere_year <= ?');
    params.push(yt);
  }

  const minRating = parseFloat(rating);
  if (Number.isFinite(minRating) && minRating > 0) {
    where.push('rating >= ? AND rating <= 10');
    params.push(Math.min(10, minRating));
  }

  const qualLow = String(quality || '').trim().toLowerCase();
  if (qualLow === '4k' || qualLow === 'uhd' || qualLow === '4k_uhd' || qualLow === '2160p') {
    where.push('is_verified_4k = 1 AND is_cam_or_ts = 0');
  } else if (qualLow === 'hd' || qualLow === 'fhd' || qualLow === '1080p') {
    where.push('is_cam_or_ts = 0 AND is_upcoming = 0');
  }

  const qNorm = normalizeCatalogSearchText(q);
  if (qNorm) {
    const likeQ = `%${escapeSqlLike(qNorm)}%`;
    where.push("(title_norm LIKE ? ESCAPE '\\' OR original_title_norm LIKE ? ESCAPE '\\')");
    params.push(likeQ, likeQ);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const sortLow = String(sort || '').trim().toLowerCase();
  const catLow = String(category || 'all').trim().toLowerCase();

  let orderSql;
  if (sortLow === 'year' || sortLow === 'newest' || sortLow === 'new' || sortLow === 'release_date') {
    orderSql = 'ORDER BY is_upcoming ASC, premiere_year DESC, release_date DESC, popularity DESC, rating DESC';
  } else if (sortLow === 'year_asc' || sortLow === 'oldest') {
    orderSql = 'ORDER BY CASE WHEN premiere_year > 0 THEN 0 ELSE 1 END ASC, premiere_year ASC, popularity DESC';
  } else if (sortLow === 'rating' || sortLow === 'top' || sortLow === 'top_rated') {
    orderSql = `ORDER BY
      CASE
        WHEN rating <= 0 OR rating > 10 THEN 0
        WHEN primary_source = 'tmdb' AND rating_kp = 0 AND rating_imdb = 0 AND vote_count > 0 AND vote_count < 25
          THEN ((rating * vote_count + 6.8 * 25.0) / (vote_count + 25.0))
        ELSE rating
      END DESC,
      vote_count DESC,
      popularity DESC,
      premiere_year DESC`;
  } else if (sortLow === 'title' || sortLow === 'alpha' || sortLow === 'az') {
    orderSql = 'ORDER BY title_norm ASC, premiere_year DESC';
  } else if (sortLow === 'updated' || sortLow === 'synced') {
    orderSql = 'ORDER BY updated_at DESC, popularity DESC';
  } else if (catLow === 'new') {
    orderSql = 'ORDER BY is_upcoming ASC, premiere_year DESC, release_date DESC, popularity DESC, rating DESC';
  } else {
    orderSql = 'ORDER BY popularity DESC, rating DESC, premiere_year DESC, updated_at DESC';
  }

  const countCacheKey = `${whereSql}|${JSON.stringify(params)}`;
  let totalItems = 0;
  const cachedCount = catalogCountLruCache.get(countCacheKey);
  if (cachedCount && (Date.now() - cachedCount.ts) < 15000) {
    totalItems = cachedCount.total;
  } else {
    const totalRow = db.prepare(`SELECT COUNT(*) AS total FROM media_catalog_items ${whereSql}`).get(...params);
    totalItems = Number(totalRow?.total || 0);
    if (catalogCountLruCache.size >= 256) {
      const oldestKey = catalogCountLruCache.keys().next().value;
      if (oldestKey !== undefined) catalogCountLruCache.delete(oldestKey);
    }
    catalogCountLruCache.set(countCacheKey, { total: totalItems, ts: Date.now() });
  }
  const rows = db.prepare(
    `SELECT * FROM media_catalog_items ${whereSql} ${orderSql} LIMIT ? OFFSET ?`
  ).all(...params, safeLimit, offset);

  return {
    items: rows.map(mapCatalogRowToFrontendItem),
    totalItems,
    totalPages: Math.max(1, Math.ceil(totalItems / safeLimit)),
    page: safePage,
    limit: safeLimit
  };
}

export function countCatalogItems(category = 'all') {
  const catLow = String(category || 'all').trim().toLowerCase();
  if (!catLow || catLow === 'all') {
    const row = db.prepare('SELECT COUNT(*) AS total FROM media_catalog_items').get();
    return Number(row?.total || 0);
  }
  const where = [];
  const params = [];
  buildCatalogCategoryWhere(catLow, new Date().getFullYear(), where, params);
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const row = db.prepare(`SELECT COUNT(*) AS total FROM media_catalog_items ${whereSql}`).get(...params);
  return Number(row?.total || 0);
}

export function seedCatalogFromFallbackIfEmpty(fallbackMap) {
  if (!fallbackMap || typeof fallbackMap !== 'object') return 0;
  if (countCatalogItems('all') >= 50) return 0;

  const seedCategories = [
    { key: 'movies', defaultType: 'movie', flag: 16 },
    { key: 'series', defaultType: 'series', flag: 16 },
    { key: 'cartoons', defaultType: 'cartoon', flag: 16 },
    { key: 'cartoon-series', defaultType: 'cartoon-series', flag: 16 },
    { key: 'anime-movies', defaultType: 'anime-movie', flag: 16 },
    { key: 'anime-series', defaultType: 'anime-series', flag: 16 },
    { key: 'shows', defaultType: 'show', flag: 16 },
    { key: 'new', defaultType: 'movie', flag: 18 },
    { key: 'popular', defaultType: 'movie', flag: 17 }
  ];

  const batch = [];
  for (const { key, defaultType, flag } of seedCategories) {
    const list = fallbackMap[key];
    if (!Array.isArray(list)) continue;
    const len = list.length;
    for (let i = 0; i < len; i++) {
      const raw = list[i];
      if (!raw || typeof raw !== 'object') continue;
      const resolvedType = raw.media_type
        ? normalizeCatalogMediaType(raw, defaultType)
        : defaultType;
      const ratingNum = Number(raw.rating) || 0;
      const basePopularity = Number(raw.popularity) || Math.max(10, (len - i) * 2 + ratingNum * 10);
      const rawPoster = String(raw.poster_url || raw.poster || '').trim();
      batch.push({
        ...raw,
        media_type: resolvedType,
        poster_verified: rawPoster && !isPlaceholderImage(rawPoster) ? 1 : 0,
        popularity: basePopularity,
        category_flags: (Number(raw.category_flags) || 0) | flag
      });
    }
  }

  if (batch.length === 0) return 0;
  return upsertCatalogItems(batch);
}

/**
 * Self-heal poisoned catalog ratings (>10, year=2026, episode counts, fanfilm4k integers)
 * and normalize missing/legacy quality tiers across SQLite and MariaDB.
 */
export function repairCatalogRatingsAndQuality({ fallbackCatalogMap = null } = {}) {
  const currentYear = new Date().getFullYear();
  let healedRatings = 0;
  let healedQuality = 0;
  let backfilledRatings = 0;
  let purgedCache = 0;
  const rowsToSync = [];

  let startedTx = false;
  try {
    try {
      db.exec('BEGIN IMMEDIATE');
      startedTx = true;
    } catch (_) {
      startedTx = false;
    }

    db.prepare('UPDATE media_catalog_items SET rating_kp = 0 WHERE rating_kp < 0 OR rating_kp > 10').run();
    db.prepare('UPDATE media_catalog_items SET rating_imdb = 0 WHERE rating_imdb < 0 OR rating_imdb > 10').run();

    const rBad = db.prepare(`
      UPDATE media_catalog_items
      SET rating = CASE
        WHEN rating_kp > 0 AND rating_kp <= 10 THEN rating_kp
        WHEN rating_imdb > 0 AND rating_imdb <= 10 THEN rating_imdb
        ELSE 0
      END
      WHERE rating > 10 OR rating < 0 OR (rating = 10 AND (rating_kp > 0 OR rating_imdb > 0))
    `).run();
    healedRatings += Number(rBad?.changes || 0);

    const rFfInt = db.prepare(`
      UPDATE media_catalog_items
      SET rating = 0
      WHERE LOWER(primary_source) = 'fanfilm4k'
        AND rating_kp = 0
        AND rating_imdb = 0
        AND (
          rating >= 10
          OR (
            media_type IN ('series', 'cartoon-series', 'anime-series', 'show')
            AND rating > 0
            AND rating = CAST(rating AS INTEGER)
          )
        )
    `).run();
    healedRatings += Number(rFfInt?.changes || 0);

    const qCam = db.prepare(`
      UPDATE media_catalog_items
      SET quality_tier = 'cam_ts', is_verified_4k = 0
      WHERE is_cam_or_ts = 1 AND quality_tier != 'cam_ts'
    `).run();
    healedQuality += Number(qCam?.changes || 0);

    const q4k = db.prepare(`
      UPDATE media_catalog_items
      SET quality_tier = '4k_uhd', quality_badge = '4K UHD'
      WHERE is_verified_4k = 1 AND is_cam_or_ts = 0 AND is_upcoming = 0
        AND (quality_tier != '4k_uhd' OR quality_badge != '4K UHD')
    `).run();
    healedQuality += Number(q4k?.changes || 0);

    const qStray4k = db.prepare(`
      UPDATE media_catalog_items
      SET quality_tier = '1080p_fhd', quality_badge = '1080p FHD'
      WHERE is_verified_4k = 0 AND is_cam_or_ts = 0 AND is_upcoming = 0
        AND LOWER(quality_tier) = '4k'
    `).run();
    healedQuality += Number(qStray4k?.changes || 0);

    const qBadgeSync = db.prepare(`
      UPDATE media_catalog_items
      SET quality_badge = '1080p FHD'
      WHERE is_verified_4k = 0 AND is_cam_or_ts = 0 AND is_upcoming = 0
        AND quality_tier = '1080p_fhd' AND quality_badge != '1080p FHD'
    `).run();
    healedQuality += Number(qBadgeSync?.changes || 0);

    const qFhd = db.prepare(`
      UPDATE media_catalog_items
      SET quality_tier = '1080p_fhd', quality_badge = '1080p FHD'
      WHERE is_cam_or_ts = 0 AND is_upcoming = 0 AND is_verified_4k = 0
        AND LOWER(quality_tier) IN ('1080p', 'fhd', 'fullhd', 'full_hd', 'full hd', 'hd')
    `).run();
    healedQuality += Number(qFhd?.changes || 0);

    const qHd = db.prepare(`
      UPDATE media_catalog_items
      SET quality_tier = '720p_hd', quality_badge = '720p HD'
      WHERE is_cam_or_ts = 0 AND is_upcoming = 0 AND is_verified_4k = 0
        AND LOWER(quality_tier) = '720p'
    `).run();
    healedQuality += Number(qHd?.changes || 0);

    const qFfFullHd = db.prepare(`
      UPDATE media_catalog_items
      SET quality_tier = '1080p_fhd', quality_badge = '1080p FHD'
      WHERE quality_tier = 'unknown'
        AND is_cam_or_ts = 0
        AND is_upcoming = 0
        AND LOWER(primary_source) = 'fanfilm4k'
        AND (
          media_type IN ('series', 'cartoon-series', 'anime-series', 'show')
          OR (premiere_year > 1900 AND premiere_year < ?)
        )
    `).run(currentYear);
    healedQuality += Number(qFfFullHd?.changes || 0);

    if (fallbackCatalogMap && typeof fallbackCatalogMap === 'object') {
      const ratingLookup = new Map();
      const titleOnlyLookup = new Map();
      for (const list of Object.values(fallbackCatalogMap)) {
        if (!Array.isArray(list)) continue;
        for (const it of list) {
          if (!it || typeof it !== 'object') continue;
          const r = sanitizeMediaRating(it.rating, {
            source: it.source,
            isSeries: ['series', 'cartoon-series', 'anime-series', 'show'].includes(normalizeCatalogMediaType(it)),
            allowExactTen: false
          });
          if (r <= 0 || r >= 10) continue;
          const tNorm = normalizeCatalogSearchText(it.title || it.original_title || '');
          if (!tNorm) continue;
          const mt = normalizeCatalogMediaType(it);
          const key = `${tNorm}::${mt}`;
          if (!ratingLookup.has(key) || r > ratingLookup.get(key)) {
            ratingLookup.set(key, r);
          }
          if (!titleOnlyLookup.has(tNorm) || r > titleOnlyLookup.get(tNorm)) {
            titleOnlyLookup.set(tNorm, r);
          }
        }
      }

      if (ratingLookup.size > 0) {
        const zeroRows = db.prepare(
          'SELECT canonical_key, media_type, primary_source, title_norm, original_title_norm FROM media_catalog_items WHERE rating <= 0 AND rating_kp <= 0 AND rating_imdb <= 0'
        ).all();
        const updBackfill = db.prepare(
          'UPDATE media_catalog_items SET rating = ? WHERE canonical_key = ? AND media_type = ?'
        );
        const selFull = db.prepare(
          'SELECT * FROM media_catalog_items WHERE canonical_key = ? AND media_type = ?'
        );
        for (const zr of zeroRows) {
          const tKey = `${zr.title_norm}::${zr.media_type}`;
          const oKey = zr.original_title_norm ? `${zr.original_title_norm}::${zr.media_type}` : '';
          const matchedR = ratingLookup.get(tKey)
            || (oKey ? ratingLookup.get(oKey) : 0)
            || titleOnlyLookup.get(zr.title_norm)
            || (zr.original_title_norm ? titleOnlyLookup.get(zr.original_title_norm) : 0)
            || 0;
          const isSeriesRow = ['series', 'cartoon-series', 'anime-series', 'show'].includes(zr.media_type);
          const isFfSeriesInt = String(zr.primary_source || '').toLowerCase() === 'fanfilm4k' && isSeriesRow && Number.isInteger(matchedR);
          if (matchedR > 0 && matchedR < 10 && !isFfSeriesInt) {
            updBackfill.run(matchedR, zr.canonical_key, zr.media_type);
            backfilledRatings++;
            const fullRow = selFull.get(zr.canonical_key, zr.media_type);
            if (fullRow) rowsToSync.push(fullRow);
          }
        }
      }
    }

    const cDel = db.prepare("DELETE FROM media_cache WHERE cache_key LIKE 'catalog_v3_%'").run();
    purgedCache = Number(cDel?.changes || 0);

    if (startedTx) {
      db.exec('COMMIT');
      startedTx = false;
    }
  } catch (err) {
    if (startedTx) {
      try { db.exec('ROLLBACK'); } catch (_) { /* storm-monolith handled */ void _; }
    }
    console.warn('[STORM DB] repairCatalogRatingsAndQuality error:', err?.message || err);
  }

  if (!isTestRunner) {
    try {
      mariaRepairCatalogRatingsAndQuality(currentYear);
    } catch (mErr) {
      console.warn('[MariaDB 10] repairCatalogRatingsAndQuality error:', mErr?.message || mErr);
    }
    if (rowsToSync.length > 0) {
      try {
        mariaUpsertCatalogItems(rowsToSync);
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  }

  return { healedRatings, healedQuality, backfilledRatings, purgedCache };
}

export function getCatalogSyncState(syncKey) {
  const key = String(syncKey || '').trim();
  if (!key) return null;
  const row = db.prepare('SELECT * FROM media_catalog_sync_state WHERE sync_key = ?').get(key);
  if (!row) return null;
  return {
    sync_key: row.sync_key,
    last_page_synced: Number(row.last_page_synced) || 0,
    freshness_page: Number.isFinite(Number(row.freshness_page)) ? Math.max(0, Number(row.freshness_page)) : 0,
    backfill_page: Number.isFinite(Number(row.backfill_page)) ? Math.max(0, Number(row.backfill_page)) : 0,
    remote_total_pages: Number(row.remote_total_pages) || 0,
    last_success_at: Number(row.last_success_at) || 0,
    last_fresh_at: Number(row.last_fresh_at) || 0,
    last_error: row.last_error || '',
    consecutive_errors: Number(row.consecutive_errors) || 0,
    next_run_at: Number(row.next_run_at) || 0
  };
}

export function updateCatalogSyncState(syncKey, patch = {}) {
  const key = String(syncKey || '').trim().slice(0, 191);
  if (!key) return null;
  const existing = getCatalogSyncState(key) || {
    sync_key: key,
    last_page_synced: 0,
    freshness_page: 0,
    backfill_page: 0,
    remote_total_pages: 0,
    last_success_at: 0,
    last_fresh_at: 0,
    last_error: '',
    consecutive_errors: 0,
    next_run_at: 0
  };
  const next = {
    sync_key: key,
    last_page_synced: patch.last_page_synced !== undefined ? (parseInt(patch.last_page_synced, 10) || 0) : existing.last_page_synced,
    freshness_page: patch.freshness_page !== undefined ? Math.max(0, parseInt(patch.freshness_page, 10) || 0) : existing.freshness_page,
    backfill_page: patch.backfill_page !== undefined ? Math.max(0, parseInt(patch.backfill_page, 10) || 0) : existing.backfill_page,
    remote_total_pages: patch.remote_total_pages !== undefined ? (parseInt(patch.remote_total_pages, 10) || 0) : existing.remote_total_pages,
    last_success_at: patch.last_success_at !== undefined ? (Number(patch.last_success_at) || 0) : existing.last_success_at,
    last_fresh_at: patch.last_fresh_at !== undefined ? (Number(patch.last_fresh_at) || 0) : existing.last_fresh_at,
    last_error: patch.last_error !== undefined ? String(patch.last_error || '') : existing.last_error,
    consecutive_errors: patch.consecutive_errors !== undefined ? (parseInt(patch.consecutive_errors, 10) || 0) : existing.consecutive_errors,
    next_run_at: patch.next_run_at !== undefined ? (Number(patch.next_run_at) || 0) : existing.next_run_at
  };

  db.prepare(`
    INSERT INTO media_catalog_sync_state (
      sync_key, last_page_synced, freshness_page, backfill_page, remote_total_pages,
      last_success_at, last_fresh_at, last_error, consecutive_errors, next_run_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(sync_key) DO UPDATE SET
      last_page_synced = excluded.last_page_synced,
      freshness_page = excluded.freshness_page,
      backfill_page = excluded.backfill_page,
      remote_total_pages = excluded.remote_total_pages,
      last_success_at = excluded.last_success_at,
      last_fresh_at = excluded.last_fresh_at,
      last_error = excluded.last_error,
      consecutive_errors = excluded.consecutive_errors,
      next_run_at = excluded.next_run_at
  `).run(
    next.sync_key,
    next.last_page_synced,
    next.freshness_page,
    next.backfill_page,
    next.remote_total_pages,
    next.last_success_at,
    next.last_fresh_at,
    next.last_error,
    next.consecutive_errors,
    next.next_run_at
  );

  return next;
}
