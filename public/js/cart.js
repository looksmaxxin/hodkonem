/*!
 * «Ход конём» — корзина и оформление заказа.
 *  - кнопки «В корзину» на витрине и странице товара (fetch, без перезагрузки);
 *  - ±1 и удаление на странице корзины (fetch + перезагрузка с тостом);
 *  - оформление заказа: пароль проверяется на сервере, ошибка показывается без перезагрузки;
 *  - степпер количества на странице товара.
 */
(function () {
  'use strict';

  var HK = window.HK || {};

  /** POST как HTML-форму, но с ожиданием JSON. */
  function post(url, data) {
    return fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
      },
      credentials: 'same-origin',
      body: new URLSearchParams(data || {}).toString()
    }).then(function (response) {
      return response
        .json()
        .catch(function () {
          return {};
        })
        .then(function (body) {
          return { response: response, body: body || {} };
        });
    });
  }

  /** Превращает данные формы в обычный объект (для URLSearchParams). */
  function formToObject(form) {
    var result = {};
    new FormData(form).forEach(function (val, key) {
      if (typeof val !== 'string') return;
      if (Object.prototype.hasOwnProperty.call(result, key)) {
        if (!Array.isArray(result[key])) result[key] = [result[key]];
        result[key].push(val);
      } else {
        result[key] = val;
      }
    });
    return result;
  }

  /** Обновляет все счётчики корзины в шапке и мобильном меню. */
  function updateCartBadges(count) {
    if (count === undefined || count === null) return;
    var value = Number(count) || 0;
    Array.prototype.forEach.call(document.querySelectorAll('[data-cart-count]'), function (el) {
      el.textContent = String(value);
      el.classList.toggle('has-items', value > 0);
      if (el.classList.contains('cart-link__badge')) {
        el.classList.remove('is-bumped');
        // Перезапуск CSS-анимации «подпрыгивания» счётчика.
        void el.offsetWidth;
        el.classList.add('is-bumped');
      }
    });
  }

  function toast(message, type) {
    if (HK && typeof HK.toast === 'function') HK.toast(message, type || 'success');
  }

  // --- Степпер количества на странице товара ---------------------------------
  function initQtySteppers() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-qty-stepper]'), function (stepper) {
      var input = stepper.querySelector('[data-qty-input]');
      var dec = stepper.querySelector('[data-qty-dec]');
      var inc = stepper.querySelector('[data-qty-inc]');
      if (!input) return;

      function min() {
        return parseInt(input.min, 10) || 1;
      }
      function max() {
        return parseInt(input.max, 10) || 9999;
      }
      function current() {
        var v = parseInt(input.value, 10);
        return Number.isFinite(v) ? v : min();
      }
      function updateButtons() {
        var v = current();
        if (dec) dec.disabled = v <= min();
        if (inc) inc.disabled = v >= max();
      }
      function clamp() {
        var v = current();
        if (v < min()) v = min();
        if (v > max()) v = max();
        input.value = String(v);
        updateButtons();
      }

      if (dec) {
        dec.addEventListener('click', function () {
          input.value = String(Math.max(min(), current() - 1));
          updateButtons();
        });
      }
      if (inc) {
        inc.addEventListener('click', function () {
          input.value = String(Math.min(max(), current() + 1));
          updateButtons();
        });
      }
      input.addEventListener('input', updateButtons);
      input.addEventListener('blur', clamp);
      input.addEventListener('change', clamp);
      updateButtons();
    });
  }

  // --- Кнопки «В корзину» (витрина, главная, страница товара) -----------------
  function initAddToCart() {
    Array.prototype.forEach.call(document.querySelectorAll('.js-add-to-cart'), function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();

        var button = form.querySelector('button[type="submit"]');
        if (button && (button.disabled || button.classList.contains('is-loading'))) return;

        if (button) {
          button.disabled = true;
          button.classList.add('is-loading');
        }

        post(form.getAttribute('action') || '/cart/add', formToObject(form))
          .then(function (result) {
            var response = result.response;
            var body = result.body;

            if (body.cartCount !== undefined) updateCartBadges(body.cartCount);

            if (response.ok && body.ok) {
              toast(body.message || 'Товар добавлен в корзину', 'success');
              if (button) {
                button.classList.add('is-added');
                window.setTimeout(function () {
                  button.classList.remove('is-added');
                }, 1600);
              }
            } else {
              toast(body.message || body.error || 'Не удалось добавить товар в корзину', 'error');
            }
          })
          .catch(function () {
            toast('Не удалось связаться с сервером. Попробуйте ещё раз.', 'error');
          })
          .then(function () {
            if (button) {
              button.disabled = false;
              button.classList.remove('is-loading');
            }
          });
      });
    });
  }

  // --- Изменение количества и удаление на странице корзины -------------------
  function initCartForms() {
    Array.prototype.forEach.call(document.querySelectorAll('.js-cart-form'), function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();

        var button = form.querySelector('button[type="submit"]');
        if (button && button.disabled) return;
        if (button) {
          button.disabled = true;
          form.classList.add('is-loading');
        }

        post(form.getAttribute('action') || '/cart/update', formToObject(form))
          .then(function (result) {
            var body = result.body || {};

            if (body.cartCount !== undefined) updateCartBadges(body.cartCount);

            if (body.ok || body.cartCount !== undefined) {
              // После перезагрузки main.js покажет сохранённый тост.
              if (HK && typeof HK.storeToast === 'function') {
                HK.storeToast(body.message || 'Корзина обновлена', body.ok ? 'success' : 'error');
              }
              window.location.reload();
              return;
            }

            toast(body.message || body.error || 'Не удалось обновить корзину', 'error');
            if (button) {
              button.disabled = false;
              form.classList.remove('is-loading');
            }
          })
          .catch(function () {
            toast('Не удалось связаться с сервером. Попробуйте ещё раз.', 'error');
            if (button) {
              button.disabled = false;
              form.classList.remove('is-loading');
            }
          });
      });
    });
  }

  // --- Оформление заказа ------------------------------------------------------
  function initCheckout() {
    var form = document.querySelector('[data-checkout-form]');
    if (!form) return;

    var passwordInput = form.querySelector('[name="password"]');
    var passwordError = form.querySelector('[data-error-for="password"]');
    var formError = form.querySelector('[data-form-error]');
    var submit = form.querySelector('button[type="submit"]');

    function clearErrors() {
      if (passwordError) passwordError.textContent = '';
      if (passwordInput) {
        passwordInput.removeAttribute('aria-invalid');
        var wrapper = passwordInput.closest('.password-field');
        if (wrapper) wrapper.classList.remove('has-error');
      }
      if (formError) {
        formError.hidden = true;
        var span = formError.querySelector('span');
        if (span) span.textContent = '';
      }
    }

    function showPasswordError(message) {
      if (passwordError) passwordError.textContent = message;
      if (passwordInput) {
        passwordInput.setAttribute('aria-invalid', 'true');
        var wrapper = passwordInput.closest('.password-field');
        if (wrapper) wrapper.classList.add('has-error');
      }
    }

    function showFormError(message) {
      if (!formError) return;
      var span = formError.querySelector('span');
      if (span) span.textContent = message;
      formError.hidden = false;
    }

    function setLoading(loading) {
      if (!submit) return;
      submit.disabled = loading;
      submit.classList.toggle('is-loading', loading);
    }

    if (passwordInput) passwordInput.addEventListener('input', clearErrors);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearErrors();

      var password = passwordInput ? passwordInput.value : '';
      if (!password) {
        showPasswordError('Введите пароль от личного кабинета');
        if (passwordInput) passwordInput.focus();
        return;
      }

      setLoading(true);

      post('/api/checkout', { password: password })
        .then(function (result) {
          var response = result.response;
          var body = result.body || {};

          if (response.ok && body.ok) {
            // Сервер уже сохранил заказ и flash-сообщение — переходим в личный кабинет.
            window.location.href = body.redirect || '/account';
            return;
          }

          setLoading(false);

          // Сессия истекла — отправляем на страницу входа.
          if (response.status === 401 && body.redirect) {
            window.location.href = body.redirect;
            return;
          }

          var errors = body.errors || {};
          if (errors.password) {
            showPasswordError(errors.password);
            if (passwordInput) passwordInput.focus();
          }
          if (errors.form) {
            showFormError(errors.form);
          } else if (!errors.password) {
            showFormError(body.error || body.message || 'Не удалось оформить заказ. Попробуйте ещё раз.');
          }
        })
        .catch(function () {
          setLoading(false);
          showFormError('Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.');
        });
    });
  }

  function init() {
    initQtySteppers();
    initAddToCart();
    initCartForms();
    initCheckout();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
