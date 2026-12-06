import test from 'node:test';
import assert from 'node:assert/strict';
import { simpleAnswers } from '../lib/simple.mjs';
import { buildPlan, checkPlan } from '../lib/planner.mjs';

const BASE = {
  name: 'Prosty Projekt',
  problem: 'Prowadzi liste zlecen bez arkusza i bez chmury',
};

test('trzy rodzaje mapują się na właściwe profile', () => {
  assert.equal(simpleAnswers({ ...BASE, kind: 'strona' }).profile, 'static-web');
  assert.equal(simpleAnswers({ ...BASE, kind: 'usluga' }).profile, 'node-service');
  assert.equal(simpleAnswers({ ...BASE, kind: 'pwa' }).profile, 'pwa-react');
});

test('prosty brief wyłącza pieniądze, dokumenty i przegląd manualny', () => {
  const result = simpleAnswers({ ...BASE, kind: 'usluga' });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.answers.money, false);
  assert.deepEqual(result.answers.documents, ['none']);
  assert.equal(result.answers.review, false);
  assert.equal(result.answers.stageCap, 8);
});

test('prosty brief waliduje nazwę, opis i rodzaj', () => {
  const short = simpleAnswers({ name: 'x', problem: 'krótko', kind: 'usluga' });
  assert.equal(short.ok, false);
  assert.ok(short.errors.some((error) => error.field === 'name'));
  assert.ok(short.errors.some((error) => error.field === 'problem'));

  const badKind = simpleAnswers({ ...BASE, kind: 'nie-ma' });
  assert.equal(badKind.ok, false);
  assert.ok(badKind.errors.some((error) => error.field === 'kind'));
});

test('plan z prostego briefu jest spójny dla trzech rodzajów', () => {
  for (const kind of ['strona', 'usluga', 'pwa']) {
    const result = simpleAnswers({ ...BASE, kind });
    const plan = buildPlan(result.answers);
    assert.equal(checkPlan(plan).ok, true, `${kind}: ${checkPlan(plan).problems.join('; ')}`);
    assert.ok(plan.stages.length >= 4);
    assert.ok(plan.stages.length <= 5);
  }
});
