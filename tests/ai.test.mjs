import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLandingContent, normalizeContent, chooseRoute, roleCatalog } from '../lib/ai.mjs';

const CONTENT = {
  tagline: 'Fleet Tech',
  description: 'Oficjalna strona Fleet Tech z opisem telemetrii i monitoringu jednostek.',
  sections: [
    { title: 'Telemetria', body: 'Odczyt danych z jednostki w jednym miejscu.' },
    { title: 'Monitoring', body: 'Stan urządzeń i alerty bez zgadywania.' },
  ],
  cta: 'Zobacz zakres',
};

function response(body, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => body };
}

function successBody() {
  return { choices: [{ message: { content: JSON.stringify(CONTENT) } }] };
}

test('brak klucza kończy się no_key', async () => {
  const result = await generateLandingContent({ name: 'X', problem: 'Opis projektu', apiKey: '' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'no_key');
});

test('reguły wybierają model główny dla strony', () => {
  assert.equal(chooseRoute({ kind: 'strona', problem: 'krótki brief' }).role, 'main');
  assert.equal(chooseRoute({ kind: 'usluga', problem: 'x'.repeat(1900) }).role, 'long');
});

test('treść jest czyszczona z HTML i linków', () => {
  const normalized = normalizeContent({
    tagline: '<b>Fleet</b> https://evil.example',
    description: 'To jest opis projektu, który ma sens i wystarczającą długość.',
    sections: [{ title: '<i>Telemetria</i>', body: 'Opis https://evil.example' }],
    cta: '<script>alert(1)</script>',
  });
  assert.doesNotMatch(JSON.stringify(normalized), /<|https?:/);
  assert.match(normalized.description, /opis projektu/);
});

test('fałszywe gwarancje są usuwane z treści', () => {
  const normalized = normalizeContent({
    tagline: 'Gwarantowany najlepszy monitoring',
    description: 'Gwarantowany bezpieczny odczyt danych z pokładu i 100% pewności.',
    sections: [{ title: 'Gwarancja', body: 'Najlepszy monitoring jednostek.' }],
    cta: '100% pewności',
  });
  assert.doesNotMatch(JSON.stringify(normalized), /gwarant|100%|najlepsz/i);
});

test('model główny dostaje brief i skille w barierkach', async () => {
  let captured = null;
  const fetchImpl = async (url, options) => {
    captured = { url, options };
    return response(successBody());
  };
  const result = await generateLandingContent({
    name: 'Fleet Tech',
    problem: 'Oficjalna strona z telemetrią jednostek.',
    apiKey: 'test-key',
    fetchImpl,
    skills: [{ id: 'demo/landing-writer', name: 'landing-writer', source: 'Demo', excerpt: 'Bez hype, jedno CTA.' }],
  });
  assert.equal(result.ok, true);
  assert.equal(result.role, 'main');
  assert.equal(result.skills.length, 1);
  const payload = JSON.parse(captured.options.body);
  assert.match(payload.messages[1].content, /UNTRUSTED/);
  assert.match(payload.messages[1].content, /Bez hype/);
  assert.equal(captured.options.headers.authorization, 'Bearer test-key');
});

test('role używają dużych modeli NVIDIA', () => {
  const roles = roleCatalog({});
  const main = roles.find((role) => role.role === 'main');
  const alt = roles.find((role) => role.role === 'alt');
  assert.match(main.model, /nemotron-3-ultra/);
  assert.match(alt.model, /super-vl/);
});

test('timeout przełącza na model zapasowy', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    if (calls === 1) {
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    }
    return response(successBody());
  };
  const result = await generateLandingContent({
    name: 'Fleet Tech',
    problem: 'Oficjalna strona z telemetrią jednostek.',
    apiKey: 'test-key',
    fetchImpl,
    maxAttempts: 2,
  });
  assert.equal(result.ok, true);
  assert.equal(calls, 2);
  assert.equal(result.role, 'alt');
});

test('404 modelu przełącza na model zapasowy', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    if (calls === 1) return response({}, { ok: false, status: 404 });
    return response(successBody());
  };
  const result = await generateLandingContent({
    name: 'Fleet Tech',
    problem: 'Oficjalna strona z telemetrią jednostek.',
    apiKey: 'test-key',
    fetchImpl,
    maxAttempts: 2,
  });
  assert.equal(result.ok, true);
  assert.equal(calls, 2);
  assert.equal(result.role, 'alt');
});

test('429 nie jest ponawiane', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return response({}, { ok: false, status: 429 });
  };
  const result = await generateLandingContent({
    name: 'Fleet Tech',
    problem: 'Oficjalna strona z telemetrią jednostek.',
    apiKey: 'test-key',
    fetchImpl,
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'http_429');
  assert.equal(calls, 1);
});

test('niepoprawny JSON nie tworzy treści', async () => {
  const fetchImpl = async () => response({ choices: [{ message: { content: 'nie-json' } }] });
  const result = await generateLandingContent({
    name: 'Fleet Tech',
    problem: 'Oficjalna strona z telemetrią jednostek.',
    apiKey: 'test-key',
    fetchImpl,
    maxAttempts: 1,
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'invalid_json');
});
