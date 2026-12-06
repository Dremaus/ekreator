// Szablony profili. Zasada: każdy wygenerowany plik ma sens albo test.
// Dwa profile są pełne (node-service, pwa-react); pozostałe są oznaczone beta.

import { PROFILES } from './interview.mjs';

const NAME_PLACEHOLDER = '__NAME__';

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function readme(answers, plan, extra = '') {
  return `# ${answers.name}\n\n${answers.problem}\n\n## Start\n\n\`\`\`bash\n${plan.runCommand}\n\`\`\`\n\n## Testy\n\n\`\`\`bash\n${answers.profile === 'python-desktop' ? 'python -m unittest discover -s tests -v' : 'node --test "tests/*.test.mjs"'}\n\`\`\`\n\n## Zakres v1\n\n${plan.stages.map((stage) => `- ${stage.title} — ${stage.goal}`).join('\n')}\n\n## Czego aplikacja nie robi\n\n${answers.hardNo}\n\n## Warunek „gotowe”\n\n${answers.success}\n\n## Ograniczenia\n\n- Profil: **${plan.profileLabel}** (${plan.maturity}).\n- To szkielet wygenerowany przez eKreator, nie ukończony produkt.\n- Bramki uruchamiasz w panelu eKreator (projekt → szczegóły techniczne); opis w \`docs/GATES.md\`.\n${extra}`;
}

const DOMAIN_JS = `// Domena: walidacja bez UI i bez bazy. Komunikaty po polsku, bez cichych fallbacków.
export class DomainError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}

export function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError('invalid_input', 'Pole "' + field + '" jest wymagane.');
  }
  return value.trim();
}

export function normalizeTitle(value) {
  return requireText(value, 'title').replace(/\\s+/g, ' ');
}
`;

const DOMAIN_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError, normalizeTitle, requireText } from '../src/domain.mjs';

test('requireText odrzuca puste i nie-tekst', () => {
  assert.throws(() => requireText('   ', 'title'), DomainError);
  assert.throws(() => requireText(null, 'title'), DomainError);
  assert.throws(() => requireText(3, 'title'), DomainError);
});

test('requireText przycina tekst', () => {
  assert.equal(requireText('  Kurs  ', 'title'), 'Kurs');
});

test('normalizeTitle scala białe znaki', () => {
  assert.equal(normalizeTitle('  Jazda\\n  próbna '), 'Jazda próbna');
});
`;

const STORE_JS = `// Atomowy zapis JSON: tmp + rename. Restart nie zostawia połowy pliku.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function createStore(file, seed = []) {
  let items = seed;
  if (existsSync(file)) {
    const raw = readFileSync(file, 'utf8');
    items = raw.trim() ? JSON.parse(raw) : [];
  }

  function persist() {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf8');
    renameSync(tmp, file);
  }

  return {
    list() {
      return items.map((item) => ({ ...item }));
    },
    count() {
      return items.length;
    },
    add(input) {
      const item = { id: items.length + 1, ...input, createdAt: new Date().toISOString() };
      items.push(item);
      persist();
      return { ...item };
    },
  };
}
`;

const STORE_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.mjs';

function tempFile() {
  return join(mkdtempSync(join(tmpdir(), 'app-store-')), 'items.json');
}

test('zapis przetrwa restart', () => {
  const file = tempFile();
  const first = createStore(file);
  first.add({ title: 'Pierwszy' });
  const second = createStore(file);
  assert.equal(second.count(), 1);
  assert.equal(second.list()[0].title, 'Pierwszy');
});

test('lista jest kopią, nie referencją', () => {
  const store = createStore(tempFile());
  store.add({ title: 'A' });
  const list = store.list();
  list[0].title = 'zmienione';
  assert.equal(store.list()[0].title, 'A');
});
`;

const SERVER_JS = `// Minimalne API: health, lista, zapis. Jeden format błędu.
import { createServer } from 'node:http';
import { DomainError } from './domain.mjs';

const LIMIT = 64 * 1024;

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'x-content-type-options': 'nosniff',
  });
  res.end(payload);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMIT) throw new DomainError('payload_too_large', 'Żądanie przekracza 64 KB.');
    chunks.push(chunk);
  }
  if (!chunks.length) throw new DomainError('invalid_json', 'Brak treści żądania.');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new DomainError('invalid_json', 'Treść nie jest poprawnym JSON-em.');
  }
}

export function createApp({ store }) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    try {
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return send(res, 200, { status: 'ok', items: store.count() });
      }
      if (req.method === 'GET' && url.pathname === '/api/items') {
        return send(res, 200, { items: store.list() });
      }
      if (req.method === 'POST' && url.pathname === '/api/items') {
        const body = await readJson(req);
        const title = String(body.title ?? '').trim();
        if (!title) throw new DomainError('invalid_input', 'Pole "title" jest wymagane.');
        const item = store.add({ title });
        return send(res, 201, item);
      }
      return send(res, 404, { error: { code: 'not_found', message: 'Nie znaleziono zasobu.' } });
    } catch (error) {
      const status = error.code === 'payload_too_large' ? 413 : 400;
      return send(res, status, {
        error: { code: error.code ?? 'internal_error', message: error.message },
      });
    }
  });
}
`;

const START_JS = `import { join } from 'node:path';
import { createApp } from './server.mjs';
import { createStore } from './store.mjs';

const APP_NAME = __NAME__;
const dataFile = process.env.DATA_FILE ?? join(process.cwd(), 'data', 'items.json');
const port = Number(process.env.PORT ?? 4310);
const app = createApp({ store: createStore(dataFile) });

app.listen(port, '127.0.0.1', () => {
  console.log(APP_NAME + ': http://127.0.0.1:' + port);
});
`;

const SERVER_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/server.mjs';
import { createStore } from '../src/store.mjs';

async function start(t) {
  const file = join(mkdtempSync(join(tmpdir(), 'app-api-')), 'items.json');
  const server = createApp({ store: createStore(file) });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

test('health odpowiada i liczy elementy', async (t) => {
  const base = await start(t);
  const response = await fetch(base + '/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', items: 0 });
});

test('zapis wymaga tytułu', async (t) => {
  const base = await start(t);
  const response = await fetch(base + '/api/items', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: '   ' }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error.code, 'invalid_input');
});

