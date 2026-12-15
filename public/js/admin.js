/*!
 * «Ход конём» — скрипты админ-панели.
 *  - подтверждение заказа (fetch, без перезагрузки);
 *  - модальное окно отмены с причиной (валидация 3–300 символов, ошибки сервера);
 *  - предпросмотр изображения товара в форме;
 *  - счётчик символов описания.
 */
(function () {
  'use strict';

  var HK = window.HK || {};

  /** POST формы с ожиданием JSON. */
  function postForm(url, data) {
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

  function formToObject(form) {
    var result = {};
    new FormData(form).forEach(function (val, key) {
      if (typeof val === 'string') result[key] = val;
    });
    return result;
  }

  function storeToast(message, type) {
    if (HK && typeof HK.storeToast === 'function') HK.storeToast(message, type || 'success');
  }
  function toast(message, type) {
    if (HK && typeof HK.toast === 'function') HK.toast(message, type || 'error');
  }

  // --- Подтверждение заказа ---------------------------------------------------
  function initConfirmOrders() {
    Array.prototype.forEach.call(document.querySelectorAll('.js-admin-confirm'), function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();

        var button = form.querySelector('button[type="submit"]');
        if (button && button.disabled) return;
        if (button) {
          button.disabled = true;
          button.classList.add('is-loading');
        }

        postForm(form.getAttribute('action'), formToObject(form))
          .then(function (result) {
            var body = result.body || {};
            if (result.response.ok && body.ok) {
              storeToast(body.message || 'Заказ подтверждён', 'success');
              window.location.reload();
              return;
            }
            toast(body.error || body.message || 'Не удалось подтвердить заказ');
            if (button) {
              button.disabled = false;
              button.classList.remove('is-loading');
            }
          })
          .catch(function () {
            toast('Не удалось связаться с сервером. Попробуйте ещё раз.');
            if (button) {
              button.disabled = false;
              button.classList.remove('is-loading');
            }
          });
      });
    });
  }

  // --- Модальное окно отмены заказа -------------------------------------------
  function initCancelModal() {
    var modal = document.getElementById('cancel-modal');
    if (!modal) return;

    var dialog = modal.querySelector('.cancel-modal__dialog');
    var form = modal.querySelector('[data-cancel-form]');
    var reasonInput = modal.querySelector('#cancel-reason');
    var reasonError = modal.querySelector('[data-cancel-error]');
    var countEl = modal.querySelector('[data-cancel-count]');
    var subtitle = modal.querySelector('#cancel-modal-subtitle');
    var submitButton = form ? form.querySelector('button[type="submit"]') : null;
    var lastFocused = null;
    var closeTimer = null;

    function resetModal() {
      if (reasonInput) reasonInput.value = '';
      if (reasonError) reasonError.textContent = '';
      if (countEl) countEl.textContent = '0';
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.classList.remove('is-loading');
      }
    }

    function openModal(orderId, label) {
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      lastFocused = document.activeElement;
      resetModal();
      if (form) form.setAttribute('action', '/admin/orders/' + encodeURIComponent(orderId) + '/cancel');
      if (subtitle) subtitle.textContent = label || 'Заказ № ' + orderId;
      modal.hidden = false;
      document.body.classList.add('modal-open');
      window.requestAnimationFrame(function () {
        modal.classList.add('is-open');
        if (reasonInput) reasonInput.focus();
      });
    }

    function closeModal() {
      modal.classList.remove('is-open');
      document.body.classList.remove('modal-open');
      if (closeTimer) window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(function () {
        modal.hidden = true;
        closeTimer = null;
      }, 180);
      if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
    }

    // Кнопки «Отменить» в карточках заказов.
    Array.prototype.forEach.call(document.querySelectorAll('[data-cancel-order]'), function (button) {
      button.addEventListener('click', function () {
        openModal(button.getAttribute('data-cancel-order'), button.getAttribute('data-cancel-label'));
      });
    });

    // Закрытие: крестик, оверлей, кнопка «Не отменять», Esc.
    Array.prototype.forEach.call(modal.querySelectorAll('[data-cancel-close]'), function (el) {
      el.addEventListener('click', closeModal);
    });

    document.addEventListener('keydown', function (event) {
      if (modal.hidden) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }

      // Простая «ловушка» фокуса внутри диалога.
      if (event.key === 'Tab' && dialog) {
        var focusables = Array.prototype.filter.call(
          dialog.querySelectorAll('button, textarea, input, select, a[href]'),
          function (el) {
            return !el.disabled && el.offsetParent !== null;
          }
        );
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    if (reasonInput) {
      reasonInput.addEventListener('input', function () {
        if (countEl) countEl.textContent = String(reasonInput.value.length);
        if (reasonError) reasonError.textContent = '';
      });
    }

    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();

        var reason = reasonInput ? reasonInput.value.trim() : '';
        if (reason.length < 3) {
          if (reasonError) reasonError.textContent = 'Укажите причину отмены — минимум 3 символа';
          if (reasonInput) reasonInput.focus();
          return;
        }
        if (reason.length > 300) {
          if (reasonError) reasonError.textContent = 'Причина отмены не должна превышать 300 символов';
          if (reasonInput) reasonInput.focus();
          return;
        }
        if (submitButton && submitButton.disabled) return;

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.classList.add('is-loading');
        }

        var data = { reason: reason };
        var redirectField = form.querySelector('input[name="redirect"]');
        if (redirectField) data.redirect = redirectField.value;

        postForm(form.getAttribute('action'), data)
          .then(function (result) {
            var body = result.body || {};
            if (result.response.ok && body.ok) {
              storeToast(body.message || 'Заказ отменён', 'success');
              window.location.reload();
              return;
            }
            var message =
              (body.errors && body.errors.reason) ||
              body.error ||
              body.message ||
              'Не удалось отменить заказ';
            if (reasonError) reasonError.textContent = message;
            if (submitButton) {
              submitButton.disabled = false;
              submitButton.classList.remove('is-loading');
            }
          })
          .catch(function () {
            if (reasonError) reasonError.textContent = 'Не удалось связаться с сервером. Попробуйте ещё раз.';
            if (submitButton) {
              submitButton.disabled = false;
              submitButton.classList.remove('is-loading');
            }
          });
      });
    }
  }

  // --- Форма товара: предпросмотр изображения и счётчик описания --------------
  function initProductForm() {
    var form = document.querySelector('[data-product-form]');
    if (!form) return;

    var imageInput = form.querySelector('[data-image-input]');
    var imagePreview = form.querySelector('[data-image-preview]');
    var categorySelect = form.querySelector('[data-category-select]');

    function defaultImage() {
      if (!categorySelect) return '/images/products/p01.svg';
      var option = categorySelect.options[categorySelect.selectedIndex];
      return (option && option.getAttribute('data-default-image')) || '/images/products/p01.svg';
    }

    function updatePreview() {
      if (!imagePreview) return;
      var path = imageInput ? imageInput.value.trim() : '';
      imagePreview.removeAttribute('data-fallback');
      imagePreview.src = path || defaultImage();
    }

    if (imageInput) imageInput.addEventListener('input', updatePreview);
    if (categorySelect) categorySelect.addEventListener('change', updatePreview);
    if (imagePreview) {
      imagePreview.addEventListener('error', function () {
        if (imagePreview.getAttribute('data-fallback') === '1') return;
        imagePreview.setAttribute('data-fallback', '1');
        imagePreview.src = '/images/logo-mark.svg';
      });
    }
    updatePreview();

    // Счётчик символов описания (дублирует логику main.js для надёжности).
    var description = form.querySelector('#description');
    var descriptionLength = form.querySelector('[data-description-length]');
    if (description && descriptionLength) {
      var update = function () {
        descriptionLength.textContent = String(description.value.length);
      };
      description.addEventListener('input', update);
      update();
    }
  }

  function init() {
    initConfirmOrders();
    initCancelModal();
    initProductForm();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
