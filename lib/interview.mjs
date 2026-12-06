// Katalog pytań i profili. Jedno miejsce decyduje, co eKreator może wygenerować.
// Zasada: pytanie bez wpływu na plan jest zbędne, więc każde mapuje się na etap lub bramkę.

export const PROFILES = {
  'static-web': {
    id: 'static-web',
    label: 'Strona statyczna',
    stack: 'HTML + CSS + JavaScript, zero zależności',
    maturity: 'stabilny',
    run: 'npx serve .',
    note: 'Najmniejszy sensowny produkt. Nadaje się na stronę, demo i dokumentację.',
  },
  'node-service': {
    id: 'node-service',
    label: 'Usługa Node + plik JSON',
    stack: 'Node 20+, node:test, atomowy zapis JSON',
    maturity: 'stabilny',
    run: 'npm start',
    note: 'Lokalny back-office bez ORM i bez chmury. Pieniądze w groszach, dane w pliku.',
  },
  'pwa-react': {
    id: 'pwa-react',
    label: 'PWA React + Vite',
    stack: 'React 19, TypeScript, Vite 7, IndexedDB, PWA',
    maturity: 'stabilny',
    run: 'npm install && npm run dev',
    note: 'Local-first w przeglądarce. Wymaga npm install; bez tego bramka build jest opcjonalna.',
  },
  'python-desktop': {
    id: 'python-desktop',
    label: 'Desktop Python + SQLite',
    stack: 'Python 3.11+, SQLite, opcjonalnie PySide6',
    maturity: 'beta',
    run: 'python -m app',
    note: 'Portable desktop bez backendu. Model pieniędzy i walidacji przed pierwszą tabelą.',
  },
  'fleet-ops': {
    id: 'fleet-ops',
    label: 'Fleet Tech / telemetria',
    stack: 'Node, adaptery read-only, REST, kontrakt jednostek',
    maturity: 'beta',
    run: 'npm start',
    note: 'Odczyt urządzeń bez zapisu do nich. Normalizacja jednostek i jawna świeżość danych.',
  },
  'edge-llm': {
    id: 'edge-llm',
    label: 'Edge LLM',
    stack: 'Node, lokalny model, budżet kontekstu, tryb offline',
    maturity: 'beta',
    run: 'npm start',
    note: 'Model na urządzeniu. Brak cichego fallbacku do chmury i twardy budżet tokenów.',
  },
};

export const QUESTIONS = [
  { id: 'name', section: 'Produkt', type: 'text', label: 'Nazwa aplikacji', help: '2–60 znaków, trafi do README i tytułów.', required: true, maxLength: 60 },
  { id: 'problem', section: 'Produkt', type: 'textarea', label: 'Jeden problem, który rozwiązujesz', help: 'Jedno zdanie. Jeśli potrzebujesz trzech, zakres jest za szeroki.', required: true, minLength: 12 },
  { id: 'user', section: 'Produkt', type: 'text', label: 'Jedyny operator systemu', help: 'Kto realnie używa aplikacji i odpowiada za dane?', required: true, default: 'właściciel firmy' },
  { id: 'profile', section: 'Produkt', type: 'select', label: 'Rodzaj aplikacji', help: 'Profil decyduje o szablonie, bramkach i dokumentacji.', required: true, options: Object.keys(PROFILES), default: 'node-service' },

  { id: 'money', section: 'Dane', type: 'bool', label: 'Czy występują pieniądze?', help: 'Tak = kwoty w groszach jako liczby całkowite, VAT w punktach bazowych, testy granic.', default: true },
  { id: 'storage', section: 'Dane', type: 'select', label: 'Gdzie trzymane są dane?', help: 'Bez bazy nie ma migracji; z bazą dochodzi etap danych.', options: ['none', 'json-file', 'sqlite', 'indexeddb'], default: 'json-file' },
  { id: 'offline', section: 'Dane', type: 'bool', label: 'Czy aplikacja musi działać bez sieci?', help: 'Tak = kolejka offline, idempotencja i jawny konflikt.', default: false },
  { id: 'media', section: 'Dane', type: 'bool', label: 'Czy przechowuje zdjęcia lub podpisy?', help: 'Tak = binaria poza JSON-em, limity rozmiaru i backup.', default: false },

  { id: 'auth', section: 'Bezpieczeństwo', type: 'select', label: 'Jak wygląda logowanie?', help: 'PIN wystarcza dla jednego operatora; brak logowania jest decyzją, nie domyślnym stanem.', options: ['none', 'pin', 'basic', 'none-yet'], default: 'none' },
  { id: 'pii', section: 'Bezpieczeństwo', type: 'bool', label: 'Czy przetwarza dane osobowe lub wrażliwe?', help: 'Tak = maskowanie, minimalizacja, eksport RODO i retencja do decyzji człowieka.', default: false },
  { id: 'documents', section: 'Bezpieczeństwo', type: 'multi', label: 'Jakie dokumenty generuje?', help: 'PDF, XML, CSV. Każdy format ma własną bramkę poprawności.', options: ['pdf', 'xml', 'csv', 'none'], default: ['none'] },
  { id: 'email', section: 'Bezpieczeństwo', type: 'bool', label: 'Czy wysyła e-maile?', help: 'Tak = suppression, unsubscribe, idempotencja i preflight domeny.', default: false },

  { id: 'telemetry', section: 'Świat', type: 'bool', label: 'Czy zbiera dane z urządzeń?', help: 'Tak = adaptery read-only, jednostki, znacznik czasu i świeżość.', default: false },
  { id: 'llm', section: 'Świat', type: 'bool', label: 'Czy używa modelu lokalnego?', help: 'Tak = manifest modelu, budżet kontekstu, brak cichej chmury.', default: false },
  { id: 'integrations', section: 'Świat', type: 'text', label: 'Integracje zewnętrzne', help: 'Po przecinku. Puste = brak integracji w v1.', default: '' },
  { id: 'deploy', section: 'Dostawa', type: 'select', label: 'Gdzie aplikacja będzie działać?', help: 'Lokalnie, statycznie, w kontenerze na VPS albo na urządzeniu edge.', options: ['local', 'static-host', 'vps-docker', 'edge-device'], default: 'local' },

  { id: 'stageCap', section: 'Dostawa', type: 'number', label: 'Ile etapów maksymalnie?', help: '6–14. Planner nie przekroczy limitu bez jawnej notatki.', default: 10, min: 6, max: 14 },
  { id: 'hardNo', section: 'Dostawa', type: 'textarea', label: 'Czego aplikacja świadomie nie robi', help: 'Anty-cele chronią zakres. Trafią do PRODUCT_BRIEF.', required: true, default: 'Nie zbiera telemetrii, nie zakłada kont w chmurze, nie wysyła danych bez zgody operatora.' },
  { id: 'success', section: 'Dostawa', type: 'textarea', label: 'Co znaczy „gotowe”', help: 'Warunek akceptacji, nie lista funkcji.', required: true, default: 'Operator przechodzi główną pętlę bez ręcznej edycji plików, a wszystkie bramki etapu są zielone.' },
  { id: 'review', section: 'Dostawa', type: 'bool', label: 'Czy wymagany przegląd człowieka przed wydaniem?', help: 'Tak = etap przeglądu jest bramką manualną, nie da się go zaliczyć automatem.', default: true },
];

