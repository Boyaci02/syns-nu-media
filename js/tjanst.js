/* ============================================================
   TJÄNSTESIDA — rörelse för mallen (Emanuel 29/11 2026)
   Rubriker ord för ord, hero-lager i olika takt, videor som bara
   spelar i bild, staplade kort och siffror som tickar.
   Allt stängs av vid prefers-reduced-motion. Innehållet är synligt
   från början i HTML; skriptet döljer det bara precis innan det visas.
   ============================================================ */
(function () {
  'use strict';
  var lugn = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var harIO = 'IntersectionObserver' in window;

  /* 1. Rubriker ord för ord (stagger 60 ms) */
  function delaOrd(rubrik) {
    rubrik.setAttribute('aria-label', rubrik.textContent.replace(/\s+/g, ' ').trim());
    var n = 0;
    function behandla(nod) {
      Array.prototype.slice.call(nod.childNodes).forEach(function (barn) {
        if (barn.nodeType === 3) {
          var frag = document.createDocumentFragment();
          barn.textContent.split(/(\s+)/).forEach(function (bit) {
            if (!bit) return;
            if (/^\s+$/.test(bit)) { frag.appendChild(document.createTextNode(' ')); return; }
            var ytter = document.createElement('span'); ytter.className = 'ord'; ytter.setAttribute('aria-hidden', 'true');
            var inre = document.createElement('span'); inre.textContent = bit; inre.style.setProperty('--od', (n++ * 60) + 'ms');
            ytter.appendChild(inre); frag.appendChild(ytter);
          });
          barn.parentNode.replaceChild(frag, barn);
        } else if (barn.nodeType === 1) {
          behandla(barn);
        }
      });
    }
    behandla(rubrik);
  }

  var rubriker = Array.prototype.slice.call(document.querySelectorAll('[data-ord]'));
  if (!lugn) {
    rubriker.forEach(delaOrd);
    var visa = function (el) { el.classList.add('is-ute'); };
    var hero = document.querySelector('.tj-hero [data-ord]');
    if (hero) requestAnimationFrame(function () { requestAnimationFrame(function () { visa(hero); }); });
    if (harIO) {
      var ioOrd = new IntersectionObserver(function (poster) {
        poster.forEach(function (p) { if (p.isIntersecting) { visa(p.target); ioOrd.unobserve(p.target); } });
      }, { threshold: 0.2, rootMargin: '0px 0px -40px 0px' });
      rubriker.forEach(function (r) { if (r !== hero) ioOrd.observe(r); });
    }
    /* Skyddsnät: ingenting får fastna osynligt */
    setTimeout(function () { rubriker.forEach(function (r) { if (r.getBoundingClientRect().top < window.innerHeight) visa(r); }); }, 2500);
    window.addEventListener('scroll', function skydd() {
      rubriker.forEach(function (r) { if (r.getBoundingClientRect().top < window.innerHeight * 0.9) visa(r); });
    }, { passive: true });
    if (!harIO) rubriker.forEach(visa);
  }

  /* 2. Videor: spelar bara när de syns, laddas först då (preload="none") */
  var videor = Array.prototype.slice.call(document.querySelectorAll('.tj video'));
  if (lugn) {
    videor.forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
  } else if (harIO) {
    var ioVid = new IntersectionObserver(function (poster) {
      poster.forEach(function (p) {
        var v = p.target;
        if (p.isIntersecting) { var lov = v.play(); if (lov && lov.catch) lov.catch(function () {}); }
        else if (!v.paused) v.pause();
      });
    }, { threshold: 0.15 });
    videor.forEach(function (v) { ioVid.observe(v); });
  } else {
    videor.forEach(function (v) { v.play && v.play(); });
  }

  if (lugn) return;

  /* 3. Hero-lager i olika takt + 4. staplade kort som krymper när nästa lägger sig över */
  var lager = Array.prototype.slice.call(document.querySelectorAll('[data-lager]'));
  var heroEl = document.querySelector('.tj-hero');
  var kort = Array.prototype.slice.call(document.querySelectorAll('.tj-kort'));
  var mobil = window.matchMedia('(max-width: 768px)');
  var vantar = false;

  function uppdatera() {
    vantar = false;
    var y = window.scrollY || window.pageYOffset;
    if (heroEl && y < heroEl.offsetHeight + 200) {
      var faktor = mobil.matches ? 0.55 : 1;
      lager.forEach(function (el) {
        var v = parseFloat(el.getAttribute('data-lager')) || 0;
        el.style.transform = 'translate3d(0,' + (y * v * faktor).toFixed(1) + 'px,0)';
      });
    }
    if (!kort.length) return;
    var maxKrymp = mobil.matches ? 0.04 : 0.07;
    for (var i = 0; i < kort.length - 1; i++) {
      var nu = kort[i].getBoundingClientRect();
      var nasta = kort[i + 1].getBoundingClientRect();
      var hojd = Math.max(1, nu.height);
      /* 0 när nästa kort ligger en korthöjd under, 1 när det täcker */
      var p = Math.min(1, Math.max(0, 1 - (nasta.top - nu.top) / hojd));
      var yta = kort[i].firstElementChild;
      yta.style.transform = p > 0 ? 'scale(' + (1 - p * maxKrymp).toFixed(4) + ')' : '';
    }
  }
  function begar() { if (!vantar) { vantar = true; requestAnimationFrame(uppdatera); } }
  window.addEventListener('scroll', begar, { passive: true });
  window.addEventListener('resize', begar);
  uppdatera();

  /* 5. Siffror som tickar upp (svenskt decimalkomma) */
  var tal = Array.prototype.slice.call(document.querySelectorAll('[data-tal]'));
  /* Svenskt decimalkomma och mellanslag som tusentalsavgränsare (1 000) */
  function format(n, dec) {
    var delar = n.toFixed(dec).split('.');
    delar[0] = delar[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return delar.join(',');
  }
  function ticka(el) {
    var mal = parseFloat(el.getAttribute('data-tal'));
    var dec = parseInt(el.getAttribute('data-dec') || '0', 10);
    var start = performance.now(), tid = 1500;
    function steg(nu) {
      var t = Math.min(1, (nu - start) / tid);
      var e = 1 - Math.pow(1 - t, 4);
      el.textContent = format(mal * e, dec);
      if (t < 1) requestAnimationFrame(steg); else el.textContent = format(mal, dec);
    }
    requestAnimationFrame(steg);
  }
  if (harIO && tal.length) {
    var ioTal = new IntersectionObserver(function (poster) {
      poster.forEach(function (p) { if (p.isIntersecting) { ioTal.unobserve(p.target); ticka(p.target); } });
    }, { threshold: 0.6 });
    tal.forEach(function (el) { ioTal.observe(el); });
  }
})();
