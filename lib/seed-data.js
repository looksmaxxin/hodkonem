'use strict';

/**
 * Демонстрационные данные магазина «Ход конём».
 * Используются скриптом scripts/seed.js и автоматически — при первом запуске,
 * если файл data/db.json ещё не создан. Пароли в базу попадают только в виде bcrypt-хешей.
 */

// Тестовые аккаунты (логины и пароли совпадают с README)
const SEED_USERS = [
  {
    id: 1,
    login: 'admin',
    password: 'admin123',
    role: 'admin',
    name: 'Администратор магазина',
    surname: '',
    patronymic: '',
    email: 'admin@hodkonem.ru',
    created_at: '2026-09-01T09:00:00+03:00'
  },
  {
    id: 2,
    login: 'demo',
    password: 'demo123',
    role: 'user',
    name: 'Иван',
    surname: 'Петров',
    patronymic: 'Сергеевич',
    email: 'demo@hodkonem.ru',
    created_at: '2026-10-01T10:00:00+03:00'
  },
  {
    id: 3,
    login: 'anna',
    password: 'anna123',
    role: 'user',
    name: 'Анна',
    surname: 'Смирнова',
    patronymic: 'Дмитриевна',
    email: 'anna@hodkonem.ru',
    created_at: '2026-10-05T12:00:00+03:00'
  }
];

const SEED_CATEGORIES = [
  {
    id: 1,
    name: 'Стратегии',
    slug: 'strategy',
    description: 'Глубокие тактики, экономика и большие кампании для тех, кто любит продумывать ходы наперёд.',
    created_at: '2026-09-01T10:00:00+03:00'
  },
  {
    id: 2,
    name: 'Семейные игры',
    slug: 'family',
    description: 'Понятные правила и уютные вечера для детей и взрослых — отличный повод собраться всей семьёй.',
    created_at: '2026-09-01T10:05:00+03:00'
  },
  {
    id: 3,
    name: 'Пати-игры',
    slug: 'party',
    description: 'Весёлые правила, минимум подготовки и максимум эмоций для большой компании друзей.',
    created_at: '2026-09-01T10:10:00+03:00'
  },
  {
    id: 4,
    name: 'Аксессуары',
    slug: 'accessories',
    description: 'Органайзеры, кубики и приятные мелочи, которые делают настольные вечера удобнее.',
    created_at: '2026-09-01T10:15:00+03:00'
  }
];

