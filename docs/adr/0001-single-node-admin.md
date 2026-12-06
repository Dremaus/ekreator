# ADR-0001 — Jeden proces Node + statyczny panel

**Data:** 2026-12-06
**Status:** przyjęty

## Kontekst

eKreator to narzędzie dla jednego operatora, uruchamiane lokalnie lub na małym VPS.
Panel administracyjny musi tworzyć projekty na dysku, uruchamiać bramki i wydawać ZIP.
Nie ma potrzeby na konta, multi-tenant ani osobną bazę użytkowników.

## Decyzja

Jeden proces Node 20+ obsługuje:

- stronę produktu (`/`),
- logowanie PIN (`/login`),
- panel (`/admin`),
- API projektów (`/api/*`),
- sesje, CSRF i limit prób.

Frontend to statyczne HTML/CSS/JS bez frameworka i bez build stepu.
Dane trzyma `ProjectStore` w `EKREATOR_DATA`.

## Alternatywy

- **Osobny backend + SPA (React/Vite):** odrzucone — build, zależności i dwa procesy
  bez beneficjenta przy jednym operatorze.
- **Gotowy panel admina (np. AdminJS):** odrzucony — ciężka zależność i własny model danych.
- **Tylko CLI:** odrzucone — użytkownik prosił o stronę i panel.

## Konsekwencje

Pozytywne: zero zależności, szybki start, brak supply chain, prosty deploy jednym kontenerem.
Negatywne: własne sesje, routing i UI do utrzymania; brak gotowych komponentów.

## Bezpieczeństwo

PIN + sesja w pamięci + CSRF + CSP. Panel jest dla jednego operatora; nie jest systemem
wieloużytkownikowym. Granice: [`../../SECURITY.md`](../../SECURITY.md).
