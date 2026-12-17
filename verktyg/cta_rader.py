#!/usr/bin/env python3
"""Lägger in fler CTA:er på undersidorna (Jakob 17/12 2026).

Två delar, samma knappstil överallt (.btn--kontakt, se CTA-RADER i css/v3.css):
  1. CTA-rader mitt i sidorna där besökaren fattar beslut (efter paket, efter bevis,
     mitt i kundcasen). Primär handling "Boka gratis möte" till sidans formulär,
     ring-länken bredvid.
  2. En fast knapp längst ner på mobil (js/cta.js) som göms när formuläret,
     kontaktbandet eller sidfoten syns.

Matfotograferingen och franchisesidan behåller sina egna handlingar ("Boka
matfotografering", "Anmäl ditt intresse") eftersom formulären där är just det.
Kontakt-sidan får inget: hela sidan är formuläret.

Körs om säkert: allt mellan <!-- CTA (Jakob 17/12 2026) --> och <!-- /CTA --> tas bort
först, och texterbyten görs bara om den gamla texten finns kvar.
Användning: python3 verktyg/cta_rader.py"""
import glob, re

START, SLUT = '<!-- CTA (Jakob 17/12 2026) -->', '<!-- /CTA -->'
RE_CTA = re.compile(r'\n?[ \t]*' + re.escape(START) + r'.*?' + re.escape(SLUT), re.S)
TEL, TEL_TEXT = 'tel:+46708425833', '070-842 58 33'
PIL = ('<svg class="icon icon--arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
       'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
       '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>')
TELEFON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
           'stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 '
           '19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 '
           '2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>')

BOKA = 'Boka gratis möte'


def rad(text, mal='#offert', knapp=BOKA, mork=False, ind='  '):
    klass = 'cta-rad cta-rad--mork' if mork else 'cta-rad'
    return (f'\n{ind}{START}\n'
            f'{ind}<div class="{klass}">\n'
            f'{ind}  <p class="cta-rad__text">{text}</p>\n'
            f'{ind}  <div class="cta-rad__handling">\n'
            f'{ind}    <a class="btn btn--kontakt" href="{mal}">{knapp} {PIL}</a>\n'
            f'{ind}    <a class="cta-rad__ring" href="{TEL}">Eller ring {TEL_TEXT}</a>\n'
            f'{ind}  </div>\n'
            f'{ind}</div>\n'
            f'{ind}{SLUT}')


def knapp_enkel(mal, knapp=BOKA, ind='      '):
    """Bara knappen, i kontaktblocket med mejl och telefon."""
    return (f'\n{ind}{START}\n'
            f'{ind}<div class="cta-rad cta-rad--enkel"><div class="cta-rad__handling">'
            f'<a class="btn btn--kontakt" href="{mal}">{knapp} {PIL}</a></div></div>\n'
            f'{ind}{SLUT}')


def mobil(mal, knapp=BOKA):
    return (f'{START}\n'
            f'<div class="cta-mobil" data-cta-mobil data-dolj="{mal}">\n'
            f'  <a class="btn btn--kontakt" href="{mal}">{knapp}</a>\n'
            f'  <a class="cta-mobil__ring" href="{TEL}" aria-label="Ring oss på {TEL_TEXT}">{TELEFON}</a>\n'
            f'</div>\n'
            f'<script src="js/cta.js" defer></script>\n'
            f'{SLUT}\n')


def infoga(t, ankare, block, fore=True, n=1):
    """Lägger block före (eller efter) den n:te förekomsten av ankare."""
    i = -1
    for _ in range(n):
        i = t.find(ankare, i + 1)
        if i < 0:
            raise SystemExit(f'Hittar inte ankaret: {ankare[:70]!r}')
    if not fore:
        i += len(ankare)
    return t[:i] + block + t[i:]


def byt(t, gammal, ny):
    return t.replace(gammal, ny)


# ---------------------------------------------------------------- per sida
def index(t):
    # sist i "Våra tjänster", före sec-collection__inner stängs
    i = t.find('id="tjanster"')
    j = t.find('\n  </div>\n</section>', i)
    t = t[:j] + rad('Vet du inte var du ska börja? Börja med ett gratis möte.', ind='    ') + t[j:]
    t = infoga(t, '\n    </div><!-- /.sec-combined__inner -->',
               rad('Vad skulle vi göra för din restaurang? Vi berättar gärna.', mork=True, ind='    '))
    return t


def tjanst(t, pris_text, bevis_text, bevis_ankare):
    # efter paketen: sist i #priser
    i = t.find('id="priser"')
    j = t.find('\n</section>', i)
    t = t[:j] + rad(pris_text) + t[j:]
    t = infoga(t, bevis_ankare, rad(bevis_text), fore=False)
    return t


def sociala(t):
    return tjanst(t, 'Osäker på vilket paket som passar? Det reder vi ut på ett gratis möte.',
                  'Vill du att din restaurang står på listan nästa gång?',
                  '<p class="sid-tj-alla"><a class="sid-om-lank" href="kundcase.html">Se alla kundcase <span aria-hidden="true">&rarr;</span></a></p>')


