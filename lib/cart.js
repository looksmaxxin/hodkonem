'use strict';

/**
 * Корзина покупателя.
 * Хранится в сессии как объект { [productId]: quantity } и при каждом запросе
 * сверяется с базой: удалённые/снятые с продажи товары исчезают, количество
 * ограничивается остатком. Так корзина не может «разойтись» с каталогом.
 */

const { decorateProduct } = require('./helpers');

/** Гарантирует наличие объекта корзины в сессии. */
function ensureCart(req) {
  if (!req.session) return {};
  if (!req.session.cart || typeof req.session.cart !== 'object' || Array.isArray(req.session.cart)) {
    req.session.cart = {};
  }
  return req.session.cart;
}

function findProduct(db, id) {
  const num = Number(id);
  if (!Number.isInteger(num)) return null;
  return db.products.find((p) => p.id === num) || null;
}

/**
 * Синхронизирует корзину с базой:
 *  - убирает товары, которых нет, которые не опубликованы или закончились;
 *  - ограничивает количество остатком (stock);
 *  - приводит количество к положительному целому.
 */
function syncCart(req, db) {
  const cart = ensureCart(req);
  for (const key of Object.keys(cart)) {
    const id = Number(key);
    const product = findProduct(db, id);
    let qty = Number(cart[key]);
    if (!Number.isFinite(qty)) qty = 0;
    qty = Math.floor(qty);

    if (!product || !product.published || product.stock <= 0 || qty <= 0) {
      delete cart[key];
      continue;
    }
    if (qty > product.stock) cart[key] = product.stock;
    else if (cart[key] !== qty) cart[key] = qty;
  }
  return cart;
}

/** Количество единиц товара в корзине (для счётчика в шапке). */
function getCartCount(req, db) {
  if (!req.session || !req.session.cart) return 0;
  let count = 0;
  for (const key of Object.keys(req.session.cart)) {
    const product = findProduct(db, key);
    if (!product || !product.published || product.stock <= 0) continue;
    count += Math.min(Number(req.session.cart[key]) || 0, product.stock);
  }
  return count;
}

/**
 * Подробности корзины для шаблона: позиции с товаром, количеством и суммой,
 * общее количество единиц и итоговая стоимость.
 */
function getCartDetails(req, db) {
  const cart = syncCart(req, db);
  const items = [];
  let total = 0;
  let count = 0;

  for (const key of Object.keys(cart)) {
    const product = findProduct(db, key);
    const qty = Number(cart[key]) || 0;
    if (!product || qty <= 0) continue;
    const sum = product.price * qty;
    items.push({ product: decorateProduct(db, product), qty, sum });
    total += sum;
    count += qty;
  }

  return { items, total, count };
}

/**
 * Добавляет товар в корзину. Количество по умолчанию — 1, но не больше остатка.
 * Возвращает { ok, status, message, cartCount } — удобно и для JSON, и для flash.
 */
function addToCart(req, productId, qty, db) {
  const cart = syncCart(req, db);
  const id = Number(productId);
  const product = findProduct(db, id);

  if (!product || !product.published) {
    return { ok: false, status: 404, message: 'Товар не найден или снят с продажи', cartCount: getCartCount(req, db) };
  }
  if (product.stock <= 0) {
    return { ok: false, status: 409, message: 'Товара нет в наличии', cartCount: getCartCount(req, db) };
  }

  let requested = parseInt(qty, 10);
  if (!Number.isFinite(requested) || requested < 1) requested = 1;
  const wanted = requested;
  requested = Math.min(requested, product.stock);

  const current = Number(cart[product.id]) || 0;
  const next = Math.min(product.stock, current + requested);

  if (next === current) {
    return {
      ok: false,
      status: 409,
      message: `В корзине уже максимальное количество: ${product.stock} шт.`,
      cartCount: getCartCount(req, db),
      productId: product.id
    };
  }

  cart[product.id] = next;
  const added = next - current;
  let message = `Товар «${product.name}» добавлен в корзину — ${added} шт.`;
  if (wanted > product.stock) message += ` В наличии только ${product.stock} шт.`;

  return {
    ok: true,
    status: 200,
    message,
    cartCount: getCartCount(req, db),
    productId: product.id,
    qty: next,
    added
  };
}

/**
 * Изменяет количество на ±1 с учётом остатка.
 * action = 'inc' | 'dec'. На единице «минус» убирает товар из корзины.
 */
function updateCartItem(req, productId, action, db) {
  const cart = syncCart(req, db);
  const id = Number(productId);
  const key = String(id);

  if (!Number.isInteger(id) || !Object.prototype.hasOwnProperty.call(cart, key)) {
    return { ok: false, status: 404, message: 'Товара нет в корзине', cartCount: getCartCount(req, db) };
  }

  const product = findProduct(db, id);
  if (!product || !product.published || product.stock <= 0) {
    delete cart[key];
    return {
      ok: false,
      status: 409,
      message: 'Товара больше нет в наличии — он удалён из корзины',
      cartCount: getCartCount(req, db)
    };
  }

  const current = Number(cart[key]) || 0;

  if (action === 'inc') {
    if (current >= product.stock) {
      return {
        ok: false,
        status: 409,
        message: `В наличии только ${product.stock} шт. — больше добавить нельзя`,
        cartCount: getCartCount(req, db),
        qty: current
      };
    }
    cart[key] = Math.min(product.stock, current + 1);
    return { ok: true, status: 200, message: 'Количество увеличено', cartCount: getCartCount(req, db), qty: cart[key] };
  }

  if (action === 'dec') {
    if (current <= 1) {
      delete cart[key];
      return {
        ok: true,
        status: 200,
        message: `Товар «${product.name}» удалён из корзины`,
        cartCount: getCartCount(req, db),
        removed: true
      };
    }
    cart[key] = current - 1;
    return { ok: true, status: 200, message: 'Количество уменьшено', cartCount: getCartCount(req, db), qty: cart[key] };
  }

  return { ok: false, status: 400, message: 'Неизвестное действие с корзиной', cartCount: getCartCount(req, db) };
}

/** Полностью удаляет позицию из корзины. */
function removeFromCart(req, productId, db) {
  const cart = ensureCart(req);
  const id = Number(productId);
  const key = String(id);
  if (!Number.isInteger(id) || !Object.prototype.hasOwnProperty.call(cart, key)) {
    return { ok: false, status: 404, message: 'Товара нет в корзине', cartCount: getCartCount(req, db) };
  }
  const product = findProduct(db, id);
  delete cart[key];
  return {
    ok: true,
    status: 200,
    message: product ? `Товар «${product.name}» удалён из корзины` : 'Товар удалён из корзины',
    cartCount: getCartCount(req, db)
  };
}

/** Очищает корзину (после успешного оформления заказа). */
function clearCart(req) {
  if (req.session) req.session.cart = {};
}

module.exports = {
  ensureCart,
  syncCart,
  getCartCount,
  getCartDetails,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart
};
