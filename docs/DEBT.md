# Długi i ograniczenia eKreatora

## Wysokie

1. **Dane w spoczynku są jawne.** `data/projects` zawiera kod, dokumenty i ledger bez szyfrowania.
   Ochrona to uprawnienia systemu plików i backup, nie kryptografia.
2. **Brak automatycznego E2E i axe w CI.** Panel sprawdzono ręcznie (Lighthouse 100/100/100),
   ale regresja klawiatury lub kontrastu może przejść niezauważona.
3. **Trzy profile beta.** `python-desktop`, `fleet-ops`, `edge-llm` mają szkielet i testy,
   ale nie pełny produkt. Panel pokazuje to jako `beta`.

## Średnie

4. **Sesje w pamięci.** Restart wylogowuje; brak klastra i współdzielonego store.
5. **Jeden operator, brak ról.** PIN jest jedynym sekretem; brak MFA i resetu hasła.
6. **Brak rate limitingu poza logowaniem.** Publiczne wystawienie wymaga limitu na proxy.
7. **Bramki wykonują komendy** z `forge.json`. To zaufany kod operatora; brak sandboxa.
8. **ZIP jest store-only** i ma limit 4 GB. Brak kompresji i strumieniowania.
9. **Brak UI do backupu.** Kopia wolumenu jest operacją systemową.
10. **Brak dziennika operacji administracyjnych** poza ledgerami projektów. Logowanie, archiwizacja
    i eksport nie są osobno auditowane.

## Niskie

11. **CI nie uruchamia Dockera** ani testów przeglądarkowych; sprawdza testy jednostkowe i składnię.
12. **Brak wersji angielskiej i ciemnego motywu.**
13. **Brak licencji open-source.** Repo publiczne do wglądu; ponowne użycie wymaga decyzji właściciela.
14. **Brak migracji formatu `forge.json`.** Wersja 1; zmiana kształtu wymaga nowej wersji.
15. **Brak podpisu artefaktów.** Ledger wykrywa edycję wpisu, nie podmianę całego pliku.
16. **Brak testu 360 px i czytnika ekranu** (NVDA/VoiceOver).
17. **PDF/XML nie są generowane** przez szablony; etap mówi to wprost.
18. **AI dotyczy tylko treści landingu.** Nie generuje kodu, nie czyta repozytoriów i nie
    zastępuje redakcji. Wynik może wymagać poprawek.
19. **Dostępność modeli NVIDIA zmienia się per konto.** Lista `/v1/models` nie gwarantuje
    wdrożenia; runner ma fallback, ale jakość zależy od modelu.
20. **Skill-Master jest indeksem w pamięci.** 2 016 wpisów (~3 MB) wczytuje się przy pierwszym
    użyciu; brak wersjonowania po stronie eKreatora.

## Kolejność spłaty

1. E2E Playwright + axe w CI dla logowania, projektu i bramek.
2. Szyfrowanie danych w spoczynku albo jawny wymóg szyfrowanego wolumenu.
3. Dziennik operacji administracyjnych (login, export, archive) z retencją.
4. Limit mutacji i CSRF rotation.
5. Migracja `forge.json` + wersjonowanie planu.
