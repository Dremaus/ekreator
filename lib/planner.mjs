// Planner zamienia odpowiedzi w plan etapów z bramkami.
// Zasady (po radzie): etap bez behawioralnej bramki nie jest etapem kodu;
// bramka plikowa może tylko uzupełniać test, nigdy go zastępować.

import { PROFILES, slugify } from './interview.mjs';

export const STAGE_ORDER = [
  'foundation',
  'domain',
  'storage',
  'money',
  'surface',
  'documents',
  'offline',
  'email',
  'telemetry',
  'llm',
  'safety',
  'deploy',
  'closure',
  'review',
];

const ALWAYS = new Set(['foundation', 'domain', 'surface', 'closure']);
const DROP_ORDER = ['review', 'deploy', 'email', 'telemetry', 'llm', 'offline', 'documents'];

const STAGE_LIBRARY = {
  foundation: {
    title: 'Fundament i zasady',
    goal: 'Repozytorium uruchamiane jedną komendą, z zapisanym zakresem i anty-celami.',
    tasks: [
      'README: start, test, struktura, jedno zdanie o produkcie.',
      'PRODUCT_BRIEF: problem, operator, anty-cele, warunek „gotowe”.',
      'Jedna komenda startu; żadnego konta w chmurze i żadnej telemetrii.',
      '.gitignore i jawne miejsce na dane lokalne.',
      'ADR-0001: wybrany stack, odrzucone opcje i powód.',
      'Uruchom szkielet i potwierdź kod wyjścia 0.',
    ],
    risks: ['Scope creep w pierwszym dniu: każda funkcja musi przejść test „czy to nadal ten produkt?”.'],
    evidence: ['Wynik testów bazowych', 'Drzewo plików po inicjalizacji'],
  },
  domain: {
    title: 'Domena i walidacja',
    goal: 'Reguły biznesowe i walidacja istnieją przed pierwszą tabelą i pierwszym ekranem.',
    tasks: [
      'Nazwij encje, identyfikatory i niezmienniki.',
      'Waliduj wejście z polskim komunikatem; żadnych cichych fallbacków.',
      'Dodaj testy przypadków poprawnych i błędnych.',
      'Zapisz, czego repozytorium nie może wiedzieć o biznesie.',
      'Ustal format błędów domenowych (kod + komunikat).',
    ],
    risks: ['Walidacja w UI zamiast w domenie: UI ukrywa, ale nie jest mechanizmem.'],
    evidence: ['Testy domeny', 'Lista niezmienników w dokumentacji'],
  },
  storage: {
    title: 'Trwałość i migracje',
    goal: 'Dane przetrwają restart, a migracje są addytywne i idempotentne.',
    tasks: [
      'Wybierz magazyn zgodny z profilem (plik atomowy, SQLite albo IndexedDB).',
      'SQLite: WAL, foreign_keys=ON, busy_timeout, jawne BEGIN IMMEDIATE.',
      'Migracje forward-only z wersją w danych; kopia przed migracją.',
      'Indeksy pod realne zapytania, nie „na wszelki wypadek”.',
      'Test: zapis, restart, odczyt; test: powtórzona migracja nic nie psuje.',
    ],
    risks: ['Migracja bez kopii i bez testu powtórzenia to jednorazowa operacja na żywych danych.'],
    evidence: ['Test trwałości', 'Wersja schematu i dziennik migracji'],
  },
  money: {
    title: 'Pieniądze bez float',
    goal: 'Kwoty w groszach, VAT w punktach bazowych, zaokrąglanie jawnie przetestowane.',
    tasks: [
      'Kwoty jako liczby całkowite w groszach; VAT w bp (2300 = 23%).',
      'Funkcje: line_gross, net_from_gross, vat_from_gross.',
      'Zaokrąglanie half-up tylko na granicy dokumentu; nigdy w środku sumy.',
      'Testy granic: 0, 1 gr, 100%, 23%, 8%, 5%, remis 0,5 gr.',
      'Zakaz parseFloat i float w ścieżce pieniędzy.',
    ],
    risks: ['Błąd jednego grosza jest tańszy do naprawy w teście niż w fakturze.'],
    evidence: ['Testy kwot', 'Bramka no-float', 'Tabela stawek'],
  },
  surface: {
    title: 'Powierzchnia: API lub UI',
    goal: 'Jedna ścieżka pokazuje stan, przyjmuje zapis i jawnie mówi, czego nie wie.',
    tasks: [
      'API: health, lista, zapis z walidacją i spójnym błędem.',
      'UI: lista, formularz, stan pusty, stan błędu, potwierdzenie zapisu.',
      'Dostępność: etykiety, focus, kontrast, target 44 px, aria-live dla zmian.',
      'Jedna mutacja odświeża wszystkie zależne widoki.',
      'Test dymny: start, odczyt, zapis, błąd walidacji.',
    ],
    risks: ['Ekran bez stanu pustego i bez błędu wygląda dobrze tylko na danych demo.'],
    evidence: ['Test API/UI', 'Zrzut ekranu lub odpowiedź health'],
  },
  documents: {
    title: 'Dokumenty i CSV',
    goal: 'Dokumenty mają poprawne polskie znaki, sumy i ochronę przed formułami.',
    tasks: [
      'PDF: osadzony font (Noto Sans / Segoe UI), polskie znaki, paginacja.',
      'XML: walidacja XSD i semantyka sum; plik powstaje po sukcesie.',
      'CSV: średnik, UTF-8 BOM, przecinek dziesiętny.',
      'CSV: komórki zaczynające się od = + - @ są neutralizowane.',
      'Test: polskie znaki, suma pozycji, złośliwa komórka.',
    ],
    risks: ['Eksport, który wygląda poprawnie, ale zmienia znak lub sumę, jest gorszy niż brak eksportu.'],
    evidence: ['Test dokumentów', 'Przykładowy plik wynikowy'],
  },
  offline: {
    title: 'Tryb offline i kolejka',
    goal: 'Zapis bez sieci nie ginie i nie tworzy duplikatów po powrocie.',
    tasks: [
      'clientRequestId + unikalny indeks po stronie serwera.',
      'Kolejka z limitem i jawnym stanem: pending / synced / conflict.',
      'Konflikt treści jawny; brak cichego nadpisania.',
      'Test: offline → restart → online flush; test: powtórka tego samego ID.',
      'Brak cichego czyszczenia kolejki po błędzie odszyfrowania.',
    ],
    risks: ['Idempotencja chroni przed duplikatem, nie przed rozjazdem treści.'],
    evidence: ['Test kolejki', 'Log flush z licznikami'],
  },
  email: {
    title: 'Wysyłka i zgody',
    goal: 'Wysyłka nie duplikuje, respektuje wypisanie i nie kłamie o stanie.',
    tasks: [
      'Suppression i unsubscribe przed każdym sendem.',
      'Message-ID generowany przed SMTP i zapisany przed próbą.',
      'Crash po „sending” → unknown, nie scheduled.',
      'Capy per kampania, domena i globalny.',
      'Test send tylko na własny adres; preflight SPF/DKIM/DMARC.',
    ],
    risks: ['Drugi mail po crashu i mail po odpowiedzi to dwa najdroższe błędy tej warstwy.'],
    evidence: ['Test polityki wysyłki', 'Preflight z ostrzeżeniami'],
  },
  telemetry: {
    title: 'Telemetria read-only',
    goal: 'Odczyt urządzeń z normalizacją jednostek i jawną świeżością danych.',
    tasks: [
      'Adaptery tylko do odczytu; żadnego zapisu do urządzenia.',
      'Normalizacja jednostek i zachowanie źródłowego znacznika czasu.',
      'Pole staleness: brak danych to jawny stan, nie zero.',
      'Allowlist komend i log każdego wywołania.',
      'Test: jednostki, brak danych, nieświeży odczyt.',
    ],
    risks: ['Zapis do urządzenia przez pomyłkę jest nieodwracalny w terenie.'],
    evidence: ['Test normalizacji', 'Kontrakt adaptera'],
  },
  llm: {
    title: 'Model lokalny i budżet',
    goal: 'Model działa na urządzeniu w znanym budżecie, bez cichego fallbacku.',
    tasks: [
      'Manifest: rozmiar, kwantyzacja, context window, RAM.',
      'Budżet wejścia i wyjścia; odrzucenie zamiast cichego przycięcia.',
      'Brak fallbacku do chmury bez jawnej flagi i zgody operatora.',
      'Fixtures eval i próg jakości dla głównego zadania.',
      'Test: przekroczenie budżetu, brak modelu, tryb offline.',
    ],
    risks: ['Model bez budżetu zjada RAM urządzenia i wygląda jak awaria sprzętu.'],
    evidence: ['Test budżetu', 'Wynik eval na fixtures'],
  },
  safety: {
    title: 'Bezpieczeństwo, RODO i logi',
    goal: 'Prywatność jest mechanizmem: maskowanie, minimalizacja, erasure i retencja.',
    tasks: [
      'Maskowanie PII w listach, logach i nazwach plików.',
      'CSRF: Origin + Sec-Fetch-Site; brak Origin przy mutacji → odrzucenie.',
      'Eksport danych i erasure z potwierdzeniem; suppression zostaje celowo.',
      'Retencja tylko jako podgląd kandydatów; decyzja człowieka.',
      'Sekrety poza repozytorium; rotacja klucza opisana.',
    ],
    risks: ['UI, które ukrywa pole, nie jest kontrolą dostępu.'],
    evidence: ['Test maskowania i CSRF', 'Polityka retencji'],
  },
  deploy: {
    title: 'Wdrożenie i rollback',
    goal: 'Wdrożenie z health checkiem, canary i jedną ścieżką powrotu.',
    tasks: [
      'Kontener read-only / non-root albo hosting statyczny z CSP.',
      'Health check i canary po każdym deployu.',
      'Rollback jednym poleceniem; poprzednia wersja zostaje.',
      'HTTPS/HSTS; brak podpisu kodu zapisany jako dług, nie ukryty.',
      'Dokument operacyjny: co sprawdzić, gdy canary jest czerwony.',
    ],
    risks: ['Deploy bez rollbacku to zakład, nie proces.'],
    evidence: ['Wynik canary', 'Polecenie rollbacku'],
  },
  closure: {
    title: 'Dowody i uczciwy stan',
    goal: 'Wszystkie bramki przechodzą od zera, a ograniczenia są zapisane wprost.',
    tasks: [
      'Uzupełnij BUILD_STAGES: co działa, jakie liczby, czego nie ma.',
      'Zapisz otwarte długi i warunki, których nie spełniono.',
      'Uruchom pełny zestaw bramek bez cache i bez pomijania.',
      'Zapisz wynik w ledgerze z czasem i kodem wyjścia.',
      'Zaktualizuj README o realny stan, nie o plan.',
    ],
    risks: ['Zielone bramki bez pokrycia są gorsze niż brak bramek.'],
    evidence: ['Pełny przebieg bramek', 'Lista długów'],
  },
  review: {
    title: 'Przegląd człowieka',
    goal: 'Wydanie wymaga nazwiska, daty i decyzji człowieka — nie automatu.',
    tasks: [
      'Recenzent i data w REVIEW.md.',
      'Lista ryzyk wysokich i miejsc, których nie sprawdzono.',
      'Decyzja: ship / hold, z uzasadnieniem.',
      'Bramka manualna: nie zalicza się sama.',
    ],
    risks: ['„Sprawdzone” bez nazwiska to deklaracja, nie przegląd.'],
    evidence: ['Wpis recenzenta w REVIEW.md'],
  },
};

