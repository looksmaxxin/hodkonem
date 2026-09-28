'use strict';

/**
 * Общие middleware:
 *  - attachLocals — данные для всех шаблонов (пользователь, корзина, flash, контакты);
 *  - requireLogin / requireAdmin — защита разделов;
 *  - notFoundHandler / errorHandler — единая обработка 404 и ошибок (HTML или JSON);
 *  - wantJson — определяет, ждёт ли клиент JSON (fetch / API / Accept).
 */

const { getDb } = require('./db');
const content = require('./content');
const { getCartCount, syncCart } = require('./cart');

/** Клиент ожидает JSON? */
function wantJson(req) {
  if (!req) return false;
  if (req.path && req.path.startsWith('/api/')) return true;
  if (req.xhr) return true;
  if (req.get('X-Requested-With') === 'XMLHttpRequest') return true;
  const accept = String(req.get('Accept') || '').toLowerCase();
  if (accept.includes('application/json')) return true;
  if (typeof req.is === 'function' && req.is('application/json')) return true;
  return false;
}

/** Добавляет flash-сообщение в сессию (показывается после редиректа). */
function setFlash(req, type, message) {
  if (!req.session) return;
  if (!Array.isArray(req.session.flash)) req.session.flash = [];
  req.session.flash.push({ type, message });
}

/** Забирает flash-сообщения из сессии (одноразовые). */
function takeFlash(req) {
  if (!req.session || !Array.isArray(req.session.flash)) return [];
  const messages = req.session.flash;
  delete req.session.flash;
  return messages;
}

/**
 * Подготавливает res.locals для всех шаблонов и синхронизирует корзину с базой.
 * Парольный хеш в шаблоны не попадает: currentUser — безопасная копия.
 */
function attachLocals(req, res, next) {
  try {
    const db = getDb();

    let user = null;
    if (req.session && req.session.userId) {
      user = db.users.find((u) => u.id === req.session.userId) || null;
      if (!user) delete req.session.userId; // пользователь был удалён из базы
    }

    if (req.session) syncCart(req, db);

    if (user) {
      const { password_hash, ...safeUser } = user;
      res.locals.currentUser = safeUser;
    } else {
      res.locals.currentUser = null;
    }

    res.locals.cartCount = req.session ? getCartCount(req, db) : 0;
    res.locals.currentPath = req.path || '/';
    res.locals.flashMessages = req.session ? takeFlash(req) : [];
    res.locals.contacts = content.contacts;
    res.locals.site = content.site;
    res.locals.footerCategories = db.categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug }));
    res.locals.icons = content.icons;
    res.locals.currentYear = new Date().getFullYear();
    res.locals.query = req.query || {};

    return next();
  } catch (err) {
    return next(err);
  }
}

/** Пускает только авторизованных; иначе — редирект на вход или JSON 401. */
function requireLogin(req, res, next) {
  if (req.session && req.session.userId && res.locals.currentUser) return next();

  const target = req.method === 'GET' ? req.originalUrl : '/account';
  const loginUrl = `/login?next=${encodeURIComponent(target)}`;

  if (wantJson(req)) {
    return res.status(401).json({
      ok: false,
      error: 'Требуется вход в аккаунт',
      errors: { form: 'Войдите в аккаунт, чтобы продолжить' },
      redirect: loginUrl
    });
  }

  setFlash(req, 'info', 'Войдите в аккаунт, чтобы продолжить');
  return res.redirect(loginUrl);
}

/** Пускает только администратора; гость — на вход, покупатель — 403. */
function requireAdmin(req, res, next) {
  const user = res.locals.currentUser;

  if (!req.session || !req.session.userId || !user) {
    if (wantJson(req)) {
      return res.status(401).json({
        ok: false,
        error: 'Требуется вход администратора',
        redirect: `/login?next=${encodeURIComponent(req.originalUrl)}`
      });
    }
    setFlash(req, 'info', 'Войдите как администратор, чтобы открыть панель управления');
    return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
  }

  if (user.role !== 'admin') {
    if (wantJson(req)) {
      return res.status(403).json({ ok: false, error: 'Доступ запрещён: раздел только для администратора' });
    }
    return res.status(403).render('error', {
      title: 'Доступ запрещён',
      status: 403,
      message: 'Раздел доступен только администратору магазина. Войдите под учётной записью администратора.'
    });
  }

  return next();
}

/** Обработчик несуществующих адресов: JSON для API, страница 404 для браузера. */
function notFoundHandler(req, res) {
  if (wantJson(req)) {
    return res.status(404).json({ ok: false, error: 'Ресурс не найден' });
  }
  return res.status(404).render('404', { title: 'Страница не найдена' });
}

/** Единый обработчик ошибок: не раскрывает стек пользователю, пишет его в консоль. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = Number(err.status || err.statusCode) || 500;

  if (status >= 500) {
    console.error('[error]', req.method, req.originalUrl, '-', err.stack || err.message);
  } else {
    console.warn('[request error]', req.method, req.originalUrl, '-', err.message);
  }

  if (res.headersSent) return next(err);

  const isServerError = status >= 500;
  const publicMessage = isServerError
    ? 'Что-то пошло не так на нашей стороне. Попробуйте обновить страницу или вернуться на главную.'
    : err.message || 'Некорректный запрос';

  if (wantJson(req)) {
    return res.status(status).json({
      ok: false,
      error: isServerError ? 'Внутренняя ошибка сервера' : publicMessage
    });
  }

  try {
    return res.status(status).render('error', {
      title: isServerError ? 'Ошибка сервера' : 'Ошибка запроса',
      status,
      message: publicMessage
    });
  } catch (renderErr) {
    console.error('[error] Не удалось отрисовать страницу ошибки:', renderErr.message);
    return res.status(status).type('text/plain; charset=utf-8').send('Ошибка сервера');
  }
}

/** Обёртка для async-обработчиков Express 4: отклонённый промис уходит в errorHandler. */
function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = {
  wantJson,
  setFlash,
  takeFlash,
  attachLocals,
  requireLogin,
  requireAdmin,
  notFoundHandler,
  errorHandler,
  asyncHandler
};
