// Bezpieczny upload do projektu: allowlista typów, limity, magic bytes, płaskie nazwy.

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 8 * 1024 * 1024;

const TYPES = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.pdf', 'application/pdf'],
  ['.txt', 'text/plain'],
  ['.md', 'text/markdown'],
  ['.csv', 'text/csv'],
  ['.json', 'application/json'],
]);

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function safeName(value) {
  const base = basename(String(value ?? '').replace(/\\/g, '/'))
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (!base || base.startsWith('.')) return null;
  return base;
}

function magicOk(ext, buffer) {
  if (ext === '.png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === '.jpg' || ext === '.jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === '.webp') return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (ext === '.pdf') return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  if (['.txt', '.md', '.csv', '.json'].includes(ext)) return !buffer.includes(0);
  return false;
}

export function validateUploads(input) {
  const list = Array.isArray(input) ? input : [];
  const errors = [];
  if (list.length > MAX_FILES) errors.push({ field: 'files', message: `Maksymalnie ${MAX_FILES} plików.` });

  const files = [];
  let total = 0;
  for (const [index, item] of list.slice(0, MAX_FILES).entries()) {
    const name = safeName(item?.name);
    if (!name) {
      errors.push({ field: 'files', message: `Plik ${index + 1}: niepoprawna nazwa.` });
      continue;
    }
    const ext = extname(name).toLowerCase();
    if (!TYPES.has(ext)) {
      errors.push({ field: 'files', message: `Plik ${name}: niedozwolony typ (${ext || 'brak'}).` });
      continue;
    }
    const raw = String(item?.data ?? '').replace(/^data:[^;]+;base64,/, '');
    let buffer;
    try {
      buffer = Buffer.from(raw, 'base64');
    } catch {
      errors.push({ field: 'files', message: `Plik ${name}: niepoprawne base64.` });
      continue;
    }
    if (!buffer.length) {
      errors.push({ field: 'files', message: `Plik ${name}: pusty.` });
      continue;
    }
    if (buffer.length > MAX_FILE_BYTES) {
      errors.push({ field: 'files', message: `Plik ${name}: przekracza 2 MB.` });
      continue;
    }
    if (!magicOk(ext, buffer)) {
      errors.push({ field: 'files', message: `Plik ${name}: zawartość nie pasuje do typu.` });
      continue;
    }
    total += buffer.length;
    if (total > MAX_TOTAL_BYTES) {
      errors.push({ field: 'files', message: 'Łączny rozmiar przekracza 8 MB.' });
      break;
    }
    files.push({ name, ext, type: TYPES.get(ext), size: buffer.length, buffer, image: IMAGE_EXT.has(ext) });
  }

  return { ok: errors.length === 0, errors, files };
}

export function uploadMetadata(files) {
  return files.map((file) => ({
    name: file.name,
    path: `assets/uploads/${file.name}`,
    type: file.type,
    size: file.size,
    image: file.image,
  }));
}

export function saveUploads(root, files) {
  const dir = join(root, 'assets', 'uploads');
  mkdirSync(dir, { recursive: true });
  const used = new Set();
  const saved = [];
  for (const file of files) {
    let name = file.name;
    let counter = 2;
    while (used.has(name.toLowerCase())) {
      const ext = extname(file.name);
      name = `${file.name.slice(0, -ext.length)}-${counter}${ext}`;
      counter += 1;
    }
    used.add(name.toLowerCase());
    writeFileSync(join(dir, name), file.buffer);
    saved.push({
      name,
      path: `assets/uploads/${name}`,
      type: file.type,
      size: file.size,
      image: file.image,
    });
  }
  return saved;
}

export function pickLogo(uploads) {
  if (!Array.isArray(uploads)) return null;
  const named = uploads.find((file) => file.image && /logo/i.test(file.name));
  const firstImage = uploads.find((file) => file.image);
  return (named ?? firstImage)?.path ?? null;
}

export function uploadsMarkdown(uploads) {
  if (!uploads.length) return '# Załączniki\n\nBrak plików.\n';
  return `# Załączniki\n\n${uploads.map((file) => `- \`${file.path}\` — ${file.type}, ${file.size} B`).join('\n')}\n\nPliki trafiają do ZIP. Nie są wykonywane.\n`;
}
