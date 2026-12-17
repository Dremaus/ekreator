# eKreator – PRD

Stan na 2026-12-17, kod `main` z 2026-12-06 (`135c5ac`) · autor: Dremaus · szkic do przeglądu

## Cel produktu i zakres

eKreator prowadzi od opisu firmy do sprawdzonej strony lub szkieletu aplikacji: opis, research, treść, kontrola jakości, zatwierdzenie przez człowieka i plik ZIP. Działa na komputerze operatora.

**Problem:** generatory stron dają w minutę tekst bez źródeł, z pustymi hasłami i zmyślonym kontaktem. Poprawianie trwa dłużej niż pisanie.

**Poza zakresem:** hosting i domeny, edytor „przeciągnij i upuść”, sklep, konta klientów, pisanie całego kodu aplikacji przez AI, publikacja bez zatwierdzenia.

## Użytkownicy i role

| Użytkownik | Czego potrzebuje | Dostęp |
| --- | --- | --- |
| Operator (właściciel) | Szybko przygotować dobrą stronę lub nowy projekt | Panel na PIN |
| Recenzent | Ocenić treść przed oddaniem | Wpisywany przez operatora; osobnego konta nie ma |
| Klient końcowy | Gotowa strona | Dostaje ZIP lub wdrożoną stronę |

## Wymagania funkcjonalne

| ID | Wymaganie | Kryterium akceptacji | Stan |
| --- | --- | --- | --- |
| FR-01 | Opis projektu | Siedem pól; zmyślony kontakt jest odrzucany | zrobione |
| FR-02 | Pliki klienta | Do 5 plików po 2 MB; logo trafia na stronę | zrobione |
| FR-03 | Research | Co najmniej 3 publiczne źródła; inaczej proces się zatrzymuje | zrobione |
| FR-04 | Porównanie | Co najmniej 2 wzorce i 2 wnioski ze wskazanych źródeł | zrobione |
| FR-05 | Treść strony | Szkic, ocena i najwyżej jedna poprawka przez model | zrobione |
| FR-06 | Bramki jakości | Od 80 na 100 punktów i wszystkie warunki krytyczne | zrobione |
| FR-07 | Zatwierdzenie | Bez recenzenta i daty nie ma pliku ZIP | zrobione |
| FR-08 | Etapy projektu | Do 14 etapów zależnie od rodzaju, każdy z dowodem wykonania | zrobione |
| FR-09 | Rodzaje projektów | Usługa Node, PWA i strona gotowe; trzy pozostałe dopracowane albo usunięte | częściowo – 3 stabilne, 3 w wersji beta |
| FR-10 | Edycja treści w panelu | Poprawa tekstu i ponowna kontrola bez nowego projektu | nie zaczęte (propozycja) |
| FR-11 | Podgląd na telefonie | Podgląd 375 px przed zatwierdzeniem | nie zaczęte (propozycja) |
| FR-12 | Kopia z panelu | Pobranie i przywrócenie wszystkich projektów | nie zaczęte |

## Wymagania niefunkcjonalne

| ID | Wymaganie | Stan |
| --- | --- | --- |
| NFR-01 | Start bez instalowania bibliotek | zrobione |
| NFR-02 | Dane na dysku operatora, bez telemetrii | zrobione; opis i źródła trafiają do modelu online, projekty leżą na dysku niezaszyfrowane |
| NFR-03 | Research nie sięga do sieci domowej | zrobione |
| NFR-04 | Komendy projektu uruchamiane w odizolowanym środowisku | nie zaczęte – dziś działa tylko zaufany kod operatora |
| NFR-05 | Testy przeglądarkowe i dostępności w CI | nie zaczęte |
| NFR-06 | Panel nie jest wystawiony do internetu | zasada; nie jest wdrożony pod adresem `dremauslab.pl/ekreator/` |

## Rola asystenta Versus

eKreator łączy się z modelami bezpośrednio, według tych samych ról co Versus. Versus nie jest podłączony. Propozycja: przejść na token Versus, gdy ruszy pierwszy podłączony produkt. Zostanie wtedy jeden klucz i jeden limit. Potrzebne skille dostarcza [Skill Master](https://github.com/Dremaus/Skill-Master/blob/main/docs/PRD.md).

## Dane i prawo

- Nie wpisywać danych osobowych klientów do opisu, dopóki model działa na dostępie próbnym.
- Tekst z cudzych stron służy jako źródło, nie do kopiowania.
- Repozytorium jest publiczne, ale nie ma licencji. Inni mogą je obejrzeć, nie mogą go używać.

## Technologia

Node 20+ bez zależności npm, pliki na dysku, dziennik z łańcuchem skrótów SHA-256, modele NVIDIA NIM.

## Zastosowanie i mierniki

Cennika nie ma. Propozycja: używać do stron dla klientów i własnych produktów, zamiast sprzedawać sam program.

| Miernik | Cel (propozycja) |
| --- | --- |
| Strony oddane prawdziwym klientom | 3 |
| Czas od opisu do zatwierdzenia | poniżej 60 minut pracy człowieka |
| Zdania poprawione ręcznie | poniżej 30% |
| Zmyślone fakty po zatwierdzeniu | 0 |

## Ryzyka

| Ryzyko | Co robimy |
| --- | --- |
| Ocena 100/100 nie oznacza dobrej strony | Decyduje recenzent; sprawdzamy na prawdziwych klientach |
| Model lub wyszukiwarka przestanie działać | Model zapasowy; research zatrzymuje się z komunikatem |
| Szeroki zakres: strony i sześć rodzajów aplikacji | Skupić się na stronach; wersje beta zamrozić |

## Etapy

1. **Decyzja:** czy eKreator ma zarabiać. Repozytorium nie miało zmian od 6 grudnia.
2. **Jedna prawdziwa strona** od opisu do oddania, z pomiarem czasu.
3. **Poprawki z tej próby:** edycja treści, podgląd na telefonie, testy w CI.
4. **Trzy strony dla klientów**, potem decyzja o cenie lub zamknięciu.

## Otwarte pytania

| Pytanie | Kto decyduje |
| --- | --- |
| Narzędzie wewnętrzne czy produkt? | właściciel (propozycja: wewnętrzne) |
| Licencja otwarta czy repozytorium prywatne? | właściciel |
| Usunąć trzy rodzaje projektów w wersji beta? | właściciel |

## Źródła

`README.md`, `docs/QUALITY.md`, `docs/AI.md`, `docs/DEBT.md`, `docs/QA.md`.
