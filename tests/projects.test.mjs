import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProjectStore, isValidSlug } from '../lib/projects.mjs';
import { validateAnswers } from '../lib/interview.mjs';
import { WorkspaceError, loadState } from '../lib/workspace.mjs';

const ANSWERS = {
  name: 'Projekt Testowy',
  problem: 'Prowadzi liste zlecen bez arkusza i bez chmury',
  user: 'operator',
  profile: 'node-service',
  money: true,
  storage: 'json-file',
  documents: ['csv'],
  email: true,
  deploy: 'local',
  stageCap: 10,
};

function fixture() {
  const dataDir = mkdtempSync(join(tmpdir(), 'ekreator-projects-'));
  const store = new ProjectStore(dataDir);
  const validation = validateAnswers(ANSWERS);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
  return { store, dataDir, answers: validation.answers };
}

test('slug jest ograniczony do bezpiecznego formatu', () => {
  assert.equal(isValidSlug('moj-projekt'), true);
  assert.equal(isValidSlug('../evil'), false);
  assert.equal(isValidSlug('Wielkie-Litery'), false);
  assert.equal(isValidSlug(''), false);
});

test('utworzenie projektu zapisuje plan, pliki i ledger', () => {
  const { store, answers } = fixture();
  const created = store.create(answers);
  assert.match(created.slug, /^projekt-testowy/);
  assert.ok(created.plan.stages.length >= 6);
  assert.ok(created.written > 10);
  const list = store.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].progress.total, created.plan.stages.length);
  assert.equal(list[0].progress.done, 0);

  const state = loadState(join(store.projectsDir, created.slug));
  assert.deepEqual(
    Object.keys(state.stages).sort(),
    created.plan.stages.map((stage) => stage.key).sort(),
  );
});

test('drugi projekt o tej samej nazwie dostaje inny slug', () => {
  const { store, answers } = fixture();
  const first = store.create(answers);
  const second = store.create(answers);
  assert.notEqual(first.slug, second.slug);
  assert.equal(store.list().length, 2);
});

test('szczegóły zawierają etapy, bramki i ledger', () => {
  const { store, answers } = fixture();
  const created = store.create(answers);
  const detail = store.detail(created.slug);
  assert.equal(detail.name, ANSWERS.name);
  assert.ok(detail.stages.length >= 6);
  assert.ok(detail.stages[0].gates.length >= 1);
  assert.equal(detail.ledger.ok, true);
  assert.ok(detail.tree.length > 0);
});

test('bramki etapu 0 przechodzą, etap można zamknąć', async () => {
  const { store, answers } = fixture();
  const created = store.create(answers);
  const gate = await store.gate(created.slug, 0);
  assert.equal(gate.summary.failed, 0, JSON.stringify(gate.results.filter((item) => item.status === 'fail')));
  const done = store.done(created.slug, 0, {});
  assert.equal(done.changed, true);
  assert.equal(store.detail(created.slug).status.done, 1);
});

test('zamknięcie bez bramek jest zablokowane', () => {
  const { store, answers } = fixture();
  const created = store.create(answers);
  assert.throws(() => store.done(created.slug, 1, {}), WorkspaceError);
});

test('eksport ZIP zawiera forge.json i .forge/ledger.jsonl', () => {
  const { store, answers } = fixture();
  const created = store.create(answers);
  const { filename, buffer } = store.exportZip(created.slug);
  assert.equal(filename, `${created.slug}.zip`);
  const text = buffer.toString('utf8');
  assert.match(text, /forge\.json/);
  assert.match(text, /\.forge\/ledger\.jsonl/);
  assert.equal(buffer.readUInt32LE(0), 0x04034b50);
});

test('archiwizacja usuwa projekt z listy, ale nie z dysku', () => {
  const { store, answers } = fixture();
  const created = store.create(answers);
  const result = store.archive(created.slug);
  assert.match(result.target, /archive/);
  assert.equal(store.list().length, 0);
});

test('etap manualny wymaga recenzenta', async () => {
  const { store, answers } = fixture();
  const created = store.create(answers);
  const review = created.plan.stages.find((stage) => stage.key === 'review');
  assert.ok(review, 'projekt powinien mieć etap review');
  await store.gate(created.slug, review.id);
  assert.throws(() => store.done(created.slug, review.id, {}), /manualn|recenzent|--reviewer/i);
  const done = store.done(created.slug, review.id, { reviewer: 'Jan Recenzent' });
  assert.equal(done.changed, true);
});

test('nieznany projekt i zły slug dają błąd', () => {
  const { store } = fixture();
  assert.throws(() => store.detail('nie-ma'), WorkspaceError);
  assert.throws(() => store.detail('../evil'), WorkspaceError);
});
