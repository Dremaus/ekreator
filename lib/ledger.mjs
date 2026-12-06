// Append-only ledger z łańcuchem SHA-256.
// Uczciwie: to dowód ciągłości zapisu, nie podpis kwalifikowany i nie security.
// Prawdziwym dowodem jest powtarzalny przebieg bramek (patrz gates.mjs).

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

const GENESIS = 'GENESIS';

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

export function hashEntry(prevHash, entry) {
  return createHash('sha256').update(`${prevHash}\n${canonical(entry)}`).digest('hex');
}

export function readLedger(file) {
  if (!existsSync(file)) return [];
  const raw = readFileSync(file, 'utf8');
  const lines = raw.split(/\r?\n/).filter((line) => line.trim());
  return lines.map((line, index) => {
    try {
      return JSON.parse(line);
    } catch {
      throw new Error(`Uszkodzony wpis ledgera w linii ${index + 1}.`);
    }
  });
}

export function appendEvent(file, type, data = {}) {
  const entries = readLedger(file);
  const prevHash = entries.length ? entries[entries.length - 1].hash : GENESIS;
  const entry = {
    seq: entries.length + 1,
    at: new Date().toISOString(),
    type,
    data,
  };
  entry.hash = hashEntry(prevHash, entry);
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(entry)}\n`, 'utf8');
  return entry;
}

export function verifyLedger(file) {
  const entries = readLedger(file);
  let prevHash = GENESIS;
  for (const entry of entries) {
    const { hash, ...rest } = entry;
    const expected = hashEntry(prevHash, rest);
    if (expected !== hash) {
      return { ok: false, count: entries.length, brokenAt: entry.seq, expected, actual: hash };
    }
    prevHash = hash;
  }
  return { ok: true, count: entries.length, lastHash: prevHash };
}
