/**
 * STORM MULTIMEDIA - Автоматическая синхронизация файлов в контейнер Synology NAS (Portainer Docker API)
 */
import '../env-loader.js';
import fs from 'fs';
import path from 'path';

function collectDirFiles(dirRel, out = []) {
  if (!fs.existsSync(dirRel)) return out;
  for (const entry of fs.readdirSync(dirRel, { withFileTypes: true })) {
    const fullRel = path.posix.join(dirRel.replace(/\\/g, '/'), entry.name);
    if (entry.isDirectory()) {
      collectDirFiles(fullRel, out);
    } else if (entry.isFile() && !/\.(?:apk|zip|exe|db|sqlite|sqlite3|log)$/i.test(entry.name)) {
      out.push(fullRel);
    }
  }
  return out;
}

function createTar(files) {
  const chunks = [];
  for (const file of files) {
    const content = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf8');
    const header = Buffer.alloc(512, 0);

    let namePart = file.name.replace(/\\/g, '/');
    let prefixPart = '';
    if (Buffer.byteLength(namePart, 'utf8') > 99) {
      const idx = namePart.lastIndexOf('/');
      if (idx > 0) {
        prefixPart = namePart.slice(0, idx);
        namePart = namePart.slice(idx + 1);
      }
    }

    header.write(namePart, 0, Math.min(100, Buffer.byteLength(namePart, 'utf8')), 'utf8');
    if (prefixPart) {
      header.write(prefixPart, 345, Math.min(155, Buffer.byteLength(prefixPart, 'utf8')), 'utf8');
    }
    header.write('0000644\0', 100, 8, 'ascii');
    header.write('0000000\0', 108, 8, 'ascii');
    header.write('0000000\0', 116, 8, 'ascii');

    const sizeStr = content.length.toString(8).padStart(11, '0') + '\0';
    header.write(sizeStr, 124, 12, 'ascii');

    const mtimeStr = Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0';
    header.write(mtimeStr, 136, 12, 'ascii');

    header.fill(32, 148, 156);
    header.write('0', 156, 1, 'ascii');
    header.write('ustar\0', 257, 6, 'ascii');
    header.write('00', 263, 2, 'ascii');

    let sum = 0;
    for (let i = 0; i < 512; i++) sum += header[i];
    const chkStr = sum.toString(8).padStart(6, '0') + '\0 ';
    header.write(chkStr, 148, 8, 'ascii');

    chunks.push(header);
    chunks.push(content);

    const remainder = content.length % 512;
    if (remainder !== 0) chunks.push(Buffer.alloc(512 - remainder, 0));
  }
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}

