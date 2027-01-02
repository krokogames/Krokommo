# Krokommo REST API a zabezpečení

Tento dokument popisuje veřejné herní REST API, správu vlastních API klíčů a bezpečnostní pravidla serveru.

## Základ

- Base URL: `/api`
- Formát požadavků a odpovědí: JSON
- Chráněné routy vyžadují autentizaci.
- Chyby mají tvar `{"error":"kód_chyby"}`.
- WebSocket používá samostatnou JWT autentizaci a API klíče pro něj neplatí.

## Autentizace

### JWT Bearer

Přihlášení a registrace vracejí JWT. Používej ho v hlavičce:

```text
Authorization: Bearer <JWT>
```

JWT je povinný pro admin routy, platební routy, správu API klíčů a WebSocket. Token je podepsaný algoritmem HS256 a má omezenou platnost.

### Vlastní API klíče

API klíče slouží pouze pro externí integrace herních REST rout `/api/game`.

```text
X-API-Key: <API_KEY>
```

- Secret se zobrazí pouze při vytvoření klíče.
- Server ukládá pouze SHA-256 hash secretu, nikdy samotný secret.
- Každý klíč má vlastníka, název, scopes, datum vytvoření, posledního použití a datum zrušení.
- Zrušený klíč okamžitě přestane fungovat.
- API klíč nemůže spravovat sám sebe, admin routy, platby ani WebSocket.

#### Scopes

| Scope | Povolení |
| --- | --- |
| `game:read` | `GET` a `HEAD` routy `/api/game` |
| `game:write` | Ostatní metody rout `/api/game` |

Pro čtení i zápis je potřeba mít oba scopes. Scopes se kontrolují na serveru; klient nemůže sami sobě přidat oprávnění.

## Správa API klíčů

Všechny tyto routy vyžadují JWT Bearer, ne API klíč.

| Metoda | Route | Účel |
| --- | --- | --- |
| `GET` | `/api/security/api-keys` | Seznam vlastních klíčů bez hash a secretu |
| `POST` | `/api/security/api-keys` | Vytvoření klíče |
| `DELETE` | `/api/security/api-keys/:keyId` | Zrušení vlastního klíče |

Vytvoření klíče:

```json
{
  "name": "Game bot",
  "scopes": ["game:read", "game:write"]
}
```

Odpověď obsahuje bezpečný záznam klíče a jednorázový `secret`. Secret si ihned bezpečně ulož; po opuštění obrazovky už ho server nezobrazí.

## Admin bezpečnostní přehled

`GET /api/admin/security` vyžaduje admin JWT a vrací pouze read-only technický přehled zabezpečení: algoritmus JWT, hashování hesel, databázovou admin autorizaci, JWT pro WebSocket, dostupnost API klíčů, scopes, rate limity, bezpečnostní hlavičky a stav nakonfigurovaných platebních webhooků.

Odpověď neobsahuje JWT secret, hash hesel, API secrety ani jejich hash, platební credentials, webhook IDs nebo URL. Správa vlastních API klíčů zůstává v hráčském SecurityPanelu; admin přehled nic nemění ani neruší.

`GET /api/admin/payment-settings` vyžaduje admin JWT a vrací zapnuté providery, odměny balíčků a ne-secret nastavení providerů: PayPal `environment`, `returnUrl` a `cancelUrl`, GoPay `environment`, `returnUrl` a `notificationUrl`. `PUT /api/admin/payment-settings` tyto hodnoty validuje a ukládá. API credentials, client ID, webhook ID a GoID se z admin API neposílají ani nepersistují; konfiguruje je správce výhradně v environment proměnných. Starší klienti, kteří `providerSettings` neposílají, zachovají aktuální hodnoty.

## Rate limiting

| Skupina | Limit |
| --- | --- |
| Obecné API routy | 240 požadavků na IP za minutu |
| `/api/auth` | 30 požadavků na IP za minutu |
| Jeden API klíč | 60 požadavků na klíč za minutu |

Při překročení limitu server vrátí HTTP `429`:

```json
{"error":"rateLimitExceeded"}
```

Limit je v této verzi v paměti jednoho serverového procesu. Pro více instancí je potřeba sdílený limiter, například Redis.

## Bezpečnostní hlavičky a pravidla

Server nastavuje `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` a omezující `Permissions-Policy`. Hesla se hashují pomocí scrypt s náhodnou solí. API secrety se neposílají v logu ani v seznamech klíčů.

Používej výhradně HTTPS, uchovávej secrety v zabezpečeném úložišti a pravidelně rotuj nebo ruš klíče. Nepřidávej credentials do repozitáře, dokumentace ani chatu.

## Herní routy

Všechny níže uvedené routy vyžadují JWT nebo platný API klíč se odpovídajícím scope.