test('zapis i odczyt', async (t) => {
  const base = await start(t);
  const created = await fetch(base + '/api/items', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Pierwszy' }),
  });
  assert.equal(created.status, 201);
  const list = await fetch(base + '/api/items');
  const body = await list.json();
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].title, 'Pierwszy');
});
`;

const NODE_BASE = (answers, plan) => ({
  'package.json': JSON.stringify(
    {
      name: plan.slug,
      private: true,
      version: '0.1.0',
      type: 'module',
      engines: { node: '>=20' },
      scripts: { start: 'node src/start.mjs', test: 'node --test "tests/*.test.mjs"' },
    },
    null,
    2,
  ) + '\n',
  'README.md': readme(answers, plan),
  '.gitignore': 'node_modules/\ndata/\n.forge/evidence/\n*.tmp\n',
  'src/domain.mjs': DOMAIN_JS,
  'src/store.mjs': STORE_JS,
  'src/server.mjs': SERVER_JS,
  'src/start.mjs': START_JS.replaceAll(NAME_PLACEHOLDER, JSON.stringify(answers.name)),
  'tests/domain.test.mjs': DOMAIN_TEST,
  'tests/store.test.mjs': STORE_TEST,
  'tests/server.test.mjs': SERVER_TEST,
});

const BROWSER_STORE_JS = `// Magazyn klucz-wartość dla przeglądarki; ten sam kontrakt w Node (fake storage w testach).
export function createKeyValueStore(storage, key) {
  function read() {
    try {
      const raw = storage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function write(items) {
    storage.setItem(key, JSON.stringify(items));
  }

  return {
    list: () => read().map((item) => ({ ...item })),
    count: () => read().length,
    add(input) {
      const items = read();
      const item = { id: items.length + 1, ...input, createdAt: new Date().toISOString() };
      items.push(item);
      write(items);
      return { ...item };
    },
  };
}
`;

const BROWSER_STORE_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeyValueStore } from '../src/store.mjs';

function memoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
  };
}

test('zapis przeżywa nową instancję magazynu', () => {
  const storage = memoryStorage();
  createKeyValueStore(storage, 'items').add({ title: 'A' });
  const second = createKeyValueStore(storage, 'items');
  assert.equal(second.count(), 1);
});

test('uszkodzony JSON daje pustą listę, nie wyjątek', () => {
  const store = createKeyValueStore(memoryStorage({ items: '{nie-json' }), 'items');
  assert.deepEqual(store.list(), []);
});

test('nie-tablica daje pustą listę', () => {
  const store = createKeyValueStore(memoryStorage({ items: '{"a":1}' }), 'items');
  assert.deepEqual(store.list(), []);
});
`;

function landingText(answers) {
  return answers.content && typeof answers.content === 'object' ? answers.content : {};
}

function landingDescription(answers) {
  return landingText(answers).description || answers.problem;
}

function landingTagline(answers) {
  return landingText(answers).tagline || 'strona oficjalna';
}

function landingCta(answers) {
  return landingText(answers).cta || 'Zobacz zakres';
}

function landingLogo(answers) {
  if (answers.logo) {
    return `<img class="brand-logo" src="./${escapeHtml(answers.logo)}" alt="">`;
  }
  return `<span class="brand-mark" aria-hidden="true">${escapeHtml(answers.name.slice(0, 1).toUpperCase())}</span>`;
}

function landingContact(answers) {
  const contact = String(answers.contact ?? '').trim();
  if (!contact) return '<span class="contact-placeholder mono">Uzupełnij dane kontaktowe</span>';
  const safe = escapeHtml(contact);
  if (/^https:\/\//i.test(contact)) return `<a class="contact-link" href="${safe}" rel="noopener">${safe}</a>`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return `<a class="contact-link" href="mailto:${safe}">${safe}</a>`;
  return `<span class="contact-placeholder mono">${safe}</span>`;
}

function landingSections(answers) {
  const content = landingText(answers);
  const sections = Array.isArray(content.sections) && content.sections.length
    ? content.sections.slice(0, 3)
    : [
        { title: 'Kim jesteś', body: 'Dodaj jedno zdanie o firmie, projekcie albo usłudze. To miejsce na konkret, nie slogan.' },
        { title: 'Co oferujesz', body: 'Wypisz trzy najważniejsze rzeczy, które odbiorca ma zrozumieć w pierwsze pół minuty.' },
        { title: 'Jak zacząć', body: 'Dodaj jedno wezwanie do działania: kontakt, rezerwacja albo link do dokumentacji.' },
      ];
  return sections
    .map(
      (section, index) => `<article class="card">
            <span class="num">0${index + 1}</span>
            <h3>${escapeHtml(section.title)}</h3>
            <p>${escapeHtml(section.body)}</p>
          </article>`,
    )
    .join('\n          ');
}

const STATIC_BASE = (answers, plan) => ({
  'index.html': `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(landingDescription(answers)).slice(0, 160)}">
  <meta name="theme-color" content="#1f5138">
  <title>${escapeHtml(answers.name)}</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <a class="skip" href="#main">Przejdź do treści</a>

  <header class="site-header">
    <div class="wrap">
      <a class="brand" href="#main">
        ${landingLogo(answers)}
        <span>${escapeHtml(answers.name)}</span>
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
        <div>
          <p class="eyebrow">${escapeHtml(landingTagline(answers))}</p>
          <h1>${escapeHtml(answers.name)}</h1>
          <p class="lede">${escapeHtml(landingDescription(answers))}</p>
          <div class="actions">
            <a class="btn btn-primary" href="#zakres">${escapeHtml(landingCta(answers))}</a>
            <a class="btn btn-ghost" href="#kontakt">Kontakt</a>
          </div>
        </div>
        <aside class="hero-card" aria-label="Status strony">
          <p class="mono">wersja 0.1</p>
          <h2>Strona startowa</h2>
          <ul>
            <li>bez backendu</li>
            <li>bez zbierania danych</li>
            <li>gotowa do edycji</li>
          </ul>
        </aside>
      </div>
    </section>

    <section class="section" id="o-projekcie">
      <div class="wrap narrow">
        <p class="eyebrow">o projekcie</p>
        <h2>Co tu powstaje</h2>
        <p class="prose">${escapeHtml(landingDescription(answers))}</p>
        <p class="note">To szkielet strony. Uzupełnij treść, sekcje i dane kontaktowe w <code>index.html</code>.</p>
      </div>
    </section>

    <section class="section section-alt" id="zakres">
      <div class="wrap">
        <p class="eyebrow">zakres</p>
        <h2>Trzy rzeczy na start</h2>
        <div class="cards">
          ${landingSections(answers)}
        </div>
      </div>
    </section>

    <section class="section" id="kontakt">
      <div class="wrap contact">
        <div>
          <p class="eyebrow">kontakt</p>
          <h2>Porozmawiajmy</h2>
          <p>Uzupełnij adres e-mail, telefon i linki. Strona nie zbiera danych i nie ma formularza.</p>
        </div>
        ${landingContact(answers)}
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="wrap">
      <p>© <span id="year">2026</span> ${escapeHtml(answers.name)}. Strona statyczna bez backendu.</p>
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
h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; font-weight: 600; line-height: 1.14; margin: 0 0 .45em; }
h1 { font-size: clamp(2.2rem, 5.4vw, 3.8rem); letter-spacing: -.02em; }
h2 { font-size: clamp(1.5rem, 3vw, 2.2rem); }
p { margin: 0 0 .95em; }
a { color: var(--green); text-underline-offset: 3px; }
code, .mono { font-family: Consolas, "Cascadia Mono", monospace; font-size: .88em; }
.wrap { width: min(1080px, 100% - 2.5rem); margin-inline: auto; }
.narrow { max-width: 720px; }
.skip { position: absolute; left: -999px; top: 0; }
.skip:focus { left: 1rem; top: 1rem; z-index: 50; background: var(--paper-2); padding: .6rem .9rem; border: 2px solid var(--green); border-radius: 8px; }
.site-header { position: sticky; top: 0; z-index: 20; background: rgba(251, 248, 239, .92); border-bottom: 1px solid var(--line); backdrop-filter: blur(8px); }
.site-header .wrap { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 66px; }
.brand { display: inline-flex; align-items: center; gap: .55rem; color: var(--ink); text-decoration: none; font-family: Georgia, serif; font-size: 1.2rem; }
.brand-mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px 3px 10px 3px; background: linear-gradient(145deg, var(--copper), var(--green)); color: #fff8ea; font-weight: 700; }
.brand-logo { width: 36px; height: 36px; object-fit: contain; border-radius: 8px; background: var(--paper-2); }
nav { display: flex; gap: .2rem; flex-wrap: wrap; }
nav a { color: var(--ink); text-decoration: none; padding: .45rem .65rem; border-radius: 8px; font-size: .94rem; }
nav a:hover { background: rgba(31, 81, 56, .08); }
.hero { padding: clamp(2.5rem, 7vw, 5rem) 0 clamp(2rem, 4vw, 3.2rem); }
.hero-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); gap: clamp(1.5rem, 4vw, 3rem); align-items: center; }
.eyebrow { font-family: Consolas, monospace; font-size: .76rem; letter-spacing: .12em; text-transform: uppercase; color: var(--copper); margin-bottom: .7rem; }
.lede { font-size: 1.1rem; color: var(--muted); max-width: 54ch; }
.actions { display: flex; flex-wrap: wrap; gap: .6rem; margin-top: 1.2rem; }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: .55rem 1rem; border-radius: 10px; border: 1px solid transparent; font-weight: 650; text-decoration: none; }
.btn-primary { background: var(--green); color: #f8f4e8; }
.btn-primary:hover { background: var(--green-2); }
.btn-ghost { color: var(--ink); border-color: #b8a98c; }
.btn-ghost:hover { background: rgba(31, 81, 56, .07); }
.hero-card { background: var(--paper-2); border: 1px solid var(--line); border-radius: var(--radius); padding: 1.2rem; box-shadow: 0 22px 50px -34px rgba(25, 33, 27, .6); }
.hero-card h2 { font-size: 1.3rem; margin-bottom: .5rem; }
.hero-card ul { margin: 0; padding-left: 1.1rem; color: var(--muted); }
.hero-card .mono { color: var(--copper); margin-bottom: .3rem; }
.section { padding: clamp(2.2rem, 5vw, 3.8rem) 0; }
.section-alt { background: rgba(251, 248, 239, .74); border-block: 1px solid var(--line); }
.prose { font-size: 1.08rem; max-width: 64ch; }
.note { border-left: 3px solid var(--copper); background: var(--copper-soft); padding: .6rem .8rem; border-radius: 0 8px 8px 0; font-size: .9rem; }
.cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .8rem; margin-top: 1.2rem; }
.card { background: var(--paper-2); border: 1px solid var(--line); border-radius: 14px 4px 14px 4px; padding: 1rem; }
.card .num { font-family: Georgia, serif; color: var(--copper); font-size: 1.4rem; }
.card h3 { margin-top: .2rem; }
.card p { color: var(--muted); font-size: .92rem; margin: 0; }
.contact { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1.2rem; }
.contact-placeholder { background: var(--paper-2); border: 1px dashed #b8a98c; border-radius: 10px; padding: .8rem 1rem; }
.contact-link { display: inline-block; background: var(--paper-2); border: 1px solid #b8a98c; border-radius: 10px; padding: .8rem 1rem; text-decoration: none; font-family: Consolas, monospace; }
.site-footer { border-top: 1px solid var(--line); padding: 1.4rem 0 2.2rem; color: var(--muted); font-size: .84rem; }
.site-footer .wrap { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .6rem 1.5rem; }
.site-footer p { margin: 0; }
:focus-visible { outline: 3px solid var(--copper); outline-offset: 2px; }
@media (max-width: 760px) {
  .hero-grid { grid-template-columns: 1fr; }
  .cards { grid-template-columns: 1fr; }
  nav a:not(:first-child) { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  * { transition: none !important; animation: none !important; }
}
`,
  'src/domain.mjs': DOMAIN_JS,
  'src/app.js': `const year = document.querySelector('#year');
if (year) year.textContent = String(new Date().getFullYear());
`,
  'tests/domain.test.mjs': DOMAIN_TEST,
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

test('brak zewnętrznych skryptów i CDN', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.doesNotMatch(html, /https?:\\/\\//);
});
`,
  'robots.txt': 'User-agent: *\nAllow: /\n',
  'README.md': readme(answers, plan, '\n## Uwaga\n\nTo jednostronicowy landing. Edytuj `index.html` i `styles.css`. Brak backendu, formularza i zbierania danych.\n'),
});

const PWA_BASE = (answers, plan) => ({
  'package.json': JSON.stringify(
    {
      name: plan.slug,
      private: true,
      version: '0.1.0',
      type: 'module',
      scripts: { dev: 'vite', build: 'tsc --noEmit && vite build', preview: 'vite preview', test: 'node --test "tests/*.test.mjs"' },
      dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
      devDependencies: { '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0', typescript: '^5.6.0', vite: '^7.0.0', '@vitejs/plugin-react': '^4.3.0' },
    },
    null,
    2,
  ) + '\n',
  'index.html': `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#1f2a24">
  <link rel="manifest" href="./manifest.webmanifest">
  <title>${escapeHtml(answers.name)}</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>
`,
  'vite.config.ts': `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
});
`,
  'tsconfig.json': JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        strict: true,
        noUncheckedIndexedAccess: true,
        skipLibCheck: true,
        noEmit: true,
      },
      include: ['src'],
    },
    null,
    2,
  ) + '\n',
  'public/manifest.webmanifest': JSON.stringify(
    {
      name: answers.name,
      short_name: answers.name.slice(0, 12),
      start_url: './',
      display: 'standalone',
      background_color: '#f7f3ea',
      theme_color: '#1f2a24',
      lang: 'pl',
    },
    null,
    2,
  ) + '\n',
  'public/sw.js': `const CACHE = '${plan.slug}-v1';
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./'])));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)));
});
`,
  'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Rejestracja SW nie może blokować startu aplikacji.
  });
}
`,
  'src/App.tsx': `import { useState } from 'react';
import { netFromGross, vatFromGross } from './money';

const EXAMPLE = 12300;

export default function App() {
  const [gross, setGross] = useState(EXAMPLE);
  const net = netFromGross(gross, 2300);
  const vat = vatFromGross(gross, 2300);

  return (
    <main>
      <h1>{${JSON.stringify(answers.name)}}</h1>
      <p>{${JSON.stringify(answers.problem)}}</p>
      <label htmlFor="gross">Kwota brutto (gr)</label>
      <input
        id="gross"
        type="number"
        min={0}
        step={1}
        value={gross}
        onChange={(event) => setGross(Number(event.target.value))}
      />
      <dl>
        <dt>Netto</dt><dd>{net} gr</dd>
        <dt>VAT 23%</dt><dd>{vat} gr</dd>
      </dl>
    </main>
  );
}
`,
  'src/money.ts': `export const BP_SCALE = 10_000;

function divideHalfUp(numerator: number, denominator: number): number {
  return Math.floor((numerator * 2 + denominator) / (2 * denominator));
}

export function netFromGross(gross: number, vatBp: number): number {
  if (!Number.isInteger(gross) || !Number.isInteger(vatBp) || gross < 0 || vatBp < 0) {
    throw new Error('Kwoty i stawki muszą być nieujemnymi liczbami całkowitymi.');
  }
  return divideHalfUp(gross * BP_SCALE, BP_SCALE + vatBp);
}

export function vatFromGross(gross: number, vatBp: number): number {
  return gross - netFromGross(gross, vatBp);
}
`,
  'src/styles.css': `:root { color-scheme: light; --paper: #f7f3ea; --ink: #1f2a24; --accent: #256b4d; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 1rem/1.6 system-ui, sans-serif; }
main { max-width: 44rem; margin: 0 auto; padding: 2rem 1rem; }
h1 { font-size: clamp(1.6rem, 4vw, 2.4rem); }
input { font: inherit; min-height: 44px; padding: .5rem; width: 100%; max-width: 16rem; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: .25rem 1rem; margin-top: 1.5rem; }
:focus-visible { outline: 3px solid #b45309; outline-offset: 2px; }
`,
  'src/lib/policy.ts': `export function dedupeKey(campaignId: string, leadId: string, stage: number): string {
  return [campaignId, leadId, stage].join(':');
}

export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  return (user.slice(0, 1) || '*') + '***@' + domain;
}
`,
  'tests/fixtures/money.json': JSON.stringify(
    {
      rateBp: 2300,
      cases: [
        { gross: 0, net: 0, vat: 0 },
        { gross: 1, net: 1, vat: 0 },
        { gross: 12300, net: 10000, vat: 2300 },
        { gross: 10000, net: 8130, vat: 1870 },
        { gross: 105, net: 100, vat: 5 },
      ],
    },
    null,
    2,
  ) + '\n',
  'tests/parity.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/money.json', import.meta.url), 'utf8'));

