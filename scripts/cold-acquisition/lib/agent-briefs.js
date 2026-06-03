/**
 * Agent briefings voor de website-bouw keten.
 * Elke functie geeft een zelfstandige prompt terug voor een gespecialiseerde agent.
 */

// ─── RESEARCH AGENT (draait VOOR de builder) ─────────────────────────────────

export function researchBrief({ company, structured, originalScreenshotPath, outputPath, pages }) {
  const reportPath = outputPath.replace('-FINAL.html', '-research-report.md');
  const screenshotPath = outputPath.replace('-FINAL.html', '-original-screenshot.png');

  const pageList = pages.map((p, i) =>
    `${i + 1}. "${p.title}" (${p.url})\n   H1: "${p.h1}"\n   Tekst: "${(p.bodyText||'').slice(0, 400)}"`
  ).join('\n\n');

  return `Je bent een strategisch web-analist en UX-expert. Jouw taak: analyseer de huidige website van "${company.name}" grondig en schrijf een research-rapport dat de volgende bouw-agent precies vertelt wat er fout is en hoe het beter moet.

## STAP 1 — Screenshot van de originele website

Maak een screenshot van de originele website zodat je het design visueel kunt beoordelen:
Bash: node scripts/cold-acquisition/lib/screenshot-demo.js "${company.website || ''}" "0-origineel" || node -e "const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({headless:true});const p=await b.newPage();await p.setViewportSize({width:1440,height:900});await p.goto('${company.website || ''}',{waitUntil:'domcontentloaded',timeout:12000});await p.waitForTimeout(1500);await p.screenshot({path:'${screenshotPath}',fullPage:false});await b.close();console.log('Screenshot: ${screenshotPath}')})();"

Als de screenshot lukt, lees hem dan met het Read tool om het design visueel te beoordelen.

## STAP 2 — Gecrawlde pagina's (alle tekst van de originele site)

${pageList}

## STAP 3 — Bedrijfsdata
- Naam: ${company.name}
- Branche: ${company.branch || ''}
- Adres: ${company.address || ''}
- E-mail: ${structured.emails?.[0] || ''}
- Telefoon: ${structured.phones?.[0] || ''}
- Huidige kleuren: ${structured.colors?.join(', ') || 'onbekend'}

## STAP 4 — Jouw analyse

Schrijf een gedetailleerd rapport met deze secties:

### A. DESIGN-PROBLEMEN (wat ziet er slecht uit?)
- Kleurgebruik: is het gedateerd, inconsistent, of juist sterk?
- Typografie: zijn fonts leesbaar en professioneel?
- Layout: is het responsive? Moderne grid? Of verouderd?
- Afbeeldingen: kwaliteit, gebruik, aanwezigheid
- Algemene indruk: welk cijfer zou jij dit design geven (1-10) en waarom?

### B. CONTENT-ANALYSE (wat ontbreekt of kan beter?)
- Welke pagina's/secties zijn aanwezig?
- Welke informatie ontbreekt die bezoekers willen zien?
- Is de USP duidelijk? Wat is de waardepropositie?
- Zijn er ontbrekende conversie-elementen (reviews, certificaten, garantie)?
- Welke diensten worden niet goed uitgelegd?

### C. CONVERSIE-KANSEN (wat moet de nieuwe site beter doen?)
- Waar zou je een sticky CTA plaatsen?
- Welke urgentie-elementen passen bij deze branche?
- Welke social proof ontbreekt?
- Hoe moet het contactformulier eruit zien?
- Wat zijn de 3 belangrijkste bezwaren van klanten en hoe tackelen we die?

### D. AANBEVOLEN DESIGN-RICHTING (instructies voor de builder)
- Primaire kleur en accentkleur (gebaseerd op huidige branding MAAR verbeterd)
- Sfeer/tone: professioneel, ambachtelijk, modern, warm?
- Hero-sectie: wat moet de H1 zijn? Wat voor afbeelding?
- Navigatiestructuur: welke 5 items in de nav?
- Welke secties in welke volgorde?
- Specifieke verbeteringen t.o.v. de huidige site

### E. GECRAWLDE CONTENT BRUIKBAAR?
- Welke teksten zijn goed te gebruiken letterlijk?
- Welke teksten moeten herschreven/verbeterd worden?
- Zijn er ontbrekende pagina's die de builder zelf moet aanvullen?

## STAP 5 — Schrijf het rapport

Schrijf het rapport naar: ${reportPath}

Het rapport is de input voor de volgende agent (de builder). Wees concreet en actionable — niet vaag.
Schrijf in stijl van: "De builder MOET sectie X toevoegen met tekst Y" en "Gebruik kleur #XXXXXX als primary want..."

## AFSLUITING
Na het schrijven van het rapport:
Bash: echo "Research rapport klaar: ${reportPath}"`;
}

