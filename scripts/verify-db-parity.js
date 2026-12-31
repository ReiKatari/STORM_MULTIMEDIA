/**
 * STORM MULTIMEDIA - Проверка паритета SQLite <-> MariaDB 10 (по умолчанию строго READ-ONLY)
 * Проверяет: users (включая схему и совпадение password_hash без печати хешей!),
 * bookmarks, watch_history, custom_lists, custom_list_items, user_achievements,
 * release_subscriptions, а также очередь mariadb_sync_queue.
 *
 * Использование:
 *   node scripts/verify-db-parity.js            # read-only проверка паритета
 *   node scripts/verify-db-parity.js --json     # вывод отчета в JSON
 *   node scripts/verify-db-parity.js --sync     # выполнить безопасную двустороннюю синхронизацию и проверить снова
 */
import '../env-loader.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';
import { normalizeIdentity } from '../mariadb.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function detectHashScheme(hash) {
  const h = String(hash || '').trim();
  if (!h) return 'empty';
  if (h.startsWith('scrypt$')) return 'scrypt';
  if (h.startsWith('pbkdf2$')) return 'pbkdf2';
  if (h.includes(':')) return 'legacy_pbkdf2_colon';
  return 'unknown';
}

async function openMariaReadPool() {
  const password = process.env.DB_PASS || '';
  if (!password && !process.env.DB_ALLOW_EMPTY_PASS) {
    throw new Error('DB_PASS is empty in environment/.env - cannot verify MariaDB parity');
  }
  const port = parseInt(process.env.DB_PORT || '3306', 10);
  const user = process.env.DB_USER || 'root';
  const database = process.env.DB_NAME || 'stormmultimedia';
  let isInsideDocker = false;
  try { isInsideDocker = fs.existsSync('/.dockerenv'); } catch (_) { /* storm-monolith handled */ void _; }

  const hosts = Array.from(new Set([
    process.env.DB_HOST || (isInsideDocker ? 'host.docker.internal' : '127.0.0.1'),
    process.env.DB_HOST_FALLBACK || '',
    ...(isInsideDocker ? ['host.docker.internal'] : [])
  ].map(h => String(h || '').trim()).filter(Boolean)));

  const errors = [];
  for (const host of hosts) {
    let pool = null;
    try {
      pool = mysql.createPool({
        host,
        port,
        user,
        password,
        database,
        connectTimeout: 4000,
        connectionLimit: 4
      });
      await pool.query('SELECT 1 AS ok');
      return { pool, host, port, database };
    } catch (err) {
      errors.push(`${host}:${port} (${err.code || err.message})`);
      if (pool) await pool.end().catch(() => {});
    }
  }
  throw new Error(`MariaDB unreachable: ${errors.join(', ')}`);
}

function diffKeySets(sqliteKeys, mariaKeys) {
  const onlyInSqlite = [];
  const onlyInMaria = [];
  for (const k of sqliteKeys) {
    if (!mariaKeys.has(k)) onlyInSqlite.push(k);
  }
  for (const k of mariaKeys) {
    if (!sqliteKeys.has(k)) onlyInMaria.push(k);
  }
  return {
    sqliteCount: sqliteKeys.size,
    mariaCount: mariaKeys.size,
    onlyInSqliteCount: onlyInSqlite.length,
    onlyInMariaCount: onlyInMaria.length,
    inParity: onlyInSqlite.length === 0 && onlyInMaria.length === 0
  };
}