function netFromGross(gross, vatBp) {
  const scale = 10000;
  return Math.floor((gross * scale * 2 + (scale + vatBp)) / (2 * (scale + vatBp)));
}

test('fixture kwot jest spójny i całkowity', () => {
  for (const item of fixture.cases) {
    for (const value of Object.values(item)) assert.ok(Number.isInteger(value));
    assert.equal(item.net + item.vat, item.gross);
    assert.equal(netFromGross(item.gross, fixture.rateBp), item.net);
  }
});

test('kontrakt obejmuje zero i jeden grosz', () => {
  assert.equal(fixture.cases[0].gross, 0);
  assert.equal(fixture.cases[1].gross, 1);
});
`,
  'tests/policy.test.mjs': `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync('src/lib/policy.ts', 'utf8');

test('polityka ma maskowanie i klucz idempotencji', () => {
  assert.match(source, /maskEmail/);
  assert.match(source, /dedupeKey/);
});

test('polityka nie zawiera wysyłki', () => {
  assert.doesNotMatch(source, /fetch\\(|XMLHttpRequest|sendBeacon/);
});
`,
  'README.md': readme(
    answers,
    plan,
    '\n## PWA\n\n`manifest.webmanifest` i `sw.js` są w `public/`. Build wymaga `npm install`; bez instalacji bramka build jest opcjonalna i nie daje dowodu.\n',
  ),
});

const PY_DOMAIN = `class DomainError(ValueError):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def require_text(value, field):
    if not isinstance(value, str) or not value.strip():
        raise DomainError("invalid_input", f'Pole "{field}" jest wymagane.')
    return value.strip()
`;

const PY_TEST_DOMAIN = `import unittest

from app.domain import DomainError, require_text


class DomainTests(unittest.TestCase):
    def test_rejects_empty(self):
        with self.assertRaises(DomainError):
            require_text("   ", "title")

    def test_trims(self):
        self.assertEqual(require_text("  Kurs  ", "title"), "Kurs")

    def test_rejects_non_text(self):
        with self.assertRaises(DomainError):
            require_text(None, "title")


if __name__ == "__main__":
    unittest.main()
`;

const PY_BASE = (answers, plan) => ({
  'README.md': readme(answers, plan, '\n## Uwaga\n\nProfil beta: PySide6 i PyInstaller nie są instalowane przez generator. Szkielet działa jako CLI.\n'),
  '.gitignore': '__pycache__/\n*.pyc\ndata/\n.forge/evidence/\n',
  'app/__init__.py': '',
  'app/domain.py': PY_DOMAIN,
  'app/__main__.py': `import json

from .domain import require_text


def main():
    name = require_text(${JSON.stringify(answers.name)}, "name")
    print(json.dumps({"status": "ok", "app": name}, ensure_ascii=False))


if __name__ == "__main__":
    main()
`,
  'tests/__init__.py': '',
  'tests/test_domain.py': PY_TEST_DOMAIN,
  'tests/test_app.py': `import json
import subprocess
import sys
import unittest


class AppTests(unittest.TestCase):
    def test_module_runs(self):
        result = subprocess.run(
            [sys.executable, "-m", "app"],
            capture_output=True,
            text=True,
            check=True,
        )
        payload = json.loads(result.stdout.strip().splitlines()[-1])
        self.assertEqual(payload["status"], "ok")


if __name__ == "__main__":
    unittest.main()
`,
});

const TELEMETRY_JS = `// Telemetria read-only: normalizacja jednostek i jawna świeżość.
const FACTORS = new Map([
  ['mV', ['V', 0.001]],
  ['mA', ['A', 0.001]],
  ['kW', ['W', 1000]],
  ['kWh', ['Wh', 1000]],
]);

export function normalizeReading({ value, unit, at, now = Date.now(), maxAgeMs = 60000 }) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Odczyt musi być skończoną liczbą.');
  }
  const timestamp = Date.parse(at);
  if (Number.isNaN(timestamp)) throw new Error('Znacznik czasu odczytu jest niepoprawny.');
  const [nextUnit, factor] = FACTORS.get(unit) ?? [unit, 1];
  const ageMs = now - timestamp;
  return {
    value: Number((value * factor).toFixed(6)),
    unit: nextUnit,
    at: new Date(timestamp).toISOString(),
    ageMs,
    stale: ageMs > maxAgeMs,
  };
}

