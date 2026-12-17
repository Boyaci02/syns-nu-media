/* Fast CTA-knapp på mobil (Jakob 17/12 2026), markup från verktyg/cta_rader.py.
   Visas när besökaren scrollat förbi heron. Göms när formuläret (data-dolj), kontaktbandet
   eller sidfoten syns, när mobilmenyn är öppen, när ett fält har fokus (tangentbordet uppe)
   och när startsidans analysruta ligger framme, så att den aldrig täcker något av det. */
(function () {
  var bar = document.querySelector('[data-cta-mobil]');
  if (!bar) return;
  var mal = [];
  (bar.getAttribute('data-dolj') || '').split(',').concat(['.fot-kontakt', 'footer']).forEach(function (s) {
    s = s.trim();
    var el = s && document.querySelector(s);
    if (el && mal.indexOf(el) < 0) mal.push(el);
  });
  var synliga = [];
  var popup = document.getElementById('seoPopup');
  var falt = false;

  function uppdatera() {
    var visa = window.scrollY > window.innerHeight * 0.85 &&
      synliga.length === 0 &&
      !falt &&
      !document.body.classList.contains('meny-oppen') &&
      !(popup && popup.classList.contains('seo-popup--visible'));
    bar.classList.toggle('is-synlig', visa);
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (poster) {
      poster.forEach(function (p) {
        var i = synliga.indexOf(p.target);
        if (p.isIntersecting && i < 0) synliga.push(p.target);
        if (!p.isIntersecting && i >= 0) synliga.splice(i, 1);
      });
      uppdatera();
    });
    mal.forEach(function (el) { io.observe(el); });
  }
  if ('MutationObserver' in window) {
    var mo = new MutationObserver(uppdatera);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    if (popup) mo.observe(popup, { attributes: true, attributeFilter: ['class'] });
  }
  var vantar = false;
  window.addEventListener('scroll', function () {
    if (vantar) return;
    vantar = true;
    requestAnimationFrame(function () { vantar = false; uppdatera(); });
  }, { passive: true });
  document.addEventListener('focusin', function (e) {
    if (e.target.matches && e.target.matches('input, textarea, select')) { falt = true; uppdatera(); }
  });
  document.addEventListener('focusout', function () { falt = false; setTimeout(uppdatera, 50); });
  uppdatera();
})();
