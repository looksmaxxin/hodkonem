'use strict';

/**
 * Сброс базы данных к демонстрационному состоянию.
 * Запуск: `npm run seed` (перед запуском желательно остановить сервер).
 * Пароли сохраняются только как bcrypt-хеши (cost 10).
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { buildSeedDatabase } = require('../lib/seed-data');

const dataDir = path.join(__dirname, '..', 'data');
const dbFile = path.join(dataDir, 'db.json');
const tmpFile = `${dbFile}.${process.pid}.tmp`;

fs.mkdirSync(dataDir, { recursive: true });

const db = buildSeedDatabase(bcrypt);
fs.writeFileSync(tmpFile, `${JSON.stringify(db, null, 2)}\n`, 'utf8');
fs.renameSync(tmpFile, dbFile); // атомарная замена файла

console.log('База данных пересоздана: data/db.json');
console.log(`  пользователей: ${db.users.length} (admin, demo, anna)`);
console.log(`  категорий:     ${db.categories.length}`);
console.log(`  товаров:       ${db.products.length} (доступно к заказу: ${db.products.filter((p) => p.published && p.stock > 0).length})`);
console.log(`  заказов:       ${db.orders.length}`);
console.log('Тестовые аккаунты: admin / admin123, demo / demo123, anna / anna123');
