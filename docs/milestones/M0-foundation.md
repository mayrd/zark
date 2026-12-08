# Milestone 0 — Project Foundation, Monorepo & Docker/NPM Pipeline

**Status**: Completed

## Locked Decisions
- **Stack**: TypeScript pnpm monorepo — `apps/web` (React 19 + Vite + Tailwind CSS + PWA), `apps/server` (Fastify + Socket.IO + SQLite via `better-sqlite3`), `packages/shared` (protocol & domain types).
- **Deployment Access**: Public HTTPS via Nginx Proxy Manager, open room-code access (no global Lobby PIN required; rooms protected by unguessable room codes, rate limits, and TTL auto-cleanup).
- **Visual Direction**: **Modern Dark Studio** — deep slate/obsidian table canvas (`#090B10` / `#111622`) with subtle neon/glowing seat accents (cyan, violet, emerald, amber, rose, sky, lime, fuchsia) and crisp high-contrast surfaces.
- **Single-Origin Production Container**: Fastify serves both `/api/*`, `/socket.io/*`, and the built Vite PWA static files on port `3000` so Nginx Proxy Manager requires only a single Proxy Host with Websockets Support enabled.

## Deliverables
1. Root `pnpm` monorepo with shared TypeScript config (`pnpm build`, `pnpm typecheck`, `pnpm test`).
2. `@zark/shared` defining protocol events (`diagnostics:ping` / `diagnostics:pong`), `HealthResponse`, and dark-studio seat accent palette.
3. `@zark/server` running Fastify + Socket.IO + SQLite database bootstrap (`meta` table check) + `GET /api/health` + production static file serving with SPA fallback.
4. `@zark/web` Dark Studio Foundation Console:
   - Live Socket.IO connection indicator & active transport badge (`websocket` vs `polling` — immediately verifies NPM WebSocket upgrade).
   - Interactive round-trip latency (RTT) ping/echo tester & rolling latency graph/history.
   - Server health & SQLite persistence readout + detected public origin / proxy status.
   - PWA manifest & mobile overscroll lock (`overscroll-behavior: none`) verified.
5. `Dockerfile`, `docker-compose.yml` (NPM network), and `docker-compose.local.yml` (standalone testing).

## Acceptance Criteria
- [x] `pnpm typecheck` passes across all workspaces.
- [x] `pnpm test` passes integration tests verifying `GET /api/health` and Socket.IO WebSocket ping/pong round-trip.
- [x] `pnpm build` produces clean production bundles for `@zark/shared`, `@zark/web`, and `@zark/server`.
- [x] Starting the built server serves the Dark Studio UI on `http://localhost:3000` and upgrades Socket.IO cleanly to `websocket`.
- [x] `docker-compose.yml` is ready for immediate deployment behind Nginx Proxy Manager.
