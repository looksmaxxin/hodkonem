'use strict';

/**
 * Статический контент сайта: контакты, слайды главной, преимущества, иконки.
 * Вынесен отдельно, чтобы шаблоны не содержали «магических» строк, а контакты
 * менялись в одном месте (шапка, подвал, страница контактов, README).
 */

const site = {
  name: 'Ход конём',
  tagline: 'Игра, которая собирает друзей',
  subtitle: 'магазин настольных игр',
  domain: 'hodkonem.ru',
  city: 'Владимир',
  description:
    '«Ход конём» — магазин настольных игр во Владимире: стратегии, семейные и пати-игры, аксессуары. Помогаем выбрать, упаковываем в подарок и доставляем по России.',
  deliveryFreeFrom: 5000,
  foundedYear: 2026
};

// Единый источник контактов для всех страниц (согласовано с заказчиком).
const contacts = {
  address: '600000, г. Владимир, ул. Большая Московская, д. 19',
  addressLines: ['600000, г. Владимир,', 'ул. Большая Московская, д. 19'],
  addressShort: 'ул. Большая Московская, 19',
  city: 'Владимир',
  phone: '+7 (4922) 32-14-88',
  phoneHref: 'tel:+74922321488',
  email: 'hello@hodkonem.ru',
  emailHref: 'mailto:hello@hodkonem.ru',
  hours: [
    { days: 'Пн–Пт', time: '10:00–20:00' },
    { days: 'Сб–Вс', time: '11:00–19:00' }
  ],
  hoursShort: 'Пн–Пт 10:00–20:00 · Сб–Вс 11:00–19:00',
  hoursNote: 'Работаем без перерывов и выходных',
  landmarks: 'В пяти минутах пешком от Золотых ворот, вход со стороны Девической улицы.',
  mapImage: '/images/map.svg',
  mapAlt: 'Схема расположения магазина «Ход конём»: г. Владимир, ул. Большая Московская, 19'
};

// Три слайда главной страницы. Фон — SVG-файл, весь текст рендерится HTML.
const slides = [
  {
    id: 1,
    eyebrow: 'Магазин настольных игр «Ход конём»',
    titleBefore: 'Игра, которая ',
    titleAccent: 'собирает друзей',
    text:
      'Стратегии, семейные и пати-игры, аксессуары — подобрали то, что превратит обычный вечер в большое приключение.',
    image: '/images/slide-1.svg',
    primary: { label: 'Выбрать игру', href: '/catalog' },
    secondary: { label: 'Смотреть хиты', href: '#popular' }
  },
  {
    id: 2,
    eyebrow: 'Пати-игры для большой компании',
    titleBefore: 'Вечер, который ',
    titleAccent: 'хочется повторить',
    text:
      '«Взрывной вечер», «Крокодил в шляпе» и «Быстрее мысли» — смех гарантирован, а правила объясняются за минуту.',
    image: '/images/slide-2.svg',
    primary: { label: 'Смотреть пати-игры', href: '/catalog?category=party' },
    secondary: { label: 'Весь каталог', href: '/catalog' }
  },
  {
    id: 3,
    eyebrow: 'Стратегии и большие кампании',
    titleBefore: 'Подарок, в который ',
    titleAccent: 'играют годами',
    text:
      'Глубокие стратегии для тех, кто любит продумывать ходы. Подберём игру под повод и упакуем в подарок.',
    image: '/images/slide-3.svg',
    primary: { label: 'Выбрать стратегию', href: '/catalog?category=strategy' },
    secondary: { label: 'Подобрать подарок', href: '/contacts' }
  }
];

// Преимущества магазина (блок на главной).
const benefits = [
  {
    icon: 'truck',
    title: 'Доставка по России',
    text:
      'Отправим заказ в день оплаты: курьером по Владимиру или СДЭК в любой город. При заказе от 5 000 ₽ доставка по городу — бесплатно.'
  },
  {
    icon: 'chat',
    title: 'Консультация эксперта',
    text:
      'Сами играем и знаем каталог: подскажем игру под возраст, компанию и повод — в переписке, по телефону или в магазине.'
  },
  {
    icon: 'gift',
    title: 'Подарочная упаковка',
    text:
      'Упакуем набор в фирменную бумагу, перевяжем лентой и добавим открытку с пожеланием — бесплатно по запросу.'
  }
];

