# Krokommo: The Shattered Crown

A playable browser game inspired by Gladiatus, with an original story, Czech and English localization, player accounts, arena battles, upgrades, guilds, chat, REST API and WebSocket events.

This repository contains a complete playable vertical slice and an MMO architecture foundation. It is not yet a full production MMO with every Gladiatus system.

[Czech documentation](docs/README.cs.md)

[Code guide in Czech](docs/CODE-GUIDE.md) explains the project structure and individual functions.

[Render deployment guide](docs/DEPLOY-RENDER.md) describes free test hosting.

## Features

- Registration and login with scrypt password hashing and JWT sessions
- Scoped API keys with hashed storage, revocation, per-key rate limiting, and complete API documentation
- Player statistics, training, PvE arena battles and PvP-ready battle records
- Gold, XP, honor, levels and stat upgrades
- Premium rubies with verified PayPal/GoPay packages, ruby-priced shop items, and ruby-powered training/tavern timer skips
- Guild creation
- Timed dungeon expeditions with boss fights and item loot
- Weekly arena seasons with PvP statistics, leaderboards and top-three rewards
- Shared guild boss encounters with persistent HP and guild rewards
- Unlockable pets with equippable attack, defense and health bonuses
- Guild treasury contributions with shared guild boss damage bonuses
- Daily world events with global progress and contributor rewards
- Runes for permanent equipment stat bonuses
- Energy for dungeons and PvP with timed regeneration
- Achievement-based player titles
- Expanded item catalog with weapons, armor, helmets, gloves, belts and boots
- Graphical item shop with inventory, equipment bonuses, comparison tooltips, drag-and-drop and touch-friendly equipment slots, and a random rotation every five hours
- Character preview showing the equipped weapon, armor and trinket
- Admin panel at `/admin` for shop rotation, item catalog, training, tavern, arena, registration and payment settings, plus a read-only security overview
- One-hour training with XP and gold rewards; arena and tavern quests are blocked until rewards are claimed
- Tavern with randomly generated quests, random 5–30 minute durations and item rewards
- Five-part original story with unlock requirements
- Complete English and Czech UI and story content
- REST API and Socket.IO real-time chat and state events
- In-memory repository for local play and PostgreSQL repository for persistent play
- React client, Node.js server, shared TypeScript package and SQL migrations
- Docker Compose setup and automated tests

## Stack

- TypeScript, React, Vite and Socket.IO client
- Node.js, Express and Socket.IO server
- PostgreSQL with parameterized queries and transactions
- npm workspaces and Vitest

## Quick start

```bash
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:5173. The API listens on http://localhost:3000. Without `DATABASE_URL`, the server uses an in-memory repository.

For persistent local storage:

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

Open http://localhost:8080. Compose starts PostgreSQL, the API server and the nginx client.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start API and client in development mode |
| `npm run build` | Build shared package, server and client |
| `npm test` | Run all tests |
| `npm run typecheck` | Type-check server and client |
| `npm run db:migrate` | Apply PostgreSQL schema |

## Main API routes

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Log in |
| GET | `/api/game/state` | Load player state |
| POST | `/api/game/training/start` | Start one-hour training |
| POST | `/api/game/training/claim` | Claim training rewards |
| POST | `/api/game/training/skip` | Finish active training early for rubies |
| POST | `/api/game/tavern/quests/:id/start` | Start a timed tavern quest |
| POST | `/api/game/tavern/quests/:id/complete` | Complete a finished tavern quest |
| POST | `/api/game/tavern/quests/:id/skip` | Finish an active tavern quest early for rubies |
| POST | `/api/game/fight` | Fight an arena opponent or player |
| POST | `/api/game/upgrades` | Upgrade a stat |
| POST | `/api/game/shop/buy` | Buy an item with gold or rubies (`currency` in the body) |
| POST | `/api/game/inventory/:id/equip` | Equip an item |
| POST | `/api/game/inventory/:id/unequip` | Unequip an item |
| POST | `/api/game/guilds` | Create a guild |
| POST | `/api/game/story/advance` | Unlock the next story chapter |
| GET | `/api/chat` | Load recent chat messages |
| GET | `/api/content/story` | Load localized story chapters |

Authenticated routes require `Authorization: Bearer <token>`. Socket.IO accepts the same JWT in `auth.token`. See the [complete API and security documentation](docs/API.md) for API keys, scopes, rate limits, errors, and all routes.

## Project structure

```text
apps/client       React game client
apps/server       Express API, game service and Socket.IO server
packages/shared   Types, protocol, story content and translations
db/migrations     PostgreSQL schema
docs              Architecture, story and localization guides
docker            Containerfiles
```

## Story

The kingdom of Aerth once had the Crown of Dawn. When it shattered during the Night of Ash, the Hollow King escaped and the arena seals began to fail. The player wakes in Aurelia arena with a mark of fire and must choose between the Silver Lion, the Emerald Serpent and the Free Blades.

See [docs/STORY.md](docs/STORY.md) for the bilingual story bible.

## Localization

UI strings and story chapters live in `packages/shared/src`. Both languages are tested for completeness. See [docs/LOCALIZATION.md](docs/LOCALIZATION.md).

## Verification

```bash
npm test
npm run typecheck
npm run build
npm audit --audit-level=high
```

## Production roadmap

See the [commercial release checklist](docs/COMMERCIAL-RELEASE.md) for the security audit results and the remaining production and distribution steps.

The current slice establishes the main architecture. Before a public MMO launch, add email verification, shared/Redis-backed rate limiting and sessions, horizontal scaling, moderation, analytics, backup procedures and a full security review.