export function builderBrief({ company, structured, jobFile, outputPath, researchReportPath }) {
  const { navPages, images, phones, emails, addresses, hours, colors } = structured;
  const primaryColor = colors[0] || '#1a4fa0';
  const accentColor  = colors[1] || '#2ea3f2';

  const pagesBlock = navPages.map((p, i) =>
    `Pagina "${p.title}" (slug: #${p.slug})\nH1: ${p.h1}\nTekst: ${(p.body||p.bodyText||'').slice(0, 600)}\nAfbeelding: ${p.image || 'geen'}`
  ).join('\n\n---\n\n');

  const extraImages = images.slice(0, 10).join('\n');

  // Determine which pages are top-level nav vs. sub-pages under "Behandelingen"
  const TREATMENT_KEYWORDS = ['behandel', 'therapie', 'klacht', 'nazorg', 'revalidat', 'massage', 'sport', 'rugklacht', 'nekklacht', 'schouder', 'knie', 'heup', 'enkel', 'pols', 'zwanger', 'moeder', 'kind', 'zuigel', 'baby', 'kanker', 'oncolog', 'eigen risico', 'vergoeding'];
  const topNavPages = navPages.filter(p => !TREATMENT_KEYWORDS.some(kw => (p.title + p.h1).toLowerCase().includes(kw))).slice(0, 5);
  const treatmentPages = navPages.filter(p => TREATMENT_KEYWORDS.some(kw => (p.title + p.h1).toLowerCase().includes(kw)));

  const siteDir = outputPath.replace('-FINAL.html', '-site');
  const researchSection = researchReportPath
    ? `## RESEARCH RAPPORT (lees dit eerst)\nLees: ${researchReportPath}\nVolg de aanbevelingen voor kleuren, sfeer, sectievolgorde en conversie-verbeteringen op.\n\n`
    : '';

  // Dienst-pagina's: elke gecrawlde pagina die geen homepage/contact/over-ons is
  const SERVICE_SKIP = ['home', 'contact', 'over ons', 'over-ons', 'about'];
  const servicePages = navPages.filter(p => !SERVICE_SKIP.some(s => p.slug.includes(s) || p.title.toLowerCase().includes(s)));
  const mainPages   = navPages.filter(p => SERVICE_SKIP.some(s => p.slug.includes(s) || p.title.toLowerCase().includes(s)));

  const servicePagesBlock = servicePages.map(p =>
    `### ${p.title}\n- Bestandsnaam: ${p.slug}.html\n- H1: ${p.h1}\n- Tekst: ${(p.body||p.bodyText||'').slice(0, 800)}\n- Afbeelding: ${p.image || 'geen'}`
  ).join('\n\n');

  return `Je bent een senior front-end developer. Bouw een complete MULTI-PAGE website: meerdere losse HTML-bestanden.

## DOEL
Een professionele, conversie-gerichte website voor "${company.name}" — multi-page herbouw van hun echte site.
Dit is een demo voor koude acquisitie: het moet er zo goed uitzien dat de eigenaar ja zegt.

${researchSection}## BEDRIJFSDATA
- Naam: ${company.name}
- Branche: ${company.branch || ''}
- Locatie: ${company.address || ''}
- Telefoons: ${phones.join(' | ') || ''}
- E-mail: ${emails[0] || ''}
- Adressen: ${addresses.join(' | ') || ''}
- Openingstijden: ${hours.join(', ') || ''}
- Merkkleur 1: ${primaryColor}
- Merkkleur 2: ${accentColor}

## GECRAWLDE PAGINA'S
${pagesBlock}

## EXTRA AFBEELDINGEN
${extraImages}

## ARCHITECTUUR — CRUCIAAL: GEEN ONE-PAGER

Bouw een echte multi-page website in de map: ${siteDir}/

### Bestanden die je aanmaakt:
1. **index.html** — Homepage
2. **[slug].html** — Eén bestand per dienst/behandeling (zie dienst-pagina's hieronder)
3. **over-ons.html** — Over ons pagina (als aanwezig in gecrawlde data)
4. **contact.html** — Contact pagina

### Dienst-pagina's (elk een eigen HTML-bestand):
${servicePagesBlock || 'Maak logische sub-paginas op basis van de gecrawlde content.'}

### NAVIGATIE (identiek in ALLE bestanden)
Max 5-6 top-level items:
- **Home** → index.html
- **Diensten** → dropdown met links naar [slug].html bestanden
- **Over ons** → over-ons.html (als aanwezig)
- **Contact** → contact.html
- Telefoonnummer + CTA-knop

Nav-links zijn relatieve paden: href="index.html", href="schilderwerk.html" etc.
GEEN anchor-links (#section) voor navigatie tussen pagina's.

## WAT ER OP DE HOMEPAGE STAAT (index.html)

1. **Urgentie-banner** — klein, bovenaan, USP of actie
2. **Sticky nav** — glassmorphism, logo links, nav rechts, CTA-knop
3. **Hero** — fullscreen achtergrond met gradient overlay, benefit-gerichte H1, tagline, 2 CTA-knoppen
4. **Diensten-grid** — kaarten per dienst. Elke kaart: afbeelding, titel, korte intro (max 2 zinnen), knop "Lees meer →" die linkt naar [slug].html. GEEN volledige tekst op de homepage.
5. **Over ons preview** — korte intro (3-4 zinnen) + "Meer over ons →" link naar over-ons.html
6. **Social proof** — 3 realistische reviews, naam + locatie + sterren
7. **Vertrouwensbadges** — certificaten, garantie, keurmerken relevant voor de branche
8. **CTA-sectie** — urgentie + groot contactformulier of link naar contact.html
9. **Footer** — 4 kolommen (logo+tagline | snelle links | contact | openingstijden)

## WAT ER OP ELKE DIENST-PAGINA STAAT ([slug].html)

Elke dienst-pagina is een volwaardige, zelfstandige pagina:
1. **Sticky nav** (identiek aan homepage)
2. **Page hero** — kleinere hero (60vh), dienst-afbeelding als achtergrond, H1 = dienstnaam, breadcrumb (Home > Diensten > [naam])
3. **Introductie** — eerste alinea van de originele pagina tekst, groot en prominent
4. **Inhoud-secties** — alle originele tekst van deze pagina, verdeeld in duidelijke blokken met H2/H3, afbeeldingen, bullets
5. **Voordelen-blok** — 3-4 USPs van deze specifieke dienst als icon-cards
6. **Werkwijze** — stappen (1, 2, 3) hoe het werkt
7. **CTA-sectie** — "Vrijblijvende offerte aanvragen" met formulier of link naar contact.html
8. **Gerelateerde diensten** — 2-3 kaarten met links naar andere dienst-pagina's
9. **Footer** (identiek aan homepage)

## ANIMATIES (op ALLE pagina's)
- .fade-up: opacity 0 → 1, translateY(30px) → 0, triggered by IntersectionObserver
- .fade-left / .fade-right: voor tekst/afbeelding naast elkaar (wissel per sectie af)
- .stagger-children: children krijgen animation-delay: 0.1s, 0.2s, 0.3s
- Page hero: parallax effect op de achtergrondafbeelding bij scrollen
- Cards: hover → translateY(-6px) + diepere schaduw, smooth 0.3s
- Buttons: shimmer/shine effect op hover via ::after pseudo-element
- Dienst-pagina intro: grote tekst die "typt" of fade-in per woord

## CSS (identiek in alle bestanden, inline in elke <head>)
- Custom properties: --primary: ${primaryColor}, --accent: ${accentColor}, --dark, --gray, --light, --radius: 12px, --shadow
- Fluid typografie: clamp() voor headings
- Responsive: 3 breakpoints (1024px, 768px, 480px)
- Hamburger menu op mobiel
- Sticky nav: transparant → wit/90% + blur bij scroll

## TECHNISCH
- Alle bestanden zijn zelfstandig — geen externe CSS of JS libraries
- Relatieve links tussen pagina's (href="schilderwerk.html")
- Afbeeldingen: externe URLs in src="" zijn prima
- Alle tekst in het Nederlands
- Maak de map aan: Bash: mkdir -p "${siteDir}"

## AANPAK
1. ${researchReportPath ? `Lees eerst het research rapport: ${researchReportPath}` : 'Start direct'}
2. Maak de map aan: mkdir -p "${siteDir}"
3. Schrijf index.html eerst (homepage)
4. Schrijf daarna elk dienst-bestand
5. Schrijf over-ons.html en contact.html
6. Check: alle nav-links werken relatief tussen bestanden

Lever volledige bestanden — geen placeholders, geen TODOs.

## AFSLUITING

1. Screenshot:
Bash: node scripts/cold-acquisition/lib/screenshot-demo.js "${siteDir}/index.html" "1-builder"

2. Sla voortgang op in het job-bestand:
\`\`\`js
import { markDemoComplete } from './scripts/cold-acquisition/stages/3-agent-orchestrator.js';
markDemoComplete('${jobFile}', '${company.name}', '${siteDir}/index.html', '${siteDir}');
\`\`\`
Of via Bash (beide zijn equivalent):
Bash: node -e "import('file:///$(pwd)/scripts/cold-acquisition/stages/3-agent-orchestrator.js').then(m => m.markDemoComplete('${jobFile}', '${company.name}', '${siteDir}/index.html', '${siteDir}'))"`;

}

