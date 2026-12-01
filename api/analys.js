/* Hemsideanalysen (synsnumedia.se/hemsida-analys), backend. Emanuel 1/12 2026.
   Allt som visas i analysen mäts här, ingenting hittas på. Saknas en källa
   returneras status "fel"/"ej_hittad" och sidan säger "kunde inte hämtas".

   GET /api/analys?del=<del>&url=<https://...>
     del=psi-mobil | psi-dator   Google PageSpeed Insights (Lighthouse + CrUX-fältdata)
     del=sajt                    hämtar hemsidans HTML och kontrollerar innehållet
     del=google&namn=..&ort=..&tel=..&url=..
                                 Google-företagsprofilen (Places API New) + restauranger i närheten

   Nycklar ligger bara som miljövariabler i Vercel: PAGESPEED_API_KEY, PLACES_API_KEY.
   Cache: samma fråga inom 24 h svaras från Vercels CDN (Vercel-CDN-Cache-Control),
   plus ett minnes-cache per instans. Hastighetsspärr per IP i minnet per instans.
   Places har dessutom ett dagstak på 30 sökningar i Google Cloud (gratisnivån). */

const dns = require('dns').promises;
const net = require('net');

const DYGN = 24 * 60 * 60 * 1000;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 SynsNuAnalys/2.0 (+https://www.synsnumedia.se/hemsida-analys)';

/* ---------------- cache + spärr (per instans) ---------------- */
const minne = new Map();
function cacheHamta(k) {
  const v = minne.get(k);
  if (!v) return null;
  if (Date.now() - v.t > DYGN) { minne.delete(k); return null; }
  return v.d;
}
function cacheSpara(k, d) {
  if (minne.size > 300) minne.delete(minne.keys().next().value);
  minne.set(k, { t: Date.now(), d });
}

const sparr = new Map();
const GRANS = { 'psi-mobil': 12, 'psi-dator': 12, sajt: 12, google: 8 }; // per IP och timme
function spärrad(ip, del) {
  const k = ip + '|' + del;
  const nu = Date.now();
  const lista = (sparr.get(k) || []).filter((t) => nu - t < 60 * 60 * 1000);
  if (lista.length >= (GRANS[del] || 10)) { sparr.set(k, lista); return true; }
  lista.push(nu);
  sparr.set(k, lista);
  if (sparr.size > 5000) sparr.delete(sparr.keys().next().value);
  return false;
}

/* ---------------- hjälpare ---------------- */
function normalUrl(raw) {
  if (!raw || typeof raw !== 'string' || raw.length > 300) return null;
  let s = raw.trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host.endsWith('.local') || host.endsWith('.internal') || host === 'localhost') return null;
  if (net.isIP(host)) return null;
  u.hash = '';
  return u.protocol + '//' + host + (u.port ? ':' + u.port : '') + (u.pathname === '/' ? '/' : u.pathname.replace(/\/+$/, '')) + (u.search || '');
}

function privatIp(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
  }
  const l = ip.toLowerCase();
  return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:');
}

async function sakerVard(host) {
  try {
    const svar = await dns.lookup(host, { all: true });
    return svar.length > 0 && svar.every((a) => !privatIp(a.address));
  } catch (e) { return false; }
}

// Hämtar en sida med manuella omdirigeringar (varje steg kontrolleras mot interna adresser)
async function hamta(url, { max = 3 * 1024 * 1024, tid = 12000 } = {}) {
  let nu = url;
  const kedja = [];
  for (let i = 0; i < 6; i++) {
    const u = new URL(nu);
    if (!/^https?:$/.test(u.protocol) || net.isIP(u.hostname) || !(await sakerVard(u.hostname))) {
      throw Object.assign(new Error('otillaten'), { kod: 'otillaten' });
    }
    const start = Date.now();
    const res = await fetch(nu, {
      redirect: 'manual',
      signal: AbortSignal.timeout(tid),
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'sv-SE,sv;q=0.9,en;q=0.6' }
    });
    const ms = Date.now() - start;
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      kedja.push({ url: nu, status: res.status });
      nu = new URL(res.headers.get('location'), nu).toString();
      continue;
    }
    // läs med storleksgräns
    const reader = res.body ? res.body.getReader() : null;
    const delar = [];
    let storlek = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        storlek += value.length;
        if (storlek > max) { try { await reader.cancel(); } catch (e) {} break; }
        delar.push(value);
      }
    }
    const buf = Buffer.concat(delar.map((d) => Buffer.from(d)));
    return { status: res.status, url: nu, headers: res.headers, text: buf.toString('utf8'), bytes: storlek, ms, kedja };
  }
  throw Object.assign(new Error('for manga omdirigeringar'), { kod: 'omdirigering' });
}

function ipFran(req) {
  const xf = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || req.headers['x-real-ip'] || 'okand';
}

function avkoda(s) {
  return String(s || '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—')
    .replace(/&aring;/g, 'å').replace(/&auml;/g, 'ä').replace(/&ouml;/g, 'ö')
    .replace(/&Aring;/g, 'Å').replace(/&Auml;/g, 'Ä').replace(/&Ouml;/g, 'Ö').replace(/&copy;/g, '©')
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)));
}

function synligText(html) {
  return avkoda(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d|tr|section|article|footer|header)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t\f\v\r]+/g, ' ').replace(/\n\s*/g, '\n').trim();
}

function attr(tagg, namn) {
  const m = tagg.match(new RegExp('\\s' + namn + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
  return m ? avkoda(m[2] != null ? m[2] : m[3] != null ? m[3] : m[4]) : null;
}

function meta(html, nyckel) {
  const taggar = html.match(/<meta\b[^>]*>/gi) || [];
  for (const t of taggar) {
    const n = (attr(t, 'name') || attr(t, 'property') || '').toLowerCase();
    if (n === nyckel) return (attr(t, 'content') || '').trim();
  }
  return null;
}

function lankar(html, bas) {
  const ut = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) && ut.length < 800) {
    const href = attr(m[1], 'href');
    if (!href) continue;
    let abs = null;
    try { abs = new URL(href, bas).toString(); } catch (e) {}
    const text = synligText(m[2]).replace(/\s+/g, ' ').slice(0, 120);
    const aria = attr(m[1], 'aria-label') || attr(m[1], 'title') || '';
    ut.push({ href, abs, text: (text || aria).trim() });
  }
  return ut;
}

function jsonLd(html) {
  const typer = new Set();
  const noder = [];
  const re = /<script[^>]+type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  function gå(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(gå); return; }
    if (n['@type']) {
      [].concat(n['@type']).forEach((t) => typer.add(String(t)));
      noder.push(n);
    }
    if (n['@graph']) gå(n['@graph']);
  }
  while ((m = re.exec(html))) {
    try { gå(JSON.parse(m[1].trim())); } catch (e) { /* trasig JSON-LD räknas inte */ }
  }
  return { typer: [...typer], noder };
}

const LOKALA_TYPER = /^(Restaurant|FoodEstablishment|LocalBusiness|CafeOrCoffeeShop|FastFoodRestaurant|BarOrPub|Bakery|IceCreamShop|Winery|Brewery|Distillery|HairSalon|BeautySalon|HealthAndBeautyBusiness|Store)$/;