export function isReadOnlyAdapter(adapter) {
  return adapter?.mode === 'read-only';
}
`;

const TELEMETRY_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { isReadOnlyAdapter, normalizeReading } from '../src/telemetry.mjs';

const NOW = Date.parse('2026-01-01T12:00:00.000Z');

test('mV zamienia na V', () => {
  const reading = normalizeReading({ value: 12400, unit: 'mV', at: '2026-01-01T11:59:30.000Z', now: NOW });
  assert.equal(reading.value, 12.4);
  assert.equal(reading.unit, 'V');
  assert.equal(reading.stale, false);
});

test('kW zamienia na W', () => {
  const reading = normalizeReading({ value: 1.5, unit: 'kW', at: '2026-01-01T11:59:30.000Z', now: NOW });
  assert.equal(reading.value, 1500);
});

test('stary odczyt jest jawnie nieświeży', () => {
  const reading = normalizeReading({ value: 12, unit: 'V', at: '2026-01-01T11:00:00.000Z', now: NOW });
  assert.equal(reading.stale, true);
});

test('brak wartości to błąd, nie zero', () => {
  assert.throws(() => normalizeReading({ value: null, unit: 'V', at: '2026-01-01T11:59:30.000Z', now: NOW }));
});

test('adapter zapisu nie przechodzi', () => {
  assert.equal(isReadOnlyAdapter({ mode: 'read-only' }), true);
  assert.equal(isReadOnlyAdapter({ mode: 'read-write' }), false);
});
`;

