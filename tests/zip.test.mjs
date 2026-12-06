import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectFiles, crc32, createZip, zipDirectory } from '../lib/zip.mjs';

function temp() {
  return mkdtempSync(join(tmpdir(), 'ekreator-zip-'));
}

test('CRC32 dla znanego wejścia', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('ZIP ma lokalny nagłówek, central directory i EOCD', () => {
  const zip = createZip([
    { path: 'README.md', data: 'cześć' },
    { path: 'src/app.mjs', data: 'export const x = 1;' },
  ]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  const text = zip.toString('utf8');
  assert.match(text, /README\.md/);
  assert.match(text, /src\/app\.mjs/);
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
});

test('ZIP odrzuca ścieżkę z ..', () => {
  assert.throws(() => createZip([{ path: '../evil', data: 'x' }]));
  assert.throws(() => createZip([{ path: '/etc/passwd', data: 'x' }]));
});

test('zipDirectory pomija node_modules, ale zachowuje .forge', () => {
  const root = temp();
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(join(root, '.forge', 'evidence'), { recursive: true });
  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
  writeFileSync(join(root, 'src', 'app.mjs'), 'x');
  writeFileSync(join(root, '.forge', 'ledger.jsonl'), '{}\n');
  writeFileSync(join(root, '.forge', 'evidence', 'run.json'), '{}');
  writeFileSync(join(root, 'node_modules', 'x', 'index.js'), 'zły');

  const names = collectFiles(root).map((entry) => entry.path);
  assert.ok(names.includes('src/app.mjs'));
  assert.ok(names.includes('.forge/ledger.jsonl'));
  assert.ok(names.includes('.forge/evidence/run.json'));
  assert.equal(names.some((name) => name.includes('node_modules')), false);

  const zip = zipDirectory(root);
  assert.ok(zip.length > 100);
});
