/* SynthVault: shared interactions. Every block checks its elements exist. */
(function () {
  'use strict';

  var EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
  var SPRING = 'cubic-bezier(0.34, 1.4, 0.64, 1)';
  var THEME_KEY = 'synthvault-theme-v1';
  var THEME_COLORS = { light: '#F4F4F1', dark: '#0F1215' };
  var root = document.documentElement;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  /* ---------- Theme ---------- */
  function savedTheme() {
    try {
      var t = localStorage.getItem(THEME_KEY);
      return t === 'light' || t === 'dark' ? t : null;
    } catch (e) {
      return null;
    }
  }
  function currentTheme() {
    return savedTheme() || (systemDark.matches ? 'dark' : 'light');
  }
  function paintTheme(theme, persist) {
    if (persist) {
      root.setAttribute('data-theme', theme);
      try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* storage blocked: the choice lasts this page only */ }
      document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
        m.setAttribute('content', THEME_COLORS[theme]);
      });
    }
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    });
  }
  paintTheme(currentTheme(), false);
  systemDark.addEventListener('change', function () {
    if (!savedTheme()) paintTheme(currentTheme(), false);
  });

  document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      if (!document.startViewTransition || reducedMotion.matches) {
        paintTheme(next, true);
        return;
      }
      var rect = btn.getBoundingClientRect();
      var x = rect.left + rect.width / 2;
      var y = rect.top + rect.height / 2;
      var radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      var transition = document.startViewTransition(function () { paintTheme(next, true); });
      transition.ready.then(function () {
        root.animate(
          { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 750, easing: EASE_OUT, pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(function () { /* transition skipped: theme is already applied */ });
    });
  });

  /* ---------- Nav border once the page scrolls ---------- */
  var nav = document.querySelector('.nav');
  if (nav) {
    var onScroll = function () { nav.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Phone menu sheet ---------- */
  var toggle = document.querySelector('.nav__toggle');
  var sheet = document.getElementById('site-menu');
  if (toggle && sheet) {
    var behind = Array.prototype.filter.call(document.body.children, function (el) {
      return el !== sheet && !el.classList.contains('nav') && el.tagName !== 'SCRIPT';
    });
    var setOpen = function (open, returnFocus) {
      sheet.classList.toggle('is-open', open);
      if (nav) nav.classList.toggle('is-menu-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
      root.style.overflow = open ? 'hidden' : '';
      behind.forEach(function (el) { el.inert = open; });
      if (open) {
        var first = sheet.querySelector('a');
        if (first) first.focus({ preventScroll: true });
      } else if (returnFocus) {
        toggle.focus();
      }
    };
    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true', true);
    });
    sheet.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false, false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setOpen(false, true);
    });
    window.matchMedia('(min-width: 961px)').addEventListener('change', function (mq) {
      if (mq.matches && toggle.getAttribute('aria-expanded') === 'true') setOpen(false, false);
    });
  }

  /* ---------- Reveal on scroll, once per element ---------- */
  var revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && revealEls.length && !reducedMotion.matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Illustrative report bars ---------- */
  var fills = document.querySelectorAll('.dash__fill');
  if ('IntersectionObserver' in window && fills.length) {
    var fio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-filled');
        fio.unobserve(entry.target);
      });
    }, { threshold: 0.4 });
    fills.forEach(function (el) { fio.observe(el); });
  } else {
    fills.forEach(function (el) { el.classList.add('is-filled'); });
  }

  /* ---------- FAQ accordion ---------- */
  document.querySelectorAll('.faq__item').forEach(function (item, i) {
    var q = item.querySelector('.faq__q');
    var a = item.querySelector('.faq__a');
    if (!q || !a) return;
    if (!a.id) a.id = 'faq-answer-' + (i + 1);
    q.setAttribute('aria-controls', a.id);
    var close = function (it) {
      it.classList.remove('is-open');
      it.querySelector('.faq__a').style.maxHeight = '0px';
      it.querySelector('.faq__q').setAttribute('aria-expanded', 'false');
    };
    q.addEventListener('click', function () {
      var isOpen = item.classList.contains('is-open');
      var group = item.closest('.faq');
      if (group) {
        group.querySelectorAll('.faq__item.is-open').forEach(function (other) {
          if (other !== item) close(other);
        });
      }
      if (isOpen) {
        close(item);
      } else {
        item.classList.add('is-open');
        q.setAttribute('aria-expanded', 'true');
        a.style.maxHeight = a.scrollHeight + 'px';
      }
    });
  });

  /* ---------- Number changes rise with a spring ---------- */
  function riseNumber(el) {
    if (reducedMotion.matches || !el.animate) return;
    el.animate([{ transform: 'translateY(0.3em)' }, { transform: 'none' }], { duration: 600, easing: SPRING });
    el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 400, easing: EASE_OUT });
  }
  window.SynthVault = { riseNumber: riseNumber, EASE_OUT: EASE_OUT, SPRING: SPRING };

  /* ---------- Billing toggle ---------- */
  var billingToggle = document.querySelector('[data-billing-toggle]');
  if (billingToggle) {
    var annual = false;
    var updateBilling = function (animate) {
      billingToggle.setAttribute('aria-checked', String(annual));
      document.querySelectorAll('[data-price-monthly]').forEach(function (el) {
        el.textContent = annual ? el.dataset.priceAnnual : el.dataset.priceMonthly;
        if (animate) riseNumber(el);
      });
      document.querySelectorAll('[data-billing-note]').forEach(function (el) {
        el.textContent = annual ? 'per month, billed annually' : 'per month, billed monthly';
      });
    };
    billingToggle.addEventListener('click', function () {
      annual = !annual;
      updateBilling(true);
    });
    updateBilling(false);
  }

  /* ---------- Forms ---------- */
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  document.querySelectorAll('form[data-capture]').forEach(function (form) {
    var input = form.querySelector('input[type="email"]');
    if (!input) return;
    var error = form.querySelector('.form__error');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = input.value.trim();
      if (!EMAIL.test(email)) {
        form.classList.add('has-error');
        input.setAttribute('aria-invalid', 'true');
        if (error) error.textContent = email ? 'Enter a full email address, like name@company.com.' : 'Enter your work email.';
        input.focus();
        return;
      }
      var done = document.createElement('div');
      done.className = 'form__success is-visible';
      done.setAttribute('role', 'status');
      done.textContent = (form.dataset.success || 'Request received. We will reply to {email}.').replace('{email}', email);
      form.replaceWith(done);
    });
    input.addEventListener('input', function () {
      form.classList.remove('has-error');
      input.removeAttribute('aria-invalid');
    });
  });

  document.querySelectorAll('form[data-validate]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var firstBad = null;
      form.querySelectorAll('[required]').forEach(function (field) {
        var wrap = field.closest('.form__field');
        var value = field.value.trim();
        var ok = value !== '' && (field.type !== 'email' || EMAIL.test(value));
        if (wrap) wrap.classList.toggle('has-error', !ok);
        if (ok) field.removeAttribute('aria-invalid');
        else field.setAttribute('aria-invalid', 'true');
        if (!ok && !firstBad) firstBad = field;
      });
      if (firstBad) {
        firstBad.focus();
        return;
      }
      var success = form.querySelector('.form__success');
      if (!success) {
        form.reset();
        return;
      }
      form.querySelectorAll('.form__field, .form__row, button[type="submit"]').forEach(function (el) {
        el.hidden = true;
      });
      success.classList.add('is-visible');
      success.setAttribute('tabindex', '-1');
      success.focus();
    });
    form.querySelectorAll('[required]').forEach(function (field) {
      var clear = function () {
        var wrap = field.closest('.form__field');
        if (wrap) wrap.classList.remove('has-error');
        field.removeAttribute('aria-invalid');
      };
      field.addEventListener('input', clear);
      field.addEventListener('change', clear);
    });
  });

  /* ---------- Footer year ---------- */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
