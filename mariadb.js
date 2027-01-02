import './env-loader.js';
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { sanitizeMediaRating, normalizeQualityTier } from './services/quality-intel.js';

const IS_TEST_RUNTIME = Boolean(
  process.env.NODE_ENV === 'test' ||
  process.env.NODE_TEST_CONTEXT ||
  process.execArgv.includes('--test') ||
  process.argv.some(a => typeof a === 'string' && a.includes('.test.'))
);

let pool = null;
let activeHost = null;
let isConnected = false;
let syncInProgress = false;
let isInitialSync = true;
let initInFlightPromise = null;
let mariaWriteQueue = Promise.resolve();
let lastFailedInitAt = 0;
let lastInitError = null;
let lastSyncAt = 0;
let lastSyncError = null;
let emptyPassLogged = false;
const INIT_RETRY_COOLDOWN_MS = 60 * 1000;
export const ROOM_INACTIVITY_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeIdentity(value) {
  return String(value || '').trim().normalize('NFC').toLowerCase();
}

function buildMariaDbConfig() {
  return {
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'stormmultimedia',
    waitForConnections: true,
    connectionLimit: 25,
    maxIdle: 15,
    idleTimeout: 60000,
    queueLimit: 0,
    connectTimeout: 2500,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
  };
}

function runSqliteTransaction(sqliteDb, fn) {
  let inTx = false;
  try {
    sqliteDb.exec('BEGIN IMMEDIATE');
    inTx = true;
    fn();
    sqliteDb.exec('COMMIT');
    inTx = false;
  } catch (err) {
    if (inTx) {
      try { sqliteDb.exec('ROLLBACK'); } catch (_) { /* storm-monolith handled */ void _; }
    }
    throw err;
  }
}

function mergeJsonArrayByKey(rawA, rawB, keyFn) {
  const arrA = (() => { try { return JSON.parse(rawA || '[]'); } catch { return []; } })();
  const arrB = (() => { try { return JSON.parse(rawB || '[]'); } catch { return []; } })();
  const map = new Map();
  for (const item of [...(Array.isArray(arrA) ? arrA : []), ...(Array.isArray(arrB) ? arrB : [])]) {
    if (!item) continue;
    const k = keyFn(item);
    if (k && !map.has(k)) map.set(k, item);
  }
  return JSON.stringify(Array.from(map.values()));
}

function stripBlacklistedKvSettingsJson(rawJson) {
  if (!rawJson) return '{}';
  try {
    const obj = typeof rawJson === 'string' ? JSON.parse(rawJson || '{}') : { ...rawJson };
    if (obj && typeof obj === 'object' && obj.kv_store && typeof obj.kv_store === 'object') {
      delete obj.kv_store.storm_local_bookmarks;
    }
    return JSON.stringify(obj || {});
  } catch (_) {
    return typeof rawJson === 'string' ? rawJson : '{}';
  }
}

function mergeUserSettingsJson(mariaJson, localJson) {
  const mRaw = mariaJson || '{}';
  const lRaw = localJson || '{}';
  try {
    const mSet = JSON.parse(mRaw);
    const lSet = JSON.parse(lRaw);
    const mTime = Number(mSet._updated_at) || 0;
    const lTime = Number(lSet._updated_at) || 0;
    const localWasNewer = lTime > mTime;
    const baseSet = localWasNewer ? { ...mSet, ...lSet } : { ...lSet, ...mSet };
    baseSet.kv_store = localWasNewer
      ? { ...(mSet.kv_store || {}), ...(lSet.kv_store || {}) }
      : { ...(lSet.kv_store || {}), ...(mSet.kv_store || {}) };

    // P0-1210: Никогда не реинжектируем устаревший усеченный storm_local_bookmarks
    if (baseSet.kv_store && typeof baseSet.kv_store === 'object') {
      delete baseSet.kv_store.storm_local_bookmarks;
    }

    const mClearedAt = Number(mSet.historyClearedAt) || 0;
    const lClearedAt = Number(lSet.historyClearedAt) || 0;
    if (mClearedAt > 0 || lClearedAt > 0) {
      baseSet.historyClearedAt = Math.max(mClearedAt, lClearedAt);
    }

    if (lSet.kv_store?.storm_dismissed_continue_v1 || mSet.kv_store?.storm_dismissed_continue_v1) {
      baseSet.kv_store.storm_dismissed_continue_v1 = mergeJsonArrayByKey(
        lSet.kv_store?.storm_dismissed_continue_v1,
        mSet.kv_store?.storm_dismissed_continue_v1,
        it => `${it.id || ''}_${it.tKey || ''}`
      );
    }
    if (lSet.kv_store?.storm_toasted_achievements_v1 || mSet.kv_store?.storm_toasted_achievements_v1) {
      baseSet.kv_store.storm_toasted_achievements_v1 = mergeJsonArrayByKey(
        lSet.kv_store?.storm_toasted_achievements_v1,
        mSet.kv_store?.storm_toasted_achievements_v1,
        it => String(it)
      );
    }
    if (mTime > 0 || lTime > 0) {
      baseSet._updated_at = Math.max(mTime, lTime);
    }
    const mergedJson = JSON.stringify(baseSet);
    return {
      mergedJson,
      localWasNewer,
      changedFromMaria: mergedJson !== mRaw
    };
  } catch (_) {
    return {
      mergedJson: stripBlacklistedKvSettingsJson(mRaw || lRaw || '{}'),
      localWasNewer: false,
      changedFromMaria: false
    };
  }
}

function chooseMergedPassword(mUser, lUser) {
  const mHash = String(mUser.password_hash || '').trim();
  const lHash = String(lUser.password_hash || '').trim();
  const mPwTs = Number(mUser.password_updated_at) || 0;
  const lPwTs = Number(lUser.password_updated_at) || 0;

  if (lPwTs > mPwTs && lHash) {
    return { password_hash: lHash, password_updated_at: lPwTs, localWon: true };
  }
  if (mPwTs > lPwTs && mHash) {
    return { password_hash: mHash, password_updated_at: mPwTs, localWon: false };
  }
  if (mHash === lHash) {
    return { password_hash: mHash || lHash, password_updated_at: Math.max(mPwTs, lPwTs), localWon: false };
  }
  // Same timestamp (e.g. both legacy 0) but different hashes: prefer stronger scrypt over legacy pbkdf2/salt:hash
  const lIsScrypt = lHash.startsWith('scrypt$');
  const mIsScrypt = mHash.startsWith('scrypt$');
  if (lIsScrypt && !mIsScrypt) {
    return { password_hash: lHash, password_updated_at: Math.max(lPwTs, mPwTs, Date.now()), localWon: true };
  }
  if (mIsScrypt && !lIsScrypt) {
    return { password_hash: mHash, password_updated_at: Math.max(lPwTs, mPwTs), localWon: false };
  }
  return { password_hash: mHash || lHash, password_updated_at: Math.max(mPwTs, lPwTs), localWon: false };
}

