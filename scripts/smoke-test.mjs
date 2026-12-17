/**
 * Интеграционная проверка приложения «Ход конём» (без внешних зависимостей).
 * Запускается из scripts/smoke-test.js: `npm run smoke`.
 * Тест работает с ВРЕМЕННОЙ копией базы (SMOKE_DB_FILE) и сервером на случайном порту,
 * поэтому не изменяет data/db.json и не конфликтует с рабочим сервером на :3000.
 * При ручном запуске: BASE=http://127.0.0.1:3000 SMOKE_DB_FILE=... node scripts/smoke-test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DB_FILE = process.env.SMOKE_DB_FILE || path.join(ROOT, 'data', 'db.json');
const BASE = process.env.BASE || 'http://127.0.0.1:3000';

let passed = 0;
const failures = [];
const sectionLog = [];

function section(name) {
  sectionLog.push(name);
  console.log(`\n=== ${name} ===`);
}
function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failures.push({ name, detail });
    console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`);
  }
}
function eq(name, actual, expected) {
  check(name, JSON.stringify(actual) === JSON.stringify(expected), `получено ${JSON.stringify(actual)}, ожидалось ${JSON.stringify(expected)}`);
}
function readDb() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&laquo;/g, '«').replace(/&raquo;/g, '»')
    .replace(/&laquo;/g, '«')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
function catalogIds(html) {
  const ids = [];
  const re = /class="product-card__media" href="\/product\/(\d+)"/g;
  let m;
  while ((m = re.exec(html))) ids.push(Number(m[1]));
  return ids;
}

class Client {
  constructor() {
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  async request(method, urlPath, { form, json, accept = 'html', headers = {}, rawBody } = {}) {
    const h = { ...headers };
    if (accept === 'json') h['Accept'] = 'application/json';
    else if (accept === 'html') h['Accept'] = 'text/html,application/xhtml+xml';
    if (this.cookies.size) h['Cookie'] = this.cookieHeader();
    let body;
    if (form !== undefined) {
      h['Content-Type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(form).toString();
    }
    if (json !== undefined) {
      h['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    }
    if (rawBody !== undefined) body = rawBody;

    const res = await fetch(BASE + urlPath, { method, headers: h, body, redirect: 'manual' });
    // Node 20+ умеет getSetCookie(); для Node 18 оставлен запасной разбор заголовка set-cookie.
    let setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    if (!setCookies.length) {
      const rawCookie = res.headers.get('set-cookie');
      if (rawCookie) setCookies = rawCookie.split(/,(?=\s*[A-Za-z0-9_.-]+=)/);
    }
    for (const sc of setCookies) {
      const [pair] = sc.split(';');
      const idx = pair.indexOf('=');
      if (idx > 0) {
        const name = pair.slice(0, idx).trim();
        const value = pair.slice(idx + 1);
        if (value === '') this.cookies.delete(name);
        else this.cookies.set(name, value);
      }
    }
    const text = await res.text();
    const ct = res.headers.get('content-type') || '';
    let data = null;
    if (ct.includes('json')) {
      try { data = JSON.parse(text); } catch { /* ignore */ }
    }
    return { status: res.status, headers: res.headers, location: res.headers.get('location'), text, data, setCookies };
  }
  get(urlPath, opts = {}) { return this.request('GET', urlPath, opts); }
  post(urlPath, opts = {}) { return this.request('POST', urlPath, opts); }
}

const unique = Date.now().toString(36);
const NEW_LOGIN = `tester-${unique}`;
const NEW_EMAIL = `tester-${unique}@example.ru`;
const NEW_PASSWORD = 'secret1';

// ===========================================================================
// 1. Публичные страницы
// ===========================================================================
section('1. Публичные страницы');
const guest = new Client();