const SEED_PRODUCTS = [
  {
    id: 1,
    name: 'Корона Севера',
    category_id: 1,
    price: 3990,
    country: 'Россия',
    year: 2025,
    model: 'HK-STR-01',
    stock: 10,
    published: true,
    sold: 36,
    description:
      'Асимметричная стратегия о борьбе северных домов за древний трон. Стройте крепости, заключайте союзы и первыми доберитесь до короны — партия на 60–90 минут держит в напряжении до последнего хода.',
    image: '/images/products/p01.svg',
    created_at: '2026-11-30T10:00:00+03:00'
  },
  {
    id: 2,
    name: 'Остров сокровищ: Компас',
    category_id: 1,
    price: 2990,
    country: 'Россия',
    year: 2024,
    model: 'HK-STR-02',
    stock: 14,
    published: true,
    sold: 29,
    description:
      'Приключенческая стратегия с исследованием неизведанного острова. Собирайте карту, ищите артефакты, обгоняйте соперников и возвращайтесь с сокровищами первыми.',
    image: '/images/products/p02.svg',
    created_at: '2026-11-24T10:00:00+03:00'
  },
  {
    id: 3,
    name: 'Паровые империи',
    category_id: 1,
    price: 4490,
    country: 'Германия',
    year: 2023,
    model: 'HK-STR-03',
    stock: 8,
    published: true,
    sold: 21,
    description:
      'Экономическая стратегия о железных дорогах и заводах XIX века. Прокладывайте маршруты, развивайте города и превратите небольшую мануфактуру в настоящую империю.',
    image: '/images/products/p03.svg',
    created_at: '2026-11-18T10:00:00+03:00'
  },
  {
    id: 4,
    name: 'Хроники Авалона',
    category_id: 1,
    price: 3290,
    country: 'Польша',
    year: 2022,
    model: 'HK-STR-04',
    stock: 11,
    published: true,
    sold: 17,
    description:
      'Фэнтези-стратегия с рыцарями, магами и древними пророчествами. Выбирайте фракцию, захватывайте земли и решайте, кому достанется трон Авалона.',
    image: '/images/products/p04.svg',
    created_at: '2026-11-10T10:00:00+03:00'
  },
  {
    id: 5,
    name: 'Космический рубеж',
    category_id: 1,
    price: 4890,
    country: 'США',
    year: 2024,
    model: 'HK-STR-05',
    stock: 6,
    published: true,
    sold: 25,
    description:
      'Космическая стратегия о колонизации далёких планет. Исследуйте галактику, добывайте ресурсы, развивайте технологии и защищайте свои колонии от соперников.',
    image: '/images/products/p05.svg',
    created_at: '2026-11-05T10:00:00+03:00'
  },
  {
    id: 6,
    name: 'Древний Рим: Сенат',
    category_id: 1,
    price: 3590,
    country: 'Италия',
    year: 2021,
    model: 'HK-STR-06',
    stock: 0,
    published: true,
    sold: 40,
    description:
      'Стратегия о политических интригах Римской республики. Убеждайте сенаторов, заключайте сделки, произносите речи и приведите свой род к вершине власти.',
    image: '/images/products/p06.svg',
    created_at: '2026-10-20T10:00:00+03:00'
  },
  {
    id: 7,
    name: 'Пряничный город',
    category_id: 2,
    price: 1890,
    country: 'Россия',
    year: 2025,
    model: 'HK-FAM-01',
    stock: 18,
    published: true,
    sold: 44,
    description:
      'Уютная семейная игра о строительстве пряничного города. Собирайте сладости, украшайте домики и обгоняйте соперников — отличный подарок для всей семьи.',
    image: '/images/products/p07.svg',
    created_at: '2026-11-27T10:00:00+03:00'
  },
  {
    id: 8,
    name: 'Зоопарк профессора',
    category_id: 2,
    price: 1590,
    country: 'Россия',
    year: 2023,
    model: 'HK-FAM-02',
    stock: 20,
    published: true,
    sold: 31,
    description:
      'Семейная игра о заботливом зоопарке. Размещайте животных, обустраивайте вольеры и выполняйте задания профессора — правила объясняются за пять минут.',
    image: '/images/products/p08.svg',
    created_at: '2026-11-20T10:00:00+03:00'
  },
  {
    id: 9,
    name: 'Пикник у озера',
    category_id: 2,
    price: 1290,
    country: 'Польша',
    year: 2024,
    model: 'HK-FAM-03',
    stock: 16,
    published: true,
    sold: 19,
    description:
      'Лёгкая семейная игра о летнем отдыхе на природе. Собирайте корзину для пикника, выбирайте лучшие места у воды и устраивайтесь поудобнее.',
    image: '/images/products/p09.svg',
    created_at: '2026-11-12T10:00:00+03:00'
  },
  {
    id: 10,
    name: 'Маленькие детективы',
    category_id: 2,
    price: 2190,
    country: 'Германия',
    year: 2022,
    model: 'HK-FAM-04',
    stock: 9,
    published: true,
    sold: 22,
    description:
      'Игра-расследование для юных сыщиков. Находите улики, сопоставляйте показания и раскрывайте запутанное дело о пропавшем пироге.',
    image: '/images/products/p10.svg',
    created_at: '2026-11-02T10:00:00+03:00'
  },
  {
    id: 11,
    name: 'Сафари-экспресс',
    category_id: 2,
    price: 1790,
    country: 'Чехия',
    year: 2021,
    model: 'HK-FAM-05',
    stock: 0,
    published: true,
    sold: 28,
    description:
      'Семейная игра-путешествие по африканской саванне. Наблюдайте за животными, фотографируйте редких зверей и возвращайтесь домой с лучшими кадрами.',
    image: '/images/products/p11.svg',
    created_at: '2026-10-15T10:00:00+03:00'
  },
  {
    id: 12,
    name: 'Взрывной вечер',
    category_id: 3,
    price: 1190,
    country: 'Россия',
    year: 2025,
    model: 'HK-PTY-01',
    stock: 25,
    published: true,
    sold: 58,
    description:
      'Быстрая пати-игра для весёлой компании. Объясняйте слова, придумывайте ассоциации и не дайте таймеру застать вас врасплох — смех гарантирован.',
    image: '/images/products/p12.svg',
    created_at: '2026-11-29T10:00:00+03:00'
  },
  {
    id: 13,
    name: 'Крокодил в шляпе',
    category_id: 3,
    price: 890,
    country: 'Россия',
    year: 2024,
    model: 'HK-PTY-02',
    stock: 30,
    published: true,
    sold: 47,
    description:
      'Классическая игра в пантомиму с неожиданными картами. Показывайте слова и фразы без слов — побеждает тот, кого поймут быстрее всех.',
    image: '/images/products/p13.svg',
    created_at: '2026-11-22T10:00:00+03:00'
  },
  {
    id: 14,
    name: 'Быстрее мысли',
    category_id: 3,
    price: 1390,
    country: 'США',
    year: 2023,
    model: 'HK-PTY-03',
    stock: 15,
    published: true,
    sold: 33,
    description:
      'Динамичная игра на скорость реакции и сообразительность. Отвечайте первым, рискуйте и набирайте очки, пока соперники ещё думают.',
    image: '/images/products/p14.svg',
    created_at: '2026-11-14T10:00:00+03:00'
  },
  {
    id: 15,
    name: 'Тайный голос',
    category_id: 3,
    price: 1490,
    country: 'Германия',
    year: 2022,
    model: 'HK-PTY-04',
    stock: 6,
    published: false,
    sold: 20,
    description:
      'Пати-игра с секретными ролями и голосованием. Вычислите того, кто говорит неправду, — или убедите всех, что это не вы.',
    image: '/images/products/p15.svg',
    created_at: '2026-10-25T10:00:00+03:00'
  },
  {
    id: 16,
    name: 'Органайзер для карт',
    category_id: 4,
    price: 690,
    country: 'Россия',
    year: 2025,
    model: 'HK-ACC-01',
    stock: 40,
    published: true,
    sold: 61,
    description:
      'Прочный органайзер для карт и фишек с мягкими ячейками. Наведите порядок в коробке и находите нужный компонент за секунду.',
    image: '/images/products/p16.svg',
    created_at: '2026-11-26T10:00:00+03:00'
  },
  {
    id: 17,
    name: 'Набор кубиков D6',
    category_id: 4,
    price: 490,
    country: 'Китай',
    year: 2024,
    model: 'HK-ACC-02',
    stock: 55,
    published: true,
    sold: 53,
    description:
      'Набор из 12 разноцветных кубиков D6 в удобном мешочке. Подойдут для настольных игр, ролевых систем и весёлых вечеров в кругу друзей.',
    image: '/images/products/p17.svg',
    created_at: '2026-11-19T10:00:00+03:00'
  },
  {
    id: 18,
    name: 'Подарочный мешочек',
    category_id: 4,
    price: 390,
    country: 'Россия',
    year: 2023,
    model: 'HK-ACC-03',
    stock: 35,
    published: true,
    sold: 27,
    description:
      'Мешочек из плотной ткани для кубиков, фишек и небольших подарков. Красивый и практичный штрих к любому настольному набору.',
    image: '/images/products/p18.svg',
    created_at: '2026-11-08T10:00:00+03:00'
  }
];