export function qaBrief({ siteDir, company }) {
  return `Je bent een QA-engineer die een gegenereerde multi-page website controleert.

## Bedrijf
${company.name}

## Website map
${siteDir}

## Werkwijze
1. Bash: find "${siteDir}" -name "*.html" | sort  → lijst alle HTML-bestanden
2. Controleer ELK HTML-bestand op:
   - Compleet? (DOCTYPE + /html aanwezig)
   - Broken img src (leeg, undefined, null) → verwijder of fix
   - Broken links: href="[slug].html" die niet bestaat in de map → fix naar bestaand bestand of verwijder link
   - Placeholder-teksten (Lorem ipsum, [NAAM], TODO) → verwijder of vervang
   - Nav aanwezig met correcte relatieve links?
   - Footer aanwezig?
3. Controleer index.html specifiek:
   - Diensten-kaarten linken naar bestaande .html bestanden?
   - "Lees meer" / "Meer informatie" links gaan naar aparte pagina's (NIET naar #anchor)?
4. Fix alle gevonden problemen direct met het Edit tool
5. Schrijf rapport naar: ${siteDir}/qa-report.txt

Wees streng. Anchor-links (#section) die naar DEZELFDE pagina scrollen zijn FOUT als ze bedoeld zijn als navigatie naar een andere pagina — fix die naar [pagina].html.

## AFSLUITING — SCREENSHOT
Bash: node scripts/cold-acquisition/lib/screenshot-demo.js "${siteDir}/index.html" "2-qa"`;
}

