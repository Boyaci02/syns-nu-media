/* Kundcase-karusellen på startsidan (.kc, Emanuel 29/11 2026).
   Pilarna flyttar ett kort i taget och släcks vid ändarna. Med mus kan man dra raden;
   pekskärm och styrplatta rullar den inbyggt. */
(function () {
  var spar = document.getElementById('kc-spar');
  if (!spar) return;
  var sek = spar.closest('.kc');
  var prev = sek.querySelector('[data-kc-prev]');
  var next = sek.querySelector('[data-kc-next]');
  var lugn = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function steg() {
    var item = spar.querySelector('.kc-item');
    if (!item) return spar.clientWidth;
    var gap = parseFloat(getComputedStyle(spar).columnGap) || 0;
    return item.getBoundingClientRect().width + gap;
  }
  function uppdatera() {
    var max = spar.scrollWidth - spar.clientWidth - 2;
    prev.disabled = spar.scrollLeft <= 2;
    next.disabled = spar.scrollLeft >= max;
  }
  function flytta(riktning) {
    spar.scrollBy({ left: riktning * steg(), behavior: lugn ? 'auto' : 'smooth' });
  }
  prev.addEventListener('click', function () { flytta(-1); });
  next.addEventListener('click', function () { flytta(1); });
  spar.addEventListener('scroll', function () { window.requestAnimationFrame(uppdatera); }, { passive: true });
  window.addEventListener('resize', uppdatera);
  uppdatera();

  // Dra med mus (bara mus, så pekskärmens egen rullning lämnas i fred)
  var start = 0, startLeft = 0, drar = false, flyttat = false;
  spar.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drar = true; flyttat = false; start = e.clientX; startLeft = spar.scrollLeft;
  });
  window.addEventListener('pointermove', function (e) {
    if (!drar) return;
    var dx = e.clientX - start;
    if (!flyttat && Math.abs(dx) > 5) { flyttat = true; spar.classList.add('is-drar'); }
    if (flyttat) spar.scrollLeft = startLeft - dx;
  });
  window.addEventListener('pointerup', function () {
    if (!drar) return;
    drar = false;
    if (!flyttat) return;
    var s = steg(), left = spar.scrollLeft;
    spar.classList.remove('is-drar');
    spar.scrollLeft = left;
    spar.scrollTo({ left: Math.round(left / s) * s, behavior: lugn ? 'auto' : 'smooth' });
  });
  spar.addEventListener('click', function (e) {
    if (flyttat) { e.preventDefault(); e.stopPropagation(); flyttat = false; }
  }, true);
  spar.addEventListener('dragstart', function (e) { e.preventDefault(); });
})();
