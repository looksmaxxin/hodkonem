'use strict';

/**
 * Серверная валидация форм. Каждая функция возвращает:
 *   errors — объект {поле: сообщение}, пустой, если ошибок нет;
 *   values — «сырые» значения для повторного показа формы;
 *   data   — нормализованные данные для сохранения.
 * Клиентский JS дублирует часть правил для мгновенной подсказки,
 * но окончательное решение всегда принимает сервер.
 */

const {
  EMAIL_RE,
  normalizeSpaces,
  intOrNull,
  toBooleanFlag,
  slugify,
  uniqueSlug,
  isEmail
} = require('./helpers');

// Кириллица, пробел и тире: «Анна-Мария», «Пётр», «Иван Сергеевич».
const CYRILLIC_NAME_RE = /^[А-Яа-яЁё]+(?:[ -][А-Яа-яЁё]+)*$/;
const LOGIN_RE = /^[A-Za-z0-9-]{3,20}$/;
const MODEL_RE = /^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9 -]{1,29}$/;
const IMAGE_RE = /^\/images\/[A-Za-z0-9_\-./]+$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Регистрация покупателя.
 * Проверяет обязательные поля, формат кириллических имён, уникальность логина и email,
 * длину пароля, совпадение повторов и согласие с правилами.
 */
function validateRegistration(body, db) {
  const src = body || {};
  const values = {
    surname: normalizeSpaces(src.surname),
    name: normalizeSpaces(src.name),
    patronymic: normalizeSpaces(src.patronymic),
    login: String(src.login == null ? '' : src.login).trim(),
    email: String(src.email == null ? '' : src.email).trim(),
    rules: toBooleanFlag(src.rules) === true
  };
  const password = typeof src.password === 'string' ? src.password : '';
  const passwordRepeat = typeof src.password_repeat === 'string' ? src.password_repeat : '';
  const errors = {};

  // --- Фамилия ---
  if (!values.surname) {
    errors.surname = 'Укажите фамилию';
  } else if (values.surname.length < 2 || values.surname.length > 50 || !CYRILLIC_NAME_RE.test(values.surname)) {
    errors.surname = 'Фамилия: только кириллица, пробел или тире (от 2 до 50 символов)';
  }

  // --- Имя ---
  if (!values.name) {
    errors.name = 'Укажите имя';
  } else if (values.name.length < 2 || values.name.length > 50 || !CYRILLIC_NAME_RE.test(values.name)) {
    errors.name = 'Имя: только кириллица, пробел или тире (от 2 до 50 символов)';
  }

  // --- Отчество (необязательно) ---
  if (values.patronymic) {
    if (values.patronymic.length > 50 || !CYRILLIC_NAME_RE.test(values.patronymic)) {
      errors.patronymic = 'Отчество: только кириллица, пробел или тире (до 50 символов)';
    }
  }

  // --- Логин ---
  if (!values.login) {
    errors.login = 'Укажите логин';
  } else if (!LOGIN_RE.test(values.login)) {
    errors.login = 'Логин: латиница, цифры или дефис, от 3 до 20 символов';
  } else {
    const loginTaken = db.users.some(
      (user) => String(user.login).toLowerCase() === values.login.toLowerCase()
    );
    if (loginTaken) errors.login = 'Такой логин уже занят — придумайте другой';
  }

  // --- Email ---
  if (!values.email) {
    errors.email = 'Укажите email';
  } else if (!isEmail(values.email)) {
    errors.email = 'Проверьте email — например, name@example.ru';
  } else {
    const emailTaken = db.users.some(
      (user) => String(user.email).toLowerCase() === values.email.toLowerCase()
    );
    if (emailTaken) errors.email = 'Этот email уже зарегистрирован';
  }

  // --- Пароль ---
  if (!password) {
    errors.password = 'Придумайте пароль — не менее 6 символов';
  } else if (password.length < 6) {
    errors.password = 'Пароль должен содержать не менее 6 символов';
  } else if (password.length > 72) {
    errors.password = 'Пароль слишком длинный — максимум 72 символа';
  }

  // --- Повтор пароля ---
  if (!passwordRepeat) {
    errors.password_repeat = 'Повторите пароль';
  } else if (password && passwordRepeat !== password) {
    errors.password_repeat = 'Пароли не совпадают';
  }

  // --- Согласие с правилами ---
  if (!values.rules) {
    errors.rules = 'Нужно согласие на обработку персональных данных';
  }

  const data = {
    surname: values.surname,
    name: values.name,
    patronymic: values.patronymic,
    login: values.login,
    email: values.email.toLowerCase(),
    password
  };

  return { errors, values, data };
}

