# Architecture

## Overview

Krokommo uses an npm workspace monorepo with three runtime packages:

- `@krokommo/client`: React SPA and Socket.IO client
- `@krokommo/server`: Express REST API, game domain service and Socket.IO server
- `@krokommo/shared`: domain types, wire protocol, story content and translations

The server depends on a `GameRepository` interface. `InMemoryRepository` supports zero-configuration development. `PostgresRepository` provides persistent storage with transactions and parameterized queries.

## Request flow

1. The client sends REST requests with a JWT bearer token.
2. Express authentication middleware verifies the token and attaches `userId`.
3. `GameService` validates input and applies domain rules.
4. The repository persists users, players, guilds, battles and chat messages.
5. The service emits domain events for battles and story unlocks.
6. Socket.IO forwards those events to the relevant user room.
7. The client refreshes its state or receives chat messages in real time.

## Database

`db/migrations/001_init.sql` defines users, players, guilds, battles and chat messages. The same schema is exported to the server for automatic startup migration. Player updates and account creation use transactions.

## Realtime events

- `game:state`: full player state
- `battle:result`: battle completed
- `story:unlocked`: next story chapter available
- `chat:message`: broadcast chat message

## Localization

The server stores the account locale. The client can switch languages independently. Story chapters and UI strings are shared so both runtimes use the same content.

## Extension points

- Replace the in-memory repository with PostgreSQL using `DATABASE_URL`.
- Add more story chapters and arena opponents in `packages/shared/src/content.ts`.
- Add new REST routes in `apps/server/src/http/app.ts`.
- Add new realtime events in `apps/server/src/http/websocket.ts`.