function nodeTestGate(id, file, label = 'Testy behawioralne') {
  return { kind: 'cmd', cmd: `node --test ${file}`, label, timeoutMs: 120000, behavioral: true };
}

function pythonTestGate(id, pattern = 'test_*.py', label = 'Testy behawioralne') {
  return {
    kind: 'cmd',
    cmd: `python -m unittest discover -s tests -p "${pattern}" -v`,
    label,
    timeoutMs: 120000,
    behavioral: true,
  };
}

function filesGate(id, files, label = 'Wymagane artefakty etapu') {
  return { kind: 'files', files, label, behavioral: false };
}

function jsonGate(id, files) {
  return { kind: 'json', files, label: 'Poprawność JSON', behavioral: false };
}

function manualGate(id, label) {
  return { kind: 'manual', label, behavioral: false };
}

/** Bramki zależą od profilu, bo ten sam etap znaczy co innego w PySide6 i w PWA. */
function gatesFor(answers) {
  const { profile } = answers;
  const jsTestable = ['node-service', 'fleet-ops', 'edge-llm', 'static-web'].includes(profile);
  const isPython = profile === 'python-desktop';
  const pwa = profile === 'pwa-react';

  const js = (id, file, label) => nodeTestGate(id, file, label);
  const py = (id, pattern, label) => pythonTestGate(id, pattern, label);
  const fixture = (id, label) => nodeTestGate(id, 'tests/parity.test.mjs', label);

  const tests = {
    domain: jsTestable ? js('domain.tests', 'tests/domain.test.mjs') : isPython ? py('domain.tests', 'test_domain.py') : fixture('domain.tests', 'Kontrakt fixture (PWA)'),
    surface: profile === 'static-web' ? js('surface.tests', 'tests/smoke.test.mjs', 'Test powierzchni (HTML/JS)') : jsTestable ? js('surface.tests', 'tests/server.test.mjs', 'Test API i walidacji') : isPython ? py('surface.tests', 'test_app.py') : fixture('surface.tests', 'Kontrakt fixture (build opcjonalny)'),
    storage: jsTestable ? js('storage.tests', 'tests/store.test.mjs', 'Test trwałości') : isPython ? py('storage.tests', 'test_store.py') : fixture('storage.tests', 'Kontrakt danych (PWA)'),
    money: jsTestable ? js('money.tests', 'tests/money.test.mjs', 'Testy kwot i zaokrągleń') : isPython ? py('money.tests', 'test_money.py', 'Testy kwot i zaokrągleń') : fixture('money.tests', 'Kontrakt kwot (fixture)'),
    documents: jsTestable ? js('documents.tests', 'tests/documents.test.mjs', 'Test CSV i polskich znaków') : isPython ? py('documents.tests', 'test_documents.py', 'Test dokumentów') : fixture('documents.tests', 'Kontrakt dokumentów (fixture)'),
    offline: jsTestable ? js('offline.tests', 'tests/queue.test.mjs', 'Test kolejki i idempotencji') : isPython ? py('offline.tests', 'test_policy.py') : js('offline.tests', 'tests/policy.test.mjs', 'Test polityki offline (PWA)'),
    email: jsTestable ? js('email.tests', 'tests/send-safety.test.mjs', 'Test polityki wysyłki') : isPython ? py('email.tests', 'test_policy.py') : js('email.tests', 'tests/policy.test.mjs', 'Test polityki wysyłki (PWA)'),
    safety: jsTestable ? js('safety.tests', 'tests/safety.test.mjs', 'Test maskowania i CSRF') : isPython ? py('safety.tests', 'test_policy.py') : js('safety.tests', 'tests/policy.test.mjs', 'Test maskowania i CSRF (PWA)'),
    telemetry: js('telemetry.tests', 'tests/gateway.test.mjs', 'Test normalizacji i świeżości'),
    llm: js('llm.tests', 'tests/budget.test.mjs', 'Test budżetu kontekstu'),
    closure: jsTestable ? js('closure.tests', '"tests/*.test.mjs"', 'Pełny zestaw testów') : isPython ? py('closure.tests', 'test_*.py', 'Pełny zestaw testów') : fixture('closure.tests', 'Pełny kontrakt fixture (build opcjonalny)'),
  };

  const gates = {
    'foundation.files': filesGate('foundation.files', [
      'README.md',
      'forge.json',
      'docs/PRODUCT_BRIEF.md',
      'docs/BUILD_STAGES.md',
    ]),
    'foundation.syntax': { kind: 'syntax', label: 'Składnia plików źródłowych', behavioral: false },
    'money.nofloat': { kind: 'no-float', label: 'Brak float w ścieżce pieniędzy', behavioral: false },
    'safety.files': filesGate('safety.files', ['SECURITY.md', 'PRIVACY.md']),
    'deploy.files': filesGate('deploy.files', ['deploy/Dockerfile', 'docs/DEPLOY.md']),
    'deploy.compose': {
      kind: 'cmd',
      cmd: 'docker compose -f deploy/compose.yml config -q',
      label: 'Walidacja Compose (opcjonalna: wymaga Docker)',
      timeoutMs: 60000,
      optional: true,
      behavioral: true,
    },
    'closure.files': filesGate('closure.files', ['docs/BUILD_STAGES.md', 'docs/GATES.md', 'docs/DEBT.md']),
    'review.manual': manualGate('review.manual', 'Przegląd człowieka (nazwisko + data)'),
    'domain.tests': tests.domain,
    'surface.tests': tests.surface,
    'storage.tests': tests.storage,
    'money.tests': tests.money,
    'documents.tests': tests.documents,
    'offline.tests': tests.offline,
    'email.tests': tests.email,
    'safety.tests': tests.safety,
    'telemetry.tests': tests.telemetry,
    'llm.tests': tests.llm,
    'closure.tests': tests.closure,
  };

  if (pwa) {
    gates['foundation.build'] = {
      kind: 'cmd',
      cmd: 'npm run build',
      label: 'Build PWA (opcjonalna: wymaga npm install)',
      timeoutMs: 300000,
      optional: true,
      requiresInstall: true,
      behavioral: true,
    };
  }

  return gates;
}

