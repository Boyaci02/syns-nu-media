/* ============================================================
   SYNS NU MEDIA — main.js  v3 (CargoWave-stil)
   ============================================================ */

(function () {
  'use strict';

  /* ──────────────────────────────────────────────
     1. STICKY NAV  (transparent over full-screen hero)
  ────────────────────────────────────────────── */
  const nav = document.getElementById('nav');
  const isFsheroPage = document.body.classList.contains('fshero-page');

  if (nav) {
    var lastScrollY = 0;
    var scrollThreshold = 80;

    function updateNav() {
      var y = window.scrollY;
      var scrolled = y > 20;
      nav.classList.toggle('scrolled', scrolled);

      // Auto-hide when scrolling down, show when scrolling up
      if (y > scrollThreshold) {
        var delta = y - lastScrollY;
        if (delta > 8) {
          nav.classList.add('nav--hidden');
        } else if (delta < -4) {
          nav.classList.remove('nav--hidden');
        }
      } else {
        nav.classList.remove('nav--hidden');
      }
      lastScrollY = y;

      if (isFsheroPage) {
        nav.classList.toggle('nav--over-hero', !scrolled);
      }
    }
    // Toppraden ligger fast högst upp sedan 29/11 2026 (Emanuel) och ska inte byta utseende
    // eller gömmas vid scroll, så scroll-lyssnaren är avstängd.
    void updateNav;
  }

  /* ──────────────────────────────────────────────
     2. ACTIVE NAV LINK
  ────────────────────────────────────────────── */
  (function () {
    const path = window.location.pathname;
    document.querySelectorAll('#nav a').forEach(function (a) {
      const href = a.getAttribute('href') || '';
      const isHome = (href === 'index.html' || href === './') &&
                     (path === '/' || path.endsWith('/') || path.endsWith('index.html'));
      const isMatch = !isHome && href && path.endsWith(href.replace(/^\.\//, ''));
      if (isHome || isMatch) a.classList.add('active');
    });
  })();

  /* ──────────────────────────────────────────────
     2b. LJUSA SIDFOTEN LÄGGER SIG ÖVER SEKTIONEN OVANFÖR (Emanuel 29/11 2026)
     Är sektionen precis ovanför färgad och kant i kant förlängs den nedåt med
     hörnradien och sidfoten dras upp lika mycket, så att de rundade hörnen
     visar sektionens färg i stället för sidans bakgrund.
  ────────────────────────────────────────────── */
  (function () {
    var fot = document.querySelector('footer.footer-ljus');
    if (!fot || fot.classList.contains('footer-ljus--over')) return;
    var ovan = fot.previousElementSibling;
    while (ovan && /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(ovan.tagName)) ovan = ovan.previousElementSibling;
    if (!ovan) return;
    function anpassa() {
      var cs = getComputedStyle(ovan);
      var farg = cs.backgroundColor;
      var fargad = farg && farg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(farg) || cs.backgroundImage !== 'none';
      var helBredd = ovan.getBoundingClientRect().width >= document.documentElement.clientWidth - 1;
      var r = window.innerWidth <= 768 ? 32 : 64;
      if (fargad && helBredd) {
        ovan.style.paddingBottom = '';
        ovan.style.paddingBottom = (parseFloat(getComputedStyle(ovan).paddingBottom) + r) + 'px';
        fot.style.setProperty('margin-top', (-r) + 'px', 'important');
      }
    }
    anpassa();
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(anpassa, 150); });
  })();

  /* Kontaktbandet + sidfoten ska fylla skärmhöjden på dator: sidfotens höjd som CSS-variabel */
  (function () {
    var fot = document.querySelector('footer.footer-ljus');
    if (!fot || !document.querySelector('.fot-kontakt')) return;
    function satt() { document.documentElement.style.setProperty('--fot-h', fot.offsetHeight + 'px'); }
    satt(); window.addEventListener('resize', satt); window.addEventListener('load', satt);
  })();

  /* ──────────────────────────────────────────────
     3. HAMBURGER / MOBILE MENU
  ────────────────────────────────────────────── */
  var hamburger  = document.getElementById('hamburger');
  var mobileMenu = document.getElementById('mobile-menu');

  function openMenu() {
    if (!hamburger || !mobileMenu) return;
    hamburger.classList.add('open');
    hamburger.setAttribute('aria-expanded', 'true');
    mobileMenu.classList.add('open');
    document.body.classList.add('meny-oppen');
    document.body.style.overflow = 'hidden';
  }

  function closeMenu() {
    if (!hamburger || !mobileMenu) return;
    hamburger.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
    mobileMenu.classList.remove('open');
    document.body.classList.remove('meny-oppen');
    document.body.style.overflow = '';
  }

  if (hamburger && mobileMenu) {
    hamburger.addEventListener('click', function () {
      mobileMenu.classList.contains('open') ? closeMenu() : openMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });
    mobileMenu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', closeMenu);
    });
  }

  /* ──────────────────────────────────────────────
     4. ACCORDION
  ────────────────────────────────────────────── */
  document.querySelectorAll('.accordion__trigger').forEach(function (trigger) {
    trigger.addEventListener('click', function () {
      var item  = trigger.closest('.accordion__item');
      var body  = item.querySelector('.accordion__body');
      var inner = item.querySelector('.accordion__body-inner');
      var isOpen = item.classList.contains('open');

      // close siblings
      var parent = item.closest('.accordion');
      if (parent) {
        parent.querySelectorAll('.accordion__item.open').forEach(function (i) {
          i.classList.remove('open');
          var b = i.querySelector('.accordion__body');
          if (b) b.style.maxHeight = '0';
        });
      }

      if (!isOpen && inner) {
        item.classList.add('open');
        body.style.maxHeight = inner.scrollHeight + 'px';
      }
    });
  });

  /* ──────────────────────────────────────────────
     5. SCROLL REVEAL (single + stagger)
  ────────────────────────────────────────────── */
  var revealObs = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -60px 0px' });

  document.querySelectorAll('.reveal').forEach(function (el) {
    revealObs.observe(el);
  });

  document.querySelectorAll('.reveal-stagger').forEach(function (parent) {
    Array.from(parent.children).forEach(function (child, i) {
      child.style.setProperty('--i', i);
    });
    revealObs.observe(parent);
  });

  /* Resilient fallback: om observern av någon anledning aldrig triggar (vissa
     Safari/scrollfall) får innehåll ALDRIG fastna osynligt på opacity 0 —
     George såg en helt tom FAQ på /seo 25/8. Allt som inte hunnit bli synligt
     inom ett par sekunder visas ändå. */
  setTimeout(function () {
    document.querySelectorAll('.reveal:not(.visible), .reveal-stagger:not(.visible)').forEach(function (el) {
      el.classList.add('visible');
    });
  }, 2000);

  /* ──────────────────────────────────────────────
     6. COUNTER ANIMATION
  ────────────────────────────────────────────── */
  var counterObs = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      counterObs.unobserve(entry.target);
      var el     = entry.target;
      var target = parseFloat(el.dataset.count);
      var suffix = el.dataset.suffix || '';
      var prefix = el.dataset.prefix || '';
      var dur    = 1800;
      var start  = performance.now();
      var isFloat = String(target).includes('.');

      function tick(now) {
        var t    = Math.min((now - start) / dur, 1);
        var ease = 1 - Math.pow(1 - t, 3);
        var val  = target * ease;
        el.textContent = prefix + (isFloat ? val.toFixed(1) : Math.round(val)) + suffix;
        if (t < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.5 });

  // Ringarna på case-sidorna och startsidan har en egen räknare (divisor/decimaler/komma);
  // utan undantaget skrev den här över dem, t.ex. "9656K" i stället för "9,66K" (29/11 2026).
  document.querySelectorAll('[data-count]:not(.stat-card__ring-val)').forEach(function (el) {
    counterObs.observe(el);
  });

  /* ──────────────────────────────────────────────
     7. VIDEO OVERLAY
  ────────────────────────────────────────────── */
  document.querySelectorAll('.video-wrap').forEach(function (wrap) {
    var video   = wrap.querySelector('video');
    var overlay = wrap.querySelector('.video-overlay');
    if (!video || !overlay) return;

    overlay.addEventListener('click', function () {
      video.play();
      wrap.classList.add('playing');
    });

    video.addEventListener('pause', function () {
      wrap.classList.remove('playing');
    });

    video.addEventListener('ended', function () {
      wrap.classList.remove('playing');
    });
  });

  /* ──────────────────────────────────────────────
     8. FORM FEEDBACK
  ────────────────────────────────────────────── */
  document.querySelectorAll('form.contact-form, form.lead-form').forEach(function (form) {
    // Kommer besökaren tillbaka från /tack med bakåtknappen (bfcache) ska knappen gå att använda igen
    var startKnapp = form.querySelector('[type="submit"]');
    var startText  = startKnapp ? startKnapp.innerHTML : '';
    window.addEventListener('pageshow', function (ev) {
      if (!ev.persisted || !startKnapp) return;
      startKnapp.innerHTML = startText; startKnapp.disabled = false; form.reset();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      if (!btn || btn.disabled) return;
      // jobb-formuläret har novalidate, så obligatoriska fält kontrolleras här
      if (form.checkValidity && !form.checkValidity()) { form.reportValidity(); return; }
      var orig   = btn.innerHTML;
      var origBg = btn.style.background;
      var status = form.querySelector('[data-lead-status]');
      if (status) status.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Skickar…';

      function visa(text, bg, nollstall) {
        btn.textContent = text;
        btn.style.background = bg;
        setTimeout(function () {
          btn.innerHTML       = orig;
          btn.style.background = origBg;
          btn.disabled = false;
          if (nollstall) form.reset();
        }, 4000);
      }

      // KK:s lead-webhook är enda mottagaren (Formspree är borta sedan oktober 2026)
      if (!window.synsnuLead) { visa('Fel — försök igen', '#dc2626', false); return; }
      var falt = window.synsnuLead.franForm(form);
      var sand = form.id === 'jobForm' ? window.synsnuLead.ansok(falt) : window.synsnuLead.skicka(falt);
      // Leads går till /tack när webhooken svarat OK, där Lead skickas till Meta (Jakob 16/12 2026).
      // Jobbansökningar är inga leads och stannar kvar på sidan.
      sand.then(function () {
        if (form.id !== 'jobForm' && window.synsnuLead.tillTack) { window.synsnuLead.tillTack(); return; }
        visa('✓ Skickat!', '#16a34a', true);
      }).catch(function () {
        if (status) status.textContent = 'Det gick inte att skicka just nu. Försök igen, eller ring oss på 070-842 58 33.';
        visa('Fel — försök igen', '#dc2626', false);
      });
    });
  });

  /* ──────────────────────────────────────────────
     9. HERO PILLS  — stagger entrance animation
  ────────────────────────────────────────────── */
  document.querySelectorAll('.hero-pill').forEach(function (pill, i) {
    pill.style.animationDelay = (0.4 + i * 0.15) + 's';
  });

  /* ──────────────────────────────────────────────
     10. SERVICES CAROUSEL
  ────────────────────────────────────────────── */
  (function () {
    var viewport = document.getElementById('sc-viewport');
    var track    = document.getElementById('sc-track');
    var btnPrev  = document.getElementById('sc-prev');
    var btnNext  = document.getElementById('sc-next');
    if (!viewport || !track) return;

    var cards     = Array.from(track.querySelectorAll('.sc-card'));
    var cardCount = cards.length;

    /* 10a. Scroll-reveal: cards animate in when entering viewport */
    var scRevObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('sc-visible');
          scRevObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    cards.forEach(function (card) { scRevObs.observe(card); });

    /* 10b. Helpers */
    function getCardWidth() {
      return cards[0] ? cards[0].offsetWidth + 20 : 0;
    }

    function currentIndex() {
      return Math.max(0, Math.min(
        Math.round(viewport.scrollLeft / getCardWidth()),
        cardCount - 1
      ));
    }

    function scrollToIdx(idx) {
      idx = Math.max(0, Math.min(idx, cardCount - 1));
      viewport.scrollTo({ left: idx * getCardWidth(), behavior: 'smooth' });
    }

    function syncUI() {
      var idx = currentIndex();
      if (btnPrev) {
        btnPrev.disabled = (idx === 0);
        btnPrev.classList.toggle('sc-arrow--active', idx > 0);
      }
      if (btnNext) {
        btnNext.disabled = (idx >= cardCount - 1);
        btnNext.classList.toggle('sc-arrow--active', idx < cardCount - 1);
      }
    }

    /* 10c. Arrow buttons */
    if (btnPrev) btnPrev.addEventListener('click', function () { scrollToIdx(currentIndex() - 1); });
    if (btnNext) btnNext.addEventListener('click', function () { scrollToIdx(currentIndex() + 1); });

    /* 10e. Sync on scroll (debounced) */
    var scrollTimer;
    viewport.addEventListener('scroll', function () {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(syncUI, 80);
    }, { passive: true });

    /* 10f. Mouse drag */
    var dragging = false, dragX = 0, scrollX = 0;
    viewport.addEventListener('mousedown', function (e) {
      dragging = true; dragX = e.pageX; scrollX = viewport.scrollLeft;
      viewport.classList.add('is-dragging');
    });
    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      viewport.scrollLeft = scrollX - (e.pageX - dragX);
    });
    document.addEventListener('mouseup', function () {
      if (!dragging) return;
      dragging = false;
      viewport.classList.remove('is-dragging');
      scrollToIdx(currentIndex());
    });

    /* 10g. Keyboard */
    viewport.setAttribute('tabindex', '0');
    viewport.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft')  { e.preventDefault(); scrollToIdx(currentIndex() - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); scrollToIdx(currentIndex() + 1); }
    });

    syncUI();
  })();

  /* ──────────────────────────────────────────────
     13. NEWSLETTER POPUP
  ────────────────────────────────────────────── */
  (function () {
    var popup    = document.getElementById('nl-popup');
    var backdrop = document.getElementById('nl-popup-backdrop');
    var closeBtn = document.getElementById('nl-popup-close');
    var popupForm = document.getElementById('nl-popup-form');
    var footerForm = document.getElementById('footer-nl-form');

    if (!popup || !backdrop) return;

    // Only show once per session
    if (sessionStorage.getItem('nl-dismissed')) return;

    function openPopup() {
      popup.classList.add('is-open');
      backdrop.classList.add('is-open');
    }

    function closePopup() {
      popup.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      sessionStorage.setItem('nl-dismissed', '1');
    }

    // Trigger after scrolling 60% of the page
    function onScroll() {
      var scrolled = window.scrollY + window.innerHeight;
      var total = document.documentElement.scrollHeight;
      if (scrolled / total >= 0.6) {
        openPopup();
        window.removeEventListener('scroll', onScroll);
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });

    closeBtn && closeBtn.addEventListener('click', closePopup);
    backdrop.addEventListener('click', closePopup);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closePopup();
    });

    // Handle popup form submit
    if (popupForm) {
      popupForm.addEventListener('submit', function (e) {
        e.preventDefault();
        popupForm.innerHTML = '<p style="color:var(--blue);font:600 15px var(--body);text-align:center;padding:8px 0;">✓ Tack! Du är nu prenumerant.</p>';
        setTimeout(closePopup, 2200);
      });
    }

    // Handle footer form submit
    if (footerForm) {
      footerForm.addEventListener('submit', function (e) {
        e.preventDefault();
        footerForm.innerHTML = '<p style="color:var(--blue);font:600 14px var(--body);">✓ Tack! Välkommen som prenumerant.</p>';
      });
    }
  })();

  /* ──────────────────────────────────────────────
     12. VP SECTION — progress bar trigger on scroll
  ────────────────────────────────────────────── */
  var vpCard = document.querySelector('.vp-float-card');
  if (vpCard) {
    var vpObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.closest('.vp-stadium__photo').classList.add('vp-bar-active');
          vpObs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    vpObs.observe(vpCard);
  }

  /* ──────────────────────────────────────────────
     13. TABS (v4 restaurangtyper)
  ────────────────────────────────────────────── */
  document.querySelectorAll('.tabs').forEach(function (tabs) {
    var buttons = tabs.querySelectorAll('.tabs__btn');
    var panels  = tabs.querySelectorAll('.tabs__panel');

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-tab');

        buttons.forEach(function (b) {
          var isActive = b === btn;
          b.classList.toggle('is-active', isActive);
          b.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });

        panels.forEach(function (p) {
          p.classList.toggle('is-active', p.getAttribute('data-panel') === key);
        });
      });
    });
  });

})();
