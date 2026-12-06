# Bezpieczeństwo eKreatora

## Model

Jedna instalacja, jeden operator, dane lokalne. Brak rejestracji, chmury i telemetrii.
Panel chroni przed przypadkowym dostępem i prostymi atakami z przeglądarki, ale nie jest
systemem wieloużytkownikowym.

## Kontrole

| Obszar | Mechanizm |
| --- | --- |
| Logowanie | PIN 6–12 cyfr z env; porównanie w stałym czasie |
| Limit prób | 5 błędów / 10 min / IP; odpowiedź 429 z `Retry-After` |
| Sesja | token 256-bit w pamięci; cookie `HttpOnly`, `SameSite=Strict`, `Path=/`; `Secure` za flagą |
| CSRF | token per sesja wymagany przy mutacjach (`x-csrf-token`) |
| Origin | cross-site `Origin`/`Sec-Fetch-Site` odrzucane przy logowaniu i tworzeniu projektu |
| CSP | `default-src 'self'`, brak `unsafe-inline`/`unsafe-eval`, `frame-ancestors 'none'` |
| Nagłówki | `nosniff`, `DENY`, `no-referrer`, `Permissions-Policy` |
| Ścieżki | brak endpointu plików; projekty tylko po walidowanym slugu; dane w `EKREATOR_DATA` |
| Strony chronione | `/admin` sprawdza sesję; `admin.html` nie jest serwowany bezpośrednio |
| Błędy | 500 bez stack trace; log tylko metody i ścieżki |
| Sekrety | PIN i dane tylko po stronie serwera; brak sekretów w repo |
| AI | klucz tylko w env; wywołanie serwerowe; zgoda checkboxem; brak logowania promptów |
| Skill-Master | treść skilli jako UNTRUSTED; ścieżki ograniczone do katalogu |
| Research | tylko HTTP(S), blokada localhost i sieci prywatnych, limity stron | 
| Uploady | allowlista typów, magic bytes, 5 × 2 MB, płaskie nazwy |

## Granice zaufania

1. **Bramki wykonują komendy** z `forge.json` wygenerowanego projektu. To zaufany kod operatora.
   Nie uruchamiaj projektów z nieznanego źródła.
2. **Dane nie są szyfrowane w spoczynku.** Katalog `EKREATOR_DATA` trzeba chronić uprawnieniami
   systemu plików i kopiami.
3. **Sesje są w pamięci.** Restart unieważnia logowania; to celowe uproszczenie.
4. **Jeden proces.** Brak klastra i współdzielonego store sesji.
5. **`EKREATOR_TRUST_PROXY`** włącza `X-Forwarded-For`. Ustawiaj tylko za zaufanym proxy;
   inaczej klient może podszyć IP i wpłynąć na limit prób.
6. **Brak MFA, resetu hasła i ról.** PIN jest jedynym sekretem; zmiana wymaga restartu z nowym env.
7. **Brak rate limitingu poza logowaniem.** Panel jest lokalny; przy publicznym wystawieniu
   dodaj limit na proxy.
8. **AI wysyła brief do NVIDIA.** Tylko po zaznaczeniu checkboxa. Klucz zostaje na serwerze,
   ale dane opuszczają komputer — nie wpisuj sekretów ani danych osobowych.
9. **Skille są niezaufane.** Fragmenty Skill-Master trafiają do promptu jako dane w barierkach;
   eKreator ich nie wykonuje.

## Wdrożenie produkcyjne

- HTTPS przez Caddy/Traefik, `EKREATOR_SECURE_COOKIE=true`.
- Kontener non-root, `read_only`, `tmpfs /tmp`, wolumen na dane.
- Port aplikacji publikowany wyłącznie na `127.0.0.1` albo do sieci wewnętrznej.
- PIN co najmniej 8 cyfr, przechowywany w sekretach, nie w repo.
- Backup wolumenu i test odtworzenia.
- Aktualizacje przez nowy obraz + health check; rollback do poprzedniego tagu.

## Zgłaszanie

Problemy zapisuj w `docs/DEBT.md` z komendą odtworzenia i oczekiwanym zachowaniem.
Nie dołączaj PIN-u, danych projektów ani sekretów.
