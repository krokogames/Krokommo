# Průvodce kódem

Tento dokument vysvětluje, jak je projekt Krokommo postavený a co dělají jeho hlavní funkce. Je psaný česky, aby bylo jednodušší se v kódu orientovat.

Kompletní dokumentaci REST rout, API klíčů, scopes, rate limitů a bezpečnostních pravidel najdeš v [API.md](API.md).

## 1. Velký obrázek

Projekt má tři hlavní části:

```text
Prohlížeč
  └─ React klient (apps/client)
       │ REST API: /api/...
       │ Socket.IO: chat a real-time události
       ▼
Node.js server (apps/server)
  ├─ Express: HTTP routy a autentizace
  ├─ GameService: herní pravidla
  ├─ GameRepository: ukládání dat
  │   ├─ InMemoryRepository: dočasná data v paměti
  │   └─ PostgreSQL: trvalá data
  └─ Socket.IO server
       ▼
packages/shared
  └─ společné typy, příběh, překlady a názvy událostí
```

**Klient** zobrazuje hru a posílá požadavky serveru. **Server** ověřuje přihlášení, počítá souboje a ukládá data. **Shared** zajišťuje, aby klient a server používaly stejné typy, texty a názvy událostí.

## 2. Struktura složek

| Složka | Účel |
| --- | --- |
| `apps/client` | React uživatelské rozhraní |
| `apps/server` | Node.js API, herní logika a databázový přístup |
| `packages/shared` | Společné typy, protokol, příběh a překlady |
| `db/migrations` | SQL schéma PostgreSQL |
| `docs` | Dokumentace projektu |
| `docker` | Containerfiles pro server a klienta |
| `.github/workflows` | Automatické CI kontroly |

## 3. Sdílený balíček `packages/shared`

### `src/types.ts`

Definuje společné datové typy:

- `Locale`: podporované jazyky, aktuálně `en` a `cs`.
- `locales`: pole dostupných jazyků.
- `isLocale(value)`: ověří, zda je hodnota platný jazyk.
- `User`: uživatelský účet bez hesla.
- `Player`: herní postava a její statistiky.
- `Guild`: gilda hráčů.
- `BattleRecord`: záznam o soubojí.
- `ChatMessage`: zpráva v arénovém chatu.
- `GameState`: kompletní stav potřebný pro zobrazení hry.
- `AuthResponse`: odpověď při registraci nebo přihlášení; obsahuje token, uživatele a herní stav.
- `UpgradeStat`: statistiky, které lze vylepšit — `attack`, `defense` nebo `maxHealth`.

### `src/protocol.ts`

Definuje datové struktury posílané mezi klientem a serverem:

- `RegisterInput`: údaje pro registraci.
- `LoginInput`: údaje pro přihlášení.
- `FightInput`: volitelný cíl soubojí.
- `UpgradeInput`: kterou statistiku vylepšit.
- `CreateGuildInput`: údaje nové gildy.
- `ChatSendInput`: text zprávy.
- `gameEvents`: jednotné názvy Socket.IO událostí, například `game:state`, `battle:result` a `chat:message`.

### `src/content.ts`

Obsahuje herní obsah:

- `StoryChapter`: struktura kapitoly příběhu.
- `storyChapters`: pět kapitol v angličtině i češtině.
- `ArenaOpponent`: struktura AI soupeře.
- `arenaOpponents`: lokalizovaní arénoví soupeři.

### `src/i18n.ts`

Obsahuje překlady rozhraní:

- `en` a `cs`: slovníky textů.
- `TranslationKey`: typ všech dostupných klíčů.
- `translationKeys`: seznam klíčů pro testy.
- `hasTranslation(locale, key)`: ověří existenci překladu.
- `translate(locale, key, vars)`: vrátí přeložený text a dosadí proměnné, například `{name}`.

### `src/index.ts`

Jednoduše znovu exportuje vše z ostatních souborů shared balíčku. Ostatní části projektu tak mohou importovat vše z `@krokommo/shared`.

## 4. Server `apps/server`

### `src/config.ts`

- `Config`: struktura konfigurace serveru.
- `loadConfig()`: načte proměnné prostředí, jako `PORT`, `CLIENT_URL`, `JWT_SECRET` a `DATABASE_URL`.

### `src/errors.ts`

- `HttpError`: chyba s HTTP stavovým kódem a strojově čitelným kódem, například `invalidInput` nebo `needGold`.

### `src/security.ts`

