# Houseful

Student housing for St.Gallen (launching at HSG), built around one idea: **meet the household before the room.**
Every shared flat is a *Space* with current residents, individual rooms and open places that fill one person at a time.
Students discover a Space, look at who lives there, request a specific place for specific dates, talk to the main tenant, get a decision, complete (demo) paperwork and prepare their arrival.

> **This is a demo build.** No accounts or credentials. Residents and applicants are fictional. Some Spaces are based on real public listings and are labelled as such. Paperwork, landlord consent, signatures and orders are simulated. Nobody real is contacted, and nothing is charged.

## Name

Three candidates were considered:

| Name | Notes |
| --- | --- |
| **Houseful** ✅ | An English word ("as many as a house holds"); easy to say in any language; describes a flat filling up place by place; not tied to HSG or St.Gallen. |
| Nestmate | Friendly, but leans toward "roommate finder" only. |
| Openhaus | Captures "open places", but the German/English mix is awkward outside German-speaking Switzerland. |

Domain and trademark availability have **not** been checked.

## Look and feel

Satoshi typeface (via Fontshare's CDN), illustrated avatars (DiceBear Notionists, CC0), Playtomic-inspired cards: households fill like open matches, with residents as filled seats and open places in blue.

## Map and reviews

Free map: MapLibre GL + OpenFreeMap tiles + OpenStreetMap data (no API key). HSG campus and the main station are marked so you can orient yourself; flats are shown on their street or as an approximate area. Reviews: flatmates rate each other and residents rate their flat (1–5 stars), only after actually living together. Try it via DEV → Residents → Marco → open Lea's profile.

## Bus times

Each flat shows how long it takes to reach the HSG campus by bus on a weekday morning (e.g. "8 min by bus 9"), from the official Swiss timetable via transport.opendata.ch, with a link to live departures. Refresh the data with `NODE_USE_ENV_PROXY=1 node scripts/fetch-transit.mjs`.

## Quick start

Requirements: Node.js 22, npm. No paid APIs, e-mail or external credentials are needed.

```bash
npm install
```

```bash
npm run db:reset
```

```bash
npm run dev
```

Open http://localhost:3000. You'll land on the demo entry screen.

For a production build:

```bash
npm run build && npm start
```

The SQLite database lives at `var/houseful.db` (override with `HOUSEFUL_DB=/path/to.db`). If it is empty, the app migrates and seeds it automatically on first request.

## Demo personas

Pick one on the welcome screen. Switch at any time with the **DEV** pill in the bottom-left corner. It is a development-only persona switcher, **not authentication**.

| Persona | Role | Good for |
| --- | --- | --- |
| **Sofia Marín** | Incoming exchange student (1 Feb – 31 Jul 2027, budget CHF 750) | Discovery, requests, messaging, paperwork, arrival shop |
| **Lea Meier** | Main tenant of *The Rosenberg Five* (2 open places, 2 sample requests waiting) | Host inbox, accept/decline, paperwork, confirming membership |
| **Noah Frei** | HSG student leaving on exchange, subletting his room Feb–Jul | Host view of a sublet; roster changes by date |
| *Start fresh* | New blank student | The 4-step onboarding flow |

The switcher also lists every fictional main tenant and applicant, so you can act as any household.

### The core journey (about 3 minutes)

1. **Find a room as Sofia.** Discover is pre-filtered by her dates and budget.
2. Open **The Rosenberg Five**. Tap a resident to see their profile; tap the heart to **save**.
3. Tap the dashed **Open place → Garden room** → *Send request*.
4. Write a message in the request conversation.
5. DEV pill → switch to **Lea** → *Host* → open Sofia's request → **Accept** → **Start paperwork** → *Prepare consent request* → *Simulate: consent granted* → *Attach sample* → sign by typing `Lea Meier`.
6. Switch to **Sofia** → open the paperwork page → attach both sample documents → sign by typing `Sofia Marín`.
7. Switch to **Lea** → **Confirm move-in & membership**.
8. Switch to **Sofia** → **Arrival** → add packs → **Place demo order**. Refresh: everything persists. The household chat is now unlocked.

## Resetting the demo

Either of:

```bash
npm run db:reset
```

or **DEV pill → Reset demo data** (resets the running app's database and returns to the welcome screen; set `HOUSEFUL_ALLOW_RESET=0` to disable).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on :3000 |
| `npm run build` / `npm start` | Production build / server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `eslint .` (`eslint-config-next/core-web-vitals` + TypeScript) |
| `npm test` | Vitest: domain logic, auth, matching, reviews, transit, services & group requests on an in-memory database |
| `npm run e2e` | Playwright end-to-end journey against a running server (run `db:reset` first) |
| `npm run a11y` | axe-core WCAG 2.1 A/AA audit of 17 pages against a running server (run `db:reset` first) |
| `npm run db:reset` / `npm run db:seed` | Wipe and re-seed / seed only if empty |
| `npm run illustrations` | Regenerate the original SVG illustrations in `public/illustrations` |

`e2e` and `a11y` use Playwright's Chromium. In this build environment it was pre-installed globally; elsewhere run `npm i -D playwright && npx playwright install chromium`.

Copy [`.env.example`](./.env.example) to `.env` if you want to customise `HOUSEFUL_DB`, `HOUSEFUL_ALLOW_RESET`, or `PORT`.

## Project layout

```
data/                    seed data: sourced listings (with provenance), fictional people, Spaces, products
docs/                    architecture diagrams, data model, server action contracts & operations guide
drizzle/                 SQL migrations (generated by drizzle-kit from src/server/db/schema.ts)
scripts/                 seed, e2e journey, a11y audit, illustration generator
src/domain/              pure TypeScript — matching, occupancy, dates, eligibility, request state machine
src/server/db/           schema + SQLite client (better-sqlite3 via Drizzle)
src/server/services/     use cases with authorization + transactions (profiles, spaces, applications, group applications, messaging, host, shop)
src/server/adapters/     boundaries for university verification, signatures, payments, notifications, distance
src/server/auth.ts       DEV-ONLY cookie identity + React.cache() page/action helpers
src/app/                 Next.js App Router pages + server actions (src/app/actions.ts)
src/components/          UI (Button, Input, Field, Pagination, roster, cards, compatibility, forms…)
tests/                   Vitest suites
```

See **[STATUS.md](./STATUS.md)**, **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**, and **[docs/OPERATIONS.md](./docs/OPERATIONS.md)** for architecture, ER & state diagrams, routes, Server Action contracts, deploy guides, and validation results.

## Outsourced work (phase 2)

Phase 2 was outsourced to a freelance developer, Alberto Ferrari: group requests, demo university verification, pagination, host management, shared UI components, ESLint and the `docs/` guides.

- **His changes:** the commit "Phase 2 delivery (freelancer Alberto Ferrari)" in this repository's history.
- **His report:** [docs/phase-2-freelancer-report.pdf](./docs/phase-2-freelancer-report.pdf).
- **Our acceptance check:** we re-ran his delivery ourselves: typecheck clean, 67/67 unit tests, production build passing. One defect was sent back to him: group requests add co-applicants without asking them first.

## Data provenance (short version)

- **14 Spaces** are built on publicly accessible St.Gallen listings (Flatfox, wgzimmer.ch, WG-Gesucht, tutti.ch), retrieved 22 Nov 2026 **via web-search results**: this build environment could not open those sites directly. Only facts stated in the results were recorded. URLs, retrieval date, advertised rent, availability and status are shown on each Space and on `/about`. House numbers and contact details are not stored.
- **2 Spaces** are fully synthetic and labelled "Fictional demo listing".
- **All people are fictional.** Residents shown in a sourced Space are explicitly *not* its occupants.
- **Photos are licensed examples, not the listed flats.** Interiors: 25 CC0 photos (StockSnap, retrieved via the Openverse API). Neighbourhood: 9 real St.Gallen street photos from Wikimedia Commons (CC BY / CC BY-SA), credited on every Space and listed in `data/photos.ts`. Listing photos are not reused because reuse permission is unknown. Host-created Spaces fall back to the original illustrations (`npm run illustrations`).
- Market, legal and administrative statements from the product brief (Art. 262 CO, 14-day registration, prices) are treated as research inputs needing verification.
