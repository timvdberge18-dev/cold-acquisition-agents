// ─── CSS ────────────────────────────────────────────────────────────────────

export function buildCssPrompt({ company, siteData, branch }) {
  const colors = siteData.colors?.length ? siteData.colors.join(', ') : '#1a4fa0, #2ea3f2, #ffffff';
  return `Genereer een volledig modern CSS design-systeem voor een ${branch} website: "${company.name}".

Kleuren van hun huidige site: ${colors}

Verplicht aanwezig:
- CSS custom properties: --primary, --accent, --dark, --light, --radius, --shadow
- System-ui font stack, mooie line-height en letter-spacing
- Sticky nav: .nav.scrolled krijgt box-shadow + witte achtergrond, initieel transparant
- .fade-up class: opacity:0 translate-y:30px → na .visible: opacity:1 translate-y:0 (transition 0.6s)
- Hero: min-height 90vh, background-image overlay met gradient, grote h1, subtitel, CTA
- .btn en .btn-outline: gradient achtergrond, border-radius, hover lift + shine pseudo-element
- .card: border-radius, box-shadow, hover transform scale(1.02) + shadow dieper
- Section alternerende achtergronden, ruime padding
- Grid layouts voor diensten (auto-fill minmax 280px)
- Clip-path wave-divider tussen secties (.wave-top)
- Contactformulier: nette inputs met focus-ring in accent-kleur
- Footer: donkere achtergrond, witte tekst
- Media queries voor tablet (768px) en mobiel (480px)

Geef ALLEEN de CSS-tekst terug (geen <style> tags, geen uitleg).`;
}

// ─── HEADER + HERO + OVER ONS ────────────────────────────────────────────────

export function buildHeaderPrompt({ company, siteData, branch }) {
  const pages = siteData.pages || [];
  const images = siteData.images || [];
  const phones = siteData.phones?.join(' | ') || '';
  const email = siteData.emails?.[0] || '';
  const homePage = pages[0] || {};
  const heroImg = images[0] || '';
  const overImg = images[1] || images[0] || '';

  const aboutText = pages.find(p =>
    /over|about|wie|team/i.test(p.title + p.url)
  )?.bodyText || homePage.bodyText || '';

  return `Genereer HTML-secties voor "${company.name}" (${branch}).

BELANGRIJK: Schrijf GEEN <!DOCTYPE>, <html>, <head>, <style> of <body> — die worden al door de omgeving toegevoegd.
Gebruik alleen de CSS klassen: .nav, .nav.scrolled, .hero, .btn, .btn-outline, .card, .fade-up, .wave-top, .section, .container, .grid.

Sluit af na </section> van "Over ons". Geen </body> of </html>.

## Data
- Naam: ${company.name}
- Branche: ${branch}
- Locatie: ${company.address || 'Nederland'}
- Telefoon: ${phones}
- E-mail: ${email}
- Hero afbeelding URL: ${heroImg}
- Over-ons afbeelding URL: ${overImg}
- Hero tekst / tagline: ${(homePage.h1 || homePage.bodyText || '').slice(0, 300)}
- Over ons tekst: ${aboutText.slice(0, 600)}

## Structuur die JIJ genereert:
1. <nav>: logo links (bedrijfsnaam als tekst), menu rechts met ankers (#diensten #over #contact), telefoon rechts
2. <section id="hero">: hero afbeelding als inline style background-image + donkere overlay, grote h1, p tagline, twee knoppen (.btn en .btn-outline)
3. <section id="over" class="section">: .fade-up div, afbeelding links + tekst rechts in grid, echte over-ons tekst

Geef ALLEEN de HTML-secties. Stop na </section> van "Over ons". Absoluut geen <!DOCTYPE>, <html>, <head>, <style>, <body>, </body> of </html>.`;
}

// ─── DIENSTEN / BEHANDELINGEN ────────────────────────────────────────────────

