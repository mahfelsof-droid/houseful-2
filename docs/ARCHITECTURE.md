# Houseful — Architecture

This document describes the layered architecture, SQLite data model, request state machine, adapter boundaries, and Server Action contracts of Houseful.

## 1. Layered Architecture

Houseful follows a strict dependency direction: **App Router UI → Server Actions → Services → Domain + Data/Adapters**. Services take `(db, viewerId, input)` directly so all authorization, validation, and concurrency guards can be tested in Vitest without HTTP.

```mermaid
flowchart TD
  UI["App Router Pages & Client Components (src/app, src/components)"]
  Actions["Server Actions (src/app/actions.ts)"]
  Auth["Dev Session Helpers (src/server/auth.ts)"]
  Services["Use-Case Services (src/server/services/*)"]
  Validation["Zod Schemas (src/server/validation.ts)"]
  Domain["Pure Domain Logic (src/domain/*)"]
  Adapters["External Boundaries (src/server/adapters/index.ts)"]
  DB["Drizzle ORM + SQLite WAL (src/server/db/*)"]

  UI -->|RSC read| Auth
  UI -->|RSC read| Services
  UI -->|Mutations| Actions
  Actions -->|requireUserId| Auth
  Actions -->|Delegates| Services
  Services --> Validation
  Services --> Domain
  Services --> Adapters
  Services --> DB
```

### Authentication vs Page Rendering Separation (`src/server/auth.ts`)

In Next.js App Router, `src/app/(app)/layout.tsx` and child pages execute in parallel:
- **Server Components (`(app)` layout & pages)** call `requirePageViewer()` / `requirePageUserId()` (backed by `React.cache()`), which issue a clean `redirect("/welcome")` or `redirect("/onboarding")` without emitting unhandled `AuthError` stack traces in server logs.
- **Server Actions (`src/app/actions.ts`)** call `requireUserId()`, which throws `AuthError` and is caught by `run()` to return `{ error: string }`.

## 2. Data Model (SQLite / Drizzle)

```mermaid
erDiagram
  users ||--|| profiles : has
  users ||--o{ preferences : answers
  users ||--o| university_verifications : verifies
  users ||--o{ spaces : hosts
  spaces ||--|| listing_provenance : provenance
  spaces ||--o{ rooms : contains
  rooms ||--o{ availability_periods : offers
  spaces ||--o{ memberships : tracks
  rooms ||--o{ memberships : occupies
  users ||--o{ memberships : holds
  users ||--o{ saved_spaces : saves
  spaces ||--o{ saved_spaces : saved_in

  spaces ||--o{ application_groups : receives
  users ||--o{ application_groups : leads
  application_groups ||--o{ applications : groups
  spaces ||--o{ applications : targets
  rooms ||--o{ applications : requests
  availability_periods ||--o{ applications : books
  users ||--o{ applications : submits
  applications ||--o{ application_events : logs
  applications ||--o{ viewings : schedules

  spaces ||--o{ conversations : owns
  applications ||--o| conversations : thread
  application_groups ||--o| conversations : group_thread
  conversations ||--o{ conversation_participants : joins
  conversations ||--o{ messages : stores

  applications ||--o| agreements : generates
  agreements ||--|| landlord_consents : requires
  agreements ||--o{ agreement_documents : collects
  applications ||--o{ move_in_tasks : tracks

  users ||--o{ orders : places
  orders ||--o{ order_items : contains
  products ||--o{ order_items : item
  users ||--o{ reviews : writes
  spaces ||--o{ reviews : about
```

### Key Modeling Rules
- **Occupancy & Availability:** Rooms are physical units; `availability_periods` define offered windows; `memberships` (`active` or `ended`) define actual occupancy. Free intervals are computed dynamically via `freeIntervals(period, activeMemberships)` in `src/domain/occupancy.ts`.
- **Conflict-Sensitive Writes:** Request creation, group request creation, acceptance, agreement term edits, move-in confirmation, adding availability periods, and ending memberships run in `BEGIN IMMEDIATE` SQLite transactions.
- **Group Applications:** `application_groups` coordinates 2–4 child `applications` (each targeting a distinct room in the same Space) and shares a single `conversations` thread (`conversations.group_id`). Transitions are atomic across the entire group (all-or-nothing), while paperwork (`agreements`, `landlord_consents`, `agreement_documents`, `move_in_tasks`) is completed per room.
- **Privacy Boundaries:** `PublicProfile` never includes `lastName`, `email`, `arrivalDate`, `departureDate`, `budgetMaxChf`, `verificationEmail`, or `pendingDemoCode`.

## 3. Request & Group-Request State Machine (`src/domain/applications.ts`)

```mermaid
stateDiagram-v2
  [*] --> submitted: Applicant creates request
  submitted --> conversation: Host replies or viewing proposed/confirmed
  submitted --> accepted: Host accepts
  submitted --> declined: Host declines
  submitted --> withdrawn: Applicant withdraws

  conversation --> accepted: Host accepts
  conversation --> declined: Host declines
  conversation --> withdrawn: Applicant withdraws

  declined --> conversation: Host reopens (if dates still free)

  accepted --> paperwork: Host or Applicant starts paperwork
  accepted --> withdrawn: Applicant withdraws

  paperwork --> confirmed: Host confirms (consent + docs + 2 signatures + no overlap)
  paperwork --> withdrawn: Applicant withdraws

  confirmed --> [*]
  withdrawn --> [*]
```

