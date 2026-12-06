// Cykl życia workspace'u: init → scaffold → gate → done → verify.
// Stan trzymamy osobno od planu, żeby plan był porównywalny w testach.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildPlan, checkPlan } from './planner.mjs';
import { validateAnswers } from './interview.mjs';
import { baseFiles, stageFiles } from './templates.mjs';
import { writeFiles, listTree, countFiles } from './writer.mjs';
import { appendEvent, readLedger, verifyLedger } from './ledger.mjs';
import { runGates } from './gates.mjs';

export class WorkspaceError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WorkspaceError';
  }
}

const GENERATOR = 'ekreator/0.1.0';

function mdCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function table(headers, rows) {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map(mdCell).join(' | ')} |`),
  ].join('\n');
}

function kindLabel(kind) {
  return {
    cmd: 'test/komenda',
    files: 'pliki',
    json: 'JSON',
    syntax: 'składnia',
    'no-float': 'zakaz float',
    manual: 'manualna',
  }[kind] ?? kind;
}

export function renderProductBrief(answers, plan) {
  return `# PRODUCT BRIEF — ${answers.name}

## Problem

${answers.problem}

## Operator

${answers.user}

## Stack

- Profil: **${plan.profileLabel}** — ${plan.maturity}
- Stack: ${plan.stack}
- Start: \`${plan.runCommand}\`

## Zakres v1

${plan.stages.map((stage) => `${stage.id}. **${stage.title}** — ${stage.goal}`).join('\n')}

## Anty-cele

${answers.hardNo}

## Warunek „gotowe”

${answers.success}

## Ograniczenia i ryzyka

${plan.risks.length ? plan.risks.map((risk) => `- ${risk}`).join('\n') : '- Brak zidentyfikowanych ryzyk na starcie.'}

## Czego ten brief nie obiecuje

- Nie jest specyfikacją wszystkich funkcji; opisuje pierwszy spójny zakres.
- Nie zastępuje decyzji prawnej, podatkowej ani DPO.
- Nie zawiera zgody na dane, której operator jeszcze nie ma.
`;
}

export function renderBuildStages(plan, answers) {
  const parts = [
    `# Etapy budowania — ${answers.name}`,
    '',
    `Plan wygenerowany przez eKreator. **${plan.summary.stageCount} etapów**, **${plan.summary.gateCount} bramek**, w tym **${plan.summary.behavioralGateCount} behawioralnych**.`,
    '',
    '## Jak czytać ten dokument',
    '',
    '- Etap ma cel, zadania, bramki, ryzyka i dowód. Bez dowodu etap nie jest zamknięty.',
    '- Bramka `files` tylko uzupełnia test; etap kodu bez bramki behawioralnej jest błędem planu.',
    '- Bramka `manual` nie przechodzi automatycznie: wymaga nazwiska i daty.',
    '- Wynik bramek trafia do `.forge/evidence/` i do ledgera.',
    '',
    '## Tabela etapów',
    '',
    table(
      ['#', 'Etap', 'Cel', 'Bramki', 'Status'],
      plan.stages.map((stage) => [
        stage.id,
        stage.title,
        stage.goal,
        stage.gateIds.map((id) => `\`${id}\``).join(', '),
        stage.status,
      ]),
    ),
    '',
  ];

  for (const stage of plan.stages) {
    parts.push(`## Etap ${stage.id} — ${stage.title}`);
    parts.push('');
    parts.push(`**Cel:** ${stage.goal}`);
    parts.push('');
    if (stage.note) {
      parts.push(`**Stan szkieletu:** ${stage.note}`);
      parts.push('');
    }
    parts.push('**Zadania:**');
    parts.push('');
    for (const task of stage.tasks) parts.push(`- [ ] ${task.text}`);
    parts.push('');
    parts.push('**Bramki:**');
    parts.push('');
    parts.push(
      table(
        ['ID', 'Rodzaj', 'Co sprawdza', 'Komenda / wymaganie', 'Opcjonalna'],
        stage.gateIds.map((id) => {
          const gate = plan.gates[id];
          return [
            `\`${id}\``,
            kindLabel(gate.kind),
            gate.label,
            gate.cmd ? `\`${gate.cmd}\`` : gate.files ? gate.files.join(', ') : gate.kind,
            gate.optional ? 'tak' : 'nie',
          ];
        }),
      ),
    );
    parts.push('');
    parts.push('**Ryzyka:**');
    for (const risk of stage.risks) parts.push(`- ${risk}`);
    parts.push('');
    parts.push(`**Dowód:** ${stage.evidence.join('; ')}.`);
    parts.push('');
  }

  if (plan.dropped.length) {
    parts.push('## Poza zakresem v1');
    parts.push('');
    for (const item of plan.dropped) parts.push(`- **${item.title}** — ${item.reason}`);
    parts.push('');
  }

  if (plan.capExceeded) {
    parts.push('## Uwaga o limicie etapów');
    parts.push('');
    parts.push(`Plan ma ${plan.summary.stageCount} etapów przy limicie ${plan.cap}. Nie usunięto etapów chronionych (fundament, domena, powierzchnia, zamknięcie, bezpieczeństwo). Zwiększ limit albo świadomie zdejmij funkcję.`);
    parts.push('');
  }

  parts.push('## Czego ten plan nie obiecuje');
  parts.push('');
  parts.push('- Nie jest gwarancją, że produkt odniesie sukces.');
  parts.push('- Nie zastępuje przeglądu człowieka przy treściach regulowanych.');
  parts.push('- Nie zawiera integracji, których nie da się uruchomić bez umowy i credentials.');
  parts.push('');
  return parts.join('\n');
}

