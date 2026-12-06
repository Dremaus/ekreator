import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildConfig, createEkreatorApp } from '../server.mjs';

const ANSWERS = {
  name: 'Serwerowy Projekt',
  problem: 'Prowadzi liste zlecen bez arkusza i bez chmury',
  profile: 'node-service',
  money: true,
  storage: 'json-file',
  documents: ['csv'],
  deploy: 'local',
  stageCap: 8,
};

async function start(t) {
  const dataDir = mkdtempSync(join(tmpdir(), 'ekreator-srv-'));
  const config = buildConfig({ EKREATOR_ADMIN_PIN: '123456', EKREATOR_DATA: dataDir, PORT: '0' });
  const app = createEkreatorApp({ config });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => app.server.close(resolve)));
  return { base: `http://127.0.0.1:${app.server.address().port}`, app, dataDir };
}

async function login(base, pin = '123456') {
  const response = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  const data = await response.json();
  const setCookie = response.headers.getSetCookie?.()[0] ?? response.headers.get('set-cookie') ?? '';
  return { response, data, cookie: setCookie.split(';')[0] };
}

function headers(cookie, csrf, json = false) {
  const result = { cookie };
  if (csrf) result['x-csrf-token'] = csrf;
  if (json) result['content-type'] = 'application/json';
  return result;
}

test('health jest publiczny i nie ujawnia danych', async (t) => {
  const { base } = await start(t);
  const response = await fetch(`${base}/api/health`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.app, 'eKreator');
  assert.equal(JSON.stringify(body).includes('projects'), false);
});

test('landing i login mają CSP bez unsafe-inline', async (t) => {
  const { base } = await start(t);
  const landing = await fetch(`${base}/`);
  assert.equal(landing.status, 200);
  assert.match(landing.headers.get('content-security-policy'), /default-src 'self'/);
  assert.doesNotMatch(landing.headers.get('content-security-policy'), /unsafe-inline|unsafe-eval/);
  const html = await landing.text();
  assert.match(html, /<html lang="pl">/);
  assert.doesNotMatch(html, /<script(?![^>]*src=)[^>]*>/i);
  assert.doesNotMatch(html, /onclick=/i);

  const loginPage = await fetch(`${base}/login`);
  assert.equal(loginPage.status, 200);
  assert.match(await loginPage.text(), /PIN administratora/);
});

test('panel bez sesji przekierowuje, API zwraca 401', async (t) => {
  const { base } = await start(t);
  const admin = await fetch(`${base}/admin`, { redirect: 'manual' });
  assert.equal(admin.status, 302);
  assert.equal(admin.headers.get('location'), '/login');
  const api = await fetch(`${base}/api/projects`);
  assert.equal(api.status, 401);
  const direct = await fetch(`${base}/admin.html`);
  assert.equal(direct.status, 404);
  const asset = await fetch(`${base}/styles.css`);
  assert.equal(asset.status, 200);
});

test('zły PIN jest odrzucany, dobry tworzy cookie HttpOnly', async (t) => {
  const { base } = await start(t);
  const bad = await login(base, '000000');
  assert.equal(bad.response.status, 401);
  assert.equal(bad.data.error.code, 'invalid_pin');

  const good = await login(base);
  assert.equal(good.response.status, 200);
  assert.ok(good.cookie.startsWith('ekreator_session='));
  assert.match(good.cookie, /ekreator_session=/);
  const rawCookie = good.response.headers.getSetCookie?.()[0] ?? '';
  assert.match(rawCookie, /HttpOnly/);
  assert.match(rawCookie, /SameSite=Strict/);

  const session = await fetch(`${base}/api/session`, { headers: { cookie: good.cookie } });
  const body = await session.json();
  assert.equal(body.authenticated, true);
  assert.ok(body.csrf);
});

test('mutacja bez CSRF jest odrzucana', async (t) => {
  const { base } = await start(t);
  const { cookie } = await login(base);
  const response = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: headers(cookie, null, true),
    body: JSON.stringify({ answers: ANSWERS }),
  });
  assert.equal(response.status, 403);
});

