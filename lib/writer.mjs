// Bezpieczny zapis plików. Każda ścieżka jest rozwiązana wewnątrz katalogu
// roboczego; próba wyjścia kończy się błędem, nie „bliskim trafieniem”.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export class UnsafePathError extends Error {
  constructor(relPath) {
    super(`Ścieżka poza katalogiem roboczym: ${relPath}`);
    this.name = 'UnsafePathError';
    this.relPath = relPath;
  }
}

export function resolveInside(root, relPath) {
  const normalized = String(relPath).replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || /^[a-zA-Z]:\//.test(normalized) || isAbsolute(normalized)) {
    throw new UnsafePathError(relPath);
  }
  if (normalized.split('/').some((part) => part === '..' || part === '')) {
    throw new UnsafePathError(relPath);
  }
  const full = resolve(root, normalized);
  const rel = relative(resolve(root), full);
  if (rel.startsWith('..') || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new UnsafePathError(relPath);
  }
  return full;
}

export function writeFiles(root, files, options = {}) {
  const { dryRun = false, force = false } = options;
  const results = [];
  const paths = Object.keys(files).sort();

  for (const relPath of paths) {
    let full;
    try {
      full = resolveInside(root, relPath);
    } catch (error) {
      results.push({ path: relPath, status: 'unsafe', message: error.message });
      continue;
    }
    if (existsSync(full) && !force) {
      results.push({ path: relPath, status: 'skipped', message: 'Plik istnieje (użyj --force, aby nadpisać).' });
      continue;
    }
    if (dryRun) {
      results.push({ path: relPath, status: 'planned', bytes: Buffer.byteLength(files[relPath], 'utf8') });
      continue;
    }
    try {
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, files[relPath], 'utf8');
      results.push({ path: relPath, status: 'written', bytes: Buffer.byteLength(files[relPath], 'utf8') });
    } catch (error) {
      results.push({ path: relPath, status: 'error', message: error.message });
    }
  }

  return {
    dryRun,
    files: results,
    written: results.filter((item) => item.status === 'written').length,
    planned: results.filter((item) => item.status === 'planned').length,
    skipped: results.filter((item) => item.status === 'skipped').length,
    failed: results.filter((item) => item.status === 'error' || item.status === 'unsafe').length,
  };
}

export function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.forge', '__pycache__', '.venv', 'venv']);

export function listTree(root, options = {}) {
  const { maxEntries = 400, maxDepth = 6 } = options;
  const lines = [];

  function walk(dir, depth) {
    if (lines.length >= maxEntries || depth > maxDepth) return;
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const entry of entries) {
      if (lines.length >= maxEntries) return;
      if (entry.name.startsWith('.') && entry.name !== '.gitignore') continue;
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      const rel = relative(root, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        lines.push(`${rel}/`);
        walk(full, depth + 1);
      } else {
        const size = statSync(full).size;
        lines.push(`${rel} (${size} B)`);
      }
    }
  }

  if (existsSync(root)) walk(root, 0);
  return lines;
}

export function countFiles(root) {
  let count = 0;
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else count += 1;
    }
  }
  if (existsSync(root)) walk(root);
  return count;
}
