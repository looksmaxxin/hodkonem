'use strict';

/**
 * Автономный запуск интеграционного smoke-теста: `npm run smoke`.
 *
 * Что происходит:
 *   1. во временной папке ОС создаётся копия демо-базы (buildSeedDatabase);
 *   2. на свободном порту поднимается отдельный экземпляр server.js с этой базой
 *      (переменные PORT и HODKONEM_DB_FILE);
 *   3. дочерний процесс scripts/smoke-test.mjs прогоняет ~290 проверок API и БД;
 *   4. сервер останавливается, временная папка удаляется.
 *
 * Рабочая база data/db.json и запущенный на :3000 сервер не затрагиваются.
 */

const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const bcrypt = require('bcryptjs');
const { buildSeedDatabase } = require('../lib/seed-data');

const ROOT = path.join(__dirname, '..');
const NODE = process.execPath;
const SERVER_START_TIMEOUT_MS = 20000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Возвращает свободный TCP-порт на localhost. */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Ждёт, пока временный сервер начнёт отвечать на GET /. */
async function waitForServer(base, child, getErr) {
  const started = Date.now();
  while (Date.now() - started < SERVER_START_TIMEOUT_MS) {
    if (child.exitCode !== null) {
      throw new Error(`временный сервер завершился с кодом ${child.exitCode}: ${getErr()}`);
    }
    try {
      const response = await fetch(`${base}/`);
      if (response.ok) return;
    } catch (err) {
      /* сервер ещё запускается — пробуем снова */
    }
    await sleep(150);
  }
  throw new Error(`временный сервер не ответил за ${SERVER_START_TIMEOUT_MS / 1000} с: ${getErr()}`);
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hodkonem-smoke-'));
  const dbFile = path.join(tmpDir, 'db.json');
  fs.writeFileSync(dbFile, `${JSON.stringify(buildSeedDatabase(bcrypt), null, 2)}\n`, 'utf8');

  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  let serverErr = '';

  console.log(`[smoke] Временная база: ${dbFile}`);
  console.log(`[smoke] Запускаю отдельный сервер: ${base}`);

  const server = spawn(NODE, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HODKONEM_DB_FILE: dbFile,
      SESSION_SECRET: 'smoke-test-secret',
      NODE_ENV: 'test'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', () => {});
  server.stderr.on('data', (chunk) => {
    serverErr += chunk.toString();
  });

  let exitCode = 1;
  try {
    await waitForServer(base, server, () => serverErr.trim());
    exitCode = await new Promise((resolve) => {
      const test = spawn(NODE, [path.join(__dirname, 'smoke-test.mjs')], {
        cwd: ROOT,
        env: { ...process.env, BASE: base, SMOKE_DB_FILE: dbFile },
        stdio: 'inherit'
      });
      test.on('error', (err) => {
        console.error('[smoke] Не удалось запустить smoke-test.mjs:', err.message);
        resolve(1);
      });
      test.on('exit', (code) => resolve(code === null ? 1 : code));
    });
  } catch (err) {
    console.error(`\n[smoke] Не удалось выполнить тест: ${err.message}`);
    exitCode = 1;
  } finally {
    // Останавливаем временный сервер и убираем временную папку.
    try {
      server.kill();
    } catch (err) {
      /* процесс уже завершён */
    }
    await sleep(300);
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (err) {
      /* временная папка ОС будет очищена системой */
    }
  }

  console.log(
    exitCode === 0
      ? '\nSmoke-тест завершён успешно. Рабочая база data/db.json не изменялась.'
      : '\nSmoke-тест завершился с ошибками. Подробности — в выводе выше.'
  );
  process.exit(exitCode);
}

main().catch((err) => {
  console.error('[smoke] Критическая ошибка запуска:', err);
  process.exit(1);
});
