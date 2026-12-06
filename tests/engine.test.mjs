import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPlan, checkPlan } from '../lib/planner.mjs';
import { validateAnswers } from '../lib/interview.mjs';
import { baseFiles, stageFiles } from '../lib/templates.mjs';
import { appendEvent, verifyLedger } from '../lib/ledger.mjs';
import { resolveInside, UnsafePathError } from '../lib/writer.mjs';
import { SKILLS } from '../lib/skill-catalog.mjs';
import { auditSkills } from '../lib/skills.mjs';

function planFor(overrides = {}) {
  const validation = validateAnswers({
    name: 'Test Silnika',
    problem: 'Prowadzi liste zlecen bez arkusza i bez chmury',
    profile: 'node-service',
    documents: ['csv'],
    ...overrides,
  });
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
  return { answers: validation.answers, plan: buildPlan(validation.answers) };
}

test('każdy profil ma spójny plan i bramki behawioralne', () => {
  for (const profile of ['static-web', 'node-service', 'pwa-react', 'python-desktop', 'fleet-ops', 'edge-llm']) {
    const { plan } = planFor({ profile });
    const result = checkPlan(plan);
    assert.equal(result.ok, true, `${profile}: ${result.problems.join('; ')}`);
  }
});

test('każdy profil generuje README i pliki źródłowe', () => {
  for (const profile of ['static-web', 'node-service', 'pwa-react', 'python-desktop', 'fleet-ops', 'edge-llm']) {
    const { answers, plan } = planFor({ profile });
    const files = baseFiles(answers, plan);
    assert.ok(files['README.md']);
    assert.ok(Object.keys(files).length >= 6, profile);
    assert.doesNotMatch(files['README.md'], /AppForge/);
  }
});

test('szablon pieniędzy nie używa float, a CSV neutralizuje formuły', () => {
  const { answers, plan } = planFor();
  const money = stageFiles('money', answers, plan);
  assert.doesNotMatch(money['src/money.mjs'], /\bparseFloat\s*\(|\bfloat\s*\(/);
  const documents = stageFiles('documents', answers, plan);
  assert.match(documents['src/documents.mjs'], /RISKY/);
});

test('writer blokuje wyjście poza katalog', () => {
  const root = mkdtempSync(join(tmpdir(), 'ekreator-writer-'));
  assert.throws(() => resolveInside(root, '../evil'), UnsafePathError);
  assert.throws(() => resolveInside(root, 'C:/Windows/evil'), UnsafePathError);
  assert.throws(() => resolveInside(root, '/etc/passwd'), UnsafePathError);
});

test('ledger wykrywa edycję wpisu', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'ekreator-ledger-')), 'ledger.jsonl');
  appendEvent(file, 'init', { a: 1 });
  appendEvent(file, 'gate', { ok: true });
  assert.equal(verifyLedger(file).ok, true);
  const lines = readFileSync(file, 'utf8').trim().split('\n');
  const first = JSON.parse(lines[0]);
  first.data.a = 2;
  lines[0] = JSON.stringify(first);
  writeFileSync(file, `${lines.join('\n')}\n`);
  assert.equal(verifyLedger(file).ok, false);
});

test('static-web generuje landing z sekcjami, nie formularz CRUD', () => {
  const { answers, plan } = planFor({ profile: 'static-web' });
  const files = baseFiles(answers, plan);
  assert.match(files['index.html'], /id="o-projekcie"/);
  assert.match(files['index.html'], /id="zakres"/);
  assert.doesNotMatch(files['index.html'], /<form/i);
  assert.doesNotMatch(files['index.html'], /Nowy wpis/);
  assert.equal(files['src/store.mjs'], undefined);
  assert.match(files['robots.txt'], /Allow: \//);
});

test('static-web używa treści AI, jeśli jest dostępna', () => {
  const { answers, plan } = planFor({ profile: 'static-web' });
  const files = baseFiles(
    {
      ...answers,
      content: {
        tagline: 'AI TAGLINE',
        description: 'AI DESCRIPTION z wystarczającą długością opisu.',
        sections: [{ title: 'Sekcja AI', body: 'Treść sekcji AI.' }],
        cta: 'AI CTA',
      },
    },
    plan,
  );
  assert.match(files['index.html'], /AI TAGLINE/);
  assert.match(files['index.html'], /Sekcja AI/);
  assert.match(files['index.html'], /AI CTA/);
});

test('katalog skilli przechodzi audyt A', () => {
  assert.ok(SKILLS.length >= 20);
  const audit = auditSkills(SKILLS);
  assert.equal(audit.ok, true);
  assert.equal(audit.counts.A, SKILLS.length);
  assert.equal(audit.duplicates, 0);
});