test('pełny przepływ: utwórz, odczytaj, bramki, ZIP, wyloguj', async (t) => {
  const { base } = await start(t);
  const { cookie, data } = await login(base);
  const csrf = data.csrf;

  const created = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: headers(cookie, csrf, true),
    body: JSON.stringify({ answers: ANSWERS }),
  });
  assert.equal(created.status, 201);
  const project = await created.json();
  assert.ok(project.slug);
  assert.ok(project.stages >= 6);

  const detail = await fetch(`${base}/api/projects/${project.slug}`, { headers: { cookie } });
  assert.equal(detail.status, 200);
  const detailBody = await detail.json();
  assert.equal(detailBody.project.name, ANSWERS.name);
  assert.ok(detailBody.project.stages.length >= 6);

  const gate = await fetch(`${base}/api/projects/${project.slug}/gate`, {
    method: 'POST',
    headers: headers(cookie, csrf, true),
    body: JSON.stringify({ stage: 0 }),
  });
  assert.equal(gate.status, 200);
  const gateBody = await gate.json();
  assert.equal(gateBody.summary.failed, 0, JSON.stringify(gateBody.results));
  assert.ok(gateBody.evidencePath);

  const zip = await fetch(`${base}/api/projects/${project.slug}/export`, { headers: { cookie } });
  assert.equal(zip.status, 200);
  assert.equal(zip.headers.get('content-type'), 'application/zip');
  const buffer = Buffer.from(await zip.arrayBuffer());
  assert.equal(buffer.readUInt32LE(0), 0x04034b50);
  assert.match(buffer.toString('utf8'), /forge\.json/);

  const logout = await fetch(`${base}/api/logout`, {
    method: 'POST',
    headers: headers(cookie, csrf),
  });
  assert.equal(logout.status, 200);
  const after = await fetch(`${base}/api/projects`, { headers: { cookie } });
  assert.equal(after.status, 401);
});

test('admin z sesją dostaje panel, a ustawienia nie są publiczne', async (t) => {
  const { base } = await start(t);
  const { cookie } = await login(base);
  const admin = await fetch(`${base}/admin`, { headers: { cookie } });
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Panel administratora/);
  const settings = await fetch(`${base}/api/settings`, { headers: { cookie } });
  assert.equal(settings.status, 200);
  assert.equal((await settings.json()).app, 'eKreator');
  const anonymous = await fetch(`${base}/api/settings`);
  assert.equal(anonymous.status, 401);
});

test('prosty brief: 3 pola tworzą projekt i zielone bramki', async (t) => {
  const { base } = await start(t);
  const { cookie, data } = await login(base);
  const response = await fetch(`${base}/api/projects/simple`, {
    method: 'POST',
    headers: headers(cookie, data.csrf, true),
    body: JSON.stringify({
      name: 'Prosty Demo',
      problem: 'Prowadzi liste zlecen bez arkusza i bez chmury',
      kind: 'strona',
    }),
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.profile, 'static-web');
  assert.equal(body.gate.failed, 0);
  assert.ok(body.written > 10);

  const detail = await fetch(`${base}/api/projects/${body.slug}`, { headers: { cookie } });
  const project = (await detail.json()).project;
  assert.equal(project.profile, 'static-web');
  assert.equal(project.status.done, 1);
  assert.ok(project.stages.length >= 4);
});

test('AI bez klucza nie blokuje projektu', async (t) => {
  const { base } = await start(t);
  const { cookie, data } = await login(base);
  const response = await fetch(`${base}/api/projects/simple`, {
    method: 'POST',
    headers: headers(cookie, data.csrf, true),
    body: JSON.stringify({
      name: 'AI Fallback',
      problem: 'Prosta strona firmowa bez klucza AI.',
      kind: 'strona',
      useAi: true,
    }),
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.ai.used, false);
  assert.equal(body.ai.reason, 'no_key');

  const status = await fetch(`${base}/api/ai/status`, { headers: { cookie } });
  const statusBody = await status.json();
  assert.equal(statusBody.configured, false);
  assert.ok(statusBody.roles.length >= 4);
});

test('tryb jakości wymaga klucza AI i nie tworzy projektu bez niego', async (t) => {
  const { base } = await start(t);
  const { cookie, data } = await login(base);
  const response = await fetch(`${base}/api/projects/quality`, {
    method: 'POST',
    headers: headers(cookie, data.csrf, true),
    body: JSON.stringify({
      name: 'Quality Demo',
      problem: 'Oficjalna strona z telemetrią i monitoringiem jednostek.',
      audience: 'właściciele jachtów',
      offer: 'telemetria i monitoring',
      differences: 'bezpieczny odczyt z pokładu',
      tone: 'rzeczowy',
      contact: 'https://github.com/Dremaus',
    }),
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'ai_required');
});

test('pięć błędnych PIN-ów blokuje kolejne próby (429)', async (t) => {
  const { base } = await start(t);
  for (let index = 0; index < 5; index += 1) await login(base, '000000');
  const blocked = await login(base, '123456');
  assert.equal(blocked.response.status, 429);
  assert.ok(blocked.response.headers.get('retry-after'));
});
