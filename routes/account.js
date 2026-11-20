'use strict';

/**
 * Личный кабинет покупателя: список заказов и удаление новых заказов.
 * Доступ только после входа (requireLogin). Чужой заказ удалить нельзя.
 */

const express = require('express');
const router = express.Router();

const { getDb, saveDb } = require('../lib/db');
const helpers = require('../lib/helpers');
const { getUserOrders, getUserStats, findOrder, deleteNewOrder } = require('../lib/orders');
const { requireLogin, wantJson, setFlash } = require('../lib/middleware');

/** GET /account — заказы пользователя (новые первыми) и статистика. */
router.get('/account', requireLogin, (req, res, next) => {
  try {
    const db = getDb();
    const user = db.users.find((u) => u.id === res.locals.currentUser.id);
    const orders = getUserOrders(db, user.id);
    const stats = getUserStats(orders);

    // ?new=ID подсвечивает только что оформленный заказ.
    const newId = helpers.intOrNull(req.query.new);
    const newOrderId = newId !== null && orders.some((order) => order.id === newId) ? newId : null;

    return res.render('account', {
      title: 'Личный кабинет',
      bodyClass: 'page-account',
      orders,
      stats,
      newOrderId
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /account/orders/:id/delete — удалить новый заказ.
 * Возвращает товары в наличие и уменьшает счётчик продаж.
 * Чужой заказ -> 403, не новый -> 409.
 */
router.post('/account/orders/:id/delete', requireLogin, (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const order = findOrder(db, req.params.id);

    if (!order) {
      if (json) return res.status(404).json({ ok: false, error: 'Заказ не найден' });
      setFlash(req, 'error', 'Заказ не найден');
      return res.redirect('/account');
    }

    // Проверка владельца: пользователь может управлять только своими заказами.
    if (order.user_id !== res.locals.currentUser.id) {
      if (json) return res.status(403).json({ ok: false, error: 'Нельзя удалить чужой заказ' });
      return res.status(403).render('error', {
        title: 'Доступ запрещён',
        status: 403,
        message: 'Нельзя удалить чужой заказ.'
      });
    }

    // Удалять разрешено только заказы в статусе «Новый».
    if (order.status !== 'new') {
      const message = 'Удалить можно только новый заказ. Подтверждённый или отменённый заказ остаётся в истории.';
      if (json) return res.status(409).json({ ok: false, error: message });
      setFlash(req, 'error', message);
      return res.redirect('/account');
    }

    const orderId = order.id;
    deleteNewOrder(db, order);
    saveDb(db);

    const message = `Заказ № ${orderId} удалён. Товары возвращены в наличие.`;
    if (json) return res.json({ ok: true, message, redirect: '/account' });

    setFlash(req, 'success', message);
    return res.redirect('/account');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
