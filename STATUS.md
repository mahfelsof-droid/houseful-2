# Houseful — implementation status (phase 1)

Status as of 22 Nov 2026. This document describes what exists in the code, so phase 2 (deeper Space experience and student profiles) can build on it. It is not a production-readiness claim.

## Architecture

| Layer | Location | Notes |
| --- | --- | --- |
| UI | `src/app` (Next.js 16 App Router, React 19), `src/components` | Server components by default; client components in `src/components/client`. Tailwind CSS v4 tokens in `src/app/globals.css`. Typeface: Satoshi (Indian Type Foundry), loaded from the Fontshare CDN under the ITF Free Font License and not stored in the repo; falls back to system sans offline. Avatars: DiceBear "Notionists" (CC0) generated per person id. Icons: lucide-react. |
| Mutations | `src/app/actions.ts` | Server actions only. Each resolves the dev session user, calls one service, maps `DomainError` / `TransitionError` / `AuthError` to a user-facing message, then revalidates. |
| Services | `src/server/services/*` | Use cases: authorization, validation (Zod, `src/server/validation.ts`) and transactions. Take `(db, viewerId, input)`, so they are testable without HTTP. |
| Domain | `src/domain/*` | Pure TypeScript, no I/O: preference dimensions, matching, dates, occupancy (free intervals), eligibility, request state machine and confirmation blockers. |
| Data | `src/server/db/schema.ts` (Drizzle), `drizzle/` migrations, SQLite via better-sqlite3 | WAL mode, foreign keys on. One process-wide connection (`getDb()`); migrates and seeds automatically when empty. |
| Identity | `src/server/auth.ts` | **Dev only.** `hf_uid` cookie set by the welcome screen / persona switcher. `requirePageViewer()` / `requirePageUserId()` (with `React.cache()`) redirect cleanly in Server Components without noisy `AuthError` logs; `requireUserId()` throws `AuthError` in Server Actions. |
| Adapters | `src/server/adapters/index.ts` | Interfaces plus demo implementations: university verification (`UniversityVerifier`, email-domain + 6-digit demo code), typed-name signature (`legallyBinding: false`), payment (never charges), notifier (in-app only), straight-line distance helper. |

Conflict-sensitive writes (create request, accept, confirm move-in, add availability period) run in `BEGIN IMMEDIATE` transactions and re-check conflicts inside the transaction.

## Routes

| Route | Who | Purpose |
| --- | --- | --- |
| `/welcome` | anyone | Demo entry: 3 personas + "start fresh". Explains the demo. |
| `/onboarding` | new demo user | 4 steps: about you (name, photo, university, subject, level) → stay (status, home university, dates, budget) → intro, interests, languages → 7 habits with Flexible/Clear. |
| `/` | signed-in | Discover: search, filters (dates, max rent, min open places, furnished, smoke-free, guests), sort (fit / rent / earliest). With no query, pre-filters by the viewer's profile dates and budget. |
| `/spaces/[slug]?date=` | signed-in | Space page: gallery, roster for the selected date, about, routines, available places, fit explanation, house rules, neighbourhood, provenance, sticky summary with "Request to join". |
| `/spaces/[slug]/request/[periodId]` | signed-in, not host or member | Request form for one place: dates (prefilled and clipped to the free period), introduction, optional household question, preview of what the host sees. Redirects to the existing request if one is active. |
| `/spaces/[slug]/request/group` | signed-in, not host or member | Group request form for Spaces with 2+ open places: assign 2–4 applicants to distinct rooms, dates per room, shared intro & question. |
| `/people/[id]` | signed-in | Public profile, demo university verification badge, household & flatmate history, answer-by-answer comparison + pair score. |
| `/profile` | self | Edit all profile fields + simulated university email verification flow. |
| `/saved` | self | Saved Spaces. |
| `/requests` | applicant | Own requests (single & group) with progress. |
| `/requests/[id]` | applicant or host of that Space | Status steps, next action (accept/decline/withdraw/reopen/start paperwork), conversation, viewings, applicant card, fit, timeline. |
| `/requests/group/[id]` | group applicants or host | Unified group request view: members & rooms, group fit, shared conversation, atomic accept/decline/reopen/withdraw/paperwork/confirm actions. |
| `/requests/[id]/paperwork` | applicant or host | Agreement details (editable by host before confirmation), landlord consent (simulated), documents, two signatures, membership confirmation, move-in checklist. |
| `/messages`, `/messages/[id]` | participants | Inbox with unread counts; thread with housing context. |
| `/host` | main tenants | Request inbox grouped by stage, sortable by household fit or recency; hosted Spaces. |
| `/host/spaces/new` | signed-in | Create a Space (creator becomes main tenant with their own room). |
| `/host/spaces/[id]` | that Space's host | Rooms with a 12-month occupancy timeline, open/close places, add/edit rooms and rent, edit details and rules. |
| `/arrival` | signed-in | Locked preview until move-in is confirmed; then products grouped by Buy / Rent per semester / Shared flat item, basket, demo order, order history. |
| `/about` | anyone | Data & methodology: what's real, matching weights, distance policy, the sourced listing table, excluded listings, legal caveats. |