function stageGateIds(key, answers) {
  const base = {
    foundation: ['foundation.files', 'foundation.syntax', 'domain.tests'],
    domain: ['domain.tests'],
    storage: ['storage.tests'],
    money: ['money.tests', 'money.nofloat'],
    surface: ['surface.tests'],
    documents: ['documents.tests'],
    offline: ['offline.tests'],
    email: ['email.tests'],
    telemetry: ['telemetry.tests'],
    llm: ['llm.tests'],
    safety: ['safety.files', 'safety.tests'],
    deploy: ['deploy.files', 'deploy.compose'],
    closure: ['closure.files', 'closure.tests'],
    review: ['review.manual'],
  };
  const ids = [...base[key]];
  if (key === 'foundation' && answers.profile === 'pwa-react') ids.push('foundation.build');
  return ids;
}

function shouldInclude(key, answers) {
  switch (key) {
    case 'storage':
      return answers.storage !== 'none';
    case 'money':
      return answers.money;
    case 'documents':
      return answers.documents.some((value) => value !== 'none');
    case 'offline':
      return answers.offline;
    case 'email':
      return answers.email;
    case 'telemetry':
      return answers.telemetry || answers.profile === 'fleet-ops';
    case 'llm':
      return answers.llm || answers.profile === 'edge-llm';
    case 'safety':
      return answers.pii || (answers.auth && answers.auth !== 'none');
    case 'deploy':
      return answers.deploy !== 'local';
    case 'review':
      return answers.review;
    default:
      return true;
  }
}

