import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../lib/auth.mjs';

test('poprawny PIN tworzy sesję i CSRF', () => {
  const auth = createAuth({ pin: '123456' });
  const result = auth.login('123456', 'ip-1');
  assert.equal(result.ok, true);
  assert.ok(result.token.length > 20);
  assert.ok(result.csrf.length > 20);
  assert.ok(auth.get(result.token));
  assert.equal(auth.csrfValid(result.token, result.csrf), true);
  assert.equal(auth.csrfValid(result.token, 'zły'), false);
});

test('zły PIN nie tworzy sesji i liczy pozostałe próby', () => {
  const auth = createAuth({ pin: '123456' });
  const result = auth.login('000000', 'ip-1');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'invalid_pin');
  assert.equal(result.remaining, 4);
});

test('pięć błędów blokuje logowanie na okno czasowe', () => {
  let clock = 1_000_000;
  const auth = createAuth({ pin: '123456', maxAttempts: 5, windowMs: 60_000, now: () => clock });
  for (let index = 0; index < 5; index += 1) auth.login('000000', 'ip-1');
  const blocked = auth.login('123456', 'ip-1');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'rate_limited');
  clock += 61_000;
  const allowed = auth.login('123456', 'ip-1');
  assert.equal(allowed.ok, true);
});

test('sesja wygasa po TTL', () => {
  let clock = 5_000_000;
  const auth = createAuth({ pin: '123456', ttlMs: 1000, now: () => clock });
  const result = auth.login('123456');
  assert.ok(auth.get(result.token));
  clock += 1001;
  assert.equal(auth.get(result.token), null);
});

test('wylogowanie unieważnia token', () => {
  const auth = createAuth({ pin: '123456' });
  const result = auth.login('123456');
  auth.logout(result.token);
  assert.equal(auth.get(result.token), null);
});

test('PIN musi mieć 6–12 cyfr', () => {
  assert.throws(() => createAuth({ pin: '123' }));
  assert.throws(() => createAuth({ pin: 'abcdef' }));
});
