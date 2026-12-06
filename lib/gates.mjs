// Runner bramek. Dowód = kod wyjścia + stdout/stderr + czas + powtarzalność.
// Bramka opcjonalna nie uruchamia się bez --include-optional, żeby `npm install`
// nie był ukrytym warunkiem zielonego wyniku.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { appendEvent } from './ledger.mjs';

const MAX_OUTPUT = 40_000;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.forge', '__pycache__', '.venv', 'venv']);

function clip(text) {
  if (text.length <= MAX_OUTPUT) return text;
  return `${text.slice(0, MAX_OUTPUT)}\n…[obcięto ${text.length - MAX_OUTPUT} znaków]`;
}

function killTree(child) {
  if (!child || child.killed) return;
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try {
    child.kill('SIGKILL');
  } catch {
    // proces mógł już zniknąć
  }
}

export function runCommand(command, options = {}) {
  const { cwd, timeoutMs = 120_000, env = {} } = options;
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', CI: '1', ...env },
    });

    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code: null,
        signal: null,
        stdout: clip(stdout),
        stderr: clip(`${stderr}\n${error.message}`),
        durationMs: Date.now() - started,
        timedOut,
        command,
      });
    });
    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code,
        signal,
        stdout: clip(stdout),
        stderr: clip(stderr),
        durationMs: Date.now() - started,
        timedOut,
        command,
      });
    });
  });
}

function walk(dir, extensions, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, extensions, acc);
    else if (extensions.has(extname(entry.name))) acc.push(full);
  }
  return acc;
}

