'use strict';

/**
 * Бизнес-логика заказов: оформление, подтверждение, отмена, удаление новых заказов.
 * Все функции меняют переданный объект базы; сохранение на диск выполняет маршрут
 * (saveDb) — так несколько изменений попадают в файл одной атомарной записью.
 */

const bcrypt = require('bcryptjs');
const { nextId } = require('./db');
const { getCartDetails, clearCart } = require('./cart');
const { productImage, orderItemsCount } = require('./helpers');

/** Сортировка «сначала новые»: по дате создания, при равенстве — по ID. */
function sortOrdersNewest(orders) {
  return orders.slice().sort((a, b) => {
    const diff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (diff !== 0 && Number.isFinite(diff)) return diff;
    return b.id - a.id;
  });
}

function findOrder(db, id) {
  const num = Number(id);
  if (!Number.isInteger(num)) return null;
  return db.orders.find((order) => order.id === num) || null;
}

/** Заказы конкретного пользователя, новые первыми. */
function getUserOrders(db, userId) {
  return sortOrdersNewest(db.orders.filter((order) => order.user_id === userId));
}

/** Все заказы (или только с выбранным статусом), новые первыми. */
function getOrdersByStatus(db, status) {
  const all = sortOrdersNewest(db.orders);
  if (status === 'new' || status === 'confirmed' || status === 'cancelled') {
    return all.filter((order) => order.status === status);
  }
  return all;
}

/** Счётчики по статусам: { all, new, confirmed, cancelled }. */
function countOrdersByStatus(orders) {
  const counts = { all: 0, new: 0, confirmed: 0, cancelled: 0 };
  for (const order of orders) {
    counts.all += 1;
    if (Object.prototype.hasOwnProperty.call(counts, order.status)) counts[order.status] += 1;
  }
  return counts;
}

/** Статистика для личного кабинета. */
function getUserStats(orders) {
  const stats = { total: orders.length, new: 0, confirmed: 0, cancelled: 0, spent: 0, items: 0 };
  for (const order of orders) {
    if (Object.prototype.hasOwnProperty.call(stats, order.status)) stats[order.status] += 1;
    // В сумму покупок не включаем отменённые заказы.
    if (order.status !== 'cancelled') {
      stats.spent += Number(order.total) || 0;
      stats.items += orderItemsCount(order);
    }
  }
  return stats;
}

/**
 * Оформление заказа из корзины.
 * Порядок проверок: корзина -> пароль -> остатки. При ошибке заказ не создаётся,
 * остатки не меняются. При успехе: создаётся заказ со снимком товаров,
 * остатки уменьшаются, счётчик продаж растёт, корзина очищается.
 *
 * @returns {Promise<{ok:boolean,status:number,errors?:object,message?:string,order?:object,redirect?:string}>}
 */
async function createOrder(req, user, db, password) {
  const details = getCartDetails(req, db);

  if (!details.items.length) {
    return {
      ok: false,
      status: 400,
      errors: { form: 'Корзина пуста — добавьте товары перед оформлением заказа' },
      message: 'Корзина пуста'
    };
  }

  if (!password || !String(password).trim()) {
    return {
      ok: false,
      status: 422,
      errors: { password: 'Введите пароль от личного кабинета' },
      message: 'Введите пароль'
    };
  }

  // Пароль подтверждает личность покупателя. В базе хранится только bcrypt-хеш.
  const passwordOk = await bcrypt.compare(String(password), user.password_hash || '');
  if (!passwordOk) {
    return {
      ok: false,
      status: 422,
      errors: { password: 'Неверный пароль. Проверьте раскладку и регистр.' },
      message: 'Неверный пароль'
    };
  }

  // Повторная проверка остатков непосредственно перед списанием.
  for (const item of details.items) {
    const product = db.products.find((p) => p.id === item.product.id);
    if (!product || !product.published) {
      return {
        ok: false,
        status: 409,
        errors: { form: `Товар «${item.product.name}» больше не продаётся. Удалите его из корзины.` },
        message: 'Товар недоступен'
      };
    }
    if (product.stock < item.qty) {
      return {
        ok: false,
        status: 409,
        errors: {
          form: `Товара «${item.product.name}» осталось только ${product.stock} шт. Измените количество в корзине.`
        },
        message: 'Недостаточно товара на складе'
      };
    }
  }

  // Снимок позиций: цена, название, модель и обложка фиксируются на момент заказа.
  const items = details.items.map(({ product, qty }) => ({
    product_id: product.id,
    name: product.name,
    price: product.price,
    qty,
    image: productImage(product),
    model: product.model
  }));

  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);

  const order = {
    id: nextId(db, 'orders'),
    user_id: user.id,
    status: 'new',
    items,
    total,
    created_at: new Date().toISOString(),
    cancel_reason: null
  };

  // Списываем остатки и увеличиваем счётчик продаж.
  for (const item of items) {
    const product = db.products.find((p) => p.id === item.product_id);
    if (!product) continue;
    product.stock -= item.qty;
    product.sold = (Number(product.sold) || 0) + item.qty;
  }

  db.orders.push(order);
  clearCart(req);

  return {
    ok: true,
    status: 200,
    order,
    message: `Заказ № ${order.id} успешно оформлен`,
    redirect: `/account?new=${order.id}`
  };
}

/** Подтверждает новый заказ: new -> confirmed. */
function confirmOrder(order) {
  if (!order || order.status !== 'new') return false;
  order.status = 'confirmed';
  order.confirmed_at = new Date().toISOString();
  return true;
}

/**
 * Отменяет заказ (new или confirmed): статус cancelled, причина сохраняется,
 * остатки возвращаются в каталог, счётчик продаж уменьшается.
 */
function cancelOrder(db, order, reason) {
  if (!order || order.status === 'cancelled') return false;

  for (const item of order.items || []) {
    const product = db.products.find((p) => p.id === item.product_id);
    if (!product) continue; // товар могли удалить — снимок заказа всё равно сохраняется
    product.stock = (Number(product.stock) || 0) + item.qty;
    product.sold = Math.max(0, (Number(product.sold) || 0) - item.qty);
  }

  order.status = 'cancelled';
  order.cancel_reason = reason;
  order.cancelled_at = new Date().toISOString();
  return true;
}

/**
 * Удаляет новый заказ покупателя: остатки возвращаются, счётчик продаж уменьшается,
 * запись заказа исчезает из базы. Подтверждённые и отменённые заказы не удаляются.
 */
function deleteNewOrder(db, order) {
  if (!order || order.status !== 'new') return false;

  for (const item of order.items || []) {
    const product = db.products.find((p) => p.id === item.product_id);
    if (!product) continue;
    product.stock = (Number(product.stock) || 0) + item.qty;
    product.sold = Math.max(0, (Number(product.sold) || 0) - item.qty);
  }

  const index = db.orders.findIndex((o) => o.id === order.id);
  if (index !== -1) db.orders.splice(index, 1);
  return true;
}

module.exports = {
  sortOrdersNewest,
  findOrder,
  getUserOrders,
  getOrdersByStatus,
  countOrdersByStatus,
  getUserStats,
  createOrder,
  confirmOrder,
  cancelOrder,
  deleteNewOrder
};
