/* ============================================================
   SynthVault — Global interactions
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Sticky nav scroll state ---------- */
  const nav = document.querySelector('.nav');
  const onScroll = () => {
    if (!nav) return;
    nav.classList.toggle('is-scrolled', window.scrollY > 24);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile hamburger menu ---------- */
  const toggle = document.querySelector('.nav__toggle');
  const mobileMenu = document.querySelector('.mobile-menu');
  if (toggle && mobileMenu) {
    toggle.addEventListener('click', () => {
      const open = mobileMenu.classList.toggle('is-open');
      toggle.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
      // stagger link entrance
      mobileMenu.querySelectorAll('a').forEach((a, i) => {
        a.style.transitionDelay = open ? `${0.05 + i * 0.05}s` : '0s';
      });
    });
    mobileMenu.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        mobileMenu.classList.remove('is-open');
        toggle.classList.remove('is-open');
        document.body.style.overflow = '';
      });
    });
  }

  /* ---------- Scroll reveal (staggered fade-in-up) ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && revealEls.length) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* ---------- Count-up numbers ---------- */
  const counters = document.querySelectorAll('[data-count]');
  const animateCount = (el) => {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const duration = 1600;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toFixed(decimals);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window && counters.length) {
    const cio = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCount(entry.target);
            cio.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    counters.forEach((el) => cio.observe(el));
  }

  /* ---------- Dashboard bars ---------- */
  const dashFills = document.querySelectorAll('.dash__fill[data-fill]');
  if ('IntersectionObserver' in window && dashFills.length) {
    const dio = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.style.width = entry.target.dataset.fill + '%';
            dio.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    dashFills.forEach((el) => dio.observe(el));
  }

  /* ---------- FAQ accordion ---------- */
  document.querySelectorAll('.faq__item').forEach((item) => {
    const q = item.querySelector('.faq__q');
    const a = item.querySelector('.faq__a');
    if (!q || !a) return;
    q.addEventListener('click', () => {
      const isOpen = item.classList.contains('is-open');
      // close siblings within same faq group
      const group = item.closest('.faq');
      if (group) {
        group.querySelectorAll('.faq__item.is-open').forEach((other) => {
          if (other !== item) {
            other.classList.remove('is-open');
            other.querySelector('.faq__a').style.maxHeight = '0px';
            other.querySelector('.faq__q').setAttribute('aria-expanded', 'false');
          }
        });
      }
      item.classList.toggle('is-open', !isOpen);
      q.setAttribute('aria-expanded', String(!isOpen));
      a.style.maxHeight = !isOpen ? a.scrollHeight + 'px' : '0px';
    });
  });

  /* ---------- Pricing toggle (monthly / annual) ---------- */
  const billingToggle = document.querySelector('[data-billing-toggle]');
  if (billingToggle) {
    let annual = false;
    const update = () => {
      billingToggle.setAttribute('aria-checked', String(annual));
      document.querySelectorAll('[data-price-monthly]').forEach((el) => {
        const m = el.dataset.priceMonthly;
        const y = el.dataset.priceAnnual;
        el.textContent = annual ? y : m;
      });
      document.querySelectorAll('[data-billing-note]').forEach((el) => {
        el.textContent = annual ? 'per month, billed annually' : 'per month, billed monthly';
      });
    };
    billingToggle.addEventListener('click', () => {
      annual = !annual;
      update();
    });
    update();
  }

  /* ---------- Email capture forms ---------- */
  document.querySelectorAll('form[data-capture]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = form.querySelector('input[type="email"]');
      const email = input ? input.value.trim() : '';
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      if (!valid) {
        input.style.borderColor = 'var(--danger)';
        input.focus();
        return;
      }
      console.log('[SynthVault] Access request:', email);
      form.innerHTML =
        '<div class="form__success is-visible">Request received. We will send your access invite to <strong>' +
        email.replace(/</g, '&lt;') +
        '</strong> within 24 hours.</div>';
    });
  });

  /* ---------- Contact / whitepaper forms ---------- */
  document.querySelectorAll('form[data-validate]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let ok = true;
      form.querySelectorAll('[required]').forEach((field) => {
        const wrap = field.closest('.form__field');
        let fieldOk = field.value.trim() !== '';
        if (fieldOk && field.type === 'email') {
          fieldOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.value.trim());
        }
        if (wrap) wrap.classList.toggle('has-error', !fieldOk);
        if (!fieldOk) ok = false;
      });
      if (!ok) return;
      const data = Object.fromEntries(new FormData(form).entries());
      console.log('[SynthVault] Form submitted:', data);
      const success = form.querySelector('.form__success');
      if (success) {
        form.querySelectorAll('.form__field, .form__radio-group, button[type="submit"], .form__row').forEach((el) => {
          el.style.display = 'none';
        });
        success.classList.add('is-visible');
        success.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        form.reset();
      }
    });
    form.querySelectorAll('[required]').forEach((field) => {
      field.addEventListener('input', () => {
        const wrap = field.closest('.form__field');
        if (wrap) wrap.classList.remove('has-error');
      });
    });
  });

  /* ---------- Hero canvas: data-flow particle field ---------- */
  const canvas = document.getElementById('hero-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w, h, particles, raf;
    const COUNT = 90;

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      w = canvas.width = Math.floor(rect.width * devicePixelRatio);
      h = canvas.height = Math.floor(rect.height * devicePixelRatio);
      canvas.style.width = rect.width + 'px';
      canvas.style.height = rect.height + 'px';
    }

    function init() {
      particles = Array.from({ length: COUNT }, (_, i) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.22 * devicePixelRatio,
        vy: (Math.random() - 0.5) * 0.22 * devicePixelRatio,
        r: (Math.random() * 1.6 + 0.6) * devicePixelRatio,
        hue: Math.random() > 0.82 ? 'blue' : 'teal',
        phase: Math.random() * Math.PI * 2,
        row: i % 9, // latent grid row for the "dataset" reconstitution
        col: Math.floor(i / 9),
      }));
    }

    function gridTarget(p) {
      // target position in a synthetic "table" structure at center-right
      const cols = 10, rows = 9;
      const gw = Math.min(w * 0.34, 560 * devicePixelRatio);
      const gh = gw * 0.62;
      const ox = w * 0.62 - gw / 2;
      const oy = h * 0.46 - gh / 2;
      return {
        x: ox + (p.col % cols) * (gw / (cols - 1)),
        y: oy + (p.row % rows) * (gh / (rows - 1)),
      };
    }

    let t = 0;
    function frame() {
      t += 0.008;
      ctx.clearRect(0, 0, w, h);
      // cycle: 0-0.55 free drift, 0.55-0.8 form grid, 0.8-1 dissolve
      const cycle = (t % 1);
      const forming = cycle > 0.5 && cycle < 0.85;
      const pull = cycle <= 0.5 ? 0 : cycle >= 0.85 ? 0 : Math.sin(((cycle - 0.5) / 0.35) * Math.PI);

      particles.forEach((p) => {
        if (!reduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > w) p.vx *= -1;
          if (p.y < 0 || p.y > h) p.vy *= -1;
          if (forming) {
            const g = gridTarget(p);
            p.x += (g.x - p.x) * 0.028 * pull;
            p.y += (g.y - p.y) * 0.028 * pull;
          }
        }
        const alpha = 0.35 + 0.3 * Math.sin(t * 3 + p.phase);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.hue === 'teal'
          ? `rgba(0, 212, 170, ${alpha})`
          : `rgba(59, 130, 246, ${alpha})`;
        ctx.fill();
      });

      // connective lines when grid is formed
      if (pull > 0.35) {
        ctx.strokeStyle = `rgba(0, 212, 170, ${0.12 * pull})`;
        ctx.lineWidth = devicePixelRatio * 0.6;
        for (let i = 0; i < particles.length; i++) {
          for (let j = i + 1; j < particles.length; j++) {
            const a = particles[i], b = particles[j];
            const dx = a.x - b.x, dy = a.y - b.y;
            const d2 = dx * dx + dy * dy;
            const max = 90 * devicePixelRatio;
            if (d2 < max * max) {
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
      }
      raf = requestAnimationFrame(frame);
    }

    resize();
    init();
    if (!reduced) {
      frame();
    } else {
      // static render for reduced motion
      ctx.clearRect(0, 0, w, h);
      particles.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 212, 170, 0.4)';
        ctx.fill();
      });
    }
    window.addEventListener('resize', () => {
      cancelAnimationFrame(raf);
      resize();
      init();
      if (!reduced) frame();
    });
  }

  /* ---------- Active nav link ---------- */
  const path = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav__links a, .mobile-menu a').forEach((a) => {
    const href = a.getAttribute('href');
    if (href === path || (path === '' && href === 'index.html')) {
      a.classList.add('is-active');
    }
  });
})();
