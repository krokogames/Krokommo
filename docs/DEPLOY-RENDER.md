# Nasazení na Render

`render.yaml` připravuje jeden Render web service, který servíruje React klienta i API na stejné adrese, a jednu PostgreSQL databázi.

## Předpoklady

- Repozitář `krokogames/Krokommo` musí být pro Render čitelný. Pokud je soukromý, Render potřebuje GitHub App s oprávněním **Contents: Read**.
- `render.yaml` je zatím na větvi PR #1. Pro Blueprint nasazení slouč PR #1 do `main`. Pro okamžité testování bez sloučení můžeš v Render dashboard vybrat větev PR #1 a použít ruční nastavení níže.

## Blueprint nasazení

1. Vytvoř účet na [Render](https://render.com).
2. Připoj GitHub účet a povol přístup k repozitáři `krokogames/Krokommo`.
3. V dashboard zvol **New > Blueprint**.
4. Vyber repozitář `krokogames/Krokommo` a větev `main`.
5. Render najde `render.yaml` a vytvoří:
   - web service `krokommo`,
   - PostgreSQL databázi `krokommo-db`.
6. Po dokončení otevři `https://krokommo.onrender.com/api/health` a potom `https://krokommo.onrender.com`.

## Ruční nastavení web service

Pokud chceš nasadit přímo větev PR #1:

- **Build Command:**
  ```bash
  npm ci --include=dev && npm run build -w @krokommo/shared && npm run build -w @krokommo/server && npm run build -w @krokommo/client
  ```
- **Start Command:**
  ```bash
  node apps/server/dist/index.js
  ```
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  - `NODE_ENV=production`
  - `PORT=3000`
  - `JWT_SECRET`: vygeneruj dlouhý náhodný řetězec
  - `CLIENT_URL=https://krokommo.onrender.com`
  - `DATABASE_URL`: connection string z vytvořené PostgreSQL databáze

## Admin panel

Po nasazení otevři `/admin` a přihlas se běžným uživatelským účtem. Admin oprávnění se nastaví v databázi:

```sql
UPDATE users SET is_admin = TRUE WHERE username = 'tvoje_prihlasovaci_jmeno';
```

Admin panel umožňuje měnit hodiny rotace obchodu, herní nastavení a editovat JSON katalogu předmětů. Sekce **Přehled zabezpečení** zobrazuje read-only stav JWT, hashování hesel, admin autorizace, API klíčů, rate limitů, bezpečnostních hlaviček a nakonfigurovaných platebních webhooků. Secrety, hashe hesel, API secrety a platební credentials se v tomto admin přehledu nezobrazují. Platební credentials a serverová tajemství se konfigurují pouze v environment proměnných; vlastní API klíče si hráč spravuje v menu **API a zabezpečení**.

## PayPal a GoPay platby

Platební modul je ve výchozím stavu vypnutý. Pro jeho zapnutí vytvoř aplikaci v [PayPal developer dashboard](https://developer.paypal.com/) a merchant účet v [GoPay dokumentaci](https://doc.gopay.com/en/). Credentials nikdy nekomituj do repozitáře ani neposílej do chatu.

V Render dashboardu web service nastav tyto environment variables:

- `PUBLIC_URL=https://krokommo.onrender.com`
- `PAYPAL_ENV=sandbox` pro testování nebo `live` pro ostrý provoz; `PAYPAL_ENABLED=true` zapne provider automaticky při startu
- `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` a `PAYPAL_WEBHOOK_ID` z PayPal aplikace
- `GOPAY_ENV=test` pro testování nebo `production` pro ostrý provoz; `GOPAY_ENABLED=true` zapne provider automaticky při startu
- `GOPAY_CLIENT_ID`, `GOPAY_CLIENT_SECRET` a `GOPAY_GO_ID` z GoPay účtu

Volitelně lze nastavit `PAYPAL_RETURN_URL`, `PAYPAL_CANCEL_URL`, `GOPAY_RETURN_URL` a `GOPAY_NOTIFY_URL`. Výchozí návratové URL směřují na herní klienta.

V admin panelu na `/admin` lze po aplikaci migrace zapnout nebo vypnout již nakonfigurované providery, upravit odměny balíčků a nastavit ne-secret parametry providerů. Pro PayPal lze změnit sandbox/live režim a return/cancel URL; pro GoPay test/production režim a return/notification URL. `PAYPAL_ENABLED` a `GOPAY_ENABLED` nastavují výchozí stav při prvním spuštění; pozdější změny v admin panelu se ukládají do databáze. API credentials, client ID, webhook ID a GoID se v admin panelu nezobrazují ani neukládají a zůstávají pouze v environment proměnných Render. Změna odměny balíčku neovlivní platby, které už byly vytvořeny.

Rubínové balíčky používají stejné ověřené PayPal/GoPay platby jako zlaté balíčky. Předmět lze v obchodě koupit za zlato nebo rubíny; volitelné `rubyPrice` v JSON předmětu přepíše výchozí přepočet ze zlaté ceny. Trénink lze předčasně dokončit za 5 rubínů a úkol v hospodě za 3 rubíny. Odměny a item dropy se stále vyzvedávají obvyklým claim/complete akcemi. Migrace `028_premium_rubies` přidá zůstatek rubínů a typ odměny plateb; ostré rubínové platby zůstávají vypnuté do nastavení provider credentials.

Pro externí herní integrace lze v menu **API a zabezpečení** vytvořit vlastní API klíče s scopes `game:read` a `game:write`. Secret se zobrazí pouze jednou a databáze ukládá jeho hash. API klíče fungují pouze pro `/api/game`; admin, platby, správa klíčů a WebSocket vyžadují JWT. Migrace `029_api_keys` přidá tabulku klíčů. Kompletní route, rate limity a bezpečnostní pravidla jsou v [API.md](API.md).

Pro PayPal nastav webhook `https://krokommo.onrender.com/api/payments/webhooks/paypal` a událost `PAYMENT.CAPTURE.COMPLETED`. Pro GoPay nastav notification URL `https://krokommo.onrender.com/api/payments/webhooks/gopay`. Webhook URL musí být veřejná HTTPS adresa nasazené služby; z vývojového sandboxu se žádný tunnel nevytváří.

Po sloučení změn spusť migraci v Render shellu nebo lokálně s nastaveným `DATABASE_URL`:

```bash
npm run db:migrate
```

Odměna se připíše pouze po ověření platby u providera. PayPal webhook se ověří podpisem a GoPay notifikace se ověří zpětným dotazem na stav platby. Před ostrým provozem proveď test v sandboxu a teprve potom explicitně zapni produkční credentials.

## Free tier omezení

Podle [Render free dokumentace](https://render.com/docs/free):

- Free web service usne po 15 minutách bez aktivity; první požadavek trvá přibližně minutu.
- Free PostgreSQL databáze vyprší 30 dní po vytvoření a nepodporuje zálohy.
- Workspace má 750 free instance hodin měsíčně.
- Free instance nejsou určené pro produkci.

Pro delší testování je vhodné použít placený Compute plan nebo externí PostgreSQL.

## Další dokumentace

- [Render Blueprint spec](https://render.com/docs/blueprint-spec)
- [Render free tier](https://render.com/docs/free)
