/*!
 * «Ход конём» — общий клиентский скрипт.
 * Отвечает за: мобильное меню, слайдер на главной, тосты, подтверждения,
 * показ пароля, счётчики символов, удаление нового заказа из личного кабинета,
 * автоотправку сортировки каталога и запасные изображения.
 */
(function () {
  'use strict';

  var doc = document;
  var HK = (window.HK = window.HK || {});

  function $(selector, root) {
    return (root || doc).querySelector(selector);
  }
  function $$(selector, root) {
    return Array.prototype.slice.call((root || doc).querySelectorAll(selector));
  }

  // --- Тосты (всплывающие уведомления) --------------------------------------
  HK.toast = function (message, type, timeout) {
    var root = $('#toast-root');
    if (!root || !message) return;
    var kind = type === 'error' ? 'error' : type === 'info' ? 'info' : 'success';
    var toast = doc.createElement('div');
    toast.className = 'toast toast--' + kind;
    toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');

    var icon = doc.createElement('span');
    icon.className = 'toast__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML =
      kind === 'success'
        ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>'
        : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16h.01"/></svg>';

    var text = doc.createElement('span');
    text.className = 'toast__text';
    text.textContent = message;

    var close = doc.createElement('button');
    close.type = 'button';
    close.className = 'toast__close';
    close.setAttribute('aria-label', 'Закрыть уведомление');
    close.innerHTML = '&times;';
    close.addEventListener('click', function () {
      dismiss();
    });

    toast.appendChild(icon);
    toast.appendChild(text);
    toast.appendChild(close);
    root.appendChild(toast);

    // Не копим больше трёх уведомлений одновременно.
    while (root.children.length > 3) root.removeChild(root.firstElementChild);

    var timer = window.setTimeout(dismiss, timeout || 4500);
    function dismiss() {
      window.clearTimeout(timer);
      if (!toast.parentNode) return;
      toast.classList.add('is-leaving');
      window.setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 220);
    }
    return toast;
  };

  // Тост, переживающий перезагрузку страницы (например, после удаления заказа).
  HK.storeToast = function (message, type) {
    try {
      window.sessionStorage.setItem('hk:toast', JSON.stringify({ message: message, type: type || 'success' }));
    } catch (err) {
      /* sessionStorage может быть недоступен — не критично */
    }
  };

  HK.consumeStoredToast = function () {
    try {
      var raw = window.sessionStorage.getItem('hk:toast');
      if (!raw) return;
      window.sessionStorage.removeItem('hk:toast');
      var data = JSON.parse(raw);
      if (data && data.message) HK.toast(data.message, data.type, 5000);
    } catch (err) {
      /* игнорируем повреждённые данные */
    }
  };

  // --- Мобильное меню ---------------------------------------------------------
  function initMobileMenu() {
    var toggle = $('[data-menu-toggle]');
    var nav = $('#mobile-nav');
    var header = $('#site-header');
    if (!toggle || !nav) return;

    // Меню фиксированное, поэтому его верхняя граница всегда совпадает
    // с нижней границей липкой шапки (она меняет высоту при прокрутке и на мобильных).
    function positionNav() {
      if (!header) return;
      var bottom = Math.round(header.getBoundingClientRect().bottom);
      nav.style.top = Math.max(0, bottom) + 'px';
    }

    function setOpen(open) {
      if (open) positionNav();
      nav.classList.toggle('is-open', open);
      toggle.classList.toggle('is-active', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      doc.body.classList.toggle('menu-open', open);
    }

    toggle.addEventListener('click', function () {
      setOpen(!nav.classList.contains('is-open'));
    });

    window.addEventListener(
      'scroll',
      function () {
        if (nav.classList.contains('is-open')) positionNav();
      },
      { passive: true }
    );

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setOpen(false);
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        toggle.focus();
      }
    });

    doc.addEventListener('click', function (event) {
      if (!nav.classList.contains('is-open')) return;
      if (nav.contains(event.target) || toggle.contains(event.target)) return;
      setOpen(false);
    });

    // При переходе к десктопной ширине меню больше не нужно.
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1120 && nav.classList.contains('is-open')) setOpen(false);
    });
  }

  // --- Шапка при прокрутке ----------------------------------------------------
  function initHeaderScroll() {
    var header = $('#site-header');
    if (!header) return;
    function onScroll() {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // --- Слайдер на главной -----------------------------------------------------
  function initHeroSlider() {
    var root = $('#hero-slider');
    if (!root) return;

    var slides = $$('.hero-slide', root);
    var dots = $$('[data-slide-to]', root);
    var counter = $('[data-slide-current]', root);
    var prev = $('[data-slide-prev]', root);
    var next = $('[data-slide-next]', root);
    if (!slides.length) return;

    var current = 0;
    var timer = null;
    var autoplayMs = parseInt(root.getAttribute('data-autoplay'), 10) || 6500;
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var paused = false;

    function pad(num) {
      return num < 10 ? '0' + num : String(num);
    }

    function render() {
      slides.forEach(function (slide, index) {
        var active = index === current;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
        $$('a, button', slide).forEach(function (el) {
          el.tabIndex = active ? 0 : -1;
        });
      });
      dots.forEach(function (dot, index) {
        var active = index === current;
        dot.classList.toggle('is-active', active);
        dot.setAttribute('aria-selected', active ? 'true' : 'false');
        dot.setAttribute('aria-current', active ? 'true' : 'false');
      });
      if (counter) counter.textContent = pad(current + 1);
    }

    function goTo(index) {
      current = (index + slides.length) % slides.length;
      render();
    }

    function stop() {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    }

    function start() {
      stop();
      if (reducedMotion || paused || doc.hidden || slides.length < 2) return;
      timer = window.setInterval(function () {
        goTo(current + 1);
      }, autoplayMs);
    }

    function restart() {
      start();
    }

    dots.forEach(function (dot) {
      dot.addEventListener('click', function () {
        goTo(parseInt(dot.getAttribute('data-slide-to'), 10) || 0);
        restart();
      });
    });
    if (prev) {
      prev.addEventListener('click', function () {
        goTo(current - 1);
        restart();
      });
    }
    if (next) {
      next.addEventListener('click', function () {
        goTo(current + 1);
        restart();
      });
    }

    root.addEventListener('mouseenter', function () {
      paused = true;
      stop();
    });
    root.addEventListener('mouseleave', function () {
      paused = false;
      start();
    });
    root.addEventListener('focusin', function () {
      paused = true;
      stop();
    });
    root.addEventListener('focusout', function (event) {
      if (!root.contains(event.relatedTarget)) {
        paused = false;
        start();
      }
    });
    root.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') {
        goTo(current - 1);
        restart();
      } else if (event.key === 'ArrowRight') {
        goTo(current + 1);
        restart();
      }
    });
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) stop();
      else start();
    });

    // Свайпы на сенсорных экранах.
    var touchStartX = null;
    var touchStartY = null;
    root.addEventListener(
      'touchstart',
      function (event) {
        var t = event.changedTouches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
      },
      { passive: true }
    );
    root.addEventListener(
      'touchend',
      function (event) {
        if (touchStartX === null) return;
        var t = event.changedTouches[0];
        var dx = t.clientX - touchStartX;
        var dy = t.clientY - touchStartY;
        touchStartX = null;
        touchStartY = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
          goTo(dx < 0 ? current + 1 : current - 1);
          restart();
        }
      },
      { passive: true }
    );

    render();
    start();
  }

  // --- Сортировка каталога: select применяется сразу --------------------------
  function initSortSelect() {
    $$('[data-sort-select]').forEach(function (select) {
      select.addEventListener('change', function () {
        var form = select.closest('form');
        if (form) form.submit();
      });
    });
  }

  // --- Закрытие flash-уведомлений --------------------------------------------
  function initAlerts() {
    $$('[data-dismiss-alert]').forEach(function (button) {
      button.addEventListener('click', function () {
        var alert = button.closest('.alert');
        if (!alert) return;
        alert.classList.add('is-leaving');
        window.setTimeout(function () {
          if (alert.parentNode) alert.parentNode.removeChild(alert);
        }, 200);
      });
    });
  }

  // --- Показ / скрытие пароля -------------------------------------------------
  var EYE_ICON =
    '<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF_ICON =
    '<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.7 10.7 0 0 1 12 19c-7 0-11-7-11-7a19 19 0 0 1 5.1-5.9"/><path d="M9.9 4.2A10.5 10.5 0 0 1 12 4c7 0 11 7 11 7a19 19 0 0 1-2.2 3.2"/><path d="M1 1l22 22"/></svg>';

  function initPasswordToggles() {
    $$('[data-toggle-password]').forEach(function (button) {
      button.addEventListener('click', function () {
        var wrapper = button.closest('.password-field');
        var input = wrapper ? wrapper.querySelector('input') : null;
        if (!input) return;
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.innerHTML = show ? EYE_OFF_ICON : EYE_ICON;
        button.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
        button.setAttribute('title', show ? 'Скрыть пароль' : 'Показать пароль');
        button.classList.toggle('is-visible', show);
      });
    });
  }

  // --- Счётчики символов ------------------------------------------------------
  function initCounters() {
    var messageInput = $('[data-message-input]');
    var messageLength = $('[data-message-length]');
    if (messageInput && messageLength) {
      var updateMessage = function () {
        messageLength.textContent = String(messageInput.value.length);
      };
      messageInput.addEventListener('input', updateMessage);
      updateMessage();
    }

    var description = $('#description');
    var descriptionLength = $('[data-description-length]');
    if (description && descriptionLength) {
      var updateDescription = function () {
        descriptionLength.textContent = String(description.value.length);
      };
      description.addEventListener('input', updateDescription);
      updateDescription();
    }
  }

  // --- Подтверждение опасных действий (обычные формы) -------------------------
  function initConfirmForms() {
    $$('form[data-confirm]').forEach(function (form) {
      // Формы, которые обрабатываются через fetch, показывают свой confirm сами.
      if (form.classList.contains('js-delete-order')) return;
      form.addEventListener('submit', function (event) {
        var message = form.getAttribute('data-confirm') || 'Вы уверены?';
        if (!window.confirm(message)) event.preventDefault();
      });
    });
  }

  // --- Удаление нового заказа в личном кабинете (AJAX) ------------------------
  function initDeleteOrder() {
    $$('.js-delete-order').forEach(function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (!window.confirm(form.getAttribute('data-confirm') || 'Удалить заказ?')) return;

        var button = form.querySelector('button[type="submit"]');
        if (button) {
          if (button.disabled) return;
          button.disabled = true;
          button.classList.add('is-loading');
        }

        fetch(form.action, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest'
          },
          credentials: 'same-origin'
        })
          .then(function (response) {
            return response.json().catch(function () {
              return { ok: false, error: 'Сервер вернул некорректный ответ' };
            });
          })
          .then(function (data) {
            if (data && data.ok) {
              HK.storeToast(data.message || 'Заказ удалён', 'success');
              window.location.reload();
              return;
            }
            HK.toast((data && data.error) || 'Не удалось удалить заказ', 'error');
            if (button) {
              button.disabled = false;
              button.classList.remove('is-loading');
            }
          })
          .catch(function () {
            HK.toast('Не удалось связаться с сервером. Попробуйте ещё раз.', 'error');
            if (button) {
              button.disabled = false;
              button.classList.remove('is-loading');
            }
          });
      });
    });
  }

  // --- Запасное изображение, если файл не найден ------------------------------
  function initImageFallback() {
    doc.addEventListener(
      'error',
      function (event) {
        var target = event.target;
        if (!target || target.tagName !== 'IMG') return;
        if (target.getAttribute('data-fallback') === '1') return;
        target.setAttribute('data-fallback', '1');
        target.src = '/images/logo-mark.svg';
      },
      true
    );
  }

  // --- Запуск после загрузки DOM ---------------------------------------------
  function init() {
    initImageFallback();
    initMobileMenu();
    initHeaderScroll();
    initHeroSlider();
    initSortSelect();
    initAlerts();
    initPasswordToggles();
    initCounters();
    initConfirmForms();
    initDeleteOrder();
    HK.consumeStoredToast();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
