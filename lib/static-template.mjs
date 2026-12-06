// Landing static-web: ciemny hero, indeks sekcji, karty zakresu, kontakt.
// Zero meta-tekstu typu „wersja 0.1” albo „to szkielet”.

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function landingText(answers) {
  return answers.content && typeof answers.content === 'object' ? answers.content : {};
}

function landingTitle(answers) {
  return String(answers.name ?? '')
    .replace(/(^|\s)(\p{L})/gu, (match, space, letter) => `${space}${letter.toUpperCase()}`);
}

function landingDescription(answers) {
  return landingText(answers).description || answers.problem;
}

function landingTagline(answers) {
  return landingText(answers).tagline || 'strona oficjalna';
}

function landingCta(answers) {
  const value = String(landingText(answers).cta || 'Napisz').trim();
  return /@|https?:|…/i.test(value) || value.length > 40 ? 'Napisz' : value;
}

function landingLogo(answers) {
  if (answers.logo) {
    return `<img class="brand-logo" src="./${escapeHtml(answers.logo)}" alt="">`;
  }
  return `<span class="brand-mark" aria-hidden="true">${escapeHtml(String(answers.name ?? '?').slice(0, 1).toUpperCase())}</span>`;
}

function landingContact(answers) {
  const contact = String(answers.contact ?? '').trim();
  if (!contact) return '<span class="contact-link">Uzupełnij dane kontaktowe</span>';
  const safe = escapeHtml(contact);
  if (/^https:\/\//i.test(contact)) return `<a class="contact-link" href="${safe}" rel="noopener">${safe}</a>`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return `<a class="contact-link" href="mailto:${safe}">${safe}</a>`;
  return `<span class="contact-link">${safe}</span>`;
}

function landingSections(answers) {
  const content = landingText(answers);
  const sections = Array.isArray(content.sections) && content.sections.length
    ? content.sections.slice(0, 3)
    : [
        { title: 'Czym się zajmuję', body: 'Dodaj konkretny opis swojej pracy, oferty albo projektu.' },
        { title: 'Co dostajesz', body: 'Wypisz trzy rzeczy, które odbiorca ma zrozumieć.' },
        { title: 'Jak zacząć', body: 'Dodaj jedno wezwanie do działania i prawdziwy kontakt.' },
      ];
  return sections
    .map(
      (section, index) => `<article class="scope-card">
            <span class="scope-num">0${index + 1}</span>
            <h3>${escapeHtml(section.title)}</h3>
            <p>${escapeHtml(section.body)}</p>
          </article>`,
    )
    .join('\n          ');
}

function landingIndex(answers) {
  const content = landingText(answers);
  const sections = Array.isArray(content.sections) ? content.sections.slice(0, 3) : [];
  return sections
    .map(
      (section, index) => `<li><span class="index-num">0${index + 1}</span><strong>${escapeHtml(section.title)}</strong></li>`,
    )
    .join('\n            ');
}

export function staticBase(answers, plan) {
  const title = landingTitle(answers);
  const description = landingDescription(answers);
  const tagline = landingTagline(answers);
  const cta = landingCta(answers);
  const differences = String(answers.differences ?? '').trim();

  return {
    'index.html': `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(description).slice(0, 160)}">
  <meta name="theme-color" content="#1f5138">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <a class="skip" href="#main">Przejdź do treści</a>

  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="#main">
        ${landingLogo(answers)}
        <span>${escapeHtml(title)}</span>
      </a>
      <nav aria-label="Sekcje strony">
        <a href="#o-projekcie">O projekcie</a>
        <a href="#zakres">Zakres</a>
        <a href="#kontakt">Kontakt</a>
      </nav>
    </div>
  </header>

  <main id="main">
    <section class="hero">
      <div class="wrap hero-grid">
        <div class="hero-copy">
          <p class="eyebrow">${escapeHtml(tagline)}</p>
          <h1>${escapeHtml(title)}</h1>
          <p class="lede">${escapeHtml(description)}</p>
          <div class="actions">
            <a class="btn btn-copper" href="#kontakt">${escapeHtml(cta)}</a>
            <a class="btn btn-outline" href="#zakres">Zobacz zakres</a>
          </div>
        </div>
        <aside class="hero-index" aria-label="Spis treści">
          <p class="index-label">W skrócie</p>
          <ol>
            ${landingIndex(answers)}
          </ol>
          <p class="index-foot">${differences ? escapeHtml(differences) : 'Trzy obszary, jedna strona.'}</p>
        </aside>
      </div>
    </section>

    <section class="section intro" id="o-projekcie">
      <div class="wrap intro-grid">
        <div>
          <p class="eyebrow">O projekcie</p>
          <h2>Czym się zajmuję</h2>
        </div>
        <div>
          <p class="prose">${escapeHtml(description)}</p>
          ${differences ? `<p class="principle"><span>Zasada</span>${escapeHtml(differences)}</p>` : ''}
        </div>
      </div>
    </section>

    <section class="section scope" id="zakres">
      <div class="wrap">
        <div class="section-head">
          <p class="eyebrow">Zakres</p>
          <h2>Co znajdziesz</h2>
        </div>
        <div class="scope-grid">
          ${landingSections(answers)}
        </div>
      </div>
    </section>

    <section class="contact-band" id="kontakt">
      <div class="wrap contact-grid">
        <div>
          <p class="eyebrow">Kontakt</p>
          <h2>Porozmawiajmy o projekcie</h2>
          <p>Napisz, jeśli chcesz omówić zakres, wdrożenie albo rozwój.</p>
        </div>
        <div class="contact-action">
          ${landingContact(answers)}
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="wrap">
      <p>© <span id="year">2026</span> ${escapeHtml(title)}</p>
      <p><a href="#main">Do góry</a></p>
    </div>
  </footer>

  <script type="module" src="./src/app.js"></script>
</body>
</html>
`,
    'styles.css': `:root {
  color-scheme: light;
  --paper: #f4efe3;
  --paper-2: #fbf8ef;
  --ink: #19211b;
  --muted: #5c6459;
  --line: #d9cfba;
  --green: #1f5138;
  --green-2: #2b6a4b;
  --copper: #a34d12;
  --copper-soft: #f1ddca;
  --radius: 18px 5px 18px 5px;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  background-color: var(--paper);
  background-image:
    radial-gradient(circle at 12% -8%, #fffaf0 0, rgba(255, 250, 240, 0) 42%),
    repeating-linear-gradient(0deg, rgba(25, 33, 27, 0.016) 0 1px, transparent 1px 7px);
  color: var(--ink);
  font: 1rem/1.62 "Segoe UI", system-ui, -apple-system, sans-serif;
}
h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; font-weight: 600; line-height: 1.1; margin: 0 0 .45em; }
h1 { font-size: clamp(2.6rem, 6.4vw, 5rem); letter-spacing: -.03em; }
h2 { font-size: clamp(1.8rem, 3.6vw, 2.9rem); letter-spacing: -.02em; }
p { margin: 0 0 .95em; }
a { color: var(--green); text-underline-offset: 3px; }
code, .mono { font-family: Consolas, "Cascadia Mono", monospace; font-size: .88em; }
.wrap { width: min(1120px, 100% - 2.5rem); margin-inline: auto; }
.skip { position: absolute; left: -999px; top: 0; }
.skip:focus { left: 1rem; top: 1rem; z-index: 50; background: var(--paper-2); padding: .6rem .9rem; border: 2px solid var(--green); border-radius: 8px; }

.site-header { position: sticky; top: 0; z-index: 20; background: rgba(251, 248, 239, .92); border-bottom: 1px solid var(--line); backdrop-filter: blur(8px); }
.site-header .wrap { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 66px; }
.brand { display: inline-flex; align-items: center; gap: .6rem; color: var(--ink); text-decoration: none; font-family: Georgia, serif; font-size: 1.2rem; }
.brand-mark { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px 3px 10px 3px; background: linear-gradient(145deg, var(--copper), var(--green)); color: #fff8ea; font-weight: 700; }
.brand-logo { width: 36px; height: 36px; object-fit: contain; border-radius: 8px; background: var(--paper-2); }
nav { display: flex; gap: .2rem; flex-wrap: wrap; }
nav a { color: var(--ink); text-decoration: none; padding: .45rem .65rem; border-radius: 8px; font-size: .94rem; }
nav a:hover { background: rgba(31, 81, 56, .08); }

.hero {
  position: relative;
  overflow: hidden;
  background: var(--green);
  color: #f7f2e4;
  padding: clamp(3rem, 7vw, 5.5rem) 0 clamp(3rem, 6vw, 5rem);
}
.hero::before {
  content: "";
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(247, 242, 228, .06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(247, 242, 228, .06) 1px, transparent 1px);
  background-size: 72px 72px;
  mask-image: linear-gradient(180deg, #000 0%, transparent 92%);
}
.hero::after {
  content: "";
  position: absolute;
  width: 36rem;
  height: 36rem;
  right: -12rem;
  top: -18rem;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(163, 77, 18, .38), transparent 66%);
}
.hero-grid { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, .75fr); gap: clamp(2rem, 5vw, 4rem); align-items: end; }
.hero-copy h1 { color: #fbf7ea; max-width: 13ch; }
.eyebrow { display: flex; align-items: center; gap: .55rem; flex-wrap: wrap; font-family: Consolas, monospace; font-size: .72rem; letter-spacing: .13em; text-transform: uppercase; color: var(--copper); margin-bottom: .8rem; }
.eyebrow::before { content: ""; width: 22px; height: 1px; background: currentColor; }
.hero .eyebrow { color: #e9c9a4; }
.lede { font-size: 1.08rem; color: #d7e0d2; max-width: 58ch; }
.actions { display: flex; flex-wrap: wrap; gap: .6rem; margin-top: 1.4rem; }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: .6rem 1.1rem; border-radius: 10px; border: 1px solid transparent; font-weight: 650; text-decoration: none; }
.btn-copper { background: var(--copper); color: #fff7ea; }
.btn-copper:hover { background: #8c3f0c; }
.btn-outline { color: #f7f2e4; border-color: rgba(247, 242, 228, .42); }
.btn-outline:hover { background: rgba(247, 242, 228, .1); }
.hero-index { border: 1px solid rgba(247, 242, 228, .22); background: rgba(255, 255, 255, .045); border-radius: var(--radius); padding: 1.15rem 1.2rem; backdrop-filter: blur(6px); }
.index-label { font-family: Consolas, monospace; font-size: .7rem; letter-spacing: .14em; text-transform: uppercase; color: #e9c9a4; margin-bottom: .7rem; }
.hero-index ol { list-style: none; margin: 0; padding: 0; display: grid; gap: .7rem; }
.hero-index li { display: grid; grid-template-columns: 2rem 1fr; gap: .55rem; align-items: baseline; border-top: 1px solid rgba(247, 242, 228, .16); padding-top: .7rem; }
.hero-index li:first-child { border-top: 0; padding-top: 0; }
.index-num { font-family: Consolas, monospace; font-size: .72rem; color: #e9c9a4; }
.hero-index strong { font-family: Georgia, serif; font-size: 1.02rem; color: #fbf7ea; font-weight: 600; }
.index-foot { margin: 1rem 0 0; padding-top: .8rem; border-top: 1px solid rgba(247, 242, 228, .16); color: #c9d6c4; font-size: .84rem; }

.section { padding: clamp(2.8rem, 6vw, 4.6rem) 0; }
.intro-grid { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr); gap: clamp(1.5rem, 4vw, 4rem); align-items: start; }
.prose { font-size: 1.12rem; color: var(--muted); max-width: 62ch; }
.principle { border-left: 3px solid var(--copper); background: var(--copper-soft); padding: .7rem .9rem; border-radius: 0 8px 8px 0; font-size: .92rem; color: #5d3b22; }
.principle span { display: block; font-family: Consolas, monospace; font-size: .68rem; letter-spacing: .12em; text-transform: uppercase; color: #7a3a0c; margin-bottom: .2rem; }
.scope { background: #efe7d6; border-block: 1px solid var(--line); }
.section-head { max-width: 60ch; margin-bottom: 1.6rem; }
.scope-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .9rem; }
.scope-card { background: var(--paper-2); border: 1px solid var(--line); border-top: 3px solid var(--green); border-radius: 4px 14px 4px 14px; padding: 1.15rem; }
.scope-num { display: block; font-family: Consolas, monospace; font-size: .75rem; color: var(--copper); margin-bottom: .55rem; }
.scope-card h3 { font-size: 1.12rem; margin-bottom: .35rem; }
.scope-card p { color: var(--muted); font-size: .93rem; margin: 0; }

.contact-band { background: var(--ink); color: #f7f2e4; padding: clamp(2.6rem, 5vw, 4rem) 0; }
.contact-band .eyebrow { color: #e9c9a4; }
.contact-band h2 { color: #fbf7ea; }
.contact-band p { color: #cbd4c6; }
.contact-grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, .8fr); gap: 2rem; align-items: center; }
.contact-action { justify-self: end; }
.contact-link { display: inline-block; max-width: 100%; overflow-wrap: anywhere; background: #f7f2e4; color: var(--ink); border: 1px solid #f7f2e4; border-radius: 10px; padding: .9rem 1.1rem; text-decoration: none; font-family: Consolas, monospace; font-size: .92rem; }
.contact-link:hover { background: #fff; }

.site-footer { background: var(--ink); color: #9da99a; border-top: 1px solid rgba(247, 242, 228, .12); padding: 1.2rem 0 1.8rem; font-size: .82rem; }
.site-footer .wrap { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .6rem 1.5rem; }
.site-footer p { margin: 0; }
.site-footer a { color: #d7e0d2; }
:focus-visible { outline: 3px solid #e9c9a4; outline-offset: 2px; }
.hero :focus-visible { outline-color: #fff; }

@media (max-width: 900px) {
  .hero-grid, .intro-grid, .contact-grid { grid-template-columns: 1fr; }
  .hero-index { max-width: 34rem; }
  .contact-action { justify-self: start; }
  .scope-grid { grid-template-columns: 1fr; }
  .hero h1 { max-width: 16ch; }
}
@media (max-width: 640px) {
  nav a:not(:last-child) { display: none; }
  .brand { font-size: 1.05rem; }
  .hero { padding-top: 2.2rem; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  * { transition: none !important; animation: none !important; }
}
`,
    'robots.txt': 'User-agent: *\nAllow: /\n',
    'src/domain.mjs': `export function normalizeTitle(value) {\n  return String(value ?? '').trim().replace(/\\s+/g, ' ');\n}\n`,
    'src/app.js': `const year = document.querySelector('#year');\nif (year) year.textContent = String(new Date().getFullYear());\n`,
    'tests/domain.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTitle } from '../src/domain.mjs';

test('normalizeTitle przycina i scala białe znaki', () => {
  assert.equal(normalizeTitle('  Portfolio\\n  Dremaus '), 'Portfolio Dremaus');
});
`,
    'tests/smoke.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('strona ma język, tytuł i skip link', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /<html lang="pl">/);
  assert.match(html, /<title>.+<\\/title>/);
  assert.match(html, /class="skip"/);
  assert.match(html, /meta name="description"/);
});

test('to landing, nie formularz CRUD', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /id="o-projekcie"/);
  assert.match(html, /id="zakres"/);
  assert.match(html, /id="kontakt"/);
  assert.doesNotMatch(html, /<form/i);
  assert.doesNotMatch(html, /Nowy wpis/);
});

test('brak meta-tekstu szkieletu i zewnętrznych skryptów', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.doesNotMatch(html, /wersja 0\\.1|Strona startowa|gotowa do edycji|To szkielet/i);
  assert.doesNotMatch(html, /https?:\\/\\//);
});
`,
    'README.md': `# ${answers.name}\n\n${answers.problem}\n\n## Start\n\nOtwórz \`index.html\` albo uruchom prosty serwer statyczny:\n\n\`\`\`bash\nnpx serve .\n\`\`\`\n\n## Co edytować\n\n- \`index.html\` — treść, sekcje, kontakt.\n- \`styles.css\` — wygląd.\n- \`assets/uploads/\` — logo i pliki.\n\n## Czego nie ma\n\n- backendu, formularza i zbierania danych,\n- płatności i integracji,\n- gotowej treści marketingowej — to landing startowy.\n`,
  };
}