const BESTALLNING = [
  ['Qopla', /qopla\./i], ['Foodora', /foodora\./i], ['Wolt', /wolt\.com/i], ['Uber Eats', /ubereats\.com/i],
  ['Bolt Food', /bolt\.eu|food\.bolt/i], ['Onlinepizza', /onlinepizza\.se/i], ['Just Eat', /just-eat\.|justeat\./i],
  ['Caspeco', /caspeco\..*(order|takeaway)/i], ['Weiq', /weiq\./i], ['Truckster', /truckster/i], ['Munu', /munu\.shop|munuorder/i],
  ['Grafana Order', /order\.grafana/i], ['Dinnerbooking Takeaway', /takeaway\.dinnerbooking/i]
];
const BOKNING = [
  ['WaiterAid', /waiteraid\./i], ['BokaBord', /bokabord\.se/i], ['TheFork', /thefork\.|lafourchette/i],
  ['Quandoo', /quandoo\./i], ['ResDiary', /resdiary\./i], ['SevenRooms', /sevenrooms\./i], ['OpenTable', /opentable\./i],
  ['Caspeco', /caspeco\..*(boka|book|table)|booking\.caspeco/i], ['Tablein', /tablein\./i], ['Dinnerbooking', /dinnerbooking\./i],
  ['Superb', /superbexperience|book\.superb/i], ['Eat App', /eatapp\.co/i], ['Bokadirekt', /bokadirekt\.se/i], ['Timma', /timma\.se/i]
];
const SOCIALA = [['Instagram', /instagram\.com/i], ['Facebook', /facebook\.com|fb\.com/i], ['TikTok', /tiktok\.com/i]];

const DAG = '(måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag|mån|tis|ons|tors?|fre|lör|sön|vardagar|helger|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)';
const TID = '([01]?\\d|2[0-4])([:.][0-5]\\d)?\\s*(-|–|—|till)\\s*([01]?\\d|2[0-4])([:.][0-5]\\d)?';
const OPPET_RE = new RegExp(DAG + '[^\\n\\d]{0,30}' + TID, 'i');
const TEL_RE = /(?:\+46|0046|\b0)\s?(?:\(0\)\s?)?\d{1,3}(?:\s?[-–]?\s?\d{2,3}){2,3}\b/;
const POSTNR_RE = /\b(\d{3}\s?\d{2})\s+([A-ZÅÄÖ][a-zåäöé]+(?:[\s-][A-ZÅÄÖ][a-zåäöé]+)?)/;
const POSTNR_ALLA = new RegExp(POSTNR_RE.source, 'g');
const INTE_ORT = /^(välkommen|galleri|meny|menyn|hem|om|kontakt|boka|öppet|öppettider|lunch|pizza|pizzor|telefon|tel|ring|email|mejl|adress|hitta|vi|vår|våra|här|order|beställ|kr|sek|pris)$/i;
function hittaPostort(t) {
  let m;
  POSTNR_ALLA.lastIndex = 0;
  while ((m = POSTNR_ALLA.exec(t))) {
    const forsta = m[2].split(/[\s-]/)[0];
    const fore = t.slice(Math.max(0, m.index - 40), m.index);
    if (!/[A-Za-zÅÄÖåäö]{3,}\.?\s+\d+\s?[A-Za-z]?\s*,?\s*$/.test(fore)) continue; // gatuadress måste stå före
    if (!INTE_ORT.test(forsta)) return { hel: m[0], ort: INTE_ORT.test(m[2].split(/[\s-]/)[1] || '') ? forsta : m[2] };
  }
  return null;
}
const BILD_RE = /\.(jpe?g|png|webp|gif|avif)(\?|$)/i;
const GATA_RE = /[A-ZÅÄÖ][a-zåäöé]+(?:gatan|vägen|torget|gränd|allén|plan|backen|stigen|leden|gata|väg|torg)\s+\d+/;
const PRIS_RE = /\b\d{2,4}(?:[.,]\d{2})?\s?(?:kr\b|:-|sek\b)/gi;