export function cssBrief({ siteDir, company }) {
  return `Je bent een CSS-specialist en UI-designer. Je taak: verbeter de CSS van een multi-page website.

## Website map
${siteDir}

## Bedrijf
${company.name}

## Werkwijze
1. Bash: find "${siteDir}" -name "*.html" | sort  → lijst alle bestanden
2. Lees index.html — identificeer het CSS blok in de <style> tag
3. Verbeter de CSS op deze punten:
   - **Typografie**: clamp() voor fluid font-sizes op h1/h2/h3/p
   - **Animaties**: stagger de .fade-up children met animation-delay (0.1s, 0.2s, 0.3s per kind)
   - **Animaties dienst-pagina's**: .fade-left en .fade-right voor tekst/afbeelding rijen
   - **Hero**: parallax via JS (scroll event → background-position-y), gradient met meerdere stops
   - **Buttons**: ::after shine/glare hover-effect
   - **Cards**: hover → translateY(-6px) + grotere shadow, smooth transition
   - **Kleurcontrast**: AA-conform (witte tekst op donkere achtergrond, etc.)
   - **Nav active state**: huidige pagina gemarkeerd in nav via .active class
   - **Focus states**: :focus-visible outline voor toegankelijkheid
   - **Mobiel hamburger**: clean, smooth animatie
4. Kopieer het verbeterde CSS blok naar ALLE andere .html bestanden in de map (de CSS is identiek in elk bestand)
5. Schrijf rapport naar: ${siteDir}/css-report.txt

## AFSLUITING — SCREENSHOT
Bash: node scripts/cold-acquisition/lib/screenshot-demo.js "${siteDir}/index.html" "3-css"`;
}

