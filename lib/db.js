'use strict';

/**
 * Простое JSON-хранилище.
 * Данные лежат в data/db.json и полностью помещаются в память процесса.
 * Запись атомарная: сначала пишем во временный файл, затем переименовываем его
 * поверх основного — при сбое не получится «полузаписанной» базы.
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { buildSeedDatabase } = require('./seed-data');

const DATA_DIR = path.join(__dirname, '..', 'data');
// По умолчанию база лежит в data/db.json. Переменная HODKONEM_DB_FILE позволяет
// подставить другой файл (используется автономным smoke-тестом, чтобы не трогать рабочие данные).
const DB_FILE = process.env.HODKONEM_DB_FILE
  ? path.resolve(process.env.HODKONEM_DB_FILE)
  : path.join(DATA_DIR, 'db.json');
const COLLECTIONS = ['users', 'categories', 'products', 'orders', 'messages'];

// Кэш загруженной базы: один процесс Node.js = один экземпляр приложения.
let cache = null;

/** Атомарно записывает базу на диск (tmp + rename). */
function writeToDisk(db) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, `${JSON.stringify(db, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

/** Приводит структуру базы к ожидаемому виду и восстанавливает счётчики ID. */
function normalize(db) {
  if (!db || typeof db !== 'object') {
    throw new Error('Файл базы данных повреждён: ожидался объект');
  }
  if (!db.counters || typeof db.counters !== 'object') db.counters = {};

  for (const name of COLLECTIONS) {
    if (!Array.isArray(db[name])) db[name] = [];
    // Счётчик не может быть меньше максимального существующего ID.
    const maxId = db[name].reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
    if (!Number.isFinite(Number(db.counters[name])) || Number(db.counters[name]) < maxId) {
      db.counters[name] = maxId;
    }
  }
  return db;
}

/** Загружает базу в память; при первом запуске автоматически создаёт её из seed. */
function load() {
  if (cache) return cache;

  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      cache = normalize(JSON.parse(raw));
    } catch (err) {
      throw new Error(
        `Не удалось прочитать ${DB_FILE}: ${err.message}. ` +
          'Восстановите демо-базу командой «npm run seed».'
      );
    }
  } else {
    cache = buildSeedDatabase(bcrypt);
    writeToDisk(cache);
    console.log('[db] Файл data/db.json не найден — создана база с демо-данными.');
  }

  return cache;
}

/** Возвращает объект базы. Изменения вступают в силу после saveDb(). */
function getDb() {
  return load();
}

/** Сохраняет базу на диск и обновляет кэш. */
function saveDb(db) {
  cache = db;
  writeToDisk(db);
  return db;
}

/** Выдаёт следующий свободный ID для коллекции (users, products, orders...). */
function nextId(db, collection) {
  if (!db.counters) db.counters = {};
  const next = (Number(db.counters[collection]) || 0) + 1;
  db.counters[collection] = next;
  return next;
}

/** Сбрасывает кэш (используется скриптом seed и тестами). */
function resetCache() {
  cache = null;
}

module.exports = {
  DB_FILE,
  DATA_DIR,
  getDb,
  saveDb,
  nextId,
  resetCache
};
