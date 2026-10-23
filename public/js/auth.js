/*!
 * «Ход конём» — регистрация и вход без перезагрузки страницы.
 * Формы отправляются на /api/register и /api/login (fetch, JSON).
 * Серверная валидация остаётся главной; здесь — быстрые подсказки до отправки.
 */
(function () {
  'use strict';

  var form = document.querySelector('[data-auth-form]');
  if (!form) return;

  var type = form.getAttribute('data-auth-form'); // 'register' | 'login'
  var api = form.getAttribute('data-api');
  var panel = form.closest('.auth-form-panel') || document;
  var formErrorBox = panel.querySelector('[data-form-error]');
  var submitButton = form.querySelector('[data-submit-button]');
  var submitText = form.querySelector('[data-submit-text]');
  var originalText = submitText ? submitText.textContent : '';

  var NAME_RE = /^[А-Яа-яЁё]+(?:[ -][А-Яа-яЁё]+)*$/;
  var LOGIN_RE = /^[A-Za-z0-9-]{3,20}$/;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-zА-Яа-яЁё]{2,}$/;

  function field(name) {
    return form.elements[name] || form.querySelector('[name="' + name + '"]');
  }

  function value(name) {
    var el = field(name);
    return el ? String(el.value == null ? '' : el.value) : '';
  }

  function collapseSpaces(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function errorElement(name) {
    return form.querySelector('[data-error-for="' + name + '"]');
  }

  /** Убирает все сообщения об ошибках и красные рамки. */
  function clearErrors() {
    Array.prototype.forEach.call(form.querySelectorAll('[data-error-for]'), function (el) {
      el.textContent = '';
    });
    Array.prototype.forEach.call(form.querySelectorAll('.has-error'), function (el) {
      el.classList.remove('has-error');
    });
    Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (el) {
      el.removeAttribute('aria-invalid');
    });
    if (formErrorBox) {
      formErrorBox.hidden = true;
      var span = formErrorBox.querySelector('span');
      if (span) span.textContent = '';
    }
  }

  function showFormError(message) {
    if (!formErrorBox) return;
    var span = formErrorBox.querySelector('span');
    if (span) span.textContent = message;
    formErrorBox.hidden = false;
  }

  /** Показывает ошибки по полям: { поле: 'сообщение' } или { form: '...' }. */
  function showErrors(errors) {
    Object.keys(errors).forEach(function (name) {
      var message = errors[name];
      if (!message) return;
      if (name === 'form') {
        showFormError(message);
        return;
      }
      var errorEl = errorElement(name);
      if (errorEl) {
        errorEl.textContent = message;
        var wrapper = errorEl.closest('.field') || errorEl.closest('.password-field');
        if (wrapper) wrapper.classList.add('has-error');
      }
      var input = field(name);
      if (input && input.setAttribute) input.setAttribute('aria-invalid', 'true');
    });
  }

  function focusFirstError(errors) {
    var keys = Object.keys(errors);
    for (var i = 0; i < keys.length; i += 1) {
      if (keys[i] === 'form') continue;
      var input = field(keys[i]);
      if (input && typeof input.focus === 'function') {
        input.focus();
        return;
      }
    }
  }

  /** Клиентская проверка: повторяет основные правила сервера. */
  function validate(data) {
    var errors = {};

    if (type === 'register') {
      if (!data.surname) errors.surname = 'Укажите фамилию';
      else if (data.surname.length < 2 || data.surname.length > 50 || !NAME_RE.test(data.surname)) {
        errors.surname = 'Фамилия: только кириллица, пробел или тире (от 2 до 50 символов)';
      }

      if (!data.name) errors.name = 'Укажите имя';
      else if (data.name.length < 2 || data.name.length > 50 || !NAME_RE.test(data.name)) {
        errors.name = 'Имя: только кириллица, пробел или тире (от 2 до 50 символов)';
      }

      if (data.patronymic && (data.patronymic.length > 50 || !NAME_RE.test(data.patronymic))) {
        errors.patronymic = 'Отчество: только кириллица, пробел или тире (до 50 символов)';
      }

      if (!data.login) errors.login = 'Укажите логин';
      else if (!LOGIN_RE.test(data.login)) errors.login = 'Логин: латиница, цифры или дефис, от 3 до 20 символов';

      if (!data.email) errors.email = 'Укажите email';
      else if (!EMAIL_RE.test(data.email)) errors.email = 'Проверьте email — например, name@example.ru';

      if (!data.password) errors.password = 'Придумайте пароль — не менее 6 символов';
      else if (data.password.length < 6) errors.password = 'Пароль должен содержать не менее 6 символов';
      else if (data.password.length > 72) errors.password = 'Пароль слишком длинный — максимум 72 символа';

      if (!data.password_repeat) errors.password_repeat = 'Повторите пароль';
      else if (data.password && data.password_repeat !== data.password) {
        errors.password_repeat = 'Пароли не совпадают';
      }

      if (!data.rules) errors.rules = 'Нужно согласие на обработку персональных данных';
    } else {
      if (!data.login) errors.login = 'Введите логин';
      if (!data.password) errors.password = 'Введите пароль';
    }

    return errors;
  }

  function collect() {
    if (type === 'register') {
      var rules = field('rules');
      return {
        surname: collapseSpaces(value('surname')),
        name: collapseSpaces(value('name')),
        patronymic: collapseSpaces(value('patronymic')),
        login: value('login').trim(),
        email: value('email').trim(),
        password: value('password'),
        password_repeat: value('password_repeat'),
        rules: rules && rules.checked ? '1' : ''
      };
    }
    return {
      login: value('login').trim(),
      password: value('password'),
      next: value('next')
    };
  }

  function setLoading(loading) {
    if (!submitButton) return;
    submitButton.disabled = loading;
    submitButton.classList.toggle('is-loading', loading);
    if (submitText) {
      submitText.textContent = loading
        ? type === 'login'
          ? 'Входим…'
          : 'Создаём аккаунт…'
        : originalText;
    }
  }

  // --- Отправка формы ---------------------------------------------------------
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearErrors();

    var data = collect();
    var errors = validate(data);

    if (Object.keys(errors).length) {
      showErrors(errors);
      focusFirstError(errors);
      return;
    }

    setLoading(true);

    fetch(api, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      credentials: 'same-origin',
      body: JSON.stringify(data)
    })
      .then(function (response) {
        return response
          .json()
          .catch(function () {
            return {};
          })
          .then(function (body) {
            return { response: response, body: body || {} };
          });
      })
      .then(function (result) {
        var response = result.response;
        var body = result.body;

        if (response.ok && body.ok) {
          // Успех: сервер уже создал сессию — переходим в личный кабинет / админку.
          if (submitText) submitText.textContent = type === 'login' ? 'Входим…' : 'Готово!';
          window.location.href = body.redirect || (type === 'login' ? '/' : '/account');
          return;
        }

        setLoading(false);

        if (body.errors && Object.keys(body.errors).length) {
          showErrors(body.errors);
          focusFirstError(body.errors);
        } else {
          showFormError(
            body.error || body.message || 'Не удалось отправить форму. Попробуйте ещё раз.'
          );
        }
      })
      .catch(function () {
        setLoading(false);
        showFormError('Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.');
      });
  });

  // --- Снятие ошибки при редактировании поля ---------------------------------
  form.addEventListener('input', function (event) {
    var target = event.target;
    if (!target || !target.name) return;
    var errorEl = errorElement(target.name);
    if (errorEl) errorEl.textContent = '';
    var wrapper = target.closest('.field') || target.closest('.password-field');
    if (wrapper) wrapper.classList.remove('has-error');
    target.removeAttribute('aria-invalid');
    if (formErrorBox) {
      formErrorBox.hidden = true;
      var span = formErrorBox.querySelector('span');
      if (span) span.textContent = '';
    }
  });

  form.addEventListener('change', function (event) {
    var target = event.target;
    if (!target || !target.name) return;
    var errorEl = errorElement(target.name);
    if (errorEl) errorEl.textContent = '';
    var wrapper = target.closest('.field') || target.closest('.password-field');
    if (wrapper) wrapper.classList.remove('has-error');
    target.removeAttribute('aria-invalid');
  });

  // --- Демо-аккаунты: клик подставляет логин и пароль -------------------------
  Array.prototype.forEach.call(document.querySelectorAll('[data-fill-login]'), function (button) {
    button.addEventListener('click', function () {
      var loginField = field('login');
      var passwordField = field('password');
      if (loginField) loginField.value = button.getAttribute('data-fill-login') || '';
      if (passwordField) passwordField.value = button.getAttribute('data-fill-password') || '';
      clearErrors();
      Array.prototype.forEach.call(document.querySelectorAll('.demo-account'), function (el) {
        el.classList.remove('is-selected');
      });
      button.classList.add('is-selected');
      if (submitButton) submitButton.focus();
    });
  });
})();
