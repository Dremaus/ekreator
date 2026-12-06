# QA — 6 grudnia 2026

## Testy automatyczne

```text
npm test
tests 73
pass 73
fail 0
```

Zakres: auth (6), projekty (9), serwer (12), ZIP (4), silnik (8), prosty brief (4),
AI (10), Skill-Master (7), research (4), uploady (5), jakość (4).

## CI

Run `47663043904`: **success** na `ubuntu-latest` i `windows-latest` (Node 22,
`actions/checkout@v7`, `actions/setup-node@v7`). Workflow: `.github/workflows/ci.yml`.

## Przeglądarka

| Krok | Wynik |
| --- | --- |
| Strona `/` | 200, brak błędów konsoli, brak overflow |
| Lighthouse strona | accessibility 100, best practices 100, SEO 100 |
| `/admin` bez sesji | 302 → `/login` z zachowanym `#project/...` |
| Logowanie PIN | 200, cookie, przejście do `/admin` |
| Nowy projekt jakościowy | 7 pól + pliki, przycisk „Zbadaj i zbuduj” |
| Research `portfolio-dremaus-v3` | 5 publicznych źródeł |
| Skille | `brand-voice`, `seo`, `article-writing` |
| AI | Ultra 550B, 22,8 s, krytyka 75/100, rewrite |
| Ocena jakości | **100/100**, wszystkie bramki krytyczne |
| Treść | 3 dokończone sekcje, CTA „Napisz”, brak placeholderów |
| Lighthouse landing | accessibility 100, best practices 100, SEO 100 (HTTP) |
| Upload | `logo.png` zapisany w `assets/uploads/`, trafia do ZIP |
| Eksport przed zatwierdzeniem | 400, „najpierw zatwierdź jakość” |
| Eksport po zatwierdzeniu | 200, ZIP 55,2 KB |
| Lighthouse panel | accessibility 100, best practices 100, SEO 100 |

## Bezpieczeństwo — sprawdzone ręcznie

- `POST /api/projects` bez `x-csrf-token` → 403.
- `POST /api/login` z obcym `Origin` → 403.
- `/api/projects` bez cookie → 401.
- `/admin.html` bezpośrednio → 404 (tylko trasa `/admin` z sesją).
- Cookie: `HttpOnly`, `SameSite=Strict`.
- CSP bez `unsafe-inline` i `unsafe-eval`.
- Research blokuje `localhost`, `127.0.0.1`, `192.168.*`, `10.*`, `169.254.*`.
- Upload odrzuca `.exe`, fałszywe PNG i pliki > 2 MB.

## Czego nie sprawdzono

- 360 px i czytnik ekranu (NVDA/VoiceOver).
- Kontener Docker w tej sesji (konfiguracja przygotowana, nie uruchamiana).
- Długotrwałej pracy z wieloma projektami i dużym ZIP-em.
- Antywirusa na uploadach (tylko allowlista i magic bytes).
- Stabilności DuckDuckGo Lite przy większym wolumenie.
