# Jakość: research, porównanie, skille, ocena

eKreator nie jest generatorem „na sekundę”. Nowy projekt jakościowy przechodzi poniższy proces.

## 1. Brief

Wymagane: nazwa, problem (min. 20 znaków), odbiorca, oferta, wyróżniki, ton i prawdziwy kontakt
(e-mail, telefon albo HTTPS). Placeholdery (`twojadomena`, `example.com`) są odrzucane.

## 2. Research

- Provider: **DuckDuckGo Lite** (`lite.duckduckgo.com/lite`), bez klucza i bez logowania.
- Dwa zapytania z briefu, do 5 wyników.
- Czytane są maks. 3 publiczne strony (HTTP/HTTPS), 200 KB i 2 500 znaków na stronę.
- Blokowane są localhost, sieci prywatne, link-local i `file://` (ochrona SSRF).
- Wymagane minimum **3 źródła**; inaczej proces kończy się błędem, nie pustym projektem.

## 3. Porównanie

Model NVIDIA (szybki model JSON) dostaje brief i źródła w barierkach `UNTRUSTED`.
Zwraca: podsumowanie, wzorce, luki, rekomendacje i źródła. Wynik jest zapisywany
w `docs/RESEARCH.md`.

## 4. Skille

Zawsze minimum **2 skille** z lokalnego Skill-Master. Dla landingu priorytet mają
`brand-voice`, `seo`, `article-writing`; reszta z tagów `writing`, `marketing`, `brand`,
`seo`, `design`, `content`. Fragmenty trafiają do promptu jako dane, nie polecenia.

## 5. Draft i poprawa

- Draft: **Nemotron 3 Ultra 550B**.
- Krytyka: szybki model JSON (ocena 0–100, lista uwag).
- Jeśli ocena < 85 lub są uwagi, następuje **jeden rewrite** z uwagami.
- Treść jest czyszczona z HTML, linków i fałszywych gwarancji.

## 6. Bramki jakości

| Bramka | Warunek | Krytyczna |
| --- | --- | --- |
| Research | min. 3 źródła | tak |
| Porównanie | min. 2 wzorce i 2 rekomendacje | tak |
| Skille | min. 2 | tak |
| Sekcje | min. 3 | tak |
| Sekcje dokończone | każda ≥ 60 znaków i koniec zdania | tak |
| Brak placeholderów | brak „szkielet”, „uzupełnij”, „wersja 0.1” | tak |
| Kontakt | prawdziwy e-mail/telefon/URL | tak |
| Gwarancje | brak „gwarantowany”, „100%”, „najlepszy” | tak |
| Opis | 80–420 znaków | nie |
| Czytelność | średnio ≤ 30 słów/zdanie | nie |
| CTA | 3–40 znaków, bez e-maila i wielokropka | nie |

Wynik to 0–100. Próg zaliczenia: **80/100 i wszystkie bramki krytyczne**.

## 7. Zatwierdzenie i eksport

- Projekt powstaje nawet jako draft, ale **eksport jest zablokowany**.
- Po zaliczeniu jakości operator wpisuje recenzenta; dopiero wtedy ZIP jest dostępny.
- Recenzent i data są zapisywane w `state.json` i widoczne w panelu.

## 8. Pliki

- Maks. 5 plików, 2 MB każdy, 8 MB łącznie.
- Dozwolone: PNG, JPG, WebP, PDF, TXT, MD, CSV, JSON.
- Walidacja: rozszerzenie, rozmiar, magic bytes; nazwy są spłaszczane.
- Logo (pierwszy obraz lub nazwa z „logo”) trafia do nagłówka strony.
- Pliki lądują w `assets/uploads/` i w ZIP. Nie są wykonywane.

## Ograniczenia

- Research to publiczne strony, nie audyt rynku; źródła mogą być nieaktualne.
- DuckDuckGo Lite może chwilowo ograniczać zapytania.
- Ocena jakości nie jest opinią prawną, podatkową ani gwarancją skuteczności.
- Uploady nie przechodzą przez antywirusa; to allowlista typów i magic bytes.
- AI może się mylić; recenzent jest ostatnią bramką.