const home = await guest.get('/');
check('GET / → 200', home.status === 200);
const homeText = stripTags(home.text);
check('Главная: девиз «Игра, которая собирает друзей»', homeText.includes('Игра, которая собирает друзей'));
check('Главная: 3 слайда', (home.text.match(/class="hero-slide /g) || []).length === 3);
check('Главная: фоны слайдов slide-1..3', ['slide-1.svg', 'slide-2.svg', 'slide-3.svg'].every((f) => home.text.includes(f)));
check('Главная: CTA «Выбрать игру»', homeText.includes('Выбрать игру'));
check('Главная: стрелки и точки слайдера', home.text.includes('data-slide-prev') && home.text.includes('data-slide-next') && (home.text.match(/data-slide-to=/g) || []).length === 3);
const statValues = [...home.text.matchAll(/hero-stat__value">(\d+)</g)].map((m) => Number(m[1]));
eq('Главная: статистика [в наличии, категории, страны, позиции]', statValues, [15, 4, 7, 18]);
check('Главная: 4 популярных товара', catalogIds(home.text).length === 4, `найдено ${catalogIds(home.text).length}`);
eq('Главная: популярные по продажам', catalogIds(home.text), [16, 12, 17, 13]);
check('Главная: 4 категории', (home.text.match(/class="category-card /g) || []).length === 4);
check('Главная: преимущества (доставка, консультация, упаковка)', homeText.includes('Доставка по России') && homeText.includes('Консультация эксперта') && homeText.includes('Подарочная упаковка'));
check('Главная: контакты в шапке/подвале (новый телефон)', home.text.includes('+7 (4922) 32-14-88') && home.text.includes('hello@hodkonem.ru'));
// Старый номер телефона не должен встречаться на страницах (собираем строку, чтобы не путать поиск по проекту).
check('Главная: нет старого телефона', !home.text.includes('47-' + '18-90'));
check('Шапка: ссылки Главная/Каталог/Контакты/Войти/Регистрация', ['href="/"', 'href="/catalog"', 'href="/contacts"', 'href="/login"', 'href="/register"'].every((s) => home.text.includes(s)));
check('Шапка: счётчик корзины', home.text.includes('data-cart-count'));
check('Главная: нет внешних CDN/шрифтов', !/https?:\/\/(?!127\.0\.0\.1)/.test(home.text.replace(/https?:\/\/www\.w3\.org[^"']*/g, '')));
check('Локальные ассеты: logo.svg, favicon.svg, slide-1.svg', home.text.includes('/images/logo.svg') && home.text.includes('/images/favicon.svg'));

const catalog = await guest.get('/catalog');
check('GET /catalog → 200', catalog.status === 200);
let ids = catalogIds(catalog.text);
eq('Каталог: 15 доступных товаров', ids.length, 15);
eq('Каталог: по умолчанию сортировка по новизне (created_at desc)', ids, [1, 12, 7, 16, 2, 13, 8, 17, 3, 14, 9, 4, 18, 5, 10]);
check('Каталог: скрытый p15 отсутствует', !ids.includes(15));
check('Каталог: p6 и p11 (stock=0) отсутствуют', !ids.includes(6) && !ids.includes(11));
check('Каталог: «Показано 15 товаров»', /Показано\s*<strong>15<\/strong>\s*товаров/.test(catalog.text));
check('Каталог: 4 фильтра категорий + «Все игры»', (catalog.text.match(/class="filter-chip /g) || []).length === 5);
check('Каталог: сортировка select', catalog.text.includes('data-sort-select') && catalog.text.includes('value="price_desc"'));

const catalogParty = await guest.get('/catalog?category=party');
eq('Фильтр category=party → [12,13,14]', catalogIds(catalogParty.text), [12, 13, 14]);
check('Фильтр: «Показано 3 товара из 15»', /Показано\s*<strong>3<\/strong>\s*товара\s*из 15/.test(catalogParty.text));
check('Фильтр: активный чип «Пати-игры»', catalogParty.text.includes('filter-chip is-active') && catalogParty.text.includes('Пати-игры'));

const catalogStrategy = await guest.get('/catalog?category=strategy');
eq('Фильтр category=strategy → 5 товаров', catalogIds(catalogStrategy.text), [1, 2, 3, 4, 5]);

const catalogAsc = await guest.get('/catalog?sort=price_asc');
ids = catalogIds(catalogAsc.text);
check('Сортировка price_asc: первый p18 (390 ₽)', ids[0] === 18);
check('Сортировка price_asc: последний p5 (4890 ₽)', ids[ids.length - 1] === 5);
const db0 = readDb();
const priceOf = (id) => db0.products.find((p) => p.id === id).price;
check('Сортировка price_asc: цены не убывают', ids.every((id, i) => i === 0 || priceOf(ids[i - 1]) <= priceOf(id)));

const catalogDesc = await guest.get('/catalog?sort=price_desc');
ids = catalogIds(catalogDesc.text);
check('Сортировка price_desc: первый p5', ids[0] === 5);
check('Сортировка price_desc: последний p18', ids[ids.length - 1] === 18);

const catalogName = await guest.get('/catalog?sort=name');
eq('Сортировка name: первая «Быстрее мысли» (p14)', catalogIds(catalogName.text)[0], 14);

const catalogYear = await guest.get('/catalog?sort=year');
ids = catalogIds(catalogYear.text);
const yearOf = (id) => db0.products.find((p) => p.id === id).year;
check('Сортировка year: годы не возрастают', ids.every((id, i) => i === 0 || yearOf(ids[i - 1]) >= yearOf(id)));
check('Сортировка year: первый товар 2025 года', yearOf(ids[0]) === 2025);

const catalogBad = await guest.get('/catalog?category=unknown&sort=bad');
eq('Неизвестные category/sort игнорируются (все 15)', catalogIds(catalogBad.text).length, 15);

const product1 = await guest.get('/product/1');
check('GET /product/1 → 200', product1.status === 200);
const product1Text = stripTags(product1.text);
check('Товар: название, цена, страна, год, модель', product1Text.includes('Корона Севера') && product1Text.includes('3 990 ₽') && product1Text.includes('Россия') && product1Text.includes('2025') && product1Text.includes('HK-STR-01'));
check('Товар: характеристики (страна, год, модель, артикул, категория)', ['Страна-производитель', 'Год выпуска', 'Модель', 'Артикул', 'Категория', 'Наличие'].every((s) => product1Text.includes(s)));
check('Товар: кнопка «В корзину» и форма добавления', product1.text.includes('product-buy js-add-to-cart') && product1Text.includes('В корзину'));
check('Товар: хлебные крошки', product1.text.includes('breadcrumbs') && product1Text.includes('Каталог'));
check('Товар: похожие товары (4 карточки)', catalogIds(product1.text).length === 4 && !catalogIds(product1.text).includes(1));
check('Товар: изображение p01.svg', product1.text.includes('/images/products/p01.svg'));

const product6 = await guest.get('/product/6');
check('GET /product/6 (stock=0) → 200', product6.status === 200);
check('Товар без остатка: сообщение «Товара нет в наличии»', stripTags(product6.text).includes('Товара нет в наличии'));
check('Товар без остатка: неактивная кнопка «В корзину»', /product-buy__btn"\s+disabled/.test(product6.text) && product6.text.includes('product-buy--disabled'));
check('Товар без остатка: нет основной формы добавления', !product6.text.includes('class="product-buy js-add-to-cart"'));

const product15 = await guest.get('/product/15');
check('GET /product/15 (не опубликован) → 404', product15.status === 404);
check('404: страница с текстом «вышла за пределы доски»', stripTags(product15.text).includes('вышла за пределы доски'));
const product999 = await guest.get('/product/999');
check('GET /product/999 → 404', product999.status === 404);
const productAbc = await guest.get('/product/abc');
check('GET /product/abc → 404', productAbc.status === 404);
const nope = await guest.get('/nope');
check('GET /nope → 404', nope.status === 404);

const contacts = await guest.get('/contacts');
check('GET /contacts → 200', contacts.status === 200);
const contactsText = stripTags(contacts.text);
check('Контакты: адрес, телефон, email, часы', contactsText.includes('600000, г. Владимир') && contactsText.includes('ул. Большая Московская, д. 19') && contactsText.includes('+7 (4922) 32-14-88') && contactsText.includes('hello@hodkonem.ru') && contactsText.includes('Пн–Пт: 10:00–20:00') && contactsText.includes('Сб–Вс: 11:00–19:00'));
check('Контакты: карта map.svg', contacts.text.includes('/images/map.svg'));
check('Контакты: форма обратной связи', contacts.text.includes('data-contact-form') && contacts.text.includes('name="name"') && contacts.text.includes('name="email"') && contacts.text.includes('name="message"'));
check('Контакты: блок доставки и оплаты', contactsText.includes('Доставка и оплата') && contactsText.includes('Самовывоз из магазина'));

const registerPage = await guest.get('/register');
check('GET /register → 200', registerPage.status === 200);
check('Регистрация: все поля формы', ['name="surname"', 'name="name"', 'name="patronymic"', 'name="login"', 'name="email"', 'name="password"', 'name="password_repeat"', 'name="rules"'].every((s) => registerPage.text.includes(s)));
const loginPage = await guest.get('/login');
check('GET /login → 200', loginPage.status === 200);
check('Вход: поля login/password и демо-подсказка', loginPage.text.includes('name="login"') && loginPage.text.includes('name="password"') && loginPage.text.includes('demo / demo123') && loginPage.text.includes('admin / admin123'));
check('Регистрация/вход: подключены auth.js', registerPage.text.includes('/js/auth.js') && loginPage.text.includes('/js/auth.js'));

// ===========================================================================
// 2. Регистрация
// ===========================================================================
section('2. Регистрация');
const regClient = new Client();

let r = await regClient.post('/api/register', { json: {}, accept: 'json' });
check('Регистрация пустой формы → 422 JSON', r.status === 422 && r.data && r.data.ok === false);
eq('Ошибки пустой регистрации: все обязательные поля', Object.keys(r.data.errors).sort(), ['email', 'login', 'name', 'password', 'password_repeat', 'rules', 'surname'].sort());
check('Ошибка: «Укажите имя»', r.data.errors.name === 'Укажите имя');
check('Ошибка: пароль ≥ 6 символов', /не менее 6/.test(r.data.errors.password));

r = await regClient.post('/api/register', {
  accept: 'json',
  json: { surname: 'Petrov', name: '123', patronymic: 'X', login: 'иван', email: 'bad-email', password: '123', password_repeat: '456', rules: '' }
});
check('Некорректные поля → 422', r.status === 422);
check('Ошибки: фамилия (латиница)', /Фамилия/.test(r.data.errors.surname || ''));
check('Ошибки: имя', /Имя/.test(r.data.errors.name || ''));
check('Ошибки: отчество', /Отчество/.test(r.data.errors.patronymic || ''));
check('Ошибки: логин (кириллица)', /Логин/.test(r.data.errors.login || ''));
check('Ошибки: email', /email/i.test(r.data.errors.email || ''));
check('Ошибки: короткий пароль', /не менее 6/.test(r.data.errors.password || ''));
check('Ошибки: пароли не совпадают', r.data.errors.password_repeat === 'Пароли не совпадают');
check('Ошибки: согласие с правилами', /согласие/.test(r.data.errors.rules || ''));

r = await regClient.post('/api/register', {
  accept: 'json',
  json: { surname: 'Иванов', name: 'Иван', patronymic: 'Иванович', login: 'demo', email: 'demo@hodkonem.ru', password: 'secret1', password_repeat: 'secret1', rules: '1' }
});
check('Занятые логин и email → 422', r.status === 422);
check('Ошибка: логин уже занят', /уже занят/.test(r.data.errors.login || ''));
check('Ошибка: email уже зарегистрирован', /уже зарегистрирован/.test(r.data.errors.email || ''));

r = await regClient.post('/api/register', {
  accept: 'json',
  json: { surname: 'Тестов', name: 'Тест', patronymic: 'Тестович', login: NEW_LOGIN, email: NEW_EMAIL, password: NEW_PASSWORD, password_repeat: NEW_PASSWORD, rules: '1' }
});
check('Успешная регистрация → 200 {ok:true, redirect:"/account"}', r.status === 200 && r.data && r.data.ok === true && r.data.redirect === '/account', JSON.stringify(r.data));
check('Регистрация: в ответе нет password_hash', r.data && r.data.user && !('password_hash' in r.data.user));
const regCookies = r.setCookies.join('\n');
const cookieExpires = /Expires=([^;]+)/i.exec(regCookies);
const cookieDays = cookieExpires ? (new Date(cookieExpires[1]).getTime() - Date.now()) / 86400000 : 0;
check('Cookie сессии: hodkonem.sid, HttpOnly, SameSite=Lax, срок 7 дней', /hodkonem\.sid=/.test(regCookies) && /HttpOnly/i.test(regCookies) && /SameSite=Lax/i.test(regCookies) && cookieDays > 6.9 && cookieDays < 7.1, `days=${cookieDays.toFixed(2)}; ${regCookies.slice(0, 240)}`);

let db = readDb();
let newUser = db.users.find((u) => u.login === NEW_LOGIN);
check('БД: пользователь создан с ролью user', !!newUser && newUser.role === 'user' && newUser.email === NEW_EMAIL && newUser.name === 'Тест' && newUser.surname === 'Тестов');
check('БД: пароль только в bcrypt-хеше (cost 10)', !!newUser && /^\$2[aby]\$10\$/.test(newUser.password_hash) && newUser.password_hash !== NEW_PASSWORD);
check('БД: в db.json нет открытого пароля secret1', !fs.readFileSync(DB_FILE, 'utf8').includes(NEW_PASSWORD));

let account = await regClient.get('/account');
check('После регистрации: GET /account → 200 (автовход)', account.status === 200);
check('ЛК: приветствие и пустой список заказов', stripTags(account.text).includes('Здравствуйте, Тест!') && stripTags(account.text).includes('У вас пока нет заказов'));
check('ЛК: ФИО и email пользователя', stripTags(account.text).includes('Тестов Тест Тестович') && stripTags(account.text).includes(NEW_EMAIL));
check('ЛК: в HTML нет bcrypt-хеша', !account.text.includes('$2a$') && !account.text.includes('$2b$'));
let rr = await regClient.get('/register');
check('Залогиненный пользователь: /register → редирект', rr.status === 302 && rr.location === '/account');
rr = await regClient.get('/login');
check('Залогиненный пользователь: /login → редирект', rr.status === 302 && rr.location === '/account');

// HTML-fallback регистрации
const htmlReg = new Client();
r = await htmlReg.post('/register', { form: { surname: 'Петров', name: 'Пётр', login: 'bad login!', email: 'bad', password: '123', password_repeat: '456' } });
check('HTML fallback регистрации: ошибки → 422 и страница с ошибками', r.status === 422 && r.text.includes('Логин: латиница, цифры или дефис') && r.text.includes('Пароли не совпадают'));
const htmlLogin = `html-${unique}`;
r = await htmlReg.post('/register', { form: { surname: 'Петров', name: 'Пётр', patronymic: '', login: htmlLogin, email: `${htmlLogin}@example.ru`, password: 'secret2', password_repeat: 'secret2', rules: '1' } });
check('HTML fallback регистрации: успех → 302 /account', r.status === 302 && r.location === '/account');
check('HTML fallback: сессия установлена', /hodkonem\.sid=/.test(r.setCookies.join('\n')));
rr = await htmlReg.get('/account');
check('HTML fallback: пользователь авторизован', rr.status === 200 && stripTags(rr.text).includes('Здравствуйте, Пётр!'));

// ===========================================================================
// 3. Вход
// ===========================================================================
section('3. Вход');
const demo = new Client();
r = await demo.post('/api/login', { json: { login: 'demo', password: 'wrong-password' }, accept: 'json' });
check('Неверный пароль → 422, errors.form', r.status === 422 && r.data && r.data.errors && /Неверный логин или пароль/.test(r.data.errors.form || ''));
r = await demo.post('/api/login', { json: {}, accept: 'json' });
check('Пустой вход → 422, errors.login и errors.password', r.status === 422 && r.data.errors.login === 'Введите логин' && r.data.errors.password === 'Введите пароль');
r = await demo.post('/api/login', { json: { login: 'no-such-user', password: 'whatever' }, accept: 'json' });
check('Несуществующий логин → 422, errors.form', r.status === 422 && /Неверный логин или пароль/.test(r.data.errors.form || ''));

r = await demo.post('/api/login', { json: { login: 'DEMO', password: 'demo123', next: '/cart' }, accept: 'json' });
check('Вход demo (логин без учёта регистра) → redirect /cart', r.status === 200 && r.data && r.data.ok === true && r.data.redirect === '/cart', JSON.stringify(r.data));
check('Вход: в ответе нет password_hash', r.data && r.data.user && !('password_hash' in r.data.user));
check('Вход: новая сессия с cookie', /hodkonem\.sid=/.test(r.setCookies.join('\n')));
account = await demo.get('/account');
check('ЛК demo: 200 и ФИО', account.status === 200 && stripTags(account.text).includes('Петров Иван Сергеевич'));
const accountText = stripTags(account.text);
check('ЛК demo: 3 заказа (2, 1, 3) — новые первыми', accountText.indexOf('Заказ № 2') < accountText.indexOf('Заказ № 1') && accountText.indexOf('Заказ № 1') < accountText.indexOf('Заказ № 3'));
check('ЛК demo: состав заказа (товары, количество, сумма)', accountText.includes('Взрывной вечер') === false && accountText.includes('Пряничный город') && accountText.includes('Набор кубиков D6') && accountText.includes('4 270 ₽'));
check('ЛК demo: статусы «Новый», «Подтверждён», «Отменён»', accountText.includes('Новый') && accountText.includes('Подтверждён') && accountText.includes('Отменён'));
check('ЛК demo: причина отмены заказа 3 видна', accountText.includes('Причина отмены') && accountText.includes('Покупатель попросил перенести заказ на другую дату'));
check('ЛК demo: кнопка удаления только у нового заказа (одна)', (account.text.match(/class="js-delete-order"/g) || []).length === 1);
check('ЛК demo: статистика (4? нет — 3 заказа)', /stat-card__value">3</.test(account.text) && /stat-card__value">1</.test(account.text));

// Безопасный next
const safeClient = new Client();
r = await safeClient.post('/api/login', { json: { login: 'demo', password: 'demo123', next: '//evil.example/steal' }, accept: 'json' });
check('next=//evil.example отклонён → "/"', r.status === 200 && r.data.redirect === '/', JSON.stringify(r.data));
const safeClient2 = new Client();
r = await safeClient2.post('/api/login', { json: { login: 'demo', password: 'demo123', next: 'https://evil.example/' }, accept: 'json' });
check('next=https://evil.example отклонён → "/"', r.status === 200 && r.data.redirect === '/');
const admin = new Client();
r = await admin.post('/api/login', { json: { login: 'admin', password: 'admin123', next: '/cart' }, accept: 'json' });
check('Вход admin → всегда /admin/orders (даже с next=/cart)', r.status === 200 && r.data.redirect === '/admin/orders', JSON.stringify(r.data));
rr = await admin.get('/login');
check('Залогиненный admin: /login → /admin/orders', rr.status === 302 && rr.location === '/admin/orders');

// ===========================================================================
// 4. Корзина
// ===========================================================================
section('4. Корзина');
const shopper = new Client();
let cart = await shopper.get('/cart');
check('Пустая корзина: 200 и «В корзине пока пусто»', cart.status === 200 && stripTags(cart.text).includes('В корзине пока пусто'));

r = await shopper.post('/cart/add', { json: { product_id: 2, qty: 2 }, accept: 'json' });
check('POST /cart/add (p2 × 2) → ok, cartCount=2', r.status === 200 && r.data.ok === true && r.data.cartCount === 2, JSON.stringify(r.data));
r = await shopper.post('/cart/add', { json: { product_id: 2, qty: 50 }, accept: 'json' });
check('Добавление сверх остатка ограничивается stock=14', r.status === 200 && r.data.ok === true && r.data.cartCount === 14 && /В наличии только 14 шт/.test(r.data.message || ''), JSON.stringify(r.data));
r = await shopper.post('/cart/add', { json: { product_id: 2, qty: 1 }, accept: 'json' });
check('Повторное добавление сверх лимита → 409, ok:false', r.status === 409 && r.data.ok === false && r.data.cartCount === 14, JSON.stringify(r.data));
r = await shopper.post('/cart/add', { json: { product_id: 6, qty: 1 }, accept: 'json' });
check('Добавление товара с остатком 0 → 409', r.status === 409 && r.data.ok === false);
r = await shopper.post('/cart/add', { json: { product_id: 15, qty: 1 }, accept: 'json' });
check('Добавление неопубликованного товара → 404', r.status === 404 && r.data.ok === false);
r = await shopper.post('/cart/add', { json: { product_id: 999, qty: 1 }, accept: 'json' });
check('Добавление несуществующего товара → 404', r.status === 404 && r.data.ok === false);

cart = await shopper.get('/cart');
check('Корзина: p2 × 14, итог 41 860 ₽', stripTags(cart.text).includes('Корона Севера') === false && stripTags(cart.text).includes('Остров сокровищ: Компас') && stripTags(cart.text).includes('41 860 ₽'));
check('Корзина: максимум 14 шт. и кнопка «+» заблокирована', stripTags(cart.text).includes('Максимум 14 шт.') && /aria-label="Увеличить количество «Остров сокровищ: Компас»"[^>]*disabled/.test(cart.text));

r = await shopper.post('/cart/update', { json: { product_id: 2, action: 'inc' }, accept: 'json' });
check('POST /cart/update inc сверх остатка → 409, ok:false', r.status === 409 && r.data.ok === false && r.data.cartCount === 14, JSON.stringify(r.data));
r = await shopper.post('/cart/update', { json: { product_id: 2, action: 'dec' }, accept: 'json' });
check('POST /cart/update dec → qty 13', r.status === 200 && r.data.ok === true && r.data.cartCount === 13 && r.data.qty === 13, JSON.stringify(r.data));
r = await shopper.post('/cart/update', { json: { product_id: 2, action: 'inc' }, accept: 'json' });
check('POST /cart/update inc → qty 14', r.status === 200 && r.data.ok === true && r.data.qty === 14);
r = await shopper.post('/cart/update', { json: { product_id: 2, action: 'dec' }, accept: 'json' });
r = await shopper.post('/cart/remove', { json: { product_id: 2 }, accept: 'json' });
check('POST /cart/remove → cartCount=0', r.status === 200 && r.data.ok === true && r.data.cartCount === 0);
r = await shopper.post('/cart/remove', { json: { product_id: 2 }, accept: 'json' });
check('Повторное удаление отсутствующей позиции → 404', r.status === 404 && r.data.ok === false);

r = await shopper.post('/cart/add', { json: { product_id: 18, qty: 'abc' }, accept: 'json' });
check('Некорректное qty трактуется как 1', r.status === 200 && r.data.ok === true && r.data.cartCount === 1);
r = await shopper.post('/cart/update', { json: { product_id: 18, action: 'dec' }, accept: 'json' });
check('dec на количестве 1 удаляет позицию', r.status === 200 && r.data.ok === true && r.data.removed === true && r.data.cartCount === 0);
r = await shopper.post('/cart/update', { json: { product_id: 18, action: 'bogus' }, accept: 'json' });
check('Неизвестное действие update → 404 (нет в корзине)', r.status === 404 && r.data.ok === false);

// HTML-fallback добавления + состав корзины
r = await shopper.post('/cart/add', { form: { product_id: 7, qty: 2 } });
check('HTML fallback /cart/add → 302 /cart', r.status === 302 && r.location === '/cart');
r = await shopper.post('/cart/add', { form: { product_id: 17, qty: 1 } });
check('HTML fallback /cart/add (p17) → 302', r.status === 302 && r.location === '/cart');
cart = await shopper.get('/cart');
const cartText = stripTags(cart.text);
check('Корзина: p7 × 2 + p17 × 1, итог 4 270 ₽', cartText.includes('Пряничный город') && cartText.includes('Набор кубиков D6') && cartText.includes('4 270 ₽'));
check('Корзина: счётчик в шапке = 3', /data-cart-count[^>]*>3</.test(cart.text));
check('Корзина гостя: предложение войти вместо формы пароля', stripTags(cart.text).includes('Войдите, чтобы оформить заказ') && !cart.text.includes('data-checkout-form'));

const guestCheckout = await shopper.post('/api/checkout', { json: { password: 'demo123' }, accept: 'json' });
check('Оформление гостем → 401 и redirect на /login?next=%2Fcart', guestCheckout.status === 401 && guestCheckout.data.ok === false && guestCheckout.data.redirect === '/login?next=%2Fcart', JSON.stringify(guestCheckout.data));
check('Гость: корзина не изменилась (3 шт.)', (await shopper.get('/cart')).text.includes('Пряничный город'));

// Вход demo сохраняет корзину гостя
r = await shopper.post('/api/login', { json: { login: 'demo', password: 'demo123', next: '/cart' }, accept: 'json' });
check('Вход demo с next=/cart', r.status === 200 && r.data.redirect === '/cart');
cart = await shopper.get('/cart');
check('Корзина гостя сохранена после входа (p7, p17)', stripTags(cart.text).includes('Пряничный город') && stripTags(cart.text).includes('Набор кубиков D6'));
check('Корзина: форма checkout с паролем и кнопкой «Сформировать заказ»', cart.text.includes('data-checkout-form') && cart.text.includes('name="password"') && stripTags(cart.text).includes('Сформировать заказ'));
check('Корзина: показан бесплатный порог доставки', stripTags(cart.text).includes('До бесплатной доставки по Владимиру осталось'));

// Неверный пароль
const beforeOrders = readDb().orders.length;
const beforeP7 = readDb().products.find((p) => p.id === 7);
r = await shopper.post('/api/checkout', { json: { password: 'wrong' }, accept: 'json' });
check('Checkout с неверным паролем → 422, errors.password', r.status === 422 && r.data.ok === false && /Неверный пароль/.test(r.data.errors.password || ''), JSON.stringify(r.data));
r = await shopper.post('/api/checkout', { json: {}, accept: 'json' });
check('Checkout без пароля → 422, errors.password', r.status === 422 && /Введите пароль/.test(r.data.errors.password || ''));
db = readDb();
check('Неверный пароль: заказ не создан, остатки не изменились', db.orders.length === beforeOrders && db.products.find((p) => p.id === 7).stock === beforeP7.stock && db.products.find((p) => p.id === 7).sold === beforeP7.sold);
check('Неверный пароль: корзина сохранена', stripTags((await shopper.get('/cart')).text).includes('Пряничный город'));

// HTML-fallback неверного пароля
r = await shopper.post('/checkout', { form: { password: 'wrong' } });
check('HTML fallback /checkout с неверным паролем → 422 и ошибка на странице', r.status === 422 && stripTags(r.text).includes('Неверный пароль') && stripTags(r.text).includes('Пряничный город'), `status=${r.status}`);

// Верный пароль
r = await shopper.post('/api/checkout', { json: { password: 'demo123' }, accept: 'json' });
check('Checkout с верным паролем → 200, redirect /account?new=5', r.status === 200 && r.data.ok === true && r.data.redirect === '/account?new=5' && r.data.orderId === 5, JSON.stringify(r.data));
db = readDb();
const order5 = db.orders.find((o) => o.id === 5);
check('БД: заказ № 5 создан (user_id=2, status=new, total=4270)', !!order5 && order5.user_id === 2 && order5.status === 'new' && order5.total === 4270);
check('БД: снимок позиций заказа 5 (name, price, qty, image, model)', !!order5 && order5.items.length === 2 && order5.items[0].product_id === 7 && order5.items[0].name === 'Пряничный город' && order5.items[0].price === 1890 && order5.items[0].qty === 2 && order5.items[0].image === '/images/products/p07.svg' && order5.items[0].model === 'HK-FAM-01' && order5.items[1].product_id === 17 && order5.items[1].qty === 1);
check('БД: остатки списаны (p7: 18→16, p17: 55→54)', db.products.find((p) => p.id === 7).stock === 16 && db.products.find((p) => p.id === 17).stock === 54);
check('БД: счётчик продаж увеличен (p7: 44→46, p17: 53→54)', db.products.find((p) => p.id === 7).sold === 46 && db.products.find((p) => p.id === 17).sold === 54);
check('Заказ 5 в базе ровно один, orders=5', db.orders.filter((o) => o.id === 5).length === 1 && db.orders.length === 5);

// Сразу переходим в ЛК, как это делает браузер после checkout (flash ещё не «съеден»).
account = await shopper.get('/account?new=5');
const freshText = stripTags(account.text);
check('ЛК после заказа: заказ № 5 «Только что оформлен», первый в списке', freshText.includes('Заказ № 5') && freshText.includes('Только что оформлен') && freshText.indexOf('Заказ № 5') < freshText.indexOf('Заказ № 2'));
check('ЛК после заказа: flash «Заказ № 5 успешно оформлен»', freshText.includes('Заказ № 5 успешно оформлен'));
check('ЛК: новый заказ 5 — есть кнопка удаления', (account.text.match(/class="js-delete-order"/g) || []).length === 2);
check('БД: корзина очищена — /cart пуст', stripTags((await shopper.get('/cart')).text).includes('В корзине пока пусто'));

r = await shopper.post('/api/checkout', { json: { password: 'demo123' }, accept: 'json' });
check('Checkout с пустой корзиной → 400, errors.form', r.status === 400 && r.data.ok === false && /Корзина пуста/.test(r.data.errors.form || ''), JSON.stringify(r.data));

// ===========================================================================
// 5. Удаление нового заказа в ЛК
// ===========================================================================
section('5. Личный кабинет: удаление нового заказа');
r = await shopper.post('/account/orders/5/delete', { accept: 'json' });
check('Удаление своего нового заказа № 5 → ok', r.status === 200 && r.data.ok === true && r.data.redirect === '/account', JSON.stringify(r.data));
db = readDb();
check('БД: заказ 5 удалён (orders=4)', db.orders.length === 4 && !db.orders.some((o) => o.id === 5));
check('БД: остатки возвращены (p7=18, p17=55)', db.products.find((p) => p.id === 7).stock === 18 && db.products.find((p) => p.id === 17).stock === 55);
check('БД: sold уменьшен (p7=44, p17=53)', db.products.find((p) => p.id === 7).sold === 44 && db.products.find((p) => p.id === 17).sold === 53);
account = await shopper.get('/account');
check('ЛК: заказа 5 больше нет, снова 3 заказа', !stripTags(account.text).includes('Заказ № 5') && (account.text.match(/class="order-card /g) || []).length === 3);

r = await shopper.post('/account/orders/1/delete', { accept: 'json' });
check('Удаление подтверждённого заказа № 1 → 409', r.status === 409 && r.data.ok === false, JSON.stringify(r.data));
r = await shopper.post('/account/orders/3/delete', { accept: 'json' });
check('Удаление отменённого заказа № 3 → 409', r.status === 409 && r.data.ok === false);
r = await shopper.post('/account/orders/4/delete', { accept: 'json' });
check('Удаление чужого заказа (demo → заказ anna № 4) → 403', r.status === 403 && r.data.ok === false);
r = await shopper.post('/account/orders/999/delete', { accept: 'json' });
check('Удаление несуществующего заказа → 404', r.status === 404 && r.data.ok === false);
db = readDb();
check('БД: запрещённые удаления не изменили заказы (4) и остатки p12=25, p13=30', db.orders.length === 4 && db.products.find((p) => p.id === 12).stock === 25 && db.products.find((p) => p.id === 13).stock === 30);

// anna: новый заказ и его удаление
const anna = new Client();
r = await anna.post('/api/login', { json: { login: 'anna', password: 'anna123' }, accept: 'json' });
check('Вход anna → redirect "/"', r.status === 200 && r.data.redirect === '/');
account = await anna.get('/account');
check('ЛК anna: 1 заказ (№ 4) и ФИО Смирнова Анна Дмитриевна', stripTags(account.text).includes('Смирнова Анна Дмитриевна') && (account.text.match(/class="order-card /g) || []).length === 1 && stripTags(account.text).includes('Заказ № 4'));
r = await anna.post('/cart/add', { json: { product_id: 18, qty: 2 }, accept: 'json' });
r = await anna.post('/api/checkout', { json: { password: 'anna123' }, accept: 'json' });
check('anna оформляет заказ № 6', r.status === 200 && r.data.ok === true && r.data.redirect === '/account?new=6', JSON.stringify(r.data));
r = await shopper.post('/account/orders/6/delete', { accept: 'json' });
check('demo не может удалить заказ anna № 6 → 403', r.status === 403 && r.data.ok === false);
r = await anna.post('/account/orders/6/delete', { accept: 'json' });
check('anna удаляет свой заказ № 6 → ok', r.status === 200 && r.data.ok === true);
db = readDb();
check('БД после удаления заказа 6: orders=4, p18 stock=35, sold=27', db.orders.length === 4 && db.products.find((p) => p.id === 18).stock === 35 && db.products.find((p) => p.id === 18).sold === 27);

// ===========================================================================
// 6. Админ-панель: доступ и заказы
// ===========================================================================
section('6. Админ-панель: доступ и заказы');
rr = await admin.get('/admin');
check('GET /admin (admin) → 302 /admin/orders', rr.status === 302 && rr.location === '/admin/orders');
let ordersPage = await admin.get('/admin/orders');
check('GET /admin/orders (admin) → 200', ordersPage.status === 200);
const adminOrdersText = stripTags(ordersPage.text);
check('Админ-заказы: все 4 заказа', (ordersPage.text.match(/class="admin-order /g) || []).length === 4);
check('Админ-заказы: порядок новые первыми (4, 2, 1, 3)', ['4', '2', '1', '3'].map((n) => adminOrdersText.indexOf(`Заказ № ${n}`)).every((v, i, a) => v !== -1 && (i === 0 || a[i - 1] < v)));
check('Админ-заказы: ФИО заказчиков', adminOrdersText.includes('Смирнова Анна Дмитриевна') && adminOrdersText.includes('Петров Иван Сергеевич'));
check('Админ-заказы: timestamp, количество товаров, сумма', adminOrdersText.includes('15.12.2026, 12:10') && adminOrdersText.includes('Товаров: 3 шт.') && adminOrdersText.includes('3 270 ₽') && adminOrdersText.includes('4 270 ₽'));
check('Админ-заказы: вкладки со счётчиками (4/2/1/1)', (ordersPage.text.match(/admin-tab__count">4</g) || []).length === 1 && (ordersPage.text.match(/admin-tab__count">2</g) || []).length === 1 && (ordersPage.text.match(/admin-tab__count">1</g) || []).length === 2);
check('Админ-заказы: модальное окно отмены и кнопки подтверждения', ordersPage.text.includes('id="cancel-modal"') && ordersPage.text.includes('data-cancel-form') && ordersPage.text.includes('js-admin-confirm'));

let filtered = await admin.get('/admin/orders?status=new');
check('Фильтр new: 2 заказа (4, 2)', (filtered.text.match(/class="admin-order /g) || []).length === 2 && stripTags(filtered.text).includes('Заказ № 4') && stripTags(filtered.text).includes('Заказ № 2') && !filtered.text.includes('id="admin-order-1"'));
filtered = await admin.get('/admin/orders?status=confirmed');
check('Фильтр confirmed: 1 заказ (1)', (filtered.text.match(/class="admin-order /g) || []).length === 1 && filtered.text.includes('id="admin-order-1"'));
filtered = await admin.get('/admin/orders?status=cancelled');
check('Фильтр cancelled: 1 заказ (3) с причиной', (filtered.text.match(/class="admin-order /g) || []).length === 1 && filtered.text.includes('id="admin-order-3"') && stripTags(filtered.text).includes('Покупатель попросил перенести заказ на другую дату'));
filtered = await admin.get('/admin/orders?status=bad');
check('Неизвестный status → все 4 заказа', (filtered.text.match(/class="admin-order /g) || []).length === 4);

rr = await demo.get('/admin/orders');
check('Покупатель: /admin/orders → 403', rr.status === 403 && stripTags(rr.text).includes('Доступ запрещён'));
rr = await demo.get('/admin/products');
check('Покупатель: /admin/products → 403', rr.status === 403);
rr = await guest.get('/admin/orders');
check('Гость: /admin/orders → 302 на /login', rr.status === 302 && rr.location.startsWith('/login?next='));
rr = await guest.get('/admin/products', { accept: 'json' });
check('Гость: /admin/products JSON → 401', rr.status === 401 && rr.data.ok === false);
rr = await demo.post('/admin/orders/4/confirm', { accept: 'json' });
check('Покупатель: подтверждение заказа → 403', rr.status === 403 && rr.data.ok === false);

// Подтверждение
r = await admin.post('/admin/orders/4/confirm', { accept: 'json' });
check('Подтверждение заказа № 4 → ok, status confirmed', r.status === 200 && r.data.ok === true && r.data.status === 'confirmed', JSON.stringify(r.data));
db = readDb();
check('БД: заказ 4 подтверждён', db.orders.find((o) => o.id === 4).status === 'confirmed');
r = await admin.post('/admin/orders/4/confirm', { accept: 'json' });
check('Повторное подтверждение заказа 4 → 409', r.status === 409 && r.data.ok === false);
r = await admin.post('/admin/orders/3/confirm', { accept: 'json' });
check('Подтверждение отменённого заказа 3 → 409', r.status === 409 && r.data.ok === false);
r = await admin.post('/admin/orders/999/confirm', { accept: 'json' });
check('Подтверждение несуществующего заказа → 404', r.status === 404 && r.data.ok === false);

// Отмена: валидация причины
r = await admin.post('/admin/orders/2/cancel', { json: { reason: '' }, accept: 'json' });
check('Отмена без причины → 422 errors.reason', r.status === 422 && r.data.ok === false && /Укажите причину/.test(r.data.errors.reason || ''), JSON.stringify(r.data));
r = await admin.post('/admin/orders/2/cancel', { json: { reason: 'ok' }, accept: 'json' });
check('Причина из 2 символов → 422', r.status === 422 && /минимум 3/.test(r.data.errors.reason || ''));
r = await admin.post('/admin/orders/2/cancel', { json: { reason: 'x'.repeat(301) }, accept: 'json' });
check('Причина из 301 символа → 422', r.status === 422 && /300/.test(r.data.errors.reason || ''));
db = readDb();
check('После невалидной отмены заказ 2 остаётся new, остатки не менялись', db.orders.find((o) => o.id === 2).status === 'new' && db.products.find((p) => p.id === 7).stock === 18);

r = await admin.post('/admin/orders/2/cancel', { json: { reason: 'Нет в наличии у поставщика' }, accept: 'json' });
check('Отмена заказа № 2 с причиной → ok, cancelled', r.status === 200 && r.data.ok === true && r.data.status === 'cancelled' && r.data.reason === 'Нет в наличии у поставщика', JSON.stringify(r.data));
db = readDb();
const order2 = db.orders.find((o) => o.id === 2);
check('БД: заказ 2 cancelled, cancel_reason сохранён', order2.status === 'cancelled' && order2.cancel_reason === 'Нет в наличии у поставщика');
check('БД: отмена вернула остатки (p7: 18→20, p17: 55→56)', db.products.find((p) => p.id === 7).stock === 20 && db.products.find((p) => p.id === 17).stock === 56);
check('БД: отмена уменьшила sold (p7: 44→42, p17: 53→52)', db.products.find((p) => p.id === 7).sold === 42 && db.products.find((p) => p.id === 17).sold === 52);
r = await admin.post('/admin/orders/2/cancel', { json: { reason: 'Повторная отмена' }, accept: 'json' });
check('Повторная отмена заказа 2 → 409', r.status === 409 && r.data.ok === false);
r = await admin.post('/admin/orders/1/cancel', { json: { reason: 'Покупатель передумал' }, accept: 'json' });
check('Отмена подтверждённого заказа № 1 разрешена → ok', r.status === 200 && r.data.ok === true && r.data.status === 'cancelled', JSON.stringify(r.data));
db = readDb();
check('БД: отмена заказа 1 вернула p1 (10→11) и p16 (40→41), sold 36→35 и 61→60', db.orders.find((o) => o.id === 1).status === 'cancelled' && db.products.find((p) => p.id === 1).stock === 11 && db.products.find((p) => p.id === 16).stock === 41 && db.products.find((p) => p.id === 1).sold === 35 && db.products.find((p) => p.id === 16).sold === 60);
r = await admin.post('/admin/orders/999/cancel', { json: { reason: 'Несуществующий заказ' }, accept: 'json' });
check('Отмена несуществующего заказа → 404', r.status === 404 && r.data.ok === false);

// Причина видна пользователю
account = await shopper.get('/account');
const afterCancelText = stripTags(account.text);
check('ЛК demo: причина отмены заказа 2 видна', afterCancelText.includes('Нет в наличии у поставщика') && afterCancelText.includes('Заказ № 2'));
check('ЛК demo: у отменённых заказов нет кнопки удаления', (account.text.match(/class="js-delete-order"/g) || []).length === 0);
ordersPage = await admin.get('/admin/orders?status=cancelled');
check('Админ: после отмен — 3 отменённых заказа', (ordersPage.text.match(/class="admin-order /g) || []).length === 3);
filtered = await admin.get('/admin/orders?status=confirmed');
check('Админ: остался 1 подтверждённый заказ (4)', (filtered.text.match(/class="admin-order /g) || []).length === 1 && filtered.text.includes('id="admin-order-4"'));
filtered = await admin.get('/admin/orders?status=new');
check('Админ: новых заказов нет — пустое состояние', (filtered.text.match(/class="admin-order /g) || []).length === 0 && stripTags(filtered.text).includes('Заказов с таким статусом пока нет'));

// ===========================================================================
// 7. Админ-панель: товары (CRUD)
// ===========================================================================
section('7. Админ-панель: товары (CRUD)');
let productsPage = await admin.get('/admin/products');
check('GET /admin/products → 200, 18 товаров', productsPage.status === 200 && (productsPage.text.match(/data-product-row=/g) || []).length === 18);
check('Товары: скрытый «Тайный голос» и «Нет в наличии» у p6/p11', stripTags(productsPage.text).includes('Тайный голос') && stripTags(productsPage.text).includes('Нет в наличии') && stripTags(productsPage.text).includes('Скрыт'));
check('Товары: сводка (18 / 17 / 15 / 1)', productsPage.text.includes('Всего товаров: <strong>18</strong>') && productsPage.text.includes('Опубликовано: <strong>17</strong>') && productsPage.text.includes('В наличии: <strong>15</strong>') && productsPage.text.includes('Скрыто: <strong>1</strong>'));

let formPage = await admin.get('/admin/products/new');
check('GET /admin/products/new → 200, форма с полями', formPage.status === 200 && ['name="name"', 'name="category_id"', 'name="price"', 'name="stock"', 'name="country"', 'name="year"', 'name="model"', 'name="description"', 'name="image"', 'name="is_published"'].every((s) => formPage.text.includes(s)));
let editPage = await admin.get('/admin/products/1/edit');
check('GET /admin/products/1/edit → 200, значения подставлены', editPage.status === 200 && editPage.text.includes('value="Корона Севера"') && editPage.text.includes('value="3990"') && editPage.text.includes('value="HK-STR-01"'));
rr = await admin.get('/admin/products/999/edit');
check('GET /admin/products/999/edit → 404', rr.status === 404);

r = await admin.post('/admin/products', { json: {}, accept: 'json' });
check('Создание пустого товара → 422', r.status === 422 && r.data.ok === false);
check('Ошибки товара: name, category_id, price, stock, country, year, model', ['name', 'category_id', 'price', 'stock', 'country', 'year', 'model'].every((k) => r.data.errors[k]));
r = await admin.post('/admin/products', {
  accept: 'json',
  json: { name: 'Я', category_id: 999, price: 'abc', stock: -1, country: 'X', year: 1800, model: '!', image: 'http://evil.example/x.png', description: 'x'.repeat(2001) }
});
check('Некорректные данные товара → 422', r.status === 422);
check('Ошибки: название, категория, цена, остаток, страна, год, модель, описание, изображение', ['name', 'category_id', 'price', 'stock', 'country', 'year', 'model', 'description', 'image'].every((k) => !!r.data.errors[k]), JSON.stringify(Object.keys(r.data.errors)));

const testProductPayload = { name: 'Тестовая игра', category_id: 3, price: 2500, stock: 5, country: 'Россия', year: 2026, model: 'HK-TEST-01', description: 'Тестовое описание для проверки CRUD.', image: '', is_published: '1' };
r = await admin.post('/admin/products', { json: testProductPayload, accept: 'json' });
check('Создание товара → ok, id=19', r.status === 200 && r.data.ok === true && r.data.product && r.data.product.id === 19, JSON.stringify(r.data && r.data.errors));
db = readDb();
let p19 = db.products.find((p) => p.id === 19);
check('БД: товар 19 создан, published=true, sold=0, обложка по умолчанию p12.svg', !!p19 && p19.published === true && p19.sold === 0 && p19.image === '/images/products/p12.svg' && p19.price === 2500 && p19.stock === 5 && p19.category_id === 3);

let cat = await guest.get('/catalog');
check('Каталог: новый товар появился (16 товаров, первым по новизне)', catalogIds(cat.text).length === 16 && catalogIds(cat.text)[0] === 19);
const p19page = await guest.get('/product/19');
check('GET /product/19 → 200, название и описание', p19page.status === 200 && stripTags(p19page.text).includes('Тестовая игра') && stripTags(p19page.text).includes('Тестовое описание для проверки CRUD.'));

r = await admin.post('/admin/products/19', {
  accept: 'json',
  json: { name: 'Тестовая игра 2', category_id: 2, price: 2700, stock: 7, country: 'Россия', year: 2026, model: 'HK-TEST-02', description: 'Обновлённое описание.', image: '/images/products/p09.svg', is_published: '1' }
});
check('Редактирование товара 19 → ok', r.status === 200 && r.data.ok === true, JSON.stringify(r.data));
db = readDb();
p19 = db.products.find((p) => p.id === 19);
check('БД: поля товара 19 обновлены, sold и created_at сохранены', p19.name === 'Тестовая игра 2' && p19.category_id === 2 && p19.price === 2700 && p19.stock === 7 && p19.model === 'HK-TEST-02' && p19.image === '/images/products/p09.svg' && p19.sold === 0 && p19.created_at === r.data.product.created_at);
check('Каталог: обновлённое имя и категория «Семейные игры»', stripTags((await guest.get('/catalog?category=family')).text).includes('Тестовая игра 2'));

r = await admin.post('/admin/products/19/toggle', { accept: 'json' });
check('Снятие с публикации → published=false', r.status === 200 && r.data.ok === true && r.data.published === false);
check('Скрытый товар исчез из каталога', !catalogIds((await guest.get('/catalog')).text).includes(19));
check('Страница скрытого товара → 404', (await guest.get('/product/19')).status === 404);
check('В админ-таблице товар остался', (await admin.get('/admin/products')).text.includes('data-product-row="19"'));
r = await admin.post('/admin/products/19/toggle', { accept: 'json' });
check('Повторная публикация → published=true, товар снова в каталоге', r.status === 200 && r.data.published === true && catalogIds((await guest.get('/catalog')).text).includes(19));

// HTML-форма: снятие чекбокса (скрытое 0) и возврат публикации
r = await admin.post('/admin/products/19', { form: { name: 'Тестовая игра 2', category_id: '2', price: '2700', stock: '7', country: 'Россия', year: '2026', model: 'HK-TEST-02', description: 'Обновлённое описание.', image: '/images/products/p09.svg', is_published: '0' } });
check('HTML-форма: снятый чекбокс → 302, товар скрыт', r.status === 302 && r.location === '/admin/products' && readDb().products.find((p) => p.id === 19).published === false, `status=${r.status}`);
r = await admin.post('/admin/products/19', { form: [['name', 'Тестовая игра 2'], ['category_id', '2'], ['price', '2700'], ['stock', '7'], ['country', 'Россия'], ['year', '2026'], ['model', 'HK-TEST-02'], ['description', 'Обновлённое описание.'], ['image', '/images/products/p09.svg'], ['is_published', '0'], ['is_published', '1']] });
check('HTML-форма: отмеченный чекбокс (0+1) → товар опубликован', r.status === 302 && readDb().products.find((p) => p.id === 19).published === true, `status=${r.status}`);
r = await admin.post('/admin/products/19', { form: { name: 'Я', category_id: '2', price: '-5', stock: '7', country: 'Россия', year: '2026', model: 'HK-TEST-02' } });
check('HTML-форма с ошибками → 422, ошибки и введённое значение на странице', r.status === 422 && r.text.includes('Название должно содержать от 2 до 120 символов') && r.text.includes('value="Я"') && r.text.includes('Цена должна быть больше нуля'));

// HTML-создание и удаление товара
const htmlProductName = `HTML-товар-${unique}`;
r = await admin.post('/admin/products', { form: { name: htmlProductName, category_id: '4', price: '350', stock: '3', country: 'Россия', year: '2026', model: `HK-HTML-${unique}`.slice(0, 30), description: 'Товар, созданный через обычную форму.', image: '', is_published: '1' } });
check('HTML-форма создания товара → 302 /admin/products', r.status === 302 && r.location === '/admin/products', `status=${r.status}`);
db = readDb();
const htmlProduct = db.products.find((p) => p.name === htmlProductName);
check('БД: HTML-товар создан (id=20) с обложкой категории p16.svg', !!htmlProduct && htmlProduct.id === 20 && htmlProduct.image === '/images/products/p16.svg');
r = await admin.post('/admin/products/20/delete', { accept: 'json' });
check('Удаление товара 20 → ok', r.status === 200 && r.data.ok === true);
check('БД: товар 20 удалён', !readDb().products.some((p) => p.id === 20));

// Экранирование (XSS)
r = await admin.post('/admin/products', { json: { name: '<b>Злой</b> товар', category_id: 4, price: 100, stock: 1, country: 'Россия', year: 2026, model: 'HK-XSS-01', description: '<script>window.__xss=1</script>', image: '', is_published: '1' }, accept: 'json' });
check('Создание товара с HTML в названии (id=21) → ok', r.status === 200 && r.data.ok === true && r.data.product.id === 21);
const xssCatalog = await guest.get('/catalog');
check('Экранирование: <b> и <script> в каталоге экранированы', xssCatalog.text.includes('&lt;b&gt;Злой&lt;/b&gt; товар') && !xssCatalog.text.includes('<b>Злой</b>') && !xssCatalog.text.includes('<script>window.__xss=1</script>'));
r = await admin.post('/admin/products/21/delete', { accept: 'json' });
check('Удаление XSS-товара 21 → ok', r.status === 200 && r.data.ok === true);

r = await admin.post('/admin/products/19/delete', { accept: 'json' });
check('Удаление тестового товара 19 → ok', r.status === 200 && r.data.ok === true);
check('Каталог снова 15 товаров', catalogIds((await guest.get('/catalog')).text).length === 15);
r = await admin.post('/admin/products/999/delete', { accept: 'json' });
check('Удаление несуществующего товара → 404', r.status === 404 && r.data.ok === false);
r = await admin.post('/admin/products/999', { json: { name: 'Тест', category_id: 1, price: 100, stock: 1, country: 'Россия', year: 2026, model: 'HK-1' }, accept: 'json' });
check('Редактирование несуществующего товара → 404', r.status === 404 && r.data.ok === false);

// ===========================================================================
// 8. Админ-панель: категории
// ===========================================================================
section('8. Админ-панель: категории');
let catsPage = await admin.get('/admin/categories');
check('GET /admin/categories → 200, 4 категории', catsPage.status === 200 && (catsPage.text.match(/data-category-row=/g) || []).length === 4);
const catsText = stripTags(catsPage.text);
check('Категории: счётчики товаров (6/5/4/3 всего; 5/4/3/3 в наличии)', catsPage.text.includes('Стратегии') && catsPage.text.includes('Семейные игры') && catsPage.text.includes('Пати-игры') && catsPage.text.includes('Аксессуары') && catsText.includes('6 товаров') && catsText.includes('5 в наличии'));
check('Категории: кнопка удаления «Стратегии» заблокирована', /data-category-row="1"[\s\S]*?<button type="submit" class="btn btn--danger-outline btn--sm" disabled/.test(catsPage.text));

r = await admin.post('/admin/categories', { json: {}, accept: 'json' });
check('Создание категории без названия → 422 errors.name', r.status === 422 && /Укажите название/.test(r.data.errors.name || ''));
r = await admin.post('/admin/categories', { json: { name: 'Стратегии' }, accept: 'json' });
check('Дубликат названия категории → 422', r.status === 422 && /уже существует/.test(r.data.errors.name || ''));

r = await admin.post('/admin/categories', { json: { name: 'Логические игры', slug: '', description: 'Задачки и головоломки для всей семьи.' }, accept: 'json' });
check('Создание категории с автослагом → ok, slug=logicheskie-igry', r.status === 200 && r.data.ok === true && r.data.category && r.data.category.slug === 'logicheskie-igry' && r.data.category.id === 5, JSON.stringify(r.data));
r = await admin.post('/admin/categories', { json: { name: 'Логические игры' }, accept: 'json' });
check('Дубликат новой категории → 422', r.status === 422 && /уже существует/.test(r.data.errors.name || ''));
r = await admin.post('/admin/categories', { json: { name: 'Тестовая категория', slug: 'test-cat', description: 'Для проверки удаления.' }, accept: 'json' });
check('Создание категории с явным slug → ok, id=6', r.status === 200 && r.data.ok === true && r.data.category.id === 6 && r.data.category.slug === 'test-cat');
r = await admin.post('/admin/categories', { json: { name: 'Ещё одна', slug: 'test-cat' }, accept: 'json' });
check('Дубликат slug → 422 errors.slug', r.status === 422 && /уже используется/.test(r.data.errors.slug || ''));
r = await admin.post('/admin/categories', { json: { name: 'Плохой slug', slug: 'Тест Кат!' }, accept: 'json' });
check('Некорректный slug → 422 errors.slug', r.status === 422 && /Slug/.test(r.data.errors.slug || ''));
check('Новая категория видна в фильтре каталога', stripTags((await guest.get('/catalog')).text).includes('Логические игры') && (await guest.get('/catalog')).text.includes('category=logicheskie-igry'));
check('Новая категория видна на главной', stripTags((await guest.get('/')).text).includes('Логические игры'));

r = await admin.post('/admin/categories/1/delete', { accept: 'json' });
check('Удаление категории с товарами → 409 и понятное сообщение', r.status === 409 && r.data.ok === false && /Нельзя удалить категорию/.test(r.data.error || '') && r.data.products_count === 6, JSON.stringify(r.data));
r = await admin.post('/admin/categories/5/delete', { accept: 'json' });
check('Удаление пустой категории 5 → ok', r.status === 200 && r.data.ok === true);
r = await admin.post('/admin/categories/6/delete', { accept: 'json' });
check('Удаление пустой категории 6 → ok', r.status === 200 && r.data.ok === true);
r = await admin.post('/admin/categories/999/delete', { accept: 'json' });
check('Удаление несуществующей категории → 404', r.status === 404 && r.data.ok === false);
db = readDb();
check('БД: после тестов снова 4 категории', db.categories.length === 4 && !db.categories.some((c) => c.id === 5 || c.id === 6));

// HTML-fallback категорий
r = await admin.post('/admin/categories', { form: { name: 'HTML категория', slug: '', description: 'Проверка формы без JS.' } });
check('HTML-форма: создание категории → 302 /admin/categories', r.status === 302 && r.location === '/admin/categories', `status=${r.status}`);
db = readDb();
const htmlCat = db.categories.find((c) => c.name === 'HTML категория');
check('БД: HTML-категория создана со slug html-kategoriya', !!htmlCat && htmlCat.slug === 'html-kategoriya');
r = await admin.post('/admin/categories', { form: { name: '', slug: 'bad slug', description: '' } });
check('HTML-форма категории с ошибками → 422 и ошибки на странице', r.status === 422 && r.text.includes('Укажите название категории') && r.text.includes('Slug: латиница'));
r = await admin.post(`/admin/categories/${htmlCat.id}/delete`, { form: {} });
check('HTML-форма: удаление пустой HTML-категории → 302', r.status === 302 && r.location === '/admin/categories' && !readDb().categories.some((c) => c.id === htmlCat.id));

// ===========================================================================
// 9. Контакты и обратная связь
// ===========================================================================
section('9. Контакты и обратная связь');
const contactClient = new Client();
r = await contactClient.post('/api/contact', { json: {}, accept: 'json' });
check('Пустая форма контактов → 422, errors name/email/message', r.status === 422 && ['name', 'email', 'message'].every((k) => r.data.errors[k]));
r = await contactClient.post('/api/contact', { json: { name: 'И', email: 'bad', message: 'abc' }, accept: 'json' });
check('Некорректные контакты → 422 (имя, email, короткое сообщение)', r.status === 422 && ['name', 'email', 'message'].every((k) => r.data.errors[k]));

const beforeMessages = readDb().messages.length;
const contactPayload = { name: 'Иван Тестов', email: 'ivan@example.ru', message: 'Помогите подобрать игру для компании из шести человек.' };
r = await contactClient.post('/api/contact', { json: contactPayload, accept: 'json' });
check('Валидное сообщение → 200 {ok:true}', r.status === 200 && r.data.ok === true && r.data.id === beforeMessages + 1, JSON.stringify(r.data));
db = readDb();
const savedMessage = db.messages[db.messages.length - 1];
check('БД: сообщение сохранено (name, email, message, created_at)', db.messages.length === beforeMessages + 1 && savedMessage.name === contactPayload.name && savedMessage.email === contactPayload.email && savedMessage.message === contactPayload.message && !Number.isNaN(Date.parse(savedMessage.created_at)));

r = await contactClient.post('/contacts', { form: { name: 'Пётр', email: 'bad', message: 'Ок' } });
check('HTML fallback контактов с ошибками → 422 и ошибки на странице', r.status === 422 && r.text.includes('Проверьте email') && r.text.includes('Сообщение слишком короткое'));
r = await contactClient.post('/contacts', { form: { name: 'Пётр Иванов', email: 'petr@example.ru', message: 'Хочу заказать игру в подарок — перезвоните, пожалуйста.' } });
check('HTML fallback контактов: успех → 302 /contacts?sent=1', r.status === 302 && r.location === '/contacts?sent=1');
const sentPage = await contactClient.get('/contacts?sent=1');
check('Страница контактов после отправки: flash об успехе', stripTags(sentPage.text).includes('Спасибо! Сообщение отправлено'));
check('БД: второе сообщение сохранено', readDb().messages.length === beforeMessages + 2);

// ===========================================================================
// 10. Выход, безопасность, служебные ответы
// ===========================================================================
section('10. Выход, безопасность, служебные ответы');
r = await shopper.post('/cart/add', { json: { product_id: 18, qty: 1 }, accept: 'json' });
check('Перед выходом: товар добавлен в корзину demo', r.status === 200 && r.data.cartCount === 1);
r = await shopper.post('/logout', { accept: 'json' });
check('POST /logout → ok, redirect "/"', r.status === 200 && r.data.ok === true && r.data.redirect === '/');
rr = await shopper.get('/account');
check('После выхода: /account → 302 на /login', rr.status === 302 && rr.location.startsWith('/login'));
cart = await shopper.get('/cart');
check('После выхода: корзина сохранена (p18)', stripTags(cart.text).includes('Подарочный мешочек') && !stripTags(cart.text).includes('Сформировать заказ'));

const htmlLogout = new Client();
await htmlLogout.post('/api/login', { json: { login: 'anna', password: 'anna123' }, accept: 'json' });
r = await htmlLogout.post('/logout', { form: {} });
check('HTML logout → 302 "/"', r.status === 302 && r.location === '/');
rr = await htmlLogout.get('/account');
check('После HTML logout: /account → 302', rr.status === 302);

rr = await guest.get('/account');
check('Гость: /account → 302 /login?next=%2Faccount', rr.status === 302 && rr.location === '/login?next=%2Faccount');
rr = await guest.get('/account', { accept: 'json' });
check('Гость: /account JSON → 401', rr.status === 401 && rr.data.ok === false);
rr = await guest.get('/api/nope', { accept: 'json' });
check('Неизвестный /api/* → 404 JSON', rr.status === 404 && rr.data && rr.data.ok === false);
rr = await guest.post('/api/login', { rawBody: '{bad json', headers: { 'Content-Type': 'application/json' }, accept: 'json' });
check('Некорректный JSON → 400 JSON (без падения)', rr.status === 400 && rr.data && rr.data.ok === false, `status=${rr.status}, body=${rr.text.slice(0, 120)}`);

db = readDb();
check('БД: все пароли только bcrypt (нет открытых)', db.users.every((u) => /^\$2[aby]\$10\$/.test(u.password_hash)));
check('БД: счётчики не меньше max ID', ['users', 'categories', 'products', 'orders', 'messages'].every((k) => db.counters[k] >= Math.max(0, ...db[k].map((x) => x.id))));
check('БД: нет временных .tmp файлов', !fs.readdirSync(path.dirname(DB_FILE)).some((f) => f.endsWith('.tmp')));

// Итоги
console.log('\n============================================================');
console.log(`Пройдено проверок: ${passed}; провалено: ${failures.length}`);
if (failures.length) {
  console.log('Проваленные проверки:');
  for (const f of failures) console.log(` - ${f.name}${f.detail ? ': ' + f.detail : ''}`);
  process.exitCode = 1;
} else {
  console.log('Все проверки пройдены.');
}
