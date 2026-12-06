// Serwer eKreatora: landing, logowanie PIN, panel administratora i API projektów.
// Zero zależności. Domyślnie 127.0.0.1; brak kont i telemetrii.

import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';
import { createAuth } from './lib/auth.mjs';
import { ProjectStore, isValidSlug } from './lib/projects.mjs';
import { validateAnswers, QUESTIONS, PROFILES } from './lib/interview.mjs';
import { simpleAnswers } from './lib/simple.mjs';
import { SKILLS } from './lib/skill-catalog.mjs';
import { auditSkills } from './lib/skills.mjs';
import { WORKSPACE_VERSION, APP_VERSION } from './lib/version.mjs';
import { WorkspaceError } from './lib/workspace.mjs';
import { generateLandingContent, roleCatalog } from './lib/ai.mjs';
import { loadSkillMaster, searchSkills, selectLandingSkills, catalogSummary } from './lib/skill-master.mjs';
import { researchBrief, compareResearch, researchMarkdown } from './lib/research.mjs';
import { validateBrief, evaluateQuality, critiqueContent, qualityMarkdown } from './lib/quality.mjs';
import { validateUploads, uploadMetadata, pickLogo, uploadsMarkdown } from './lib/uploads.mjs';

const WEB_DIR = fileURLToPath(new URL('./web/', import.meta.url));
const COOKIE = 'ekreator_session';
const BODY_LIMIT = 256 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

export const VERSION = APP_VERSION;

export function buildConfig(env = process.env) {
  const pin = String(env.EKREATOR_ADMIN_PIN ?? '').trim();
  if (pin && !/^\d{6,12}$/.test(pin)) {
    throw new Error('EKREATOR_ADMIN_PIN musi mieć 6–12 cyfr.');
  }
  const port = Number(env.PORT ?? 7318);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT musi być liczbą 0–65535.');
  const sessionHours = Number(env.EKREATOR_SESSION_HOURS ?? 12);
  if (!Number.isFinite(sessionHours) || sessionHours <= 0 || sessionHours > 72) {
    throw new Error('EKREATOR_SESSION_HOURS musi być w zakresie 1–72.');
  }
  return {
    host: env.HOST ?? '127.0.0.1',
    port,
    dataDir: resolve(env.EKREATOR_DATA ?? 'data'),
    skillMasterDir: env.SKILL_MASTER_DIR ? resolve(env.SKILL_MASTER_DIR) : null,
    nvidiaApiKey: String(env.NVIDIA_API_KEY ?? '').trim(),
    research: env.EKREATOR_RESEARCH !== 'off',
    pin,
    secureCookie: env.EKREATOR_SECURE_COOKIE === 'true',
    trustProxy: env.EKREATOR_TRUST_PROXY === 'true',
    sessionHours,
    version: VERSION,
  };
}

function securityHeaders(config) {
  const headers = {
    'content-security-policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'cross-origin-opener-policy': 'same-origin',
  };
  if (config.secureCookie) headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  return headers;
}

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...res.securityHeaders,
    ...extraHeaders,
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
}