const BUDGET_JS = `// Budżet modelu: jawne odrzucenie zamiast cichego przycięcia kontekstu.
export function planBudget({ contextWindow, promptTokens, requestedOutput, safetyMargin = 0.1, reserved = 0 }) {
  for (const [field, value] of Object.entries({ contextWindow, promptTokens, requestedOutput, reserved })) {
    if (!Number.isInteger(value) || value < 0) throw new Error('Pole "' + field + '" musi być nieujemną liczbą całkowitą.');
  }
  if (contextWindow === 0) throw new Error('Model nie ma zadeklarowanego context window.');
  const usable = Math.floor(contextWindow * (1 - safetyMargin)) - reserved;
  if (promptTokens > usable) {
    throw new Error('Prompt (' + promptTokens + ') przekracza budżet (' + usable + ').');
  }
  const outputBudget = Math.min(requestedOutput, usable - promptTokens);
  if (outputBudget <= 0) throw new Error('Brak miejsca na odpowiedź modelu.');
  return { ok: true, usable, promptTokens, outputBudget, truncated: outputBudget < requestedOutput };
}

export function validateManifest(model) {
  const required = ['id', 'contextWindow', 'quantization', 'ramMb'];
  const missing = required.filter((field) => model?.[field] === undefined);
  if (missing.length) throw new Error('Manifest modelu nie zawiera: ' + missing.join(', ') + '.');
  return true;
}
`;

const BUDGET_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { planBudget, validateManifest } from '../src/budget.mjs';

test('budżet mieści prompt i odpowiedź', () => {
  const plan = planBudget({ contextWindow: 8192, promptTokens: 1000, requestedOutput: 512 });
  assert.equal(plan.ok, true);
  assert.ok(plan.outputBudget >= 512);
});

test('zbyt duży prompt jest błędem, nie przycięciem', () => {
  assert.throws(() => planBudget({ contextWindow: 2048, promptTokens: 2000, requestedOutput: 256 }));
});

test('manifest wymaga pól', () => {
  assert.throws(() => validateManifest({ id: 'x' }));
  assert.equal(validateManifest({ id: 'x', contextWindow: 4096, quantization: 'q4', ramMb: 4096 }), true);
});
`;

const MANIFEST_JSON = JSON.stringify(
  {
    models: [
      { id: 'local-small-q4', contextWindow: 8192, quantization: 'q4_k_m', ramMb: 4096, offline: true },
    ],
  },
  null,
  2,
) + '\n';

const FLEET_README = (answers, plan) =>
  readme(
    answers,
    plan,
    '\n## Telemetria\n\nAdaptery są **read-only**. Brak odczytu to jawny stan `stale`, nie zero. Profil beta: brak sterowania urządzeniami i brak zapisu Modbus.\n',
  );

const EDGE_README = (answers, plan) =>
  readme(
    answers,
    plan,
    '\n## Model lokalny\n\nManifest w `models/manifest.json`. Brak modelu lub przekroczenie budżetu to błąd, nie cichy fallback do chmury. Profil beta.\n',
  );

export function baseFiles(answers, plan) {
  switch (answers.profile) {
    case 'static-web':
      return STATIC_BASE(answers, plan);
    case 'pwa-react':
      return PWA_BASE(answers, plan);
    case 'python-desktop':
      return PY_BASE(answers, plan);
    case 'fleet-ops':
      return {
        ...NODE_BASE(answers, plan),
        'README.md': FLEET_README(answers, plan),
        'src/telemetry.mjs': TELEMETRY_JS,
        'tests/gateway.test.mjs': TELEMETRY_TEST,
      };
    case 'edge-llm':
      return {
        ...NODE_BASE(answers, plan),
        'README.md': EDGE_README(answers, plan),
        'src/budget.mjs': BUDGET_JS,
        'tests/budget.test.mjs': BUDGET_TEST,
        'models/manifest.json': MANIFEST_JSON,
      };
    case 'node-service':
    default:
      return NODE_BASE(answers, plan);
  }
}

// ——— moduły etapowe ———

const MONEY_JS = `// Kwoty w groszach, VAT w punktach bazowych. Zero float w ścieżce pieniędzy.
export const BP_SCALE = 10000;

function divideHalfUp(numerator, denominator) {
  return Math.floor((numerator * 2 + denominator) / (2 * denominator));
}

function nonNegative(value, field) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error('Pole "' + field + '" musi być nieujemną liczbą całkowitą.');
  }
  return value;
}

export function netFromGross(gross, vatBp) {
  nonNegative(gross, 'gross');
  nonNegative(vatBp, 'vatBp');
  return divideHalfUp(gross * BP_SCALE, BP_SCALE + vatBp);
}

export function vatFromGross(gross, vatBp) {
  return gross - netFromGross(gross, vatBp);
}

export function grossFromNet(net, vatBp) {
  nonNegative(net, 'net');
  nonNegative(vatBp, 'vatBp');
  return net + divideHalfUp(net * vatBp, BP_SCALE);
}

export function lineGross(unitGross, quantity) {
  nonNegative(unitGross, 'unitGross');
  nonNegative(quantity, 'quantity');
  return unitGross * quantity;
}
`;

const MONEY_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { grossFromNet, lineGross, netFromGross, vatFromGross } from '../src/money.mjs';

test('23% z 123,00 zł daje równe netto', () => {
  assert.equal(netFromGross(12300, 2300), 10000);
  assert.equal(vatFromGross(12300, 2300), 2300);
});

test('jeden grosz nie znika', () => {
  assert.equal(netFromGross(1, 2300), 1);
  assert.equal(vatFromGross(1, 2300), 0);
});

test('zero jest zerem', () => {
  assert.equal(netFromGross(0, 2300), 0);
  assert.equal(grossFromNet(0, 2300), 0);
});

test('stawka 5%', () => {
  assert.equal(netFromGross(105, 500), 100);
  assert.equal(vatFromGross(105, 500), 5);
});

test('netto do brutto', () => {
  assert.equal(grossFromNet(10000, 2300), 12300);
});

test('linia mnoży bez float', () => {
  assert.equal(lineGross(2500, 3), 7500);
});

test('float jest odrzucany', () => {
  assert.throws(() => netFromGross(12.5, 2300));
  assert.throws(() => netFromGross(-1, 2300));
  assert.throws(() => netFromGross(100, 2300.5));
});
`;

const DOCUMENTS_JS = `// CSV: średnik, BOM, przecinek dziesiętny i ochrona przed formułami.
const RISKY = /^[=+\\-@\\t\\r]/;

export function safeCell(value) {
  const text = String(value ?? '');
  return RISKY.test(text) ? "'" + text : text;
}

export function formatAmount(grosze) {
  if (!Number.isInteger(grosze)) throw new Error('Kwota musi być liczbą całkowitą groszy.');
  const sign = grosze < 0 ? '-' : '';
  const absolute = Math.abs(grosze);
  return sign + Math.floor(absolute / 100) + ',' + String(absolute % 100).padStart(2, '0');
}

export function toCsv(rows) {
  const lines = rows.map((row) =>
    row
      .map((cell) => {
        const value = safeCell(cell);
        return /[";\\n\\r]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
      })
      .join(';'),
  );
  return '\\uFEFF' + lines.join('\\r\\n') + '\\r\\n';
}

export function hasPolish(text) {
  return /[ąćęłńóśźż]/i.test(String(text));
}
`;

const DOCUMENTS_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAmount, hasPolish, safeCell, toCsv } from '../src/documents.mjs';

test('CSV ma BOM i średniki', () => {
  const csv = toCsv([['Nazwa', 'Kwota'], ['Usługa', '123,00']]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /Nazwa;Kwota/);
});

test('formuła Excela jest neutralizowana', () => {
  assert.equal(safeCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(safeCell('+1'), "'+1");
  assert.equal(safeCell('@x'), "'@x");
});

test('cudzysłowy są escapowane', () => {
  assert.match(toCsv([['a"b']]), /"a""b"/);
});

test('polskie znaki przechodzą', () => {
  assert.equal(hasPolish('Zażółć gęślą jaźń'), true);
  assert.equal(formatAmount(123456), '1234,56');
});
`;

const SEND_JS = `// Polityka wysyłki: suppression, wypisanie, cap i idempotencja.
export function normalizeEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) ? email : null;
}