export const QUESTION_BY_ID = Object.fromEntries(QUESTIONS.map((question) => [question.id, question]));

const DEPLOY_VALUES = new Set(['local', 'static-host', 'vps-docker', 'edge-device']);
const STORAGE_VALUES = new Set(['none', 'json-file', 'sqlite', 'indexeddb']);
const AUTH_VALUES = new Set(['none', 'pin', 'basic', 'none-yet']);
const DOCUMENT_VALUES = new Set(['pdf', 'xml', 'csv', 'none']);

function asBool(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', 'tak', '1', 'yes', 'y'].includes(normalized)) return true;
    if (['false', 'nie', '0', 'no', 'n', ''].includes(normalized)) return false;
  }
  return fallback;
}

function splitList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function emptyAnswers() {
  return Object.fromEntries(QUESTIONS.map((question) => [question.id, question.default ?? (question.type === 'bool' ? false : '')]));
}

/**
 * Normalizuje odpowiedzi i zwraca czytelne błędy. Nie rzuca wyjątkiem:
 * warstwa CLI i HTTP mają pokazać to samo, pole po polu.
 */
export function validateAnswers(raw = {}) {
  const errors = [];
  const answers = { ...emptyAnswers(), ...raw };

  for (const question of QUESTIONS) {
    const value = answers[question.id];
    if (question.type === 'bool') {
      answers[question.id] = asBool(value, Boolean(question.default));
      continue;
    }
    if (question.type === 'number') {
      const number = Number(value);
      if (!Number.isInteger(number) || number < question.min || number > question.max) {
        errors.push({ field: question.id, message: `Podaj liczbę całkowitą ${question.min}–${question.max}.` });
      } else {
        answers[question.id] = number;
      }
      continue;
    }
    if (question.type === 'multi') {
      const list = splitList(value);
      const invalid = list.filter((item) => !question.options.includes(item));
      if (invalid.length) errors.push({ field: question.id, message: `Nieznane opcje: ${invalid.join(', ')}.` });
      answers[question.id] = list.length ? list : ['none'];
      continue;
    }
    if (question.type === 'select') {
      if (!question.options.includes(value)) {
        errors.push({ field: question.id, message: `Wybierz jedną z opcji: ${question.options.join(', ')}.` });
      }
      continue;
    }
    answers[question.id] = String(value ?? '').trim();
  }

  if (answers.name.length < 2) errors.push({ field: 'name', message: 'Nazwa musi mieć co najmniej 2 znaki.' });
  if (answers.name.length > 60) errors.push({ field: 'name', message: 'Nazwa może mieć maksymalnie 60 znaków.' });
  if (answers.problem.length < 12) errors.push({ field: 'problem', message: 'Opisz problem w co najmniej 12 znakach.' });
  if (answers.success.length < 12) errors.push({ field: 'success', message: 'Warunek „gotowe” musi być sprawdzalny.' });
  if (!DEPLOY_VALUES.has(answers.deploy)) errors.push({ field: 'deploy', message: 'Nieznany cel wdrożenia.' });
  if (!STORAGE_VALUES.has(answers.storage)) errors.push({ field: 'storage', message: 'Nieznany magazyn danych.' });
  if (!AUTH_VALUES.has(answers.auth)) errors.push({ field: 'auth', message: 'Nieznany tryb logowania.' });
  for (const document of answers.documents) {
    if (!DOCUMENT_VALUES.has(document)) errors.push({ field: 'documents', message: `Nieznany format: ${document}.` });
  }

  answers.integrations = splitList(answers.integrations);
  if (!answers.hardNo) answers.hardNo = 'Brak jawnie zapisanych anty-celów — do uzupełnienia przed etapem 1.';
  if (answers.auth === 'none-yet') answers.auth = 'none';

  return { ok: errors.length === 0, errors, answers };
}

export function slugify(value) {
  const map = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
  return String(value)
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (letter) => map[letter])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'app';
}
