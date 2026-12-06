# eKreator

**Lokalna kuźnia aplikacji z panelem administratora.** Brief → plan etapów → szkielet z testami
→ bramki jakości → dowody w ledgerze → eksport ZIP. Bez kont w chmurze, bez telemetrii
i bez zależności npm.

Strona produktu i panel działają z jednego procesu Node. Dane zostają na dysku operatora.

## Szybki start

Wymagania: **Node 20+** (testowane na Node 24). Zero `npm install`.

Najprościej na Windows:

```powershell
cd C:\Users\witek\ekreator
.\start.cmd
```

`start.cmd` wygeneruje PIN, utworzy projekt demo `panel-demo` (jeśli go nie ma) i uruchomi serwer.
PIN wypisze w konsoli.

Ręcznie:

```powershell
$env:EKREATOR_ADMIN_PIN="246810"   # 6–12 cyfr, zmień na własny
npm start
npm run demo                        # opcjonalnie: projekt panel-demo
# http://127.0.0.1:7318
```

Bez ustawionego PIN-u serwer wygeneruje tymczasowy PIN i wypisze go w konsoli. Po restarcie
taki PIN się zmienia — do stałej pracy ustaw `EKREATOR_ADMIN_PIN`.

Wejścia:

- `/` — strona produktu,
- `/login` — logowanie PIN,
- `/admin` — panel administratora (wymaga sesji),
- `/admin#project/panel-demo` — deep link do projektu; po logowaniu wraca do tego projektu.

## Prosty tryb

Domyślnie panel prosi o **3 rzeczy**: nazwę, jedno zdanie o tym, co projekt ma robić, i rodzaj
(strona, aplikacja lokalna, PWA). Jeden przycisk tworzy szkielet, uruchamia bramki startowe
i pokazuje „Pobierz ZIP”.

Pełny brief (20 pytań), etapy, bramki, ledger, skille i ustawienia są pod
**„Zaawansowane”**. Nie zniknęły — po prostu nie przeszkadzają w codziennym użyciu.

## Co jest w panelu

- **Pulpit** — liczba projektów i zamkniętych etapów; ostatnie projekty.
- **Nowy projekt** — 3 pola i jeden przycisk; pełny brief pod „Zaawansowane”.
- **Projekty** — lista z postępem, eksport ZIP.
- **Szczegóły** — prosty widok „Projekt gotowy”, ZIP i rozwijane szczegóły techniczne
  (etapy, bramki, recenzent, weryfikacja ledgera, archiwizacja).
- **Zaawansowane** — dziennik, 26 skilli z audytem, ustawienia.

## Silnik

eKreator zawiera silnik wyprowadzony z etapów SerwisPro, SignalSend, eSkarbonka, OSK Control,
Fleet Tech i edge-llm:

- **20 pytań** w 6 sekcjach,
- **14 etapów** warunkowych (pieniądze, dane, dokumenty, offline, e-mail, telemetria, model lokalny,
  bezpieczeństwo, wdrożenie, przegląd),
- **6 profili**: `node-service`, `pwa-react`, `static-web` (stabilne) oraz `python-desktop`,
  `fleet-ops`, `edge-llm` (beta),
- **26 skilli** z krokami, bramkami i anty-wzorcami,
- **bramki** `cmd`, `files`, `json`, `syntax`, `no-float`, `manual` z kodem wyjścia, timeoutem
  i artefaktem JSON,
- **ledger** append-only z łańcuchem SHA-256 (ciągłość zapisu, nie podpis),
- **eksport ZIP** całego projektu, łącznie z ledgerem i dowodami.

## Bezpieczeństwo

- PIN + sesja w pamięci, cookie `HttpOnly`, `SameSite=Strict`, opcjonalnie `Secure`.
- Limit 5 błędnych prób logowania na 10 minut (per IP).
- CSRF: token per sesja wymagany przy każdej mutacji.
- CSP bez `unsafe-inline` i `unsafe-eval`, `frame-ancestors 'none'`.
- Ścieżki projektów ograniczone do katalogu danych; brak surowego dostępu do plików.
- `admin.html` i `login.html` nie są serwowane jako pliki statyczne — tylko przez trasy z kontrolą sesji.
- Brak rejestracji, ról i multi-tenanta: to panel jednego operatora.

Szczegóły i granice zaufania: [`SECURITY.md`](SECURITY.md).

## Konfiguracja

| Zmienna | Domyślnie | Znaczenie |
| --- | --- | --- |
| `PORT` | `7318` | port HTTP |
| `HOST` | `127.0.0.1` | interfejs nasłuchu |
| `EKREATOR_ADMIN_PIN` | losowy | PIN 6–12 cyfr |
| `EKREATOR_DATA` | `./data` | projekty, archiwum |
| `EKREATOR_SECURE_COOKIE` | `false` | `true` za HTTPS |
| `EKREATOR_TRUST_PROXY` | `false` | `true` tylko za zaufanym proxy |
| `EKREATOR_SESSION_HOURS` | `12` | czas sesji 1–72 h |