## Data model (SQLite)

- `users` (demo kind) · `profiles` (public + private fields, provenance `fictional_seed` / `user_entered`) · `preferences` (one row per answered dimension; JSON answer `{kind:"value",value}` or `{kind:"flexible"}`; a missing row means unanswered).
- `spaces` (rules, routines, amenities, photos as JSON; street name only, no house number; `location_precision`) · `listing_provenance` (1:1 with Space: kind, platform, URL and URL kind, retrieval date and method, advertised rent/availability text, availability status, stated furnishing/amenities/location, our summary, notes, `residents_fictional`, `photos_illustrative`).
- `rooms` (physical; rent + `rent_source` advertised/illustrative/host_entered + `rent_note`, deposit, furnishing, amenities, `from_source_listing`).
- `availability_periods` = **places** (room × date range, open/closed, sublet/permanent, min stay, `dates_source` advertised/demo/host_entered).
- `memberships` (user × Space × room × date range; role main_tenant/resident/subtenant). **Occupancy is always computed from memberships for the selected date.**
- `application_groups` (coordinates 2–4 child `applications` across distinct rooms in a Space, sharing one `conversations` row via `group_id`).
- `university_verifications` (demo university e-mail verification status, institution label, and private code/e-mail).
- `saved_spaces`.
- `applications` (one place + requested range; status) · `application_events` (audit trail) · `viewings` (proposed/confirmed/cancelled).
- `conversations` (kind `application` or `household`) · `conversation_participants` (`last_read_at` → unread) · `messages` (user/system, `is_sample` for seeded fictional messages).
- `agreements` (1:1 with application; rent, deposit, dates, notice wording, typed-name signatures + timestamps) · `landlord_consents` · `agreement_documents` (missing / sample_attached) · `move_in_tasks`.
- `products` (cost model purchase / semester_rental / shared_flat; illustrative price + brief range) · `orders` (basket → placed_demo) · `order_items`.

## Request state model

```
submitted → conversation → accepted → paperwork → confirmed
    ├→ declined (host) ──► conversation (host reopen)
    └→ withdrawn (applicant, from any active state)
```

- `submitted → conversation`: automatic when the host replies or a viewing is proposed/confirmed.
- `accepted` holds the room. Accepting fails if another accepted, paperwork or confirmed request overlaps the same room and dates, or if a confirmed membership already overlaps.
- `paperwork` creates the agreement, a consent record, 3 required documents and 5 checklist tasks.
- `confirmed` requires (re-checked in one transaction): consent `granted`, no missing documents, both signatures, and no overlapping membership in the room. Only this step creates a membership and adds the student to the household chat. Other open requests that overlap get a system note (they are not auto-declined).
- One active request per student per Space. Requested dates must fit fully inside a free interval of the place and respect the minimum stay.

## Matching (`src/domain/matching.ts`)

- Seven dimensions with 3–4 ordered options each (`src/domain/preferences.ts`): cleanliness, sleep/quiet hours, social atmosphere, guests, smoking, studying at home, shared meals.
- Default weights: smoking 1.5, cleanliness 1.3, quiet hours 1.3, guests 1.0, social 1.0, studying 1.0, meals 0.8. All configurable through `MatchingConfig`.
- Two concrete answers: similarity = 1 − |a − b| / (options − 1). If either answer is **flexible**: similarity 1 at 50% of the weight (never a disagreement). If either is **missing**: the dimension is excluded (never inflates the score).
- A score is shown only if at least 4 dimensions are answered by both; otherwise the result is `insufficient`. Confidence comes from the number of concrete pairs (≥5 high, ≥3 medium).
- Overlap = identical concrete answers. Difference worth discussing = similarity ≤ 0.34.
- Household fit = mean of individual scores against residents on the reference date, weighted by answered dimensions, plus the lowest individual match and per-dimension differences.
- Eligibility (budget, dates, furnishing, rules) is a separate module and filter. Hosts can sort applicants only by lifestyle fit or recency. No sensitive traits are stored.

