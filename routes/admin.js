'use strict';

/**
 * Админ-панель (доступ только для роли admin).
 *   Заказы:     список, фильтр по статусу, подтверждение, отмена с причиной.
 *   Товары:     список, создание, редактирование, публикация/снятие, удаление.
 *   Категории:  список, добавление, удаление (только пустой категории).
 * Все POST-маршруты поддерживают JSON (Accept: application/json) и обычный POST с редиректом.
 */

const express = require('express');
const router = express.Router();

const { getDb, saveDb, nextId } = require('../lib/db');
const helpers = require('../lib/helpers');
const { validateProduct, validateCategory, validateCancelReason } = require('../lib/validation');
const { wantJson, setFlash, requireAdmin } = require('../lib/middleware');
const {
  findOrder,
  sortOrdersNewest,
  countOrdersByStatus,
  confirmOrder,
  cancelOrder
} = require('../lib/orders');

// Вся админка закрыта проверкой роли.
router.use(requireAdmin);

/** GET /admin -> /admin/orders */
router.get('/', (req, res) => res.redirect('/admin/orders'));

// ===========================================================================
// ЗАКАЗЫ
// ===========================================================================

/** GET /admin/orders?status=all|new|confirmed|cancelled */
router.get('/orders', (req, res, next) => {
  try {
    const db = getDb();
    const status = ['new', 'confirmed', 'cancelled'].includes(req.query.status) ? req.query.status : 'all';

    const allOrders = sortOrdersNewest(db.orders);
    const counts = countOrdersByStatus(allOrders);
    const filtered = status === 'all' ? allOrders : allOrders.filter((order) => order.status === status);
    const usersById = new Map(db.users.map((user) => [user.id, user]));

    // К каждому заказу добавляем данные заказчика и количество единиц товара.
    const orders = filtered.map((order) => ({
      ...order,
      user: usersById.get(order.user_id) || null,
      itemsCount: helpers.orderItemsCount(order)
    }));

    // Сумма активных (новых и подтверждённых) заказов — для верхней карточки.
    const revenue = allOrders
      .filter((order) => order.status !== 'cancelled')
      .reduce((sum, order) => sum + (Number(order.total) || 0), 0);

    return res.render('admin/orders', {
      title: 'Заказы — админ-панель',
      orders,
      counts,
      status,
      revenue
    });
  } catch (err) {
    return next(err);
  }
});

/** POST /admin/orders/:id/confirm — подтвердить новый заказ (new -> confirmed). */
router.post('/orders/:id/confirm', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const back = helpers.safeAdminRedirect(req, '/admin/orders');
    const order = findOrder(db, req.params.id);

    if (!order) {
      if (json) return res.status(404).json({ ok: false, error: 'Заказ не найден' });
      setFlash(req, 'error', 'Заказ не найден');
      return res.redirect(back);
    }

    if (order.status !== 'new') {
      const message = order.status === 'confirmed' ? 'Заказ уже подтверждён' : 'Отменённый заказ нельзя подтвердить';
      if (json) return res.status(409).json({ ok: false, error: message });
      setFlash(req, 'error', message);
      return res.redirect(back);
    }

    confirmOrder(order);
    saveDb(db);

    const message = `Заказ № ${order.id} подтверждён`;
    if (json) return res.json({ ok: true, status: 'confirmed', message, redirect: back });

    setFlash(req, 'success', message);
    return res.redirect(back);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /admin/orders/:id/cancel — отменить заказ (new или confirmed).
 * Причина обязательна: от 3 до 300 символов. Остатки возвращаются, sold уменьшается.
 */
router.post('/orders/:id/cancel', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const back = helpers.safeAdminRedirect(req, '/admin/orders');
    const order = findOrder(db, req.params.id);

    if (!order) {
      if (json) return res.status(404).json({ ok: false, error: 'Заказ не найден' });
      setFlash(req, 'error', 'Заказ не найден');
      return res.redirect(back);
    }

    if (order.status === 'cancelled') {
      const message = 'Заказ уже отменён';
      if (json) return res.status(409).json({ ok: false, error: message });
      setFlash(req, 'error', message);
      return res.redirect(back);
    }

    const rawReason = req.body ? (req.body.reason !== undefined ? req.body.reason : req.body.cancel_reason) : '';
    const { error, reason } = validateCancelReason(rawReason);

    if (error) {
      if (json) return res.status(422).json({ ok: false, error, errors: { reason: error } });
      setFlash(req, 'error', error);
      return res.redirect(back);
    }

    cancelOrder(db, order, reason);
    saveDb(db);

    const message = `Заказ № ${order.id} отменён. Товары возвращены в наличие.`;
    if (json) return res.json({ ok: true, status: 'cancelled', reason, message, redirect: back });

    setFlash(req, 'success', message);
    return res.redirect(back);
  } catch (err) {
    return next(err);
  }
});

// ===========================================================================
// ТОВАРЫ
// ===========================================================================

