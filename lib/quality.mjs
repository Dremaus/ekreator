// Bramki jakości treści i landingu. Research, skille i kontakt są krytyczne.
// Ocena jest lokalna i deterministyczna; AI może dodać krytykę, ale nie zastępuje bramek.

import { completeJson } from './ai.mjs';

const BANNED_CLAIMS = /(gwarantowan\w*|gwarancj\w*|100\s*%|nr\s*1|najlepsz\w*|bezkonkurencyjn\w*|według\s+(weryfikacji|badań|raportu)|badania\s+(pokazują|wykazują)|szacuje\s+się|żadne\s+z\s+\w+\s+nie\s+ma)/i;
const PLACEHOLDER_CONTACT = /(twojadomena|example\.(com|org)|test@|kontakt@example)/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL = /^https:\/\/[^\s]+$/i;
const PHONE = /^\+?[\d\s()-]{9,}$/;

export function validateBrief(brief = {}) {
  const errors = [];
  const text = (value) => String(value ?? '').trim();
  if (text(brief.name).length < 2 || text(brief.name).length > 60) errors.push({ field: 'name', message: 'Nazwa 2–60 znaków.' });
  if (text(brief.problem).length < 20) errors.push({ field: 'problem', message: 'Opis problemu min. 20 znaków.' });
  if (text(brief.audience).length < 3) errors.push({ field: 'audience', message: 'Podaj odbiorcę.' });
  if (text(brief.offer).length < 10) errors.push({ field: 'offer', message: 'Opisz ofertę min. 10 znaków.' });
  if (text(brief.differences).length < 10) errors.push({ field: 'differences', message: 'Podaj wyróżniki min. 10 znaków.' });
  if (!['rzeczowy', 'techniczny', 'ciepły', 'ekspercki'].includes(text(brief.tone))) {
    errors.push({ field: 'tone', message: 'Wybierz ton wypowiedzi.' });
  }
  const contact = text(brief.contact);
  if (!EMAIL.test(contact) && !URL.test(contact) && !PHONE.test(contact)) {
    errors.push({ field: 'contact', message: 'Podaj e-mail, telefon albo https URL.' });
  } else if (PLACEHOLDER_CONTACT.test(contact)) {
    errors.push({ field: 'contact', message: 'To placeholder — podaj prawdziwy kontakt.' });
  }
  return { ok: errors.length === 0, errors };
}

function sentenceStats(text) {
  const sentences = String(text ?? '')
    .split(/[.!?]+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.split(/\s+/).length > 2);
  const words = sentences.reduce((sum, sentence) => sum + sentence.split(/\s+/).length, 0);
  return { count: sentences.length, averageWords: sentences.length ? words / sentences.length : 0 };
}