export function canSend({ email, suppressed = [], unsubscribed = [], sentToday = 0, dailyCap = 100 }) {
  const normalized = normalizeEmail(email);
  if (!normalized) return { ok: false, reason: 'invalid_email' };
  if (suppressed.includes(normalized)) return { ok: false, reason: 'suppressed' };
  if (unsubscribed.includes(normalized)) return { ok: false, reason: 'unsubscribed' };
  if (sentToday >= dailyCap) return { ok: false, reason: 'daily_cap' };
  return { ok: true, email: normalized };
}

export function dedupeKey(campaignId, leadId, stage) {
  return String(campaignId) + ':' + String(leadId) + ':' + String(stage);
}

export function messageIdFor(seed) {
  const hex = Buffer.from(String(seed)).toString('hex').slice(0, 24);
  return '<' + hex + '@local>';
}
`;

const SEND_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { canSend, dedupeKey, messageIdFor, normalizeEmail } from '../src/send-safety.mjs';

test('suppression i wypisanie blokują', () => {
  assert.equal(canSend({ email: 'a@b.pl', suppressed: ['a@b.pl'] }).reason, 'suppressed');
  assert.equal(canSend({ email: 'a@b.pl', unsubscribed: ['a@b.pl'] }).reason, 'unsubscribed');
});

test('cap dzienny blokuje', () => {
  assert.equal(canSend({ email: 'a@b.pl', sentToday: 10, dailyCap: 10 }).reason, 'daily_cap');
});

test('zły adres nie przechodzi', () => {
  assert.equal(normalizeEmail('nie-adres'), null);
  assert.equal(normalizeEmail(' Biuro@Firma.PL '), 'biuro@firma.pl');
});

test('klucz idempotencji jest stabilny', () => {
  assert.equal(dedupeKey(1, 2, 0), dedupeKey(1, 2, 0));
  assert.notEqual(dedupeKey(1, 2, 0), dedupeKey(1, 2, 1));
});

test('Message-ID powstaje przed wysyłką', () => {
  assert.match(messageIdFor('abc'), /^<[0-9a-f]+@local>$/);
});
`;

const QUEUE_JS = `// Kolejka offline: ten sam clientRequestId nie tworzy drugiego wpisu.
export function createQueue({ limit = 500 } = {}) {
  const items = new Map();

  function enqueue(entry) {
    const key = String(entry.clientRequestId ?? '');
    if (!key) throw new Error('Wpis kolejki wymaga clientRequestId.');
    if (items.has(key)) {
      const existing = items.get(key);
      const same = JSON.stringify(existing.payload) === JSON.stringify(entry.payload);
      return { status: same ? 'duplicate' : 'conflict', item: existing };
    }
    if (items.size >= limit) throw new Error('Kolejka przekracza limit ' + limit + ' wpisów.');
    const item = { ...entry, status: 'pending', attempts: 0 };
    items.set(key, item);
    return { status: 'queued', item };
  }

  return {
    enqueue,
    list: () => [...items.values()].map((item) => ({ ...item })),
    size: () => items.size,
    markSynced(clientRequestId) {
      const item = items.get(String(clientRequestId));
      if (!item) return false;
      item.status = 'synced';
      return true;
    },
    markFailed(clientRequestId) {
      const item = items.get(String(clientRequestId));
      if (!item) return false;
      item.status = 'failed';
      item.attempts += 1;
      return true;
    },
  };
}
`;

const QUEUE_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../src/queue.mjs';

test('ten sam wpis nie duplikuje się', () => {
  const queue = createQueue();
  assert.equal(queue.enqueue({ clientRequestId: 'a', payload: { x: 1 } }).status, 'queued');
  assert.equal(queue.enqueue({ clientRequestId: 'a', payload: { x: 1 } }).status, 'duplicate');
  assert.equal(queue.size(), 1);
});

test('inna treść przy tym samym ID to jawny konflikt', () => {
  const queue = createQueue();
  queue.enqueue({ clientRequestId: 'a', payload: { x: 1 } });
  assert.equal(queue.enqueue({ clientRequestId: 'a', payload: { x: 2 } }).status, 'conflict');
});

test('brak ID jest błędem', () => {
  assert.throws(() => createQueue().enqueue({ payload: {} }));
});

test('flush oznacza synced', () => {
  const queue = createQueue();
  queue.enqueue({ clientRequestId: 'a', payload: {} });
  assert.equal(queue.markSynced('a'), true);
  assert.equal(queue.list()[0].status, 'synced');
});
`;

const SAFETY_JS = `// Maskowanie i CSRF jako funkcje, nie ukrywanie w UI.
export function maskEmail(email) {
  const value = String(email ?? '');
  const at = value.indexOf('@');
  if (at < 1) return '***';
  return value.slice(0, 1) + '***' + value.slice(at);
}

export function maskPii(text) {
  return String(text ?? '')
    .replace(/[^\\s@]+@[^\\s@]+\\.[^\\s@]+/g, (email) => maskEmail(email))
    .replace(/\\b\\d{11}\\b/g, '***********');
}

export function isSafeMutation({ origin, secFetchSite, allowedOrigins = [] }) {
  if (!origin) return false;
  if (secFetchSite && !['same-origin', 'same-site', 'none'].includes(secFetchSite)) return false;
  return allowedOrigins.includes(origin);
}
`;

const SAFETY_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeMutation, maskEmail, maskPii } from '../src/safety.mjs';

test('e-mail jest maskowany', () => {
  assert.equal(maskEmail('biuro@firma.pl'), 'b***@firma.pl');
});

test('PESEL znika z logu', () => {
  assert.doesNotMatch(maskPii('klient 44051401359'), /44051401359/);
});

test('mutacja bez Origin jest odrzucana', () => {
  assert.equal(isSafeMutation({ origin: null, allowedOrigins: ['https://app.local'] }), false);
});

test('cross-site jest odrzucany', () => {
  assert.equal(
    isSafeMutation({ origin: 'https://evil.example', secFetchSite: 'cross-site', allowedOrigins: ['https://app.local'] }),
    false,
  );
});

test('same-origin przechodzi', () => {
  assert.equal(
    isSafeMutation({ origin: 'https://app.local', secFetchSite: 'same-origin', allowedOrigins: ['https://app.local'] }),
    true,
  );
});
`;

const SECURITY_MD = `# Bezpieczeństwo

- Model zagrożeń: jeden operator, dane lokalne, brak chmury.
- Sekrety poza repozytorium (env / systemowy magazyn).
- Mutacje wymagają Origin + Sec-Fetch-Site; brak Origin = odrzucenie.
- Logi nie zawierają e-maili, PESEL ani pełnych identyfikatorów.
- Retencja jest podglądem kandydatów, nie automatycznym usuwaniem.
- Backup: kopia przed operacją destrukcyjną i test odtworzenia.

## Czego to nie robi

- Nie jest audytem bezpieczeństwa ani gwarancją zgodności.
- Nie podpisuje dokumentów.
`;