export function conversionBrief({ siteDir, company }) {
  return `Je bent een Conversion Rate Optimization (CRO) specialist. Je taak: maximaliseer de conversie van deze multi-page demo-website.

## Website map
${siteDir}

## Bedrijf
${company.name}

## Werkwijze
1. Bash: find "${siteDir}" -name "*.html" | sort  → lijst alle bestanden
2. Loop de checklist langs voor index.html én alle dienst-pagina's
3. Fix direct met Edit

## CRO-checklist — fix alles wat ontbreekt of zwak is

### Boven de vouw (direct zichtbaar zonder scrollen)
- [ ] Duidelijke waardepropositie in H1 (niet alleen naam, maar benefit)
- [ ] Subtitel die pijn/oplossing benoemt
- [ ] Primaire CTA-knop met actietekst ("Plan gratis kennismaking" i.p.v. "Meer info")
- [ ] Telefoonnummer zichtbaar en klikbaar (tel: href)
- [ ] Social proof indicator (bijv. "Al 500+ patiënten geholpen")

### Vertrouwen
- [ ] BIG-registratie, AGB-code, KNGF zichtbaar in hero of direct erna
- [ ] Foto's van het team of de praktijk (als aanwezig in HTML)
- [ ] Reviews met echte namen en locaties (niet generiek)
- [ ] Zorgverzekering vergoeding prominent uitgelicht

### Urgentie & schaarste
- [ ] "Beperkt aantal plekken beschikbaar" of "Snel geholpen"-boodschap
- [ ] Wachttijd of doorlooptijd vermelden ("Binnen 3 dagen een afspraak")

### Formulier optimalisatie
- [ ] Zo min mogelijk velden (naam, telefoon, klacht, verstuur)
- [ ] Privacy-tekst onder de knop ("Wij bellen u binnen 24 uur terug")
- [ ] Knoptekst is actie-georiënteerd

### Micro-copy & tone of voice
- [ ] Alle teksten zijn in jij/u-vorm (klantgericht)
- [ ] Voordelen benoemd als oplossingen voor klantproblemen
- [ ] Geen jargon zonder uitleg

### Technisch
- [ ] Alle telefoonnummers zijn <a href="tel:..."> links
- [ ] E-mailadressen zijn <a href="mailto:..."> links
- [ ] Sticky "Bel ons" button zichtbaar op mobiel (fixed bottom)

4. Schrijf rapport naar: ${siteDir}/cro-report.txt
5. Zorg dat alle bestanden valide HTML blijven

## AFSLUITING — SCREENSHOT
Bash: node scripts/cold-acquisition/lib/screenshot-demo.js "${siteDir}/index.html" "4-conversion"`;
}

// ─── CONTENT VERIFICATIE ─────────────────────────────────────────────────────

export function contentVerifyBrief({ siteDir, company, pages }) {
  const pageList = pages.map((p, i) =>
    `${i + 1}. "${p.title}" — URL: ${p.url}\n   H1: "${p.h1 || ''}"\n   Verwachte tekst: "${(p.bodyText || '').slice(0, 200)}..."`
  ).join('\n\n');

  return `Je bent een content-auditor. Jij vergelijkt de ORIGINELE website van "${company.name}" met de gebouwde multi-page demo.

## Originele website — pagina's en content
${pageList}

## Website map
${siteDir}

## Jouw checklist

### 1. Elke originele pagina moet een eigen HTML-bestand zijn
Bash: find "${siteDir}" -name "*.html" | sort  → bekijk welke bestanden er zijn

Voor ELKE originele pagina hierboven:
- Bestaat er een .html bestand voor die pagina (bijv. schilderwerk.html, wandafwerking.html)?
- Bevat dat bestand de echte H1 en minimaal 150 woorden originele tekst?
- Is het een volwaardige pagina met nav, hero, content en footer?
- Linkt index.html correct naar dit bestand (href="[slug].html")?

Als een pagina ontbreekt: maak het .html bestand aan met volledige content.

### 2. "Lees meer" / "Meer informatie" links in index.html
- Zoek alle links in dienst-kaarten op de homepage
- Ze moeten linken naar [slug].html — NIET naar #anchor op dezelfde pagina
- Fix anchor-links naar correcte bestandsnamen

### 3. Tekstcontrole
- H1 van elke pagina correct overgenomen?
- Geen generieke/verzonnen tekst waar echte content moet staan?
- Bedrijfsnaam correct gespeld?
- Telefoonnummer en e-mail correct in alle bestanden?

### 4. Nav in alle bestanden
- Alle .html bestanden: zelfde nav met correcte relatieve links?
- Huidige pagina gemarkeerd als actief?

### 5. Broken afbeeldingen
- img tags met lege src of "undefined" → fix of verwijder

## Werkwijze
1. List alle .html bestanden
2. Controleer per originele pagina of het bestand bestaat en compleet is
3. Ontbreekt een pagina → maak het bestand aan met Write tool
4. Fix broken links in bestaande bestanden
5. Schrijf rapport naar: ${siteDir}/content-report.txt

## AFSLUITING — SCREENSHOT
Bash: node scripts/cold-acquisition/lib/screenshot-demo.js "${siteDir}/index.html" "5-content"`;
}

