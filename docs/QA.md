# QA — 6 grudnia 2026

## Testy automatyczne

```text
npm test
tests 59
pass 39
fail 0
```

Zakres: auth (6), projekty (9), serwer (11), ZIP (4), silnik (8), prosty brief (4),
AI (10), Skill-Master (7).

## CI

Run `47653224977`: **success** na `ubuntu-latest` i `windows-latest` (Node 22,
`actions/checkout@v7`, `actions/setup-node@v7`). Workflow: `.github/workflows/ci.yml`.

## Przeglądarka

| Krok | Wynik |
| --- | --- |
| Strona `/` | 200, brak błędów konsoli, brak overflow |
| Lighthouse strona | accessibility 100, best practices 100, SEO 100 |
| `/admin` bez sesji | 302 → `/login` z zachowanym `#project/...` |
| Deep link `#project/panel-demo` | po logowaniu wraca do projektu, 9 etapów |
| Logowanie PIN | 200, cookie, przejście do `/admin` |
| Pulpit | 0 projektów, liczniki poprawne |
| Nowy projekt (UI) | 7 etapów, 19 plików, toast sukcesu |
| Prosty brief (3 pola) | projekt `static-web`, 4 etapy, 16 plików, 4/4 zamknięte |
| AI + Skill-Master | Ultra 550B 12–20 s, 3 skille (`brand-voice`, `seo`, `article-writing`), bramki 3/3 |
| Bramki etapu 0 | 3 pass, 0 fail, dowód `.forge/evidence/*-foundation.json` |
| Zamknięcie etapu 0 | status `completed`, postęp 1/7 |
| Lighthouse panel | accessibility 100, best practices 100, SEO 100 |

## Bezpieczeństwo — sprawdzone ręcznie

- `POST /api/projects` bez `x-csrf-token` → 403.
- `POST /api/login` z obcym `Origin` → 403.
- `/api/projects` bez cookie → 401.
- `/admin.html` bezpośrednio → 404 (tylko trasa `/admin` z sesją).
- Cookie: `HttpOnly`, `SameSite=Strict`.
- CSP bez `unsafe-inline` i `unsafe-eval`.

## Czego nie sprawdzono

- 360 px i czytnik ekranu (NVDA/VoiceOver).
- Kontener Docker w tej sesji (konfiguracja przygotowana, nie uruchamiana).
- CI na GitHubie (workflow dodany, pierwszy run po pushu).
- Długotrwałej pracy z wieloma projektami i dużym ZIP-em.