const PRIVACY_MD = `# Prywatność / RODO

- Zakres danych: tylko to, co potrzebne do głównego przepływu.
- Podstawa i retencja: do decyzji właściciela/DPO; aplikacja pokazuje kandydatów.
- Eksport danych: jeden plik na podmiot, z potwierdzeniem operatora.
- Usunięcie: kaskadowe dla danych podmiotu; suppression zostaje celowo.
- Logi: minimalizacja i maskowanie.

## Czego to nie robi

- Nie zastępuje rejestru czynności przetwarzania.
- Nie usuwa danych automatycznie bez decyzji człowieka.
`;

const DEPLOY_DOCKERFILE = `FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
ENV NODE_ENV=production
USER node
EXPOSE 4310
CMD ["node", "src/start.mjs"]
`;

const DEPLOY_COMPOSE = `services:
  app:
    build:
      context: ..
      dockerfile: deploy/Dockerfile
    restart: unless-stopped
    read_only: true
    tmpfs:
      - /tmp
    ports:
      - "127.0.0.1:4310:4310"
    environment:
      DATA_FILE: /tmp/items.json
`;

const DEPLOY_MD = `# Wdrożenie

1. Zbuduj obraz: \`docker compose -f deploy/compose.yml build\`.
2. Uruchom: \`docker compose -f deploy/compose.yml up -d\`.
3. Health: \`curl http://127.0.0.1:4310/api/health\`.
4. Rollback: zatrzymaj kontener i uruchom poprzedni tag obrazu.

## Ograniczenia

- Brak podpisu obrazu i brak automatycznego canary w tym szkielecie.
- Kontener jest read-only; dane trzymaj na wolumenie lub w tmpfs (świadomie ulotne).
`;

const REVIEW_MD = (answers) => `# Przegląd człowieka

- Recenzent: ____________________
- Data: ____________________
- Zakres: główna pętla, bramki, ryzyka wysokie.

## Decyzja

- [ ] ship
- [ ] hold — powód:

## Czego nie sprawdzono

- ...

> Bez nazwiska i daty etap przeglądu nie jest zaliczony. Bramka manualna nie przechodzi automatycznie.
`;

const PY_MONEY = `BP_SCALE = 10000


def _non_negative(value, field):
    if not isinstance(value, int) or isinstance(value, bool) or value < 0:
        raise ValueError(f'Pole "{field}" musi być nieujemną liczbą całkowitą.')
    return value


def _divide_half_up(numerator, denominator):
    return (2 * numerator + denominator) // (2 * denominator)


def net_from_gross(gross, vat_bp):
    _non_negative(gross, "gross")
    _non_negative(vat_bp, "vatBp")
    return _divide_half_up(gross * BP_SCALE, BP_SCALE + vat_bp)


def vat_from_gross(gross, vat_bp):
    return gross - net_from_gross(gross, vat_bp)


def gross_from_net(net, vat_bp):
    _non_negative(net, "net")
    _non_negative(vat_bp, "vatBp")
    return net + _divide_half_up(net * vat_bp, BP_SCALE)
`;

const PY_TEST_MONEY = `import unittest

from app.money import BP_SCALE, gross_from_net, net_from_gross, vat_from_gross


class MoneyTests(unittest.TestCase):
    def test_23_percent(self):
        self.assertEqual(net_from_gross(12300, 2300), 10000)
        self.assertEqual(vat_from_gross(12300, 2300), 2300)

    def test_one_grosz(self):
        self.assertEqual(net_from_gross(1, 2300), 1)

    def test_float_rejected(self):
        with self.assertRaises(ValueError):
            net_from_gross(12.5, 2300)

    def test_gross_from_net(self):
        self.assertEqual(gross_from_net(10000, 2300), 12300)
        self.assertEqual(BP_SCALE, 10000)


if __name__ == "__main__":
    unittest.main()
`;

const PY_STORE = `import sqlite3


def connect(path=":memory:"):
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    if path != ":memory:":
        conn.execute("PRAGMA journal_mode=WAL")
    return conn


def migrate(conn):
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    if version < 1:
        conn.execute("CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, title TEXT NOT NULL)")
        conn.execute("PRAGMA user_version=1")
    if version < 2:
        columns = [row[1] for row in conn.execute("PRAGMA table_info(items)")]
        if "note" not in columns:
            conn.execute("ALTER TABLE items ADD COLUMN note TEXT")
        conn.execute("PRAGMA user_version=2")
    conn.commit()
    return conn.execute("PRAGMA user_version").fetchone()[0]
`;

const PY_TEST_STORE = `import unittest

from app.store import connect, migrate


class StoreTests(unittest.TestCase):
    def test_migration_is_idempotent(self):
        conn = connect()
        self.assertEqual(migrate(conn), 2)
        self.assertEqual(migrate(conn), 2)

    def test_round_trip(self):
        conn = connect()
        migrate(conn)
        conn.execute("INSERT INTO items (title) VALUES (?)", ("Pierwszy",))
        conn.commit()
        row = conn.execute("SELECT title FROM items").fetchone()
        self.assertEqual(row["title"], "Pierwszy")


if __name__ == "__main__":
    unittest.main()
`;

const PY_DOCUMENTS = `RISKY_PREFIXES = ("=", "+", "-", "@", "\\t", "\\r")


def safe_cell(value):
    text = str(value if value is not None else "")
    return "'" + text if text.startswith(RISKY_PREFIXES) else text


def to_csv(rows):
    lines = []
    for row in rows:
        cells = []
        for cell in row:
            value = safe_cell(cell)
            if any(mark in value for mark in ('"', ";", "\\n", "\\r")):
                value = '"' + value.replace('"', '""') + '"'
            cells.append(value)
        lines.append(";".join(cells))
    return "\\ufeff" + "\\r\\n".join(lines) + "\\r\\n"


def format_amount(grosze):
    if not isinstance(grosze, int) or isinstance(grosze, bool):
        raise ValueError("Kwota musi być liczbą całkowitą groszy.")
    sign = "-" if grosze < 0 else ""
    absolute = abs(grosze)
    return f"{sign}{absolute // 100},{absolute % 100:02d}"
`;

const PY_TEST_DOCUMENTS = `import unittest

from app.documents import format_amount, safe_cell, to_csv


class DocumentTests(unittest.TestCase):
    def test_bom_and_semicolon(self):
        csv = to_csv([["Nazwa", "Kwota"], ["Usługa", "123,00"]])
        self.assertEqual(csv[0], "\\ufeff")
        self.assertIn("Nazwa;Kwota", csv)

    def test_formula_is_neutralized(self):
        self.assertEqual(safe_cell("=SUM(A1)"), "'=SUM(A1)")

    def test_amount(self):
        self.assertEqual(format_amount(123456), "1234,56")


if __name__ == "__main__":
    unittest.main()
`;

const PY_POLICY = `def dedupe_key(campaign_id, lead_id, stage):
    return f"{campaign_id}:{lead_id}:{stage}"


def mask_email(email):
    value = str(email or "")
    at = value.find("@")
    if at < 1:
        return "***"
    return value[0] + "***" + value[at:]


def can_send(email, suppressed=(), unsubscribed=(), sent_today=0, daily_cap=100):
    value = str(email or "").strip().lower()
    if "@" not in value:
        return {"ok": False, "reason": "invalid_email"}
    if value in suppressed:
        return {"ok": False, "reason": "suppressed"}
    if value in unsubscribed:
        return {"ok": False, "reason": "unsubscribed"}
    if sent_today >= daily_cap:
        return {"ok": False, "reason": "daily_cap"}
    return {"ok": True, "email": value}


def is_safe_mutation(origin, sec_fetch_site, allowed_origins):
    if not origin:
        return False
    if sec_fetch_site and sec_fetch_site not in ("same-origin", "same-site", "none"):
        return False
    return origin in allowed_origins
`;

