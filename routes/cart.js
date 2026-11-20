'use strict';

/**
 * Корзина и оформление заказа.
 * AJAX-клиент шлёт fetch с Accept: application/json и получает JSON;
 * без JavaScript те же формы работают обычным POST с редиректом и flash-сообщением.
 */

const express = require('express');
const router = express.Router();

const { getDb, saveDb } = require('../lib/db');
const { getCartDetails, addToCart, updateCartItem, removeFromCart } = require('../lib/cart');
const { createOrder } = require('../lib/orders');
const { wantJson, setFlash, asyncHandler } = require('../lib/middleware');

/** Рендерит страницу корзины (используется и для ошибок оформления без JS). */
function renderCart(req, res, { status = 200, errors = {}, values = {} } = {}) {
  const db = getDb();
  const details = getCartDetails(req, db);
  return res.status(status).render('cart', {
    title: 'Корзина',
    bodyClass: 'page-cart',
    pageScript: 'cart.js',
    items: details.items,
    total: details.total,
    count: details.count,
    errors,
    values
  });
}

/** GET /cart — содержимое корзины. */
router.get('/cart', (req, res, next) => {
  try {
    return renderCart(req, res);
  } catch (err) {
    return next(err);
  }
});

/** POST /cart/add — добавить товар (product_id, qty; по умолчанию 1). */
router.post('/cart/add', (req, res, next) => {
  try {
    const db = getDb();
    const result = addToCart(req, req.body ? req.body.product_id : undefined, req.body ? req.body.qty : undefined, db);
    const { ok, status, message, cartCount } = result;

    if (wantJson(req)) {
      return res.status(status).json({
        ok,
        cartCount,
        message,
        ...(result.productId ? { product_id: result.productId, qty: result.qty, added: result.added } : {})
      });
    }

    setFlash(req, ok ? 'success' : 'error', message);
    return res.redirect('/cart');
  } catch (err) {
    return next(err);
  }
});

/** POST /cart/update — изменить количество на ±1 (action: inc | dec). */
router.post('/cart/update', (req, res, next) => {
  try {
    const db = getDb();
    const body = req.body || {};
    const result = updateCartItem(req, body.product_id, String(body.action || ''), db);
    const { ok, status, message, cartCount } = result;

    if (wantJson(req)) {
      return res.status(status).json({
        ok,
        cartCount,
        message,
        ...(result.qty !== undefined ? { qty: result.qty } : {}),
        ...(result.removed ? { removed: true } : {})
      });
    }

    setFlash(req, ok ? 'success' : 'error', message);
    return res.redirect('/cart');
  } catch (err) {
    return next(err);
  }
});

/** POST /cart/remove — удалить позицию из корзины. */
router.post('/cart/remove', (req, res, next) => {
  try {
    const db = getDb();
    const result = removeFromCart(req, req.body ? req.body.product_id : undefined, db);
    const { ok, status, message, cartCount } = result;

    if (wantJson(req)) return res.status(status).json({ ok, cartCount, message });

    setFlash(req, ok ? 'success' : 'error', message);
    return res.redirect('/cart');
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /checkout и POST /api/checkout — сформировать заказ.
 * Проверки: сессия (401), корзина (400), пароль (422), остатки (409).
 * При успехе заказ создаётся, остатки списываются, корзина очищается.
 */
const checkoutHandler = asyncHandler(async (req, res) => {
  const json = wantJson(req);

  // 1. Пользователь должен быть авторизован.
  if (!req.session || !req.session.userId || !res.locals.currentUser) {
    if (json) {
      return res.status(401).json({
        ok: false,
        error: 'Требуется вход в аккаунт',
        errors: { form: 'Войдите в аккаунт, чтобы оформить заказ' },
        redirect: '/login?next=%2Fcart'
      });
    }
    setFlash(req, 'info', 'Войдите в аккаунт, чтобы оформить заказ');
    return res.redirect('/login?next=%2Fcart');
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === req.session.userId);
  if (!user) {
    if (json) return res.status(401).json({ ok: false, error: 'Сессия устарела — войдите заново', redirect: '/login?next=%2Fcart' });
    return res.redirect('/login?next=%2Fcart');
  }

  // 2–4. Корзина, пароль и остатки проверяются внутри createOrder().
  const result = await createOrder(req, user, db, req.body ? req.body.password : '');

  if (!result.ok) {
    if (json) {
      return res.status(result.status).json({
        ok: false,
        errors: result.errors || {},
        error: result.message,
        message: result.message
      });
    }
    // Fallback без JS: показываем ошибку прямо на странице корзины.
    return renderCart(req, res, { status: result.status, errors: result.errors || { form: result.message } });
  }

  // Заказ и списание остатков сохраняются одной атомарной записью.
  saveDb(db);

  req.session.flash = [
    {
      type: 'success',
      message: `Заказ № ${result.order.id} успешно оформлен! Мы свяжемся с вами для подтверждения.`
    }
  ];

  if (json) {
    return res.json({
      ok: true,
      redirect: result.redirect,
      orderId: result.order.id,
      total: result.order.total,
      message: result.message
    });
  }
  return res.redirect(result.redirect);
});

router.post('/checkout', checkoutHandler);
router.post('/api/checkout', checkoutHandler);

module.exports = router;