export async function verifyDbParity({ sqlitePath = null } = {}) {
  const targetSqlitePath = sqlitePath
    ? path.resolve(sqlitePath)
    : path.resolve(process.env.STORM_DB_PATH || process.env.DB_PATH || path.join(rootDir, 'storm_multimedia.db'));

  if (!fs.existsSync(targetSqlitePath)) {
    throw new Error(`SQLite database not found at ${targetSqlitePath}`);
  }

  const sqliteDb = new DatabaseSync(targetSqlitePath, { readOnly: true });
  sqliteDb.exec('PRAGMA busy_timeout = 10000;');
  const { pool, host, port, database } = await openMariaReadPool();

  try {
    // 1. Проверка схемы колонок users в обеих БД
    const sqliteUserCols = sqliteDb.prepare('PRAGMA table_info(users)').all().map(c => c.name);
    const [mariaUserColsRows] = await pool.query('SHOW COLUMNS FROM users');
    const mariaColsMap = new Map((mariaUserColsRows || []).map(c => [String(c.Field), String(c.Type)]));
    const mariaPwType = mariaColsMap.get('password_hash') || 'missing';
    const pwLenMatch = mariaPwType.toLowerCase().match(/^(?:var)?char\((\d+)\)/);
    const mariaPwLengthOk = !pwLenMatch || parseInt(pwLenMatch[1], 10) >= 255;

    const schemaReport = {
      sqliteHasUsernameNorm: sqliteUserCols.includes('username_norm'),
      sqliteHasEmailNorm: sqliteUserCols.includes('email_norm'),
      sqliteHasPasswordUpdatedAt: sqliteUserCols.includes('password_updated_at'),
      mariaPasswordHashType: mariaPwType,
      mariaPasswordHashLengthOk: mariaPwLengthOk,
      mariaHasUsernameNorm: mariaColsMap.has('username_norm'),
      mariaHasEmailNorm: mariaColsMap.has('email_norm'),
      mariaHasPasswordUpdatedAt: mariaColsMap.has('password_updated_at')
    };

    // 2. Сравнение таблицы users (строго БЕЗ вывода паролей и хешей!)
    const sUsers = sqliteDb.prepare('SELECT * FROM users ORDER BY id ASC').all();
    const [mUsersRaw] = await pool.query('SELECT * FROM users ORDER BY id ASC');
    const mUsers = Array.isArray(mUsersRaw) ? mUsersRaw : [];

    const mByNorm = new Map();
    const sByNorm = new Map();
    for (const u of mUsers) {
      const k = normalizeIdentity(u.username_norm || u.username);
      mByNorm.set(k, u);
    }
    for (const u of sUsers) {
      const k = normalizeIdentity(u.username_norm || u.username);
      sByNorm.set(k, u);
    }

    const usersOnlyInSqlite = [];
    const usersOnlyInMaria = [];
    const usersHashDrift = [];
    const usersIdDrift = [];

    for (const [k, su] of sByNorm.entries()) {
      const mu = mByNorm.get(k);
      if (!mu) {
        usersOnlyInSqlite.push({ id: Number(su.id), username: su.username, role: su.role || 'user' });
        continue;
      }
      if (Number(su.id) !== Number(mu.id)) {
        usersIdDrift.push({ username: su.username, sqliteId: Number(su.id), mariaId: Number(mu.id) });
      }
      const sHash = String(su.password_hash || '').trim();
      const mHash = String(mu.password_hash || '').trim();
      if (sHash !== mHash) {
        usersHashDrift.push({
          username: su.username,
          sqliteId: Number(su.id),
          mariaId: Number(mu.id),
          hashMatches: false,
          sqliteHashScheme: detectHashScheme(sHash),
          mariaHashScheme: detectHashScheme(mHash),
          sqlitePasswordUpdatedAt: Number(su.password_updated_at || 0),
          mariaPasswordUpdatedAt: Number(mu.password_updated_at || 0)
        });
      }
    }
    for (const [k, mu] of mByNorm.entries()) {
      if (!sByNorm.has(k)) {
        usersOnlyInMaria.push({ id: Number(mu.id), username: mu.username, role: mu.role || 'user' });
      }
    }

    // 3. Сравнение дочерних таблиц по натуральным ключам (только для существующих пользователей; сироты считаются отдельно)
    const validUserIds = new Set([...sUsers.map(u => Number(u.id)), ...mUsers.map(u => Number(u.id))]);
    const loadKeys = async (table, sql, keyFn, userIdCol = 'user_id') => {
      const sSet = new Set();
      const mSet = new Set();
      let orphanSqliteCount = 0;
      let orphanMariaCount = 0;
      try {
        for (const row of sqliteDb.prepare(sql).all()) {
          if (userIdCol && row[userIdCol] !== undefined && !validUserIds.has(Number(row[userIdCol]))) {
            orphanSqliteCount++;
            continue;
          }
          sSet.add(keyFn(row));
        }
      } catch (_) { /* storm-monolith handled */ void _; }
      try {
        const [rows] = await pool.query(sql);
        for (const row of (rows || [])) {
          if (userIdCol && row[userIdCol] !== undefined && !validUserIds.has(Number(row[userIdCol]))) {
            orphanMariaCount++;
            continue;
          }
          mSet.add(keyFn(row));
        }
      } catch (_) { /* storm-monolith handled */ void _; }
      return { ...diffKeySets(sSet, mSet), orphanSqliteCount, orphanMariaCount };
    };

    const tables = {
      bookmarks: await loadKeys(
        'bookmarks',
        'SELECT user_id, media_id, source FROM bookmarks',
        r => `${r.user_id}|${String(r.media_id)}|${r.source}`
      ),
      watch_history: await loadKeys(
        'watch_history',
        'SELECT user_id, media_id, source, season, episode FROM watch_history',
        r => `${r.user_id}|${String(r.media_id)}|${r.source}|${r.season || 1}|${r.episode || 1}`
      ),
      custom_lists: await loadKeys(
        'custom_lists',
        'SELECT id, user_id, title FROM custom_lists',
        r => `${r.id}|${r.user_id}`
      ),
      custom_list_items: await loadKeys(
        'custom_list_items',
        'SELECT list_id, media_id, source FROM custom_list_items',
        r => `${r.list_id}|${String(r.media_id)}|${r.source}`,
        null
      ),
      user_achievements: await loadKeys(
        'user_achievements',
        'SELECT user_id, achievement_id FROM user_achievements',
        r => `${r.user_id}|${r.achievement_id}`
      ),
      release_subscriptions: await loadKeys(
        'release_subscriptions',
        'SELECT user_id, media_id, source FROM release_subscriptions',
        r => `${r.user_id}|${String(r.media_id)}|${r.source}`
      )
    };

    let pendingQueue = 0;
    try {
      pendingQueue = Number(sqliteDb.prepare('SELECT COUNT(*) AS c FROM mariadb_sync_queue').get()?.c || 0);
    } catch (_) { /* storm-monolith handled */ void _; }

    const usersInParity = usersOnlyInSqlite.length === 0 && usersOnlyInMaria.length === 0 && usersHashDrift.length === 0 && usersIdDrift.length === 0;
    const allTablesInParity = Object.values(tables).every(t => t.inParity);
    const overallParity = usersInParity && allTablesInParity && pendingQueue === 0 && schemaReport.mariaPasswordHashLengthOk;

    return {
      ok: overallParity,
      sqlitePath: targetSqlitePath,
      mariadb: { host, port, database },
      schema: schemaReport,
      pendingQueue,
      users: {
        sqliteCount: sUsers.length,
        mariaCount: mUsers.length,
        inParity: usersInParity,
        onlyInSqlite: usersOnlyInSqlite,
        onlyInMaria: usersOnlyInMaria,
        idDrift: usersIdDrift,
        passwordHashDrift: usersHashDrift
      },
      tables
    };
  } finally {
    try { sqliteDb.close(); } catch (_) { /* storm-monolith handled */ void _; }
    await pool.end().catch(() => {});
  }
}

