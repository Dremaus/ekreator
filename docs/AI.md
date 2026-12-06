# AI i Skill-Master w eKreatorze

Tryb AI jest **opcjonalny** i służy do jednego zadania: wzbogacenia treści landingu
(`static-web`). Nie generuje kodu, nie analizuje repozytoriów i nie udaje agenta.

Orkiestracja jest przeniesiona z `Edge-llm`: role modeli, najpierw reguły, potem klasyfikator,
budżet, fallback tylko przy braku modelu i traktowanie treści zewnętrznej jako niezaufanej.

## Role modeli (NVIDIA NIM)

| Rola | Model | Rola w eKreatorze | Uwagi z testu |
| --- | --- | --- | --- |
| `router` | `nvidia/nemotron-3.5-bolt-e4b` | klasyfikacja, gdy brak rodzaju | mały **celowo** — router ma być tani |
| `main` | `nvidia/nemotron-3-ultra-550b-a55b` | treść landingu | ~13–20 s, poprawny JSON, najlepsza jakość |
| `alt` | `nvidia/nemotron-3.5-super-vl-120b-a12b` | szybki zapas jakościowy | ~7 s, poprawny JSON |
| `code` | `bigcode/starcoder2-15b` | zarezerwowane na kod | nieużywane w v1 |
| `long` | `nvidia/nemotron-3-ultra-550b-a55b` | długi brief | ten sam model, inny budżet |
| `vision` | `nvidia/nemotron-3.5-super-vl-120b-a12b` | zarezerwowane na obrazy | nieużywane w v1 |

Modele można nadpisać zmiennymi `NVIDIA_MODEL_<ROLA>`.

### Odrzucone modele (pomiar na tym koncie)

| Model | Wynik | Powód |
| --- | --- | --- |
| `google/gemma-3-12b-it` | HTTP 404 | funkcja niedostępna dla konta |
| `google/gemma-3-4b-it` | HTTP 404 | j.w. |
| `nvidia/nemotron-3.5-lightning-30b-a3b` | 16,5 s, `content: null` | cała odpowiedź w `reasoning_content`, urwane na limicie |
| `mistralai/mistral-large-4-1t-a52b` | 168 s, `content: null` | za wolne i nadal reasoning |
| `z-ai/glm-5.3-flash` | 294 s | za wolne dla interaktywnego tworzenia |
| `moonshotai/kimi-k3.1-pro` | HTTP 503 | przeciążony router |

Wniosek: lista `/v1/models` nie oznacza, że model jest wdrożony dla konta. Dlatego runner
ma fallback na 404/400 i nie ponawia 401/403/429.

## Przepływ

```text
brief (3 pola)
  → reguły: strona → main; długi brief → long; kod w opisie → alt
  → (opcjonalnie) router, gdy brak rodzaju
  → model: main → alt (maks. 2 wywołania)
  → walidacja JSON i czyszczenie treści
  → szablon landingu (albo deterministyczny fallback)
```

- **Budżet:** draft: 2 wywołania (main → alt), 60 s na główny, 30 s na zapasowy.
  Pipeline jakości dokłada research, porównanie (router/Bolt) i krytykę (router/Bolt);
  rewrite jest tylko przy ocenie < 85 lub uwagach.
- **Brak cichego retry:** 401/403/429 kończą próbę; 404/400 przełączają model.
- **Walidacja:** wymagany opis ≥ 20 znaków, maks. 3 sekcje, limity długości.
- **Czyszczenie:** usuwa HTML, linki i fałszywe gwarancje („gwarantowany”, „100%”, „najlepszy”).
- **Fallback:** każdy błąd AI tworzy projekt z szablonu; AI nie blokuje pracy.

## Skill-Master

eKreator czyta indeks `catalog/skills.json` z lokalnego klonu
[Skill-Master](https://github.com/Dremaus/Skill-Master) (2 016 skilli). Nie kopiuje repo.

- Wybór do landingu: `brand-voice`, `seo`, `article-writing` (priorytet), potem trafienia
  w tagi `writing`, `marketing`, `brand`, `seo`, `design`, `content`.
- Maks. 3 skille, do 1 200 znaków fragmentu każdy.
- Treść skilla trafia do promptu w barierkach `<<<UNTRUSTED ...>>>` i jest jawnie oznaczona
  jako dane, nie polecenia (wzorzec z `Edge-llm`).
- Brak pliku nie blokuje skilla: używany jest opis z indeksu.
- Ścieżki są ograniczone do katalogu Skill-Master; `..` jest odrzucane.

W panelu: **Zaawansowane → Skille → Skill-Master** — wyszukiwanie po indeksie.

## Konfiguracja

```powershell
$env:NVIDIA_API_KEY = (Get-Content "C:\Users\witek\API nvidia.txt" -Raw).Trim()
$env:SKILL_MASTER_DIR = "C:\Users\witek\Skill-Master"
$env:EKREATOR_ADMIN_PIN = "246810"
.\start.cmd
```

- Klucz **nigdy** nie trafia do repo, przeglądarki ani logów.
- `start.cmd` może wczytać `nvidia.key` z katalogu repo (plik jest w `.gitignore`).
- Jeśli `SKILL_MASTER_DIR` nie jest ustawiony, AI działa bez skilli, a panel pokazuje
  „Skill-Master niedostępny”.

## Klucz

Klucz przekazany w czacie jest jawny — **unieważnij go** i wygeneruj nowy. Nowy trzymaj
w pliku poza repo lub w zmiennej środowiskowej. eKreator nie zapisuje klucza w `data/`,
`forge.json` ani w ledgerze.

## Prywatność

Włączenie „Wzbogać treść przez AI” wysyła do NVIDIA:
nazwę, opis briefu i fragmenty maks. 3 skilli. Checkbox jest **domyślnie wyłączony**.
Bez zaznaczenia nic nie wychodzi poza lokalny serwer.

## Czego AI nie robi

- Nie generuje kodu ani plików projektu — robi to deterministyczny silnik.
- Nie czyta GitHubowego repo Fleet Tech ani innych repozytoriów.
- Nie gwarantuje poprawności treści; to szkic do redakcji.
- Nie zapisuje klucza i nie loguje promptów.
