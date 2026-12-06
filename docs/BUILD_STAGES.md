# Etapy budowania eKreatora

Stan na 6 grudnia 2026. Opis realny: cele, artefakty, bramki, błędy i ograniczenia.

## Etap 0 — Zakres i decyzja

**Cel:** produkt z panelem administratora, bez chmury i bez wieloużytkownikowego SaaS.

**Decyzja:** jeden proces Node, statyczny frontend, PIN z env, dane w katalogu `data/`.
Silnik AppForge zostaje przeniesiony do `lib/` i przemianowany na eKreator.

**Odrzucone:** osobny backend w chmurze, baza użytkowników, role, rejestracja, OAuth.

**Ograniczenie:** panel jest dla jednego operatora; brak MFA i resetu hasła.

## Etap 1 — Sesje i PIN

**Cel:** wejście do panelu bez budowania systemu kont.

**Artefakty:**

- `lib/auth.mjs`: PIN 6–12 cyfr, porównanie w stałym czasie, sesje w pamięci, CSRF per sesja,
  limit 5 prób / 10 min / IP, TTL sesji.
- `server.mjs`: cookie `HttpOnly`, `SameSite=Strict`, opcjonalny `Secure`, `Retry-After` na 429.
- `web/login.html` + `login.js`: formularz PIN, błędy przez `role="alert"`, blokada przy 429.

**Bramki:** 6 testów auth + 3 testy serwera (zły PIN, dobre cookie, 429).

**Ograniczenie:** restart serwera wylogowuje; brak „remember me”.

## Etap 2 — Magazyn projektów

**Cel:** panel tworzy prawdziwe workspace'y silnika, nie rekordy w tabeli.

**Artefakty:**

- `lib/projects.mjs`: unikalny slug, `initWorkspace`, scaffold wszystkich etapów, lista,
  szczegóły, bramki, zamknięcie, archiwizacja, statystyki, aktywność.
- `server.mjs`: API projektów z walidacją odpowiedzi i CSRF.
- `data/projects/<slug>`: `forge.json`, `docs`, `src`, `tests`, `.forge/ledger.jsonl`.

**Bramki:** 9 testów projektów; pełny przepływ w teście serwera (utworzenie → bramki 3/3 → ZIP).

**Ograniczenie:** projektów nie da się edytować z panelu; zmiany idą przez nowy projekt albo CLI.

## Etap 3 — Eksport ZIP bez zależności

**Cel:** operator zabiera cały projekt razem z dowodami.

**Artefakty:**

- `lib/zip.mjs`: ZIP store, CRC32, UTF-8, central directory, EOCD, limit 4 GB.
- Eksport zawiera `forge.json`, `docs`, `src`, `tests`, `.forge/ledger.jsonl` i `.forge/evidence`.
- Pomija `node_modules`, `.git`, `dist`.

**Bramki:** 4 testy ZIP (CRC32, nagłówki, path traversal, obecność `.forge`).

**Ograniczenie:** brak kompresji; duże projekty będą większe niż konieczne.

## Etap 4 — Strona produktu

**Cel:** niezalogowany operator rozumie produkt w mniej niż minutę.

**Artefakty:**

- `web/index.html`: hero, pętla pracy, możliwości, profile, zakres „robi / nie robi”,
  bezpieczeństwo, CTA do panelu.
- Wspólny `styles.css`: papier, atramentowa zieleń, miedź, asymetryczne karty, siatka blueprint.
- Brak zewnętrznych fontów, CDN i analityki.

**Bramki:** Lighthouse 100/100/100; 0 błędów konsoli; brak poziomego overflow.

**Ograniczenie:** brak wersji angielskiej i ciemnego motywu.

## Etap 5 — Panel administratora

**Cel:** cała pętla w przeglądarce: projekt → etap → bramki → dowód → ZIP.

**Artefakty:**

