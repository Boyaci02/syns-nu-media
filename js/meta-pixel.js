/* Meta-pixel + Conversion API (Jakob 16/12 2026). Pixel i webbläsaren, samma händelse skickas
   från servern via /api/meta-capi med samma event_id så Meta kan dubblettrensa. */
(function () {
  var PIXEL_ID = '805665798275977';
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');

  function nyttId() {
    return 'ev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function skickaServer(namn, id) {
    try {
      var data = JSON.stringify({ event_name: namn, event_id: id, event_source_url: location.href });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/meta-capi', new Blob([data], { type: 'application/json' }));
      } else {
        fetch('/api/meta-capi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data, keepalive: true });
      }
    } catch (e) {}
  }
  // id är valfritt: tacksidan skickar ett eget (lead-<token>) så att samma inskick aldrig räknas två gånger
  window.synsTrack = function (namn, id) {
    id = id || nyttId();
    fbq('track', namn, {}, { eventID: id });
    skickaServer(namn, id);
  };
  fbq('init', PIXEL_ID);
  window.synsTrack('PageView');
})();
