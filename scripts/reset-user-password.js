/**
 * STORM MULTIMEDIA - Локальная утилита оператора для сброса пароля пользователя
 * Обновляет пароль в SQLite (scrypt + password_updated_at) и устойчиво синхронизирует с MariaDB 10.
 * НИКОГДА не печатает открытый пароль или password_hash в stdout/stderr.
 *
 * Использование:
 *   node scripts/reset-user-password.js --login <username-or-email> --password <new-password>
 *   RESET_NEW_PASSWORD=<new-password> node scripts/reset-user-password.js --login <username-or-email>
 *   node scripts/reset-user-password.js --login <username-or-email> [--keep-sessions]
 */
import '../env-loader.js';
import readline from 'node:readline';
import {
  db,
  ACTIVE_DB_PATH,
  findUserByLogin,
  hashPasswordAsync,
  normalizeIdentity,
  initMariaDb,
  isMariaDbActive,
  lookupUserFromMariaDb,
  checkpointWal,
  closeMariaDbPool
} from '../db.js';
import { mariaSaveUser, mariaDeleteUserSessions, replayPendingMariaDbQueue } from '../mariadb.js';

function parseCliArgs(argv) {
  const args = { login: '', password: '', revokeSessions: true };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--login' || token === '-l') {
      args.login = String(argv[++i] || '').trim();
    } else if (token === '--password' || token === '-p') {
      args.password = String(argv[++i] ?? '');
    } else if (token === '--keep-sessions') {
      args.revokeSessions = false;
    } else if (token === '--revoke-sessions') {
      args.revokeSessions = true;
    } else if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (!token.startsWith('-')) {
      positional.push(token);
    }
  }
  if (!args.login && positional[0]) args.login = String(positional[0]).trim();
  if (!args.password && positional[1]) args.password = String(positional[1]);
  if (!args.password && process.env.RESET_NEW_PASSWORD) {
    args.password = String(process.env.RESET_NEW_PASSWORD);
  }
  return args;
}

function promptHiddenPassword(promptLabel) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true
    });
    const origWrite = rl._writeToOutput;
    rl._writeToOutput = function _writeToOutput(str) {
      if (str.includes(promptLabel) || str === '\r\n' || str === '\n') {
        origWrite.call(rl, str);
      } else {
        origWrite.call(rl, '*');
      }
    };
    rl.question(promptLabel, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

export async function resetUserPasswordCli({ login, password, revokeSessions = true }) {
  const cleanLogin = String(login || '').trim();
  const rawPassword = String(password ?? '');

  if (!cleanLogin) {
    throw new Error('Не указан --login (имя пользователя или email)');
  }
  if (rawPassword.trim().length < 6) {
    throw new Error('Новый пароль должен содержать не менее 6 символов');
  }

  // Пробуем подключиться к MariaDB заранее (для поиска и немедленной отправки)
  await initMariaDb(true).catch(() => null);

  let user = findUserByLogin(cleanLogin);
  if (!user && isMariaDbActive()) {
    const mUser = await lookupUserFromMariaDb(cleanLogin);
    if (mUser) {
      db.prepare(`
        INSERT INTO users (id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          username = excluded.username,
          username_norm = excluded.username_norm,
          email = excluded.email,
          email_norm = excluded.email_norm,
          avatar = excluded.avatar,
          role = excluded.role,
          settings_json = excluded.settings_json
      `).run(
        Number(mUser.id),
        mUser.username,
        mUser.username_norm || normalizeIdentity(mUser.username),
        mUser.email,
        mUser.email_norm || normalizeIdentity(mUser.email),
        mUser.password_hash,
        Number(mUser.password_updated_at) || 0,
        mUser.avatar || null,
        mUser.role || 'user',
        Number(mUser.created_at) || Date.now(),
        mUser.settings_json || '{}'
      );
      user = findUserByLogin(cleanLogin);
    }
  }

  if (!user) {
    throw new Error(`Пользователь "${cleanLogin}" не найден ни в SQLite (${ACTIVE_DB_PATH}), ни в MariaDB`);
  }

  const now = Date.now();
  const newHash = await hashPasswordAsync(rawPassword);
  const uNorm = normalizeIdentity(user.username);
  const eNorm = normalizeIdentity(user.email);

  db.prepare(
    'UPDATE users SET password_hash = ?, password_updated_at = ?, username_norm = ?, email_norm = ? WHERE id = ?'
  ).run(newHash, now, uNorm, eNorm, user.id);

  if (revokeSessions) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
  }

  const updatedUser = db.prepare(
    'SELECT id, username, username_norm, email, email_norm, password_hash, password_updated_at, avatar, role, created_at, settings_json FROM users WHERE id = ?'
  ).get(user.id);

  // Устойчивый push в MariaDB (при недоступности автоматически попадет в mariadb_sync_queue)
  const saveRes = await mariaSaveUser(updatedUser);
  if (revokeSessions) {
    await mariaDeleteUserSessions(user.id);
  }
  if (isMariaDbActive()) {
    await replayPendingMariaDbQueue(db).catch(() => {});
  }

  checkpointWal();
  const mariaSynced = Boolean(isMariaDbActive() && saveRes !== null);

  return {
    userId: Number(updatedUser.id),
    username: updatedUser.username,
    passwordUpdatedAt: now,
    sessionsRevoked: Boolean(revokeSessions),
    mariadbStatus: mariaSynced ? 'synced' : 'queued'
  };
}

if (process.argv[1] && process.argv[1].endsWith('reset-user-password.js')) {
  (async () => {
    const parsed = parseCliArgs(process.argv.slice(2));
    if (parsed.help || !parsed.login) {
      console.log('Использование: node scripts/reset-user-password.js --login <username-or-email> [--password <new-password>] [--keep-sessions]');
      console.log('Также поддерживается переменная окружения RESET_NEW_PASSWORD.');
      process.exit(parsed.help ? 0 : 1);
    }
    let newPassword = parsed.password;
    if (!newPassword) {
      if (!process.stdin.isTTY) {
        throw new Error('Укажите --password или переменную окружения RESET_NEW_PASSWORD в неинтерактивном режиме');
      }
      newPassword = await promptHiddenPassword('Введите новый пароль (мин. 6 символов): ');
    }
    const result = await resetUserPasswordCli({
      login: parsed.login,
      password: newPassword,
      revokeSessions: parsed.revokeSessions
    });
    console.log(
      `[Reset Password] Успешно обновлен пароль для пользователя id=${result.userId}, username=${result.username}, ` +
      `password_updated_at=${result.passwordUpdatedAt}, sessionsRevoked=${result.sessionsRevoked}, mariadb=${result.mariadbStatus}`
    );
    await closeMariaDbPool();
    process.exit(0);
  })().catch(async (err) => {
    console.error('[Reset Password] ОШИБКА:', err?.message || err);
    await closeMariaDbPool().catch(() => {});
    process.exit(1);
  });
}