function risksFor(answers) {
  const risks = [];
  if (answers.money) risks.push('Pieniądze: jeden grosz błędu w zaokrągleniu jest tańszy w teście niż na fakturze.');
  if (answers.pii) risks.push('Dane osobowe: maskowanie w listach i logach, eksport RODO, retencja wymaga decyzji człowieka.');
  if (answers.email) risks.push('Dostarczalność: bez SPF/DKIM/DMARC pierwszy send może wylądować w spamie albo zostać odrzucony.');
  if (answers.offline) risks.push('Offline: idempotencja chroni przed duplikatem, nie przed rozjazdem treści przy tym samym ID.');
  if (answers.deploy !== 'local') risks.push('Wdrożenie: bez podpisu kodu lub poprawnego certyfikatu to dług jawny, nie ukryta funkcja.');
  if (answers.integrations.length) risks.push(`Integracje (${answers.integrations.join(', ')}): bez umowy i credentials powstaje tylko interfejs, nie połączenie.`);
  if (answers.profile === 'pwa-react') risks.push('PWA: build wymaga npm install; bez tego bramka build jest opcjonalna i nie daje dowodu.');
  if (answers.profile === 'python-desktop') risks.push('Desktop: PySide6 i PyInstaller nie są instalowane przez generator; szkielet jest beta.');
  if (answers.profile === 'fleet-ops') risks.push('Telemetria: każdy adapter musi być read-only; zapis do urządzenia jest nieodwracalny w terenie.');
  if (answers.profile === 'edge-llm') risks.push('Edge LLM: brak modelu lub RAM-u to jawny błąd, nie powód do cichego fallbacku w chmurze.');
  if (answers.review === false) risks.push('Brak etapu przeglądu człowieka: wydanie będzie deklaracją operatora, nie recenzją.');
  return risks;
}

