#!/usr/bin/env python3
"""Lägger in offertformuläret (#offert) ovanför kontaktbandet på sidorna nedan (Jakob 16/12 2026).
Samma markup på varje sida. Formuläret går via js/main.js + js/lead.js till KK:s lead-webhook och
skickar besökaren till /tack när webhooken svarat OK; Lead-händelsen till Meta skickas bara där.
Körs om säkert: ett befintligt formulär byts ut. Användning: python3 verktyg/offert_formular.py [sida.html ...]

Sidor som INTE får formuläret, och varför:
  kontakt, hemsida, matfotografering, qopla-erbjudande, franchise: har redan ett eget
    lead-formulär längst ner, som nu också går till /tack.
  integritetspolicy: juridisk text, inget säljformulär.
  jobb: ansökningar till rekryteringen, inga leads.
  hemsida-analys: leaden låser upp analysen på sidan, eget flöde.
  qopla-hemsida-erbjudande + qopla-hemsida-tack: egen landningssida med egen tacksida.
  fluffy-4175: kundsida utan sidfot.
  tack: tacksidan själv."""
import glob, re, sys

SIDOR = ['index.html', 'blogg.html', 'kundcase.html', 'om-oss.html', 'sociala-medier.html',
         'seo.html', 'marknadsforing.html'] + sorted(glob.glob('case-*.html'))

PIL = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
       'stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>')

BLOCK = f'''<!-- OFFERTFORMULÄR (Jakob 16/12 2026), byggt av verktyg/offert_formular.py -->
<section class="offert" id="offert" aria-labelledby="offert-rubrik">
  <div class="offert__wrap">
    <div class="offert__intro">
      <h2 class="offert__rubrik" id="offert-rubrik">Få ett förslag för din <span class="accent">restaurang</span></h2>
      <p class="offert__text">Fyll i så hör vi av oss inom ett dygn. Första mötet är gratis och du binder dig inte till något.</p>
      <ul class="offert__direkt">
        <li>Hellre ringa? <a href="tel:+46708425833">070-842 58 33</a></li>
        <li>Eller mejla <a href="mailto:info@synsnumedia.se">info@synsnumedia.se</a></li>
      </ul>
    </div>
    <form class="offert__form lead-form" method="POST">
      <input type="hidden" name="_subject" value="Ny förfrågan från offertformuläret">
      <div class="offert__falla" aria-hidden="true"><label for="of-falla">Lämna tomt</label><input type="text" id="of-falla" name="_gotcha" tabindex="-1" autocomplete="off"></div>
      <div class="offert__rad">
        <div class="offert__falt">
          <label for="of-namn">Namn</label>
          <input type="text" id="of-namn" name="namn" class="offert__input" placeholder="För- och efternamn" autocomplete="name" required>
        </div>
        <div class="offert__falt">
          <label for="of-restaurang">Restaurang eller företag</label>
          <input type="text" id="of-restaurang" name="restaurang" class="offert__input" placeholder="Restaurangens namn" autocomplete="organization" required>
        </div>
      </div>
      <div class="offert__rad">
        <div class="offert__falt">
          <label for="of-telefon">Telefon</label>
          <input type="tel" id="of-telefon" name="telefon" class="offert__input" placeholder="070 000 00 00" autocomplete="tel" inputmode="tel" required>
        </div>
        <div class="offert__falt">
          <label for="of-email">E-post</label>
          <input type="email" id="of-email" name="email" class="offert__input" placeholder="namn@restaurang.se" autocomplete="email" required>
        </div>
      </div>
      <div class="offert__falt">
        <label for="of-meddelande">Meddelande <small>(valfritt)</small></label>
        <textarea id="of-meddelande" name="meddelande" class="offert__input" rows="4" placeholder="Vilken stad, vad ni vill ha hjälp med, sånt vi bör veta"></textarea>
      </div>
      <p class="offert__status" data-lead-status role="alert"></p>
      <div class="offert__fot">
        <button type="submit" class="offert__skicka">Skicka förfrågan {PIL}</button>
        <p class="offert__samtycke">Vi sparar uppgifterna för att kunna kontakta dig. Läs mer i vår <a href="integritetspolicy.html">integritetspolicy</a>.</p>
      </div>
    </form>
  </div>
</section>
'''

RE_BLOCK = re.compile(r'<!-- OFFERTFORMULÄR \(Jakob 16/12 2026\).*?</section>\n\n?', re.S)
CSS = '<link rel="stylesheet" href="css/offert.css">'

filer = sys.argv[1:] or SIDOR
for f in filer:
    t = open(f).read()
    t = RE_BLOCK.sub('', t)
    i = t.find('<!-- KONTAKTBAND ovanför sidfoten')
    if i < 0:
        print('inget kontaktband', f); continue
    # Inuti <main> när sidan har en och bara kommentarer/luft skiljer den från bandet
    m = t.rfind('</main>', 0, i)
    if m >= 0 and not re.sub(r'<!--.*?-->|\s', '', t[m + 7:i], flags=re.S):
        i = m
    t = t[:i] + BLOCK + '\n' + t[i:]
    if CSS not in t:
        j = t.find('<link rel="stylesheet" href="css/v3.css">')
        if j < 0:
            print('hittar inte v3.css', f); continue
        j = t.find('\n', j)
        t = t[:j] + '\n  ' + CSS + t[j:]
    open(f, 'w').write(t); print('ok', f)