- `declined → accepted` directly is forbidden; reopening always returns to `conversation`.
- `confirmed` and `withdrawn` are terminal (`TERMINAL_STATUSES`); `declined` and `withdrawn` are closed/read-only for messaging (`CLOSED_STATUSES` / `isClosed()`).

## 4. Discovery Pipeline (`src/server/services/spaces.ts`)

```mermaid
flowchart LR
  Params["URL SearchParams (q, area, minRent, maxRent, moveIn/Out, minPlaces, rules, sort, page)"]
  SQL["SQLite Query (published, savedOnly, area, tokenized LIKE, json_extract rules, EXISTS room/period prefilter)"]
  Graph["Load Graphs (rooms, periods, active memberships, holds, reviews)"]
  Domain["Domain Evaluation (freeIntervals, stayFit, evaluatePlace, householdCompatibility)"]
  SortSlice["Sort + Map Points (unpaginated) + Slice Page"]

  Params --> SQL --> Graph --> Domain --> SortSlice
```

- Text search (`q`) splits whitespace into tokens and runs parameterized `LOWER(...) LIKE ... ESCAPE '\'` across Space name, tagline, area, street, postcode, description, and provenance platform.
- Map view receives `allMapPoints` (all filtered geo points) while the card list and Open Places tab are paginated (`pageSize = 12`).

## 5. Adapter Boundaries (`src/server/adapters/index.ts`)

| Adapter | Current Demo Behaviour | Future Production Replacement |
| --- | --- | --- |
| `universityVerifier` | Recognises Swiss/partner university domains; issues deterministic 6-digit demo code shown in-app (`DemoTag`) | HSG / SWITCH edu-ID OIDC or transactional e-mail verification |
| `signatureProvider` | Records typed full name + timestamp (`legallyBinding: false`) | Swiss qualified e-signature provider (QES) |
| `paymentProvider` | Authorises `DEMO-...` reference without charging | Stripe / TWINT checkout |
| `notifier` | No-op (in-app messages/timeline serve as notifications) | Transactional e-mail / push notifications |

## 6. Server Actions Contract (`src/app/actions.ts`)

There are currently no HTTP REST routes (`src/app/api/*`); all client mutations call Next.js Server Actions. Every protected action uses `run()` (`requireUserId()` → service call → error mapping for `DomainError`, `AuthError`, `TransitionError` → `revalidatePath`).

| Action | Actor / Auth | Purpose |
| --- | --- | --- |
| `enterAs`, `switchPersona`, `startFresh`, `leaveDemo`, `resetDemoData` | Demo session | Manage `hf_uid` dev cookie and demo DB reset (`HOUSEFUL_ALLOW_RESET=0` disables reset) |
| `saveProfileAction` | Signed-in user | Validate & save profile + 7 preference answers |
| `startVerificationAction`, `confirmVerificationAction` | Signed-in user | Start/confirm demo university e-mail verification |
| `toggleSaveAction` | Signed-in user | Save / unsave a Space |
| `createRequestAction` | Signed-in non-host/non-member | Create standalone join request + conversation |
| `acceptAction`, `declineAction`, `reopenApplicationAction` | Host of Space | Standalone request decision transitions |
| `withdrawAction` | Applicant | Withdraw standalone request |
| `startPaperworkAction` | Host or Applicant | Create agreement, consent, documents, and checklist |
| `proposeViewingAction`, `respondViewingAction` | Request participants | Propose, confirm, or cancel viewings |
| `requestConsentAction`, `simulateConsentAction` | Host of Space | Prepare or simulate landlord consent |
| `attachDocAction` | Document owner | Attach sample document during paperwork |
| `signAction` | Applicant or Host | Record typed-name demo signature |
| `updateAgreementTermsAction` | Host of Space | Edit terms in `paperwork` (resets signatures, and consent if rent/dates changed) |
| `confirmMoveInAction` | Host of Space | Confirm standalone membership & unlock household chat + Arrival |
| `toggleTaskAction` | Applicant | Toggle move-in checklist item |
| `createGroupRequestAction` | Lead applicant | Create 2–4 person group request across distinct rooms + shared chat |
| `acceptGroupAction`, `declineGroupAction`, `reopenGroupAction`, `confirmGroupMoveInAction` | Host of Space | Atomic all-or-nothing group transitions |
| `withdrawGroupAction` | Any group member | Withdraw entire group request atomically |
| `startGroupPaperworkAction` | Host or any group member | Prepare paperwork for all child requests in the group |
| `sendMessageAction` | Conversation participant | Persist chat message; auto-moves `submitted → conversation` on host reply |
| `saveSpaceAction`, `saveRoomAction`, `addPeriodAction`, `closePeriodAction` | Host of Space | Create/update Spaces, rooms, and open places |
| `endMembershipAction` | Host of Space | End active non-host membership and remove from household chat |
| `setBasketItemAction`, `placeOrderAction` | Confirmed resident | Manage Arrival shop basket and place demo order |
| `personReviewAction`, `spaceReviewAction` | Eligible co-resident | Create or update 1–5 star person or Space review |