export async function syncToPortainer(options = {}) {
  const host = options.host || process.env.PORTAINER_HOST || process.env.DB_HOST_FALLBACK || '127.0.0.1';
  const port = Number(options.port || process.env.PORTAINER_PORT || 9000);
  const username = options.username || process.env.PORTAINER_USER || '';
  const password = options.password || process.env.PORTAINER_PASSWORD || '';
  const publicHealthUrl = String(options.publicHealthUrl || process.env.PUBLIC_HEALTH_URL || '').trim();
  const pkgJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const expectedVersion = String(pkgJson.version || '').trim();

  if (!expectedVersion) {
    throw new Error('Не удалось прочитать версию проекта из package.json');
  }
  if (!username || !password) {
    throw new Error('Укажите PORTAINER_HOST, PORTAINER_USER и PORTAINER_PASSWORD в локальном файле .env');
  }

  console.log(`[Portainer Sync] Авторизация на http://${host}:${port}...`);
  const authRes = await fetch(`http://${host}:${port}/api/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ Username: username, Password: password })
  });
  if (!authRes.ok) throw new Error('Portainer auth error: ' + authRes.status);
  const { jwt } = await authRes.json();

  const endpointsRes = await fetch(`http://${host}:${port}/api/endpoints`, {
    headers: { 'Authorization': 'Bearer ' + jwt }
  });
  const endpoints = await endpointsRes.json();
  const epId = endpoints[0].Id;

  const containersRes = await fetch(`http://${host}:${port}/api/endpoints/${epId}/docker/containers/json?all=true`, {
    headers: { 'Authorization': 'Bearer ' + jwt }
  });
  const containers = await containersRes.json();
  const stormContainer = containers.find(c => c.Names.includes('/storm-multimedia'));
  if (!stormContainer) throw new Error('Контейнер storm-multimedia не найден!');

  console.log(`[Portainer Sync] Найден контейнер: ${stormContainer.Id.slice(0, 12)} (${stormContainer.State})`);

  // Создаём новые директории модульной архитектуры 1.2.0 в контейнере перед распаковкой архива
  try {
    const mkdirExec = await fetch(`http://${host}:${port}/api/endpoints/${epId}/docker/containers/${stormContainer.Id}/exec`, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + jwt, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        AttachStdout: true,
        AttachStderr: true,
        Cmd: ['sh', '-c', 'mkdir -p /app/routes /app/middlewares /app/sockets /app/types /app/services /app/public/js /app/public/styles']
      })
    });
    if (mkdirExec.ok) {
      const { Id } = await mkdirExec.json();
      await fetch(`http://${host}:${port}/api/endpoints/${epId}/docker/exec/${Id}/start`, {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + jwt, 'Content-Type': 'application/json' },
        body: JSON.stringify({ Detach: false, Tty: true })
      });
    }
  } catch (_) { /* storm-monolith handled */ void _; }

  const rootFiles = ['package.json', 'env-loader.js', 'watchdog.js', 'server.js', 'db.js', 'mariadb.js', 'tsconfig.json'];
  const filePaths = Array.from(new Set([
    ...rootFiles,
    ...collectDirFiles('services'),
    ...collectDirFiles('routes'),
    ...collectDirFiles('middlewares'),
    ...collectDirFiles('sockets'),
    ...collectDirFiles('types'),
    ...collectDirFiles('public')
  ])).filter(rel => rel !== '.env' && !rel.endsWith('/.env') && !rel.endsWith('\\.env'));

  const tarFiles = [];
  for (const rel of filePaths) {
    if (fs.existsSync(rel)) {
      tarFiles.push({
        name: rel.replace(/\\/g, '/'),
        content: fs.readFileSync(rel)
      });
    }
  }
  console.log(`  [+] Упаковано файлов: ${tarFiles.length}`);

  const tarBuffer = createTar(tarFiles);
  console.log(`[Portainer Sync] Загрузка архива (${tarBuffer.length} байт) в /app...`);

  const uploadRes = await fetch(`http://${host}:${port}/api/endpoints/${epId}/docker/containers/${stormContainer.Id}/archive?path=/app`, {
    method: 'PUT',
    headers: {
      'Authorization': 'Bearer ' + jwt,
      'Content-Type': 'application/x-tar'
    },
    body: tarBuffer
  });

  if (!uploadRes.ok) throw new Error('Upload error: ' + uploadRes.status);
  console.log('[Portainer Sync] Файлы успешно обновлены.');

  console.log('[Portainer Sync] Перезапуск контейнера (graceful timeout 10s)...');
  const restartRes = await fetch(`http://${host}:${port}/api/endpoints/${epId}/docker/containers/${stormContainer.Id}/restart?t=10`, {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + jwt }
  });
  if (!restartRes.ok) {
    throw new Error(`Container restart failed: HTTP ${restartRes.status}`);
  }
  console.log(`[Portainer Sync] Перезапуск завершен (HTTP ${restartRes.status})`);

  let verifiedLocal = false;
  let lastLocalVersion = '';
  let lastLocalDbHealth = null;
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try {
      const hRes = await fetch(`http://${host}:3900/api/health`, { signal: AbortSignal.timeout(4000) });
      if (hRes.ok) {
        const hJson = await hRes.json();
        lastLocalVersion = String(hJson.version || '').trim();
        const dbInfo = hJson.database || {};
        const dbDriver = dbInfo.driver || (dbInfo.mariadbConnected || dbInfo.connected ? 'mariadb+sqlite' : 'sqlite-only');
        const mariadbConnected = typeof dbInfo.mariadbConnected === 'boolean' ? dbInfo.mariadbConnected : Boolean(dbInfo.connected);
        const sqliteOk = dbInfo.sqliteOk;
        const pendingQueue = Number.isFinite(Number(dbInfo.pendingQueue)) ? Number(dbInfo.pendingQueue) : 0;
        lastLocalDbHealth = { driver: dbDriver, mariadbConnected, sqliteOk, pendingQueue };
        console.log(
          `[Portainer Sync] Сервер онлайн (версия ${lastLocalVersion}, ожидалось ${expectedVersion}, ` +
          `БД: driver=${dbDriver}, mariadbConnected=${mariadbConnected}, sqliteOk=${sqliteOk}, pendingQueue=${pendingQueue})`
        );
        if (lastLocalVersion === expectedVersion) {
          verifiedLocal = true;
          break;
        }
      }
    } catch (_) { /* storm-monolith handled */ void _; }
  }

  if (!verifiedLocal) {
    throw new Error(`Version verification failed on http://${host}:3900/api/health: expected ${expectedVersion}, observed ${lastLocalVersion || 'unreachable'}`);
  }

  if (!lastLocalDbHealth || lastLocalDbHealth.sqliteOk !== true) {
    console.error(
      `[Portainer Sync] КРИТИЧЕСКАЯ ОШИБКА БД: sqliteOk=${lastLocalDbHealth?.sqliteOk}, ` +
      `driver=${lastLocalDbHealth?.driver}, mariadbConnected=${lastLocalDbHealth?.mariadbConnected}, pendingQueue=${lastLocalDbHealth?.pendingQueue}`
    );
    throw new Error(`Database health verification failed: sqliteOk must be true (observed ${String(lastLocalDbHealth?.sqliteOk)})`);
  }

  if (!lastLocalDbHealth.mariadbConnected) {
    console.warn(
      `[Portainer Sync] ВНИМАНИЕ: MariaDB не подключена (driver=${lastLocalDbHealth.driver}, pendingQueue=${lastLocalDbHealth.pendingQueue}). ` +
      'Сервер работает в автономном режиме SQLite с очередью отложенной синхронизации.'
    );
  } else if (lastLocalDbHealth.pendingQueue > 0) {
    console.warn(`[Portainer Sync] ВНИМАНИЕ: В очереди mariadb_sync_queue осталось ${lastLocalDbHealth.pendingQueue} записей.`);
  }

  if (publicHealthUrl) {
    let verifiedPublic = false;
    let lastPublicVersion = '';
    let lastPublicDbHealth = null;
    for (let i = 0; i < 8; i++) {
      try {
        const pubRes = await fetch(publicHealthUrl, { signal: AbortSignal.timeout(5000) });
        if (pubRes.ok) {
          const pubJson = await pubRes.json();
          lastPublicVersion = String(pubJson.version || '').trim();
          const pubDb = pubJson.database || {};
          lastPublicDbHealth = {
            driver: pubDb.driver || 'unknown',
            mariadbConnected: typeof pubDb.mariadbConnected === 'boolean' ? pubDb.mariadbConnected : Boolean(pubDb.connected),
            sqliteOk: pubDb.sqliteOk,
            pendingQueue: Number.isFinite(Number(pubDb.pendingQueue)) ? Number(pubDb.pendingQueue) : 0
          };
          console.log(
            `[Portainer Sync] Публичный health (${publicHealthUrl}): версия ${lastPublicVersion}, ` +
            `БД: driver=${lastPublicDbHealth.driver}, mariadbConnected=${lastPublicDbHealth.mariadbConnected}, sqliteOk=${lastPublicDbHealth.sqliteOk}, pendingQueue=${lastPublicDbHealth.pendingQueue}`
          );
          if (lastPublicVersion === expectedVersion) {
            verifiedPublic = true;
            break;
          }
        }
      } catch (_) { /* storm-monolith handled */ void _; }
      await new Promise(r => setTimeout(r, 1000));
    }
    if (!verifiedPublic) {
      throw new Error(`Public health version mismatch at ${publicHealthUrl}: expected ${expectedVersion}, observed ${lastPublicVersion || 'unreachable'}`);
    }
    if (lastPublicDbHealth && lastPublicDbHealth.sqliteOk !== true) {
      throw new Error(`Public health DB check failed at ${publicHealthUrl}: sqliteOk=${String(lastPublicDbHealth.sqliteOk)}`);
    }
  }
}

// Если запущен напрямую из CLI
if (process.argv[1] && process.argv[1].endsWith('sync-portainer.js')) {
  syncToPortainer().catch((err) => {
    console.error('[Portainer Sync] ОШИБКА:', err?.message || err);
    process.exit(1);
  });
}