const PY_TEST_POLICY = `import unittest

from app.policy import can_send, dedupe_key, is_safe_mutation, mask_email


class PolicyTests(unittest.TestCase):
    def test_suppression(self):
        self.assertEqual(can_send("a@b.pl", suppressed=("a@b.pl",))["reason"], "suppressed")

    def test_cap(self):
        self.assertEqual(can_send("a@b.pl", sent_today=10, daily_cap=10)["reason"], "daily_cap")

    def test_dedupe(self):
        self.assertEqual(dedupe_key(1, 2, 0), "1:2:0")

    def test_mask(self):
        self.assertEqual(mask_email("biuro@firma.pl"), "b***@firma.pl")

    def test_csrf(self):
        self.assertFalse(is_safe_mutation(None, None, ["https://app.local"]))
        self.assertTrue(is_safe_mutation("https://app.local", "same-origin", ["https://app.local"]))


if __name__ == "__main__":
    unittest.main()
`;

function nodeStageFiles(key, answers, plan) {
  switch (key) {
    case 'money':
      return { 'src/money.mjs': MONEY_JS, 'tests/money.test.mjs': MONEY_TEST };
    case 'documents':
      return {
        'src/documents.mjs': DOCUMENTS_JS,
        'tests/documents.test.mjs': DOCUMENTS_TEST,
        'docs/DOCUMENTS.md': '# Dokumenty\n\nGenerator wnosi CSV (średnik, BOM, przecinek dziesiętny, ochrona formuł). PDF i XML wymagają biblioteki (pdf-lib/ReportLab, walidator XSD) i osobnego testu — to zadanie etapu.\n',
      };
    case 'email':
      return { 'src/send-safety.mjs': SEND_JS, 'tests/send-safety.test.mjs': SEND_TEST };
    case 'offline':
      return { 'src/queue.mjs': QUEUE_JS, 'tests/queue.test.mjs': QUEUE_TEST };
    case 'safety':
      return {
        'src/safety.mjs': SAFETY_JS,
        'tests/safety.test.mjs': SAFETY_TEST,
        'SECURITY.md': SECURITY_MD,
        'PRIVACY.md': PRIVACY_MD,
      };
    case 'telemetry':
      return { 'src/telemetry.mjs': TELEMETRY_JS, 'tests/gateway.test.mjs': TELEMETRY_TEST };
    case 'llm':
      return {
        'src/budget.mjs': BUDGET_JS,
        'tests/budget.test.mjs': BUDGET_TEST,
        'models/manifest.json': MANIFEST_JSON,
      };
    case 'storage':
      return answers.profile === 'static-web'
        ? { 'src/store.mjs': BROWSER_STORE_JS, 'tests/store.test.mjs': BROWSER_STORE_TEST }
        : { 'src/store.mjs': STORE_JS, 'tests/store.test.mjs': STORE_TEST };
    case 'deploy':
      return {
        'deploy/Dockerfile': DEPLOY_DOCKERFILE,
        'deploy/compose.yml': DEPLOY_COMPOSE,
        'deploy/.dockerignore': 'node_modules\ndata\n.forge\n',
        'docs/DEPLOY.md': DEPLOY_MD,
      };
    case 'review':
      return { 'docs/REVIEW.md': REVIEW_MD(answers) };
    case 'closure':
      return { 'docs/DEBT.md': `# Długi\n\n- ${plan.risks[0] ?? 'Brak zidentyfikowanych długów na starcie.'}\n- Uzupełnij po pierwszym przebiegu bramek.\n` };
    default:
      return {};
  }
}

function pythonStageFiles(key, answers, plan) {
  switch (key) {
    case 'money':
      return { 'app/money.py': PY_MONEY, 'tests/test_money.py': PY_TEST_MONEY };
    case 'storage':
      return { 'app/store.py': PY_STORE, 'tests/test_store.py': PY_TEST_STORE };
    case 'documents':
      return {
        'app/documents.py': PY_DOCUMENTS,
        'tests/test_documents.py': PY_TEST_DOCUMENTS,
        'docs/DOCUMENTS.md': '# Dokumenty\n\nGenerator wnosi CSV. PDF wymaga ReportLab i osadzonego fontu — to zadanie etapu.\n',
      };
    case 'offline':
    case 'email':
    case 'safety':
      return {
        'app/policy.py': PY_POLICY,
        'tests/test_policy.py': PY_TEST_POLICY,
        ...(key === 'safety' ? { 'SECURITY.md': SECURITY_MD, 'PRIVACY.md': PRIVACY_MD } : {}),
      };
    case 'deploy':
      return {
        'deploy/Dockerfile': `FROM python:3.13-slim\nWORKDIR /app\nCOPY app ./app\nUSER nobody\nCMD ["python", "-m", "app"]\n`,
        'deploy/compose.yml': DEPLOY_COMPOSE,
        'docs/DEPLOY.md': DEPLOY_MD,
      };
    case 'review':
      return { 'docs/REVIEW.md': REVIEW_MD(answers) };
    case 'closure':
      return { 'docs/DEBT.md': `# Długi\n\n- ${plan.risks[0] ?? 'Brak zidentyfikowanych długów na starcie.'}\n- Profil beta: brak PySide6 i PyInstaller w szkielecie.\n` };
    default:
      return {};
  }
}

function pwaStageFiles(key, answers, plan) {
  switch (key) {
    case 'money':
      return {};
    case 'offline':
    case 'email':
    case 'safety':
      return {
        ...(key === 'safety' ? { 'SECURITY.md': SECURITY_MD, 'PRIVACY.md': PRIVACY_MD } : {}),
        'docs/POLICY.md': `# Polityka etapu: ${key}\n\nKontrakt: \`src/lib/policy.ts\` i \`tests/policy.test.mjs\`. Build PWA jest opcjonalny (wymaga npm install).\n`,
      };
    case 'documents':
      return {
        'docs/DOCUMENTS.md': '# Dokumenty\n\nKontrakt kwot w `tests/fixtures/money.json`. PDF/CSV w przeglądarce wymaga pdf-lib i osadzonego fontu — do uzupełnienia.\n',
      };
    case 'storage':
      return {
        'docs/STORAGE.md': '# Dane\n\nDocelowo IndexedDB (Dexie). Binaria jako ArrayBuffer + MIME, nie Blob — WebKit odrzuca Blob w IndexedDB.\n',
      };
    case 'deploy':
      return {
        'deploy/Dockerfile': `FROM nginx:alpine\nCOPY dist /usr/share/nginx/html\n`,
        'deploy/compose.yml': DEPLOY_COMPOSE,
        'docs/DEPLOY.md': DEPLOY_MD,
      };
    case 'review':
      return { 'docs/REVIEW.md': REVIEW_MD(answers) };
    case 'closure':
      return { 'docs/DEBT.md': `# Długi\n\n- ${plan.risks[0] ?? 'Brak zidentyfikowanych długów na starcie.'}\n- Build PWA nie jest uruchamiany bez npm install.\n` };
    default:
      return {};
  }
}

export function stageFiles(key, answers, plan) {
  if (['node-service', 'fleet-ops', 'edge-llm', 'static-web'].includes(answers.profile)) {
    return nodeStageFiles(key, answers, plan);
  }
  if (answers.profile === 'python-desktop') return pythonStageFiles(key, answers, plan);
  return pwaStageFiles(key, answers, plan);
}

export { PROFILES };