/** Пустая карточка для формы нового товара. */
const EMPTY_PRODUCT = {
  id: null,
  name: '',
  category_id: '',
  price: '',
  stock: '',
  country: '',
  year: '',
  model: '',
  description: '',
  image: '',
  is_published: true,
  category_slug: ''
};

/** Рендерит форму товара (создание или редактирование). */
function renderProductForm(req, res, { status = 200, mode, product, errors = {} } = {}) {
  const db = getDb();
  return res.status(status).render('admin/product-form', {
    title: `${mode === 'edit' ? 'Редактирование товара' : 'Новый товар'} — админ-панель`,
    mode,
    product,
    errors,
    categories: db.categories
  });
}

/** GET /admin/products — таблица всех товаров (включая скрытые и без остатка). */
router.get('/products', (req, res, next) => {
  try {
    const db = getDb();
    const products = helpers
      .decorateProducts(db, db.products)
      .sort((a, b) => a.id - b.id);
    const counts = {
      all: products.length,
      published: products.filter((p) => p.published).length,
      hidden: products.filter((p) => !p.published).length,
      available: products.filter((p) => p.published && p.stock > 0).length
    };
    return res.render('admin/products', {
      title: 'Товары — админ-панель',
      products,
      counts
    });
  } catch (err) {
    return next(err);
  }
});

/** GET /admin/products/new — форма нового товара. */
router.get('/products/new', (req, res, next) => {
  try {
    return renderProductForm(req, res, { mode: 'create', product: { ...EMPTY_PRODUCT } });
  } catch (err) {
    return next(err);
  }
});

/** GET /admin/products/:id/edit — форма редактирования. */
router.get('/products/:id/edit', (req, res, next) => {
  try {
    const db = getDb();
    const id = helpers.intOrNull(req.params.id);
    const product = id === null ? null : db.products.find((p) => p.id === id);
    if (!product) return res.status(404).render('404', { title: 'Товар не найден' });

    const view = {
      ...helpers.decorateProduct(db, product),
      is_published: product.published === true
    };
    return renderProductForm(req, res, { mode: 'edit', product: view });
  } catch (err) {
    return next(err);
  }
});

/** POST /admin/products — создать товар. */
router.post('/products', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const { errors, values, data } = validateProduct(req.body, db, null);

    if (Object.keys(errors).length) {
      if (json) return res.status(422).json({ ok: false, errors });
      const category = db.categories.find((c) => String(c.id) === String(values.category_id));
      return renderProductForm(req, res, {
        status: 422,
        mode: 'create',
        product: { ...values, category_slug: category ? category.slug : '' },
        errors
      });
    }

    const id = nextId(db, 'products');
    const product = {
      id,
      name: data.name,
      category_id: data.category_id,
      price: data.price,
      country: data.country,
      year: data.year,
      model: data.model,
      stock: data.stock,
      published: data.is_published === undefined ? true : data.is_published,
      sold: 0,
      description: data.description,
      // Если путь не указан — подставляем обложку, подходящую категории.
      image: data.image || helpers.defaultProductImage(data.category_slug),
      created_at: new Date().toISOString()
    };

    db.products.push(product);
    saveDb(db);

    const message = `Товар «${product.name}» добавлен`;
    if (json) return res.json({ ok: true, message, product, redirect: '/admin/products' });

    setFlash(req, 'success', message);
    return res.redirect('/admin/products');
  } catch (err) {
    return next(err);
  }
});

/** POST /admin/products/:id — обновить товар. sold и created_at не меняются. */
router.post('/products/:id', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const id = helpers.intOrNull(req.params.id);
    const existing = id === null ? null : db.products.find((p) => p.id === id);

    if (!existing) {
      if (json) return res.status(404).json({ ok: false, error: 'Товар не найден' });
      return res.status(404).render('404', { title: 'Товар не найден' });
    }

    const { errors, values, data } = validateProduct(req.body, db, existing);

    if (Object.keys(errors).length) {
      if (json) return res.status(422).json({ ok: false, errors });
      const category = db.categories.find((c) => String(c.id) === String(values.category_id));
      return renderProductForm(req, res, {
        status: 422,
        mode: 'edit',
        product: { ...values, id: existing.id, category_slug: category ? category.slug : '' },
        errors
      });
    }

    // Если поле is_published не передано вовсе (например, JSON без него),
    // сохраняем текущее значение; форма всегда передаёт скрытое 0 или 1.
    const published =
      data.is_published === undefined ? existing.published !== false : data.is_published;

    Object.assign(existing, {
      name: data.name,
      category_id: data.category_id,
      price: data.price,
      stock: data.stock,
      country: data.country,
      year: data.year,
      model: data.model,
      description: data.description,
      image: data.image || existing.image || helpers.defaultProductImage(data.category_slug),
      published
    });
    saveDb(db);

    const message = `Товар «${existing.name}» обновлён`;
    if (json) return res.json({ ok: true, message, product: existing, redirect: '/admin/products' });

    setFlash(req, 'success', message);
    return res.redirect('/admin/products');
  } catch (err) {
    return next(err);
  }
});