- `hashPassword(password)`: heslo zahashuje pomocí scrypt a náhodné soli.
- `verifyPassword(password, stored)`: ověří zadané heslo proti uloženému hashi.
- `signToken(payload, secret)`: vytvoří JWT přihlašovací token algoritmem HS256.
- `verifyToken(token, secret)`: ověří token a vrátí `userId` a `username`.
- `ApiKeyService`: vytváří a ruší vlastní API klíče, ukládá pouze jejich SHA-256 hash a ověřuje scopes pro herní REST routy.
- `rateLimit`: omezuje obecné API, přihlášení a jednotlivé API klíče.

### `src/game/engine.ts`

Tento soubor obsahuje čistá herní pravidla:

- `createPlayer(userId, username)`: vytvoří nového hráče se startovními statistikami.
- `createOpponent(player, locale)`: vytvoří lokalizovaného AI soupeře podle úrovně hráče.
- `resolveBattle(attacker, defender, random)`: simulate souboj a vrátí vítěze a způsobené poškození.
- `applyLevelUps(player)`: zvýší úroveň při dostatku XP a zvýší statistiky.
- `trainPlayer(player)`: přidá XP za cvičení.
- `upgradeCost(player, stat)`: vypočítá cenu vylepšení.
- `applyUpgrade(player, stat)`: odečte zlato a zvýší zvolenou statistiku.
- `battleRewards(attacker, defender, won)`: vypočítá odměny za souboj.

### `src/game/repository.ts`

Definuje rozhraní `GameRepository`. Herní servis tak nemusí znát konkrétní databázi.

Hlavní metody:

- `createAccount`: vytvoří uživatele a hráče.
- `findUserByUsername` a `findUserById`: najdou uživatele.
- `getPlayerByUserId` a `getPlayerById`: najdou hráče.
- `savePlayers`: uloží změny hráčů.
- `createGuild` a `getGuildById`: pracují s gildami.
- `addBattle` a `listBattles`: ukládají a načítají souboje.
- `addChatMessage` a `listChatMessages`: pracují s chatem.

### `src/game/memoryRepository.ts`

Implementace `GameRepository` pro vývoj bez databáze. Data jsou uložená v `Map` objekty v paměti serveru. Po restartu serveru se ztratí.

Používá se, když není nastavena proměnná `DATABASE_URL`.

### `src/game/postgresRepository.ts`

Produkční implementace `GameRepository` pro PostgreSQL.

- Převádí databázové řádky na typy z shared balíčku.
- `ensureSchema()`: vytvoří nebo ověří databázové schéma.
- `createAccount`, `savePlayers` a `createGuild`: používají transakce.
- Ostatní metody provádějí parameterizované SQL dotazy.
- `close()`: zavře databázový pool.

### `src/game/service.ts`

Toto je hlavní herní logika. HTTP routy a WebSocket volají metody této třídy `GameService`.

- `register(input)`: ověří vstup, vytvoří účet a vrátí token se stavem hry.
- `login(input)`: ověří heslo a vytvoří nový token.
- `getState(userId)`: načte hráče, gildu a poslední souboje.
- `startTraining(userId)`: spustí hodinový tréning s odměnou XP a zlata a zablokuje arénu i úkoly v hospodě do vyzvednutí odměny.
- `claimTraining(userId)`: po uplynutí hodiny přidá odměnu tréninku.
- `startTavernQuest(userId, questId)`: spustí úkol s náhodným trváním 5–30 minut.
- `completeTavernQuest(userId, questId)`: po uplynutí času dokončí úkol a přidá odměny.
- `fight(userId, input)`: vytvoří AI nebo PvP souboj, vypočítá odměny a uloží záznam.
- `upgrade(userId, input)`: ověří zlato a provede vylepšení.
- `createGuild(userId, input)`: ověří údaje a vytvoří gildu.
- `buyItem(userId, itemId)`: nakoupí předmět z aktuální rotace obchodu za zlato a přidá ho do inventáře.
- `equipItem(userId, inventoryItemId)`: vybaví předmět a automaticky sundá předchozí předmět ze stejného slotu.
- `unequipItem(userId, inventoryItemId)`: sundá předmět a odečte jeho bonusy.
- `advanceStory(userId)`: zkontroluje podmínky a odemkne další kapitolu.
- `addChatMessage(userId, text)`: ověří a uloží zprávu.
- `listChatMessages()`: načte posledních 50 zpráv.
- `events`: EventEmitter pro real-time události o souboji a příběhu.