## Design (phase 1.5 redesign)

Playtomic-inspired: light grey canvas, white cards, ink primary buttons, electric blue (`clay` token) for open places and the main call to action, green (`pine`) for fit and confirmations. Discover has a Spaces / **Open places** switch (one "open match" card per free place), a move-in month strip and filter chips. The Space page has a photo mosaic with a full-screen viewer, room photos on each place, and a sticky mobile "Request to join" bar. Profiles have a header card, interests and visual habit meters comparing the viewer with the person. Onboarding asks the seven habits one card at a time. Toasts confirm key actions.

## Map (free stack)

MapLibre GL JS (BSD) with OpenFreeMap "positron" vector tiles — no API key, no usage limits — and OpenStreetMap data (ODbL, attributed on every map). Coordinates were geocoded once with Nominatim (`data/geo.ts`): sourced flats with a published street sit on the street's centre (never a house number); postcode-only and fictional households are approximate areas drawn as dashed circles. Landmarks: HSG campus and St.Gallen main station. Discover has a **Map** view (price pills, click for a preview card); each Space page shows its location with dashed straight-line distances to HSG and the station (not travel times; no routing service is connected). If tiles can't load, a message appears and the list still works.

## Bus times to HSG

`scripts/fetch-transit.mjs` (run with `NODE_USE_ENV_PROXY=1` behind a proxy) queries the free Swiss timetable API transport.opendata.ch: for each Space it finds the nearest stops and the fastest connection to the university stops (Uni/Gatterstrasse, Uni/Dufourstrasse, Uni/Curtistrasse) on a weekday morning (Mon 30 Nov 2026, 07:45), adding an estimated walk to the stop (80 m/min, 1.3× detour). Results are stored in `data/transit.json` (a snapshot, re-runnable) and read by `src/lib/transit.ts`. When walking is within 2 minutes of the bus, the app recommends walking. Shown on cards, the Open places feed, map previews, and a "Getting to HSG" panel with the route, a walking alternative and a live-departures link (search.ch). Discover can sort by shortest trip to HSG. These are typical timetable times, not live forecasts.

## Reviews

Table `reviews` (kind `person` | `space`, 1–5 stars, text; person reviews carry tags, Space reviews carry household/condition/value sub-scores). Rules in `src/server/services/reviews.ts`: people can review each other only after their shared time in a household has started; only non-host residents whose stay has started can review a Space; one review per author and target (re-submitting updates it); no self-reviews. Seeded samples are labelled "Sample · fictional": 60 flatmate reviews composed from each fictional person's own habits, and Space reviews only for the two fictional households — none for Spaces based on real listings. Ratings appear on profiles, roster seats, Space headers and cards. The DEV switcher now lists all fictional residents so reviewing can be tried (e.g. Marco → Lea).

## Working features (verified)

Demo entry and personas; onboarding; profile editing with photo upload (resized client-side to 256 px, stored as a data URL); simulated university e-mail verification with verified badges and household/flatmate history on public profiles; SQL-backed discovery search (multi-token `LIKE`), area/rule/budget filters, commute sort, and URL pagination across Spaces, Open places, and Map views; Space page with date-aware roster; resident profiles; saving; single and group join requests (2–4 rooms, atomic all-or-nothing lifecycle); duplicate and date validation; messaging with persistence and unread counts; viewings; host inbox with fit ranking; accept/decline/withdraw/reopen; Space creation and editing; rooms, rent and places management with an occupancy timeline and host-side membership ending; paperwork (editable agreement terms with signature/consent reset, consent simulation, sample documents, typed signatures, blockers); membership confirmation with overlap protection; household chat access on confirmation (and removal on membership end); move-in checklist; arrival shop locked/unlocked; basket and demo orders; data and methodology page; reset from the CLI or the dev panel.

## Simulations and labelled content