export function renderGatesDoc(plan) {
  const rows = [];
  for (const stage of plan.stages) {
    for (const id of stage.gateIds) {
      const gate = plan.gates[id];
      rows.push([
        stage.id,
        stage.title,
        `\`${id}\``,
        kindLabel(gate.kind),
        gate.cmd ? `\`${gate.cmd}\`` : gate.files ? gate.files.join(', ') : gate.label,
        gate.optional ? 'tak' : 'nie',
        gate.behavioral ? 'tak' : 'nie',
      ]);
    }
  }
  return `# Bramki — ${plan.name}

${table(['Etap', 'Nazwa etapu', 'ID bramki', 'Rodzaj', 'Wymaganie', 'Opcjonalna', 'Behawioralna'], rows)}

## Co znaczy wynik

- **pass** — proces zakończył się kodem 0 albo pliki testowe przeszły.
- **fail** — kod wyjścia ≠ 0, timeout albo brak artefaktu.
- **skipped** — bramka opcjonalna; nie daje dowodu.
- **manual** — wymaga recenzenta i daty; nie przechodzi sama.

## Powtarzalność

\`node src/cli.mjs verify .\` uruchamia bramki bieżącego etapu ponownie i porównuje wynik
z zapisanym. Zgodność statusu to dowód powtarzalności; sam hash ledgera tego nie daje.

## Czego bramki nie sprawdzają

- Poprawności prawnej, podatkowej ani medycznej.
- Wydajności na sprzęcie, którego nie ma w testach.
- Integracji bez prawdziwych credentials.
`;
}

export function renderDecisions(answers, plan) {
  const decisions = [
    `## ADR-0001 — Stack: ${plan.profileLabel}`,
    '',
    `**Decyzja:** ${plan.stack}.`,
    '',
    `**Powód:** profil ${plan.profile} (${plan.maturity}) odpowiada zakresowi; start przez \`${plan.runCommand}\`.`,
    '',
    '**Odrzucono:** platforma wieloprojektowa i mikrofrontendy przed pierwszym realnym przebiegiem.',
    '',
    `## ADR-0002 — Pieniądze: ${answers.money ? 'liczby całkowite groszy' : 'brak modelu pieniędzy w v1'}`,
    '',
    answers.money
      ? '**Decyzja:** kwoty w groszach, VAT w bp, half-up na granicy dokumentu, zakaz float. Testy granic przed pierwszą tabelą.'
      : '**Decyzja:** v1 nie liczy pieniędzy. Dodanie modelu pieniędzy wymaga nowego etapu i testów granic.',
    '',
    `## ADR-0003 — Dane: ${answers.storage}`,
    '',
    answers.storage === 'sqlite'
      ? '**Decyzja:** SQLite z WAL, foreign_keys=ON, busy_timeout i migracjami forward-only. Repozytoria nie znają reguł biznesowych.'
      : answers.storage === 'indexeddb'
        ? '**Decyzja:** IndexedDB z wersjonowanym schematem; media jako ArrayBuffer + MIME.'
        : answers.storage === 'json-file'
          ? '**Decyzja:** atomowy zapis JSON (tmp + rename). Bez ORM; migracje po stronie kształtu danych.'
          : '**Decyzja:** v1 bez trwałego magazynu. Restart czyści stan — to ograniczenie, nie funkcja.',
    '',
    '## ADR-0004 — Brak chmury i kont',
    '',
    '**Decyzja:** dane zostają u operatora; brak telemetrii, kont i backendu SaaS w v1.',
    '',
    '**Konsekwencja:** backup, restore i aktualizacje są odpowiedzialnością operatora; trzeba je opisać.',
    '',
    '## ADR-0005 — Bramki są dowodem, nie dekoracją',
    '',
    '**Decyzja:** etap bez uruchomionej bramki behawioralnej nie jest zamknięty. Bramka opcjonalna nie daje dowodu.',
    '',
    '**Konsekwencja:** plan może mieć mniej etapów, ale każdy musi mieć test i artefakt.',
    '',
  ];
  return `# Decyzje — ${plan.name}\n\n${decisions.join('\n')}`;
}