def marknad(t):
    t = byt(t, '<a class="sid-om-lank" href="#offert">Kontakta oss <span aria-hidden="true">&rarr;</span></a>\n      <a class="sid-om-lank" href="#priser">',
            '<a class="sid-om-lank" href="#offert">Boka gratis möte <span aria-hidden="true">&rarr;</span></a>\n      <a class="sid-om-lank" href="#priser">')
    return sociala(t)


def seo(t):
    i = t.find('id="lofte"')
    j = t.find('  </ul>\n', i) + len('  </ul>\n')
    t = t[:j] + rad('Hellre ärliga siffror än stora löften? Då passar vi ihop.') + t[j:]
    i = t.find('id="priser"')
    j = t.find('\n</section>', i)
    return t[:j] + rad('Undrar du om SEO lönar sig för just er? Fråga oss på ett gratis möte.') + t[j:]


def hemsida(t):
    t = byt(t, '<a class="sid-om-lank" href="#priser">Se pris <span aria-hidden="true">&rarr;</span></a>\n    </div>',
            '<a class="sid-om-lank" href="#priser">Se pris <span aria-hidden="true">&rarr;</span></a>\n'
            '      <a class="sid-om-lank" href="#meddelande">Boka gratis möte <span aria-hidden="true">&rarr;</span></a>\n    </div>')
    i = t.find('id="tj-kontakt-rubrik"')
    j = t.find('</ul>', i) + len('</ul>')
    return t[:j] + knapp_enkel('#meddelande') + t[j:]


def matfoto(t):
    t = infoga(t, '\n  <section class="sid-tj-meny-kund" aria-labelledby="kund-otaki">',
               rad('Vill du ha bilder som de här på din meny?', mal='#boka', knapp='Boka matfotografering'))
    i = t.find('id="tj-kontakt-rubrik"')
    j = t.find('</ul>', i) + len('</ul>')
    return t[:j] + knapp_enkel('#boka', 'Boka matfotografering') + t[j:]


def kundcase(t):
    i = t.find('class="sid-kc-rutnat"')
    for _ in range(4):
        i = t.find('      </li>\n', i) + len('      </li>\n')
    r = rad('Vill du ha samma resultat för din restaurang? Det börjar med ett gratis möte.', ind='        ')
    # markörerna ligger runt hela <li> så att en omkörning tar bort allt
    inre = r.replace(f'\n        {START}', '').replace(f'\n        {SLUT}', '')
    block = f'      {START}\n      <li class="sid-kc-cta">{inre}\n      </li>\n      {SLUT}\n'
    return t[:i] + block + t[i:]


def case(t):
    i = t.find('<!-- STORY 03')
    j = t.rfind('\n  </div>\n</section>', 0, i)
    t = t[:j] + rad('Hur skulle det här se ut för din restaurang?', mork=True, ind='    ') + t[j:]
    return re.sub(r'(<a href="#offert" class="case-quote__cta">\s*)Liknande resultat\? Boka möte',
                  r'\1Vill du ha samma resultat? Boka gratis möte', t)


def omoss(t):
    i = t.find('aria-labelledby="om-gor-rubrik"')
    j = t.find('    </ul>\n', i) + len('    </ul>')
    return t[:j] + rad('Nyfiken på hur vi skulle jobba med just er?', ind='    ') + t[j:]


def blogg(t):
    i = t.find('<!-- FEATURED ARTICLE -->')
    j = t.find('\n  </div>\n</section>', i)
    return t[:j] + rad('Vill du hellre att någon annan sköter det här? Det är vårt jobb.', ind='    ') + t[j:]


def franchise(t):
    i = t.find('id="vad-du-far"')
    j = t.find('    </ol>', i) + len('    </ol>')
    t = t[:j] + rad('Vill du veta om din stad är ledig?', mal='#intresse', knapp='Anmäl ditt intresse', ind='    ') + t[j:]
    i = t.find('id="resultat"')
    j = t.find('    </dl>', i) + len('    </dl>')
    return t[:j] + rad('Låter det som något för dig? Ett samtal, inga förpliktelser.', mal='#intresse',
                       knapp='Anmäl ditt intresse', mork=True, ind='    ') + t[j:]


SIDOR = {
    'index.html': (index, '#offert', BOKA),
    'sociala-medier.html': (sociala, '#offert', BOKA),
    'marknadsforing.html': (marknad, '#offert', BOKA),
    'seo.html': (seo, '#offert', BOKA),
    'hemsida.html': (hemsida, '#meddelande', BOKA),
    'matfotografering.html': (matfoto, '#boka', 'Boka matfotografering'),
    'kundcase.html': (kundcase, '#offert', BOKA),
    'om-oss.html': (omoss, '#offert', BOKA),
    'blogg.html': (blogg, '#offert', BOKA),
    'franchise.html': (franchise, '#intresse', 'Anmäl ditt intresse'),
}
for f in sorted(glob.glob('case-*.html')):
    SIDOR[f] = (case, '#offert', BOKA)

for f, (fn, mal, knapp) in SIDOR.items():
    t = open(f).read()
    t = RE_CTA.sub('', t)
    t = fn(t)
    t = t.replace('</body>', mobil(mal, knapp) + '</body>', 1)
    open(f, 'w').write(t)
    print(f, t.count(START), 'CTA-block')