function hittaPlattform(html, headers) {
  const gen = (meta(html, 'generator') || '').toLowerCase();
  const tester = [
    ['WordPress', gen.includes('wordpress') || /wp-content|wp-includes/i.test(html)],
    ['Wix', gen.includes('wix') || /static\.wixstatic\.com|wix-bolt|_wixCIDX/i.test(html)],
    ['Squarespace', gen.includes('squarespace') || /static1\.squarespace\.com/i.test(html)],
    ['Webflow', gen.includes('webflow') || /data-wf-page|webflow\.js/i.test(html)],
    ['Shopify', /cdn\.shopify\.com/i.test(html)],
    ['Joomla', gen.includes('joomla')],
    ['Jimdo', gen.includes('jimdo') || /jimdo(cdn|free)?\.com/i.test(html)],
    ['One.com Webbyggare', /onewebstatic\.com|one\.com website builder/i.test(html)],
    ['Hemsida24', /hemsida24/i.test(html)],
    ['Strikingly', /strikingly/i.test(gen + html.slice(0, 5000))],
    ['Weebly', /weebly\.com/i.test(html)],
    ['Next.js', /__NEXT_DATA__|\/_next\/static/i.test(html)],
    ['Framer', /framerusercontent\.com|framer\.com\/m\//i.test(html)]
  ];
  const hit = tester.find((t) => t[1]);
  if (hit) return hit[0];
  const server = (headers.get('x-powered-by') || '') + ' ' + (headers.get('server') || '');
  if (/vercel/i.test(server) || headers.get('x-vercel-id')) return 'egen kod på Vercel';
  return null;
}

function kontroll(id, ok, titel, detalj, varfor) {
  return { id, ok, titel, detalj: detalj || '', varfor: varfor || '' };
}

/* ---------------- del: sajt ---------------- */
async function analyseraSajt(url) {
  let sida;
  try {
    sida = await hamta(url);
  } catch (e) {
    // https misslyckades: prova http för att kunna säga vad som är fel
    if (url.startsWith('https://')) {
      try {
        const http = await hamta(url.replace(/^https:/, 'http:'));
        if (http.status < 400) {
          sida = http;
          sida.httpsTrasig = true;
        }
      } catch (e2) {}
    }
    if (!sida) {
      return { status: 'fel', orsak: e.kod === 'otillaten' ? 'Adressen går inte att kontrollera.' : 'Vi fick inget svar från hemsidan inom 12 sekunder.' };
    }
  }

  if (sida.status >= 400) {
    const blockerad = [401, 403, 429, 503].includes(sida.status) && /cloudflare|captcha|challenge|attention required/i.test(sida.text);
    return {
      status: 'fel',
      httpStatus: sida.status,
      orsak: blockerad
        ? 'Sidan stoppade vår kontroll med ett robotskydd. Googles mätning nedan fungerar ändå.'
        : 'Hemsidan svarade med felkod ' + sida.status + '.'
    };
  }

  const html = sida.text;
  const slutUrl = new URL(sida.url);
  const text = synligText(html);
  const textRen = text.replace(/\s+/g, ' ');
  const alla = lankar(html, sida.url);
  const ld = jsonLd(html);
  const lokalNod = ld.noder.find((n) => [].concat(n['@type']).some((t) => LOKALA_TYPER.test(String(t))));
  const head = (html.match(/<head[\s\S]*?<\/head>/i) || [html.slice(0, 20000)])[0];

  // https och omdirigering från http
  let httpTillHttps = null;
  if (!sida.httpsTrasig) {
    try {
      const h = await hamta('http://' + slutUrl.host + '/', { max: 200000, tid: 6000 });
      httpTillHttps = h.url.startsWith('https://');
    } catch (e) { httpTillHttps = null; }
  }
  const https = slutUrl.protocol === 'https:' && !sida.httpsTrasig;

  // titel, beskrivning, rubriker
  const titel = avkoda(((head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim());
  const beskrivning = meta(html, 'description') || '';
  const h1or = (html.match(/<h1\b[\s\S]*?<\/h1>/gi) || []).map((h) => synligText(h).replace(/\s+/g, ' ').trim()).filter(Boolean);
  const viewport = meta(html, 'viewport') || '';
  const lang = attr((html.match(/<html\b[^>]*>/i) || [''])[0], 'lang');
  const ogTitel = meta(html, 'og:title');
  const ogBesk = meta(html, 'og:description');
  const ogBild = meta(html, 'og:image');
  const robots = (meta(html, 'robots') || '').toLowerCase();
  const favicon = /<link[^>]+rel=["'][^"']*icon[^"']*["']/i.test(head);
  const kanonisk = (head.match(/<link[^>]+rel=["']canonical["'][^>]*>/i) || [])[0];

  // bilder
  const imgTaggar = html.match(/<img\b[^>]*>/gi) || [];
  const utanAlt = imgTaggar.filter((t) => attr(t, 'alt') == null).length;

  // namn och ort (till Google-sökningen)
  let namn = (lokalNod && typeof lokalNod.name === 'string' && lokalNod.name) || meta(html, 'og:site_name') || '';
  if (!namn && titel) namn = titel.split(/\s[|–—·-]\s|\s[|]\s?|:\s/)[0].trim();
  let ort = '';
  let adress = '';
  if (lokalNod && lokalNod.address) {
    const a = [].concat(lokalNod.address)[0];
    if (typeof a === 'string') adress = a;
    else if (a) { ort = a.addressLocality || ''; adress = [a.streetAddress, a.postalCode, a.addressLocality].filter(Boolean).join(', '); }
  }
  const postnr = hittaPostort(textRen);
  const gata = textRen.match(GATA_RE);
  if (!ort && postnr) ort = postnr.ort;
  if (!adress && (postnr || gata)) adress = [gata && gata[0], postnr && postnr.hel].filter(Boolean).join(', ');

  // ort ur titel, beskrivning eller rubrik när adressen inte gav någon ("... i Kungshamn", "Pizzeria Italia - Kungshamn")
  if (!ort) {
    const kandidat = [titel, beskrivning, h1or[0] || ''].join(' | ');
    const iOrt = kandidat.match(/\b(?:i|på)\s+([A-ZÅÄÖ][a-zåäöé]{2,}(?:\s[A-ZÅÄÖ][a-zåäöé]+)?)/);
    if (iOrt && !/^(Sverige|Stockholms län|Norden|Europa)$/i.test(iOrt[1]) && !INTE_ORT.test(iOrt[1])) ort = iOrt[1];
    else {
      const seg = titel.split(/\s[|–—·-]\s/).map((x) => x.trim()).slice(1).find((x) => /^[A-ZÅÄÖ][a-zåäöé]+(?:\s[A-ZÅÄÖ][a-zåäöé]+)?$/.test(x) && !/^(Hem|Startsida|Start|Home|Meny|Kontakt|Välkommen)$/i.test(x));
      if (seg && enkelt(seg) !== enkelt(namn)) ort = seg;
    }
  }

  // verksamhet: restaurang eller salong (frisör, skönhet) styr vilka kontroller som gäller
  const typText = (ld.typer.join(' ') + ' ' + titel + ' ' + beskrivning).toLowerCase();
  const salong = /hairsalon|beautysalon|healthandbeauty|frisör|frisor|barber|salong|skönhet|naglar/.test(typText) && !/restaurant|restaurang|pizzeria|sushi|burger|café|kafé/.test(typText);

  // telefon
  const telLank = alla.find((l) => /^tel:/i.test(l.href));
  const telText = textRen.match(TEL_RE);
  const telLankText = telLank && /\d{2}.*\d{2}/.test(telLank.text) && telLank.text.length < 30 ? telLank.text.trim() : '';
  const telefon = telLank ? (telLankText || decodeURIComponent(telLank.href.replace(/^tel:/i, '')).trim()) : telText ? telText[0].trim() : (lokalNod && lokalNod.telephone) || '';

  // beställning, bokning, sociala (länkar + iframes + skript)
  const iframes = (html.match(/<iframe\b[^>]*>/gi) || []).map((t) => attr(t, 'src') || '').filter(Boolean);
  const skript = (html.match(/<script\b[^>]*src=[^>]*>/gi) || []).map((t) => attr(t, 'src') || '');
  const kallor = alla.map((l) => l.abs || l.href).concat(iframes, skript);
  const bestallning = BESTALLNING.filter(([, re]) => kallor.some((h) => re.test(h))).map(([n]) => n);
  const bokning = BOKNING.filter(([, re]) => kallor.some((h) => re.test(h))).map(([n]) => n);
  const riktigLank = (l) => l.abs && !/^(#|tel:|mailto:|javascript:)/i.test(l.href) && !(new URL(l.abs).host === slutUrl.host && new URL(l.abs).pathname === slutUrl.pathname);
  const egenBestall = alla.some((l) => /beställ|order online|take ?away|avhämtning/i.test(l.text) && riktigLank(l));
  const egenBoka = alla.some((l) => /boka( ett)? bord|boka nu|bordsbokning|book a table|reservation/i.test(l.text) && riktigLank(l));
  const sociala = SOCIALA.filter(([, re]) => kallor.some((h) => re.test(h))).map(([n]) => n);

  // menyn
  const menyLankar = alla.filter((l) => /\b(meny|menyn|menu|matsedel|lunchmeny|à la carte|a la carte)\b/i.test(l.text + ' ' + l.href));
  const pdfMeny = menyLankar.some((l) => /\.pdf(\?|$)/i.test(l.href)) || alla.some((l) => /\.pdf(\?|$)/i.test(l.href) && /men[yu]|lunch|mat/i.test(l.href + l.text));
  const bildMenyLank = menyLankar.find((l) => BILD_RE.test(l.href));
  const bildMeny = !!bildMenyLank || imgTaggar.some((t) => /men[yu]/i.test((attr(t, 'alt') || '') + ' ' + (attr(t, 'src') || '')) && !/menu-icon|hamburger|menu\.svg/i.test(attr(t, 'src') || ''));
  let priser = (textRen.match(PRIS_RE) || []).length;
  let menySida = null;
  const internMeny = menyLankar.find((l) => l.abs && new URL(l.abs).host === slutUrl.host && !/\.pdf(\?|$)/i.test(l.abs) && !BILD_RE.test(l.abs) && new URL(l.abs).pathname !== slutUrl.pathname);
  let menyText = '';
  if (internMeny && priser < 6) {
    try {
      const ms = await hamta(internMeny.abs, { max: 2 * 1024 * 1024, tid: 8000 });
      if (ms.status < 400) {
        menyText = synligText(ms.text).replace(/\s+/g, ' ');
        const p2 = (menyText.match(PRIS_RE) || []).length;
        menySida = { url: ms.url, priser: p2 };
        priser = Math.max(priser, p2);
      }
    } catch (e) {}
  }
  const externMeny = menyLankar.some((l) => l.abs && new URL(l.abs).host !== slutUrl.host && !/\.pdf(\?|$)/i.test(l.abs) && !BILD_RE.test(l.abs));
  const menyFinns = menyLankar.length > 0 || priser >= 6 || pdfMeny || bildMeny;
  const menyText_ok = priser >= 6;

  // öppettider: startsidan först, annars kontaktsidan
  let oppetStart = OPPET_RE.test(textRen) || !!(lokalNod && (lokalNod.openingHours || lokalNod.openingHoursSpecification));
  let oppetAnnan = null;
  if (!oppetStart) {
    if (menyText && OPPET_RE.test(menyText)) oppetAnnan = menySida.url;
    if (!oppetAnnan) {
      const kontakt = alla.find((l) => l.abs && new URL(l.abs).host === slutUrl.host && /\b(kontakt|contact|hitta hit|besök oss|öppettider|om oss)\b/i.test(l.text + ' ' + l.href));
      if (kontakt) {
        try {
          const ks = await hamta(kontakt.abs, { max: 2 * 1024 * 1024, tid: 8000 });
          const kt = synligText(ks.text).replace(/\s+/g, ' ');
          if (ks.status < 400 && OPPET_RE.test(kt)) oppetAnnan = ks.url;
          if (!adress) { const p = hittaPostort(kt); if (p) { adress = p.hel; if (!ort) ort = p.ort; } }
        } catch (e) {}
      }
    }
  }

  // senast uppdaterad: © i sidfoten, Last-Modified, sitemap
  const ar = new Date().getFullYear();
  const copyMatch = textRen.match(/(?:©|copyright|\(c\))\s*(?:[^\d]{0,40}?)((?:19|20)\d{2})(?:\s*[-–]\s*((?:19|20)\d{2}))?/i);
  const copyAr = copyMatch ? Number(copyMatch[2] || copyMatch[1]) : null;
  const lastMod = sida.headers.get('last-modified');
  let sitemapSenast = null;
  try {
    const sm = await hamta(slutUrl.origin + '/sitemap.xml', { max: 1024 * 1024, tid: 5000 });
    if (sm.status < 400 && /<urlset|<sitemapindex/i.test(sm.text)) {
      const datum = (sm.text.match(/<lastmod>\s*([^<]+)<\/lastmod>/gi) || []).map((x) => Date.parse(x.replace(/<\/?lastmod>/gi, '').trim())).filter((d) => !isNaN(d));
      sitemapSenast = datum.length ? new Date(Math.max(...datum)).toISOString().slice(0, 10) : 'finns';
    }
  } catch (e) {}

  const ordAntal = textRen.split(/\s+/).filter((w) => /[a-zåäö]{2,}/i.test(w)).length;
  const jsRenderad = ordAntal < 60 && (/<div id=["'](root|app|__next)["']/i.test(html) || skript.length > 5);
  const faq = /vanliga frågor|frågor och svar|\bfaq\b/i.test(textRen) || ld.typer.includes('FAQPage');
  const plattform = hittaPlattform(html, sida.headers);

  const osaker = jsRenderad ? null : false; // om texten inte går att läsa säger vi inte "saknas"

  const k = [];
  // --- Synas på Google ---
  k.push(kontroll('https', https, 'Säker anslutning (https)', https ? (httpTillHttps === false ? 'Sidan har https, men http-adressen skickas inte vidare dit.' : 'Sidan laddas över https.') : 'Sidan saknar fungerande https. Webbläsaren varnar besökarna för att sidan inte är säker.', 'Google rankar osäkra sidor lägre och Chrome visar "Inte säker" i adressfältet.'));
  k.push(kontroll('titel', titel.length >= 10 && titel.length <= 70, 'Sidtitel', titel ? '"' + titel.slice(0, 90) + '" (' + titel.length + ' tecken)' : 'Sidan saknar titel.', 'Titeln är den blå rubriken i Googles sökresultat. 10–70 tecken med restaurangens namn och ort fungerar bäst.'));
  k.push(kontroll('titel-ort', ort ? titel.toLowerCase().includes(ort.toLowerCase()) : null, 'Orten står i sidtiteln', ort ? (titel.toLowerCase().includes(ort.toLowerCase()) ? 'Titeln nämner ' + ort + '.' : 'Titeln nämner inte ' + ort + '.') : 'Vi hittade ingen ort på sidan att jämföra med.', 'Den som söker "restaurang ' + (ort || 'i din stad') + '" ska känna igen dig direkt i träfflistan.'));
  k.push(kontroll('beskrivning', beskrivning.length >= 50 && beskrivning.length <= 170, 'Beskrivning i sökresultatet (meta description)', beskrivning ? '"' + beskrivning.slice(0, 160) + (beskrivning.length > 160 ? '…' : '') + '" (' + beskrivning.length + ' tecken)' : 'Saknas. Google väljer då själv en textbit från sidan.', 'Texten under titeln i Google. 50–170 tecken som säger vad ni serverar och var.'));
  k.push(kontroll('h1', h1or.length === 1 ? true : h1or.length === 0 ? osaker : true, 'Huvudrubrik (H1)', h1or.length ? (h1or.length === 1 ? '"' + h1or[0].slice(0, 90) + '"' : h1or.length + ' huvudrubriker. En räcker.') : 'Sidan saknar en huvudrubrik.', 'Rubriken berättar för Google vad sidan handlar om.'));
  k.push(kontroll('schema', !!lokalNod, 'Restaurangdata för Google (schema.org)', lokalNod ? 'Märkt som ' + [].concat(lokalNod['@type']).join(', ') + '.' : ld.typer.length ? 'Det finns strukturerad data (' + ld.typer.slice(0, 4).join(', ') + ') men ingen som säger att det är en restaurang.' : 'Ingen strukturerad data hittades.', 'Med Restaurant-märkning kan Google och AI-sök (ChatGPT, Perplexity) läsa ut adress, öppettider och meny direkt.'));
  k.push(kontroll('og', !!(ogTitel && ogBild), 'Delningsbild för sociala medier (Open Graph)', ogTitel && ogBild ? 'Titel och bild finns.' : !ogTitel && !ogBild ? 'Saknas. När någon delar länken visas ingen bild.' : !ogBild ? 'Titel finns men ingen bild.' : 'Bild finns men ingen titel.', 'Styr hur länken ser ut när den delas på Facebook, Instagram eller i ett sms.'));
  k.push(kontroll('alt', imgTaggar.length ? utanAlt / imgTaggar.length <= 0.2 : null, 'Bildtexter (alt-text)', imgTaggar.length ? (utanAlt ? utanAlt + ' av ' + imgTaggar.length + ' bilder saknar alt-text.' : 'Alla ' + imgTaggar.length + ' bilder har alt-text.') : 'Inga bilder i sidans HTML.', 'Google kan inte se bilder. Alt-texten talar om vad bilden visar, och skärmläsare läser upp den.'));
  k.push(kontroll('indexering', !/noindex/.test(robots), 'Google får visa sidan', /noindex/.test(robots) ? 'Sidan säger åt Google att INTE visa den i sökresultaten (noindex).' : 'Inget stopp för Google.', 'En kvarglömd noindex gör att sidan inte syns alls.'));
  k.push(kontroll('sitemap', sitemapSenast ? true : false, 'Webbplatskarta (sitemap.xml)', sitemapSenast ? 'Finns.' : 'Ingen sitemap.xml hittades.', 'Hjälper Google att hitta alla undersidor, till exempel menyn.'));

  // --- Gästens upplevelse ---
  k.push(kontroll('viewport', /width\s*=\s*device-width/i.test(viewport), 'Anpassad för mobilen', /width\s*=\s*device-width/i.test(viewport) ? 'Sidan säger åt mobilen att visa den i rätt storlek.' : 'Mobilinställningen (viewport) saknas. Sidan visas förminskad på mobilen.', 'De flesta som letar restaurang gör det i mobilen.'));
  const M = salong ? { finns: 'Prislistan finns på sidan', text: 'Priserna går att läsa som text', ord: 'prislista', varfor: 'Priserna är det kunderna letar efter först.' }
    : { finns: 'Menyn finns på sidan', text: 'Menyn går att läsa som text', ord: 'meny', varfor: 'Menyn är det gästerna letar efter först.' };
  k.push(kontroll('meny', menyFinns ? true : osaker, M.finns, menyFinns ? (bildMenyLank ? 'Länk till ' + M.ord + 'n hittad, men den är en bild (' + bildMenyLank.href.split('/').pop().slice(0, 40) + ').' : menyLankar.length ? 'Länk till ' + M.ord + 'n hittad' + (menySida ? ' (' + new URL(menySida.url).pathname + ')' : '') + '.' : 'Priserna ligger direkt på startsidan.') : 'Vi hittade ingen ' + M.ord + ' eller länk till en ' + M.ord + '.', M.varfor));
  k.push(kontroll('meny-text', menyFinns ? (menyText_ok ? true : (pdfMeny || bildMeny || externMeny) ? false : (jsRenderad ? null : false)) : null, M.text, menyText_ok ? priser + ' priser hittade som vanlig text.' : pdfMeny ? 'Den ligger som PDF. Den är svår att läsa i mobilen och Google läser den sämre.' : bildMeny ? 'Den ligger som bild. Google kan inte läsa priserna och den går inte att söka i.' : externMeny ? 'Den ligger på en annan sajt, inte på din egen.' : 'Vi hittade inga priser i text.', 'Priser i text går att läsa i mobilen, söka på i Google och citeras av AI-sök.'));
  if (salong) {
    const tidbok = bokning.length || alla.some((l) => /boka tid|boka nu|book now|tidsbokning/i.test(l.text));
    k.push(kontroll('handling', !!tidbok, 'Boka tid online', bokning.length ? 'Bokning via ' + bokning.join(', ') + '.' : tidbok ? 'Det finns en bokningsknapp.' : 'Ingen onlinebokning hittades.', 'Kunder som kan boka själva när det passar dem bokar oftare.'));
  } else {
    const delar = [];
    if (bestallning.length) delar.push('Beställning via ' + bestallning.join(', ') + '.');
    else if (egenBestall) delar.push('Det finns en beställningsknapp.');
    if (bokning.length) delar.push('Bordsbokning via ' + bokning.join(', ') + '.');
    else if (egenBoka) delar.push('Det finns en bokningsknapp.');
    k.push(kontroll('handling', delar.length > 0, 'Beställa eller boka direkt', delar.length ? delar.join(' ') : 'Ingen länk för att beställa mat eller boka bord hittades.', 'En tydlig knapp för att beställa eller boka gör en besökare till en gäst direkt.'));
  }
  k.push(kontroll('oppettider', oppetStart ? true : oppetAnnan ? false : osaker, 'Öppettider på startsidan', oppetStart ? 'Öppettider finns på startsidan.' : oppetAnnan ? 'Öppettiderna ligger på ' + new URL(oppetAnnan).pathname + ' men inte på startsidan.' : 'Vi hittade inga öppettider.', '"Har de öppet nu?" är en av de vanligaste frågorna. Svaret ska synas direkt.'));
  k.push(kontroll('telefon', telLank ? true : telefon ? true : osaker, 'Telefonnummer', telLank ? telefon + ' (går att trycka på i mobilen).' : telefon ? telefon + ', men inte som tryckbar länk.' : 'Inget telefonnummer hittades.', 'Många vill ringa och fråga eller beställa.'));
  k.push(kontroll('adress', adress ? true : osaker, 'Adress', adress || 'Ingen adress hittades.', 'Adressen behövs för vägbeskrivning och för att Google ska koppla sidan till rätt plats.'));
  k.push(kontroll('sociala', sociala.length ? true : false, 'Länkar till sociala medier', sociala.length ? sociala.join(', ') + '.' : 'Inga länkar till Instagram, Facebook eller TikTok.', 'Gäster vill se maten och stämningen innan de kommer.'));
  k.push(kontroll('favicon', favicon, 'Ikon i webbläsarfliken (favicon)', favicon ? 'Finns.' : 'Saknas.', 'Liten detalj, men den syns i fliken, bokmärken och i Googles mobilträffar.'));
  const smDatum = sitemapSenast && sitemapSenast !== 'finns' ? Date.parse(sitemapSenast) : NaN;
  k.push(kontroll('uppdaterad', copyAr ? copyAr >= ar - 1 : !isNaN(smDatum) ? Date.now() - smDatum < 365 * DYGN : null, 'Ser uppdaterad ut', copyAr ? 'Sidfoten säger © ' + copyAr + '.' + (sitemapSenast && sitemapSenast !== 'finns' ? ' Senaste ändring i webbplatskartan: ' + sitemapSenast + '.' : '') : (sitemapSenast && sitemapSenast !== 'finns' ? 'Senaste ändring i webbplatskartan: ' + sitemapSenast + '.' : 'Inget årtal eller datum att gå på.'), 'Ett gammalt årtal i sidfoten får gäster att undra om öppettider och priser stämmer.'));
  k.push(kontroll('faq', faq, 'Vanliga frågor (FAQ)', faq ? 'Finns.' : 'Ingen FAQ hittades.', 'Svar på parkering, allergier och barnstolar hjälper gäster och plockas upp av Google och AI-sök.'));

  return {
    status: 'ok',
    url: sida.url,
    httpStatus: sida.status,
    svarstidMs: sida.ms,
    htmlKb: Math.round(sida.bytes / 1024),
    plattform,
    jsRenderad,
    verksamhet: salong ? 'salong' : 'restaurang',
    fakta: { titel, beskrivning, h1: h1or[0] || '', namn: String(namn).slice(0, 80), ort, adress, telefon, bestallning, bokning, sociala, lang: lang || '', kanonisk: !!kanonisk, copyAr, sitemapSenast, lastModified: lastMod || null, ordAntal, bilder: imgTaggar.length },
    kontroller: k
  };
}

/* ---------------- del: PageSpeed ---------------- */
// Ord som restaurangägare förstår. Saknas ett id används Googles egen svenska rubrik.
const PSI_SV = {
  'render-blocking-resources': 'Filer stoppar sidan från att visas',
  'render-blocking-insight': 'Filer stoppar sidan från att visas',
  'uses-optimized-images': 'Bilderna är tyngre än de behöver vara',
  'modern-image-formats': 'Bilderna är tyngre än de behöver vara',
  'uses-responsive-images': 'Mobilen laddar bilder i datorstorlek',
  'image-delivery-insight': 'Bilderna är tyngre än de behöver vara',
  'offscreen-images': 'Bilder längre ner laddas direkt i stället för när man skrollar dit',
  'unused-javascript': 'Sidan laddar kod som aldrig används',
  'unused-css-rules': 'Sidan laddar stilmallar som aldrig används',
  'server-response-time': 'Servern svarar långsamt',
  'document-latency-insight': 'Servern svarar långsamt',
  'total-byte-weight': 'Sidan är tung att ladda ner',
  'uses-text-compression': 'Filerna skickas utan komprimering',
  'uses-long-cache-ttl': 'Återkommande besökare får ladda ner allt igen',
  'cache-insight': 'Återkommande besökare får ladda ner allt igen',
  'font-display': 'Texten är osynlig medan typsnittet laddas',
  'font-display-insight': 'Texten är osynlig medan typsnittet laddas',
  'lcp-discovery-insight': 'Den största bilden hittas för sent',
  'prioritize-lcp-image': 'Den största bilden hittas för sent',
  'lcp-lazy-loaded': 'Den största bilden laddas för sent',
  'largest-contentful-paint-element': 'Det största elementet tar lång tid att visas',
  'lcp-phases-insight': 'Det största elementet tar lång tid att visas',
  'unsized-images': 'Bilder saknar storlek, så sidan hoppar när den laddar',
  'cls-culprits-insight': 'Sidan hoppar medan den laddar',
  'layout-shifts': 'Sidan hoppar medan den laddar',
  'redirects': 'Besökaren skickas runt mellan flera adresser innan sidan visas',
  'third-party-summary': 'Externa tjänster (spårning, chatt, widgets) gör sidan långsam',
  'third-parties-insight': 'Externa tjänster (spårning, chatt, widgets) gör sidan långsam',
  'mainthread-work-breakdown': 'Telefonen får jobba hårt för att visa sidan',
  'bootup-time': 'Mycket JavaScript att köra innan sidan svarar',
  'dom-size': 'Sidan är uppbyggd av väldigt många delar',
  'dom-size-insight': 'Sidan är uppbyggd av väldigt många delar',
  'legacy-javascript': 'Gammal kod skickas till moderna mobiler',
  'legacy-javascript-insight': 'Gammal kod skickas till moderna mobiler',
  'duplicated-javascript': 'Samma kod laddas flera gånger',
  'duplicated-javascript-insight': 'Samma kod laddas flera gånger',
  'efficient-animated-content': 'Animerade GIF-bilder gör sidan tung',
  'uses-rel-preconnect': 'Anslutningar till andra servrar startar för sent',
  'network-dependency-tree-insight': 'Filer laddas i en lång kedja efter varandra',
  'forced-reflow-insight': 'Koden tvingar sidan att räkna om layouten',
  'viewport-insight': 'Sidan är inte inställd för mobilen',
  'color-contrast': 'Text som är svår att läsa mot bakgrunden',
  'image-alt': 'Bilder saknar beskrivande text',
  'link-name': 'Länkar saknar text som säger vart de leder',
  'button-name': 'Knappar saknar text för skärmläsare',
  'label': 'Formulärfält saknar etikett',
  'heading-order': 'Rubrikerna ligger i fel ordning',
  'html-has-lang': 'Sidan säger inte vilket språk den är på',
  'meta-description': 'Beskrivning för Google saknas',
  'document-title': 'Sidtitel saknas',
  'link-text': 'Länktexter som "klicka här" säger inget till Google',
  'crawlable-anchors': 'Länkar som Google inte kan följa',
  'is-crawlable': 'Google är blockerad från sidan',
  'robots-txt': 'Filen robots.txt har fel',
  'hreflang': 'Fel i språkinställningarna',
  'canonical': 'Fel i den kanoniska adressen',
  'image-size-responsive': 'Bilderna ser suddiga ut på mobilen',
  'image-aspect-ratio': 'Bilder visas utdragna eller hoptryckta',
  'errors-in-console': 'Sidan har fel i sin kod',
  'is-on-https': 'Delar av sidan laddas utan https',
  'deprecations': 'Sidan använder funktioner som webbläsarna slutar stödja',
  'inspector-issues': 'Webbläsaren varnar för problem på sidan',
  'target-size': 'Knappar och länkar är för små att trycka på',
  'touch-target': 'Knappar och länkar är för små att trycka på',
  'font-size': 'Texten är för liten för mobilen',
  'paste-preventing-inputs': 'Det går inte att klistra in i formulärfälten',
  'aria-allowed-attr': 'Fel i tillgänglighetsmärkningen',
  'list': 'Listor är felaktigt uppbyggda',
  'listitem': 'Listor är felaktigt uppbyggda',
  'frame-title': 'Inbäddade rutor (karta, bokning) saknar titel',
  'select-name': 'Rullgardinsmenyer saknar etikett',
  'tabindex': 'Fel ordning när man tabbar genom sidan',
  'meta-viewport': 'Mobilen hindras från att zooma',
  'image-redundant-alt': 'Bildtexter upprepar texten bredvid',
  'unminified-javascript': 'Koden skickas okomprimerad',
  'unminified-css': 'Stilmallarna skickas okomprimerade'
};
const PSI_HOPPA = new Set(['csp-xss', 'valid-source-maps', 'has-hsts', 'origin-isolation', 'clickjacking-mitigation', 'trusted-types-xss', 'bf-cache', 'screenshot-thumbnails', 'final-screenshot', 'main-thread-tasks', 'diagnostics', 'metrics', 'network-requests', 'network-rtt', 'network-server-latency', 'resource-summary', 'script-treemap-data', 'long-tasks', 'user-timings', 'critical-request-chains', 'largest-contentful-paint', 'first-contentful-paint', 'speed-index', 'total-blocking-time', 'cumulative-layout-shift', 'interactive', 'max-potential-fid', 'first-meaningful-paint', 'structured-data', 'uses-passive-event-listeners', 'no-document-write', 'js-libraries', 'charset', 'doctype', 'identical-links-same-purpose', 'landmark-one-main', 'skip-link', 'focus-traps', 'focusable-controls', 'interactive-element-affordance', 'logical-tab-order', 'managed-focus', 'offscreen-content-hidden', 'use-landmarks', 'visual-order-follows-dom', 'custom-controls-labels', 'custom-controls-roles']);

function fältMått(le) {
  if (!le || !le.metrics) return null;
  const m = le.metrics;
  const ta = (k) => (m[k] ? { p75: m[k].percentile, kategori: m[k].category } : null);
  const ut = {
    lcp: ta('LARGEST_CONTENTFUL_PAINT_MS'),
    inp: ta('INTERACTION_TO_NEXT_PAINT'),
    cls: ta('CUMULATIVE_LAYOUT_SHIFT_SCORE'),
    fcp: ta('FIRST_CONTENTFUL_PAINT_MS'),
    ttfb: ta('EXPERIMENTAL_TIME_TO_FIRST_BYTE')
  };
  if (ut.cls) ut.cls.p75 = ut.cls.p75 / 100; // CrUX anger CLS gånger 100
  return { kategori: le.overall_category || null, kalla: le.origin_fallback ? 'hela domänen' : 'den här sidan', ...ut };
}

async function korPsi(url, strategi) {
  const nyckel = process.env.PAGESPEED_API_KEY;
  const q = new URLSearchParams({ url, strategy: strategi, locale: 'sv' });
  ['PERFORMANCE', 'SEO', 'ACCESSIBILITY', 'BEST_PRACTICES'].forEach((c) => q.append('category', c));
  if (nyckel) q.set('key', nyckel);
  let res;
  try {
    res = await fetch('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?' + q, { signal: AbortSignal.timeout(110000) });
  } catch (e) {
    return { status: 'fel', orsak: 'Google hann inte mäta sidan på två minuter. Prova igen om en stund.' };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.lighthouseResult) {
    const msg = (data && data.error && data.error.message) || '';
    return {
      status: 'fel',
      orsak: /FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|DNS|NO_FCP|unreachable/i.test(msg)
        ? 'Google kunde inte ladda sidan. Kontrollera att adressen stämmer.'
        : res.status === 429 ? 'Googles mätverktyg är överbelastat just nu. Prova igen om en minut.' : 'Google kunde inte mäta sidan just nu.'
    };
  }
  const lh = data.lighthouseResult;
  const A = lh.audits || {};
  const kat = lh.categories || {};
  const poang = {};
  ['performance', 'seo', 'accessibility', 'best-practices'].forEach((c) => {
    poang[c] = kat[c] && kat[c].score != null ? Math.round(kat[c].score * 100) : null;
  });
  const lab = {
    lcp: A['largest-contentful-paint'] ? A['largest-contentful-paint'].numericValue : null,
    fcp: A['first-contentful-paint'] ? A['first-contentful-paint'].numericValue : null,
    tbt: A['total-blocking-time'] ? A['total-blocking-time'].numericValue : null,
    cls: A['cumulative-layout-shift'] ? A['cumulative-layout-shift'].numericValue : null,
    si: A['speed-index'] ? A['speed-index'].numericValue : null,
    ttfb: A['server-response-time'] ? A['server-response-time'].numericValue : null
  };

  // vikt: total + bilder (från nätverksloggen)
  const vikt = A['total-byte-weight'] ? A['total-byte-weight'].numericValue : null;
  let bildBytes = null;
  let tyngstaBilder = [];
  const nr = A['network-requests'] && A['network-requests'].details && A['network-requests'].details.items;
  if (Array.isArray(nr)) {
    const bilder = nr.filter((r) => r.resourceType === 'Image');
    bildBytes = bilder.reduce((s, r) => s + (r.transferSize || 0), 0);
    tyngstaBilder = bilder.sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0)).slice(0, 3)
      .filter((r) => r.transferSize > 100 * 1024)
      .map((r) => ({ namn: (r.url || '').split('/').pop().split('?')[0].slice(0, 60), kb: Math.round(r.transferSize / 1024) }));
  }

  // fallerande granskningar, sorterade på besparing
  const refKat = {};
  Object.entries(kat).forEach(([ck, c]) => (c.auditRefs || []).forEach((r) => { if (!refKat[r.id]) refKat[r.id] = ck; }));
  const fel = [];
  Object.values(A).forEach((a) => {
    if (!a || PSI_HOPPA.has(a.id) || !refKat[a.id]) return;
    if (a.scoreDisplayMode === 'manual' || a.scoreDisplayMode === 'notApplicable' || a.scoreDisplayMode === 'informative' || a.scoreDisplayMode === 'error') {
      if (!(a.scoreDisplayMode === 'informative' && (a.metricSavings && (a.metricSavings.LCP > 300 || a.metricSavings.FCP > 300)))) return;
    }
    if (a.score != null && a.score >= 0.9) return;
    const ms = (a.metricSavings && (a.metricSavings.LCP || a.metricSavings.FCP || 0)) || (a.details && a.details.overallSavingsMs) || 0;
    const bytes = (a.details && a.details.overallSavingsBytes) || 0;
    const antal = a.details && Array.isArray(a.details.items) ? a.details.items.length : null;
    const visning = String(a.displayValue || '').replace(/\s?Kibit/g, ' KB').replace(/\s?Mibit/g, ' MB').replace(/Beräknad besparing/g, 'Kan spara');
    const visKb = (() => { const m = visning.match(/([\d\s\u00a0]+)\s?(KB|MB)/); if (!m) return 0; const n = Number(m[1].replace(/[\s\u00a0]/g, '')); return m[2] === 'MB' ? n * 1024 : n; })();
    if (refKat[a.id] === 'performance') {
      const viktig = ['total-byte-weight', 'unsized-images', 'cls-culprits-insight', 'lcp-discovery-insight', 'server-response-time', 'document-latency-insight', 'viewport-insight'].includes(a.id);
      if (!viktig && ms < 150 && Math.max(bytes / 1024, visKb) < 50) return;
      if (a.id === 'total-byte-weight' && (a.numericValue || 0) < 2.5 * 1024 * 1024) return;
    }
    fel.push({
      id: a.id,
      kategori: refKat[a.id],
      titel: PSI_SV[a.id] || a.title,
      google: a.title,
      visning,
      sparMs: Math.round(ms),
      sparKb: Math.round(Math.max(bytes / 1024, visKb)),
      antal,
      poang: a.score
    });
  });
  const vikta = (f) => (f.kategori === 'performance' ? 3 : f.kategori === 'seo' ? 2 : 1) * 1000 + f.sparMs / 10 + f.sparKb / 20 + (f.poang === 0 ? 50 : 0);
  fel.sort((a, b) => vikta(b) - vikta(a));
  // samma svenska rubrik två gånger (gammal + ny Lighthouse-granskning) visas en gång
  const sedda = new Set();
  const felUnika = fel.filter((f) => (sedda.has(f.titel) ? false : (sedda.add(f.titel), true))).slice(0, 12);

  const ut = {
    status: 'ok',
    strategi,
    url: lh.finalDisplayedUrl || lh.finalUrl || url,
    poang,
    lab,
    falt: fältMått(data.loadingExperience),
    faltDoman: fältMått(data.originLoadingExperience),
    viktKb: vikt != null ? Math.round(vikt / 1024) : null,
    bildKb: bildBytes != null ? Math.round(bildBytes / 1024) : null,
    tyngstaBilder,
    fel: felUnika,
    rapport: 'https://pagespeed.web.dev/analysis?url=' + encodeURIComponent(url) + '&form_factor=' + (strategi === 'mobile' ? 'mobile' : 'desktop'),
    lighthouse: lh.lighthouseVersion,
    matt: lh.fetchTime
  };
  if (strategi === 'mobile') {
    const sk = A['final-screenshot'] && A['final-screenshot'].details && A['final-screenshot'].details.data;
    if (sk && sk.length < 250000) ut.skarmdump = sk;
  }
  return ut;
}

/* ---------------- del: Google-profilen ---------------- */
const PLATS_FALT = ['id', 'displayName', 'formattedAddress', 'shortFormattedAddress', 'location', 'rating', 'userRatingCount', 'websiteUri', 'nationalPhoneNumber', 'internationalPhoneNumber', 'regularOpeningHours.weekdayDescriptions', 'photos', 'googleMapsUri', 'businessStatus', 'primaryType', 'primaryTypeDisplayName', 'editorialSummary', 'priceLevel'];

async function platsSok(textQuery) {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': process.env.PLACES_API_KEY,
      'X-Goog-FieldMask': PLATS_FALT.map((f) => 'places.' + f).join(',')
    },
    body: JSON.stringify({ textQuery, languageCode: 'sv', regionCode: 'SE', pageSize: 5 })
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error('places ' + res.status), { kod: res.status });
  return d.places || [];
}

function vard(u) { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } }
function siffror(t) { return String(t || '').replace(/\D/g, '').slice(-8); }
function enkelt(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }

function valjPlats(platser, { domän, tel, namn, ort }) {
  for (const p of platser) if (domän && vard(p.websiteUri) === domän) return { p, match: 'hemsida' };
  for (const p of platser) if (tel && tel.length >= 7 && siffror(p.nationalPhoneNumber || p.internationalPhoneNumber) === tel) return { p, match: 'telefon' };
  const n = enkelt(namn);
  if (n.length >= 3) {
    for (const p of platser) {
      const pn = enkelt(p.displayName && p.displayName.text);
      const adr = enkelt(p.formattedAddress);
      if (ort && pn && (pn === n || pn.startsWith(n + ' ') || n.startsWith(pn + ' ')) && adr.includes(enkelt(ort))) return { p, match: 'namn' };
    }
  }
  return null;
}

async function grannar(p) {
  if (!p.location) return null;
  const typ = p.primaryType && /restaurant|cafe|bar|bakery|pizza|sushi|hamburger/.test(p.primaryType) ? p.primaryType : 'restaurant';
  const body = {
    includedTypes: [typ],
    maxResultCount: 10,
    rankPreference: 'POPULARITY',
    languageCode: 'sv',
    regionCode: 'SE',
    locationRestriction: { circle: { center: p.location, radius: 1500 } }
  };
  const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.PLACES_API_KEY, 'X-Goog-FieldMask': 'places.id,places.displayName,places.rating,places.userRatingCount,places.primaryTypeDisplayName' },
    body: JSON.stringify(body)
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.places) return null;
  return {
    typ: (p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) || 'Restaurang',
    radieM: 1500,
    lista: d.places.map((x) => ({ namn: x.displayName && x.displayName.text, betyg: x.rating ?? null, recensioner: x.userRatingCount ?? 0, du: x.id === p.id }))
  };
}

async function analyseraGoogle({ namn, ort, tel, url }) {
  if (!process.env.PLACES_API_KEY) return { status: 'fel', orsak: 'Google-profilen kunde inte hämtas.' };
  const domän = url ? vard(url) : '';
  const telS = siffror(tel);
  const fragor = [];
  if (namn) fragor.push([namn, ort].filter(Boolean).join(' '));
  if (domän) fragor.push(domän);
  if (!fragor.length) return { status: 'ej_hittad', orsak: 'Vi hittade inget restaurangnamn att söka på.' };
  let val = null;
  let sok = 0;
  try {
    for (const f of fragor.slice(0, 2)) {
      sok++;
      val = valjPlats(await platsSok(f), { domän, tel: telS, namn, ort });
      if (val) break;
    }
  } catch (e) {
    return { status: 'fel', orsak: e.kod === 429 ? 'Dagens Google-sökningar är slut. Profilen kunde inte hämtas.' : 'Google-profilen kunde inte hämtas.' };
  }
  if (!val) return { status: 'ej_hittad', sokningar: sok, orsak: 'Vi hittade ingen Google-profil som säkert hör till ' + (domän || namn) + '.' };
  const p = val.p;
  const foton = Array.isArray(p.photos) ? p.photos.length : 0; // Google skickar högst 10
  const profil = {
    namn: p.displayName && p.displayName.text,
    adress: p.shortFormattedAddress || p.formattedAddress || '',
    betyg: p.rating ?? null,
    recensioner: p.userRatingCount ?? 0,
    oppettider: (p.regularOpeningHours && p.regularOpeningHours.weekdayDescriptions) || [],
    foton,
    fotonMinst10: foton >= 10,
    hemsida: p.websiteUri || '',
    telefon: p.nationalPhoneNumber || '',
    karta: p.googleMapsUri || '',
    status: p.businessStatus || '',
    typ: (p.primaryTypeDisplayName && p.primaryTypeDisplayName.text) || '',
    beskrivning: (p.editorialSummary && p.editorialSummary.text) || ''
  };
  let konkurrenter = null;
  try { konkurrenter = await grannar(p); } catch (e) { konkurrenter = null; }

  const hemsidaMatch = domän && vard(p.websiteUri) === domän;
  const k = [];
  k.push(kontroll('g-betyg', profil.betyg != null ? profil.betyg >= 4.3 : false, 'Betyg på Google', profil.betyg != null ? profil.betyg.toLocaleString('sv-SE') + ' av 5' : 'Inga betyg än.', 'Många väljer bort restauranger under 4,3 när de jämför i kartan.'));
  k.push(kontroll('g-recensioner', profil.recensioner >= 100, 'Antal recensioner', profil.recensioner.toLocaleString('sv-SE') + ' recensioner.', 'Fler recensioner gör betyget trovärdigt och lyfter dig i kartan.'));
  k.push(kontroll('g-oppettider', profil.oppettider.length > 0, 'Öppettider i profilen', profil.oppettider.length ? 'Inlagda.' : 'Saknas i profilen.', 'Utan öppettider visar Google inte "Öppet nu", och då hoppar många över dig.'));
  k.push(kontroll('g-foton', foton >= 10, 'Bilder i profilen', foton >= 10 ? 'Minst 10 bilder.' : foton + ' bilder.', 'Profiler med många bilder får fler klick på vägbeskrivning och hemsida.'));
  k.push(kontroll('g-hemsida', url ? !!hemsidaMatch : !!profil.hemsida, 'Profilen länkar till hemsidan', profil.hemsida ? (url && !hemsidaMatch ? 'Profilen länkar till ' + vard(profil.hemsida) + ', inte till ' + domän + '.' : 'Länkar till ' + vard(profil.hemsida) + '.') : 'Ingen hemsida i profilen.', 'Länken i profilen är ofta den största källan till besök på hemsidan.'));
  k.push(kontroll('g-telefon', !!profil.telefon, 'Telefonnummer i profilen', profil.telefon || 'Saknas.', 'Gör att gäster kan ringa direkt från sökresultatet.'));
  k.push(kontroll('g-beskrivning', !!profil.beskrivning, 'Beskrivning i profilen', profil.beskrivning ? '"' + profil.beskrivning.slice(0, 140) + '"' : 'Google visar ingen beskrivning.', 'En kort beskrivning hjälper Google att visa dig för rätt sökningar.'));
  if (profil.status && profil.status !== 'OPERATIONAL') {
    k.push(kontroll('g-status', false, 'Profilens status', profil.status === 'CLOSED_TEMPORARILY' ? 'Markerad som tillfälligt stängd.' : 'Markerad som permanent stängd.', 'Gäster tror att restaurangen är stängd.'));
  }
  return { status: 'ok', match: val.match, sokningar: sok, profil, konkurrenter, kontroller: k };
}

/* ---------------- handler ---------------- */
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  const skicka = (kod, d, cache) => {
    if (cache) {
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.setHeader('Vercel-CDN-Cache-Control', 'max-age=86400');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }
    res.status(kod).send(JSON.stringify(d));
  };
  if (req.method !== 'GET') return skicka(405, { status: 'fel', orsak: 'Bara GET.' });

  const q = req.query || {};
  const del = String(q.del || '');
  if (!['psi-mobil', 'psi-dator', 'sajt', 'google'].includes(del)) return skicka(400, { status: 'fel', orsak: 'Okänd del.' });

  const url = q.url ? normalUrl(String(q.url)) : null;
  if (del !== 'google' && !url) return skicka(400, { status: 'fel', orsak: 'Ogiltig adress.' });
  const namn = String(q.namn || '').slice(0, 80).trim();
  const ort = String(q.ort || '').slice(0, 40).trim();
  const tel = String(q.tel || '').slice(0, 30).trim();
  if (del === 'google' && !url && !namn) return skicka(400, { status: 'fel', orsak: 'Ange hemsida eller namn.' });

  const nyckel = [del, url || '', enkelt(namn), enkelt(ort), siffror(tel)].join('|');
  const cachad = cacheHamta(nyckel);
  if (cachad) return skicka(200, { ...cachad, cache: true }, true);

  if (spärrad(ipFran(req), del)) {
    return skicka(429, { status: 'fel', orsak: 'Du har kört många analyser på kort tid. Vänta en stund och prova igen.' });
  }

  let svar;
  try {
    if (del === 'psi-mobil') svar = await korPsi(url, 'mobile');
    else if (del === 'psi-dator') svar = await korPsi(url, 'desktop');
    else if (del === 'sajt') svar = await analyseraSajt(url);
    else svar = await analyseraGoogle({ namn, ort, tel, url });
  } catch (e) {
    svar = { status: 'fel', orsak: 'Något gick fel i mätningen.' };
  }
  svar.matt = svar.matt || new Date().toISOString();
  const lyckad = svar.status === 'ok' || svar.status === 'ej_hittad';
  if (lyckad) cacheSpara(nyckel, svar);
  return skicka(200, svar, lyckad);
};

