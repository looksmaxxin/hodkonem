/*!
 * «Ход конём» — форма обратной связи на странице контактов.
 * Отправляет данные на /api/contact и показывает ошибки/успех без перезагрузки.
 */
(function () {
  'use strict';

  var form = document.querySelector('[data-contact-form]');
  if (!form) return;

  var HK = window.HK || {};
  var panel = form.closest('.contact-form-card') || document;
  var successBox = panel.querySelector('[data-contact-success]');
  var formErrorBox = form.querySelector('[data-form-error]');
  var submitButton = form.querySelector('[data-submit-button]');
  var submitText = form.querySelector('[data-submit-text]');
  var originalText = submitText ? submitText.textContent : 'Отправить сообщение';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-zА-Яа-яЁё]{2,}$/;

  function field(name) {
    return form.elements[name] || form.querySelector('[name="' + name + '"]');
  }
  function value(name) {
    var el = field(name);
    return el ? String(el.value == null ? '' : el.value) : '';
  }
  function errorElement(name) {
    return form.querySelector('[data-error-for="' + name + '"]');
  }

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
        var wrapper = errorEl.closest('.field');
        if (wrapper) wrapper.classList.add('has-error');
      }
      var input = field(name);
      if (input) input.setAttribute('aria-invalid', 'true');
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

  function validate(data) {
    var errors = {};
    if (!data.name) errors.name = 'Как к вам обращаться? Укажите имя';
    else if (data.name.length < 2 || data.name.length > 60) errors.name = 'Имя должно содержать от 2 до 60 символов';

    if (!data.email) errors.email = 'Укажите email для ответа';
    else if (!EMAIL_RE.test(data.email)) errors.email = 'Проверьте email — например, name@example.ru';

    if (!data.message) errors.message = 'Напишите сообщение';
    else if (data.message.length < 5) errors.message = 'Сообщение слишком короткое — расскажите чуть подробнее (минимум 5 символов)';
    else if (data.message.length > 1000) errors.message = 'Сообщение слишком длинное — максимум 1000 символов';
    return errors;
  }

  function setLoading(loading) {
    if (!submitButton) return;
    submitButton.disabled = loading;
    submitButton.classList.toggle('is-loading', loading);
    if (submitText) submitText.textContent = loading ? 'Отправляем…' : originalText;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearErrors();

    var data = {
      name: value('name').replace(/\s+/g, ' ').trim(),
      email: value('email').trim(),
      message: value('message').trim()
    };
    var errors = validate(data);

    if (Object.keys(errors).length) {
      showErrors(errors);
      focusFirstError(errors);
      return;
    }

    setLoading(true);

    fetch('/api/contact', {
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
          // Успех: скрываем форму и показываем панель подтверждения.
          setLoading(false);
          form.hidden = true;
          if (successBox) {
            successBox.hidden = false;
            if (typeof successBox.scrollIntoView === 'function') {
              successBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }
          if (HK && typeof HK.toast === 'function') {
            HK.toast(body.message || 'Сообщение отправлено', 'success');
          }
          return;
        }

        setLoading(false);
        if (body.errors && Object.keys(body.errors).length) {
          showErrors(body.errors);
          focusFirstError(body.errors);
        } else {
          showFormError(body.error || body.message || 'Не удалось отправить сообщение. Попробуйте ещё раз.');
        }
      })
      .catch(function () {
        setLoading(false);
        showFormError('Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.');
      });
  });

  // Снимаем ошибку с поля, как только пользователь его исправил.
  form.addEventListener('input', function (event) {
    var target = event.target;
    if (!target || !target.name) return;
    var errorEl = errorElement(target.name);
    if (errorEl) errorEl.textContent = '';
    var wrapper = target.closest('.field');
    if (wrapper) wrapper.classList.remove('has-error');
    target.removeAttribute('aria-invalid');
    if (formErrorBox) formErrorBox.hidden = true;
  });

  // Кнопка «Написать ещё одно сообщение».
  Array.prototype.forEach.call(panel.querySelectorAll('[data-contact-reset]'), function (button) {
    button.addEventListener('click', function () {
      if (successBox) successBox.hidden = true;
      form.hidden = false;
      form.reset();
      clearErrors();
      var messageInput = field('message');
      if (messageInput) {
        messageInput.dispatchEvent(new Event('input', { bubbles: true }));
        messageInput.focus();
      }
    });
  });
})();
