'use strict';

/**
 * Страница контактов и форма обратной связи.
 * Сообщения сохраняются в коллекции messages (data/db.json).
 * POST /contacts — fallback без JS, POST /api/contact — JSON для fetch.
 */

const express = require('express');
const router = express.Router();

const { getDb, saveDb, nextId } = require('../lib/db');
const content = require('../lib/content');
const { validateContact } = require('../lib/validation');
const { wantJson, setFlash } = require('../lib/middleware');

function renderContacts(req, res, { status = 200, errors = {}, values = {} } = {}) {
  return res.status(status).render('contacts', {
    title: 'Контакты',
    bodyClass: 'page-contacts',
    pageScript: 'contacts.js',
    errors,
    values,
    deliveryOptions: content.deliveryOptions,
    paymentNote: content.paymentNote
  });
}

/** GET /contacts — контакты, карта, доставка и форма обратной связи. */
router.get('/contacts', (req, res, next) => {
  try {
    return renderContacts(req, res);
  } catch (err) {
    return next(err);
  }
});

const contactHandler = (req, res, next) => {
  try {
    const db = getDb();
    const { errors, values, data } = validateContact(req.body);

    if (Object.keys(errors).length) {
      if (wantJson(req)) return res.status(422).json({ ok: false, errors });
      return renderContacts(req, res, { status: 422, errors, values });
    }

    const message = {
      id: nextId(db, 'messages'),
      name: data.name,
      email: data.email,
      message: data.message,
      created_at: new Date().toISOString(),
      status: 'new'
    };
    db.messages.push(message);
    saveDb(db);

    const successText = 'Спасибо! Сообщение отправлено — ответим на указанный email в течение рабочего дня.';
    if (wantJson(req)) {
      return res.json({ ok: true, message: successText, id: message.id, redirect: '/contacts?sent=1' });
    }

    setFlash(req, 'success', successText);
    return res.redirect('/contacts?sent=1');
  } catch (err) {
    return next(err);
  }
};

router.post('/contacts', contactHandler);
router.post('/api/contact', contactHandler);

module.exports = router;
