# API eKreatora

Base: `http://127.0.0.1:7318`. Odpowiedzi JSON, błędy w formie:

```json
{ "error": { "code": "invalid_input", "message": "Czytelny komunikat." } }
```

## Publiczne

| Metoda | Ścieżka | Opis |
| --- | --- | --- |
| GET | `/api/health` | `{ status, app, version, workspaceVersion, auth }` |
| GET | `/api/session` | `{ authenticated, csrf?, expiresAt? }` |
| POST | `/api/login` | `{ pin }` → cookie + `{ csrf, expiresAt }`; 401/429/403 |

`POST /api/login` nie wymaga CSRF, ale odrzuca cross-site `Origin`.

## Sesja

Po logowaniu cookie `ekreator_session` jest `HttpOnly` i `SameSite=Strict`.
Wszystkie poniższe endpointy wymagają cookie; mutacje dodatkowo `x-csrf-token`.

| Metoda | Ścieżka | Opis |
| --- | --- | --- |
| POST | `/api/logout` | kończy sesję |
| GET | `/api/questions` | 20 pytań + profile |
| GET | `/api/projects` | lista + `stats` |
| GET | `/api/activity` | ostatnie 20 zdarzeń z ledgerów |
| GET | `/api/skills` | 26 skilli + audyt + podsumowanie Skill-Master |
| GET | `/api/skills/search?q=&limit=` | wyszukiwanie w Skill-Master |
| GET | `/api/ai/status` | `{ configured, roles, skills }` |
| GET | `/api/settings` | wersja, katalog danych, sesja, AI |
| POST | `/api/projects` | `{ answers }` → 201 `{ slug, stages, gates, written }` |
| POST | `/api/projects/simple` | `{ name, problem, kind, useAi }` → projekt + bramki startowe |
| POST | `/api/projects/quality` | brief + pliki → research, porównanie, draft, ocena |
| POST | `/api/projects/:slug/approve` | `{ reviewer }` → zatwierdzenie jakości i eksportu |

## Projekt

| Metoda | Ścieżka | Opis |
| --- | --- | --- |
| GET | `/api/projects/:slug` | `{ project }` ze etapami, bramkami i ledgerem |
| POST | `/api/projects/:slug/gate` | `{ stage: number \| "all" }` → wynik bramek || POST | `/api/projects/:slug/done` | `{ stage, reviewer?, note? }` |
| POST | `/api/projects/:slug/verify` | weryfikacja łańcucha ledgera |
| POST | `/api/projects/:slug/archive` | przeniesienie do `data/archive` |
| GET | `/api/projects/:slug/export` | ZIP (`application/zip`) |

### Bramki

Wynik:
```json
{
  "ok": true,
  "summary": { "total": 3, "passed": 3, "failed": 0, "skipped": 0, "manual": 0 },
  "evidencePath": ".forge/evidence/2026-12-06T08-00-00-000Z-foundation.json",
  "results": [
    { "gateId": "foundation.files", "status": "pass", "ok": true, "durationMs": 0 }
  ]
}
```

`stdout` i `stderr` nie są zwracane w API (tylko w artefakcie), żeby nie wynosić
długich logów do przeglądarki.

### Zamknięcie etapu

- wymaga wcześniejszego zielonego przebiegu bramek,
- etap z bramką `manual` wymaga niepustego `reviewer`,
- zwraca `{ changed, next }`.

### AI i Skill-Master

`POST /api/projects/simple` przyjmuje `useAi: true` (tylko `kind: "strona"`). Odpowiedź zawiera:

```json
{
  "ai": {
    "used": true,
    "role": "main",
    "model": "nvidia/nemotron-3-ultra-550b-a55b",
    "route": "landing",
    "latencyMs": 12600,
    "skills": [{ "id": "ecc/brand-voice", "name": "brand-voice", "source": "ECC" }]
  }
}
```

Gdy AI jest wyłączone, brakuje klucza lub model zwróci błąd, projekt nadal powstaje,
a `ai.used` jest `false` z `reason` (`no_key`, `not_landing`, `invalid_json`, `http_*`).

`GET /api/ai/status` zwraca skonfigurowanie, role modeli i dostępność Skill-Master.
`GET /api/skills/search?q=landing` przeszukuje indeks Skill-Master (maks. 30 wyników).

### Tryb jakości

`POST /api/projects/quality` przyjmuje:

```json
{
  "name": "Dremaus",
  "problem": "Osobista strona inżyniera...",
  "audience": "małe firmy i zespoły techniczne",
  "offer": "lokalne aplikacje, automatyzacja, telemetria",
  "differences": "local-first, bez chmury, bramki jakości",
  "tone": "techniczny",
  "contact": "https://github.com/Dremaus",
  "files": [{ "name": "logo.png", "data": "<base64>" }]
}
```

Wymagane: AI, research, Skill-Master. Odpowiedź 201 zawiera `quality` (score, checks, issues),
`research` (źródła), `comparison` (wzorce, rekomendacje), `skills`, `ai` i `uploads`.

Eksport (`GET /api/projects/:slug/export`) zwraca 400, dopóki `quality.approved` nie jest true.
`POST /api/projects/:slug/approve` wymaga `reviewer` (min. 3 znaki) i zaliczonej jakości.

### Kody

| Kod | Znaczenie |
| --- | --- |
| 200 | OK |
| 201 | projekt utworzony |
| 302 | brak sesji dla `/admin` → `/login` |
| 400 | zły slug, brak projektu, błąd domenowy |
| 401 | brak/nieprawidłowa sesja |
| 403 | CSRF, cross-site Origin, zła sesja |
| 404 | brak endpointu / strony |
| 422 | walidacja odpowiedzi (z listą pól) |
| 429 | limit prób logowania |
| 500 | błąd wewnętrzny bez szczegółów |

## Przykład

```bash
curl -c cookies.txt -H "content-type: application/json" \
  -d '{"pin":"246810"}' http://127.0.0.1:7318/api/login

curl -b cookies.txt http://127.0.0.1:7318/api/projects
```

Dla mutacji dodaj `x-csrf-token` z `/api/session`.
