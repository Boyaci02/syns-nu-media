#!/usr/bin/env python3
"""Lägger in kontaktbandet ovanför sidfoten (bild från ZAZHA + formulär anpassat per sida).
Emanuel 29/11 2026: bilden som i Vekst-förlagan, med ett kontaktformulär som följer med på varje sida.
Körs om säkert: ett befintligt band byts ut. Användning: python3 verktyg/fot_kontakt.py [sida.html ...]"""
import re, sys, glob, html

SIDOR = {
  'index.html':            ('Redo att synas mer?', 'Berätta om din restaurang så hör vi av oss inom ett dygn med förslag på vad vi kan göra för er.', ''),
  'sociala-medier.html':   ('Vill du ha fler gäster via sociala medier?', 'Berätta om din restaurang så återkommer vi inom ett dygn med ett förslag på innehåll och upplägg.', 'Sociala medier'),
  'hemsida.html':          ('Dags för en ny hemsida?', 'Berätta om din restaurang så återkommer vi inom ett dygn med ett förslag på hemsida.', 'Webbdesign'),
  'seo.html':              ('Vill du synas högre på Google?', 'Berätta om din restaurang så återkommer vi inom ett dygn med vad som behövs för att ni ska hittas.', 'SEO'),
  'marknadsforing.html':   ('Vill du växa med rätt marknadsföring?', 'Berätta om din restaurang så återkommer vi inom ett dygn med ett förslag.', 'Marknadsföring'),
  'matfotografering.html': ('Vill du ha bilder som säljer?', 'Berätta om din restaurang så återkommer vi inom ett dygn om en fotografering.', 'Matfotografering'),
  'qopla-erbjudande.html': ('Kör du Qopla?', 'Fyll i så återkommer vi inom ett dygn med vad Qopla-erbjudandet innebär för er.', 'Qopla-erbjudande'),
  'franchise.html':        ('Driver du en kedja eller franchise?', 'Berätta om er så återkommer vi inom ett dygn med ett upplägg för alla enheter.', 'Franchise / kedja'),
  'om-oss.html':           ('Vill du jobba med oss?', 'Berätta om din restaurang så hör vi av oss inom ett dygn.', ''),
  'kundcase.html':         ('Vill du ha liknande resultat?', 'Berätta om din restaurang så återkommer vi inom ett dygn med ett förslag.', ''),
  'blogg.html':            ('Vill du ha hjälp på riktigt?', 'Berätta om din restaurang så hör vi av oss inom ett dygn.', ''),
  'integritetspolicy.html':('Har du frågor?', 'Skriv till oss så återkommer vi inom ett dygn.', ''),
  'kontakt.html':          ('Hellre en kort rad?', 'Fyll i det viktigaste så ringer eller mejlar vi dig inom ett dygn.', ''),
}
for f in glob.glob('case-*.html'):
    SIDOR[f] = ('Vill du ha liknande resultat?', 'Berätta om din restaurang så återkommer vi inom ett dygn med ett förslag.', '')

# Samma formulär som på Kontakt-sidan (Emanuel 29/11: alla formulär på sajten ska se likadana ut),
# med tjänsten förvald per sida.
VAL = ['Sociala Medier (Instagram, TikTok, Facebook)', 'Webbdesign & SEO', 'Menyfotografering', 'Betald annonsering', 'Flera tjänster / Helhetspaket']
TILL_VAL = {'Sociala medier': VAL[0], 'Webbdesign': VAL[1], 'SEO': VAL[1], 'Matfotografering': VAL[2], 'Marknadsföring': VAL[3]}
PIL = '<svg class="icon icon--arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>'

def band(rubrik, text, tjanst):
    e = html.escape
    vald = TILL_VAL.get(tjanst, '')
    # Qopla och franchise har inget eget val: följer med som paket så att KK ser varifrån leaden kom
    dold = f'\n          <input type="hidden" name="paket" value="{e(tjanst)}">' if tjanst and not vald else ''
    val = '\n'.join(f'              <option{" selected" if v == vald else ""}>{e(v)}</option>' for v in VAL)
    return f'''<!-- KONTAKTBAND ovanför sidfoten (Emanuel 29/11 2026), byggt av verktyg/fot_kontakt.py -->
<section class="fot-kontakt" aria-label="Kontakta oss">
  <picture class="fot-kontakt__bild">
    <source media="(max-width: 768px)" srcset="/assets/fot-zazha-mobil.webp">
    <img src="/assets/fot-zazha-stor.webp" srcset="/assets/fot-zazha-liten.webp 1200w, /assets/fot-zazha-stor.webp 2400w" sizes="100vw" alt="Gäster på ZAZHA i Stockholm, en av våra kunder" loading="lazy" decoding="async" width="2400" height="1200">
  </picture>
  <div class="fot-kontakt__inner">
    <div class="fot-kontakt__text">
      <h2>{e(rubrik)}</h2>
      <p>{e(text)}</p>
    </div>
    <div class="contact-form-box fot-kontakt__kort">
      <h3>Skicka ett meddelande</h3>
      <form class="contact-form" method="POST">{dold}
        <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true" class="fot-kontakt__fälla">
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Namn</label>
            <input type="text" name="namn" class="form-input" placeholder="Ditt namn" autocomplete="name" required>
          </div>
          <div class="form-group">
            <label class="form-label">Restaurangnamn</label>
            <input type="text" name="restaurang" class="form-input" placeholder="Din restaurang" autocomplete="organization" required>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">E-post</label>
          <input type="email" name="email" class="form-input" placeholder="din@email.se" autocomplete="email" required>
        </div>
        <div class="form-group">
          <label class="form-label">Telefon</label>
          <input type="tel" name="telefon" class="form-input" placeholder="070 000 00 00" autocomplete="tel">
        </div>
        <div class="form-group">
          <label class="form-label">Vad kan vi hjälpa dig med?</label>
          <select name="tjanst" class="form-input">
            <option value="">Välj tjänst...</option>
{val}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Berätta om din restaurang</label>
          <textarea name="meddelande" class="form-input" rows="3" placeholder="Restaurangtyp, stad, nuvarande utmaningar och vad du vill uppnå..."></textarea>
        </div>
        <button type="submit" class="btn btn--blue btn--lg" style="width:100%;">Skicka meddelande
          {PIL}
        </button>
      </form>
    </div>
  </div>
</section>
'''

RE_BAND = re.compile(r'<!-- KONTAKTBAND ovanför sidfoten.*?</section>\n', re.S)
filer = sys.argv[1:] or sorted(SIDOR)
for f in filer:
    if f not in SIDOR: print('ingen text för', f); continue
    t = open(f).read()
    t = RE_BAND.sub('', t)
    i = t.find('<footer class="sec-footer-big footer-ljus')
    if i < 0: print('ingen sidfot', f); continue
    t = t[:i] + band(*SIDOR[f]) + '\n' + t[i:]
    t = re.sub(r'<footer class="sec-footer-big footer-ljus(?! footer-ljus--over)"', '<footer class="sec-footer-big footer-ljus footer-ljus--over"', t, count=1)
    if 'js/lead.js' not in t:
        t = t.replace('<script src="js/main.js', '<script src="js/lead.js"></script>\n<script src="js/main.js', 1)
    open(f, 'w').write(t); print('ok', f)