- `web/admin.html` + `admin.js`: pulpit, lista projektów, formularz 20 pytań, szczegóły etapów,
  uruchamianie bramek, zamykanie etapu z recenzentem, weryfikacja ledgera, archiwizacja,
  eksport, skille, ustawienia.
- Routing hash (`#projects`, `#project/<slug>`), `aria-current`, focus na nagłówku.
- Wykres postępu `role="progressbar"` z nazwą, bez inline event handlerów.

**Bramki:** ręczny przepływ w przeglądarce: login → projekt (7 etapów, 19 plików) →
bramki 3/3 → etap zamknięty → 0 błędów konsoli; Lighthouse panelu 100/100/100.

**Ograniczenie:** brak automatycznego E2E Playwright i axe w CI.

## Etap 6 — Testy, CI i wdrożenie

**Cel:** repo gotowe do publikacji i uruchomienia w kontenerze.

**Artefakty:**

- 73 testów `node --test`: auth, projekty, serwer, ZIP, silnik, prosty brief.
- GitHub Actions: matrix Ubuntu + Windows, Node 22.
- `Dockerfile` (non-root, health check), `docker-compose.yml` (read-only, tmpfs, wolumen),
  `deploy/Caddyfile`, `docs/DEPLOY.md`.
- README, SECURITY, API, ADR, DEBT.

**Bramki:** `npm test` lokalnie 73/73; CI na push/PR; health check kontenera.

**Ograniczenie:** CI nie uruchamia testów przeglądarkowych ani Dockera.

## Etap 7 — Uproszczenie panelu

**Cel:** odpowiedź na feedback „eKreator jest zbyt skomplikowany”.

**Artefakty:**

- Domyślny formularz: **3 pola** (nazwa, opis, rodzaj) + **jeden przycisk**.
- `lib/simple.mjs`: mapowanie `strona → static-web`, `usluga → node-service`,
  `pwa → pwa-react`; bez pieniędzy, dokumentów i przeglądu manualnego.
- Po utworzeniu serwer od razu uruchamia bramki etapu 0 i zamyka go, jeśli są zielone.
- **Landing static-web**: hero, „O projekcie”, „Zakres”, kontakt, stopka; bez formularza CRUD.
- Projekt pokazuje „Projekt gotowy”, ZIP i rozwijane **szczegóły techniczne**.
- Pełny brief (20 pytań), etapy, bramki, ledger, skille i ustawienia są pod „Zaawansowane”.
- Nawigacja: Pulpit, Nowy projekt, Projekty + zwijane Zaawansowane.

**Bramki:** 4 testy prostego briefu + 1 test serwera; ręczny przepływ 3 pola → ZIP;
Lighthouse panelu nadal 100/100/100.

**Ograniczenie:** uproszczenie ukrywa etapy, nie usuwa ich. Kto chce, nadal może wejść w pełny brief.

## Co zawiodło po drodze

| Objaw | Przyczyna | Naprawa |
| --- | --- | --- |
| `npm start` kończył się bez outputu | brak wywołania `startServer()` przy uruchomieniu pliku | guard `isMain` + obsługa błędu startu |
| Lighthouse 95 (a11y): kontrast | `.site-nav a` nadpisywał kolor `.btn-primary`; miedź na zieleni | reguły dla `a.btn-primary` i `.security-band .eyebrow` |
| Lighthouse 95: nazwa linku | `aria-label` brandu nie zawierał widocznego „e” | usunięty `aria-label`, mark `aria-hidden` |
| Lighthouse 96: progressbar bez nazwy | brak `aria-label` | dodana nazwa „Postęp etapów” |
| Duplikat profilu w nagłówku projektu | badge + `profileLabel` w tekście | badge + `profile` (id) |
| `admin.html` dostępny bez sesji | ogólny fallback statyczny | usunięty; tylko jawne trasy i assety |
| Deep link `#project/...` gubił projekt po logowaniu | login zawsze wracał do `/admin` | `nextUrl()` przenosi hash; redirect serwera zachowuje fragment |
| Panel „zbyt skomplikowany” | 20 pytań i etapy na pierwszym planie | prosty tryb 3 pól; reszta pod „Zaawansowane” |
| Strona statyczna była formularzem „Nowy wpis” | szablon static-web był generycznym CRUD-em | landing z hero, sekcjami i kontaktem; test zabrania `<form>` |
| Bramka składni psuła się dla ścieżki względnej | `node --check` dostawał ścieżkę względną do `cwd` | `runGates` rozwiązuje root do absolutnego; `ProjectStore` też |