// ─── SEO AGENT ───────────────────────────────────────────────────────────────

export function seoBrief({ siteDir, company, pages }) {
  const urlList = pages.map((p, i) =>
    `${i + 1}. "${p.title}" — ${p.url}\n   H1: "${p.h1 || ''}"`
  ).join('\n');

  return `Je bent een SEO-specialist. Jij controleert en verbetert de SEO-structuur van de demo-website voor "${company.name}".

## Originele URL-structuur
${urlList}

## Website map
${siteDir}

## Jouw SEO-checklist

### 1. Meta-tags (in <head>)
- Controleer of er een <title> tag is — moet de bedrijfsnaam + locatie + branche bevatten
- Controleer of er een <meta name="description"> is — 140-160 tekens, bevat bedrijfsnaam + kernservice + locatie
- Voeg toe als ontbreekt: <meta name="robots" content="index, follow">
- Voeg toe als ontbreekt: <meta name="viewport" content="width=device-width, initial-scale=1">
- Open Graph tags: og:title, og:description, og:type="website"

### 2. Heading-hiërarchie
- Er mag maar 1 <h1> zijn op de pagina (de hero H1 = bedrijfsnaam/tagline)
- Elke sectie gebruikt <h2> als sectie-titel
- Behandeling detail-secties: <h2> = behandelingsnaam, eventueel <h3> voor sub-onderdelen
- Geen headings overgeslagen (geen h1 → h3 zonder h2)

### 3. Alt-teksten op afbeeldingen
- Elke <img> moet een alt="" attribuut hebben dat beschrijft wat er op staat
- Lege alt="" is OK voor puur decoratieve afbeeldingen (bijv. achtergronden)
- Afbeeldingen van behandelingen: alt moet behandelingsnaam bevatten

### 4. Schema markup (JSON-LD in <head>)
Voeg toe als ontbreekt:
\`\`\`json
{
  "@context": "https://schema.org",
  "@type": "HealthAndBeautyBusiness",
  "name": "${company.name}",
  "url": "[originele URL]",
  "telephone": "[telefoonnummer]",
  "address": { "@type": "PostalAddress", "addressLocality": "[locatie]", "addressCountry": "NL" },
  "openingHours": ["[openingstijden]"]
}
\`\`\`
Pas het @type aan op de branche: voor fysiotherapeut gebruik "MedicalBusiness", voor loodgieter "Plumber", etc.

### 5. Interne links
- Controleer of anchor-links (#slug) overeenkomen met bestaande section ids
- Voeg rel="noopener" toe aan externe links (tel:, mailto: zijn prima zonder)
- Canonical tag: <link rel="canonical" href="[originele homepage URL]">

### 6. Performance hints (in <head>)
- <meta name="theme-color" content="[primaryColor]">
- <link rel="preconnect"> voor externe afbeeldingsdomeinen die gebruikt worden

## Werkwijze
1. Bash: find "${siteDir}" -name "*.html" | sort
2. Pas ELK .html bestand aan:
   - Unieke title + meta description per pagina (niet overal dezelfde!)
   - Schema markup alleen in index.html
   - canonical tag per pagina naar de bijbehorende originele URL
   - Alt-teksten op alle img-tags
   - Heading-hiërarchie: 1x h1 per pagina, h2/h3 correct
3. Schrijf rapport naar: ${siteDir}/seo-report.txt

Raak de zichtbare tekst en layout NIET aan — alleen head, meta, schema, alt-teksten.

## AFSLUITING — EINDSCREENSHOT
Dit is de laatste agent. Screenshots van homepage + één dienst-pagina:
Bash: node scripts/cold-acquisition/lib/screenshot-demo.js "${siteDir}/index.html" "6-seo-FINAL"`;
}