/**
 * Вход: проверяет только заполненность полей.
 * Подлинность логина и пароля сверяет маршрут (bcrypt.compare).
 */
function validateLogin(body) {
  const src = body || {};
  const values = {
    login: String(src.login == null ? '' : src.login).trim(),
    password: typeof src.password === 'string' ? src.password : ''
  };
  const errors = {};
  if (!values.login) errors.login = 'Введите логин';
  if (!values.password) errors.password = 'Введите пароль';
  return { errors, values, data: values };
}

/** Форма обратной связи: имя, email, сообщение. */
function validateContact(body) {
  const src = body || {};
  const values = {
    name: normalizeSpaces(src.name),
    email: String(src.email == null ? '' : src.email).trim(),
    message: String(src.message == null ? '' : src.message).trim()
  };
  const errors = {};

  if (!values.name) {
    errors.name = 'Как к вам обращаться? Укажите имя';
  } else if (values.name.length < 2 || values.name.length > 60) {
    errors.name = 'Имя должно содержать от 2 до 60 символов';
  }

  if (!values.email) {
    errors.email = 'Укажите email для ответа';
  } else if (!isEmail(values.email)) {
    errors.email = 'Проверьте email — например, name@example.ru';
  }

  if (!values.message) {
    errors.message = 'Напишите сообщение';
  } else if (values.message.length < 5) {
    errors.message = 'Сообщение слишком короткое — расскажите чуть подробнее (минимум 5 символов)';
  } else if (values.message.length > 1000) {
    errors.message = 'Сообщение слишком длинное — максимум 1000 символов';
  }

  return { errors, values, data: values };
}

/**
 * Товар (создание и редактирование).
 * @param {object} body - поля формы
 * @param {object} db - база (для проверки категории)
 * @param {object|null} existing - редактируемый товар (для значения is_published по умолчанию)
 */
