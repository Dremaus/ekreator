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

Opcjonalne AI i Skill-Master:

```powershell
$env:NVIDIA_API_KEY = (Get-Content "C:\path\to\nvidia.key" -Raw).Trim()
$env:SKILL_MASTER_DIR = "C:\path\to\Skill-Master"
.\start.cmd
```

Bez ustawionego PIN-u serwer wygeneruje tymczasowy PIN i wypisze go w konsoli. Po restarcie
taki PIN się zmienia — do stałej pracy ustaw `EKREATOR_ADMIN_PIN`.

Wejścia:

- `/` — strona produktu,
- `/login` — logowanie PIN,
- `/admin` — panel administratora (wymaga sesji),
- `/admin#project/panel-demo` — deep link do projektu; po logowaniu wraca do tego projektu.

## Tryb jakości (domyślny)

eKreator nie tworzy projektu „na sekundę”. Nowy projekt przechodzi pełny proces:

1. **Brief** — nazwa, problem, odbiorca, oferta, wyróżniki, ton, prawdziwy kontakt.
2. **Research** — DuckDuckGo Lite i publiczne strony; minimum 3 źródła.
3. **Porównanie** — wzorce, luki i rekomendacje na podstawie źródeł.
4. **Skille** — zawsze minimum 2 z Skill-Master.
5. **Draft** — NVIDIA Nemotron 3 Ultra 550B.
6. **Krytyka i poprawa** — ocena, lista uwag, rewrite.
7. **Bramki jakości** — research, porównanie, skille, 3 sekcje, kontakt, brak fałszywych gwarancji, czytelność.
8. **Zatwierdzenie** — recenzent i data; dopiero wtedy eksport ZIP.

Pliki opcjonalne: logo, PDF, TXT, MD, CSV, JSON — maks. 5 plików po 2 MB. Logo trafia do nagłówka strony.

## AI, research i Skill-Master

Tryb jakości **zawsze** używa AI, researchu i skilli. Nie ma checkboxa „dodaj AI” — to część procesu.

- role modeli jak w `Edge-llm`: router, main, alt, code, long, vision,
- research: DuckDuckGo Lite + publiczne strony, bez logowania i bez sieci lokalnej,
- porównanie i krytyka: szybki model JSON, draft: Ultra 550B,
- treść skilli w barierkach `UNTRUSTED`,
- eksport zablokowany do zatwierdzenia jakości.

Szczegóły: [`docs/AI.md`](docs/AI.md) i [`docs/QUALITY.md`](docs/QUALITY.md).

## Co jest w panelu

- **Pulpit** — projekty i zamknięte etapy.
- **Nowy projekt jakościowy** — 7 pól, pliki, research, porównanie, ocena.
- **Projekty** — lista z postępem i statusem jakości.
- **Szczegóły** — wynik jakości, źródła researchu, rekomendacje, skille, zatwierdzenie i ZIP.
- **Zaawansowane** — dziennik, 26 skilli, wyszukiwarka Skill-Master, ustawienia.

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
| `NVIDIA_API_KEY` | brak | klucz NVIDIA NIM (tylko env) |
| `NVIDIA_MODEL_MAIN` | `nemotron-3-ultra-550b-a55b` | model draftu |
| `NVIDIA_MODEL_ALT` | `nemotron-3.5-super-vl-120b-a12b` | zapas |
| `SKILL_MASTER_DIR` | brak | lokalny klon Skill-Master |
| `EKREATOR_RESEARCH` | `duckduckgo` | `off` wyłącza research |

Wzór: [`.env.example`](.env.example). Serwer nie wczytuje `.env` automatycznie — ustaw zmienne
w shellu, Dockerze albo systemd.

## Testy i QA

```bash
npm test
# 73/73 pass
```