| Metoda | Route | Účel |
| --- | --- | --- |
| `GET` | `/api/game/state` | Kompletní herní stav |
| `GET` | `/api/game/tournaments` | Turnaje |
| `POST` | `/api/game/tournaments/:tournamentId/register` | Registrace do turnaje |
| `POST` | `/api/game/tournaments/:tournamentId/fight` | Turnajové kolo |
| `POST` | `/api/game/tournaments/:tournamentId/claim` | Vyzvednutí turnajové odměny |
| `POST` | `/api/game/crafting/:recipeId` | Vytvoření nebo vylepšení předmětu |
| `POST` | `/api/game/missions/:missionId/start` | Spuštění mise |
| `POST` | `/api/game/missions/:missionId/complete` | Dokončení mise |
| `POST` | `/api/game/missions/:missionId/claim` | Vyzvednutí odměny mise |
| `POST` | `/api/game/achievements/:achievementId/claim` | Vyzvednutí úspěchu |
| `POST` | `/api/game/market/:inventoryItemId/list` | Nabídnutí předmětu na trh |
| `POST` | `/api/game/market/:inventoryItemId/unlist` | stažení nabídky |
| `POST` | `/api/game/market/:inventoryItemId/buy` | Nákup z trhu |
| `POST` | `/api/game/bosses/:bossId/fight` | Boj s bossem |
| `POST` | `/api/game/dungeons/:dungeonId/start` | Spuštění dungeonu |
| `POST` | `/api/game/dungeons/:dungeonId/complete` | Dokončení dungeonu |
| `POST` | `/api/game/dungeons/:dungeonId/claim` | Vyzvednutí odměny dungeonu |
| `POST` | `/api/game/season/claim` | Vyzvednutí sezónní odměny |
| `POST` | `/api/game/guild-bosses/:bossId/fight` | Boj s gildovním bossem |
| `POST` | `/api/game/world-events/:eventId/fight` | Boj světové události |
| `POST` | `/api/game/world-events/claim` | Vyzvednutí odměny události |
| `POST` | `/api/game/guild/treasury/contribute` | Příspěvek do pokladny gildy |
| `POST` | `/api/game/guild/treasury/upgrade` | Vylepšení pokladny |
| `POST` | `/api/game/runes/:runeId/apply` | Aplikace runy |
| `POST` | `/api/game/titles/:titleId/equip` | Equip titulu |
| `POST` | `/api/game/titles/unequip` | Sundání titulu |
| `POST` | `/api/game/pets/:petId/unlock` | Odemknutí mazlíčka |
| `POST` | `/api/game/pets/:petId/equip` | Equip mazlíčka |
| `POST` | `/api/game/pets/unequip` | Sundání mazlíčka |
| `POST` | `/api/game/pets/upgrade` | Vylepšení mazlíčka |
| `POST` | `/api/game/daily/tasks/:taskId/claim` | Vyzvednutí denního úkolu |
| `POST` | `/api/game/daily/login/claim` | Vyzvednutí denního přihlášení |
| `GET` | `/api/game/guild-chat` | Zprávy gildovního chatu |
| `POST` | `/api/game/training/start` | Spuštění tréninku |
| `POST` | `/api/game/training/claim` | Vyzvednutí tréninku |
| `POST` | `/api/game/training/skip` | Předčasné dokončení tréninku za rubíny |
| `POST` | `/api/game/tavern/quests/:questId/start` | Spuštění úkolu v hospodě |
| `POST` | `/api/game/tavern/quests/:questId/complete` | Dokončení úkolu |
| `POST` | `/api/game/tavern/quests/:questId/skip` | Předčasné dokončení úkolu za rubíny |
| `POST` | `/api/game/fight` | Arénový nebo PvP souboj |
| `POST` | `/api/game/upgrades` | Vylepšení statistiky |
| `POST` | `/api/game/shop/buy` | Nákup předmětu za zlato nebo rubíny |
| `POST` | `/api/game/inventory/:inventoryItemId/equip` | Equip předmětu |
| `POST` | `/api/game/inventory/:inventoryItemId/unequip` | Sundání předmětu |
| `POST` | `/api/game/guilds` | Vytvoření gildy |
| `POST` | `/api/game/guilds/war` | Gildová válka |
| `POST` | `/api/game/story/advance` | Odemknutí další kapitoly |
| `GET` | `/api/chat` | Poslední arénové zprávy |

## Ostatní routy

| Metoda | Route | Autentizace |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Veřejná |
| `POST` | `/api/auth/login` | Veřejná |
| `GET` | `/api/health` | Veřejná |
| `GET` | `/api/content/story` | Veřejná |
| `GET` | `/api/payments/options` | JWT |
| `GET` | `/api/payments` | JWT |
| `POST` | `/api/payments` | JWT |
| `POST` | `/api/payments/webhooks/paypal` | PayPal podpis |
| `GET`, `POST` | `/api/payments/webhooks/gopay` | GoPay zpětné ověření |
| `GET` | `/api/admin/config` | Admin JWT |
| `PUT` | `/api/admin/config` | Admin JWT |
| `GET` | `/api/admin/payments` | Admin JWT |
| `GET`, `PUT` | `/api/admin/payment-settings` | Admin JWT |
| `GET` | `/api/admin/security` | Admin JWT, read-only bezpečnostní přehled |

## Příklady volání

Čtení stavu s JWT:

```bash
curl -H "Authorization: Bearer <JWT>" https://tvoje-domena.example/api/game/state
```

Vytvoření API klíče s JWT:

```bash
curl -X POST \
  -H "Authorization: Bearer <JWT>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Game bot","scopes":["game:read"]}' \
  https://tvoje-domena.example/api/security/api-keys
```

Čtení stavu s API klíčem:

```bash
curl -H "X-API-Key: <API_KEY>" https://tvoje-domena.example/api/game/state
```

Hodnoty v anglických závorkách jsou pouze placeholdery, ne skutečné credentials.

## Časté chybové kódy

| Kód | Význam |
| --- | --- |
| `invalidCredentials` | Chybí nebo je neplatná autentizace |
| `invalidInput` | Neplatný vstup |
| `insufficientScope` | API klíč nemá požadované scope |
| `rateLimitExceeded` | Byl překročen limit požadavků |
| `notAdmin` | Uživatel nemá admin oprávnění |
| `paymentsUnavailable` | Platby nejsou nakonfigurované |
| `apiKeysUnavailable` | Správa API klíčů není dostupná |
