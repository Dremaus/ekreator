import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateQuality, validateBrief } from '../lib/quality.mjs';

const BRIEF = {
  name: 'Fleet Tech',
  problem: 'Oficjalna strona telemetrii i monitoringu jednostek dla załóg.',
  audience: 'właściciele jachtów',
  offer: 'telemetria i monitoring jednostek',
  differences: 'bezpieczny odczyt danych z pokładu',
  tone: 'rzeczowy',
  contact: 'https://github.com/Dremaus',
};

const CONTENT = {
  tagline: 'Telemetria bez zgadywania',
  description: 'Oficjalna strona Fleet Tech pokazuje telemetrię i monitoring jednostek. Dane są czytane bezpiecznie z pokładu, a załoga widzi stan w jednym miejscu.',
  sections: [
    { title: 'Telemetria', body: 'Odczyt parametrów jednostki w jednym miejscu, bez ręcznego przepisywania danych.' },
    { title: 'Monitoring', body: 'Stan urządzeń i alerty są widoczne w jednym panelu, więc zespół szybciej reaguje.' },
    { title: 'Wsparcie', body: 'Załoga wie, gdzie szukać danych i co zrobić dalej, gdy pojawi się odchylenie.' },
  ],
  cta: 'Zobacz zakres',
};

const RESEARCH = { results: [{ url: 'https://a.example' }, { url: 'https://b.example' }, { url: 'https://c.example' }] };
const COMPARISON = { patterns: ['P1', 'P2'], recommendations: ['R1', 'R2'] };
const SKILLS = [{ id: 'ecc/brand-voice' }, { id: 'ecc/seo' }];

test('kompletny landing przechodzi bramki jakości', () => {
  const report = evaluateQuality({ content: CONTENT, brief: BRIEF, research: RESEARCH, comparison: COMPARISON, skills: SKILLS });
  assert.equal(report.passed, true, JSON.stringify(report.issues));
  assert.ok(report.score >= 90);
});

test('brak researchu i skilli blokuje jakość', () => {
  const report = evaluateQuality({
    content: CONTENT,
    brief: BRIEF,
    research: { results: [] },
    comparison: { patterns: [], recommendations: [] },
    skills: [],
  });
  assert.equal(report.passed, false);
  assert.ok(report.issues.some((issue) => /Research/i.test(issue)));
  assert.ok(report.issues.some((issue) => /Skille/i.test(issue)));
});

test('placeholder kontaktu i gwarancja są odrzucane', () => {
  const report = evaluateQuality({
    content: { ...CONTENT, cta: 'Gwarantowany najlepszy efekt' },
    brief: { ...BRIEF, contact: 'kontakt@twojadomena.pl' },
    research: RESEARCH,
    comparison: COMPARISON,
    skills: SKILLS,
  });
  assert.equal(report.passed, false);
  assert.ok(report.issues.some((issue) => /kontakt/i.test(issue)));
  assert.ok(report.issues.some((issue) => /gwarancj/i.test(issue)));
});

test('walidacja briefu wymaga kontaktu i konkretu', () => {
  assert.equal(validateBrief(BRIEF).ok, true);
  assert.equal(validateBrief({ ...BRIEF, contact: 'example.com' }).ok, false);
  assert.equal(validateBrief({ ...BRIEF, problem: 'krótko' }).ok, false);
});
