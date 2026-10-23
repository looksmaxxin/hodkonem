'use strict';

/**
 * Регистрация, вход и выход.
 * Каждая форма доступна в двух вариантах:
 *   POST /register, /login  — обычный POST (fallback без JavaScript, редирект);
 *   POST /api/register, /api/login — JSON для fetch (ошибки 422 без перезагрузки).
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();

const { getDb, saveDb, nextId } = require('../lib/db');
const helpers = require('../lib/helpers');
const { validateRegistration, validateLogin } = require('../lib/validation');
const { wantJson, setFlash, asyncHandler } = require('../lib/middleware');

/** Пересоздаёт сессию (защита от fixation) и возвращает промис. */
function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

/** Безопасная копия пользователя для JSON-ответа (без password_hash). */
function publicUser(user) {
  return {
    id: user.id,
    login: user.login,
    role: user.role,
    name: user.name,
    surname: user.surname,
    patronymic: user.patronymic,
    email: user.email
  };
}

// ---------------------------------------------------------------------------
// Регистрация
// ---------------------------------------------------------------------------

router.get('/register', (req, res) => {
  if (res.locals.currentUser) {
    return res.redirect(res.locals.currentUser.role === 'admin' ? '/admin/orders' : '/account');
  }
  return res.render('register', {
    title: 'Регистрация',
    bodyClass: 'page-auth',
    pageScript: 'auth.js',
    errors: {},
    values: {},
    next: helpers.safeNext(req.query.next, '')
  });
});

const registerHandler = asyncHandler(async (req, res) => {
  const db = getDb();
  const next = helpers.safeNext((req.body && req.body.next) || req.query.next, '');
  const { errors, values, data } = validateRegistration(req.body, db);

  if (Object.keys(errors).length) {
    if (wantJson(req)) return res.status(422).json({ ok: false, errors });
    return res.status(422).render('register', {
      title: 'Регистрация',
      bodyClass: 'page-auth',
      pageScript: 'auth.js',
      errors,
      values,
      next
    });
  }

  // Хешируем пароль (cost 10) и только после await ещё раз проверяем уникальность:
  // за это время другой запрос мог успеть зарегистрировать такой же логин.
  const passwordHash = await bcrypt.hash(data.password, 10);
  const freshDb = getDb();
  const duplicateErrors = {};

  if (freshDb.users.some((u) => String(u.login).toLowerCase() === data.login.toLowerCase())) {
    duplicateErrors.login = 'Такой логин уже занят — придумайте другой';
  }
  if (freshDb.users.some((u) => String(u.email).toLowerCase() === data.email.toLowerCase())) {
    duplicateErrors.email = 'Этот email уже зарегистрирован';
  }

  if (Object.keys(duplicateErrors).length) {
    if (wantJson(req)) return res.status(422).json({ ok: false, errors: duplicateErrors });
    return res.status(422).render('register', {
      title: 'Регистрация',
      bodyClass: 'page-auth',
      pageScript: 'auth.js',
      errors: duplicateErrors,
      values,
      next
    });
  }

  const user = {
    id: nextId(freshDb, 'users'),
    login: data.login,
    password_hash: passwordHash, // в базу попадает только хеш
    role: 'user',
    name: data.name,
    surname: data.surname,
    patronymic: data.patronymic,
    email: data.email,
    created_at: new Date().toISOString()
  };

  freshDb.users.push(user);
  saveDb(freshDb);

  // Сразу авторизуем нового покупателя.
  req.session.userId = user.id;
  req.session.flash = [
    {
      type: 'success',
      message: `Добро пожаловать, ${user.name}! Аккаунт создан — теперь можно оформлять заказы.`
    }
  ];

  if (wantJson(req)) {
    return res.json({ ok: true, redirect: '/account', user: publicUser(user) });
  }
  return res.redirect('/account');
});

router.post('/register', registerHandler);
router.post('/api/register', registerHandler);

// ---------------------------------------------------------------------------
// Вход
// ---------------------------------------------------------------------------

router.get('/login', (req, res) => {
  if (res.locals.currentUser) {
    return res.redirect(res.locals.currentUser.role === 'admin' ? '/admin/orders' : '/account');
  }
  return res.render('login', {
    title: 'Вход',
    bodyClass: 'page-auth',
    pageScript: 'auth.js',
    errors: {},
    values: {},
    next: helpers.safeNext(req.query.next, '')
  });
});

const loginHandler = asyncHandler(async (req, res) => {
  const next = helpers.safeNext((req.body && req.body.next) || req.query.next, '/');
  const { errors, values, data } = validateLogin(req.body);

  if (Object.keys(errors).length) {
    if (wantJson(req)) return res.status(422).json({ ok: false, errors });
    return res.status(422).render('login', {
      title: 'Вход',
      bodyClass: 'page-auth',
      pageScript: 'auth.js',
      errors,
      values,
      next
    });
  }

  const db = getDb();
  const user = db.users.find((u) => String(u.login).toLowerCase() === data.login.toLowerCase());
  const passwordOk = user ? await bcrypt.compare(data.password, user.password_hash || '') : false;

  if (!passwordOk) {
    // Не раскрываем, что именно неверно: логин или пароль.
    const formError = 'Неверный логин или пароль. Проверьте данные и попробуйте ещё раз.';
    if (wantJson(req)) return res.status(422).json({ ok: false, errors: { form: formError } });
    return res.status(422).render('login', {
      title: 'Вход',
      bodyClass: 'page-auth',
      pageScript: 'auth.js',
      errors: { form: formError },
      values,
      next
    });
  }

  // Администратор всегда попадает в панель управления, покупатель — в next или на главную.
  const redirectTo = user.role === 'admin' ? '/admin/orders' : next;

  // Корзину гостя переносим в новую сессию, чтобы не потерять выбранные товары.
  const guestCart = req.session && req.session.cart ? { ...req.session.cart } : null;
  await regenerateSession(req);
  req.session.userId = user.id;
  if (guestCart) req.session.cart = guestCart;
  req.session.flash = [{ type: 'success', message: `С возвращением, ${user.name}!` }];

  if (wantJson(req)) {
    return res.json({ ok: true, redirect: redirectTo, user: publicUser(user) });
  }
  return res.redirect(redirectTo);
});

router.post('/login', loginHandler);
router.post('/api/login', loginHandler);

// ---------------------------------------------------------------------------
// Выход
// ---------------------------------------------------------------------------

router.post('/logout', asyncHandler(async (req, res) => {
  // Корзину сохраняем: она пригодится, если покупатель решит войти снова.
  const guestCart = req.session && req.session.cart ? { ...req.session.cart } : null;
  await regenerateSession(req);
  if (guestCart) req.session.cart = guestCart;
  req.session.flash = [{ type: 'info', message: 'Вы вышли из аккаунта. Корзина сохранена.' }];

  // Сохраняем сессию явно, чтобы flash и новая сессия точно записались до ответа.
  await new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });

  if (wantJson(req)) return res.json({ ok: true, redirect: '/' });
  return res.redirect('/');
}));

module.exports = router;