export function renderAdr(answers, plan) {
  return `# ADR-0001 — Wybór stacku: ${plan.profileLabel}

- Status: przyjęty
- Data: ${new Date().toISOString().slice(0, 10)}
- Autor: operator (eKreator wygenerował szkic)

## Kontekst

${answers.problem}

Operator: ${answers.user}. Ograniczenia: ${answers.offline ? 'praca offline, ' : ''}jeden operator, brak chmury w v1.

## Decyzja

${plan.stack}. Start: \`${plan.runCommand}\`.

## Alternatywy

- Platforma wieloprojektowa z kontami — odrzucona: koszt bez beneficjenta przy jednym operatorze.
- Biblioteka promptów bez runnera — odrzucona: brak wykonywalnych dowodów.
- Inny profil — możliwy, ale wymaga nowego szablonu i testów, nie tylko zmiany nazwy.

## Konsekwencje

- Pozytywne: krótka droga do działającego szkieletu i bramek.
- Negatywne: profil jest szablonem, nie pełnym produktem; integracje i UX wymagają pracy.
- Ryzyko: ${plan.risks[0] ?? 'brak zidentyfikowanego ryzyka na starcie'}.
`;
}

export function renderDebt(plan) {
  return `# Długi i ograniczenia — ${plan.name}

## Znane na starcie

${plan.risks.map((risk) => `- ${risk}`).join('\n') || '- Brak zidentyfikowanych długów na starcie.'}

## Czego szkielet nie zawiera

- Pełnego UX i treści produktu.
- Integracji bez umowy i credentials.
- Przeglądu prawnego, podatkowego ani DPO.
- Podpisu kodu, certyfikatów i automatycznego canary (jeśli profil tego nie wnosi).

## Zasada

Dług zapisany tutaj nie blokuje startu, ale blokuje ogłoszenie „gotowe”.
`;
}

export function workspaceDocs(answers, plan) {
  return {
    'docs/PRODUCT_BRIEF.md': renderProductBrief(answers, plan),
    'docs/BUILD_STAGES.md': renderBuildStages(plan, answers),
    'docs/GATES.md': renderGatesDoc(plan),
    'docs/DECISIONS.md': renderDecisions(answers, plan),
    'docs/adr/0001-stack.md': renderAdr(answers, plan),
    'docs/DEBT.md': renderDebt(plan),
    '.gitignore': 'node_modules/\ndata/\n.forge/evidence/\n*.tmp\n__pycache__/\n.venv/\n',
  };
}

export function initWorkspace(root, rawAnswers, options = {}) {
  const { force = false } = options;
  mkdirSync(root, { recursive: true });
  const validation = validateAnswers(rawAnswers);
  if (!validation.ok) {
    const message = validation.errors.map((error) => `${error.field}: ${error.message}`).join('; ');
    throw new WorkspaceError(`Odpowiedzi są niepoprawne — ${message}`);
  }
  const answers = validation.answers;
  const plan = buildPlan(answers);
  const consistency = checkPlan(plan);
  if (!consistency.ok) throw new WorkspaceError(`Plan jest niespójny: ${consistency.problems.join('; ')}`);

  if (existsSync(join(root, 'forge.json')) && !force) {
    throw new WorkspaceError('Katalog ma już forge.json. Użyj --force, aby nadpisać plan (pliki i tak nie zostaną nadpisane bez force).');
  }

  const files = {
    ...workspaceDocs(answers, plan),
    ...baseFiles(answers, plan),
  };
  const write = writeFiles(root, files, { force });

  mkdirSync(join(root, '.forge'), { recursive: true });
  const state = {
    version: 1,
    currentStage: 0,
    stages: Object.fromEntries(plan.stages.map((stage) => [stage.key, { status: 'pending' }])),
    gateRuns: {},
    manual: {},
  };
  writeFileSync(join(root, '.forge', 'state.json'), JSON.stringify(state, null, 2), 'utf8');

  const forge = {
    version: 1,
    generator: GENERATOR,
    createdAt: new Date().toISOString(),
    answers,
    plan,
  };
  writeFileSync(join(root, 'forge.json'), JSON.stringify(forge, null, 2), 'utf8');

  appendEvent(join(root, '.forge', 'ledger.jsonl'), 'workspace.init', {
    profile: plan.profile,
    stages: plan.stages.map((stage) => stage.key),
    gateCount: plan.summary.gateCount,
    written: write.written,
  });

  return { plan, answers, write, state };
}