const JS_EXT = new Set(['.mjs', '.js', '.cjs']);
const PY_EXT = new Set(['.py']);
const FLOAT_PATTERN = /\b(?:parseFloat|float)\s*\(/;

async function runGate(root, gate, options) {
  const base = {
    gateId: gate.id,
    label: gate.label,
    stage: gate.stage,
    kind: gate.kind,
    required: !gate.optional,
    command: gate.cmd ?? null,
  };

  if (gate.kind === 'manual') {
    return { ...base, status: 'manual', ok: false, reason: 'Wymaga decyzji człowieka (nazwisko + data).' };
  }
  if (gate.optional && !options.includeOptional) {
    return { ...base, status: 'skipped', ok: null, reason: 'Bramka opcjonalna; użyj --include-optional.' };
  }

  if (gate.kind === 'cmd') {
    if (options.dryRun) {
      return { ...base, status: 'planned', ok: null, command: gate.cmd };
    }
    const result = await runCommand(gate.cmd, { cwd: root, timeoutMs: gate.timeoutMs ?? 120_000 });
    const ok = !result.timedOut && result.code === 0;
    return {
      ...base,
      status: ok ? 'pass' : 'fail',
      ok,
      exitCode: result.code,
      signal: result.signal,
      timedOut: result.timedOut,
      durationMs: result.durationMs,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  }

  if (gate.kind === 'files') {
    const missing = gate.files.filter((file) => !existsSync(join(root, file)));
    return {
      ...base,
      status: missing.length ? 'fail' : 'pass',
      ok: missing.length === 0,
      missing,
      stdout: missing.length ? `Brakuje: ${missing.join(', ')}` : `OK: ${gate.files.length} plików`,
    };
  }

  if (gate.kind === 'json') {
    const broken = [];
    for (const file of gate.files) {
      const full = join(root, file);
      if (!existsSync(full)) {
        broken.push(`${file}: brak`);
        continue;
      }
      try {
        JSON.parse(readFileSync(full, 'utf8'));
      } catch (error) {
        broken.push(`${file}: ${error.message}`);
      }
    }
    return {
      ...base,
      status: broken.length ? 'fail' : 'pass',
      ok: broken.length === 0,
      stdout: broken.length ? broken.join('\n') : `OK: ${gate.files.length} plików JSON`,
    };
  }

  if (gate.kind === 'syntax') {
    if (options.dryRun) return { ...base, status: 'planned', ok: null, command: 'node --check / python compileall' };
    const profile = options.profile;
    if (profile === 'python-desktop') {
      const result = await runCommand('python -m compileall -q app', { cwd: root, timeoutMs: 60_000 });
      return {
        ...base,
        command: 'python -m compileall -q app',
        status: result.code === 0 ? 'pass' : 'fail',
        ok: result.code === 0,
        exitCode: result.code,
        durationMs: result.durationMs,
        stdout: result.stdout,
        stderr: result.stderr,
      };
    }
    const files = walk(join(root, 'src'), JS_EXT);
    if (!files.length) {
      return { ...base, status: 'fail', ok: false, stdout: 'Brak plików .mjs/.js w src/.', files: [] };
    }
    const failures = [];
    let durationMs = 0;
    for (const file of files) {
      const result = await runCommand(`node --check "${file}"`, { cwd: root, timeoutMs: 30_000 });
      durationMs += result.durationMs;
      if (result.code !== 0) failures.push(`${relative(root, file)}: ${result.stderr || result.stdout}`);
    }
    return {
      ...base,
      command: `node --check (${files.length} plików)`,
      status: failures.length ? 'fail' : 'pass',
      ok: failures.length === 0,
      durationMs,
      checkedFiles: files.length,
      stdout: failures.length ? failures.join('\n') : `OK: ${files.length} plików`,
    };
  }

  if (gate.kind === 'no-float') {
    const files = [...walk(join(root, 'src'), JS_EXT), ...walk(join(root, 'app'), PY_EXT)];
    const matches = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      content.split(/\r?\n/).forEach((line, index) => {
        if (FLOAT_PATTERN.test(line)) matches.push(`${relative(root, file).replace(/\\/g, '/')}:${index + 1}: ${line.trim()}`);
      });
    }
    return {
      ...base,
      status: matches.length ? 'fail' : 'pass',
      ok: matches.length === 0,
      matches,
      stdout: matches.length ? matches.join('\n') : `OK: ${files.length} plików bez float`,
    };
  }

  return { ...base, status: 'fail', ok: false, reason: `Nieznany rodzaj bramki: ${gate.kind}` };
}

function summarize(results) {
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

/**
 * Uruchamia bramki jednego etapu albo wszystkich (`stageId === 'all'`).
 * Zapisuje artefakt JSON i wpis w ledgerze — chyba że to dry-run.
 */
export async function runGates(root, plan, options = {}) {
  const base = resolve(root);
  const { stageId = null, only = [], includeOptional = false, dryRun = false } = options;
  const selectedStages =
    stageId === 'all'
      ? plan.stages
      : plan.stages.filter((stage) => String(stage.id) === String(stageId));

  if (!selectedStages.length) {
    return { ok: false, error: `Nie ma etapu ${stageId}. Dostępne: ${plan.stages.map((stage) => stage.id).join(', ')}.`, results: [], summary: null };
  }

  const results = [];
  for (const stage of selectedStages) {
    const gateIds = stage.gateIds.filter((id) => !only.length || only.includes(id));
    for (const gateId of gateIds) {
      const gate = plan.gates[gateId];
      if (!gate) {
        results.push({ gateId, stage: stage.key, status: 'fail', ok: false, label: 'Brak definicji bramki' });
        continue;
      }
      results.push({ ...(await runGate(base, gate, { ...options, profile: plan.profile })), stageKey: stage.key });
    }
  }

  const summary = summarize(results);
  let evidencePath = null;

  if (!dryRun) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const label = stageId === 'all' ? 'all' : selectedStages[0].key;
    const rel = `.forge/evidence/${stamp}-${label}.json`;
    evidencePath = rel;
    mkdirSync(join(base, '.forge', 'evidence'), { recursive: true });
    writeFileSync(
      join(base, rel),
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          profile: plan.profile,
          stages: selectedStages.map((stage) => stage.key),
          summary,
          results: results.map(({ stdout, stderr, ...rest }) => rest),
        },
        null,
        2,
      ),
      'utf8',
    );
    appendEvent(join(base, '.forge', 'ledger.jsonl'), 'gate.run', {
      stages: selectedStages.map((stage) => stage.key),
      summary,
      evidencePath: rel,
      includeOptional,
    });
  }

  return {
    ok: summary.ok,
    stageIds: selectedStages.map((stage) => stage.id),
    stageKeys: selectedStages.map((stage) => stage.key),
    results,
    summary,
    evidencePath,
    dryRun,
  };
}

/** Lista bramek bez uruchamiania — do podglądu i audytu. */
export function describeGates(plan, stageId = null) {
  const stages = stageId === null ? plan.stages : plan.stages.filter((stage) => String(stage.id) === String(stageId));
  return stages.map((stage) => ({
    stage: { id: stage.id, key: stage.key, title: stage.title },
    gates: stage.gateIds.map((id) => {
      const gate = plan.gates[id];
      return {
        id,
        label: gate.label,
        kind: gate.kind,
        command: gate.cmd ?? null,
        optional: Boolean(gate.optional),
        behavioral: Boolean(gate.behavioral),
      };
    }),
  }));
}