/**
 * Снимок позиции заказа: наименование, цена, модель и изображение фиксируются
 * на момент оформления и не зависят от будущих изменений карточки товара.
 */
function orderItem(product, qty) {
  return {
    product_id: product.id,
    name: product.name,
    price: product.price,
    qty,
    image: product.image,
    model: product.model
  };
}

/**
 * Собирает демонстрационные заказы. Остатки и счётчик продаж уже учтены
 * в таблице товаров, поэтому seed не «списывает» их повторно.
 */
function buildSeedOrders() {
  const byId = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));
  const item = (id, qty) => orderItem(byId.get(id), qty);
  const total = (items) => items.reduce((sum, i) => sum + i.price * i.qty, 0);

  const orders = [
    {
      id: 1,
      user_id: 2,
      status: 'confirmed',
      items: [item(1, 1), item(16, 1)],
      created_at: '2026-12-10T15:20:00+03:00',
      cancel_reason: null
    },
    {
      id: 2,
      user_id: 2,
      status: 'new',
      items: [item(7, 2), item(17, 1)],
      created_at: '2026-12-14T18:05:00+03:00',
      cancel_reason: null
    },
    {
      id: 3,
      user_id: 2,
      status: 'cancelled',
      items: [item(5, 1)],
      created_at: '2026-12-08T11:40:00+03:00',
      cancel_reason: 'Покупатель попросил перенести заказ на другую дату'
    },
    {
      id: 4,
      user_id: 3,
      status: 'new',
      items: [item(12, 2), item(13, 1)],
      created_at: '2026-12-15T12:10:00+03:00',
      cancel_reason: null
    }
  ];

  return orders.map((order) => ({ ...order, total: total(order.items) }));
}

/**
 * Формирует полный объект базы данных с bcrypt-хешами паролей.
 * @param {object} bcrypt - модуль bcryptjs
 * @returns {object} база данных для записи в data/db.json
 */
function buildSeedDatabase(bcrypt) {
  const users = SEED_USERS.map(({ password, ...user }) => ({
    ...user,
    password_hash: bcrypt.hashSync(password, 10)
  }));

  return {
    meta: {
      name: 'Ход конём',
      description: 'Учебный интернет-магазин настольных игр',
      seeded_at: new Date().toISOString(),
      schema_version: 1
    },
    users,
    categories: SEED_CATEGORIES.map((c) => ({ ...c })),
    products: SEED_PRODUCTS.map((p) => ({ ...p })),
    orders: buildSeedOrders(),
    messages: [],
    counters: {
      users: SEED_USERS.length,
      categories: SEED_CATEGORIES.length,
      products: SEED_PRODUCTS.length,
      orders: 4,
      messages: 0
    }
  };
}

module.exports = {
  SEED_USERS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  buildSeedDatabase,
  buildSeedOrders
};