export function loadWorkspace(root) {
  const file = join(root, 'forge.json');
  if (!existsSync(file)) throw new WorkspaceError('Brak forge.json. Uruchom najpierw `init`.');
  let forge;
  try {
    forge = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new WorkspaceError(`forge.json nie jest poprawnym JSON-em: ${error.message}`);
  }
  if (!forge.answers || !forge.plan?.stages || !Array.isArray(forge.plan.stages)) {
    throw new WorkspaceError('forge.json nie ma wymaganego kształtu (answers, plan.stages).');
  }
  return forge;
}

export function loadState(root) {
  const file = join(root, '.forge', 'state.json');
  if (!existsSync(file)) {
    return { version: 1, currentStage: 0, stages: {}, gateRuns: {}, manual: {} };
  }
  const state = JSON.parse(readFileSync(file, 'utf8'));
  // Legacy: wczesne wersje zapisywały etapy pod indeksami liczbowymi.
  if (state.stages) {
    for (const key of Object.keys(state.stages)) {
      if (/^\d+$/.test(key)) delete state.stages[key];
    }
  }
  return state;
}

export function saveState(root, state) {
  mkdirSync(join(root, '.forge'), { recursive: true });
  writeFileSync(join(root, '.forge', 'state.json'), JSON.stringify(state, null, 2), 'utf8');
}

export function resolveStage(plan, value) {
  if (value === undefined || value === null || value === '' || value === 'current') {
    return null;
  }
  const numeric = Number(value);
  if (!Number.isInteger(numeric)) throw new WorkspaceError(`Etap musi być liczbą, dostałem: ${value}`);
  const stage = plan.stages.find((item) => item.id === numeric);
  if (!stage) {
    throw new WorkspaceError(`Nie ma etapu ${numeric}. Dostępne: ${plan.stages.map((item) => item.id).join(', ')}.`);
  }
  return stage;
}

export function scaffoldStage(root, plan, stage, answers) {
  const files = stageFiles(stage.key, answers, plan);
  if (!Object.keys(files).length) {
    return { stage: stage.key, write: null, note: 'Ten etap nie wnosi osobnych plików; bazowy szkielet już je zawiera.' };
  }
  const write = writeFiles(root, files);
  appendEvent(join(root, '.forge', 'ledger.jsonl'), 'stage.scaffold', {
    stage: stage.key,
    written: write.written,
    skipped: write.skipped,
    files: write.files.map((item) => ({ path: item.path, status: item.status })),
  });
  return { stage: stage.key, write };
}

function summarizeResults(results) {
  const count = (status) => results.filter((item) => item.status === status).length;
  const failed = count('fail');
  return {
    total: results.length,
    passed: count('pass'),
    failed,
    skipped: count('skipped'),
    manual: count('manual'),
    planned: count('planned'),
    ok: failed === 0,
  };
}

export async function gateStage(root, plan, stage, options = {}) {
  const stageId = stage === 'all' ? 'all' : stage.id;
  const result = await runGates(root, plan, { ...options, stageId });
  if (!result.ok && result.error) throw new WorkspaceError(result.error);

  const state = loadState(root);
  const stamp = new Date().toISOString();
  for (const key of result.stageKeys) {
    const stageResults = result.results.filter((item) => item.stageKey === key);
    const summary = summarizeResults(stageResults);
    state.gateRuns[key] = {
      at: stamp,
      ok: summary.ok,
      summary,
      evidencePath: result.evidencePath,
    };
  }
  const current = plan.stages.find((item) => item.id === state.currentStage);
  if (current && result.stageKeys.includes(current.key) && !state.stages[current.key]?.status) {
    state.stages[current.key] = { status: 'pending' };
  }
  saveState(root, state);
  return result;
}

