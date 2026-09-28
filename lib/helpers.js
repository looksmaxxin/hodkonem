'use strict';

/**
 * Вспомогательные функции: форматирование, склонения, работа со статусами,
 * безопасные редиректы и генерация slug. Используются и в маршрутах, и в шаблонах.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-zА-Яа-яЁё]{2,}$/;

/** 3990 -> «3 990 ₽» (обычные пробелы — удобно и для HTML, и для поиска по тексту). */
function formatPrice(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0 ₽';
  const sign = n < 0 ? '−' : '';
  const grouped = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped} ₽`;
}

/** Разбирает дату на части в московском времени (единообразно для сервера и шаблонов). */
function moscowParts(iso) {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const formatter = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const parts = {};
  for (const part of formatter.formatToParts(date)) parts[part.type] = part.value;
  return parts;
}

/** 2026-12-10T15:20:00+03:00 -> «10.12.2026» */
function formatDate(iso) {
  const p = moscowParts(iso);
  return p ? `${p.day}.${p.month}.${p.year}` : '—';
}

/** 2026-12-10T15:20:00+03:00 -> «10.12.2026, 15:20» */
function formatDateTime(iso) {
  const p = moscowParts(iso);
  return p ? `${p.day}.${p.month}.${p.year}, ${p.hour}:${p.minute}` : '—';
}

/** Русское склонение: plural(5, 'товар', 'товара', 'товаров') -> «товаров». */
function plural(n, one, few, many) {
  const num = Math.abs(Number(n)) || 0;
  const mod10 = num % 10;
  const mod100 = num % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** Человекочитаемая подпись статуса заказа. */
function statusLabel(status) {
  switch (status) {
    case 'new':
      return 'Новый';
    case 'confirmed':
      return 'Подтверждён';
    case 'cancelled':
      return 'Отменён';
    default:
      return 'Неизвестно';
  }
}

/** CSS-модификатор для бейджа статуса. */
function statusClass(status) {
  return ['new', 'confirmed', 'cancelled'].includes(status) ? status : 'new';
}

/** Полное ФИО: «Петров Иван Сергеевич». Для администратора — просто его имя. */
function fullName(user) {
  if (!user) return 'Неизвестный покупатель';
  const parts = [user.surname, user.name, user.patronymic].filter((part) => part && String(part).trim());
  return parts.length ? parts.join(' ') : user.login || 'Пользователь';
}

/** Короткое имя для приветствия: «Иван» или «Администратор магазина». */
function displayName(user) {
  if (!user) return 'Гость';
  return (user.name || user.login || 'Пользователь').trim();
}

/** Количество единиц товара в заказе (сумма qty по позициям). */
function orderItemsCount(order) {
  if (!order || !Array.isArray(order.items)) return 0;
  return order.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
}

/** Обложка по умолчанию для категории (используется, если у товара не задан image). */
function defaultProductImage(categorySlug) {
  switch (categorySlug) {
    case 'strategy':
      return '/images/products/p01.svg';
    case 'family':
      return '/images/products/p07.svg';
    case 'party':
      return '/images/products/p12.svg';
    case 'accessories':
      return '/images/products/p16.svg';
    default:
      return '/images/products/p01.svg';
  }
}

/** Безопасно возвращает путь к изображению товара (с запасной обложкой). */
function productImage(product) {
  if (product && typeof product.image === 'string' && product.image.trim()) {
    return product.image.trim();
  }
  return defaultProductImage(product && product.category_slug);
}

/** Иконка категории (ключ в объекте icons из lib/content.js). */
function categoryIcon(slug) {
  switch (slug) {
    case 'strategy':
      return 'compass';
    case 'family':
      return 'home';
    case 'party':
      return 'sparkles';
    case 'accessories':
      return 'box';
    default:
      return 'dice';
  }
}

/** Простая проверка формата email (окончательная проверка — на сервере в validation.js). */
function isEmail(value) {
  return typeof value === 'string' && value.length <= 120 && EMAIL_RE.test(value.trim());
}

/** Убирает лишние пробелы по краям и внутри строки. */
function normalizeSpaces(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

/** Целое число из строки/числа или null, если значение не является целым. */
function intOrNull(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Флажок из формы/JSON: чекбокс может прийти как '1'/'on', массив (скрытое поле + чекбокс)
 * или отсутствовать вовсе. undefined означает «поле не передано».
 */
function toBooleanFlag(value) {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) value = value[value.length - 1];
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const s = String(value).trim().toLowerCase();
  if (['1', 'on', 'true', 'yes', 'да'].includes(s)) return true;
  if (['0', 'off', 'false', 'no', 'нет', ''].includes(s)) return false;
  return undefined;
}

/**
 * Безопасный локальный адрес для редиректа после входа (?next=...).
 * Отсекает внешние ссылки, протокол-относительные //evil.com и служебные страницы входа.
 */
function safeNext(value, fallback = '/') {
  if (typeof value !== 'string') return fallback;
  const next = value.trim();
  if (!next || next.length > 300) return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\\]/.test(next)) return fallback;
  if (/^\/(login|register|logout)(\/|\?|$)/.test(next)) return fallback;
  return next;
}

/** Безопасный редирект внутри админки (сохраняет выбранный фильтр статусов). */
function safeAdminRedirect(req, fallback = '/admin/orders') {
  const target = req && req.body ? req.body.redirect : '';
  if (typeof target === 'string' && target.startsWith('/admin') && !target.startsWith('//')) {
    return target;
  }
  return fallback;
}

// Таблица транслитерации для автоматической генерации slug категории.
const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya'
};

/** «Логические игры» -> «logicheskie-igry». */
function transliterate(text) {
  return String(text || '')
    .toLowerCase()
    .split('')
    .map((ch) => (Object.prototype.hasOwnProperty.call(TRANSLIT, ch) ? TRANSLIT[ch] : ch))
    .join('');
}

/** Превращает произвольную строку в slug: латиница, цифры и дефис. */
function slugify(text) {
  return transliterate(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** Подбирает уникальный slug: при совпадении добавляет -2, -3 и т. д. */
function uniqueSlug(base, existingSlugs) {
  const taken = new Set(existingSlugs);
  const root = base || 'category';
  if (!taken.has(root)) return root;
  let n = 2;
  while (taken.has(`${root}-${n}`)) n += 1;
  return `${root}-${n}`;
}

/** Первая буква имени для аватара. */
function getInitials(name) {
  const text = String(name || '').trim();
  if (!text) return 'Х';
  return text.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
}

/**
 * Дополняет товар данными категории и гарантированной обложкой.
 * Возвращает копию, чтобы не менять объект в базе.
 */
function decorateProduct(db, product) {
  if (!product) return null;
  const category = db.categories.find((c) => c.id === product.category_id) || null;
  const categorySlug = category ? category.slug : '';
  return {
    ...product,
    category_name: category ? category.name : 'Без категории',
    category_slug: categorySlug,
    image: productImage({ ...product, category_slug: categorySlug }),
    available: product.published === true && Number(product.stock) > 0
  };
}

/** Копия списка товаров с названиями категорий (для витрины и админки). */
function decorateProducts(db, products) {
  return products.map((product) => decorateProduct(db, product));
}

module.exports = {
  decorateProduct,
  decorateProducts,
  EMAIL_RE,
  formatPrice,
  formatDate,
  formatDateTime,
  plural,
  statusLabel,
  statusClass,
  fullName,
  displayName,
  orderItemsCount,
  defaultProductImage,
  productImage,
  categoryIcon,
  isEmail,
  normalizeSpaces,
  intOrNull,
  toBooleanFlag,
  safeNext,
  safeAdminRedirect,
  transliterate,
  slugify,
  uniqueSlug,
  getInitials
};