## Etap 8 — AI, modele NVIDIA i Skill-Master

**Cel:** opcjonalne wzbogacenie landingu bez oddawania kontroli modelowi.

**Artefakty:**

- `lib/ai.mjs`: role `router/main/alt/code/long/vision`, reguły wyboru, router awaryjny,
  budżet 2 wywołań, walidacja JSON, czyszczenie HTML/linków/fałszywych gwarancji.
- `lib/skill-master.mjs`: indeks 2 016 skilli, wyszukiwanie, wybór 3 skilli do landingu,
  barierki `UNTRUSTED`, ochrona ścieżek.
- `server.mjs`: `/api/ai/status`, `/api/skills/search`, `useAi` w prostym briefie.
- UI: checkbox AI, wyszukiwarka Skill-Master, status modeli w ustawieniach.
- Modele: main `nemotron-3-ultra-550b-a55b`, router `nemotron-3.5-bolt-e4b`,
  alt `nemotron-3.5-super-vl-120b-a12b`.
  Odrzucone po pomiarach: Gemma (404), Mistral Large (168 s), GLM (294 s), Kimi (503).

**Bramki:** 10 testów AI, 7 testów Skill-Master, 1 test treści AI w landingu; live test:
AI (Ultra 550B) wygenerowało landing w 12–20 s z `brand-voice`, `seo`, `article-writing`, bramki 3/3.

**Ograniczenie:** AI dotyczy tylko treści landingu. Nie generuje kodu ani nie czyta repozytoriów.

## Etap 9 — Jakość, research i upload

**Cel:** odpowiedź na „nie wypluwać produktów na szybkość”; jakość jako bramka.

**Artefakty:**

- `lib/research.mjs`: DuckDuckGo Lite, 2 zapytania, 5 wyników, czytanie 3 stron, blokada SSRF.
- `lib/quality.mjs`: 10 bramek, próg 80/100 + bramki krytyczne, krytyka AI.
- `lib/uploads.mjs`: 5 plików × 2 MB, magic bytes, logo do nagłówka.
- `POST /api/projects/quality`: research → porównanie → skille → draft → krytyka → rewrite → ocena.
- `POST /api/projects/:slug/approve`: recenzent i data; eksport zablokowany do zatwierdzenia.
- UI: 7 pól, pliki, wynik jakości, źródła, rekomendacje, zatwierdzenie.

**Bramki:** 4 testy researchu, 5 uploadów, 4 jakości, 1 serwera; live `portfolio-dremaus-v3`:
5 źródeł, 3 skille, Ultra 22,8 s, **100/100**, ciemny hero + indeks + karty, CTA „Napisz”,
Lighthouse **100/100/100** przez HTTP, eksport zablokowany → zatwierdzony → ZIP.

**Ograniczenie:** research to publiczne strony, nie audyt rynku; uploady bez antywirusa.

## Stan obecny

- Testy: **73/73**.
- Skille: **26/26 A** + 2 016 z Skill-Master (opcjonalnie).
- Lighthouse: **100/100/100** strona i panel.
- Przepływ UI sprawdzony na żywym serwerze: 3 pola → projekt → bramki → ZIP.
- Znane długi: dane jawne, sesje w pamięci, brak E2E w CI, trzy profile beta,
  brak licencji open-source.

## Czego ten dokument nie obiecuje

- Nie jest gwarancją bezpieczeństwa hosta.
- Nie zastępuje przeglądu prawnego ani DPO.
- Nie ukrywa, że część profili jest beta.