function remapLocalUserIdInSqlite(sqliteDb, oldId, newId) {
  if (!oldId || !newId || Number(oldId) === Number(newId)) return;
  const simpleTables = ['sessions', 'custom_lists', 'reviews'];
  for (const tbl of simpleTables) {
    try {
      sqliteDb.prepare(`UPDATE OR IGNORE ${tbl} SET user_id = ? WHERE user_id = ?`).run(newId, oldId);
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  // Перед UPDATE OR IGNORE удаляем устаревшие строки у newId, если у oldId есть более свежий updated_at
  try {
    sqliteDb.prepare(`
      DELETE FROM bookmarks
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1 FROM bookmarks AS old_b
          WHERE old_b.user_id = ?
            AND old_b.media_id = bookmarks.media_id
            AND old_b.source = bookmarks.source
            AND COALESCE(old_b.updated_at, 0) > COALESCE(bookmarks.updated_at, 0)
        )
    `).run(newId, oldId);
  } catch (_) { /* storm-monolith handled */ void _; }

  try {
    sqliteDb.prepare(`
      DELETE FROM watch_history
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1 FROM watch_history AS old_h
          WHERE old_h.user_id = ?
            AND old_h.media_id = watch_history.media_id
            AND old_h.source = watch_history.source
            AND COALESCE(old_h.season, 1) = COALESCE(watch_history.season, 1)
            AND COALESCE(old_h.episode, 1) = COALESCE(watch_history.episode, 1)
            AND COALESCE(old_h.updated_at, 0) > COALESCE(watch_history.updated_at, 0)
        )
    `).run(newId, oldId);
  } catch (_) { /* storm-monolith handled */ void _; }

  try {
    sqliteDb.prepare(`
      DELETE FROM release_subscriptions
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1 FROM release_subscriptions AS old_s
          WHERE old_s.user_id = ?
            AND old_s.media_id = release_subscriptions.media_id
            AND old_s.source = release_subscriptions.source
            AND COALESCE(old_s.updated_at, 0) > COALESCE(release_subscriptions.updated_at, 0)
        )
    `).run(newId, oldId);
  } catch (_) { /* storm-monolith handled */ void _; }

  try {
    sqliteDb.prepare(`
      DELETE FROM user_achievements
      WHERE user_id = ?
        AND EXISTS (
          SELECT 1 FROM user_achievements AS old_a
          WHERE old_a.user_id = ?
            AND old_a.achievement_id = user_achievements.achievement_id
            AND (
              COALESCE(old_a.unlocked, 0) > COALESCE(user_achievements.unlocked, 0)
              OR (
                COALESCE(old_a.unlocked, 0) = COALESCE(user_achievements.unlocked, 0)
                AND COALESCE(old_a.progress, 0) > COALESCE(user_achievements.progress, 0)
              )
            )
        )
    `).run(newId, oldId);
  } catch (_) { /* storm-monolith handled */ void _; }

  const uniqueTables = ['bookmarks', 'watch_history', 'review_likes', 'user_achievements', 'release_subscriptions'];
  for (const tbl of uniqueTables) {
    try {
      sqliteDb.prepare(`UPDATE OR IGNORE ${tbl} SET user_id = ? WHERE user_id = ?`).run(newId, oldId);
      sqliteDb.prepare(`DELETE FROM ${tbl} WHERE user_id = ?`).run(oldId);
    } catch (_) { /* storm-monolith handled */ void _; }
  }
}

/**
 * Инициализация пула соединений MariaDB 10 с автоматическим переключением хостов,
 * защитой от параллельного шторма подключений (single-flight) и кулдауном 60 сек.
 */
export async function initMariaDb(force = false) {
  if (IS_TEST_RUNTIME || process.env.STORM_DISABLE_MARIADB === '1') return null;
  if (pool && isConnected) return pool;
  if (initInFlightPromise) return initInFlightPromise;
  if (!force && lastFailedInitAt > 0 && (Date.now() - lastFailedInitAt) < INIT_RETRY_COOLDOWN_MS) {
    return null;
  }

  const dbConfig = buildMariaDbConfig();
  if (!dbConfig.password && !process.env.DB_ALLOW_EMPTY_PASS) {
    lastInitError = 'DB_PASS is empty; MariaDB sync disabled - SQLite-only mode';
    if (!emptyPassLogged) {
      emptyPassLogged = true;
      console.error('[MariaDB 10] DB_PASS is empty; MariaDB sync disabled - SQLite-only mode');
    }
    isConnected = false;
    return null;
  }

  initInFlightPromise = (async () => {
    let isInsideDocker = false;
    try {
      isInsideDocker = fs.existsSync('/.dockerenv');
    } catch (_) { /* storm-monolith handled */ void _; }

    const candidateHosts = [
      process.env.DB_HOST || (isInsideDocker ? 'host.docker.internal' : '127.0.0.1'),
      process.env.DB_HOST_FALLBACK || '',
      ...(isInsideDocker ? ['host.docker.internal'] : [])
    ];

    const uniqueHosts = Array.from(new Set(candidateHosts.map(h => String(h || '').trim()).filter(Boolean)));
    const hostErrors = [];

    for (const host of uniqueHosts) {
      let candidatePool = null;
      try {
        candidatePool = mysql.createPool({
          ...dbConfig,
          host
        });

        const [rows] = await candidatePool.query('SELECT 1 AS ok');
        if (rows && rows.length > 0) {
          pool = candidatePool;
          activeHost = host;
          isConnected = true;
          lastFailedInitAt = 0;
          lastInitError = null;
          emptyPassLogged = false;
          try {
            // 1. Гарантия существования таблицы users и корректных колонок для паролей и Unicode-поиска
            await candidatePool.query(`
              CREATE TABLE IF NOT EXISTS users (
                id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                username VARCHAR(191) NOT NULL,
                username_norm VARCHAR(191) NULL,
                email VARCHAR(191) NOT NULL,
                email_norm VARCHAR(191) NULL,
                password_hash VARCHAR(255) NOT NULL,
                password_updated_at BIGINT NOT NULL DEFAULT 0,
                avatar LONGTEXT NULL,
                role VARCHAR(50) NOT NULL DEFAULT 'user',
                settings_json LONGTEXT NULL,
                created_at BIGINT NOT NULL,
                PRIMARY KEY (id),
                UNIQUE KEY uq_users_username (username),
                UNIQUE KEY uq_users_email (email),
                KEY idx_users_username_norm (username_norm),
                KEY idx_users_email_norm (email_norm)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);

            const [pwCols] = await candidatePool.query("SHOW COLUMNS FROM users LIKE 'password_hash'");
            if (pwCols && pwCols.length > 0) {
              const colType = String(pwCols[0].Type || '').toLowerCase();
              const lenMatch = colType.match(/^(?:var)?char\((\d+)\)/);
              if (lenMatch && parseInt(lenMatch[1], 10) < 255) {
                await candidatePool.query('ALTER TABLE users MODIFY password_hash VARCHAR(255) NOT NULL');
                console.log(`[MariaDB 10] Расширена колонка users.password_hash (${colType} -> VARCHAR(255))`);
              }
            }

            const [uNormCols] = await candidatePool.query("SHOW COLUMNS FROM users LIKE 'username_norm'");
            if (!uNormCols || uNormCols.length === 0) {
              await candidatePool.query('ALTER TABLE users ADD COLUMN username_norm VARCHAR(191) NULL');
              console.log('[MariaDB 10] Добавлена колонка users.username_norm');
            }

            const [eNormCols] = await candidatePool.query("SHOW COLUMNS FROM users LIKE 'email_norm'");
            if (!eNormCols || eNormCols.length === 0) {
              await candidatePool.query('ALTER TABLE users ADD COLUMN email_norm VARCHAR(191) NULL');
              console.log('[MariaDB 10] Добавлена колонка users.email_norm');
            }

            const [pwUpdCols] = await candidatePool.query("SHOW COLUMNS FROM users LIKE 'password_updated_at'");
            if (!pwUpdCols || pwUpdCols.length === 0) {
              await candidatePool.query('ALTER TABLE users ADD COLUMN password_updated_at BIGINT NOT NULL DEFAULT 0');
              console.log('[MariaDB 10] Добавлена колонка users.password_updated_at');
            }

            // Безопасный backfill username_norm / email_norm в MariaDB через Unicode NFC lowercase
            try {
              const [missingNorms] = await candidatePool.query(
                "SELECT id, username, email FROM users WHERE username_norm IS NULL OR username_norm = '' OR email_norm IS NULL OR email_norm = ''"
              );
              for (const row of (missingNorms || [])) {
                await candidatePool.query(
                  'UPDATE users SET username_norm = ?, email_norm = ? WHERE id = ?',
                  [normalizeIdentity(row.username), normalizeIdentity(row.email), row.id]
                );
              }
            } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }

            const [cols] = await candidatePool.query("SHOW COLUMNS FROM bookmarks LIKE 'watched_episodes_json'");
            if (!cols || cols.length === 0) {
              await candidatePool.query('ALTER TABLE bookmarks ADD COLUMN watched_episodes_json LONGTEXT NULL');
              console.log('[MariaDB 10] Добавлена колонка bookmarks.watched_episodes_json');
            }
            const [whCols] = await candidatePool.query("SHOW COLUMNS FROM watch_history LIKE 'real_watched_seconds'");
            if (!whCols || whCols.length === 0) {
              await candidatePool.query('ALTER TABLE watch_history ADD COLUMN real_watched_seconds INT DEFAULT 0');
              console.log('[MariaDB 10] Добавлена колонка watch_history.real_watched_seconds');
            }
            const [whDevCols] = await candidatePool.query("SHOW COLUMNS FROM watch_history LIKE 'device_name'");
            if (!whDevCols || whDevCols.length === 0) {
              await candidatePool.query('ALTER TABLE watch_history ADD COLUMN device_name VARCHAR(128) NULL');
              console.log('[MariaDB 10] Добавлена колонка watch_history.device_name');
            }
            const [clShareCols] = await candidatePool.query("SHOW COLUMNS FROM custom_lists LIKE 'share_uuid'");
            if (!clShareCols || clShareCols.length === 0) {
              await candidatePool.query('ALTER TABLE custom_lists ADD COLUMN share_uuid VARCHAR(64) NULL');
              console.log('[MariaDB 10] Добавлена колонка custom_lists.share_uuid');
            }
            const [clCoverCols] = await candidatePool.query("SHOW COLUMNS FROM custom_lists LIKE 'cover_url'");
            if (!clCoverCols || clCoverCols.length === 0) {
              await candidatePool.query('ALTER TABLE custom_lists ADD COLUMN cover_url TEXT NULL');
              console.log('[MariaDB 10] Добавлена колонка custom_lists.cover_url');
            }
            const [clSortCols] = await candidatePool.query("SHOW COLUMNS FROM custom_lists LIKE 'sort_order'");
            if (!clSortCols || clSortCols.length === 0) {
              await candidatePool.query('ALTER TABLE custom_lists ADD COLUMN sort_order INT NOT NULL DEFAULT 0');
              console.log('[MariaDB 10] Добавлена колонка custom_lists.sort_order');
            }
            const [cliSortCols] = await candidatePool.query("SHOW COLUMNS FROM custom_list_items LIKE 'sort_order'");
            if (!cliSortCols || cliSortCols.length === 0) {
              await candidatePool.query('ALTER TABLE custom_list_items ADD COLUMN sort_order INT NOT NULL DEFAULT 0');
              console.log('[MariaDB 10] Добавлена колонка custom_list_items.sort_order');
            }
            const [sessCols] = await candidatePool.query("SHOW COLUMNS FROM sessions LIKE 'last_active_at'");
            if (!sessCols || sessCols.length === 0) {
              await candidatePool.query('ALTER TABLE sessions ADD COLUMN last_active_at BIGINT NULL');
              await candidatePool.query('ALTER TABLE sessions ADD COLUMN ip_address VARCHAR(64) NULL');
              await candidatePool.query('ALTER TABLE sessions ADD COLUMN user_agent VARCHAR(512) NULL');
              await candidatePool.query('ALTER TABLE sessions ADD COLUMN device_name VARCHAR(128) NULL');
              await candidatePool.query('ALTER TABLE sessions ADD COLUMN created_at BIGINT NULL');
              console.log('[MariaDB 10] Добавлены колонки расширенной телеметрии в sessions');
            }
            await candidatePool.query(`
              CREATE TABLE IF NOT EXISTS watch_rooms (
                room_id VARCHAR(100) NOT NULL,
                name VARCHAR(255) NOT NULL,
                host_id INT UNSIGNED NULL,
                host_name VARCHAR(255) NOT NULL,
                current_media_json LONGTEXT NULL,
                is_playing TINYINT(1) NOT NULL DEFAULT 0,
                \`current_time\` DOUBLE NOT NULL DEFAULT 0.0,
                is_private TINYINT(1) NOT NULL DEFAULT 0,
                is_locked TINYINT(1) NOT NULL DEFAULT 0,
                control_mode VARCHAR(32) NOT NULL DEFAULT 'host_only',
                host_secret_hash VARCHAR(128) NOT NULL DEFAULT '',
                created_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL,
                PRIMARY KEY (room_id),
                KEY idx_watch_rooms_updated (updated_at)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
            const [wrPrivCols] = await candidatePool.query("SHOW COLUMNS FROM watch_rooms LIKE 'is_private'");
            if (!wrPrivCols || wrPrivCols.length === 0) {
              await candidatePool.query('ALTER TABLE watch_rooms ADD COLUMN is_private TINYINT(1) NOT NULL DEFAULT 0');
              console.log('[MariaDB 10] Добавлена колонка watch_rooms.is_private');
            }
            const [wrLockCols] = await candidatePool.query("SHOW COLUMNS FROM watch_rooms LIKE 'is_locked'");
            if (!wrLockCols || wrLockCols.length === 0) {
              await candidatePool.query('ALTER TABLE watch_rooms ADD COLUMN is_locked TINYINT(1) NOT NULL DEFAULT 0');
              console.log('[MariaDB 10] Добавлена колонка watch_rooms.is_locked');
            }
            const [wrModeCols] = await candidatePool.query("SHOW COLUMNS FROM watch_rooms LIKE 'control_mode'");
            if (!wrModeCols || wrModeCols.length === 0) {
              await candidatePool.query("ALTER TABLE watch_rooms ADD COLUMN control_mode VARCHAR(32) NOT NULL DEFAULT 'host_only'");
              console.log('[MariaDB 10] Добавлена колонка watch_rooms.control_mode');
            }
            const [wrSecretCols] = await candidatePool.query("SHOW COLUMNS FROM watch_rooms LIKE 'host_secret_hash'");
            if (!wrSecretCols || wrSecretCols.length === 0) {
              await candidatePool.query("ALTER TABLE watch_rooms ADD COLUMN host_secret_hash VARCHAR(128) NOT NULL DEFAULT ''");
              console.log('[MariaDB 10] Добавлена колонка watch_rooms.host_secret_hash');
            }
            await candidatePool.query(`
              CREATE TABLE IF NOT EXISTS release_subscriptions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                media_id VARCHAR(128) NOT NULL,
                source VARCHAR(64) NOT NULL DEFAULT 'tmdb',
                title VARCHAR(255) NOT NULL,
                poster_url TEXT NULL,
                media_type VARCHAR(32) DEFAULT 'movie',
                notify_web TINYINT(1) DEFAULT 1,
                notify_telegram TINYINT(1) DEFAULT 1,
                telegram_chat_id VARCHAR(128) NULL,
                last_notified_state VARCHAR(64) DEFAULT 'pending',
                notification_message TEXT NULL,
                created_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL,
                UNIQUE KEY uniq_user_media_sub (user_id, media_id, source),
                KEY idx_release_subs_user_state (user_id, last_notified_state)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
            await candidatePool.query(`
              CREATE TABLE IF NOT EXISTS media_catalog_items (
                canonical_key VARCHAR(191) NOT NULL,
                media_type VARCHAR(32) NOT NULL,
                primary_id VARCHAR(191) NOT NULL,
                primary_source VARCHAR(64) NOT NULL,
                title VARCHAR(500) NOT NULL,
                title_norm VARCHAR(191) NOT NULL,
                original_title VARCHAR(500) NOT NULL DEFAULT '',
                original_title_norm VARCHAR(191) NOT NULL DEFAULT '',
                premiere_year SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                latest_season_year SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                release_date VARCHAR(32) NOT NULL DEFAULT '',
                poster_url TEXT NULL,
                backdrop_url TEXT NULL,
                poster_verified TINYINT(1) NOT NULL DEFAULT 0,
                rating DOUBLE NOT NULL DEFAULT 0.0,
                rating_kp DOUBLE NOT NULL DEFAULT 0.0,
                rating_imdb DOUBLE NOT NULL DEFAULT 0.0,
                popularity DOUBLE NOT NULL DEFAULT 0.0,
                vote_count INT UNSIGNED NOT NULL DEFAULT 0,
                genres_json TEXT NULL,
                countries_json TEXT NULL,
                source_ids_json TEXT NULL,
                tmdb_id VARCHAR(64) NOT NULL DEFAULT '',
                kp_id VARCHAR(64) NOT NULL DEFAULT '',
                lift_id VARCHAR(64) NOT NULL DEFAULT '',
                fanfilm_url TEXT NULL,
                anilibria_id VARCHAR(64) NOT NULL DEFAULT '',
                anixart_id VARCHAR(64) NOT NULL DEFAULT '',
                quality_tier VARCHAR(32) NOT NULL DEFAULT 'unknown',
                quality_badge VARCHAR(64) NOT NULL DEFAULT '',
                is_verified_4k TINYINT(1) NOT NULL DEFAULT 0,
                is_cam_or_ts TINYINT(1) NOT NULL DEFAULT 0,
                is_upcoming TINYINT(1) NOT NULL DEFAULT 0,
                seasons_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                description TEXT NULL,
                category_flags INT UNSIGNED NOT NULL DEFAULT 0,
                payload_json LONGTEXT NULL,
                synced_at BIGINT NOT NULL,
                updated_at BIGINT NOT NULL,
                PRIMARY KEY (canonical_key, media_type),
                KEY idx_mci_type_year_pop (media_type, is_upcoming, premiere_year, popularity),
                KEY idx_mci_new (is_upcoming, premiere_year, release_date, popularity),
                KEY idx_mci_title_norm (title_norm),
                KEY idx_mci_synced (synced_at)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
            await candidatePool.query(`
              CREATE TABLE IF NOT EXISTS media_catalog_sync_state (
                sync_key VARCHAR(191) NOT NULL,
                last_page_synced INT NOT NULL DEFAULT 0,
                remote_total_pages INT NOT NULL DEFAULT 0,
                last_success_at BIGINT NOT NULL DEFAULT 0,
                last_error TEXT NULL,
                consecutive_errors INT NOT NULL DEFAULT 0,
                next_run_at BIGINT NOT NULL DEFAULT 0,
                PRIMARY KEY (sync_key)
              ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
            const ensureMariaIndex = async (table, indexName, columnsSql) => {
              try {
                const [idxRows] = await candidatePool.query(`SHOW INDEX FROM \`${table}\` WHERE Key_name = ?`, [indexName]);
                if (!idxRows || idxRows.length === 0) {
                  await candidatePool.query(`ALTER TABLE \`${table}\` ADD INDEX \`${indexName}\` (${columnsSql})`);
                }
              } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
            };
            await ensureMariaIndex('users', 'idx_users_username_norm', 'username_norm');
            await ensureMariaIndex('users', 'idx_users_email_norm', 'email_norm');
            await ensureMariaIndex('custom_lists', 'idx_custom_lists_share_uuid', 'share_uuid');
            await ensureMariaIndex('sessions', 'idx_sessions_expires', 'expires_at');
            await ensureMariaIndex('watch_rooms', 'idx_watch_rooms_updated', 'updated_at');
            await ensureMariaIndex('release_subscriptions', 'idx_release_subs_user_state', 'user_id, last_notified_state');
          } catch (migErr) {
            console.warn('[MariaDB 10] Проверка миграции таблиц:', migErr.message);
          }
          try {
            await candidatePool.query("DELETE FROM media_cache WHERE cache_key LIKE 'catalog_v4_%' OR cache_key LIKE 'tmdb_upcoming_v2_%'");
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
          console.log(`[MariaDB 10] Успешное подключение к базе данных '${dbConfig.database}' на ${host}:${dbConfig.port}`);
          return pool;
        }
        await candidatePool.end().catch(() => {});
      } catch (err) {
        if (candidatePool) {
          await candidatePool.end().catch(() => {});
        }
        const reason = err.code || err.message || 'connect failed';
        hostErrors.push(`${host}:${dbConfig.port} (${reason})`);
        if (lastFailedInitAt === 0) {
          console.warn(`[MariaDB 10] Хост ${host}:${dbConfig.port} недоступен (${reason}). Пробуем следующий...`);
        }
      }
    }

    lastInitError = hostErrors.length > 0
      ? `MariaDB hosts unreachable: ${hostErrors.join(', ')}`
      : 'No MariaDB hosts configured';
    if (lastFailedInitAt === 0) {
      console.warn('[MariaDB 10] Внимание: ни один из хостов MariaDB не ответил. Задействован автономный SQLite режим.');
    }
    lastFailedInitAt = Date.now();
    isConnected = false;
    return null;
  })();

  try {
    return await initInFlightPromise;
  } finally {
    initInFlightPromise = null;
  }
}

export function getMariaDbPool() {
  return pool;
}

export function isMariaDbActive() {
  return isConnected && pool !== null;
}

export function getMariaDbHost() {
  return activeHost;
}

export function getMariaDbDiagnostics() {
  return {
    connected: isConnected && pool !== null,
    activeHost,
    lastInitError,
    lastFailedInitAt,
    lastSyncAt,
    lastSyncError,
    syncInProgress,
    hasPassword: Boolean(process.env.DB_PASS),
    configuredHost: process.env.DB_HOST || '127.0.0.1',
    configuredFallbackHost: process.env.DB_HOST_FALLBACK || null,
    database: process.env.DB_NAME || 'stormmultimedia',
    port: parseInt(process.env.DB_PORT || '3306', 10)
  };
}

/**
 * Асинхронный read-through поиск пользователя в MariaDB при промахе SQLite (P0-1006)
 */
export async function lookupUserFromMariaDb(login) {
  if (IS_TEST_RUNTIME || !login || !isMariaDbActive()) return null;
  const norm = normalizeIdentity(login);
  if (!norm) return null;
  try {
    const [rows] = await pool.query(
      `SELECT * FROM users
       WHERE username_norm = ? OR email_norm = ? OR LOWER(username) = ? OR LOWER(email) = ?
       LIMIT 1`,
      [norm, norm, norm, norm]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  } catch (err) {
    console.warn('[MariaDB Lookup] Ошибка поиска пользователя:', err.code || err.message);
    return null;
  }
}

/**
 * Асинхронный read-through поиск активной сессии и пользователя в MariaDB при промахе SQLite (P0-1006)
 */
export async function lookupSessionFromMariaDb(token) {
  if (IS_TEST_RUNTIME || !token || typeof token !== 'string' || !isMariaDbActive()) return null;
  try {
    const now = Date.now();
    const [rows] = await pool.query(
      `SELECT
         s.token, s.user_id, s.expires_at, s.ip_address, s.user_agent, s.device_name, s.last_active_at, s.created_at,
         u.id AS u_id, u.username, u.username_norm, u.email, u.email_norm, u.password_hash, u.password_updated_at,
         u.avatar, u.role, u.created_at AS u_created_at, u.settings_json
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?
       LIMIT 1`,
      [token, now]
    );
    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    return {
      session: {
        token: r.token,
        user_id: Number(r.user_id),
        expires_at: Number(r.expires_at),
        ip_address: r.ip_address || null,
        user_agent: r.user_agent || null,
        device_name: r.device_name || null,
        last_active_at: r.last_active_at ? Number(r.last_active_at) : null,
        created_at: r.created_at ? Number(r.created_at) : null
      },
      user: {
        id: Number(r.u_id),
        username: r.username,
        username_norm: r.username_norm || normalizeIdentity(r.username),
        email: r.email,
        email_norm: r.email_norm || normalizeIdentity(r.email),
        password_hash: r.password_hash,
        password_updated_at: Number(r.password_updated_at) || 0,
        avatar: r.avatar || null,
        role: r.role || 'user',
        created_at: Number(r.u_created_at) || now,
        settings_json: r.settings_json || '{}'
      }
    };
  } catch (err) {
    console.warn('[MariaDB Lookup] Ошибка поиска сессии:', err.code || err.message);
    return null;
  }
}

/**
 * Безопасное выполнение запроса к MariaDB с логированием и перехватом ошибок
 */
export async function queryMariaDb(sql, params = []) {
  if (IS_TEST_RUNTIME) return null;
  if (!pool || !isConnected) {
    if (lastFailedInitAt === 0 || (Date.now() - lastFailedInitAt) >= INIT_RETRY_COOLDOWN_MS) {
      try {
        await initMariaDb();
      } catch (_) { /* storm-monolith handled */ void _; }
    }
  }
  const active = pool;
  if (!active || !isConnected) return null;

  try {
    const cleanParams = params.map(p => (p === undefined ? null : p));
    const [result] = await active.query(sql, cleanParams);
    return result;
  } catch (err) {
    console.error(`[MariaDB Error] Ошибка запроса (${err.code || err.message}):`, err.sqlMessage || err.message);
    if (err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST' || err.code === 'ECONNRESET') {
      isConnected = false;
      if (!IS_TEST_RUNTIME) setTimeout(() => initMariaDb().catch(() => {}), 5000).unref();
    }
    return null;
  }
}

/**
 * Строго упорядоченная FIFO-очередь записи/удаления в MariaDB 10,
 * исключающая гонки параллельных TCP-соединений пула (например INSERT -> мгновенный DELETE)
 */
export function enqueueMariaDbWrite(sql, params = []) {
  mariaWriteQueue = mariaWriteQueue
    .then(() => queryMariaDb(sql, params))
    .catch(() => null);
  return mariaWriteQueue;
}

/**
 * Полноценная двусторонняя синхронизация данных между MariaDB 10 и локальным SQLite
 * (сначала проигрывает очередь mariadb_sync_queue, затем двусторонне объединяет пользователей и все таблицы)
 */
export async function syncFromMariaDbToSqlite(sqliteDb) {
  if (IS_TEST_RUNTIME || !pool || !isConnected || syncInProgress || !sqliteDb) return;
  syncInProgress = true;
  const activePool = pool;

  try {
    // 0. Сначала обязательно проигрываем отложенную локальную очередь записей в MariaDB!
    await replayPendingMariaDbQueue(sqliteDb);

    try { sqliteDb.exec('PRAGMA foreign_keys = OFF;'); } catch (_) { /* storm-monolith handled */ void _; }

    // Очистка только явно синтетических тестовых аккаунтов (P1-1007: без широкого LIKE '%tester%' в prod)
    const staleThreshold = Date.now() - 60000;
    const isTestEnv = process.env.NODE_ENV === 'test';
    const MOCK_WHERE = isTestEnv
      ? `(
          LOWER(username) = 'stormtester'
          OR LOWER(username) LIKE 'e2e_%'
          OR LOWER(username) LIKE 'storm_reg_test%'
          OR LOWER(email) LIKE '%@storm-test.local'
          OR LOWER(email) LIKE '%@storm.test'
        ) AND LOWER(username) != 'reikatari' AND created_at < ${staleThreshold}`
      : `(
          LOWER(username) = 'stormtester'
          OR LOWER(email) LIKE '%@storm-test.local'
          OR LOWER(email) LIKE '%@storm.test'
        ) AND LOWER(username) != 'reikatari' AND created_at < ${staleThreshold}`;

    try {
      const [mockRows] = await (pool || activePool).query(`SELECT id FROM users WHERE ${MOCK_WHERE}`);
      const sqliteMockRows = sqliteDb.prepare(`SELECT id FROM users WHERE ${MOCK_WHERE}`).all();
      const mockIds = Array.from(new Set([
        ...(mockRows || []).map(r => Number(r.id)),
        ...(sqliteMockRows || []).map(r => Number(r.id))
      ])).filter(id => Number.isFinite(id) && id > 0);
      if (mockIds.length > 0) {
        const placeholders = mockIds.map(() => '?').join(',');
        for (const tbl of ['sessions', 'bookmarks', 'watch_history', 'user_achievements', 'release_subscriptions']) {
          try { await (pool || activePool).query(`DELETE FROM ${tbl} WHERE user_id IN (${placeholders})`, mockIds); } catch (_) { /* storm-monolith handled */ void _; }
          try { sqliteDb.prepare(`DELETE FROM ${tbl} WHERE user_id IN (${placeholders})`).run(...mockIds); } catch (_) { /* storm-monolith handled */ void _; }
        }
        try {
          await (pool || activePool).query(`DELETE FROM custom_list_items WHERE list_id IN (SELECT id FROM custom_lists WHERE user_id IN (${placeholders}))`, mockIds);
          await (pool || activePool).query(`DELETE FROM custom_lists WHERE user_id IN (${placeholders})`, mockIds);
        } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        try {
          sqliteDb.prepare(`DELETE FROM custom_list_items WHERE list_id IN (SELECT id FROM custom_lists WHERE user_id IN (${placeholders}))`).run(...mockIds);
          sqliteDb.prepare(`DELETE FROM custom_lists WHERE user_id IN (${placeholders})`).run(...mockIds);
        } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        try { await (pool || activePool).query(`DELETE FROM users WHERE id IN (${placeholders})`, mockIds); } catch (_) { /* storm-monolith handled */ void _; }
        try { sqliteDb.prepare(`DELETE FROM users WHERE id IN (${placeholders})`).run(...mockIds); } catch (_) { /* storm-monolith handled */ void _; }
        console.log(`[MariaDB Sync] Удалено синтетических тестовых аккаунтов: ${mockIds.length}`);
      }
    } catch (e) {
      console.warn('[MariaDB Sync] Ошибка очистки тестовых аккаунтов:', e.message);
    }

    // 1. ДВУСТОРОННЯЯ СИНХРОНИЗАЦИЯ ПОЛЬЗОВАТЕЛЕЙ (ID + Unicode username_norm/email_norm + password_updated_at + settings._updated_at)
    const [mUsersRaw] = await (pool || activePool).query('SELECT * FROM users');
    const mUsers = Array.isArray(mUsersRaw) ? mUsersRaw : [];
    const lUsers = sqliteDb.prepare('SELECT * FROM users').all();

    const mById = new Map();
    const lById = new Map();
    const lByUNorm = new Map();
    const lByENorm = new Map();
    let maxUserId = 0;

    for (const mu of mUsers) {
      const id = Number(mu.id);
      if (id > maxUserId) maxUserId = id;
      mById.set(id, mu);
    }
    for (const lu of lUsers) {
      const id = Number(lu.id);
      if (id > maxUserId) maxUserId = id;
      const uNorm = lu.username_norm || normalizeIdentity(lu.username);
      const eNorm = lu.email_norm || normalizeIdentity(lu.email);
      lById.set(id, lu);
      if (uNorm && !lByUNorm.has(uNorm)) lByUNorm.set(uNorm, lu);
      if (eNorm && !lByENorm.has(eNorm)) lByENorm.set(eNorm, lu);
    }

    const matchedLocalIds = new Set();
    const validUserIds = new Set();
    const usersToWriteToSqlite = [];
    const usersToPushToMaria = [];
    const localOnlyRelocations = []; // { oldId, newId, user }

    // 1a. Сопоставляем пользователей из MariaDB с локальными пользователями SQLite
    for (const mu of mUsers) {
      const mId = Number(mu.id);
      const muUNorm = mu.username_norm || normalizeIdentity(mu.username);
      const muENorm = mu.email_norm || normalizeIdentity(mu.email);

      let lMatch = (muUNorm && lByUNorm.get(muUNorm)) || (muENorm && lByENorm.get(muENorm)) || null;
      if (!lMatch) {
        const sameIdLocal = lById.get(mId);
        if (sameIdLocal) {
          const sameIdUNorm = sameIdLocal.username_norm || normalizeIdentity(sameIdLocal.username);
          const sameIdENorm = sameIdLocal.email_norm || normalizeIdentity(sameIdLocal.email);
          // Считаем совпадением по ID только если локальный пользователь не соответствует другому MariaDB-пользователю
          const sameIdMatchesOtherMaria = mUsers.some(
            other => Number(other.id) !== mId && (
              (sameIdUNorm && normalizeIdentity(other.username) === sameIdUNorm) ||
              (sameIdENorm && normalizeIdentity(other.email) === sameIdENorm)
            )
          );
          if (!sameIdMatchesOtherMaria && (sameIdUNorm === muUNorm || sameIdENorm === muENorm)) {
            lMatch = sameIdLocal;
          }
        }
      }

      if (lMatch) {
        matchedLocalIds.add(Number(lMatch.id));
        const pwChoice = chooseMergedPassword(mu, lMatch);
        const setMerge = mergeUserSettingsJson(mu.settings_json, lMatch.settings_json);
        const mergedRole = (mu.role === 'admin' || lMatch.role === 'admin') ? 'admin' : (mu.role || lMatch.role || 'user');
        const mergedAvatar = setMerge.localWasNewer
          ? (lMatch.avatar || mu.avatar || null)
          : (mu.avatar || lMatch.avatar || null);
        const createdAtCandidates = [Number(mu.created_at), Number(lMatch.created_at)].filter(n => Number.isFinite(n) && n > 0);
        const mergedCreatedAt = createdAtCandidates.length > 0 ? Math.min(...createdAtCandidates) : Date.now();

        const mergedUser = {
          id: mId,
          username: setMerge.localWasNewer ? (lMatch.username || mu.username) : (mu.username || lMatch.username),
          username_norm: setMerge.localWasNewer
            ? normalizeIdentity(lMatch.username || mu.username)
            : normalizeIdentity(mu.username || lMatch.username),
          email: setMerge.localWasNewer ? (lMatch.email || mu.email) : (mu.email || lMatch.email),
          email_norm: setMerge.localWasNewer
            ? normalizeIdentity(lMatch.email || mu.email)
            : normalizeIdentity(mu.email || lMatch.email),
          password_hash: pwChoice.password_hash,
          password_updated_at: pwChoice.password_updated_at,
          avatar: mergedAvatar,
          role: mergedRole,
          created_at: mergedCreatedAt,
          settings_json: setMerge.mergedJson,
          remapFromId: Number(lMatch.id) !== mId ? Number(lMatch.id) : null
        };

        usersToWriteToSqlite.push(mergedUser);
        validUserIds.add(mId);

        if (
          pwChoice.localWon ||
          setMerge.localWasNewer ||
          setMerge.changedFromMaria ||
          !mu.username_norm ||
          !mu.email_norm ||
          Number(mu.password_updated_at || 0) !== mergedUser.password_updated_at ||
          (mergedRole !== (mu.role || 'user'))
        ) {
          usersToPushToMaria.push(mergedUser);
        }
      } else {
        const cleanedMariaSettings = stripBlacklistedKvSettingsJson(mu.settings_json || '{}');
        const settingsHadBlacklisted = cleanedMariaSettings !== (mu.settings_json || '{}');
        const cleanMariaUser = {
          id: mId,
          username: mu.username,
          username_norm: muUNorm,
          email: mu.email,
          email_norm: muENorm,
          password_hash: mu.password_hash,
          password_updated_at: Number(mu.password_updated_at) || 0,
          avatar: mu.avatar || null,
          role: mu.role || 'user',
          created_at: Number(mu.created_at) || Date.now(),
          settings_json: cleanedMariaSettings,
          remapFromId: null
        };
        usersToWriteToSqlite.push(cleanMariaUser);
        validUserIds.add(mId);
        if (!mu.username_norm || !mu.email_norm || settingsHadBlacklisted) {
          usersToPushToMaria.push(cleanMariaUser);
        }
      }
    }

    // 1b. Пользователи, существующие ТОЛЬКО в локальном SQLite -> сохраняем и пушим ВВЕРХ в MariaDB!
    let pushedLocalOnlyUsers = 0;
    for (const lu of lUsers) {
      const lId = Number(lu.id);
      if (matchedLocalIds.has(lId)) continue;

      let targetId = lId;
      if (mById.has(lId)) {
        // ID занят другим пользователем в MariaDB -> переносим локального пользователя на свободный ID без потери данных
        maxUserId += 1;
        targetId = maxUserId;
      }

      const localOnlyUser = {
        id: targetId,
        username: lu.username,
        username_norm: lu.username_norm || normalizeIdentity(lu.username),
        email: lu.email,
        email_norm: lu.email_norm || normalizeIdentity(lu.email),
        password_hash: lu.password_hash,
        password_updated_at: Number(lu.password_updated_at) || 0,
        avatar: lu.avatar || null,
        role: lu.role || 'user',
        created_at: Number(lu.created_at) || Date.now(),
        settings_json: stripBlacklistedKvSettingsJson(lu.settings_json || '{}')
      };

      validUserIds.add(targetId);
      usersToPushToMaria.push(localOnlyUser);
      pushedLocalOnlyUsers++;

      if (targetId !== lId) {
        localOnlyRelocations.push({ oldId: lId, newId: targetId, user: localOnlyUser });
      }
    }

    // 1c. Атомарное применение изменений пользователей в локальном SQLite (без SQLITE_CONSTRAINT_UNIQUE!)
    const upsertSqliteUser = sqliteDb.prepare(`
      INSERT INTO users (id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        username = excluded.username,
        username_norm = excluded.username_norm,
        email = excluded.email,
        email_norm = excluded.email_norm,
        password_hash = excluded.password_hash,
        password_updated_at = excluded.password_updated_at,
        avatar = excluded.avatar,
        role = excluded.role,
        settings_json = excluded.settings_json
    `);

    runSqliteTransaction(sqliteDb, () => {
      // Сначала освобождаем занятые ID, если локально-уникальный пользователь пересекался по ID с другим MariaDB-пользователем
      for (const rel of localOnlyRelocations) {
        remapLocalUserIdInSqlite(sqliteDb, rel.oldId, rel.newId);
        sqliteDb.prepare('DELETE FROM users WHERE id = ?').run(rel.oldId);
        upsertSqliteUser.run(
          rel.user.id,
          rel.user.username,
          rel.user.username_norm,
          rel.user.email,
          rel.user.email_norm,
          rel.user.password_hash,
          rel.user.password_updated_at,
          rel.user.avatar,
          rel.user.role,
          rel.user.created_at,
          rel.user.settings_json
        );
      }

      // Затем применяем совпавших и новых пользователей из MariaDB
      for (const u of usersToWriteToSqlite) {
        if (u.remapFromId && u.remapFromId !== u.id) {
          remapLocalUserIdInSqlite(sqliteDb, u.remapFromId, u.id);
          sqliteDb.prepare('DELETE FROM users WHERE id = ?').run(u.remapFromId);
        }
        // Защита от конфликта UNIQUE(username / email / *_norm) с другими локальными строками
        const conflicting = sqliteDb.prepare(`
          SELECT id FROM users
          WHERE id != ?
            AND (
              username = ? OR email = ?
              OR username_norm = ? OR email_norm = ?
              OR LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
            )
        `).all(u.id, u.username, u.email, u.username_norm, u.email_norm, u.username, u.email);
        for (const c of conflicting) {
          remapLocalUserIdInSqlite(sqliteDb, Number(c.id), u.id);
          sqliteDb.prepare('DELETE FROM users WHERE id = ?').run(c.id);
        }

        upsertSqliteUser.run(
          u.id,
          u.username,
          u.username_norm,
          u.email,
          u.email_norm,
          u.password_hash,
          u.password_updated_at,
          u.avatar,
          u.role,
          u.created_at,
          u.settings_json
        );
      }
    });

    // 1d. Загружаем локально-новые и более свежие записи пользователей ВВЕРХ в MariaDB (до дочерних таблиц с FK!)
    for (const pu of usersToPushToMaria) {
      try {
        await (pool || activePool).query(
          `INSERT INTO users (id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, settings_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             username = VALUES(username),
             username_norm = VALUES(username_norm),
             email = VALUES(email),
             email_norm = VALUES(email_norm),
             password_hash = CASE
               WHEN VALUES(password_updated_at) >= COALESCE(users.password_updated_at, 0) THEN VALUES(password_hash)
               ELSE users.password_hash
             END,
             password_updated_at = GREATEST(COALESCE(users.password_updated_at, 0), VALUES(password_updated_at)),
             avatar = COALESCE(NULLIF(VALUES(avatar), ''), users.avatar),
             role = IF(users.role = 'admin' OR VALUES(role) = 'admin', 'admin', VALUES(role)),
             settings_json = VALUES(settings_json)`,
          [
            pu.id,
            pu.username,
            pu.username_norm || normalizeIdentity(pu.username),
            pu.email,
            pu.email_norm || normalizeIdentity(pu.email),
            pu.password_hash,
            Number(pu.password_updated_at) || 0,
            pu.avatar || null,
            pu.role || 'user',
            pu.settings_json || '{}',
            Number(pu.created_at) || Date.now()
          ]
        );
      } catch (pushErr) {
        console.warn(`[MariaDB Sync] Не удалось выгрузить пользователя id=${pu.id}:`, pushErr.code || pushErr.message);
      }
    }

    if (pushedLocalOnlyUsers > 0) {
      console.log(`[MariaDB Sync] Выгружено локальных пользователей в MariaDB: ${pushedLocalOnlyUsers}`);
    }

    // 2. Двусторонняя синхронизация активных сессий (без удаления данных валидных локальных пользователей!)
    const now = Date.now();
    try {
      await (pool || activePool).query('DELETE FROM sessions WHERE expires_at <= ?', [now]);
      sqliteDb.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
      const [secCheck] = await (pool || activePool).query("SELECT data_json FROM media_cache WHERE source = 'system' AND cache_key = 'security_session_purge_v4'");
      if (!secCheck || secCheck.length === 0) {
        await (pool || activePool).query('DELETE FROM sessions');
        await (pool || activePool).query("UPDATE watch_history SET media_type = 'movie', season = 1, episode = 1 WHERE LOWER(title) LIKE '%уличный боец%' OR LOWER(title) LIKE '%street fighter%'");
        await (pool || activePool).query("UPDATE bookmarks SET media_type = 'movie', total_episodes = 1 WHERE LOWER(title) LIKE '%уличный боец%' OR LOWER(title) LIKE '%street fighter%'");
        await (pool || activePool).query(
          "INSERT INTO media_cache (source, cache_key, data_json, expires_at) VALUES ('system', 'security_session_purge_v4', ?, ?) ON DUPLICATE KEY UPDATE data_json = VALUES(data_json)",
          [JSON.stringify({ purgedAt: now }), now + 86400000 * 3650]
        );
      }
      const [cwCheck] = await (pool || activePool).query("SELECT data_json FROM media_cache WHERE source = 'system' AND cache_key = 'continue_watching_10min_purge_v3'");
      if (!cwCheck || cwCheck.length === 0) {
        await (pool || activePool).query(
          "DELETE FROM watch_history WHERE time_seconds < 600 OR progress_percent >= 90"
        );
        await (pool || activePool).query(
          "UPDATE watch_history SET real_watched_seconds = time_seconds WHERE time_seconds >= 600 AND COALESCE(real_watched_seconds, 0) < 600"
        );
        sqliteDb.prepare(
          "DELETE FROM watch_history WHERE time_seconds < 600 OR progress_percent >= 90"
        ).run();
        sqliteDb.prepare(
          "UPDATE watch_history SET real_watched_seconds = time_seconds WHERE time_seconds >= 600 AND COALESCE(real_watched_seconds, 0) < 600"
        ).run();
        await (pool || activePool).query(
          "INSERT INTO media_cache (source, cache_key, data_json, expires_at) VALUES ('system', 'continue_watching_10min_purge_v3', ?, ?) ON DUPLICATE KEY UPDATE data_json = VALUES(data_json)",
          [JSON.stringify({ purgedAt: now }), now + 86400000 * 3650]
        );
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    const [mSessions] = await (pool || activePool).query('SELECT * FROM sessions WHERE expires_at > ?', [now]);
    const mSessionTokens = new Set();
    if (mSessions && mSessions.length > 0) {
      const upsertSession = sqliteDb.prepare(`
        INSERT INTO sessions (token, user_id, expires_at, ip_address, user_agent, device_name, last_active_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(token) DO UPDATE SET
          expires_at = excluded.expires_at,
          ip_address = COALESCE(excluded.ip_address, sessions.ip_address),
          user_agent = COALESCE(excluded.user_agent, sessions.user_agent),
          device_name = COALESCE(excluded.device_name, sessions.device_name),
          last_active_at = COALESCE(excluded.last_active_at, sessions.last_active_at),
          created_at = COALESCE(sessions.created_at, excluded.created_at)
      `);
      runSqliteTransaction(sqliteDb, () => {
        for (const s of mSessions) {
          if (!validUserIds.has(Number(s.user_id))) continue;
          mSessionTokens.add(String(s.token));
          upsertSession.run(
            s.token,
            s.user_id,
            Number(s.expires_at),
            s.ip_address || null,
            s.user_agent || null,
            s.device_name || null,
            s.last_active_at ? Number(s.last_active_at) : null,
            s.created_at ? Number(s.created_at) : null
          );
        }
      });
    }
    const localSessions = sqliteDb.prepare('SELECT * FROM sessions WHERE expires_at > ?').all(now);
    for (const ls of localSessions) {
      if (!validUserIds.has(Number(ls.user_id))) continue;
      if (!mSessionTokens.has(String(ls.token))) {
        try {
          await (pool || activePool).query(
            `INSERT INTO sessions (token, user_id, expires_at, ip_address, user_agent, device_name, last_active_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               expires_at = VALUES(expires_at),
               last_active_at = GREATEST(COALESCE(sessions.last_active_at, 0), COALESCE(VALUES(last_active_at), 0))`,
            [
              ls.token,
              ls.user_id,
              Number(ls.expires_at),
              ls.ip_address || null,
              ls.user_agent || null,
              ls.device_name || null,
              ls.last_active_at ? Number(ls.last_active_at) : now,
              ls.created_at ? Number(ls.created_at) : now
            ]
          );
        } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
      }
    }

    // 3. Двусторонняя синхронизация закладок (bookmarks)
    const [mBookmarks] = await (pool || activePool).query('SELECT * FROM bookmarks');
    if (mBookmarks) {
      const upsertBookmark = sqliteDb.prepare(`
        INSERT INTO bookmarks (
          user_id, media_id, source, title, original_title, poster_url, media_type,
          year, status, is_favorite, episodes_watched, total_episodes, progress_percent,
          last_time_seconds, watched_episodes_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, media_id, source) DO UPDATE SET
          title = excluded.title,
          original_title = excluded.original_title,
          poster_url = COALESCE(NULLIF(excluded.poster_url, ''), bookmarks.poster_url),
          media_type = excluded.media_type,
          year = COALESCE(NULLIF(excluded.year, ''), bookmarks.year),
          status = excluded.status,
          is_favorite = excluded.is_favorite,
          episodes_watched = excluded.episodes_watched,
          total_episodes = excluded.total_episodes,
          progress_percent = excluded.progress_percent,
          last_time_seconds = excluded.last_time_seconds,
          watched_episodes_json = CASE
            WHEN excluded.watched_episodes_json IS NOT NULL AND excluded.watched_episodes_json != '' AND excluded.watched_episodes_json != '{}' AND excluded.watched_episodes_json NOT LIKE '{"seasons":{}%'
              THEN excluded.watched_episodes_json
            ELSE COALESCE(bookmarks.watched_episodes_json, '{}')
          END,
          updated_at = excluded.updated_at
        WHERE excluded.updated_at >= bookmarks.updated_at
      `);

      const mBookmarkMap = new Map();
      runSqliteTransaction(sqliteDb, () => {
        for (const b of mBookmarks) {
          if (!validUserIds.has(Number(b.user_id))) continue;
          const key = `${b.user_id}_${String(b.media_id)}_${b.source}`;
          mBookmarkMap.set(key, Number(b.updated_at) || 0);
          upsertBookmark.run(
            b.user_id,
            String(b.media_id),
            b.source,
            b.title,
            b.original_title || '',
            b.poster_url || '',
            b.media_type || 'movie',
            b.year || '',
            b.status,
            b.is_favorite ? 1 : 0,
            b.episodes_watched || 0,
            b.total_episodes || 0,
            b.progress_percent || 0.0,
            b.last_time_seconds || 0,
            b.watched_episodes_json || '{}',
            Number(b.updated_at) || 0
          );
        }
      });

      const localBookmarks = sqliteDb.prepare('SELECT * FROM bookmarks').all();
      for (const lb of localBookmarks) {
        if (!validUserIds.has(Number(lb.user_id))) continue;
        const key = `${lb.user_id}_${String(lb.media_id)}_${lb.source}`;
        const mUpdated = mBookmarkMap.get(key);
        if (mUpdated === undefined || (Number(lb.updated_at) || 0) > mUpdated) {
          try {
            const watchedJson = typeof lb.watched_episodes_json === 'string'
              ? lb.watched_episodes_json
              : (lb.watched_episodes_json ? JSON.stringify(lb.watched_episodes_json) : '{}');
            await (pool || activePool).query(
              `INSERT INTO bookmarks (
                 user_id, media_id, source, title, original_title, poster_url, media_type,
                 year, status, is_favorite, episodes_watched, total_episodes, progress_percent,
                 last_time_seconds, watched_episodes_json, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 title = VALUES(title),
                 original_title = VALUES(original_title),
                 poster_url = COALESCE(NULLIF(VALUES(poster_url), ''), bookmarks.poster_url),
                 media_type = VALUES(media_type),
                 year = COALESCE(NULLIF(VALUES(year), ''), bookmarks.year),
                 status = VALUES(status),
                 is_favorite = VALUES(is_favorite),
                 episodes_watched = VALUES(episodes_watched),
                 total_episodes = VALUES(total_episodes),
                 progress_percent = VALUES(progress_percent),
                 last_time_seconds = VALUES(last_time_seconds),
                 watched_episodes_json = IF(VALUES(watched_episodes_json) IS NOT NULL AND VALUES(watched_episodes_json) != '' AND VALUES(watched_episodes_json) != '{}' AND VALUES(watched_episodes_json) NOT LIKE '{"seasons":{}%', VALUES(watched_episodes_json), COALESCE(bookmarks.watched_episodes_json, '{}')),
                 updated_at = VALUES(updated_at)`,
              [
                lb.user_id,
                String(lb.media_id),
                lb.source,
                lb.title,
                lb.original_title || '',
                lb.poster_url || '',
                lb.media_type || 'movie',
                lb.year || '',
                lb.status,
                lb.is_favorite ? 1 : 0,
                lb.episodes_watched || 0,
                lb.total_episodes || 0,
                lb.progress_percent || 0.0,
                lb.last_time_seconds || 0,
                watchedJson,
                Number(lb.updated_at) || now
              ]
            );
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        }
      }
    }

    // 4. Двусторонняя синхронизация пользовательских списков (custom_lists) и их элементов (custom_list_items)
    const [mLists] = await (pool || activePool).query('SELECT * FROM custom_lists');
    const validListIds = new Set();
    const mariaListIds = new Set();
    if (mLists) {
      const upsertList = sqliteDb.prepare(`
        INSERT INTO custom_lists (id, user_id, title, description, color, is_public, share_uuid, cover_url, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          user_id = excluded.user_id,
          title = excluded.title,
          description = excluded.description,
          color = excluded.color,
          is_public = excluded.is_public,
          share_uuid = COALESCE(NULLIF(excluded.share_uuid, ''), custom_lists.share_uuid),
          cover_url = COALESCE(NULLIF(excluded.cover_url, ''), custom_lists.cover_url),
          sort_order = COALESCE(excluded.sort_order, custom_lists.sort_order)
      `);
      const mariaListByOwnerTitle = new Set(
        mLists.map(x => `${Number(x.user_id)}_${String(x.title || '').trim().toLowerCase()}`)
      );
      const maxMariaListId = mLists.reduce((maxId, x) => Math.max(maxId, Number(x.id) || 0), 0);
      runSqliteTransaction(sqliteDb, () => {
        const maxLocalListId = Number(sqliteDb.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM custom_lists').get()?.max_id || 0);
        let nextFreeListId = Math.max(maxMariaListId, maxLocalListId) + 1;
        const getLocalListById = sqliteDb.prepare('SELECT id, user_id, title FROM custom_lists WHERE id = ?');
        const moveItemsStmt = sqliteDb.prepare('UPDATE OR IGNORE custom_list_items SET list_id = ? WHERE list_id = ?');
        const cleanupOldItemsStmt = sqliteDb.prepare('DELETE FROM custom_list_items WHERE list_id = ?');
        const moveListIdStmt = sqliteDb.prepare('UPDATE custom_lists SET id = ? WHERE id = ?');
        const delLocalListStmt = sqliteDb.prepare('DELETE FROM custom_lists WHERE id = ?');

        for (const l of mLists) {
          if (!validUserIds.has(Number(l.user_id))) continue;
          const mListId = Number(l.id);
          const mOwnerId = Number(l.user_id);

          // Защита от коллизии id между разными пользователями в SQLite и MariaDB
          const collidingLocal = getLocalListById.get(mListId);
          if (collidingLocal && Number(collidingLocal.user_id) !== mOwnerId) {
            const localOwnerId = Number(collidingLocal.user_id);
            const ownerTitleKey = `${localOwnerId}_${String(collidingLocal.title || '').trim().toLowerCase()}`;
            if (validUserIds.has(localOwnerId) && !mariaListByOwnerTitle.has(ownerTitleKey)) {
              const relocatedId = nextFreeListId++;
              moveItemsStmt.run(relocatedId, mListId);
              cleanupOldItemsStmt.run(mListId);
              moveListIdStmt.run(relocatedId, mListId);
            } else {
              cleanupOldItemsStmt.run(mListId);
              delLocalListStmt.run(mListId);
            }
          }

          validListIds.add(mListId);
          mariaListIds.add(mListId);
          upsertList.run(
            l.id,
            l.user_id,
            l.title,
            l.description || '',
            l.color || '#00d2ff',
            l.is_public ? 1 : 0,
            l.share_uuid || null,
            l.cover_url || null,
            Number(l.sort_order) || 0,
            Number(l.created_at) || now
          );
        }
      });

      // Выгружаем локальные списки, которых нет в MariaDB (включая списки локальных пользователей)
      const localLists = sqliteDb.prepare('SELECT * FROM custom_lists').all();
      for (const ll of localLists) {
        if (!validUserIds.has(Number(ll.user_id))) continue;
        validListIds.add(Number(ll.id));
        if (!mariaListIds.has(Number(ll.id))) {
          try {
            await (pool || activePool).query(
              `INSERT INTO custom_lists (id, user_id, title, description, color, is_public, share_uuid, cover_url, sort_order, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 title = VALUES(title),
                 description = VALUES(description),
                 color = VALUES(color),
                 is_public = VALUES(is_public),
                 share_uuid = COALESCE(VALUES(share_uuid), custom_lists.share_uuid),
                 cover_url = COALESCE(VALUES(cover_url), custom_lists.cover_url),
                 sort_order = VALUES(sort_order)`,
              [
                ll.id,
                ll.user_id,
                ll.title,
                ll.description || '',
                ll.color || '#00d2ff',
                ll.is_public ? 1 : 0,
                ll.share_uuid || null,
                ll.cover_url || null,
                Number(ll.sort_order) || 0,
                Number(ll.created_at) || now
              ]
            );
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        }
      }

      const [mItems] = await (pool || activePool).query('SELECT * FROM custom_list_items');
      const mariaItemKeys = new Set();
      if (mItems) {
        const upsertItem = sqliteDb.prepare(`
          INSERT INTO custom_list_items (list_id, media_id, source, title, poster_url, media_type, year, rating, sort_order, added_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(list_id, media_id, source) DO UPDATE SET
            title = excluded.title,
            poster_url = excluded.poster_url,
            media_type = excluded.media_type,
            year = excluded.year,
            rating = excluded.rating,
            sort_order = COALESCE(excluded.sort_order, custom_list_items.sort_order)
        `);
        runSqliteTransaction(sqliteDb, () => {
          for (const i of mItems) {
            if (!validListIds.has(Number(i.list_id))) continue;
            mariaItemKeys.add(`${i.list_id}_${String(i.media_id)}_${i.source}`);
            upsertItem.run(
              i.list_id,
              String(i.media_id),
              i.source,
              i.title,
              i.poster_url || '',
              i.media_type || 'movie',
              i.year || '',
              i.rating || 0.0,
              Number(i.sort_order) || 0,
              Number(i.added_at) || now
            );
          }
        });
      }

      const localItems = sqliteDb.prepare('SELECT * FROM custom_list_items').all();
      for (const li of localItems) {
        if (!validListIds.has(Number(li.list_id))) continue;
        const key = `${li.list_id}_${String(li.media_id)}_${li.source}`;
        if (!mariaItemKeys.has(key)) {
          try {
            await (pool || activePool).query(
              `INSERT INTO custom_list_items (list_id, media_id, source, title, poster_url, media_type, year, rating, sort_order, added_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 title = VALUES(title),
                 poster_url = VALUES(poster_url),
                 media_type = VALUES(media_type),
                 year = VALUES(year),
                 rating = VALUES(rating),
                 sort_order = VALUES(sort_order)`,
              [
                li.list_id,
                String(li.media_id),
                li.source,
                li.title,
                li.poster_url || '',
                li.media_type || 'movie',
                li.year || '',
                li.rating || 0.0,
                Number(li.sort_order) || 0,
                Number(li.added_at) || now
              ]
            );
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        }
      }
    }

    // 5. Двусторонняя синхронизация истории просмотров (watch_history)
    const normSyncTitle = (t) => String(t || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s*[\(\[]?\s*(19\d\d|20\d\d|постер|4[kк]|uhd|сериал|фильм|\d+\s*сезон|сезон\s*\d+|часть\s*\d+|\d+\s*часть).*?[\)\]]?/gi, ' ')
      .replace(/[^\p{L}\p{N}]+/gu, '')
      .trim();

    const excludedUserMedia = new Map();
    const getExclForUser = (uid) => {
      const n = Number(uid);
      if (!excludedUserMedia.has(n)) excludedUserMedia.set(n, { ids: new Set(), titles: new Set() });
      return excludedUserMedia.get(n);
    };
    try {
      const allB = sqliteDb.prepare('SELECT user_id, media_id, title, original_title, status FROM bookmarks').all();
      for (const b of allB) {
        const st = String(b.status || '').toLowerCase().trim();
        if (['completed', 'watched', 'dropped', 'wont_watch', 'abandoned'].includes(st)) {
          const ex = getExclForUser(b.user_id);
          const idStr = String(b.media_id || '').trim();
          if (idStr) {
            ex.ids.add(idStr);
            ex.ids.add(idStr.replace(/^[a-z]+_/, ''));
          }
          const tk = normSyncTitle(b.title) || normSyncTitle(b.original_title);
          if (tk) ex.titles.add(tk);
        }
      }
      const allU = sqliteDb.prepare('SELECT id, settings_json FROM users').all();
      for (const u of allU) {
        if (!u.settings_json) continue;
        const sObj = JSON.parse(u.settings_json || '{}');
        const rawD = sObj?.kv_store?.storm_dismissed_continue_v1;
        if (rawD) {
          const dArr = JSON.parse(rawD);
          if (Array.isArray(dArr)) {
            const ex = getExclForUser(u.id);
            for (const d of dArr) {
              if (!d) continue;
              if (d.id) {
                ex.ids.add(String(d.id).trim());
                ex.ids.add(String(d.id).trim().replace(/^[a-z]+_/, ''));
              }
              if (d.tKey) ex.titles.add(String(d.tKey).trim());
            }
          }
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }

    const isHistoryRowInvalidOrDismissed = (h) => {
      const tSec = Number(h.time_seconds) || 0;
      const rSec = Number(h.real_watched_seconds ?? h.time_seconds) || 0;
      const pct = Number(h.progress_percent) || 0;
      const mType = String(h.media_type || 'movie').toLowerCase().trim();
      const isMovieType = ['movie', 'movies', 'cartoon', 'cartoons', 'anime-movie', 'anime-movies'].includes(mType);
      if (isMovieType) {
        if (tSec < 600 || rSec < 600 || pct >= 90) return true;
      } else {
        const isNextOrDone = (tSec === 0 && pct === 0 && rSec >= 600) || pct >= 90;
        if (!isNextOrDone && rSec < 600 && tSec < 600) return true;
      }
      const ex = excludedUserMedia.get(Number(h.user_id));
      if (ex) {
        const mId = String(h.media_id || '').trim();
        const mStripped = mId.replace(/^[a-z]+_/, '');
        const tk = normSyncTitle(h.title);
        if ((mId && ex.ids.has(mId)) || (mStripped && ex.ids.has(mStripped)) || (tk && ex.titles.has(tk))) {
          return true;
        }
      }
      return false;
    };

    const [mHistory] = await (pool || activePool).query('SELECT * FROM watch_history');
    if (mHistory) {
      const upsertHist = sqliteDb.prepare(`
        INSERT INTO watch_history (
          user_id, media_id, source, title, poster_url, media_type, year,
          season, episode, time_seconds, real_watched_seconds, duration_seconds, progress_percent, device_name, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, media_id, source, season, episode) DO UPDATE SET
          title = excluded.title,
          poster_url = COALESCE(NULLIF(excluded.poster_url, ''), watch_history.poster_url),
          media_type = excluded.media_type,
          year = COALESCE(NULLIF(excluded.year, ''), watch_history.year),
          time_seconds = excluded.time_seconds,
          real_watched_seconds = MAX(COALESCE(watch_history.real_watched_seconds, 0), excluded.real_watched_seconds),
          duration_seconds = excluded.duration_seconds,
          progress_percent = excluded.progress_percent,
          device_name = COALESCE(NULLIF(excluded.device_name, ''), watch_history.device_name),
          updated_at = excluded.updated_at
        WHERE excluded.updated_at >= watch_history.updated_at
      `);

      const mHistMap = new Map();
      runSqliteTransaction(sqliteDb, () => {
        for (const h of mHistory) {
          if (!validUserIds.has(Number(h.user_id))) continue;
          if (isHistoryRowInvalidOrDismissed(h)) {
            mariaDeleteWatchHistory(h.user_id, String(h.media_id), h.title);
            try {
              sqliteDb.prepare('DELETE FROM watch_history WHERE user_id = ? AND media_id = ?').run(h.user_id, String(h.media_id));
            } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
            continue;
          }
          const key = `${h.user_id}_${String(h.media_id)}_${h.source}_${h.season || 1}_${h.episode || 1}`;
          mHistMap.set(key, Number(h.updated_at) || 0);
          upsertHist.run(
            h.user_id,
            String(h.media_id),
            h.source,
            h.title,
            h.poster_url || '',
            h.media_type || 'movie',
            h.year || '',
            h.season || 1,
            h.episode || 1,
            h.time_seconds || 0,
            Number(h.real_watched_seconds ?? h.time_seconds) || 0,
            h.duration_seconds || 0,
            h.progress_percent || 0.0,
            h.device_name || null,
            Number(h.updated_at) || now
          );
        }
      });

      const localHist = sqliteDb.prepare('SELECT * FROM watch_history').all();
      for (const lh of localHist) {
        if (!validUserIds.has(Number(lh.user_id))) continue;
        if (isHistoryRowInvalidOrDismissed(lh)) {
          try {
            sqliteDb.prepare('DELETE FROM watch_history WHERE id = ?').run(lh.id);
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
          continue;
        }
        const key = `${lh.user_id}_${String(lh.media_id)}_${lh.source}_${lh.season || 1}_${lh.episode || 1}`;
        const mUpdated = mHistMap.get(key);
        if (mUpdated === undefined || (Number(lh.updated_at) || 0) > mUpdated) {
          try {
            await (pool || activePool).query(
              `INSERT INTO watch_history (
                 user_id, media_id, source, title, poster_url, media_type, year,
                 season, episode, time_seconds, real_watched_seconds, duration_seconds, progress_percent, device_name, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 media_type = VALUES(media_type),
                 year = COALESCE(NULLIF(VALUES(year), ''), watch_history.year),
                 time_seconds = VALUES(time_seconds),
                 real_watched_seconds = GREATEST(COALESCE(watch_history.real_watched_seconds, 0), VALUES(real_watched_seconds)),
                 duration_seconds = VALUES(duration_seconds),
                 progress_percent = VALUES(progress_percent),
                 device_name = COALESCE(NULLIF(VALUES(device_name), ''), watch_history.device_name),
                 updated_at = VALUES(updated_at)`,
              [
                lh.user_id,
                String(lh.media_id),
                lh.source,
                lh.title,
                lh.poster_url || '',
                lh.media_type || 'movie',
                lh.year || '',
                lh.season || 1,
                lh.episode || 1,
                lh.time_seconds || 0,
                Number(lh.real_watched_seconds ?? lh.time_seconds) || 0,
                lh.duration_seconds || 0,
                lh.progress_percent || 0.0,
                lh.device_name || null,
                Number(lh.updated_at) || now
              ]
            );
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        }
      }
    }

    // 6. Двусторонняя синхронизация достижений (user_achievements)
    const [mAchievements] = await (pool || activePool).query('SELECT * FROM user_achievements');
    const mAchMap = new Map();
    if (mAchievements) {
      const upsertAch = sqliteDb.prepare(`
        INSERT INTO user_achievements (user_id, achievement_id, progress, target, unlocked, unlocked_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, achievement_id) DO UPDATE SET
          progress = MAX(user_achievements.progress, excluded.progress),
          target = excluded.target,
          unlocked = MAX(user_achievements.unlocked, excluded.unlocked),
          unlocked_at = COALESCE(user_achievements.unlocked_at, excluded.unlocked_at)
      `);
      runSqliteTransaction(sqliteDb, () => {
        for (const a of mAchievements) {
          if (!validUserIds.has(Number(a.user_id))) continue;
          const key = `${a.user_id}_${a.achievement_id}`;
          mAchMap.set(key, { progress: Number(a.progress) || 0, unlocked: a.unlocked ? 1 : 0 });
          upsertAch.run(
            a.user_id,
            a.achievement_id,
            a.progress || 0,
            a.target || 1,
            a.unlocked ? 1 : 0,
            a.unlocked_at ? Number(a.unlocked_at) : null
          );
        }
      });
    }
    const localAchs = sqliteDb.prepare('SELECT * FROM user_achievements').all();
    for (const la of localAchs) {
      if (!validUserIds.has(Number(la.user_id))) continue;
      const key = `${la.user_id}_${la.achievement_id}`;
      const mEntry = mAchMap.get(key);
      if (
        !mEntry ||
        (Number(la.progress) || 0) > mEntry.progress ||
        (la.unlocked ? 1 : 0) > mEntry.unlocked
      ) {
        try {
          await (pool || activePool).query(
            `INSERT INTO user_achievements (user_id, achievement_id, progress, target, unlocked, unlocked_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               progress = GREATEST(user_achievements.progress, VALUES(progress)),
               target = VALUES(target),
               unlocked = GREATEST(user_achievements.unlocked, VALUES(unlocked)),
               unlocked_at = COALESCE(user_achievements.unlocked_at, VALUES(unlocked_at))`,
            [
              la.user_id,
              la.achievement_id,
              la.progress || 0,
              la.target || 1,
              la.unlocked ? 1 : 0,
              la.unlocked_at ? Number(la.unlocked_at) : null
            ]
          );
        } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
      }
    }

    // 7. Двусторонняя синхронизация комнат совместного просмотра (watch_rooms) с автоочисткой > 24ч неактивности
    const expireCutoff = now - ROOM_INACTIVITY_TTL_MS;
    try {
      await (pool || activePool).query('DELETE FROM watch_rooms WHERE updated_at < ?', [expireCutoff]);
    } catch (wrMariaErr) {
      console.warn('[MariaDB Sync] Ошибка очистки просроченных комнат:', wrMariaErr?.message || wrMariaErr);
    }
    try {
      sqliteDb.prepare('DELETE FROM watch_rooms WHERE updated_at < ?').run(expireCutoff);
    } catch (wrSqliteErr) {
      console.warn('[SQLite Sync] Ошибка очистки просроченных комнат:', wrSqliteErr?.message || wrSqliteErr);
    }

    const [mRooms] = await (pool || activePool).query('SELECT * FROM watch_rooms WHERE updated_at >= ?', [expireCutoff]);
    const mRoomMap = new Map();
    if (mRooms) {
      const upsertRoom = sqliteDb.prepare(`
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
          host_secret_hash = COALESCE(NULLIF(excluded.host_secret_hash, ''), watch_rooms.host_secret_hash),
          updated_at = excluded.updated_at
        WHERE excluded.updated_at >= watch_rooms.updated_at
      `);
      runSqliteTransaction(sqliteDb, () => {
        for (const r of mRooms) {
          const rUpd = Number(r.updated_at) || 0;
          if (rUpd < expireCutoff) continue;
          mRoomMap.set(String(r.room_id), rUpd);
          upsertRoom.run(
            r.room_id,
            r.name,
            r.host_id || null,
            r.host_name,
            r.current_media_json || null,
            r.is_playing ? 1 : 0,
            r.current_time || 0.0,
            r.is_private ? 1 : 0,
            r.is_locked ? 1 : 0,
            r.control_mode === 'everyone' ? 'everyone' : 'host_only',
            typeof r.host_secret_hash === 'string' && r.host_secret_hash.trim() ? r.host_secret_hash.trim() : null,
            Number(r.created_at) || now,
            rUpd || now
          );
        }
      });
    }
    const localRooms = sqliteDb.prepare('SELECT * FROM watch_rooms WHERE updated_at >= ?').all(expireCutoff);
    for (const lr of localRooms) {
      const mUpd = mRoomMap.get(String(lr.room_id));
      if (mUpd === undefined || (Number(lr.updated_at) || 0) > mUpd) {
        try {
          await (pool || activePool).query(
            `INSERT INTO watch_rooms (room_id, name, host_id, host_name, current_media_json, is_playing, \`current_time\`, is_private, is_locked, control_mode, host_secret_hash, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               name = VALUES(name),
               host_id = VALUES(host_id),
               host_name = VALUES(host_name),
               current_media_json = VALUES(current_media_json),
               is_playing = VALUES(is_playing),
               \`current_time\` = VALUES(\`current_time\`),
               is_private = VALUES(is_private),
               is_locked = VALUES(is_locked),
               control_mode = VALUES(control_mode),
               host_secret_hash = IF(VALUES(host_secret_hash) <> '', VALUES(host_secret_hash), host_secret_hash),
               updated_at = VALUES(updated_at)`,
            [
              lr.room_id,
              lr.name,
              lr.host_id || null,
              lr.host_name,
              lr.current_media_json || null,
              lr.is_playing ? 1 : 0,
              lr.current_time || 0.0,
              lr.is_private ? 1 : 0,
              lr.is_locked ? 1 : 0,
              lr.control_mode === 'everyone' ? 'everyone' : 'host_only',
              typeof lr.host_secret_hash === 'string' ? lr.host_secret_hash.trim() : '',
              Number(lr.created_at) || now,
              Number(lr.updated_at) || now
            ]
          );
        } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
      }
    }

    // 8. Двусторонняя синхронизация рецензий и лайков (reviews & review_likes)
    const [mReviews] = await (pool || activePool).query('SELECT * FROM reviews');
    const mReviewIds = new Set();
    if (mReviews) {
      const upsertReview = sqliteDb.prepare(`
        INSERT INTO reviews (id, user_id, media_id, source, title, rating, content, tone, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          rating = excluded.rating,
          content = excluded.content,
          tone = excluded.tone,
          updated_at = excluded.updated_at
        WHERE excluded.updated_at >= reviews.updated_at
      `);
      runSqliteTransaction(sqliteDb, () => {
        for (const rev of mReviews) {
          if (!validUserIds.has(Number(rev.user_id))) continue;
          mReviewIds.add(Number(rev.id));
          upsertReview.run(
            rev.id,
            rev.user_id,
            String(rev.media_id),
            rev.source,
            rev.title || '',
            rev.rating || 10,
            rev.content,
            rev.tone || 'positive',
            Number(rev.created_at) || now,
            Number(rev.updated_at) || now
          );
        }
      });

      const localReviews = sqliteDb.prepare('SELECT * FROM reviews').all();
      for (const lrev of localReviews) {
        if (!validUserIds.has(Number(lrev.user_id))) continue;
        if (!mReviewIds.has(Number(lrev.id))) {
          try {
            await (pool || activePool).query(
              `INSERT INTO reviews (id, user_id, media_id, source, title, rating, content, tone, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 rating = VALUES(rating),
                 content = VALUES(content),
                 tone = VALUES(tone),
                 updated_at = VALUES(updated_at)`,
              [
                lrev.id,
                lrev.user_id,
                String(lrev.media_id),
                lrev.source,
                lrev.title || '',
                lrev.rating || 10,
                lrev.content,
                lrev.tone || 'positive',
                Number(lrev.created_at) || now,
                Number(lrev.updated_at) || now
              ]
            );
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        }
      }

      const [mLikes] = await (pool || activePool).query('SELECT * FROM review_likes');
      const mLikeKeys = new Set();
      if (mLikes) {
        const upsertLike = sqliteDb.prepare(`
          INSERT INTO review_likes (review_id, user_id, is_like, created_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(review_id, user_id) DO UPDATE SET
            is_like = excluded.is_like
        `);
        runSqliteTransaction(sqliteDb, () => {
          for (const l of mLikes) {
            if (!validUserIds.has(Number(l.user_id))) continue;
            mLikeKeys.add(`${l.review_id}_${l.user_id}`);
            upsertLike.run(l.review_id, l.user_id, l.is_like ? 1 : 0, Number(l.created_at) || now);
          }
        });
      }
      const localLikes = sqliteDb.prepare('SELECT * FROM review_likes').all();
      for (const ll of localLikes) {
        if (!validUserIds.has(Number(ll.user_id))) continue;
        if (!mLikeKeys.has(`${ll.review_id}_${ll.user_id}`)) {
          try {
            await (pool || activePool).query(
              `INSERT INTO review_likes (review_id, user_id, is_like, created_at)
               VALUES (?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE is_like = VALUES(is_like)`,
              [ll.review_id, ll.user_id, ll.is_like ? 1 : 0, Number(ll.created_at) || now]
            );
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        }
      }
    }

    // 9. Двусторонняя синхронизация подписок на релизы (release_subscriptions)
    try {
      const [mSubs] = await (pool || activePool).query('SELECT * FROM release_subscriptions');
      const mSubMap = new Map();
      if (mSubs) {
        const upsertSub = sqliteDb.prepare(`
          INSERT INTO release_subscriptions (
            user_id, media_id, source, title, poster_url, media_type,
            notify_web, notify_telegram, telegram_chat_id, last_notified_state, notification_message, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, media_id, source) DO UPDATE SET
            title = excluded.title,
            poster_url = COALESCE(NULLIF(excluded.poster_url, ''), release_subscriptions.poster_url),
            media_type = excluded.media_type,
            notify_web = excluded.notify_web,
            notify_telegram = excluded.notify_telegram,
            telegram_chat_id = COALESCE(excluded.telegram_chat_id, release_subscriptions.telegram_chat_id),
            last_notified_state = excluded.last_notified_state,
            notification_message = excluded.notification_message,
            updated_at = excluded.updated_at
          WHERE excluded.updated_at >= release_subscriptions.updated_at
        `);
        runSqliteTransaction(sqliteDb, () => {
          for (const sub of mSubs) {
            if (!validUserIds.has(Number(sub.user_id))) continue;
            const key = `${sub.user_id}_${String(sub.media_id)}_${sub.source}`;
            mSubMap.set(key, Number(sub.updated_at) || 0);
            upsertSub.run(
              sub.user_id,
              String(sub.media_id),
              sub.source || 'tmdb',
              sub.title || 'Релиз',
              sub.poster_url || '',
              sub.media_type || 'movie',
              sub.notify_web ? 1 : 0,
              sub.notify_telegram ? 1 : 0,
              sub.telegram_chat_id || null,
              sub.last_notified_state || 'pending',
              sub.notification_message || null,
              Number(sub.created_at) || now,
              Number(sub.updated_at) || now
            );
          }
        });
      }

      const localSubs = sqliteDb.prepare('SELECT * FROM release_subscriptions').all();
      for (const lsub of localSubs) {
        if (!validUserIds.has(Number(lsub.user_id))) continue;
        const key = `${lsub.user_id}_${String(lsub.media_id)}_${lsub.source}`;
        const mUpd = mSubMap.get(key);
        if (mUpd === undefined || (Number(lsub.updated_at) || 0) > mUpd) {
          try {
            await (pool || activePool).query(
              `INSERT INTO release_subscriptions (
                 user_id, media_id, source, title, poster_url, media_type,
                 notify_web, notify_telegram, telegram_chat_id, last_notified_state, notification_message, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 title = VALUES(title),
                 poster_url = VALUES(poster_url),
                 media_type = VALUES(media_type),
                 notify_web = VALUES(notify_web),
                 notify_telegram = VALUES(notify_telegram),
                 telegram_chat_id = VALUES(telegram_chat_id),
                 last_notified_state = VALUES(last_notified_state),
                 notification_message = VALUES(notification_message),
                 updated_at = VALUES(updated_at)`,
              [
                lsub.user_id,
                String(lsub.media_id),
                lsub.source || 'tmdb',
                lsub.title || 'Релиз',
                lsub.poster_url || '',
                lsub.media_type || 'movie',
                lsub.notify_web ? 1 : 0,
                lsub.notify_telegram ? 1 : 0,
                lsub.telegram_chat_id || null,
                lsub.last_notified_state || 'pending',
                lsub.notification_message || null,
                Number(lsub.created_at) || now,
                Number(lsub.updated_at) || now
              ]
            );
          } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
        }
      }
    } catch (subErr) {
      console.warn('[MariaDB Sync] Примечание синхронизации release_subscriptions:', subErr.message);
    }

    lastSyncAt = Date.now();
    lastSyncError = null;
    if (isInitialSync || process.env.DEBUG_SYNC === '1') {
      console.log('[MariaDB 10] Двусторонняя синхронизация завершена успешно.');
    }
    isInitialSync = false;
  } catch (err) {
    lastSyncError = err.message || String(err);
    console.error('[MariaDB 10] Ошибка фоновой синхронизации данных:', err.message);
  } finally {
    try { sqliteDb.exec('PRAGMA foreign_keys = ON;'); } catch (_) { /* storm-monolith handled */ void _; }
    syncInProgress = false;
  }
}

// ==========================================
// ОТКАЗОУСТОЙЧИВАЯ ОЧЕРЕДЬ (WRITE-AHEAD QUEUE) И GRACEFUL SHUTDOWN
// ==========================================
let sqliteFallbackQueuePersister = null;

export function registerSqliteQueuePersister(fn) {
  sqliteFallbackQueuePersister = fn;
}

export async function replayPendingMariaDbQueue(sqliteDb) {
  if (IS_TEST_RUNTIME || !pool || !isConnected || !sqliteDb) return 0;
  let totalReplayed = 0;
  try {
    const selectStmt = sqliteDb.prepare('SELECT id, sql_query, params_json, attempts FROM mariadb_sync_queue ORDER BY id ASC LIMIT 200');
    const delStmt = sqliteDb.prepare('DELETE FROM mariadb_sync_queue WHERE id = ?');
    const incStmt = sqliteDb.prepare('UPDATE mariadb_sync_queue SET attempts = attempts + 1 WHERE id = ?');

    for (let batch = 0; batch < 10; batch++) {
      const rows = selectStmt.all();
      if (!rows || rows.length === 0) break;
      let batchProgress = 0;
      for (const r of rows) {
        const active = pool;
        if (!active || !isConnected) break;
        try {
          const params = JSON.parse(r.params_json || '[]');
          const cleanParams = params.map(p => (p === undefined ? null : p));
          await active.query(r.sql_query, cleanParams);
          delStmt.run(r.id);
          totalReplayed++;
          batchProgress++;
        } catch (err) {
          if (err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST' || err.code === 'ECONNRESET') {
            isConnected = false;
            break;
          }
          if (Number(r.attempts || 0) >= 10) {
            delStmt.run(r.id);
          } else {
            incStmt.run(r.id);
          }
        }
      }
      if (batchProgress === 0 || !isConnected) break;
    }
    if (totalReplayed > 0) {
      console.log(`[MariaDB Queue] Успешно досинхронизировано отложенных операций: ${totalReplayed}`);
    }
    return totalReplayed;
  } catch (_) {
    return totalReplayed;
  }
}

export function enqueueResilientMariaDbWrite(sql, params = []) {
  return enqueueMariaDbWrite(sql, params).then(res => {
    if (res === null && !IS_TEST_RUNTIME && typeof sqliteFallbackQueuePersister === 'function') {
      try {
        sqliteFallbackQueuePersister(sql, params);
      } catch (queueErr) {
        console.warn('[MariaDB Queue] Ошибка записи резервной очереди SQLite:', queueErr?.message || queueErr);
      }
    }
    return res;
  });
}

// ==========================================
// WRITE-THROUGH ОПЕРАЦИИ ДЛЯ MARIADB 10 (FIFO + RESILIENT WAL QUEUE)
// ==========================================

export function mariaSaveUser(user) {
  const uNorm = user.username_norm || normalizeIdentity(user.username);
  const eNorm = user.email_norm || normalizeIdentity(user.email);
  const pwUpdatedAt = Number(user.password_updated_at) || 0;
  const cleanSettingsJson = stripBlacklistedKvSettingsJson(user.settings_json || '{}');
  return enqueueResilientMariaDbWrite(
    `INSERT INTO users (id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, settings_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       username = VALUES(username),
       username_norm = VALUES(username_norm),
       email = VALUES(email),
       email_norm = VALUES(email_norm),
       password_hash = CASE
         WHEN VALUES(password_updated_at) >= COALESCE(users.password_updated_at, 0) THEN VALUES(password_hash)
         ELSE users.password_hash
       END,
       password_updated_at = GREATEST(COALESCE(users.password_updated_at, 0), VALUES(password_updated_at)),
       avatar = VALUES(avatar),
       role = VALUES(role),
       settings_json = VALUES(settings_json)`,
    [
      user.id,
      user.username,
      uNorm,
      user.email,
      eNorm,
      user.password_hash,
      pwUpdatedAt,
      user.avatar || null,
      user.role || 'user',
      cleanSettingsJson,
      user.created_at || Date.now()
    ]
  );
}

export function mariaUpdateUserSettings(userId, settingsJsonOrObj) {
  if (IS_TEST_RUNTIME || !userId) return Promise.resolve(null);
  const cleanSettingsJson = stripBlacklistedKvSettingsJson(settingsJsonOrObj || '{}');
  return enqueueResilientMariaDbWrite(
    'UPDATE users SET settings_json = ? WHERE id = ?',
    [cleanSettingsJson, Number(userId)]
  );
}

export function mariaSaveSession(token, userId, expiresAt) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO sessions (token, user_id, expires_at)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)`,
    [token, userId, expiresAt]
  );
}

export function mariaTouchSessionActivity(token, lastActiveAt, ip = null, ua = null, deviceName = null) {
  // P1-1005: Небуферизуемое обновление last_active_at (не засоряет mariadb_sync_queue при простое MariaDB)
  return enqueueMariaDbWrite(
    `UPDATE sessions SET
       last_active_at = ?,
       ip_address = COALESCE(?, ip_address),
       user_agent = COALESCE(?, user_agent),
       device_name = COALESCE(?, device_name)
     WHERE token = ?`,
    [lastActiveAt, ip || null, ua || null, deviceName || null, token]
  );
}

export function mariaDeleteSession(token) {
  return enqueueResilientMariaDbWrite('DELETE FROM sessions WHERE token = ?', [token]);
}

export function mariaDeleteUserSessions(userId, keepToken = null) {
  if (keepToken) {
    return enqueueResilientMariaDbWrite(
      'DELETE FROM sessions WHERE user_id = ? AND token != ?',
      [userId, keepToken]
    );
  }
  return enqueueResilientMariaDbWrite('DELETE FROM sessions WHERE user_id = ?', [userId]);
}

export function mariaSaveBookmark(b) {
  const watchedJson = typeof b.watched_episodes_json === 'string'
    ? b.watched_episodes_json
    : (b.watched_episodes_json ? JSON.stringify(b.watched_episodes_json) : '{}');
  return enqueueResilientMariaDbWrite(
    `INSERT INTO bookmarks (
       user_id, media_id, source, title, original_title, poster_url, media_type,
       year, status, is_favorite, episodes_watched, total_episodes, progress_percent,
       last_time_seconds, watched_episodes_json, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       title = VALUES(title),
       original_title = VALUES(original_title),
       poster_url = COALESCE(NULLIF(VALUES(poster_url), ''), bookmarks.poster_url),
       media_type = VALUES(media_type),
       year = COALESCE(NULLIF(VALUES(year), ''), bookmarks.year),
       status = VALUES(status),
       is_favorite = VALUES(is_favorite),
       episodes_watched = VALUES(episodes_watched),
       total_episodes = VALUES(total_episodes),
       progress_percent = VALUES(progress_percent),
       last_time_seconds = VALUES(last_time_seconds),
       watched_episodes_json = IF(VALUES(watched_episodes_json) IS NOT NULL AND VALUES(watched_episodes_json) != '' AND VALUES(watched_episodes_json) != '{}' AND VALUES(watched_episodes_json) NOT LIKE '{"seasons":{}%', VALUES(watched_episodes_json), COALESCE(bookmarks.watched_episodes_json, '{}')),
       updated_at = VALUES(updated_at)`,
    [
      b.user_id,
      String(b.media_id),
      b.source,
      b.title,
      b.original_title || '',
      b.poster_url || '',
      b.media_type || 'movie',
      b.year || '',
      b.status,
      b.is_favorite ? 1 : 0,
      b.episodes_watched || 0,
      b.total_episodes || 0,
      b.progress_percent || 0.0,
      b.last_time_seconds || 0,
      watchedJson,
      b.updated_at || Date.now()
    ]
  );
}

export function mariaDeleteBookmark(userId, mediaId, source, matchedRows = [], title = '') {
  if (!userId) return Promise.resolve([]);
  const writes = [];
  if (mediaId && source) {
    const cleanId = String(mediaId).replace(/^[a-z]+_/, '');
    writes.push(enqueueResilientMariaDbWrite(
      'DELETE FROM bookmarks WHERE user_id = ? AND (media_id = ? OR media_id = ? OR media_id = ?)',
      [userId, String(mediaId), cleanId, `${source}_${cleanId}`]
    ));
  } else if (mediaId) {
    const cleanId = String(mediaId).replace(/^[a-z]+_/, '');
    writes.push(enqueueResilientMariaDbWrite(
      'DELETE FROM bookmarks WHERE user_id = ? AND (media_id = ? OR media_id = ?)',
      [userId, String(mediaId), cleanId]
    ));
  }
  if (Array.isArray(matchedRows) && matchedRows.length > 0) {
    for (const row of matchedRows) {
      if (row && typeof row === 'object' && row.media_id) {
        writes.push(enqueueResilientMariaDbWrite(
          'DELETE FROM bookmarks WHERE user_id = ? AND media_id = ? AND source = ?',
          [userId, String(row.media_id), String(row.source || '')]
        ));
      }
    }
  }
  if (title && String(title).trim()) {
    writes.push(enqueueResilientMariaDbWrite(
      'DELETE FROM bookmarks WHERE user_id = ? AND LOWER(TRIM(title)) = LOWER(TRIM(?))',
      [userId, String(title).trim()]
    ));
  }
  return writes.length > 0 ? Promise.allSettled(writes) : Promise.resolve([]);
}

export function mariaDeleteWatchHistory(userId, mediaId = '', title = '') {
  if (!userId) return;
  const cleanId = String(mediaId || '').trim();
  const cleanTitle = String(title || '').trim();
  if (cleanId) {
    const strippedId = cleanId.replace(/^[a-z]+_/, '');
    enqueueResilientMariaDbWrite(
      'DELETE FROM watch_history WHERE user_id = ? AND (media_id = ? OR media_id = ?)',
      [userId, cleanId, strippedId]
    );
  }
  if (cleanTitle) {
    enqueueResilientMariaDbWrite(
      'DELETE FROM watch_history WHERE user_id = ? AND LOWER(TRIM(title)) = LOWER(TRIM(?))',
      [userId, cleanTitle]
    );
  }
}

export function mariaClearUserWatchHistory(userId) {
  if (IS_TEST_RUNTIME || !userId) return Promise.resolve(null);
  return enqueueResilientMariaDbWrite(
    'DELETE FROM watch_history WHERE user_id = ?',
    [Number(userId)]
  );
}

export function mariaSaveWatchHistory(h) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO watch_history (
       user_id, media_id, source, title, poster_url, media_type, year,
       season, episode, time_seconds, real_watched_seconds, duration_seconds, progress_percent, device_name, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       media_type = VALUES(media_type),
       year = COALESCE(NULLIF(VALUES(year), ''), watch_history.year),
       time_seconds = VALUES(time_seconds),
       real_watched_seconds = GREATEST(COALESCE(watch_history.real_watched_seconds, 0), VALUES(real_watched_seconds)),
       duration_seconds = VALUES(duration_seconds),
       progress_percent = VALUES(progress_percent),
       device_name = COALESCE(NULLIF(VALUES(device_name), ''), watch_history.device_name),
       updated_at = VALUES(updated_at)`,
    [
      h.user_id,
      String(h.media_id),
      h.source,
      h.title,
      h.poster_url || '',
      h.media_type || 'movie',
      h.year || '',
      h.season || 1,
      h.episode || 1,
      h.time_seconds || 0,
      Number(h.real_watched_seconds ?? h.time_seconds) || 0,
      h.duration_seconds || 0,
      h.progress_percent || 0.0,
      h.device_name || null,
      h.updated_at || Date.now()
    ]
  );
}

const PROTECTED_OWNER_SUBQUERY = `AND user_id NOT IN (SELECT id FROM (SELECT id FROM users WHERE id IS NOT NULL AND (LOWER(username) = 'reikatari' OR username_norm = 'reikatari')) AS protected_u)`;

function runOwnerGuardedMariaDeletes(userId, statements, opName) {
  if (IS_TEST_RUNTIME) return Promise.resolve(null);
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid <= 0) return Promise.resolve(null);
  mariaWriteQueue = mariaWriteQueue
    .then(async () => {
      if (pool && isConnected) {
        try {
          const [rows] = await pool.query(
            'SELECT username, username_norm FROM users WHERE id = ? LIMIT 1',
            [uid]
          );
          if (rows && rows.length > 0) {
            const uName = normalizeIdentity(rows[0].username);
            const uNorm = normalizeIdentity(rows[0].username_norm);
            if (uName === 'reikatari' || uNorm === 'reikatari') {
              console.warn(`[MariaDB Owner Lock] Заблокирована попытка ${opName} для защищённого владельца ReiKatari (id=${uid})`);
              return null;
            }
          }
        } catch (wrSyncErr) {
          console.warn('[MariaDB] Ошибка операции БД:', wrSyncErr?.message || wrSyncErr);
        }
      }
      let lastRes = null;
      for (const { sql, params } of statements) {
        const res = await queryMariaDb(sql, params);
        if (res === null && !IS_TEST_RUNTIME && typeof sqliteFallbackQueuePersister === 'function') {
          try {
            sqliteFallbackQueuePersister(sql, params);
          } catch (queueErr) {
            console.warn('[MariaDB Queue] Ошибка пакетной записи резервной очереди SQLite:', queueErr?.message || queueErr);
          }
        }
        lastRes = res;
      }
      return lastRes;
    })
    .catch(() => null);
  return mariaWriteQueue;
}

export function mariaDeleteUserAccount(userId) {
  if (IS_TEST_RUNTIME) return Promise.resolve(null);
  return runOwnerGuardedMariaDeletes(
    userId,
    [
      { sql: `DELETE FROM sessions WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      { sql: `DELETE FROM bookmarks WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      { sql: `DELETE FROM watch_history WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      { sql: `DELETE FROM user_achievements WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      { sql: `DELETE FROM release_subscriptions WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      {
        sql: `DELETE FROM custom_list_items WHERE list_id IN (
          SELECT id FROM custom_lists WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}
        )`,
        params: [userId]
      },
      { sql: `DELETE FROM custom_lists WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      {
        sql: "DELETE FROM users WHERE id = ? AND LOWER(username) <> 'reikatari' AND COALESCE(username_norm, '') <> 'reikatari'",
        params: [userId]
      }
    ],
    'mariaDeleteUserAccount'
  );
}

export function mariaPurgeUserData(userId) {
  if (IS_TEST_RUNTIME) return Promise.resolve(null);
  return runOwnerGuardedMariaDeletes(
    userId,
    [
      { sql: `DELETE FROM bookmarks WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      { sql: `DELETE FROM watch_history WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] },
      {
        sql: `DELETE FROM custom_list_items WHERE list_id IN (
          SELECT id FROM custom_lists WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}
        )`,
        params: [userId]
      },
      { sql: `DELETE FROM custom_lists WHERE user_id = ? ${PROTECTED_OWNER_SUBQUERY}`, params: [userId] }
    ],
    'mariaPurgeUserData'
  );
}

export function mariaSaveCustomList(list) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO custom_lists (id, user_id, title, description, color, is_public, share_uuid, cover_url, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       title = VALUES(title),
       description = VALUES(description),
       color = VALUES(color),
       is_public = VALUES(is_public),
       share_uuid = COALESCE(VALUES(share_uuid), custom_lists.share_uuid),
       cover_url = COALESCE(VALUES(cover_url), custom_lists.cover_url),
       sort_order = VALUES(sort_order)`,
    [
      list.id,
      list.user_id,
      list.title,
      list.description || '',
      list.color || '#00d2ff',
      list.is_public ? 1 : 0,
      list.share_uuid || null,
      list.cover_url || null,
      Number(list.sort_order) || 0,
      list.created_at || Date.now()
    ]
  );
}

export function mariaDeleteCustomList(listId, userId) {
  return enqueueResilientMariaDbWrite('DELETE FROM custom_lists WHERE id = ? AND user_id = ?', [listId, userId]);
}

export function mariaSaveCustomListItem(item) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO custom_list_items (id, list_id, media_id, source, title, poster_url, media_type, year, rating, sort_order, added_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       title = VALUES(title),
       poster_url = VALUES(poster_url),
       media_type = VALUES(media_type),
       year = VALUES(year),
       rating = VALUES(rating),
       sort_order = VALUES(sort_order)`,
    [
      item.id || null,
      item.list_id,
      String(item.media_id),
      item.source,
      item.title,
      item.poster_url || '',
      item.media_type || 'movie',
      item.year || '',
      item.rating || 0.0,
      Number(item.sort_order) || 0,
      item.added_at || Date.now()
    ]
  );
}

export function mariaDeleteCustomListItem(listId, mediaId, source) {
  return enqueueResilientMariaDbWrite(
    'DELETE FROM custom_list_items WHERE list_id = ? AND media_id = ? AND source = ?',
    [listId, String(mediaId), source]
  );
}

export function mariaSaveReview(rev) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO reviews (id, user_id, media_id, source, title, rating, content, tone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       rating = VALUES(rating),
       content = VALUES(content),
       tone = VALUES(tone),
       updated_at = VALUES(updated_at)`,
    [
      rev.id || null,
      rev.user_id,
      String(rev.media_id),
      rev.source,
      rev.title || '',
      rev.rating || 10,
      rev.content,
      rev.tone || 'positive',
      rev.created_at || Date.now(),
      rev.updated_at || Date.now()
    ]
  );
}

export function mariaDeleteReview(reviewId, userId) {
  return enqueueResilientMariaDbWrite('DELETE FROM reviews WHERE id = ? AND user_id = ?', [reviewId, userId]);
}

export function mariaSaveReviewLike(reviewId, userId, isLike) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO review_likes (review_id, user_id, is_like, created_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       is_like = VALUES(is_like)`,
    [reviewId, userId, isLike ? 1 : 0, Date.now()]
  );
}

export function mariaDeleteReviewLike(reviewId, userId) {
  return enqueueResilientMariaDbWrite('DELETE FROM review_likes WHERE review_id = ? AND user_id = ?', [reviewId, userId]);
}

export function mariaSaveAchievement(ach) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO user_achievements (user_id, achievement_id, progress, target, unlocked, unlocked_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       progress = GREATEST(user_achievements.progress, VALUES(progress)),
       target = VALUES(target),
       unlocked = GREATEST(user_achievements.unlocked, VALUES(unlocked)),
       unlocked_at = COALESCE(user_achievements.unlocked_at, VALUES(unlocked_at))`,
    [
      ach.user_id,
      ach.achievement_id,
      ach.progress || 0,
      ach.target || 1,
      ach.unlocked ? 1 : 0,
      ach.unlocked_at || null
    ]
  );
}

export function mariaSaveWatchRoom(room) {
  const now = Date.now();
  const createdAt = Number(room.createdAt ?? room.created_at) || now;
  const updatedAt = Number(room.lastActivityAt ?? room.updatedAt ?? room.updated_at) || now;
  const isPrivate = (room.isPrivate ?? room.is_private) ? 1 : 0;
  const isLocked = (room.isLocked ?? room.is_locked) ? 1 : 0;
  const controlMode = (room.controlMode ?? room.control_mode) === 'everyone' ? 'everyone' : 'host_only';
  const hostSecretHash = typeof room.hostSecretHash === 'string' && room.hostSecretHash.trim()
    ? room.hostSecretHash.trim()
    : (typeof room.host_secret_hash === 'string' && room.host_secret_hash.trim() ? room.host_secret_hash.trim() : '');
  return enqueueResilientMariaDbWrite(
    `INSERT INTO watch_rooms (room_id, name, host_id, host_name, current_media_json, is_playing, \`current_time\`, is_private, is_locked, control_mode, host_secret_hash, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       host_id = VALUES(host_id),
       host_name = VALUES(host_name),
       current_media_json = VALUES(current_media_json),
       is_playing = VALUES(is_playing),
       \`current_time\` = VALUES(\`current_time\`),
       is_private = VALUES(is_private),
       is_locked = VALUES(is_locked),
       control_mode = VALUES(control_mode),
       host_secret_hash = IF(VALUES(host_secret_hash) <> '', VALUES(host_secret_hash), host_secret_hash),
       updated_at = VALUES(updated_at)`,
    [
      room.id,
      room.name,
      room.hostId || null,
      room.hostName || 'Гость',
      room.currentMedia ? JSON.stringify(room.currentMedia) : null,
      room.isPlaying ? 1 : 0,
      Number(room.currentTime) || 0.0,
      isPrivate,
      isLocked,
      controlMode,
      hostSecretHash,
      createdAt,
      updatedAt
    ]
  );
}

export function mariaDeleteWatchRoom(roomId) {
  return enqueueResilientMariaDbWrite('DELETE FROM watch_rooms WHERE room_id = ?', [roomId]);
}

export function mariaDeleteExpiredWatchRooms(cutoffMs) {
  const cutoff = Number(cutoffMs);
  if (!Number.isFinite(cutoff) || cutoff <= 0) return Promise.resolve(null);
  return enqueueResilientMariaDbWrite('DELETE FROM watch_rooms WHERE updated_at < ?', [cutoff]);
}

export function mariaSaveCache(source, cacheKey, dataJson, expiresAt) {
  return queryMariaDb(
    `INSERT INTO media_cache (source, cache_key, data_json, expires_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       data_json = VALUES(data_json),
       expires_at = VALUES(expires_at)`,
    [source, cacheKey, dataJson, expiresAt]
  );
}

export function mariaDeleteCache(source, cacheKey) {
  return queryMariaDb('DELETE FROM media_cache WHERE source = ? AND cache_key = ?', [source, cacheKey]);
}

export function mariaSaveSessionExtended(s) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO sessions (token, user_id, expires_at, ip_address, user_agent, device_name, last_active_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       expires_at = VALUES(expires_at),
       ip_address = COALESCE(VALUES(ip_address), sessions.ip_address),
       user_agent = COALESCE(VALUES(user_agent), sessions.user_agent),
       device_name = COALESCE(VALUES(device_name), sessions.device_name),
       last_active_at = VALUES(last_active_at)`,
    [
      s.token,
      s.user_id,
      s.expires_at,
      s.ip_address || null,
      s.user_agent || null,
      s.device_name || null,
      s.last_active_at || Date.now(),
      s.created_at || Date.now()
    ]
  );
}

export function mariaSaveWatchHistoryBatch(items = []) {
  if (!Array.isArray(items) || items.length === 0) return Promise.resolve();
  for (const h of items) {
    mariaSaveWatchHistory(h);
  }
  return mariaWriteQueue;
}

export function mariaSaveReleaseSubscription(sub) {
  return enqueueResilientMariaDbWrite(
    `INSERT INTO release_subscriptions (
       user_id, media_id, source, title, poster_url, media_type,
       notify_web, notify_telegram, telegram_chat_id, last_notified_state, notification_message, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       title = VALUES(title),
       poster_url = VALUES(poster_url),
       notify_web = VALUES(notify_web),
       notify_telegram = VALUES(notify_telegram),
       telegram_chat_id = VALUES(telegram_chat_id),
       last_notified_state = VALUES(last_notified_state),
       notification_message = VALUES(notification_message),
       updated_at = VALUES(updated_at)`,
    [
      sub.user_id,
      String(sub.media_id),
      sub.source || 'tmdb',
      sub.title,
      sub.poster_url || '',
      sub.media_type || 'movie',
      sub.notify_web ? 1 : 0,
      sub.notify_telegram ? 1 : 0,
      sub.telegram_chat_id || null,
      sub.last_notified_state || 'pending',
      sub.notification_message || null,
      sub.created_at || Date.now(),
      sub.updated_at || Date.now()
    ]
  );
}

export function mariaDeleteReleaseSubscription(userId, mediaId, source) {
  return enqueueResilientMariaDbWrite(
    'DELETE FROM release_subscriptions WHERE user_id = ? AND media_id = ? AND source = ?',
    [userId, String(mediaId), source || 'tmdb']
  );
}

export function mariaUpsertCatalogItems(items = []) {
  if (IS_TEST_RUNTIME || !Array.isArray(items) || items.length === 0) {
    return Promise.resolve(0);
  }
  const chunkSize = 50;
  let queuedCount = 0;

  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize).filter(it => it && it.canonical_key && it.media_type);
    if (chunk.length === 0) continue;

    const placeholders = [];
    const params = [];
    const now = Date.now();

    for (const row of chunk) {
      const mType = String(row.media_type || 'movie').slice(0, 32);
      const pSource = String(row.primary_source || 'tmdb').slice(0, 64);
      const isSeriesRow = ['series', 'cartoon-series', 'anime-series', 'show'].includes(mType);
      const safeKp = sanitizeMediaRating(row.rating_kp, { source: 'kinopoisk' });
      const safeImdb = sanitizeMediaRating(row.rating_imdb, { source: 'imdb' });
      const safeRawRating = sanitizeMediaRating(row.rating, {
        source: pSource,
        isSeries: isSeriesRow,
        allowExactTen: pSource.toLowerCase() !== 'fanfilm4k'
      });
      const safeRating = (safeRawRating === 10 && (safeKp > 0 || safeImdb > 0))
        ? (safeKp > 0 ? safeKp : safeImdb)
        : (safeRawRating > 0 ? safeRawRating : (safeKp > 0 ? safeKp : safeImdb));
      const normTier = normalizeQualityTier(row.quality_tier, {
        qualityBadge: String(row.quality_badge || ''),
        isVerified4k: Boolean(row.is_verified_4k) && !row.is_cam_or_ts && !row.is_upcoming,
        isCamOrTs: Boolean(row.is_cam_or_ts),
        isUpcoming: Boolean(row.is_upcoming)
      });

      placeholders.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      params.push(
        String(row.canonical_key || '').slice(0, 191),
        mType,
        String(row.primary_id || '').slice(0, 191),
        pSource,
        String(row.title || '').slice(0, 500),
        String(row.title_norm || '').slice(0, 191),
        String(row.original_title || '').slice(0, 500),
        String(row.original_title_norm || '').slice(0, 191),
        Math.min(65535, Math.max(0, parseInt(row.premiere_year, 10) || 0)),
        Math.min(65535, Math.max(0, parseInt(row.latest_season_year, 10) || 0)),
        String(row.release_date || '').slice(0, 32),
        String(row.poster_url || ''),
        String(row.backdrop_url || ''),
        row.poster_verified ? 1 : 0,
        safeRating,
        safeKp,
        safeImdb,
        Number(row.popularity) || 0.0,
        Math.max(0, parseInt(row.vote_count, 10) || 0),
        String(row.genres_json || '[]'),
        String(row.countries_json || '[]'),
        String(row.source_ids_json || '{}'),
        String(row.tmdb_id || '').slice(0, 64),
        String(row.kp_id || '').slice(0, 64),
        String(row.lift_id || '').slice(0, 64),
        String(row.fanfilm_url || ''),
        String(row.anilibria_id || '').slice(0, 64),
        String(row.anixart_id || '').slice(0, 64),
        normTier.slice(0, 32),
        String(row.quality_badge || '').slice(0, 64),
        row.is_verified_4k && !row.is_cam_or_ts && !row.is_upcoming ? 1 : 0,
        row.is_cam_or_ts ? 1 : 0,
        row.is_upcoming ? 1 : 0,
        Math.min(65535, Math.max(0, parseInt(row.seasons_count, 10) || 0)),
        String(row.description || ''),
        Math.max(0, parseInt(row.category_flags, 10) || 0),
        String(row.payload_json || '{}'),
        Number(row.synced_at) || now,
        Number(row.updated_at) || now
      );
      queuedCount++;
    }

    const sql = `
      INSERT INTO media_catalog_items (
        canonical_key, media_type, primary_id, primary_source, title, title_norm,
        original_title, original_title_norm, premiere_year, latest_season_year, release_date,
        poster_url, backdrop_url, poster_verified, rating, rating_kp, rating_imdb,
        popularity, vote_count, genres_json, countries_json, source_ids_json,
        tmdb_id, kp_id, lift_id, fanfilm_url, anilibria_id, anixart_id,
        quality_tier, quality_badge, is_verified_4k, is_cam_or_ts, is_upcoming,
        seasons_count, description, category_flags, payload_json, synced_at, updated_at
      ) VALUES ${placeholders.join(', ')}
      ON DUPLICATE KEY UPDATE
        primary_id = COALESCE(NULLIF(VALUES(primary_id), ''), media_catalog_items.primary_id),
        primary_source = COALESCE(NULLIF(VALUES(primary_source), ''), media_catalog_items.primary_source),
        title = COALESCE(NULLIF(VALUES(title), ''), media_catalog_items.title),
        title_norm = COALESCE(NULLIF(VALUES(title_norm), ''), media_catalog_items.title_norm),
        original_title = COALESCE(NULLIF(VALUES(original_title), ''), media_catalog_items.original_title),
        original_title_norm = COALESCE(NULLIF(VALUES(original_title_norm), ''), media_catalog_items.original_title_norm),
        premiere_year = CASE
          WHEN media_catalog_items.premiere_year >= 1900 AND VALUES(premiere_year) >= 1900
            THEN LEAST(media_catalog_items.premiere_year, VALUES(premiere_year))
          ELSE GREATEST(media_catalog_items.premiere_year, VALUES(premiere_year))
        END,
        latest_season_year = GREATEST(media_catalog_items.latest_season_year, VALUES(latest_season_year)),
        release_date = COALESCE(NULLIF(VALUES(release_date), ''), media_catalog_items.release_date),
        poster_url = CASE
          WHEN media_catalog_items.poster_verified = 1 AND COALESCE(media_catalog_items.poster_url, '') != ''
            THEN media_catalog_items.poster_url
          WHEN COALESCE(VALUES(poster_url), '') != ''
            THEN VALUES(poster_url)
          ELSE media_catalog_items.poster_url
        END,
        backdrop_url = COALESCE(NULLIF(VALUES(backdrop_url), ''), media_catalog_items.backdrop_url),
        poster_verified = GREATEST(media_catalog_items.poster_verified, VALUES(poster_verified)),
        rating = CASE
          WHEN GREATEST(
            CASE WHEN media_catalog_items.rating_kp <= 10 THEN media_catalog_items.rating_kp ELSE 0 END,
            CASE WHEN VALUES(rating_kp) <= 10 THEN VALUES(rating_kp) ELSE 0 END
          ) > 0 THEN GREATEST(
            CASE WHEN media_catalog_items.rating_kp <= 10 THEN media_catalog_items.rating_kp ELSE 0 END,
            CASE WHEN VALUES(rating_kp) <= 10 THEN VALUES(rating_kp) ELSE 0 END
          )
          WHEN GREATEST(
            CASE WHEN media_catalog_items.rating_imdb <= 10 THEN media_catalog_items.rating_imdb ELSE 0 END,
            CASE WHEN VALUES(rating_imdb) <= 10 THEN VALUES(rating_imdb) ELSE 0 END
          ) > 0 THEN GREATEST(
            CASE WHEN media_catalog_items.rating_imdb <= 10 THEN media_catalog_items.rating_imdb ELSE 0 END,
            CASE WHEN VALUES(rating_imdb) <= 10 THEN VALUES(rating_imdb) ELSE 0 END
          )
          ELSE GREATEST(
            CASE WHEN media_catalog_items.rating > 0 AND media_catalog_items.rating <= 10 THEN media_catalog_items.rating ELSE 0 END,
            CASE WHEN VALUES(rating) > 0 AND VALUES(rating) <= 10 THEN VALUES(rating) ELSE 0 END
          )
        END,
        rating_kp = GREATEST(
          CASE WHEN media_catalog_items.rating_kp <= 10 THEN media_catalog_items.rating_kp ELSE 0 END,
          CASE WHEN VALUES(rating_kp) <= 10 THEN VALUES(rating_kp) ELSE 0 END
        ),
        rating_imdb = GREATEST(
          CASE WHEN media_catalog_items.rating_imdb <= 10 THEN media_catalog_items.rating_imdb ELSE 0 END,
          CASE WHEN VALUES(rating_imdb) <= 10 THEN VALUES(rating_imdb) ELSE 0 END
        ),
        popularity = GREATEST(media_catalog_items.popularity, VALUES(popularity)),
        vote_count = GREATEST(media_catalog_items.vote_count, VALUES(vote_count)),
        genres_json = CASE
          WHEN COALESCE(VALUES(genres_json), '') NOT IN ('', '[]') THEN VALUES(genres_json)
          ELSE media_catalog_items.genres_json
        END,
        countries_json = CASE
          WHEN COALESCE(VALUES(countries_json), '') NOT IN ('', '[]') THEN VALUES(countries_json)
          ELSE media_catalog_items.countries_json
        END,
        source_ids_json = VALUES(source_ids_json),
        tmdb_id = COALESCE(NULLIF(VALUES(tmdb_id), ''), media_catalog_items.tmdb_id),
        kp_id = COALESCE(NULLIF(VALUES(kp_id), ''), media_catalog_items.kp_id),
        lift_id = COALESCE(NULLIF(VALUES(lift_id), ''), media_catalog_items.lift_id),
        fanfilm_url = COALESCE(NULLIF(VALUES(fanfilm_url), ''), media_catalog_items.fanfilm_url),
        anilibria_id = COALESCE(NULLIF(VALUES(anilibria_id), ''), media_catalog_items.anilibria_id),
        anixart_id = COALESCE(NULLIF(VALUES(anixart_id), ''), media_catalog_items.anixart_id),
        quality_tier = CASE
          WHEN VALUES(is_upcoming) = 1 THEN 'upcoming'
          WHEN VALUES(is_cam_or_ts) = 1 THEN 'cam_ts'
          WHEN VALUES(is_verified_4k) = 1 THEN '4k_uhd'
          WHEN media_catalog_items.quality_tier = '4k_uhd' THEN '4k_uhd'
          WHEN VALUES(quality_tier) = '2k_qhd' OR media_catalog_items.quality_tier = '2k_qhd' THEN '2k_qhd'
          WHEN VALUES(quality_tier) = '1080p_fhd' OR media_catalog_items.quality_tier = '1080p_fhd' THEN '1080p_fhd'
          WHEN VALUES(quality_tier) = '720p_hd' OR media_catalog_items.quality_tier = '720p_hd' THEN '720p_hd'
          WHEN VALUES(quality_tier) = '480p_sd' OR media_catalog_items.quality_tier = '480p_sd' THEN '480p_sd'
          ELSE media_catalog_items.quality_tier
        END,
        quality_badge = COALESCE(NULLIF(VALUES(quality_badge), ''), media_catalog_items.quality_badge),
        is_verified_4k = CASE
          WHEN VALUES(is_cam_or_ts) = 1 OR VALUES(is_upcoming) = 1 THEN 0
          ELSE GREATEST(media_catalog_items.is_verified_4k, VALUES(is_verified_4k))
        END,
        is_cam_or_ts = VALUES(is_cam_or_ts),
        is_upcoming = VALUES(is_upcoming),
        seasons_count = GREATEST(media_catalog_items.seasons_count, VALUES(seasons_count)),
        description = CASE
          WHEN CHAR_LENGTH(COALESCE(VALUES(description), '')) > CHAR_LENGTH(COALESCE(media_catalog_items.description, ''))
            THEN VALUES(description)
          ELSE media_catalog_items.description
        END,
        category_flags = (media_catalog_items.category_flags | VALUES(category_flags)),
        payload_json = VALUES(payload_json),
        synced_at = GREATEST(media_catalog_items.synced_at, VALUES(synced_at)),
        updated_at = GREATEST(media_catalog_items.updated_at, VALUES(updated_at))
    `;

    enqueueMariaDbWrite(sql, params);
  }

  return mariaWriteQueue.then(() => queuedCount).catch(() => 0);
}

export function mariaRepairCatalogRatingsAndQuality(currentYear = new Date().getFullYear()) {
  if (IS_TEST_RUNTIME) return Promise.resolve(0);
  const safeYr = parseInt(currentYear, 10) || new Date().getFullYear();
  enqueueResilientMariaDbWrite('UPDATE media_catalog_items SET rating_kp = 0 WHERE rating_kp < 0 OR rating_kp > 10', []);
  enqueueResilientMariaDbWrite('UPDATE media_catalog_items SET rating_imdb = 0 WHERE rating_imdb < 0 OR rating_imdb > 10', []);
  enqueueResilientMariaDbWrite(
    `UPDATE media_catalog_items
     SET rating = CASE
       WHEN rating_kp > 0 AND rating_kp <= 10 THEN rating_kp
       WHEN rating_imdb > 0 AND rating_imdb <= 10 THEN rating_imdb
       ELSE 0
     END
     WHERE rating > 10 OR rating < 0 OR (rating = 10 AND (rating_kp > 0 OR rating_imdb > 0))`,
    []
  );
  enqueueResilientMariaDbWrite(
    `UPDATE media_catalog_items
     SET rating = 0
     WHERE LOWER(primary_source) = 'fanfilm4k'
       AND rating_kp = 0
       AND rating_imdb = 0
       AND (
         rating >= 10
         OR (
           media_type IN ('series', 'cartoon-series', 'anime-series', 'show')
           AND rating > 0
           AND rating = FLOOR(rating)
         )
       )`,
    []
  );
  enqueueResilientMariaDbWrite(
    "UPDATE media_catalog_items SET quality_tier = 'cam_ts', is_verified_4k = 0 WHERE is_cam_or_ts = 1 AND quality_tier != 'cam_ts'",
    []
  );
  enqueueResilientMariaDbWrite(
    "UPDATE media_catalog_items SET quality_tier = '4k_uhd', quality_badge = '4K UHD' WHERE is_verified_4k = 1 AND is_cam_or_ts = 0 AND is_upcoming = 0 AND (quality_tier != '4k_uhd' OR quality_badge != '4K UHD')",
    []
  );
  enqueueResilientMariaDbWrite(
    "UPDATE media_catalog_items SET quality_tier = '1080p_fhd', quality_badge = '1080p FHD' WHERE is_verified_4k = 0 AND is_cam_or_ts = 0 AND is_upcoming = 0 AND LOWER(quality_tier) = '4k'",
    []
  );
  enqueueResilientMariaDbWrite(
    "UPDATE media_catalog_items SET quality_badge = '1080p FHD' WHERE is_verified_4k = 0 AND is_cam_or_ts = 0 AND is_upcoming = 0 AND quality_tier = '1080p_fhd' AND quality_badge != '1080p FHD'",
    []
  );
  enqueueResilientMariaDbWrite(
    "UPDATE media_catalog_items SET quality_tier = '1080p_fhd', quality_badge = '1080p FHD' WHERE is_cam_or_ts = 0 AND is_upcoming = 0 AND is_verified_4k = 0 AND LOWER(quality_tier) IN ('1080p', 'fhd', 'fullhd', 'full_hd', 'full hd', 'hd')",
    []
  );
  enqueueResilientMariaDbWrite(
    "UPDATE media_catalog_items SET quality_tier = '720p_hd', quality_badge = '720p HD' WHERE is_cam_or_ts = 0 AND is_upcoming = 0 AND is_verified_4k = 0 AND LOWER(quality_tier) = '720p'",
    []
  );
  enqueueResilientMariaDbWrite(
    `UPDATE media_catalog_items
     SET quality_tier = '1080p_fhd', quality_badge = '1080p FHD'
     WHERE quality_tier = 'unknown'
       AND is_cam_or_ts = 0
       AND is_upcoming = 0
       AND LOWER(primary_source) = 'fanfilm4k'
       AND (
         media_type IN ('series', 'cartoon-series', 'anime-series', 'show')
         OR (premiere_year > 1900 AND premiere_year < ?)
       )`,
    [safeYr]
  );
  enqueueResilientMariaDbWrite(
    "DELETE FROM media_cache WHERE cache_key LIKE 'catalog_v3_%'",
    []
  );
  return mariaWriteQueue.then(() => 1).catch(() => 0);
}

export async function closeMariaDbPool() {
  try {
    await mariaWriteQueue.catch(() => {});
    if (pool) {
      await pool.end();
      pool = null;
      isConnected = false;
    }
  } catch (_) { /* storm-monolith handled */ void _; }
}