/** POST /admin/products/:id/toggle — быстро опубликовать / снять с публикации. */
router.post('/products/:id/toggle', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const back = helpers.safeAdminRedirect(req, '/admin/products');
    const id = helpers.intOrNull(req.params.id);
    const product = id === null ? null : db.products.find((p) => p.id === id);

    if (!product) {
      if (json) return res.status(404).json({ ok: false, error: 'Товар не найден' });
      setFlash(req, 'error', 'Товар не найден');
      return res.redirect(back);
    }

    product.published = !product.published;
    saveDb(db);

    const message = `Товар «${product.name}» ${product.published ? 'опубликован' : 'снят с публикации'}`;
    if (json) return res.json({ ok: true, published: product.published, message, redirect: back });

    setFlash(req, 'success', message);
    return res.redirect(back);
  } catch (err) {
    return next(err);
  }
});

/** POST /admin/products/:id/delete — удалить товар (снимки в заказах сохраняются). */
router.post('/products/:id/delete', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const back = helpers.safeAdminRedirect(req, '/admin/products');
    const id = helpers.intOrNull(req.params.id);
    const index = id === null ? -1 : db.products.findIndex((p) => p.id === id);

    if (index === -1) {
      if (json) return res.status(404).json({ ok: false, error: 'Товар не найден' });
      setFlash(req, 'error', 'Товар не найден');
      return res.redirect(back);
    }

    const [removed] = db.products.splice(index, 1);
    saveDb(db);

    const message = `Товар «${removed.name}» удалён`;
    if (json) return res.json({ ok: true, message, redirect: back });

    setFlash(req, 'success', message);
    return res.redirect(back);
  } catch (err) {
    return next(err);
  }
});

// ===========================================================================
// КАТЕГОРИИ
// ===========================================================================

/** Категории с количеством товаров для страницы управления. */
function buildAdminCategories(db) {
  return db.categories.map((category) => {
    const items = db.products.filter((product) => product.category_id === category.id);
    return {
      ...category,
      icon: helpers.categoryIcon(category.slug),
      total_count: items.length,
      published_count: items.filter((product) => product.published).length,
      available_count: items.filter((product) => product.published && product.stock > 0).length
    };
  });
}

function renderCategories(req, res, { status = 200, errors = {}, values = {} } = {}) {
  const db = getDb();
  return res.status(status).render('admin/categories', {
    title: 'Категории — админ-панель',
    categories: buildAdminCategories(db),
    errors,
    values
  });
}

/** GET /admin/categories */
router.get('/categories', (req, res, next) => {
  try {
    return renderCategories(req, res);
  } catch (err) {
    return next(err);
  }
});

/** POST /admin/categories — добавить категорию (slug можно не указывать). */
router.post('/categories', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const { errors, values, data } = validateCategory(req.body, db);

    if (Object.keys(errors).length) {
      if (json) return res.status(422).json({ ok: false, errors });
      return renderCategories(req, res, { status: 422, errors, values });
    }

    const category = {
      id: nextId(db, 'categories'),
      name: data.name,
      slug: data.slug,
      description: data.description,
      created_at: new Date().toISOString()
    };
    db.categories.push(category);
    saveDb(db);

    const message = `Категория «${category.name}» добавлена`;
    if (json) return res.json({ ok: true, message, category, redirect: '/admin/categories' });

    setFlash(req, 'success', message);
    return res.redirect('/admin/categories');
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /admin/categories/:id/delete — удалить категорию.
 * Нельзя удалить категорию, в которой есть товары (409).
 */
router.post('/categories/:id/delete', (req, res, next) => {
  try {
    const json = wantJson(req);
    const db = getDb();
    const id = helpers.intOrNull(req.params.id);
    const category = id === null ? null : db.categories.find((c) => c.id === id);

    if (!category) {
      if (json) return res.status(404).json({ ok: false, error: 'Категория не найдена' });
      setFlash(req, 'error', 'Категория не найдена');
      return res.redirect('/admin/categories');
    }

    const productsCount = db.products.filter((product) => product.category_id === category.id).length;
    if (productsCount > 0) {
      const message =
        `Нельзя удалить категорию «${category.name}»: в ней ${productsCount} ` +
        `${helpers.plural(productsCount, 'товар', 'товара', 'товаров')}. ` +
        'Сначала перенесите или удалите товары.';
      if (json) return res.status(409).json({ ok: false, error: message, products_count: productsCount });
      setFlash(req, 'error', message);
      return res.redirect('/admin/categories');
    }

    db.categories.splice(db.categories.indexOf(category), 1);
    saveDb(db);

    const message = `Категория «${category.name}» удалена`;
    if (json) return res.json({ ok: true, message, redirect: '/admin/categories' });

    setFlash(req, 'success', message);
    return res.redirect('/admin/categories');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