export function evaluateQuality({ content, brief, research, comparison, skills }) {
  const checks = [];
  const add = (id, label, ok, detail, weight = 10, critical = false) => {
    checks.push({ id, label, ok: Boolean(ok), detail, weight, critical });
  };

  const results = research?.results ?? [];
  add('research', 'Research publicznych stron', results.length >= 3, `${results.length} źródeł (min. 3)`, 12, true);
  add(
    'comparison',
    'Porównanie i rekomendacje',
    (comparison?.patterns?.length ?? 0) >= 2 && (comparison?.recommendations?.length ?? 0) >= 2,
    `${comparison?.patterns?.length ?? 0} wzorców, ${comparison?.recommendations?.length ?? 0} rekomendacji`,
    12,
    true,
  );
  add('skills', 'Skille użyte do zadania', (skills?.length ?? 0) >= 2, `${skills?.length ?? 0} skilli (min. 2)`, 8, true);
  add('sections', 'Trzy sekcje treści', (content?.sections?.length ?? 0) >= 3, `${content?.sections?.length ?? 0} sekcji`, 8, true);

  const sections = content?.sections ?? [];
  const complete = sections.filter((section) => String(section.body ?? '').trim().length >= 60 && /[.!?]$/.test(String(section.body ?? '').trim()));
  add('complete', 'Sekcje są dokończone', sections.length > 0 && complete.length === sections.length, `${complete.length}/${sections.length} pełnych`, 10, true);

  const description = String(content?.description ?? '');
  add('description', 'Opis ma głębokość', description.length >= 80 && description.length <= 420, `${description.length} znaków`, 8);

  const text = `${content?.tagline ?? ''} ${description} ${sections.map((section) => `${section.title} ${section.body}`).join(' ')} ${content?.cta ?? ''}`;
  add('claims', 'Brak fałszywych gwarancji', !BANNED_CLAIMS.test(text), BANNED_CLAIMS.test(text) ? 'wykryto gwarancję lub hype' : 'czysto', 8, true);
  add(
    'placeholders',
    'Brak tekstu szkieletu',
    !/(szkielet|uzupełnij|placeholder|lorem|wersja\s*0\.1|strona startowa|gotowa do edycji)/i.test(text),
    'brak placeholderów',
    8,
    true,
  );
  const contact = String(brief?.contact ?? '');
  add(
    'contact',
    'Prawdziwy kontakt',
    (EMAIL.test(contact) || URL.test(contact) || PHONE.test(contact)) && !PLACEHOLDER_CONTACT.test(contact),
    contact || 'brak',
    8,
    true,
  );
  const titles = sections.map((section) => String(section.title ?? '').toLowerCase());
  add('unique', 'Sekcje nie powtarzają się', new Set(titles).size === titles.length, `${titles.length} tytułów`, 4);
  const stats = sentenceStats(text);
  add('readability', 'Zdania są czytelne', stats.count === 0 || stats.averageWords <= 30, `średnio ${stats.averageWords.toFixed(1)} słów/zdanie`, 4);

  const cta = String(content?.cta ?? '').trim();
  add('cta', 'Krótkie CTA bez e-maila', cta.length >= 3 && cta.length <= 40 && !/@|https?:|…/i.test(cta), cta.slice(0, 40), 5);
  const tagline = String(content?.tagline ?? '').trim();
  add('tagline', 'Nagłówek jest kompletny', tagline.length >= 10 && tagline.length <= 100 && !tagline.includes('…'), `${tagline.length} znaków`, 5);

  const totalWeight = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.reduce((sum, check) => sum + (check.ok ? check.weight : 0), 0);
  const score = Math.round((earned / totalWeight) * 100);
  const criticalFailed = checks.filter((check) => check.critical && !check.ok);
  return {
    score,
    passed: score >= 80 && criticalFailed.length === 0,
    checks,
    issues: checks.filter((check) => !check.ok).map((check) => `${check.label}: ${check.detail}`),
  };
}

export async function critiqueContent({ content, brief, comparison, apiKey, fetchImpl = globalThis.fetch }) {
  const result = await completeJson({
    role: 'router',
    apiKey,
    fetchImpl,
    system: 'Jesteś surowym redaktorem. Zwracasz wyłącznie JSON. Nie chwalisz bez dowodu.',
    user: `Oceń treść landingu pod kątem konkretu, wiarygodności i dopasowania do briefu.
Zwróć JSON: {"score":0-100,"issues":["..."],"strengths":["..."]}

Brief:
Nazwa: ${brief.name}
Problem: ${brief.problem}
Odbiorca: ${brief.audience}
Oferta: ${brief.offer}
Wyróżniki: ${brief.differences}
Ton: ${brief.tone}

Research (skrót): ${comparison?.summary ?? 'brak'}

Treść:
${JSON.stringify(content)}`,
    maxTokens: 700,
    temperature: 0.2,
  });
  if (!result.ok || !result.data) return { ok: false, reason: result.reason ?? 'invalid_json' };
  const score = Number(result.data.score);
  const issues = Array.isArray(result.data.issues) ? result.data.issues.map(String).slice(0, 8) : [];
  if (!Number.isFinite(score)) return { ok: false, reason: 'invalid_score' };
  return { ok: true, score: Math.max(0, Math.min(100, Math.round(score))), issues };
}

export function qualityMarkdown(report, brief) {
  return `# Raport jakości

- Ocena: **${report.score}/100**
- Status: **${report.passed ? 'zaliczony' : 'do poprawy'}**
- Brief: ${brief.name}

## Bramki

${report.checks.map((check) => `- [${check.ok ? 'x' : ' '}] ${check.label} — ${check.detail}`).join('\n')}

## Problemy

${report.issues.length ? report.issues.map((issue) => `- ${issue}`).join('\n') : '- brak'}

> Ocena jest lokalna i deterministyczna. AI mogło dodać krytykę, ale nie zastępuje tych bramek.
`;
}
