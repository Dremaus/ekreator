import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MAX_FILE_BYTES,
  pickLogo,
  saveUploads,
  uploadMetadata,
  uploadsMarkdown,
  validateUploads,
} from '../lib/uploads.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
const PDF = Buffer.from('%PDF-1.4\n%test\n').toString('base64');

test('waliduje PNG i PDF po magic bytes', () => {
  const result = validateUploads([
    { name: 'logo.png', data: PNG },
    { name: 'brief.pdf', data: PDF },
  ]);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.files.length, 2);
  assert.equal(result.files[0].image, true);
});

test('odrzuca wykonywalne i fałszywe rozszerzenia', () => {
  assert.equal(validateUploads([{ name: 'evil.exe', data: PNG }]).ok, false);
  assert.equal(validateUploads([{ name: 'fake.png', data: Buffer.from('nie png').toString('base64') }]).ok, false);
});

test('odrzuca plik powyżej 2 MB', () => {
  const big = Buffer.alloc(MAX_FILE_BYTES + 1, 1);
  const result = validateUploads([{ name: 'big.txt', data: big.toString('base64') }]);
  assert.equal(result.ok, false);
  assert.match(result.errors[0].message, /2 MB/);
});

test('zapisuje pliki pod unikalnymi nazwami', () => {
  const root = mkdtempSync(join(tmpdir(), 'ekreator-upload-'));
  const result = validateUploads([
    { name: 'logo.png', data: PNG },
    { name: 'logo.png', data: PNG },
  ]);
  const saved = saveUploads(root, result.files);
  assert.equal(saved.length, 2);
  assert.notEqual(saved[0].name, saved[1].name);
  assert.ok(readFileSync(join(root, 'assets', 'uploads', saved[0].name)).length > 0);
});

test('wybiera logo i generuje listę załączników', () => {
  const result = validateUploads([
    { name: 'brand.png', data: PNG },
    { name: 'brief.pdf', data: PDF },
  ]);
  const meta = uploadMetadata(result.files);
  assert.equal(pickLogo(meta), 'assets/uploads/brand.png');
  assert.match(uploadsMarkdown(meta), /brief\.pdf/);
});
