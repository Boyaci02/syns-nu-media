/* Tacksidan: skickar Lead till Meta (pixel + Conversion API) en gång per inskick (Jakob 16/12 2026).
   Formuläret lägger en engångsbiljett i sessionStorage först när KK:s webhook svarat OK
   (js/lead.js tillTack). Här förbrukas den direkt, så en omladdning, bakåtknapp eller ett
   direktbesök på /tack räknas inte. Biljetten blir också event_id, så pixel och server
   dubblettrensas mot varandra hos Meta. Laddas med defer efter js/meta-pixel.js. */
(function () {
  var biljett = null;
  try {
    biljett = sessionStorage.getItem('syns-lead');
    sessionStorage.removeItem('syns-lead');
  } catch (e) {}
  if (!biljett || !/^[a-z0-9]{6,32}$/.test(biljett)) return;
  if (typeof window.synsTrack === 'function') window.synsTrack('Lead', 'lead-' + biljett);
})();