/**
 * Buduje plan. Funkcja jest czysta: te same odpowiedzi dają ten sam plan
 * (bez czasu i losowości), więc plan da się porównać w testach i w ledgerze.
 */
export function buildPlan(inputAnswers) {
  const answers = inputAnswers;
  const allGates = gatesFor(answers);
  const caps = Number(answers.stageCap) || 10;

  let keys = STAGE_ORDER.filter((key) => ALWAYS.has(key) || shouldInclude(key, answers));
  const dropped = [];

  while (keys.length > caps) {
    const candidate = DROP_ORDER.find((key) => keys.includes(key) && !ALWAYS.has(key));
    if (!candidate) break;
    keys = keys.filter((key) => key !== candidate);
    dropped.push({
      key: candidate,
      title: STAGE_LIBRARY[candidate].title,
      reason: `Poza zakresem v1: limit ${caps} etapów. Dodaj go po pierwszym przebiegu.`,
    });
  }

  const capExceeded = keys.length > caps;
  const stages = keys.map((key, index) => {
    const definition = STAGE_LIBRARY[key];
    const gateIds = stageGateIds(key, answers);
    let note = '';
    if (key === 'documents') note = 'Generator wnosi moduł CSV i jego testy. PDF i XML wymagają biblioteki oraz osobnego kroku — to zadanie etapu, nie obietnica szablonu.';
    if (key === 'deploy') note = 'Compose jest bramką opcjonalną: bez Dockera nie ma dowodu wdrożenia. Rollback trzeba opisać przed deployem.';
    if (key === 'money' && answers.profile === 'pwa-react') note = 'Szablon PWA wnosi kontrakt fixture kwot; build TypeScript jest opcjonalny i wymaga npm install.';
    if (key === 'foundation' && answers.profile === 'python-desktop') note = 'Profil beta: PySide6 i PyInstaller nie są instalowane; szkielet działa jako CLI.';
    if (key === 'review') note = 'Bramka manualna: bez nazwiska i daty etap nie jest zamknięty.';
    return {
      id: index,
      key,
      title: definition.title,
      goal: definition.goal,
      note,
      tasks: definition.tasks.map((text) => ({ text, done: false })),
      gateIds,
      risks: definition.risks,
      evidence: definition.evidence,
      status: 'pending',
    };
  });

  const usedGateIds = new Set(stages.flatMap((stage) => stage.gateIds));
  const gates = Object.fromEntries(
    [...usedGateIds].map((id) => [id, { id, ...allGates[id] }]),
  );

  for (const [id, gate] of Object.entries(gates)) {
    gate.stage = stages.find((stage) => stage.gateIds.includes(id)).key;
  }

  const behavioral = Object.values(gates).filter((gate) => gate.behavioral && !gate.optional).length;
  const codeStages = stages.filter((stage) => stage.key !== 'review');
  const stagesWithoutBehavioral = codeStages
    .filter((stage) => stage.gateIds.every((id) => !gates[id].behavioral && gates[id].kind !== 'manual'))
    .map((stage) => stage.key);

  return {
    name: answers.name,
    slug: slugify(answers.name),
    profile: answers.profile,
    profileLabel: PROFILES[answers.profile].label,
    maturity: PROFILES[answers.profile].maturity,
    problem: answers.problem,
    operator: answers.user,
    success: answers.success,
    antiGoals: answers.hardNo,
    stack: PROFILES[answers.profile].stack,
    runCommand: PROFILES[answers.profile].run,
    stages,
    gates,
    dropped,
    capExceeded,
    cap: caps,
    risks: risksFor(answers),
    summary: {
      stageCount: stages.length,
      gateCount: Object.keys(gates).length,
      behavioralGateCount: behavioral,
      stagesWithoutBehavioral,
    },
  };
}

/** Strażnik jakości planu: używany w testach i w `forge plan --check`. */
export function checkPlan(plan) {
  const problems = [];
  if (!plan.stages.length) problems.push('Plan nie ma etapów.');
  const ids = plan.stages.map((stage) => stage.id);
  if (new Set(ids).size !== ids.length) problems.push('Etapy mają zduplikowane id.');
  for (const stage of plan.stages) {
    if (stage.id !== plan.stages.indexOf(stage)) problems.push(`Etap ${stage.key} ma niespójne id.`);
    for (const gateId of stage.gateIds) {
      if (!plan.gates[gateId]) problems.push(`Etap ${stage.key} wskazuje nieistniejącą bramkę ${gateId}.`);
    }
  }
  if (plan.summary.stagesWithoutBehavioral.length) {
    problems.push(`Etapy bez bramki behawioralnej: ${plan.summary.stagesWithoutBehavioral.join(', ')}.`);
  }
  return { ok: problems.length === 0, problems };
}

export { STAGE_LIBRARY };