// Способы доставки и оплаты (страница контактов, блок «Доставка и оплата»).
const deliveryOptions = [
  {
    icon: 'truck',
    title: 'Курьером по Владимиру',
    badge: 'В день заказа',
    price: 'от 300 ₽',
    text: 'Привезём в удобный интервал с 10:00 до 21:00. При сумме заказа от 5 000 ₽ доставка по городу бесплатна.'
  },
  {
    icon: 'package',
    title: 'СДЭК по России',
    badge: '2–5 рабочих дней',
    price: 'от 350 ₽',
    text: 'Отправим трек-номер в день передачи заказа. Доставляем в пункты выдачи и курьером до двери.'
  },
  {
    icon: 'pin',
    title: 'Самовывоз из магазина',
    badge: 'Сегодня',
    price: 'бесплатно',
    text: 'Заберите заказ по адресу: г. Владимир, ул. Большая Московская, 19. Храним готовый заказ 7 дней.'
  }
];

const paymentNote =
  'Оплата при получении, банковской картой в магазине или переводом по счёту. Для юридических лиц выставим счёт.';

// Значок в едином стиле: 24×24, stroke = currentColor, наследует цвет текста.
const svg = (inner) =>
  `<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;

const icons = {
  cart: svg('<path d="M3 4h2l2.3 11a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="10" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  users: svg('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>'),
  login: svg('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>'),
  logout: svg('<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  arrowRight: svg('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'),
  arrowLeft: svg('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>'),
  truck: svg('<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'),
  chat: svg('<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.8-.8L3 21l1.7-4.6A8.4 8.4 0 1 1 21 11.5z"/>'),
  gift: svg('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8"/><path d="M12 8v12"/><path d="M12 8S9.5 4 7.5 5.5 9 8 12 8zm0 0s2.5-4 4.5-2.5S15 8 12 8z"/>'),
  phone: svg('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/>'),
  mail: svg('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>'),
  pin: svg('<path d="M21 10c0 7-9 12-9 12S3 17 3 10a9 9 0 1 1 18 0z"/><circle cx="12" cy="10" r="3"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  check: svg('<path d="M20 6L9 17l-5-5"/>'),
  trash: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  eye: svg('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M17.9 17.9A10.7 10.7 0 0 1 12 19c-7 0-11-7-11-7a19 19 0 0 1 5.1-5.9"/><path d="M9.9 4.2A10.5 10.5 0 0 1 12 4c7 0 11 7 11 7a19 19 0 0 1-2.2 3.2"/><path d="M1 1l22 22"/>'),
  shield: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>'),
  package: svg('<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>'),
  box: svg('<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/><path d="M7.5 5.5l9 5"/>'),
  compass: svg('<circle cx="12" cy="12" r="9"/><path d="M16 8l-2.5 5.5L8 16l2.5-5.5z"/>'),
  home: svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  sparkles: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  dice: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/><circle cx="16" cy="8" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="16" r="1.3" fill="currentColor" stroke="none"/><circle cx="16" cy="16" r="1.3" fill="currentColor" stroke="none"/>'),
  star: svg('<path d="M12 2l3 6.5 7 .9-5.2 4.8 1.4 6.9L12 17.8 5.8 21l1.4-6.9L2 9.4l7-.9z" fill="currentColor" stroke="none"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>'),
  filter: svg('<path d="M3 5h18l-7 8v5l-4 2v-7z"/>'),
  chevronDown: svg('<path d="M6 9l6 6 6-6"/>'),
  tag: svg('<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.3" fill="currentColor" stroke="none"/>')
};

module.exports = {
  site,
  contacts,
  slides,
  benefits,
  deliveryOptions,
  paymentNote,
  icons
};
