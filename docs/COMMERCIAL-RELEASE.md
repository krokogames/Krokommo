# Komerční release checklist

Tento dokument popisuje přípravu zdrojového kódu Krokommo k komerční distribuci. Neobsahuje žádná skutečná credentials.

## Provedený základní audit

- `npm audit --audit-level=high`: 0 vulnerabilities.
- Produkční konfigurace odmítá chybějící, krátké a známé výchozí JWT secrety.
- Docker Compose neobsahuje výchozí databázové heslo ani výchozí JWT secret; obě hodnoty jsou povinné environment variables.
- WebSocket omezuje příchozí události na 30 za socket za minutu a velikost zprávy na 16 KiB.
- Admin panel obsahuje read-only přehled zabezpečení bez secretů a hashů.
- Lokální mock E2E testy pokrývají HTTP tok PayPal a GoPay, duplicitní notifikace, neplatný webhook a nesoulad částky; skutečná provider API se nevolá.

## Obsah komerčního balíčku

- Zdrojový kód klienta, serveru a sdíleného balíčku.
- PostgreSQL migrace a dokumentace nasazení.
- Anglická a česká dokumentace a překlady rozhraní.
- Testy, CI konfigurace a `.env.example` bez skutečných tajemství.

## Manuální kroky před distribucí

- [ ] Vybrat licenci a doplnit soubor `LICENSE`; licenci nevybírá automaticky tento repozitář.
- [ ] Nastavit produkční doménu, HTTPS a vhodný placený hosting plán; výchozí Render konfigurace používá free plán a ukázkovou doménu.
- [ ] Nastavit silný `JWT_SECRET` a trvalé `DATABASE_URL` v zabezpečeném secret store nebo hosting dashboardu.
- [ ] Nastavit PayPal a GoPay credentials a veřejné HTTPS webhook URL přímo u providerů a na nasazené službě.
- [ ] Provést sandbox E2E testy plateb u skutečných providerů, duplikátních notifikací, zrušení a připsání odměn před ostrým provozem; lokální mock testy tuto manuální kontrolu nenahrazují.
- [ ] Nastavit zálohy a postup obnovy databáze.
- [ ] Nastavit monitoring, logování a alarmování.
- [ ] Pro více serverových instancí naplánovat sdílený rate limiter, například Redis; aktuální limiter je pouze v paměti procesu.
- [ ] Zvážit ověření e-mailu, moderaci obsahu a další produkční požadavky podle cílového nasazení.
- [ ] Provést finální bezpečnostní audit a otestovat čistou instalaci z distribuovaného balíčku.

## Ověření před release

```bash
npm test
npm run typecheck
npm run build
npm audit --audit-level=high
git diff --check
```

Samotné sloučení pull requestu není certifikací produkční připravenosti. Manuální kroky výše musí dokončit majitel nasazení před komerční distribucí nebo ostrým provozem.