export function buildServicesPrompt({ company, siteData, branch }) {
  const pages = siteData.pages || [];
  const images = siteData.images || [];

  const servicePages = pages.filter(p =>
    !/over|about|contact|vergoed|eigen.risico|home/i.test(p.title + p.url)
  );
  const allPages = servicePages.length > 0 ? servicePages : pages;

  const servicesBlock = allPages.map((p, i) => {
    const img = images[i + 2] || images[i] || '';
    return `Service ${i + 1} — ${p.title || p.h1 || 'Behandeling'}
Tekst: ${p.bodyText.slice(0, 400)}
Afbeelding: ${img}`;
  }).join('\n\n');

  const extraPages = pages.filter(p =>
    /vergoed|eigen.risico|locatie|tarieven/i.test(p.title + p.url)
  );

  const extraBlock = extraPages.map(p =>
    `Extra sectie "${p.title}": ${p.bodyText.slice(0, 300)}`
  ).join('\n\n');

  return `Genereer het TWEEDE DEEL van een HTML-pagina voor "${company.name}" (${branch}).

Jij genereert ALLEEN sectie-HTML (geen <html>, <head>, <body>, geen </body> of </html>).
Gebruik de CSS klassen die al gedefinieerd zijn: .card, .fade-up, .wave-top, .btn, grid layouts.

## Diensten / behandelingen (gebruik echte tekst en afbeeldingen)
${servicesBlock}

## Extra informatie-secties (als aanwezig)
${extraBlock || 'Geen extra secties gevonden.'}

## Structuur die JIJ genereert:
1. <section id="diensten">: H2 "Onze behandelingen", CSS grid met .card per dienst
   - Elke card: <img> met de bijbehorende afbeelding URL, h3 titel, p tekst, .btn "Meer info"
   - .fade-up animatie op elke card
2. Wave-divider: <div class="wave-top"></div> of clip-path element tussen secties
3. Eventuele extra secties (vergoedingen, eigen risico, locaties) als aparte <section>

Geef ALLEEN de sectie-HTML. Geen openings- of sluitingstags van het document.`;
}

// ─── CONTACT + FOOTER + SCRIPTS ─────────────────────────────────────────────

export function buildFooterPrompt({ company, siteData, branch }) {
  const phones = siteData.phones?.join(' | ') || '';
  const email = siteData.emails?.[0] || '';
  const pages = siteData.pages || [];
  const contactPage = pages.find(p => /contact/i.test(p.title + p.url));
  const contactText = contactPage?.bodyText || '';
  const addresses = contactText.match(/[A-Z][a-z]+(straat|weg|laan|plein|dreef|kade|dijk)[^,\n]{0,40}/g) || [];

  return `Genereer het LAATSTE DEEL van een HTML-pagina voor "${company.name}" (${branch}).

Genereer de contact-sectie, footer en JavaScript. Schrijf GEEN </body> of </html> — die worden automatisch toegevoegd.
Gebruik de CSS klassen die al gedefinieerd zijn: .fade-up, .btn, inputs, footer stijlen.

## Contact data
- Telefoon: ${phones}
- E-mail: ${email}
- Adressen: ${addresses.join(' | ') || company.address || 'zie website'}
- Extra contactinfo: ${contactText.slice(0, 300)}

## Structuur die JIJ genereert:
1. <div class="wave-top"></div> divider
2. <section id="contact">: twee kolommen
   - Links: contactformulier (naam, email, telefoon, bericht textarea, verstuur .btn) — niet-functioneel
   - Rechts: adreskaart met iconen (📍 adres, 📞 telefoon, ✉️ email), openingstijden als gevonden
3. <footer>: logo/naam links, snelle links midden, contact rechts, onderaan copyright regel
   - Voeg toe: <small>Demo herbouw — professionele websites op maat</small>
4. <script> inline met:
   - IntersectionObserver die .visible toevoegt aan elk .fade-up element zodra het in beeld komt
   - Smooth scroll voor alle anker-links
   - Nav .scrolled class toevoegen bij window.scrollY > 50

Geef ALLEEN de HTML-secties terug. Geen </body> of </html> toevoegen.`;
}

// ─── EMAIL BODY ──────────────────────────────────────────────────────────────

export function buildEmailBody({ company, branch, demoUrl }) {
  const firstName = company.name.split(' ')[0];
  const demoLine = demoUrl
    ? `<p>Ik heb een <strong>gratis demo</strong> gemaakt — bekijk hem hier: <a href="${demoUrl}">${demoUrl}</a></p>`
    : `<p>Ik heb een <strong>gratis demo</strong> gemaakt — een volledig herbouwde versie van jullie site, modern en professioneel. Open de bijlage in je browser.</p>`;
  return `<!DOCTYPE html>
<html lang="nl">
<head><meta charset="UTF-8"></head>
<body style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <p>Beste ${firstName},</p>
  <p>Ik ben ${company.name} tegengekomen en heb even naar jullie website gekeken. Er liggen kansen om meer klanten online aan te trekken.</p>
  ${demoLine}
  <p>Geen verplichtingen. Interesse? Dan plan ik graag een kort gesprek in.</p>
  <p>Met vriendelijke groet,<br><strong>[UW NAAM]</strong><br>[UW TELEFOON]</p>
</body>
</html>`;
}
