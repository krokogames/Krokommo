# Krokommo: Rozbitá koruna

Hratelná prohlížečová hra inspirovaná Gladiatem s vlastním příběhem, češtinou a angličtinou, účty hráčů, arénovými souboji, vylepšeními, gildami, chatem, REST API a WebSocket událostmi.

Tento repozitář obsahuje kompletní hratelný vertikální řez a architekturu MMO. Není to ještě plnohodnotné produkční MMO se všemi systémy hry Gladiatus.

[English documentation](../README.md)

[Podrobný průvodce kódem](CODE-GUIDE.md) vysvětluje strukturu projektu a jednotlivé funkce.

[Návod na nasazení na Render](DEPLOY-RENDER.md) popisuje bezplatné testovací hostování.

## Funkce

- Registrace a přihlášení s hashováním hesel scrypt a JWT relacemi
- Vlastní API klíče se scoped oprávněními, hashed úložištěm, zrušením a rate limitem; dokumentace je v [API.md](API.md)
- Statistiky hráče, cvičení, PvE arénové souboje a připravenost na PvP
- Zlato, XP, čest, úrovně a vylepšení statistik
- Vytváření gild
- Rozšířený katalog se zbraněmi, brněním, helmami, rukavicemi, opasky a botami
- Grafický obchod s inventářem, bonusy, porovnáním předmětů, drag-and-drop a dotykovým equipováním a náhodnou rotací každé 5 hodin
- Grafická postava zobrazující vybavenou zbraň, brnění a amulet
- Admin panel na `/admin` pro nastavení rotace obchodu, katalogu, tréninku, hospody, arény, registrace a plateb, včetně read-only přehledu zabezpečení
- Hodinový tréning s odměnou XP a zlata; aréna a úkoly v hospodě jsou zablokované do vyzvednutí odměny
- Hospoda s náhodně generovanými úkoly, náhodným trváním 5–30 minut a odměnami předmětů
- Pětidílný původní příběh s podmínkami odemknutí
- Kompletní anglické a české rozhraní i příběh
- REST API a Socket.IO real-time chat a události stavu
- Paměťový repozitář pro lokální hraní a PostgreSQL repozitář pro trvalé ukládání
- React klient, Node.js server, sdílený TypeScript balíček a SQL migrace
- Docker Compose a automatické testy

## Technické základy

TypeScript, React, Vite, Node.js, Express, Socket.IO, PostgreSQL, npm workspaces a Vitest.

## Rychlý start

```bash
cp .env.example .env
npm install
npm run dev
```

Otevřete http://localhost:5173. API běží na http://localhost:3000. Bez `DATABASE_URL` server používá paměťový repozitář.

Pro trvalé lokální úložiště:

```bash
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export JWT_SECRET="$(openssl rand -hex 32)"
docker compose up -d postgres
export DATABASE_URL="postgresql://kroko:${POSTGRES_PASSWORD}@localhost:5432/krokommo"
npm run db:migrate
npm run dev
```

## Docker

```bash
cp .env.example .env
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export JWT_SECRET="$(openssl rand -hex 32)"
docker compose up --build
```

Otevřete http://localhost:8080. Compose spustí PostgreSQL, API server a nginx klienta.

## Nejdůležitější příkazy

| Příkaz | Účel |
| --- | --- |
| `npm run dev` | Spustí API a klienta ve vývojovém režimu |
| `npm run build` | Sestaví sdílený balíček, server a klienta |
| `npm test` | Spustí všechny testy |
| `npm run typecheck` | Zkontroluje typy serveru a klienta |
| `npm run db:migrate` | Aplikuje PostgreSQL schéma |

## Struktura projektu

```text
apps/client       React herní klient
apps/server       Express API, herní servis a Socket.IO server
packages/shared   Typy, protokol, příběh a překlady
db/migrations     PostgreSQL schéma
docs              Dokumentace architektury, příběhu a lokalizace
docker            Containerfiles
```

## Příběh

Království Aerth jednou vlastnilo Korunu úsvitu. Když se během Noci popela rozbila, Polý král uprchl a arénové pečeti začaly selhávat. Hráč se probouzí v aréně Aurelie s ohnivou značkou a musí si vybrat mezi Stříbrným lvem, Nefritovým hadem a Svobodnými čepelemi.

Viz [STORY.md](STORY.md) pro dvojjazyčnou story bible.

## Lokalizace

Texty rozhraní a kapitoly příběhu jsou v `packages/shared/src`. Oba jazyky testují úplnost. Viz [LOCALIZATION.md](LOCALIZATION.md).

## Ověření

```bash
npm test
npm run typecheck
npm run build
npm audit --audit-level=high
```

## Produkční roadmapa

Viz [checklist komerčního release](COMMERCIAL-RELEASE.md) pro výsledky auditu a zbývající produkční a distribuční kroky.

Současný vertikální řez zavádí hlavní architekturu. Před veřejným spuštěním MMO doplňte ověření e-mailu, sdílený rate limiting a Redis pro relace a fronty, horizontální škálování, moderaci, analytiku, zálohování a kompletní bezpečnostní audit.
