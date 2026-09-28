'use strict';

/**
 * Точка входа приложения «Ход конём».
 * Запуск: `npm start` (или `node server.js`). Порт: process.env.PORT || 3000.
 * Стек: Node.js 18+, Express 4, EJS, express-session, bcryptjs, JSON-хранилище.
 */

const path = require('path');
const express = require('express');
const session = require('express-session');

const helpers = require('./lib/helpers');
const content = require('./lib/content');
const { getDb } = require('./lib/db');
const { attachLocals, notFoundHandler, errorHandler } = require('./lib/middleware');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// --- Базовые настройки -------------------------------------------------------
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Функции-помощники, доступные во всех EJS-шаблонах.
app.locals.formatPrice = helpers.formatPrice;
app.locals.formatDate = helpers.formatDate;
app.locals.formatDateTime = helpers.formatDateTime;
app.locals.plural = helpers.plural;
app.locals.statusLabel = helpers.statusLabel;
app.locals.statusClass = helpers.statusClass;
app.locals.fullName = helpers.fullName;
app.locals.displayName = helpers.displayName;
app.locals.orderItemsCount = helpers.orderItemsCount;
app.locals.productImage = helpers.productImage;
app.locals.defaultProductImage = helpers.defaultProductImage;
app.locals.categoryIcon = helpers.categoryIcon;
app.locals.getInitials = helpers.getInitials;
app.locals.site = content.site;
app.locals.contacts = content.contacts;
app.locals.icons = content.icons;

// --- Статика, парсеры тела запроса, сессии ----------------------------------
// Все ресурсы (CSS, JS, изображения) отдаются локально — без внешних CDN.
app.use(
  express.static(path.join(__dirname, 'public'), {
    maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0
  })
);
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.json({ limit: '100kb' }));

// Сессия: cookie hodkonem.sid, httpOnly, sameSite=lax, срок 7 дней.
// Хранилище — встроенный MemoryStore (достаточно для учебного проекта;
// при перезапуске сервера сессии сбрасываются, данные в db.json сохраняются).
app.use(
  session({
    name: 'hodkonem.sid',
    secret: process.env.SESSION_SECRET || 'hodkonem-dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 дней
    }
  })
);

// Общие локальные переменные шаблонов + синхронизация корзины.
app.use(attachLocals);

// --- Маршруты ----------------------------------------------------------------
app.use('/', require('./routes/auth')); // /register, /login, /logout, /api/register, /api/login
app.use('/', require('./routes/public')); // /, /catalog, /product/:id
app.use('/', require('./routes/contacts')); // /contacts, /api/contact
app.use('/', require('./routes/cart')); // /cart, /cart/*, /checkout, /api/checkout
app.use('/', require('./routes/account')); // /account, /account/orders/:id/delete
app.use('/admin', require('./routes/admin')); // /admin/*

// --- 404 и обработка ошибок --------------------------------------------------
app.use(notFoundHandler);
app.use(errorHandler);

// При первом запуске база автоматически создаётся из seed-данных.
getDb();

// Запускаем сервер только при прямом вызове `node server.js`
// (module.exports = app удобно для автотестов).
if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log(`«Ход конём» запущен: http://127.0.0.1:${PORT}`);
    console.log(`Режим: ${process.env.NODE_ENV || 'development'} · база: data/db.json`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Порт ${PORT} занят. Запустите с другим портом: PORT=3100 npm start (PowerShell: $env:PORT=3100; npm start)`);
    } else {
      console.error('Ошибка запуска сервера:', err.message);
    }
    process.exitCode = 1;
  });
}

module.exports = app;
