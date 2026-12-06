// Renderer i audyt skilli. Skill bez „kiedy”, kroków, bramek i anty-wzorców
// dostaje niższą ocenę — audyt ma być mechaniczny, nie uznaniowy.

import { SKILLS } from './skill-catalog.mjs';

export function renderSkill(skill) {
  const lines = [
    '---',
    `name: ${skill.id}`,
    `description: ${skill.summary.replace(/\n/g, ' ')}`,
    '---',
    '',
    `# ${skill.title}`,
    '',
    skill.summary,
    '',
    '## Kiedy używać',
    '',
    skill.when,
    '',
    '## Wejście',
    '',
    ...skill.inputs.map((item) => `- ${item}`),
    '',
    '## Kroki',
    '',
    ...skill.steps.map((item, index) => `${index + 1}. ${item}`),
    '',
    '## Bramki',
    '',
    ...skill.checks.map((item) => `- [ ] ${item}`),
    '',
    '## Anty-wzorce',
    '',
    ...skill.anti.map((item) => `- ${item}`),
    '',
    '## Wynik',
    '',
    ...skill.outputs.map((item) => `- ${item}`),
    '',
    '---',
    '',
    'Źródło: eKreator — katalog wyprowadzony z etapów SerwisPro, SignalSend, eSkarbonka, OSK Control, Fleet Tech i edge-llm.',
    '',
  ];
  return lines.join('\n');
}

export function renderIndex(skills) {
  const rows = skills
    .map((skill) => `| \`${skill.id}\` | ${skill.title} | ${skill.summary} |`)
    .join('\n');
  return `# Skille eKreator

Katalog ${skills.length} skilli wyprowadzonych z realnych etapów budowy sześciu aplikacji.
Każdy skill ma wejście, kroki, bramki i anty-wzorce. Katalog generuje \`node src/cli.mjs skills\`.

| ID | Tytuł | Opis |
| --- | --- | --- |
${rows}

## Jak używać

1. Wybierz skill pasujący do etapu, nie do technologii.
2. Przeczytaj „Kiedy używać” i „Anty-wzorce” przed pierwszym krokiem.
3. Potraktuj bramki jak checklistę, nie dekorację: bez wyniku nie ma dowodu.
4. Po zakończeniu zapisz wynik w ledgerze projektu.

## Audyt

\`node src/cli.mjs skills --audit\` liczy oceny A/B/C/D i pokazuje braki.
`;
}

export function skillFiles(skills = SKILLS) {
  const files = {};
  for (const skill of skills) {
    files[`${skill.id}/SKILL.md`] = renderSkill(skill);
  }
  files['README.md'] = renderIndex(skills);
  return files;
}

function gradeSkill(skill) {
  const issues = [];
  if (!/^[a-z0-9-]+$/.test(skill.id) || skill.id.length < 4 || skill.id.length > 64) {
    issues.push('id musi mieć 4–64 znaki [a-z0-9-]');
  }
  if (!skill.summary || skill.summary.length < 40 || skill.summary.length > 500) {
    issues.push('description musi mieć 40–500 znaków');
  }
  if (!skill.when || skill.when.length < 20) issues.push('brak sensownego „Kiedy używać”');
  if (!Array.isArray(skill.steps) || skill.steps.length < 4) issues.push('mniej niż 4 kroki');
  if (!Array.isArray(skill.checks) || skill.checks.length < 3) issues.push('mniej niż 3 bramki');
  if (!Array.isArray(skill.anti) || skill.anti.length < 2) issues.push('mniej niż 2 anty-wzorce');
  if (!Array.isArray(skill.outputs) || skill.outputs.length < 1) issues.push('brak wyniku');
  if (skill.steps?.some((step) => String(step).trim().length < 10)) issues.push('krok bez treści');

  if (issues.length === 0) return { id: skill.id, grade: 'A', issues };
  if (issues.length === 1) return { id: skill.id, grade: 'B', issues };
  if (issues.length === 2) return { id: skill.id, grade: 'C', issues };
  return { id: skill.id, grade: 'D', issues };
}

export function auditSkills(skills = SKILLS) {
  const results = skills.map(gradeSkill);
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  for (const result of results) counts[result.grade] += 1;
  const ids = new Set(skills.map((skill) => skill.id));
  const duplicates = skills.length - ids.size;
  return {
    total: skills.length,
    counts,
    duplicates,
    results,
    ok: counts.D === 0 && duplicates === 0,
  };
}
