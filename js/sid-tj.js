/* Tjänstesidorna i Vekst-stil (Emanuel 30/11 2026): videorna i panelen
   spelar bara när de syns och laddas först då. Vid prefers-reduced-motion
   står de stilla på sin affischbild. */
(function () {
  'use strict';
  var videor = Array.prototype.slice.call(document.querySelectorAll('.sid-tj video'));
  if (!videor.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    videor.forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
    return;
  }
  function spela(v) { var lov = v.play(); if (lov && lov.catch) lov.catch(function () {}); }
  if (!('IntersectionObserver' in window)) { videor.forEach(spela); return; }
  var io = new IntersectionObserver(function (poster) {
    poster.forEach(function (p) {
      if (p.isIntersecting) spela(p.target);
      else if (!p.target.paused) p.target.pause();
    });
  }, { threshold: 0.15 });
  videor.forEach(function (v) { io.observe(v); });
})();