Wzór: [`.env.example`](.env.example). Serwer nie wczytuje `.env` automatycznie — ustaw zmienne
w shellu, Dockerze albo systemd.

## Testy i QA

```bash
npm test
# 40/40 pass
```

- 4 testy prostego briefu (mapowanie 3 rodzajów, walidacja, plan),
- 6 testów sesji i PIN-u (blokada, TTL, CSRF),
- 9 testów projektów (tworzenie, bramki, zamknięcie, recenzent, ZIP, archiwum),
- 10 testów serwera (CSP, 401/302, CSRF, pełny przepływ, prosty brief, rate limit),
- 4 testy ZIP (CRC32, EOCD, path traversal, `.forge`),
- 7 testów silnika (plany 6 profili, landing static-web, szablony, writer, ledger, skille).

QA w przeglądarce: logowanie PIN, utworzenie projektu (7 etapów, 19 plików), bramki etapu 0
(**3/3 pass**), zamknięcie etapu, 0 błędów konsoli. Lighthouse: **100/100/100**
(accessibility, best practices, SEO) dla strony i panelu.

## Struktura

```text
server.mjs            HTTP, sesje, API, routing stron
lib/
  auth.mjs            PIN, sesje, CSRF, rate limit
  projects.mjs        magazyn projektów, bramki, ZIP, archiwum
  zip.mjs             minimalny ZIP (store) bez zależności
  interview.mjs       20 pytań i profile
  simple.mjs          3 pola → pełny brief
  planner.mjs         14 etapów, bramki per profil
  templates.mjs       6 profili + moduły etapowe
  gates.mjs           runner bramek
  workspace.mjs       init/scaffold/gate/done/verify
  ledger.mjs          append-only + hash chain
  skills.mjs          26 skilli i audyt
web/
  index.html          strona produktu
  login.html/.js      logowanie PIN
  admin.html/.js      panel administratora
  styles.css          wspólny design system
scripts/
  seed-demo.mjs       projekt demo panel-demo
start.cmd             launcher Windows: PIN + seed + start
tests/                34 testy
docs/                 decyzje, etapy, API, wdrożenie, długi
```

## API panelu

Wszystkie endpointy poza `health`, `session` i `login` wymagają sesji.
Mutacje wymagają nagłówka `x-csrf-token`.

| Metoda | Ścieżka | Opis |
| --- | --- | --- |
| GET | `/api/health` | status publiczny |
| GET | `/api/session` | stan sesji + CSRF |
| POST | `/api/login` | PIN → cookie sesji |
| POST | `/api/logout` | koniec sesji |
| GET | `/api/questions` | pytania i profile |
| GET | `/api/projects` | lista + statystyki |
| POST | `/api/projects` | utwórz z pełnego briefu |
| POST | `/api/projects/simple` | 3 pola → projekt + bramki startowe |
| GET | `/api/projects/:slug` | szczegóły, etapy, bramki |
| POST | `/api/projects/:slug/gate` | uruchom bramki etapu |
| POST | `/api/projects/:slug/done` | zamknij etap (recenzent dla manualnych) |
| POST | `/api/projects/:slug/verify` | weryfikuj ledger |
| POST | `/api/projects/:slug/archive` | przenieś do archiwum |
| GET | `/api/projects/:slug/export` | ZIP projektu |
| GET | `/api/skills` | katalog i audyt |
| GET | `/api/settings` | konfiguracja widoczna dla admina |

Pełny opis: [`docs/API.md`](docs/API.md).

## Wdrożenie

Docker + opcjonalny Caddy:

```bash
export EKREATOR_ADMIN_PIN="zmien-mnie"
docker compose up -d --build
```

Instrukcja, TLS, backup, rollback: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Ograniczenia

- Jeden operator, brak ról i multi-tenanta.
- Sesje w pamięci: restart wylogowuje.
- Dane na dysku są jawne (brak szyfrowania w spoczynku).
- Brak automatycznego E2E/axe w CI; Lighthouse był przebiegiem ręcznym.
- Trzy profile są beta; PDF/XML nie są generowane przez szablon.
- ZIP jest store-only i ma limit 4 GB.
- Brak licencji open-source — repo publiczne do wglądu. Dodaj `LICENSE`, jeśli chcesz
  zezwolić na ponowne użycie.

Pełna lista: [`docs/DEBT.md`](docs/DEBT.md).

## Status

- Wersja **0.1.0**, format workspace **v1**.
- Testy **40/40**.
- Skille **26/26 A**.
- Lighthouse **100/100/100** (strona i panel).
- Ostatni sprawdzony przepływ: 3 pola → projekt → bramki startowe → ZIP.