- **Persona switcher** (bottom-left "DEV" pill): development only, not authentication.
- **Landlord consent**: "Prepare consent request (simulated)", then a dev-labelled "Simulate: consent granted / refused". No landlord is contacted.
- **Documents**: "Attach sample". No file is uploaded or verified.
- **Signatures**: the typed full name must match the profile; recorded with a timestamp; marked "not legally binding".
- **Orders**: totals are re-priced server-side; `paymentProvider` returns a `DEMO-…` reference and charges nothing; no payment fields exist.
- **Shared flat kit**: ordered for the flat at full price; the per-person figure is labelled as an indication that flatmates haven't agreed to.
- **Seeded messages** are flagged `is_sample` and shown as "Sample · fictional". There are no auto-replies; replying means switching persona.
- **Photos**: each seeded Space shows an example living space and bedroom (CC0, StockSnap via Openverse) plus a real St.Gallen street photo (Wikimedia Commons, CC BY/BY-SA). They are labelled "Example photo · not this flat", captioned and credited, with licence and source links. Host-created Spaces use generated illustrations.
- **Rooms and dates** that didn't come from a source are labelled "Illustrative rent" / "Demo dates".

## Seed data

- 16 Spaces: 14 based on sourced public listings (Flatfox ×9, wgzimmer.ch ×2, WG-Gesucht ×2, tutti.ch ×1) and 2 synthetic. 57 rooms, 21 open places, 41 memberships.
- 42 fictional people. Personas: Sofia (student), Lea (host), Noah (outgoing).
- 2 sample requests to Lea (Jonas in conversation, Emma submitted). Sample household messages in 2 Spaces. 9 products.
- Sourcing limitation: the build environment's network blocked the listing sites, so records come from **web-search result summaries** of the public listing URLs (retrieved 22 Nov 2026), not from the pages themselves. Most advertised dates have passed; every record is marked as current availability unknown or likely expired. Two wgzimmer.ch records and one tutti.ch record point to index/search pages because individual ad URLs weren't captured. 6 seen listings were excluded (reasons in `data/sourced-listings.ts`). These records should be re-verified against the live pages before reuse.

## Known limitations

- **No real authentication, production university SSO, qualified e-signature, payments, notifications, map or routing.** Adapter boundaries exist (university verification uses an in-app 6-digit demo code without sending e-mails).
- No real-time updates: the other side sees new messages after navigating or refreshing.
- No photo upload for Spaces. Photos are licensed examples, not the real flats. Showing real flat photos needs the advertiser's permission or a listing-partner agreement. Interior photos are 960 px wide.
- Distances: only 3 sourced Spaces with a street-level estimate show a straight-line km to the HSG main building, from coordinates we estimated ourselves. Others show none.
- Overlapping open requests are notified on confirmation but not auto-declined.
- Native date inputs render in the browser's locale; all other dates use "1 Feb 2027" and CHF uses the Swiss ’ separator.
- Single-process SQLite. The transactions protect within one server process; a multi-instance deployment would need a server database.
- Accessibility was checked with axe-core and keyboard basics only. No manual screen-reader pass yet.
- Tested in Chromium only (desktop 1280–1440 px, iPhone 13 emulation).

## Validation results (this build)

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` (Vitest, 3 files) | **45/45 pass**: matching (flexible ≠ disagreement, missing doesn't inflate, insufficient threshold, weights, household), dates/occupancy, state machine and actor rules, eligibility, and service tests on an in-memory DB (duplicate requests, date-fit and min-stay validation, accept-overlap conflict, confirm blockers, confirm-transaction race guard, decline/withdraw, unread semantics, profile privacy, participant-only access, host-only management, shop unlock, server-side order totals). |
| `npm run build` (clean `.next`) | Pass, 19 routes |
| `npm run e2e` (Playwright, fresh seed) | **19/19 steps pass**: enter as student → edit profile → filter (budget/dates/rules) → resident profile → save → request a specific place → duplicate guarded → message persists after refresh → switch to host → accept → host paperwork → student paperwork → confirm membership → demo order → refresh retains state; household chat unlocked; roster changes by date; no horizontal overflow on 12 pages at iPhone 13 width; skip link first in tab order; onboarding of a new student; zero console errors and zero failed responses. |
| `npm run a11y` (axe-core, fresh seed) | **0 WCAG 2.1 A/AA violations on 17 pages** (after darkening two colour tokens) |
| Server log during runs | 0 errors |

## Suggested next steps (phase 2)

- Richer profiles (prompts, photos, verification badge via the `UniversityVerifier` adapter) and Space pages (house tour, roster history, "who's leaving when").
- Group applications for multiple places; host-side membership management; agreement term editing.
- Real-time messaging (SSE) behind the current `sendMessage` service.
- Replace the dev identity with HSG SSO / edu-ID; re-verify sourced listings on their live pages or partner via a listing API.
