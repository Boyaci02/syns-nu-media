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
  'kontakt.html':          ('Hellre mejla?', 'Skriv några rader om din restaurang till info@synsnumedia.se så hör vi av oss.', ''),
}
for f in glob.glob('case-*.html'):
    SIDOR[f] = ('Vill du ha liknande resultat?', 'Berätta om din restaurang så återkommer vi inom ett dygn med ett förslag.', '')

# Emanuel 29/11 kväll: inget formulär här längre, bara en "Kontakta oss"-knapp till Kontakt-sidan.
# Bandet och sidfoten fyller tillsammans hela skärmhöjden på dator (main.js sätter --fot-h).
PIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>'

def band(rubrik, text, tjanst, sida=''):
    # Layout som Vekst-förlagan (Emanuel 29/11): rubrik till vänster och en bred pillerknapp till höger på
    # samma rad, ingen brödtext. text används inte längre men ligger kvar i SIDOR om den behövs igen.
    e = html.escape
    if sida == 'kontakt.html':
        knapp = '<a href="mailto:info@synsnumedia.se" class="fot-kontakt__knapp">Mejla oss</a>'
    else:
        knapp = '<a href="kontakt.html" class="fot-kontakt__knapp">Kontakta oss</a>'
    return f'''<!-- KONTAKTBAND ovanför sidfoten (Emanuel 29/11 2026), byggt av verktyg/fot_kontakt.py -->
<section class="fot-kontakt" aria-label="Kontakta oss">
  <picture class="fot-kontakt__bild">
    <source media="(max-width: 768px)" srcset="/assets/fot-zazha3-mobil.webp">
    <img src="/assets/fot-zazha3-stor.webp" srcset="/assets/fot-zazha3-liten.webp 1200w, /assets/fot-zazha3-stor.webp 2047w" sizes="100vw" alt="Baren på ZAZHA i Stockholm med menyskärmar, en av våra kunder" loading="lazy" decoding="async" width="2047" height="1300">
  </picture>
  <div class="fot-kontakt__inner">
    <img class="fot-kontakt__symbol" src="/assets/brand/hash-white.svg" alt="" width="48" height="48" aria-hidden="true">
    <div class="fot-kontakt__rad">
      <h2>{e(rubrik)}</h2>
      {knapp}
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
    t = t[:i] + band(*SIDOR[f], sida=f) + '\n' + t[i:]
    t = re.sub(r'<footer class="sec-footer-big footer-ljus(?! footer-ljus--over)"', '<footer class="sec-footer-big footer-ljus footer-ljus--over"', t, count=1)
    open(f, 'w').write(t); print('ok', f)