### `src/http/app.ts`

Vytváří Express aplikaci:

- `createApp(service, config)`: registrace middleware a rout.
- `requireAuth`: ověří Bearer token a předá `userId` dál.
- `asyncRoute`: zachytí chyby asynchronních rout.
- Error handler převede `HttpError` na JSON odpověď.

Routy:

| Route | Metoda funkce servisu |
| --- | --- |
| `POST /api/auth/register` | `register` |
| `POST /api/auth/login` | `login` |
| `GET /api/game/state` | `getState` |
| `POST /api/game/train` | `train` |
| `POST /api/game/fight` | `fight` |
| `POST /api/game/upgrades` | `upgrade` |
| `POST /api/game/guilds` | `createGuild` |
| `POST /api/game/story/advance` | `advanceStory` |
| `GET /api/chat` | `listChatMessages` |
| `GET /api/content/story` | přímo vrací `storyChapters` |
| `GET /api/health` | zdravotní kontrolní endpoint |

### `src/http/websocket.ts`

- `setupWebsocket(io, service, jwtSecret)`: nastaví Socket.IO server.
- Ověří token při připojení.
- Připojí uživatele do vlastní místnosti `user:<userId>`.
- Pošle při připojení aktuální herní stav.
- Přijme událost `chat:send` a pošle uloženou zprávu všem jako `chat:message`.
- Přeposílá události `battle` a `story` z `GameService`.

### `src/database/schema.ts` a `src/database/migrate.ts`

- `schemaSql`: stejné SQL schéma jako v `db/migrations/001_init.sql`.
- `migrate.ts`: spustí migraci pro nastavené `DATABASE_URL`.

### `src/index.ts`

Startovací bod serveru:

1. Načte konfiguraci.
2. Vybere paměťový nebo PostgreSQL repozitář.
3. Vytvoří `GameService`, Express aplikaci a HTTP server.
4. Nastaví Socket.IO.
5. Spustí poslouchání na portu.
6. Při `SIGINT` nebo `SIGTERM` ukončí server a databázové spojení.

## 5. Klient `apps/client`

### `src/api.ts`

- `ApiError`: chyba API s kódem od serveru.
- `getToken`, `saveToken`, `clearToken`: práce s JWT tokenem v `localStorage`.
- `request(path, options)`: společná funkce pro HTTP požadavky včetně autorizace.
- `api`: objekt s metodami `register`, `login`, `getState`, `train`, `fight`, `upgrade`, `createGuild`, `advanceStory` a `listChat`.

### `src/i18n.tsx`

- `I18nProvider`: poskytne aktuální jazyk celé React aplikaci.
- `useI18n()`: vrátí `locale`, `setLocale` a funkci `t` pro překlad.
- Jazyk se ukládá do `localStorage`.

### `src/App.tsx`

Řídí přihlášení celé aplikace:

- Při startu zkontroluje existující token.
- Načte herní stav.
- Po úspěšném přihlášení uloží token a zobrazí hru.
- `logout()` token odstraní a vrátí uživatele na přihlašovací obrazovku.

### `src/components/AuthScreen.tsx`

Přihlašovací a registrační formulář. Přepíná mezi `login` a `register`, volá `api.login` nebo `api.register` a zobrazuje chyby.

### `src/components/GameScreen.tsx`

Hlavní herní obrazovka:

- Připojí Socket.IO klienta.
- Zobrazí statistiky, příběh, gildu a poslední souboje.
- Odesílá akce `train`, `fight`, `upgrade`, `createGuild` a `advanceStory`.
- Při událostech `battle` a `story` znovu načte herní stav.
- Přepíná jazyk a odhlašuje uživatele.

### `src/components/AdminPanel.tsx`

- Přihlašuje admina odděleným tokenem.
- Umožňuje měnit hodiny rotace obchodu, délku a odměny tréninku, počet a trvání úkolů, zapnutí arény, hospody a registrace a editovat JSON katalogu předmětů.
- Ukládá konfiguraci přes chráněné admin API.

### `src/components/TrainingTavern.tsx`

- Zobrazí hodinový tréning s odpočtem a tlačítkem pro vyzvednutí odměny.
- Zobrazí náhodně generované úkoly hospody s odměnami XP, zlata a předmětů.
- Zobrazí náhodné trvání úkolů v minutách, odpočet a tlačítka start/dokončení.