function sendText(res, status, text, extraHeaders = {}) {
  res.writeHead(status, {
    ...res.securityHeaders,
    ...extraHeaders,
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(text);
}

function sendFile(res, file, status = 200) {
  const body = readFileSync(file);
  res.writeHead(status, {
    ...res.securityHeaders,
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(body);
}

function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, {
    ...res.securityHeaders,
    ...extraHeaders,
    location,
    'cache-control': 'no-store',
  });
  res.end();
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

async function readJson(req, limit = BODY_LIMIT) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new WorkspaceError('Żądanie przekracza limit rozmiaru.');
    chunks.push(chunk);
  }
  if (!chunks.length) throw new WorkspaceError('Brak treści żądania.');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new WorkspaceError('Treść nie jest poprawnym JSON-em.');
  }
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (site && !['same-origin', 'none'].includes(site)) return false;
  if (!origin) return true; // klient non-browser; CSRF i tak wymaga tokenu sesji
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function clientIp(req, config) {
  if (config.trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length) return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'local';
}

function cookieHeader(token, config, maxAgeSeconds) {
  const parts = [
    `${COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (config.secureCookie) parts.push('Secure');
  return parts.join('; ');
}

export function createEkreatorApp({ config = buildConfig(), now = Date.now } = {}) {
  const resolved = { ...config };
  const generatedPin = !resolved.pin;
  if (generatedPin) resolved.pin = String(randomInt(100000, 1000000));

  mkdirSync(resolved.dataDir, { recursive: true });
  const store = new ProjectStore(resolved.dataDir);
  const auth = createAuth({
    pin: resolved.pin,
    ttlMs: resolved.sessionHours * 60 * 60 * 1000,
    now,
  });

  let skillCatalog = null;
  let skillError = null;
  function getSkillCatalog() {
    if (!resolved.skillMasterDir) return null;
    if (skillCatalog || skillError) return skillCatalog;
    try {
      skillCatalog = loadSkillMaster(resolved.skillMasterDir);
    } catch (error) {
      skillError = error.message;
    }
    return skillCatalog;
  }

  const server = createServer(async (req, res) => {
    res.securityHeaders = securityHeaders(resolved);
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const token = parseCookies(req.headers.cookie)[COOKIE] ?? null;
    const session = auth.get(token);

    const api = () => sendJson(res, 401, { error: { code: 'unauthorized', message: 'Zaloguj się ponownie.' } });

    try {
      // ——— publiczne ———
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          app: 'eKreator',
          version: VERSION,
          workspaceVersion: WORKSPACE_VERSION,
          auth: 'pin',
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/session') {
        if (!session) return sendJson(res, 200, { authenticated: false });
        return sendJson(res, 200, { authenticated: true, csrf: session.csrf, expiresAt: session.expiresAt });
      }

      if (req.method === 'POST' && url.pathname === '/api/login') {
        if (!sameOrigin(req)) return sendJson(res, 403, { error: { code: 'csrf', message: 'Niedozwolone źródło żądania.' } });
        const body = await readJson(req);
        const result = auth.login(String(body.pin ?? ''), clientIp(req, resolved));
        if (!result.ok) {
          if (result.reason === 'rate_limited') {
            return sendJson(
              res,
              429,
              { error: { code: 'rate_limited', message: 'Za dużo prób. Odczekaj kilka minut.' } },
              { 'retry-after': String(Math.ceil(result.retryAfterMs / 1000)) },
            );
          }
          return sendJson(res, 401, {
            error: { code: 'invalid_pin', message: 'Niepoprawny PIN.' },
            remaining: result.remaining,
          });
        }
        const maxAge = Math.floor((result.expiresAt - now()) / 1000);
        return sendJson(
          res,
          200,
          { ok: true, csrf: result.csrf, expiresAt: result.expiresAt },
          { 'set-cookie': cookieHeader(result.token, resolved, maxAge) },
        );
      }

      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        return sendFile(res, join(WEB_DIR, 'index.html'));
      }
      if (req.method === 'GET' && url.pathname === '/login') {
        if (session) return redirect(res, '/admin');
        return sendFile(res, join(WEB_DIR, 'login.html'));
      }
      if (req.method === 'GET' && url.pathname === '/robots.txt') {
        return sendText(res, 200, 'User-agent: *\nDisallow: /admin\nDisallow: /api/\n');
      }
      if (req.method === 'GET' && ['/styles.css', '/login.js', '/admin.js', '/favicon.svg'].includes(url.pathname)) {
        return sendFile(res, join(WEB_DIR, url.pathname.slice(1)));
      }

      if (req.method === 'GET' && url.pathname === '/admin') {
        if (!session) return redirect(res, '/login');
        return sendFile(res, join(WEB_DIR, 'admin.html'));
      }

      // ——— API wymagające sesji ———
      if (url.pathname.startsWith('/api/')) {
        if (!session) return api();

        if (req.method === 'POST' && url.pathname === '/api/logout') {
          if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
            return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
          }
          auth.logout(token);
          return sendJson(res, 200, { ok: true }, { 'set-cookie': cookieHeader('', resolved, 0) });
        }

        if (req.method === 'GET' && url.pathname === '/api/questions') {
          return sendJson(res, 200, {
            questions: QUESTIONS.map((question) => ({
              id: question.id,
              section: question.section,
              type: question.type,
              label: question.label,
              help: question.help,
              required: Boolean(question.required),
              options: question.options ?? null,
              min: question.min ?? null,
              max: question.max ?? null,
              minLength: question.minLength ?? null,
              maxLength: question.maxLength ?? null,
              default: question.default ?? (question.type === 'bool' ? false : ''),
            })),
            profiles: Object.values(PROFILES),
          });
        }

        if (req.method === 'GET' && url.pathname === '/api/projects') {
          return sendJson(res, 200, { projects: store.list(), stats: store.stats() });
        }

        if (req.method === 'GET' && url.pathname === '/api/activity') {
          return sendJson(res, 200, { activity: store.activity(20) });
        }

        if (req.method === 'GET' && url.pathname === '/api/skills') {
          return sendJson(res, 200, {
            skills: SKILLS,
            audit: auditSkills(SKILLS),
            external: catalogSummary(getSkillCatalog()),
            externalError: skillError,
          });
        }

        if (req.method === 'GET' && url.pathname === '/api/skills/search') {
          const catalog = getSkillCatalog();
          if (!catalog) {
            return sendJson(res, 200, { results: [], external: catalogSummary(null), externalError: skillError });
          }
          const query = url.searchParams.get('q') ?? '';
          const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 12), 1), 30);
          const results = searchSkills(catalog, query, limit).map((skill) => ({
            id: skill.id,
            name: skill.name,
            description: String(skill.description ?? '').slice(0, 280),
            source: skill.sourceName || skill.source,
            tags: (skill.tags ?? []).slice(0, 8),
          }));
          return sendJson(res, 200, { results, external: catalogSummary(catalog) });
        }

        if (req.method === 'GET' && url.pathname === '/api/ai/status') {
          return sendJson(res, 200, {
            configured: Boolean(resolved.nvidiaApiKey),
            roles: roleCatalog(),
            skills: catalogSummary(getSkillCatalog()),
          });
        }

        if (req.method === 'GET' && url.pathname === '/api/settings') {
          return sendJson(res, 200, {
            app: 'eKreator',
            version: VERSION,
            workspaceVersion: WORKSPACE_VERSION,
            dataDir: resolved.dataDir,
            secureCookie: resolved.secureCookie,
            sessionHours: resolved.sessionHours,
            skills: SKILLS.length,
            ai: { configured: Boolean(resolved.nvidiaApiKey), roles: roleCatalog() },
            skillMaster: catalogSummary(getSkillCatalog()),
          });
        }

        if (req.method === 'POST' && url.pathname === '/api/projects') {
          if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
            return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
          }
          if (!sameOrigin(req)) return sendJson(res, 403, { error: { code: 'origin', message: 'Niedozwolone źródło żądania.' } });
          const body = await readJson(req);
          const validation = validateAnswers(body.answers ?? {});
          if (!validation.ok) {
            return sendJson(res, 422, {
              error: { code: 'invalid_answers', message: 'Popraw odpowiedzi.', errors: validation.errors },
            });
          }
          const created = store.create(validation.answers);
          return sendJson(res, 201, {
            ok: true,
            slug: created.slug,
            name: created.plan.name,
            stages: created.plan.summary.stageCount,
            gates: created.plan.summary.gateCount,
            written: created.written,
          });
        }

        if (req.method === 'POST' && url.pathname === '/api/projects/quality') {
          if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
            return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
          }
          if (!sameOrigin(req)) return sendJson(res, 403, { error: { code: 'origin', message: 'Niedozwolone źródło żądania.' } });
          if (!resolved.nvidiaApiKey) {
            return sendJson(res, 503, { error: { code: 'ai_required', message: 'Tryb jakości wymaga NVIDIA_API_KEY.' } });
          }
          if (!resolved.research) {
            return sendJson(res, 503, { error: { code: 'research_disabled', message: 'Research jest wyłączony (EKREATOR_RESEARCH=off).' } });
          }
          const catalog = getSkillCatalog();
          if (!catalog) {
            return sendJson(res, 503, {
              error: { code: 'skills_required', message: 'Tryb jakości wymaga SKILL_MASTER_DIR z indeksem skilli.' },
            });
          }

          const body = await readJson(req, 12 * 1024 * 1024);
          const brief = {
            name: String(body.name ?? '').trim(),
            problem: String(body.problem ?? '').trim(),
            audience: String(body.audience ?? '').trim(),
            offer: String(body.offer ?? '').trim(),
            differences: String(body.differences ?? '').trim(),
            tone: String(body.tone ?? '').trim(),
            contact: String(body.contact ?? '').trim(),
          };
          const briefCheck = validateBrief(brief);
          if (!briefCheck.ok) {
            return sendJson(res, 422, { error: { code: 'invalid_brief', message: 'Uzupełnij brief.', errors: briefCheck.errors } });
          }
          const uploadCheck = validateUploads(body.files ?? []);
          if (!uploadCheck.ok) {
            return sendJson(res, 422, { error: { code: 'invalid_files', message: 'Popraw pliki.', errors: uploadCheck.errors } });
          }
          const uploads = uploadMetadata(uploadCheck.files);
          const logo = pickLogo(uploads);

          const skills = selectLandingSkills(catalog, `${brief.name}. ${brief.problem} ${brief.offer}`, 3);
          if (skills.length < 2) {
            return sendJson(res, 503, { error: { code: 'skills_required', message: 'Nie udało się wybrać skilli do zadania.' } });
          }

          const research = await researchBrief(brief);
          if (research.results.length < 3) {
            return sendJson(res, 502, {
              error: { code: 'research_insufficient', message: 'Research zwrócił mniej niż 3 publiczne strony. Spróbuj ponownie później.' },
              research: { queries: research.queries, results: research.results },
            });
          }

          const compared = await compareResearch({ brief, research, apiKey: resolved.nvidiaApiKey });
          if (!compared.ok) {
            return sendJson(res, 502, { error: { code: 'comparison_failed', message: `Porównanie nie powstało (${compared.reason}).` } });
          }

          const draft = await generateLandingContent({
            name: brief.name,
            problem: brief.problem,
            kind: 'strona',
            brief,
            skills,
            comparison: compared.comparison,
            apiKey: resolved.nvidiaApiKey,
          });
          if (!draft.ok) {
            return sendJson(res, 502, { error: { code: 'draft_failed', message: `Draft nie powstał (${draft.reason}).` } });
          }

          const critique = await critiqueContent({
            content: draft.content,
            brief,
            comparison: compared.comparison,
            apiKey: resolved.nvidiaApiKey,
          });

          let content = draft.content;
          let revised = false;
          if (critique.ok && (critique.score < 85 || critique.issues.length)) {
            const rewrite = await generateLandingContent({
              name: brief.name,
              problem: brief.problem,
              kind: 'strona',
              brief,
              skills,
              comparison: compared.comparison,
              feedback: critique.issues.join('\n'),
              apiKey: resolved.nvidiaApiKey,
            });
            if (rewrite.ok) {
              content = rewrite.content;
              revised = true;
            }
          }

          const quality = evaluateQuality({ content, brief, research, comparison: compared.comparison, skills });
          const answers = simpleAnswers({ ...brief, kind: 'strona', content, uploads, logo });
          const created = store.create(answers.answers);
          store.addUploads(created.slug, uploadCheck.files);
          const ai = {
            used: true,
            role: draft.role,
            model: draft.model,
            latencyMs: draft.latencyMs,
            critique: critique.ok ? { score: critique.score, issues: critique.issues } : { score: null, issues: [] },
            revised,
            skills: skills.map((skill) => ({ id: skill.id, name: skill.name, source: skill.source })),
          };

          store.writeDocs(created.slug, {
            'docs/RESEARCH.md': researchMarkdown(research, compared.comparison),
            'docs/QUALITY.md': qualityMarkdown(quality, brief),
            'docs/UPLOADS.md': uploadsMarkdown(uploads),
          });
          store.setQuality(created.slug, {
            ...quality,
            approved: false,
            reviewer: null,
            approvedAt: null,
            research: {
              provider: research.provider,
              queries: research.queries,
              fetchedAt: research.fetchedAt,
              results: research.results.map((result) => ({ title: result.title, url: result.url, snippet: result.snippet })),
            },
            comparison: compared.comparison,
            skills: ai.skills,
            ai,
          });

          const gate = await store.gate(created.slug, 0);
          if (gate.summary.ok) store.done(created.slug, 0, { note: 'start z trybu jakości' });

          return sendJson(res, 201, {
            ok: true,
            slug: created.slug,
            name: created.plan.name,
            profile: created.plan.profile,
            written: created.written,
            gate: gate.summary,
            quality,
            research: { provider: research.provider, queries: research.queries, results: research.results.map((result) => ({ title: result.title, url: result.url, snippet: result.snippet })) },
            comparison: compared.comparison,
            skills: ai.skills,
            ai,
            uploads,
          });
        }

        if (req.method === 'POST' && url.pathname === '/api/projects/simple') {
          if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
            return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
          }
          if (!sameOrigin(req)) return sendJson(res, 403, { error: { code: 'origin', message: 'Niedozwolone źródło żądania.' } });
          const body = await readJson(req);
          let content = null;
          let ai = { used: false, reason: 'not_requested' };

          if (body.useAi) {
            if (body.kind !== 'strona') {
              ai = { used: false, reason: 'not_landing' };
            } else if (!resolved.nvidiaApiKey) {
              ai = { used: false, reason: 'no_key' };
            } else {
              const catalog = getSkillCatalog();
              const selected = selectLandingSkills(catalog, `${body.name}. ${body.problem}`, 3);
              const generated = await generateLandingContent({
                name: body.name,
                problem: body.problem,
                kind: body.kind,
                apiKey: resolved.nvidiaApiKey,
                skills: selected,
              });
              if (generated.ok) {
                content = generated.content;
                ai = {
                  used: true,
                  role: generated.role,
                  model: generated.model,
                  route: generated.route,
                  latencyMs: generated.latencyMs,
                  skills: generated.skills ?? [],
                };
              } else {
                ai = { used: false, reason: generated.reason };
              }
            }
          }

          const validation = simpleAnswers({ ...body, content });
          if (!validation.ok) {
            return sendJson(res, 422, {
              error: { code: 'invalid_answers', message: 'Popraw nazwę i opis projektu.', errors: validation.errors },
            });
          }
          const created = store.create(validation.answers);
          const gate = await store.gate(created.slug, 0);
          if (gate.summary.ok) store.done(created.slug, 0, { note: 'start z prostego briefu' });
          return sendJson(res, 201, {
            ok: true,
            slug: created.slug,
            name: created.plan.name,
            kind: validation.kind,
            profile: validation.profile,
            stages: created.plan.summary.stageCount,
            gates: created.plan.summary.gateCount,
            written: created.written,
            gate: gate.summary,
            ai,
          });
        }

        const match = url.pathname.match(/^\/api\/projects\/([a-z0-9-]+)(?:\/(gate|done|export|archive|verify|approve))?$/);
        if (match) {
          const slug = match[1];
          const action = match[2] ?? null;
          if (!isValidSlug(slug)) return sendJson(res, 400, { error: { code: 'bad_slug', message: 'Niepoprawny projekt.' } });

          if (req.method === 'GET' && !action) {
            return sendJson(res, 200, { project: store.detail(slug) });
          }
          if (req.method === 'GET' && action === 'export') {
            const { filename, buffer } = store.exportZip(slug);
            res.writeHead(200, {
              ...res.securityHeaders,
              'content-type': 'application/zip',
              'content-length': buffer.length,
              'content-disposition': `attachment; filename="${filename}"`,
              'cache-control': 'no-store',
            });
            return res.end(buffer);
          }
          if (req.method === 'POST' && action === 'gate') {
            if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
              return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
            }
            const body = await readJson(req);
            const result = await store.gate(slug, body.stage === 'all' ? 'all' : Number(body.stage));
            return sendJson(res, 200, {
              ok: result.summary.ok,
              summary: result.summary,
              evidencePath: result.evidencePath,
              results: result.results.map(({ stdout, stderr, ...rest }) => rest),
            });
          }
          if (req.method === 'POST' && action === 'done') {
            if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
              return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
            }
            const body = await readJson(req);
            const result = store.done(slug, Number(body.stage), {
              reviewer: String(body.reviewer ?? '').trim(),
              note: String(body.note ?? '').trim(),
            });
            return sendJson(res, 200, { ok: true, changed: result.changed, next: result.next ?? null, message: result.message ?? null });
          }
          if (req.method === 'POST' && action === 'archive') {
            if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
              return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
            }
            const result = store.archive(slug);
            return sendJson(res, 200, { ok: true, archived: result.target });
          }
          if (req.method === 'POST' && action === 'verify') {
            if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
              return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
            }
            const state = store.verifyLedger(slug);
            return sendJson(res, 200, state);
          }
          if (req.method === 'POST' && action === 'approve') {
            if (!auth.csrfValid(token, req.headers['x-csrf-token'])) {
              return sendJson(res, 403, { error: { code: 'csrf', message: 'Brak lub niepoprawny token CSRF.' } });
            }
            const body = await readJson(req);
            const reviewer = String(body.reviewer ?? '').trim();
            if (reviewer.length < 3) {
              return sendJson(res, 422, { error: { code: 'reviewer_required', message: 'Podaj imię i nazwisko recenzenta.' } });
            }
            const quality = store.approveQuality(slug, reviewer);
            return sendJson(res, 200, { ok: true, quality });
          }
          return sendJson(res, 404, { error: { code: 'not_found', message: 'Nie ma takiej operacji.' } });
        }

        return sendJson(res, 404, { error: { code: 'not_found', message: 'Nie ma takiego endpointu.' } });
      }

      // ——— tylko jawne pliki statyczne (bez /admin.html i /login.html) ———
      return sendText(res, 404, 'Nie znaleziono.');
    } catch (error) {
      const status = error instanceof WorkspaceError || error instanceof UnsafePathError ? 400 : 500;
      if (status === 500) console.error(`[eKreator] ${req.method} ${url.pathname}:`, error.message);
      if (!res.headersSent) {
        sendJson(res, status, {
          error: {
            code: status === 500 ? 'internal_error' : 'bad_request',
            message: status === 500 ? 'Błąd wewnętrzny serwera.' : error.message,
          },
        });
      }
    }
  });

  return { server, store, auth, config: resolved, generatedPin };
}

export function startServer({ config = buildConfig(), silent = false } = {}) {
  const app = createEkreatorApp({ config });
  return new Promise((resolvePromise, reject) => {
    app.server.once('error', reject);
    app.server.listen(app.config.port, app.config.host, () => {
      const address = app.server.address();
      const url = `http://${app.config.host}:${address.port}`;
      if (!silent) {
        console.log(`eKreator ${VERSION}: ${url}`);
        console.log(`Dane: ${app.config.dataDir}`);
        if (app.generatedPin) {
          console.log(`PIN administratora (tymczasowy): ${app.config.pin}`);
          console.log('Ustaw EKREATOR_ADMIN_PIN, żeby PIN był stały po restarcie.');
        } else {
          console.log('PIN administratora: ustawiony przez EKREATOR_ADMIN_PIN.');
        }
      }
      resolvePromise({ ...app, url });
    });
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  startServer().catch((error) => {
    console.error(`eKreator nie wystartował: ${error.message}`);
    process.exitCode = 1;
  });
}
