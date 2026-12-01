# Owner.com Restaurant Website Grader — förlaga för hemsida-analys v2

Studerad 1/12 2026 på https://grader.owner.com/ (owner.com/grader redirectar dit).
Testkörning: "Joe's Pizza Broadway", New York. Skärmdumpar i den här mappen.
Endast struktur och UX härmas. Ingen kod, text, logga eller bild kopieras.

## Flödet
1. **Start** (01-start-*): en rubrik ("online health score"), ett stort sökfält
   "Find your restaurant" med Google Places-autocomplete (namn + adress), tre
   pillerknappar som säger vad som granskas (Google-synlighet, vad som är trasigt,
   vem som slår dig). Ingen quiz.
2. **Val av restaurang** (02-sok-joes): förslag i lista, namn fet + ort under.
3. **Skanning** (03-flode-*): vänster panel med en checklista av riktiga steg
   (restaurang + konkurrenter, Google-profil, recensioner, foton, hemsidan, mobil),
   varje steg bockas av när det är klart, nedräkning "N sekunder kvar" med
   förloppsstapel. Höger yta visar det som hämtas: Google-kortet (foto, karta,
   betyg, kategori, beskrivning) och sedan en skärmdump av hemsidan i ett
   webbläsarfönster med en grön skannerlinje. Cirka 45 s totalt.
4. **Rapport** (04-rapport-joes-full, 05-rapport-mobil-*):
   - Vänster sticky panel: stor ring "64 av 100", betyg i ord (Poor/Fair/Good),
     tre delpoäng med egna ringar: Search Results 22/40, Guest Experience 25/40,
     Local Listings 17/20.
   - Toppkort (låst/suddigt): "Du kan tappa ~X kr/mån på grund av N problem"
     med de 4 värsta problemen, och "Du rankar under N konkurrenter" (lista med
     betyg och placering).
   - Sökordstabell: "Bästa pizza i <område>" → placering i kartan och organiskt.
   - "41 saker granskade, 16 behöver jobb" → tre numrerade sektioner med poäng
     och ring, varje sektion en vit kort-lista grupperad i underrubriker
     (Domän, H1, Metadata / Innehåll, Utseende, Användbarhet / Google-profil,
     Användarinnehåll). Varje rad: grön bock eller röd kryss, titel, en rad
     förklaring på kryssen, chevron för att fälla ut.
   - Hastighet "Page speed test by Google": LCP, FCP, INP, TTFB, CLS med
     färgprick, "Pass", länk "See the full report from Google".
   - Google-profilen: betyg + antal recensioner, egen hemsida länkad,
     beskrivning, öppettider, telefon, serviceval, sociala länkar, kategorier.
   - Avslut: produkt-CTA i ett bildkort (deras AI-hemsida).
5. **Grinden**: modal "Unlock your free report" över suddigt innehåll, lås-ikon,
   personlig rad ("se varför X och Y slår dig på Google"), telefonverifiering.

## Vad de mäter (41 punkter)
- SEO: egen domän, en domän, H1 finns/har ort/har sökord, alt-texter, meta
  description längd/ort/sökord, OG-titel/beskrivning/bild, Twitter-kort,
  sidtitel matchar Google-profilen / har ort / har sökord.
- Gästupplevelse: PSI (fältdata CrUX) LCP/FCP/INP/TTFB/CLS, ingen extern
  beställning (egen beställning), tydlig beställ-CTA, tillräckligt med text,
  telefon, favicon, sociala länkar, öppettider på startsidan, adress, sökord i
  innehållet, Om oss-sektion, kontrast, recensioner på sidan, FAQ, snabb, mobilvänlig.
- Lokala listningar: Google-profil betyg/antal, egen hemsida länkad,
  beskrivning, öppettider, telefon, serviceval, sociala länkar, sökord i
  beskrivning, kategorier, recensioner.
- Konkurrenter och placering för "bästa <kategori> i <område>" (karta + organiskt).

## Vad vi tar med till Syns Nu-versionen
- Samma tre-delade poängmodell med delpoäng, men bara av det vi faktiskt mätt.
  Saknas en källa visas "kunde inte hämtas" och den delen räknas inte in.
- Riktig skanningsvy: stegen bockas av när respektive API-anrop faktiskt är klart
  (inte en fejkad timer).
- Checklistan med bock/kryss och förklaring på restaurangägarens svenska.
- PSI-mått med Googles egna gränsvärden och länk till hela Google-rapporten.
- Google-profilkort och konkurrenter i närheten (om Places-nyckeln finns).
- Lead-grinden behålls som i dag (vårt eget formulär + KK-webhook).
- Vi hoppar över "tappar X kr i månaden" — den siffran går inte att mäta, och
  regeln är att aldrig visa ett tal vi inte mätt.
