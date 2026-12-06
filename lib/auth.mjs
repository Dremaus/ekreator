// Sesje administratora: PIN z env, token w pamięci, CSRF per sesja.
// Brak kont i bazy użytkowników — jeden operator, jak w założeniach eKreatora.

import { randomBytes, timingSafeEqual } from 'node:crypto';

const DEFAULTS = {
  ttlMs: 12 * 60 * 60 * 1000,
  maxAttempts: 5,
  windowMs: 10 * 60 * 1000,
};

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createAuth({ pin, ttlMs = DEFAULTS.ttlMs, maxAttempts = DEFAULTS.maxAttempts, windowMs = DEFAULTS.windowMs, now = () => Date.now() }) {
  if (typeof pin !== 'string' || !/^\d{6,12}$/.test(pin)) {
    throw new Error('PIN administratora musi mieć 6–12 cyfr.');
  }

  const sessions = new Map();
  const attempts = new Map();

  function purgeExpired() {
    const time = now();
    for (const [token, session] of sessions) {
      if (session.expiresAt <= time) sessions.delete(token);
    }
  }

  function getSession(token) {
    if (!token) return null;
    const session = sessions.get(token);
    if (!session) return null;
    if (session.expiresAt <= now()) {
      sessions.delete(token);
      return null;
    }
    return session;
  }

  function stateFor(ip) {
    const state = attempts.get(ip);
    if (!state) return { count: 0, first: now() };
    if (now() - state.first > windowMs) return { count: 0, first: now() };
    return state;
  }

  return {
    login(candidate, ip = 'local') {
      const state = stateFor(ip);
      if (state.count >= maxAttempts) {
        return {
          ok: false,
          reason: 'rate_limited',
          retryAfterMs: Math.max(0, windowMs - (now() - state.first)),
        };
      }
      if (!safeEqual(candidate ?? '', pin)) {
        state.count += 1;
        attempts.set(ip, state);
        return {
          ok: false,
          reason: 'invalid_pin',
          remaining: Math.max(0, maxAttempts - state.count),
        };
      }
      attempts.delete(ip);
      purgeExpired();
      const token = randomBytes(32).toString('base64url');
      const csrf = randomBytes(24).toString('base64url');
      const expiresAt = now() + ttlMs;
      sessions.set(token, { csrf, expiresAt, createdAt: now() });
      return { ok: true, token, csrf, expiresAt };
    },
    get: getSession,
    csrfValid(token, csrf) {
      const session = getSession(token);
      return Boolean(session && csrf && safeEqual(session.csrf, csrf));
    },
    logout(token) {
      if (token) sessions.delete(token);
    },
    purgeExpired,
    _sessions: sessions,
    _attempts: attempts,
  };
}
