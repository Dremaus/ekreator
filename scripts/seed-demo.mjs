#!/usr/bin/env node
// Seed projektu demonstracyjnego. Nie zawiera danych realnych osób.
// Użycie: node scripts/seed-demo.mjs   (albo: npm run demo)

import { resolve } from 'node:path';
import { ProjectStore } from '../lib/projects.mjs';

const dataDir = resolve(process.env.EKREATOR_DATA ?? 'data');
const store = new ProjectStore(dataDir);

const existing = store.list().find((project) => project.slug === 'panel-demo');
if (existing) {
  console.log(`Projekt panel-demo już istnieje (${existing.progress.done}/${existing.progress.total} etapów).`);
  console.log(`Otwórz: http://127.0.0.1:${process.env.PORT ?? 7318}/admin#project/panel-demo`);
  process.exit(0);
}

const answers = {
  name: 'Panel Demo',
  problem: 'Prowadzi liste zlecen bez arkusza i bez chmury',
  user: 'operator panelu',
  profile: 'node-service',
  money: true,
  storage: 'json-file',
  offline: false,
  media: false,
  auth: 'pin',
  pii: false,
  documents: ['csv'],
  email: false,
  telemetry: false,
  llm: false,
  integrations: '',
  deploy: 'local',
  stageCap: 10,
  hardNo: 'Nie zbiera telemetrii, nie zakłada kont w chmurze i nie wysyła danych bez zgody operatora.',
  success: 'Operator przechodzi główną pętlę, a bramki etapu są zielone.',
  review: true,
};

const created = store.create(answers);
const gate = await store.gate(created.slug, 0);
if (gate.summary.ok) {
  store.done(created.slug, 0, { note: 'seed demo' });
}

const detail = store.detail(created.slug);
console.log(`Utworzono projekt ${created.slug}: ${created.written} plików.`);
console.log(`Bramki etapu 0: ${gate.summary.passed} pass / ${gate.summary.failed} fail.`);
console.log(`Postęp: ${detail.status.done}/${detail.status.total} etapów.`);
console.log(`Otwórz: http://127.0.0.1:${process.env.PORT ?? 7318}/admin#project/${created.slug}`);
