# Houseful — Operations & Deployment Guide

## 1. Prerequisites & Local Setup

- **Node.js:** `>= 22` (verified on Node `v24.19.0`; `better-sqlite3` and `vitest@5` require Node 22+).
- **Package Manager:** `npm`

```bash
cp .env.example .env   # optional — all variables have safe local defaults
npm install
npm run db:reset       # wipes and seeds ./var/houseful.db
npm run dev            # http://localhost:3000
```

> If `better-sqlite3` native bindings fail to build after switching Node versions, run `npm rebuild better-sqlite3`.

## 2. Environment Variables (`.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOUSEFUL_DB` | `./var/houseful.db` (or `/tmp/houseful.db` on Vercel) | SQLite database file path |
| `HOUSEFUL_ALLOW_RESET` | enabled (unset/`1`) | Set to `"0"` to disable in-app demo data reset |
| `PORT` | `3000` | HTTP port for `npm start` |
| `BASE_URL` | `http://localhost:3000` | Target URL for `npm run e2e` and `npm run a11y` |
| `SHOTS` | unset | Output directory for Playwright E2E screenshots |
| `TRANSIT_DATE` / `TRANSIT_TIME` | `2026-11-30` / `07:45` | Reference timetable slot for `scripts/fetch-transit.mjs` |
| `NODE_USE_ENV_PROXY` | unset | Set to `1` if `fetch-transit.mjs` runs behind an HTTP proxy |

## 3. Database & Drizzle Migrations

- **Schema:** `src/server/db/schema.ts`
- **Migrations folder:** `drizzle/` (`0000_init.sql`, `0001_reviews.sql`, `0002_phase2_features.sql`)
- **Auto-migration:** `openDb()` in `src/server/db/client.ts` runs `drizzle-orm/better-sqlite3/migrator` automatically on first DB connection (`WAL` mode + `foreign_keys = ON` + `busy_timeout = 5000`), and `ensureSeeded(db)` populates demo data when `users` is empty.

### Workflow for Future Schema Changes
1. Edit `src/server/db/schema.ts`.
2. Generate SQL migration + snapshot:
   ```bash
   npx drizzle-kit generate --name <change_name>
   ```
3. If adding tables, update `TABLES_IN_DELETE_ORDER` in `src/server/seed/seed.ts` in foreign-key-safe order.
4. Test migration + reset:
   ```bash
   npm run db:reset
   npm test
   ```

### Backup & Reset
- **Backup:** Since SQLite runs in WAL mode, ensure no active writes or use SQLite's online `.backup` / stop the server and copy `var/houseful.db` (`-wal`/`-shm` if present).
- **Reset:** `npm run db:reset` (CLI) or **DEV pill → Reset demo data** (unless `HOUSEFUL_ALLOW_RESET=0`).

## 4. Deployment

### Render (`render.yaml`)
- Connect the repository as a Render Blueprint; `render.yaml` configures Node 22, `npm ci && npm run build`, and `npm start`.
- On the free tier without a persistent disk, `var/houseful.db` lives on ephemeral storage and re-seeds automatically on restart/redeploy. Attach a Render Disk and set `HOUSEFUL_DB=/var/data/houseful.db` if persistence across deploys is desired.

### Vercel
- `next.config.ts` sets `serverExternalPackages: ["better-sqlite3"]` and `outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] }`.
- When `process.env.VERCEL` is set, `getDb()` writes to `/tmp/houseful.db` (re-seeded per cold start). Suitable for demo previews only.

### Single-Node VPS / Production Caveats
- SQLite `BEGIN IMMEDIATE` transactions guarantee race-free concurrency **within a single Node.js process**.
- Do **not** scale horizontally across multiple instances sharing SQLite. For multi-instance production, migrate `src/server/db/client.ts` and `schema.ts` to PostgreSQL (`drizzle-orm/node-postgres`) and replace `src/server/auth.ts` with real university SSO / session cookies.

## 5. Maintenance & Quality Checks

| Command | When to run |
| --- | --- |
| `npm run typecheck` | After every code edit (`tsc --noEmit`) |
| `npm run lint` | After every code edit (`eslint .` with `eslint-config-next`) |
| `npm test` | Domain, matching, auth, reviews, transit, services, and group app tests (`vitest run`) |
| `npm run build` | Before deploy — verifies all App Router static/dynamic routes compile |
| `npm run e2e` | Against a running server after `npm run db:reset` (requires Playwright Chromium) |
| `npm run a11y` | Against a running server after `npm run db:reset` (axe-core WCAG 2.1 A/AA) |
| `NODE_USE_ENV_PROXY=1 node scripts/fetch-transit.mjs` | Refresh `data/transit.json` from `transport.opendata.ch` |
| `npm run illustrations` | Regenerate SVG fallback illustrations in `public/illustrations` |
