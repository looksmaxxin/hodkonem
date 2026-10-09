'use strict';

/**
 * Публичные страницы магазина: главная, каталог, карточка товара.
 * Каталог показывает только опубликованные товары с остатком > 0.
 */

const express = require('express');
const router = express.Router();

const { getDb } = require('../lib/db');
const content = require('../lib/content');
const helpers = require('../lib/helpers');

// Варианты сортировки каталога (значения совпадают с query-параметром sort).
const SORT_OPTIONS = [
  { value: 'new', label: 'Сначала новинки' },
  { value: 'year', label: 'По году выпуска (сначала новые)' },
  { value: 'name', label: 'По наименованию (А–Я)' },
  { value: 'price_asc', label: 'По цене: сначала дешёвые' },
  { value: 'price_desc', label: 'По цене: сначала дорогие' }
];
const SORT_VALUES = SORT_OPTIONS.map((option) => option.value);

/** Сортирует копию массива товаров. По умолчанию — по новизне (created_at desc). */
function sortProducts(products, sort) {
  const list = products.slice();
  const byName = (a, b) => a.name.localeCompare(b.name, 'ru');

  switch (sort) {
    case 'year':
      return list.sort((a, b) => b.year - a.year || byName(a, b));
    case 'name':
      return list.sort(byName);
    case 'price_asc':
      return list.sort((a, b) => a.price - b.price || byName(a, b));
    case 'price_desc':
      return list.sort((a, b) => b.price - a.price || byName(a, b));
    case 'new':
    default:
      return list.sort((a, b) => {
        const diff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (diff !== 0 && Number.isFinite(diff)) return diff;
        return b.id - a.id;
      });
  }
}

/** Категории с количеством доступных к заказу товаров и иконкой. */
function buildCategoryStats(db) {
  return db.categories.map((category) => {
    const items = db.products.filter((product) => product.category_id === category.id);
    return {
      ...category,
      icon: helpers.categoryIcon(category.slug),
      total: items.length,
      count: items.filter((product) => product.published && product.stock > 0).length
    };
  });
}

/** GET / — главная: слайдер, популярные товары, категории, статистика. */
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const availableProducts = db.products.filter((product) => product.published && product.stock > 0);
    const categories = buildCategoryStats(db);

    // «Популярные» — 4 доступных товара с наибольшим числом продаж.
    const popular = availableProducts
      .slice()
      .sort((a, b) => b.sold - a.sold || b.id - a.id)
      .slice(0, 4)
      .map((product) => helpers.decorateProduct(db, product));

    const published = db.products.filter((product) => product.published);
    const stats = {
      products: db.products.length,
      categories: db.categories.length,
      countries: new Set(published.map((product) => product.country)).size
    };

    return res.render('home', {
      title: 'Главная',
      bodyClass: 'page-home',
      pageScript: 'cart.js', // кнопки «В корзину» на карточках товаров
      slides: content.slides,
      benefits: content.benefits,
      popular,
      categories,
      stats,
      available: availableProducts.length
    });
  } catch (err) {
    return next(err);
  }
});

/** GET /catalog — доступные товары, фильтр по категории и сортировка. */
router.get('/catalog', (req, res, next) => {
  try {
    const db = getDb();
    const categories = buildCategoryStats(db);

    const requestedCategory = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const activeCategory = categories.some((category) => category.slug === requestedCategory)
      ? requestedCategory
      : null;

    const requestedSort = typeof req.query.sort === 'string' ? req.query.sort : 'new';
    const sort = SORT_VALUES.includes(requestedSort) ? requestedSort : 'new';

    // В каталоге — только опубликованные товары в наличии.
    const availableProducts = db.products.filter((product) => product.published && product.stock > 0);
    const categorySlugById = new Map(db.categories.map((category) => [category.id, category.slug]));

    const filtered = activeCategory
      ? availableProducts.filter((product) => categorySlugById.get(product.category_id) === activeCategory)
      : availableProducts;

    const products = sortProducts(filtered, sort).map((product) => helpers.decorateProduct(db, product));

    return res.render('catalog', {
      title: 'Каталог',
      bodyClass: 'page-catalog',
      pageScript: 'cart.js', // добавление товаров в корзину без перезагрузки
      products,
      categories,
      activeCategory,
      sort,
      sortOptions: SORT_OPTIONS,
      totalAvailable: availableProducts.length,
      total: products.length
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /product/:id — карточка товара.
 * Неопубликованный или несуществующий товар -> 404.
 * Опубликованный товар с нулевым остатком открывается, но с сообщением
 * «Товара нет в наличии» и неактивной кнопкой покупки.
 */
router.get('/product/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = helpers.intOrNull(req.params.id);
    const product = id === null ? null : db.products.find((item) => item.id === id);

    if (!product || !product.published) {
      return res.status(404).render('404', { title: 'Товар не найден' });
    }

    const decorated = helpers.decorateProduct(db, product);
    const description =
      String(decorated.description || '').trim() ||
      'Описание товара скоро появится. Задайте вопрос нашему консультанту — расскажем об игре подробнее.';

    // Похожие товары: сначала из той же категории, затем добираем популярными из других.
    const available = db.products.filter(
      (item) => item.published && item.stock > 0 && item.id !== product.id
    );
    const sameCategory = available
      .filter((item) => item.category_id === product.category_id)
      .sort((a, b) => b.sold - a.sold);
    const otherCategories = available
      .filter((item) => item.category_id !== product.category_id)
      .sort((a, b) => b.sold - a.sold);
    const similar = [...sameCategory, ...otherCategories]
      .slice(0, 4)
      .map((item) => helpers.decorateProduct(db, item));

    return res.render('product', {
      title: product.name,
      bodyClass: 'page-product',
      pageScript: 'cart.js', // степпер количества и добавление в корзину
      product: { ...decorated, description },
      similar
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.sortProducts = sortProducts;
module.exports.SORT_OPTIONS = SORT_OPTIONS;