function validateProduct(body, db, existing = null) {
  const src = body || {};
  const maxYear = new Date().getFullYear() + 1;
  const raw = {
    name: normalizeSpaces(src.name),
    category_id: src.category_id == null ? '' : String(src.category_id).trim(),
    price: src.price == null ? '' : String(src.price).trim(),
    stock: src.stock == null ? '' : String(src.stock).trim(),
    country: normalizeSpaces(src.country),
    year: src.year == null ? '' : String(src.year).trim(),
    model: normalizeSpaces(src.model),
    description: String(src.description == null ? '' : src.description).trim(),
    image: String(src.image == null ? '' : src.image).trim()
  };

  const flag = toBooleanFlag(src.is_published);
  const isPublished =
    flag === undefined ? (existing ? existing.published !== false : true) : flag;

  const values = { ...raw, is_published: isPublished };
  const errors = {};

  // --- Название ---
  if (!raw.name) {
    errors.name = 'Укажите название товара';
  } else if (raw.name.length < 2 || raw.name.length > 120) {
    errors.name = 'Название должно содержать от 2 до 120 символов';
  }

  // --- Категория ---
  const categoryId = intOrNull(raw.category_id);
  let category = null;
  if (raw.category_id === '') {
    errors.category_id = 'Выберите категорию';
  } else if (categoryId === null) {
    errors.category_id = 'Некорректная категория';
  } else {
    category = db.categories.find((c) => c.id === categoryId) || null;
    if (!category) errors.category_id = 'Выбранной категории не существует';
  }

  // --- Цена ---
  const price = intOrNull(raw.price);
  if (raw.price === '') {
    errors.price = 'Укажите цену';
  } else if (price === null) {
    errors.price = 'Цена должна быть целым числом рублей';
  } else if (price < 1) {
    errors.price = 'Цена должна быть больше нуля';
  } else if (price > 1000000) {
    errors.price = 'Слишком большая цена — максимум 1 000 000 ₽';
  }

  // --- Остаток ---
  const stock = intOrNull(raw.stock);
  if (raw.stock === '') {
    errors.stock = 'Укажите остаток на складе';
  } else if (stock === null) {
    errors.stock = 'Остаток должен быть целым числом';
  } else if (stock < 0) {
    errors.stock = 'Остаток не может быть отрицательным';
  } else if (stock > 100000) {
    errors.stock = 'Слишком большой остаток — максимум 100 000 шт.';
  }

  // --- Страна ---
  if (!raw.country) {
    errors.country = 'Укажите страну-производителя';
  } else if (raw.country.length < 2 || raw.country.length > 50) {
    errors.country = 'Страна: от 2 до 50 символов';
  }

  // --- Год выпуска ---
  const year = intOrNull(raw.year);
  if (raw.year === '') {
    errors.year = 'Укажите год выпуска';
  } else if (year === null) {
    errors.year = 'Год должен быть числом';
  } else if (year < 1900 || year > maxYear) {
    errors.year = `Год выпуска: от 1900 до ${maxYear}`;
  }

  // --- Артикул (модель) ---
  if (!raw.model) {
    errors.model = 'Укажите артикул (модель), например HK-STR-07';
  } else if (!MODEL_RE.test(raw.model)) {
    errors.model = 'Артикул: от 2 до 30 символов — буквы, цифры, дефис или пробел';
  }

  // --- Описание ---
  if (raw.description.length > 2000) {
    errors.description = 'Описание слишком длинное — максимум 2000 символов';
  }

  // --- Изображение ---
  if (raw.image) {
    if (raw.image.length > 200 || raw.image.includes('..') || !IMAGE_RE.test(raw.image)) {
      errors.image = 'Путь к изображению: /images/... — латиница, цифры, дефис, точка и слэш';
    }
  }

  const data = {
    name: raw.name,
    category_id: categoryId,
    price,
    stock,
    country: raw.country,
    year,
    model: raw.model,
    description: raw.description,
    image: raw.image,
    is_published: flag === undefined ? undefined : flag,
    category_slug: category ? category.slug : undefined
  };

  return { errors, values, data };
}

/** Новая категория: название, необязательный slug (генерируется из названия) и описание. */
function validateCategory(body, db) {
  const src = body || {};
  const name = normalizeSpaces(src.name);
  const rawSlug = String(src.slug == null ? '' : src.slug).trim().toLowerCase();
  const description = normalizeSpaces(src.description);
  const errors = {};

  if (!name) {
    errors.name = 'Укажите название категории';
  } else if (name.length < 2 || name.length > 50) {
    errors.name = 'Название категории: от 2 до 50 символов';
  } else if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    errors.name = 'Категория с таким названием уже существует';
  }

  const existingSlugs = db.categories.map((c) => c.slug);
  let slug = rawSlug;
  if (rawSlug) {
    if (rawSlug.length < 2 || rawSlug.length > 40 || !SLUG_RE.test(rawSlug)) {
      errors.slug = 'Slug: латиница, цифры и дефис (от 2 до 40 символов, без пробелов)';
    } else if (existingSlugs.includes(rawSlug)) {
      errors.slug = 'Такой slug уже используется — выберите другой';
    }
  } else if (name) {
    // Автоматическая транслитерация: «Логические игры» -> logicheskie-igry.
    slug = uniqueSlug(slugify(name) || 'category', existingSlugs);
  }

  if (description.length > 200) {
    errors.description = 'Описание категории слишком длинное — максимум 200 символов';
  }

  return {
    errors,
    values: { name, slug: rawSlug, description },
    data: { name, slug, description }
  };
}

/** Причина отмены заказа: от 3 до 300 символов. */
function validateCancelReason(value) {
  const reason = normalizeSpaces(value);
  if (!reason) return { error: 'Укажите причину отмены заказа', reason };
  if (reason.length < 3) return { error: 'Причина отмены слишком короткая — минимум 3 символа', reason };
  if (reason.length > 300) return { error: 'Причина отмены не должна превышать 300 символов', reason };
  return { error: null, reason };
}

module.exports = {
  CYRILLIC_NAME_RE,
  LOGIN_RE,
  validateRegistration,
  validateLogin,
  validateContact,
  validateProduct,
  validateCategory,
  validateCancelReason
};
