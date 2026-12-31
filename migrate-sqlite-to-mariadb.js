/**
 * STORM MULTIMEDIA - Безопасная двусторонняя синхронизация SQLite <-> MariaDB 10
 * Покрывает: users, sessions, bookmarks, watch_history, custom_lists, custom_list_items,
 * user_achievements, release_subscriptions, reviews, review_likes, watch_rooms, media_cache.
 * НИКОГДА не удаляет реальных пользователей и НИКОГДА не печатает пароли или хеши.
 */
import './env-loader.js';
import {
  db,
  ACTIVE_DB_PATH,
  initMariaDb,
  isMariaDbActive,
  getMariaDbHost,
  getMariaDbDiagnostics,
  syncFromMariaDbToSqlite,
  checkpointWal,
  closeMariaDbPool
} from './db.js';
import { getMariaDbPool, replayPendingMariaDbQueue } from './mariadb.js';

const SYNC_TABLES = [
  'users',
  'bookmarks',
  'watch_history',
  'custom_lists',
  'custom_list_items',
  'user_achievements',
  'release_subscriptions',
  'watch_rooms',
  'reviews',
  'review_likes'
];

async function collectTableCounts(pool) {
  const counts = {};
  for (const tbl of SYNC_TABLES) {
    let sqliteCount = 0;
    let mariaCount = 0;
    try {
      sqliteCount = Number(db.prepare(`SELECT COUNT(*) AS c FROM ${tbl}`).get()?.c || 0);
    } catch (_) { /* storm-monolith handled */ void _; }
    try {
      const [rows] = await pool.query(`SELECT COUNT(*) AS c FROM ${tbl}`);
      mariaCount = Number(rows?.[0]?.c || 0);
    } catch (_) { /* storm-monolith handled */ void _; }
    counts[tbl] = { sqlite: sqliteCount, mariadb: mariaCount };
  }
  return counts;
}

export async function runBidirectionalMigration({ dryRun = false, includeCache = true } = {}) {
  if (!process.env.DB_PASS && !process.env.DB_ALLOW_EMPTY_PASS) {
    throw new Error('Укажите DB_HOST, DB_USER и DB_PASS в локальном файле .env');
  }

  console.log(`[Migrate] Локальная БД SQLite: ${ACTIVE_DB_PATH}`);
  await initMariaDb(true);
  if (!isMariaDbActive()) {
    const diag = getMariaDbDiagnostics();
    throw new Error(`Не удалось подключиться к MariaDB 10: ${diag.lastInitError || 'unknown error'}`);
  }

  const pool = getMariaDbPool();
  console.log(`[Migrate] Подключено к MariaDB 10 (${getMariaDbHost()}:${process.env.DB_PORT || '3306'} / ${process.env.DB_NAME || 'stormmultimedia'})`);

  const before = await collectTableCounts(pool);
  console.log('[Migrate] Состояние ДО синхронизации:');
  for (const tbl of SYNC_TABLES) {
    const c = before[tbl];
    console.log(`  - ${tbl}: SQLite=${c.sqlite}, MariaDB=${c.mariadb}`);
  }

  const pendingBefore = Number(db.prepare('SELECT COUNT(*) AS c FROM mariadb_sync_queue').get()?.c || 0);
  console.log(`  - mariadb_sync_queue (pending): ${pendingBefore}`);

  if (dryRun) {
    console.log('[Migrate] Режим --dry-run: изменения не применялись.');
    await closeMariaDbPool();
    return { dryRun: true, before };
  }

  console.log('[Migrate] 1/3 Проигрывание очереди mariadb_sync_queue...');
  const replayed = await replayPendingMariaDbQueue(db);
  console.log(`[Migrate] Выполнено отложенных операций: ${replayed}`);

  console.log('[Migrate] 2/3 Двусторонняя синхронизация всех пользовательских таблиц...');
  await syncFromMariaDbToSqlite(db);

  if (includeCache) {
    console.log('[Migrate] 3/3 Перенос актуального media_cache...');
    const now = Date.now();
    const cacheItems = db.prepare('SELECT source, cache_key, data_json, expires_at FROM media_cache WHERE expires_at > ?').all(now);
    let cacheUpserted = 0;
    for (const c of cacheItems) {
      try {
        await pool.query(
          `INSERT INTO media_cache (source, cache_key, data_json, expires_at)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE data_json = VALUES(data_json), expires_at = VALUES(expires_at)`,
          [c.source, c.cache_key, c.data_json, c.expires_at]
        );
        cacheUpserted++;
      } catch (_) { /* storm-monolith handled */ void _; }
    }
    console.log(`[Migrate] Синхронизировано записей media_cache: ${cacheUpserted}`);
  }

  const after = await collectTableCounts(pool);
  const pendingAfter = Number(db.prepare('SELECT COUNT(*) AS c FROM mariadb_sync_queue').get()?.c || 0);

  console.log('[Migrate] Состояние ПОСЛЕ синхронизации:');
  for (const tbl of SYNC_TABLES) {
    const c = after[tbl];
    const matchTag = c.sqlite === c.mariadb ? 'OK' : 'DIFF';
    console.log(`  - ${tbl}: SQLite=${c.sqlite}, MariaDB=${c.mariadb} [${matchTag}]`);
  }
  console.log(`  - mariadb_sync_queue (pending): ${pendingAfter}`);

  checkpointWal();
  await closeMariaDbPool();
  return { dryRun: false, before, after, replayed, pendingAfter };
}

if (process.argv[1] && process.argv[1].endsWith('migrate-sqlite-to-mariadb.js')) {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const includeCache = !args.has('--no-cache');
  runBidirectionalMigration({ dryRun, includeCache })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Migrate] ОШИБКА:', err?.message || err);
      process.exit(1);
    });
}