### `src/components/CharacterPreview.tsx`

- Vykreslí SVG postavu a zobrazí na ní vybavenou zbraň, brnění a amulet.
- Používá `getEquippedItems()` ze shared balíčku.

### `src/components/Shop.tsx`

- Zobrazí grafické karty předmětů z aktuální pětihodinové rotace s ikonou, vzácností, cenou a bonusy.
- Nakoupí předmět přes `api.buyItem()`.
- Zobrazí inventář a přepíná vybavení přes `api.equipItem()` a `api.unequipItem()`.

### `src/components/Chat.tsx`

- Načte historii chatu přes `api.listChat()`.
- Poslouchá událost `chat:message`.
- Odesílá zprávy přes `chat:send`.

### `src/main.tsx`

Vytvoří React kořen a obalí aplikaci v `I18nProvider`.

### `src/styles.css`

Všechny vizuální styly arény, panelů, formulářů, tabulek a responzivního rozložení.

### `vite.config.ts`

Konfigurace Vite. Ve vývoji přesměruje `/api` a `/socket.io` na server na portu 3000.

### `nginx.conf`

Produkční nginx konfigurace. Obsluhuje React soubory a proxyje API a WebSocket na server.

## 6. Databáze

Tabulky v `db/migrations/001_init.sql`:

| Tabulka | Co ukládá |
| --- | --- |
| `users` | Uživatelské jméno, hash hesla, jazyk a datum vytvoření |
| `players` | Herní statistiky, gilda a pozici v příběhu |
| `guilds` | Název, značku, popis a vlastníka gildy |
| `battles` | Účastníky, vítěze, poškození a odměny |
| `chat_messages` | Chat zprávy |

## 7. Příklad průběhu akce

Při tlačítku **Cvičit** se stane toto:

1. `GameScreen.tsx` zavolá `api.train()`.
2. `api.ts` pošle `POST /api/game/train` s Bearer tokenem.
3. Express route v `http/app.ts` ověří token.
4. `GameService.train()` zavolá `trainPlayer()` z herního enginu.
5. Repository uloží nové XP.
6. Server vrátí nový `GameState`.
7. Klient aktualizuje zobrazené statistiky.

## 8. Kde co nejčastěji měnit

| Co chceš změnit | Kde to je |
| --- | --- |
| Herní pravidla soubojů | `apps/server/src/game/engine.ts` |
| Odměny, úrovně a příběhové podmínky | `apps/server/src/game/service.ts` a `packages/shared/src/content.ts` |
| Texty rozhraní | `packages/shared/src/i18n.ts` |
| Kapitoly příběhu | `packages/shared/src/content.ts` |
| HTTP API | `apps/server/src/http/app.ts` |
| Chat a real-time události | `apps/server/src/http/websocket.ts` |
| Vzhled | `apps/client/src/styles.css` |
| Databázové tabulky | `db/migrations/001_init.sql` |

## 9. Doporučené pořadí pro čtení kódu

Pro rychlé pochopení projektu čti soubory v tomto pořadí:

1. `packages/shared/src/types.ts`
2. `apps/server/src/game/engine.ts`
3. `apps/server/src/game/service.ts`
4. `apps/server/src/http/app.ts`
5. `apps/client/src/App.tsx`
6. `apps/client/src/components/GameScreen.tsx`

## 10. Slovníček

- **REST API**: HTTP rozhraní pro volání funkcí serveru.
- **JWT**: token, který server používá k ověření přihlášeného uživatele.
- **WebSocket / Socket.IO**: trvalé spojení pro okamžité zprávy a události.
- **Repository**: vrstva, která ukládá a načítá data.
- **Migration**: SQL změna databázového schématu.
- **Locale**: jazyková verze, například `en` nebo `cs`.
- **PvE**: souboj proti počítačovému soupeři.
- **PvP**: souboj mezi dvěma hráči.
- **XP**: zkušenostní body potřebné pro úroveň.
- **Honor**: čest získaná soubojí a používaná pro příběh.

## 11. Testy a CI

- `packages/shared/test/i18n.test.ts`: kontroluje úplnost překladů a soulad kapitol.
- `apps/server/test/engine.test.ts`: testuje souboj, úrovně a vylepšení.
- `apps/server/test/service.test.ts`: testuje registraci, přihlášení, cvičení, souboje, gildy, chat a příběh.
- `.github/workflows/ci.yml`: spouští instalaci, testy, typecheck a build v GitHub Actions.