if (process.argv[1] && process.argv[1].endsWith('verify-db-parity.js')) {
  const args = new Set(process.argv.slice(2));
  const asJson = args.has('--json');
  const doSync = args.has('--sync');

  (async () => {
    if (doSync) {
      const { runBidirectionalMigration } = await import('../migrate-sqlite-to-mariadb.js');
      await runBidirectionalMigration({ dryRun: false, includeCache: false });
    }
    const report = await verifyDbParity();
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log('=== STORM MULTIMEDIA - DB Parity Verification ===');
      console.log(`SQLite:  ${report.sqlitePath}`);
      console.log(`MariaDB: ${report.mariadb.host}:${report.mariadb.port}/${report.mariadb.database}`);
      console.log(`Schema:  maria.password_hash=${report.schema.mariaPasswordHashType} (ok=${report.schema.mariaPasswordHashLengthOk}), ` +
        `sqlite_norm=${report.schema.sqliteHasUsernameNorm && report.schema.sqliteHasEmailNorm}, ` +
        `maria_norm=${report.schema.mariaHasUsernameNorm && report.schema.mariaHasEmailNorm}`);
      console.log(`Queue:   mariadb_sync_queue pending=${report.pendingQueue}`);
      console.log(`Users:   SQLite=${report.users.sqliteCount}, MariaDB=${report.users.mariaCount}, inParity=${report.users.inParity}`);
      if (report.users.onlyInSqlite.length > 0) {
        console.log(`  - Only in SQLite: ${report.users.onlyInSqlite.map(u => `${u.username}(id=${u.id})`).join(', ')}`);
      }
      if (report.users.onlyInMaria.length > 0) {
        console.log(`  - Only in MariaDB: ${report.users.onlyInMaria.map(u => `${u.username}(id=${u.id})`).join(', ')}`);
      }
      if (report.users.idDrift.length > 0) {
        console.log(`  - ID drift: ${report.users.idDrift.map(u => `${u.username}(sqlite=${u.sqliteId},maria=${u.mariaId})`).join(', ')}`);
      }
      if (report.users.passwordHashDrift.length > 0) {
        console.log(`  - Password hash drift: ${report.users.passwordHashDrift.map(u => `${u.username}(sqlite=${u.sqliteHashScheme}@${u.sqlitePasswordUpdatedAt},maria=${u.mariaHashScheme}@${u.mariaPasswordUpdatedAt})`).join(', ')}`);
      }
      for (const [tbl, info] of Object.entries(report.tables)) {
        const tag = info.inParity ? 'OK' : `DRIFT (+sqlite:${info.onlyInSqliteCount}, +maria:${info.onlyInMariaCount})`;
        console.log(`  - ${tbl}: SQLite=${info.sqliteCount}, MariaDB=${info.mariaCount} [${tag}]`);
      }
      console.log(`RESULT:  ${report.ok ? 'PARITY OK' : 'DRIFT DETECTED'}`);
    }
    process.exit(report.ok ? 0 : 2);
  })().catch((err) => {
    console.error('[Verify Parity] ОШИБКА:', err?.message || err);
    process.exit(1);
  });
}