export function markDone(root, plan, stage, options = {}) {
  const { note = '', reviewer = '', force = false } = options;
  const state = loadState(root);
  const record = state.stages[stage.key] ?? { status: 'pending' };
  if (record.status === 'completed') return { changed: false, message: `Etap ${stage.id} już zamknięty.` };

  const manualId = stage.gateIds.find((id) => plan.gates[id]?.kind === 'manual');
  const run = state.gateRuns[stage.key];

  if (!run && !force) throw new WorkspaceError('Brak przebiegu bramek. Uruchom `gate` przed `done`.');
  if (run && !run.ok && !force) throw new WorkspaceError('Ostatni przebieg bramek nie jest zielony. Popraw błędy albo użyj --force z powodem.');
  if (manualId && !reviewer && !force) {
    throw new WorkspaceError(`Etap ${stage.id} ma bramkę manualną. Podaj --reviewer "Imię Nazwisko" po realnym przeglądzie.`);
  }

  if (reviewer) state.manual[stage.key] = { reviewer, at: new Date().toISOString(), note };
  state.stages[stage.key] = {
    status: 'completed',
    completedAt: new Date().toISOString(),
    note,
    reviewer: reviewer || null,
    forced: Boolean(force && (!run || !run.ok)),
  };
  delete state.stages[String(stage.id)];

  const next = plan.stages.find((item) => !state.stages[item.key] || state.stages[item.key].status !== 'completed');
  state.currentStage = next ? next.id : plan.stages.length;
  saveState(root, state);

  appendEvent(join(root, '.forge', 'ledger.jsonl'), 'stage.done', {
    stage: stage.key,
    reviewer: reviewer || null,
    forced: Boolean(force && (!run || !run.ok)),
    note,
  });

  return { changed: true, next: next ? { id: next.id, title: next.title } : null };
}

export function stageStatus(plan, state) {
  return plan.stages.map((stage) => {
    const record = state.stages[stage.key] ?? { status: 'pending' };
    const run = state.gateRuns[stage.key];
    return {
      id: stage.id,
      key: stage.key,
      title: stage.title,
      status: record.status,
      gates: run ? run.summary : null,
      evidence: run?.evidencePath ?? null,
      completedAt: record.completedAt ?? null,
      reviewer: record.reviewer ?? null,
    };
  });
}

export function statusText(plan, state) {
  const rows = stageStatus(plan, state);
  const symbol = { completed: '[x]', pending: '[ ]', 'in-progress': '[~]' };
  const width = Math.max(...rows.map((row) => row.title.length), 5);
  const lines = rows.map((row) => {
    let gates = 'brak przebiegu';
    if (row.gates) {
      const parts = [`bramki ${row.gates.passed}/${row.gates.total}`];
      if (row.gates.failed) parts.push(`FAIL ${row.gates.failed}`);
      if (row.gates.skipped) parts.push(`skip ${row.gates.skipped}`);
      if (row.gates.manual) parts.push(`manual ${row.gates.manual}`);
      gates = parts.join(', ');
    }
    return `${symbol[row.status] ?? '[ ]'} ${String(row.id).padStart(2)}  ${row.title.padEnd(width)}  ${gates}`;
  });
  const done = rows.filter((row) => row.status === 'completed').length;
  return {
    text: [`${plan.name} — ${plan.profileLabel} (${plan.maturity})`, ...lines, `Postęp: ${done}/${rows.length} etapów.`].join('\n'),
    rows,
    done,
    total: rows.length,
  };
}

export async function verifyStage(root, plan, stage) {
  const before = loadState(root).gateRuns[stage.key] ?? null;
  const fresh = await runGates(root, plan, { stageId: stage.id });
  const reproducible = before ? before.ok === fresh.summary.ok : null;
  appendEvent(join(root, '.forge', 'ledger.jsonl'), 'gate.verify', {
    stage: stage.key,
    ok: fresh.summary.ok,
    reproducible,
    previousOk: before ? before.ok : null,
  });
  return { ...fresh, reproducible, previousOk: before ? before.ok : null };
}

export function workspaceSummary(root) {
  const ledger = verifyLedger(join(root, '.forge', 'ledger.jsonl'));
  const entries = readLedger(join(root, '.forge', 'ledger.jsonl'));
  return {
    files: countFiles(root),
    tree: listTree(root),
    ledger: { ...ledger, entries: entries.length },
  };
}
