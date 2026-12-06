# Wdrożenie eKreatora

## Wariant 1 — lokalnie

```powershell
$env:EKREATOR_ADMIN_PIN="246810"
npm start
```

Domyślnie `127.0.0.1:7318`. Dane w `./data`.

## Wariant 2 — Docker + Caddy

1. Utwórz plik `.env` z PIN-em (nie commituj go):

```bash
EKREATOR_ADMIN_PIN=zmien-mnie-na-8-cyfr
```

2. Zbuduj i uruchom:

```bash
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:7318/api/health
```

3. Caddy na hoście:

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile   # podmień kreator.example.com
sudo systemctl reload caddy
```

Caddy robi TLS i przekazuje `X-Forwarded-For`. Dlatego w compose są:

- `EKREATOR_SECURE_COOKIE=true` — cookie tylko po HTTPS,
- `EKREATOR_TRUST_PROXY=true` — limit prób per realne IP.

Jeśli nie używasz proxy, ustaw oba na `false`.

## Backup

Dane to wolumen `ekreator-data` (projekty, archiwum, ledger, dowody).

```bash
docker run --rm \
  -v ekreator_ekreator-data:/data \
  -v "$PWD/backups":/backup \
  alpine tar czf /backup/ekreator-$(date +%F).tar.gz -C /data .
```

Test odtworzenia na osobnym wolumenie before uznania kopii za działającą.

## Aktualizacja

```bash
git pull --ff-only
docker compose build --pull
docker compose up -d
curl -fsS http://127.0.0.1:7318/api/health
```

Restart unieważnia sesje w pamięci. Zaloguj się ponownie.

## Rollback

1. `git checkout <poprzedni-commit>`
2. `docker compose build`
3. `docker compose up -d`
4. health check + logowanie

Dane w wolumenie nie są cofane razem z obrazem. Jeśli zmiana dotyczyła formatu danych,
odtwórz backup sprzed migracji.

## Hardening

- PIN 8+ cyfr, tylko w sekretach.
- Port aplikacji wyłącznie na `127.0.0.1` lub sieci wewnętrznej.
- Kontener `read_only`, `tmpfs /tmp`, non-root (już w obrazie).
- Osobny użytkownik systemowy do `docker compose`, jeśli host jest współdzielony.
- Monitoring health check i miejsca na dysku.
- Kopia przed każdą aktualizacją.

## Czego ten wariant nie robi

- Nie ma automatycznego TLS w aplikacji (robi to proxy).
- Nie ma klastra ani współdzielonych sesji.
- Nie ma szyfrowania danych w spoczynku.
- Nie ma UI do backupu; kopia jest operacją systemową.