- 4 testy prostego briefu (mapowanie 3 rodzajów, walidacja, plan),
- 6 testów sesji i PIN-u (blokada, TTL, CSRF),
- 9 testów projektów (tworzenie, bramki, zamknięcie, recenzent, ZIP, archiwum),
- 12 testów serwera (CSP, 401/302, CSRF, pełny przepływ, prosty brief, AI fallback, quality gate, rate limit),
- 4 testy ZIP (CRC32, EOCD, path traversal, `.forge`),
- 8 testów silnika (plany 6 profili, landing, treść AI, szablony, writer, ledger, skille),
- 10 testów AI (walidacja, czyszczenie, gwarancje, role, timeout, fallback modeli, budżet),
- 7 testów Skill-Master (indeks, wyszukiwanie, wybór, priorytet landingowy, barierki, ścieżki),
- 4 testy researchu (parser, encje, SSRF, markdown),
- 5 testów uploadów (magic bytes, limity, nazwy, logo, markdown),
- 4 testy jakości (bramki, research, kontakt, gwarancje).

QA w przeglądarce: jakościowy projekt `dremaus` — research 5 źródeł, 3 skille, Ultra 24 s,
ocena **100/100**, upload logo, eksport zablokowany do zatwierdzenia. Lighthouse panelu:
**100/100/100**.

## Struktura

```text
server.mjs            HTTP, sesje, API, routing stron
lib/
  auth.mjs            PIN, sesje, CSRF, rate limit
  projects.mjs        magazyn projektów, bramki, ZIP, archiwum
  zip.mjs             minimalny ZIP (store) bez zależności
  interview.mjs       20 pytań i profile
  simple.mjs          brief → pełny model
  research.mjs        DuckDuckGo Lite + czytanie stron
  quality.mjs         bramki jakości i krytyka
  uploads.mjs         walidacja i zapis plików
  planner.mjs         14 etapów, bramki per profil
  templates.mjs       6 profili + moduły etapowe
  gates.mjs           runner bramek
  workspace.mjs       init/scaffold/gate/done/verify
  ledger.mjs          append-only + hash chain
  skills.mjs          26 skilli i audyt
  ai.mjs              role modeli NVIDIA + budżet
  skill-master.mjs    indeks i wybór skilli z Skill-Master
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
| POST | `/api/projects/simple` | szybki szkielet (bez jakości) |
| POST | `/api/projects/quality` | research + porównanie + skille + ocena |
| POST | `/api/projects/:slug/approve` | zatwierdzenie jakości przez recenzenta |
| GET | `/api/projects/:slug` | szczegóły, etapy, bramki |
| POST | `/api/projects/:slug/gate` | uruchom bramki etapu |
| POST | `/api/projects/:slug/done` | zamknij etap (recenzent dla manualnych) |
| POST | `/api/projects/:slug/verify` | weryfikuj ledger |
| POST | `/api/projects/:slug/archive` | przenieś do archiwum |
| GET | `/api/projects/:slug/export` | ZIP projektu |
| GET | `/api/skills` | katalog i audyt + Skill-Master |
| GET | `/api/skills/search?q=` | wyszukiwanie w Skill-Master |
| GET | `/api/ai/status` | modele, klucz, Skill-Master |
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
- Research zależy od DuckDuckGo Lite; może być chwilowo ograniczony.
- Uploady są sprawdzane po typie i magic bytes, ale bez antywirusa.
- Ocena jakości jest lokalna i deterministyczna; nie jest audytem prawnym ani gwarancją.
- Eksport projektu jakościowego jest zablokowany do zatwierdzenia przez recenzenta.
- Brak licencji open-source — repo publiczne do wglądu. Dodaj `LICENSE`, jeśli chcesz
  zezwolić na ponowne użycie.

Pełna lista: [`docs/DEBT.md`](docs/DEBT.md).

## Status

- Wersja **0.1.0**, format workspace **v1**.
- Testy **73/73**.
- Skille **26/26 A** + 2 016 z Skill-Master.
- Lighthouse **100/100/100** (strona i panel).
- Ostatni sprawdzony przepływ: brief → research 5 źródeł → 3 skille → Ultra → ocena **100/100** → zatwierdzenie → ZIP.
- `portfolio-dremaus-v3`: ciemny hero, indeks sekcji, karty zakresu, CTA „Napisz”; Lighthouse **100/100/100** przez HTTP.
