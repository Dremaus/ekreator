// Prosty brief: 3 pola → pełne odpowiedzi silnika.
// Domyślnie bez pieniędzy, bez dokumentów i bez przeglądu manualnego.

import { emptyAnswers, validateAnswers } from './interview.mjs';

export const SIMPLE_KINDS = {
  strona: 'static-web',
  usluga: 'node-service',
  pwa: 'pwa-react',
};

export function simpleAnswers(input = {}) {
  const name = String(input.name ?? '').trim();
  const problem = String(input.problem ?? '').trim();
  const kind = String(input.kind ?? 'usluga').trim();
  const profile = SIMPLE_KINDS[kind];

  const answers = {
    ...emptyAnswers(),
    name,
    problem,
    user: 'właściciel projektu',
    profile: profile ?? 'node-service',
    content: input.content && typeof input.content === 'object' ? input.content : undefined,
    audience: String(input.audience ?? '').trim(),
    offer: String(input.offer ?? '').trim(),
    differences: String(input.differences ?? '').trim(),
    tone: String(input.tone ?? '').trim(),
    contact: String(input.contact ?? '').trim(),
    uploads: Array.isArray(input.uploads) ? input.uploads : [],
    logo: input.logo ?? null,
    money: false,
    storage: profile === 'static-web' ? 'none' : 'json-file',
    documents: ['none'],
    auth: 'none',
    pii: false,
    email: false,
    offline: false,
    telemetry: false,
    llm: false,
    integrations: [],
    deploy: 'local',
    stageCap: 8,
    hardNo: 'Nie zbiera telemetrii, nie zakłada kont w chmurze i nie wysyła danych bez zgody operatora.',
    success: 'Projekt powstaje, ma działający szkielet i przechodzi bramki startowe.',
    review: false,
  };

  const validation = validateAnswers(answers);
  if (!profile) {
    validation.ok = false;
    validation.errors.push({ field: 'kind', message: 'Wybierz rodzaj: strona, usługa albo PWA.' });
  }
  return { ...validation, answers: validation.answers, kind, profile };
}
