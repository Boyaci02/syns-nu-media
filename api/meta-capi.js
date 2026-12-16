// Meta Conversion API (Jakob 16/12 2026). Tar emot händelser från js/meta-pixel.js och skickar dem
// server-till-server till Meta med samma event_id som pixeln. Nyckeln ligger bara i Vercels miljö:
// META_CAPI_TOKEN. Under testet sätts META_TEST_EVENT_CODE; ta bort den när Jakob godkänt testet.
const PIXEL_ID = '805665798275977';
const TILLATNA = new Set(['PageView', 'Lead', 'Contact']);

function kaka(header, namn) {
  const m = (header || '').match(new RegExp('(?:^|;\\s*)' + namn + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : undefined;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).end(); return; }
  const token = process.env.META_CAPI_TOKEN;
  if (!token) { res.status(204).end(); return; }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const namn = String(body.event_name || '');
  if (!TILLATNA.has(namn)) { res.status(400).json({ error: 'okänd händelse' }); return; }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || undefined;
  const user_data = {
    client_ip_address: ip,
    client_user_agent: req.headers['user-agent'],
    fbp: kaka(req.headers.cookie, '_fbp'),
    fbc: kaka(req.headers.cookie, '_fbc'),
  };
  const payload = {
    data: [{
      event_name: namn,
      event_time: Math.floor(Date.now() / 1000),
      event_id: String(body.event_id || '').slice(0, 64) || undefined,
      event_source_url: String(body.event_source_url || '').slice(0, 500) || undefined,
      action_source: 'website',
      user_data,
    }],
  };
  if (process.env.META_TEST_EVENT_CODE) payload.test_event_code = process.env.META_TEST_EVENT_CODE;

  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({}));
    res.status(r.ok ? 200 : 502).json(r.ok ? { ok: true, events_received: j.events_received } : { ok: false, error: j.error && j.error.message });
  } catch (e) {
    res.status(502).json({ ok: false });
  }
};
