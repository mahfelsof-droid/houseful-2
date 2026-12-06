import { and, eq, inArray, ne, asc, desc } from "drizzle-orm";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import {
  applications,
  applicationEvents,
  availabilityPeriods,
  rooms,
  spaces,
  memberships,
  profiles,
  conversations,
  conversationParticipants,
  messages,
  viewings,
  agreements,
  landlordConsents,
  agreementDocuments,
  moveInTasks,
} from "../db/schema";
import {
  assertTransition,
  confirmationBlockers,
  HOLDING_STATUSES,
  ACTIVE_STATUSES,
  STATUS_LABEL,
  type ApplicationStatus,
  type Actor,
} from "@/domain/applications";
import { addDays, formatDate, formatRange, monthsBetween, rangesOverlap, todayIso, type DateRange } from "@/domain/dates";
import { freeIntervals, stayFit, conflictsWith } from "@/domain/occupancy";
import { householdCompatibility, type HouseholdResult } from "@/domain/matching";
import { agreementTermsSchema, applicationSchema, signSchema, viewingSchema } from "../validation";
import { signatureProvider, notifier } from "../adapters";
import { getPublicProfiles, type PublicProfile } from "./profiles";
import { conflict, forbidden, invalid, notFound } from "./errors";

type AppRow = typeof applications.$inferSelect;
type TX = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Q = DB | TX;

// ── helpers ───────────────────────────────────────────────────────────────

function loadApp(db: Q, id: string) {
  const app = db.select().from(applications).where(eq(applications.id, id)).get();
  if (!app) throw notFound("That request");
  const space = db.select().from(spaces).where(eq(spaces.id, app.spaceId)).get()!;
  return { app, space };
}

/** Authorise and return the viewer's role on a request. */
function actorFor(viewerId: string, app: AppRow, hostUserId: string): Exclude<Actor, "system"> {
  if (viewerId === app.applicantId) return "applicant";
  if (viewerId === hostUserId) return "host";
  throw forbidden("Only the applicant and the main tenant can see this request.");
}

export function appConversationId(db: Q, appId: string): string {
  const direct = db.select({ id: conversations.id }).from(conversations).where(eq(conversations.applicationId, appId)).get();
  if (direct) return direct.id;
  const app = db.select({ groupId: applications.groupId }).from(applications).where(eq(applications.id, appId)).get();
  if (app?.groupId) {
    const grp = db.select({ id: conversations.id }).from(conversations).where(eq(conversations.groupId, app.groupId)).get();
    if (grp) return grp.id;
  }
  throw notFound("The conversation");
}

/** Adds a system note. The actor who caused it has, by definition, already seen it. */
export function systemMessage(db: Q, conversationId: string, body: string, actorId?: string | null) {
  const at = nowIso();
  db.insert(messages).values({ id: newId("msg"), conversationId, senderId: null, body, kind: "system", isSample: false, createdAt: at }).run();
  if (actorId) {
    db.update(conversationParticipants)
      .set({ lastReadAt: at })
      .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, actorId)))
      .run();
  }
}

export function recordTransition(db: Q, app: AppRow, to: ApplicationStatus, actorId: string | null, note: string | null = null, emitMessage = true) {
  const now = nowIso();
  db.update(applications).set({ status: to, updatedAt: now }).where(eq(applications.id, app.id)).run();
  db.insert(applicationEvents)
    .values({ id: newId("ev"), applicationId: app.id, fromStatus: app.status, toStatus: to, actorId, note, createdAt: now })
    .run();
  if (emitMessage) {
    systemMessage(db, appConversationId(db, app.id), `Status: ${STATUS_LABEL[to]}${note ? ` — ${note}` : ""}`, actorId);
  }
}

export function occupiedRangesForRoom(db: Q, roomId: string): DateRange[] {
  return db
    .select({ start: memberships.startDate, end: memberships.endDate })
    .from(memberships)
    .where(and(eq(memberships.roomId, roomId), eq(memberships.status, "active")))
    .all();
}

function fullName(db: Q, userId: string) {
  const p = db.select({ f: profiles.firstName, l: profiles.lastName }).from(profiles).where(eq(profiles.userId, userId)).get();
  return p ? `${p.f} ${p.l}` : "";
}

// ── create ────────────────────────────────────────────────────────────────

export function createApplication(db: DB, viewerId: string, input: unknown, today = todayIso()): string {
  const parsed = applicationSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the request.");
  const v = parsed.data;

  return db.transaction(
    (tx) => {
      const period = tx.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, v.periodId)).get();
      if (!period || period.status !== "open") throw notFound("That place");
      const room = tx.select().from(rooms).where(eq(rooms.id, period.roomId)).get()!;
      const space = tx.select().from(spaces).where(eq(spaces.id, room.spaceId)).get()!;
      if (!space.published) throw notFound("That Space");
      if (space.hostUserId === viewerId) throw forbidden("You manage this Space, so you can't request a place in it.");

      const profile = tx.select().from(profiles).where(eq(profiles.userId, viewerId)).get();
      if (!profile?.onboardedAt) throw invalid("Complete your profile before requesting a place.");

      const isMember = tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.spaceId, space.id), eq(memberships.userId, viewerId), eq(memberships.status, "active")))
        .get();
      if (isMember) throw conflict("You already live in this Space.");

      const duplicate = tx
        .select({ id: applications.id })
        .from(applications)
        .where(
          and(
            eq(applications.spaceId, space.id),
            eq(applications.applicantId, viewerId),
            inArray(applications.status, ACTIVE_STATUSES as ApplicationStatus[]),
          ),
        )
        .get();
      if (duplicate) throw conflict("You already have an active request for this Space. Withdraw it first to request a different place.");

      if (v.startDate < today) throw invalid("Your move-in date can't be in the past.");
      if (period.endDate && !v.endDate) throw invalid(`This place ends on ${formatDate(period.endDate)} — please add a move-out date.`);
      const stay: DateRange = { start: v.startDate, end: v.endDate };
      const free = freeIntervals({ start: period.startDate, end: period.endDate }, occupiedRangesForRoom(tx, room.id));
      if (stayFit(free, stay) !== "full") {
        throw invalid(`Those dates aren't fully available for this place. Free: ${free.map(formatRange).join("; ") || "none"}.`);
      }
      if (period.minStayMonths && v.endDate && monthsBetween(v.startDate, v.endDate) < period.minStayMonths) {
        throw invalid(`This place has a minimum stay of ${period.minStayMonths} months.`);
      }

      const now = nowIso();
      const id = newId("ap");
      tx.insert(applications)
        .values({
          id,
          spaceId: space.id,
          roomId: room.id,
          periodId: period.id,
          applicantId: viewerId,
          startDate: v.startDate,
          endDate: v.endDate,
          intro: v.intro,
          householdQuestion: v.householdQuestion,
          status: "submitted",
          decisionNote: null,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.insert(applicationEvents).values({ id: newId("ev"), applicationId: id, fromStatus: null, toStatus: "submitted", actorId: viewerId, note: null, createdAt: now }).run();

      const convId = newId("cv");
      tx.insert(conversations).values({ id: convId, kind: "application", spaceId: space.id, applicationId: id, createdAt: now }).run();
      tx.insert(conversationParticipants).values({ conversationId: convId, userId: viewerId, lastReadAt: now }).run();
      tx.insert(conversationParticipants).values({ conversationId: convId, userId: space.hostUserId, lastReadAt: null }).run();
      systemMessage(tx, convId, `Request sent for ${room.name} · ${formatRange(stay)}. This doesn't give access to the household's private chat.`, viewerId);
      tx.insert(messages).values({ id: newId("msg"), conversationId: convId, senderId: viewerId, body: v.intro, kind: "user", isSample: false, createdAt: now }).run();
      if (v.householdQuestion) {
        tx.insert(messages)
          .values({ id: newId("msg"), conversationId: convId, senderId: viewerId, body: `Question for the household: ${v.householdQuestion}`, kind: "user", isSample: false, createdAt: nowIso() })
          .run();
      }
      notifier.notify(space.hostUserId, `New request for ${space.name}`);
      return id;
    },
    { behavior: "immediate" },
  );
}

// ── read ──────────────────────────────────────────────────────────────────

export interface ApplicationView {
  app: AppRow;
  role: "applicant" | "host";
  space: typeof spaces.$inferSelect;
  room: typeof rooms.$inferSelect;
  period: typeof availabilityPeriods.$inferSelect;
  applicant: PublicProfile;
  host: PublicProfile;
  household: HouseholdResult;
  events: (typeof applicationEvents.$inferSelect)[];
  viewings: (typeof viewings.$inferSelect)[];
  conversationId: string;
  hasAgreement: boolean;
}

function householdFor(db: Q, app: AppRow, applicant: PublicProfile): HouseholdResult {
  const members = db
    .select()
    .from(memberships)
    .where(and(eq(memberships.spaceId, app.spaceId), eq(memberships.status, "active"), ne(memberships.userId, app.applicantId)))
    .all()
    .filter((m) => rangesOverlap({ start: m.startDate, end: m.endDate }, { start: app.startDate, end: app.startDate }));
  const ids = [...new Set(members.map((m) => m.userId))];
  const profs = getPublicProfiles(db as DB, ids);
  return householdCompatibility(
    applicant.preferences,
    ids.map((id) => ({ id, name: profs.get(id)!.firstName, preferences: profs.get(id)!.preferences })),
  );
}

export function getApplication(db: DB, viewerId: string, id: string): ApplicationView {
  const { app, space } = loadApp(db, id);
  const role = actorFor(viewerId, app, space.hostUserId);
  const room = db.select().from(rooms).where(eq(rooms.id, app.roomId)).get()!;
  const period = db.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, app.periodId)).get()!;
  const profs = getPublicProfiles(db, [app.applicantId, space.hostUserId]);
  const applicant = profs.get(app.applicantId)!;
  return {
    app,
    role,
    space,
    room,
    period,
    applicant,
    host: profs.get(space.hostUserId)!,
    household: householdFor(db, app, applicant),
    events: db.select().from(applicationEvents).where(eq(applicationEvents.applicationId, id)).orderBy(asc(applicationEvents.createdAt)).all(),
    viewings: db.select().from(viewings).where(eq(viewings.applicationId, id)).orderBy(asc(viewings.scheduledAt)).all(),
    conversationId: appConversationId(db, id),
    hasAgreement: !!db.select({ id: agreements.id }).from(agreements).where(eq(agreements.applicationId, id)).get(),
  };
}

export interface ApplicationSummary {
  id: string;
  groupId: string | null;
  groupSize: number;
  status: ApplicationStatus;
  spaceSlug: string;
  spaceName: string;
  spacePhoto: string | null;
  roomName: string;
  rentChf: number;
  startDate: string;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
  applicant: PublicProfile;
  household: HouseholdResult | null;
}

function summarize(db: DB, rows: AppRow[], withFit: boolean): ApplicationSummary[] {
  if (rows.length === 0) return [];
  const spaceRows = db.select().from(spaces).where(inArray(spaces.id, [...new Set(rows.map((r) => r.spaceId))])).all();
  const roomRows = db.select().from(rooms).where(inArray(rooms.id, [...new Set(rows.map((r) => r.roomId))])).all();
  const profs = getPublicProfiles(db, [...new Set(rows.map((r) => r.applicantId))]);
  const groupIds = [...new Set(rows.map((r) => r.groupId).filter(Boolean) as string[])];
  const groupCounts = new Map<string, number>();
  if (groupIds.length) {
    for (const r of db.select({ groupId: applications.groupId }).from(applications).where(inArray(applications.groupId, groupIds)).all()) {
      if (r.groupId) groupCounts.set(r.groupId, (groupCounts.get(r.groupId) ?? 0) + 1);
    }
  }
  return rows.map((a) => {
    const s = spaceRows.find((x) => x.id === a.spaceId)!;
    const r = roomRows.find((x) => x.id === a.roomId)!;
    const applicant = profs.get(a.applicantId)!;
    return {
      id: a.id,
      groupId: a.groupId ?? null,
      groupSize: a.groupId ? (groupCounts.get(a.groupId) ?? 1) : 1,
      status: a.status,
      spaceSlug: s.slug,
      spaceName: s.name,
      spacePhoto: s.photos[0]?.src ?? null,
      roomName: r.name,
      rentChf: r.rentChf,
      startDate: a.startDate,
      endDate: a.endDate,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      applicant,
      household: withFit ? householdFor(db, a, applicant) : null,
    };
  });
}

export function listMyApplications(db: DB, viewerId: string): ApplicationSummary[] {
  const rows = db.select().from(applications).where(eq(applications.applicantId, viewerId)).orderBy(desc(applications.updatedAt)).all();
  return summarize(db, rows, false);
}

/**
 * Requests to Spaces the viewer hosts. Sorting uses ONLY lifestyle fit or
 * recency — never sensitive traits (none are stored).
 */
export function listHostApplications(db: DB, viewerId: string, sort: "fit" | "recent" = "fit"): ApplicationSummary[] {
  const hosted = db.select({ id: spaces.id }).from(spaces).where(eq(spaces.hostUserId, viewerId)).all().map((s) => s.id);
  if (hosted.length === 0) return [];
  const rows = db.select().from(applications).where(inArray(applications.spaceId, hosted)).orderBy(desc(applications.updatedAt)).all();
  const list = summarize(db, rows, true);
  if (sort === "fit") {
    const s = (x: ApplicationSummary) => (x.household?.kind === "score" ? x.household.score : -1);
    list.sort((a, b) => s(b) - s(a) || (a.createdAt < b.createdAt ? -1 : 1));
  }
  return list;
}

// ── transitions ───────────────────────────────────────────────────────────

function assertStandalone(app: AppRow) {
  if (app.groupId) throw invalid("This request is part of a group request — manage it from the group request page.");
}

export function acceptApplication(db: DB, viewerId: string, id: string, note?: string | null) {
  db.transaction(
    (tx) => {
      const { app, space } = loadApp(tx, id);
      assertStandalone(app);
      const role = actorFor(viewerId, app, space.hostUserId);
      assertTransition(app.status, "accepted", role);
      const stay = { start: app.startDate, end: app.endDate };
      // Another applicant already holds overlapping dates for this room?
      const holds = tx
        .select()
        .from(applications)
        .where(and(eq(applications.roomId, app.roomId), ne(applications.id, app.id), inArray(applications.status, HOLDING_STATUSES as ApplicationStatus[])))
        .all();
      if (holds.some((h) => rangesOverlap(stay, { start: h.startDate, end: h.endDate }))) {
        throw conflict("Another request for overlapping dates in this room has already been accepted.");
      }
      if (conflictsWith(stay, occupiedRangesForRoom(tx, app.roomId))) {
        throw conflict("The room is already occupied for part of these dates.");
      }
      recordTransition(tx, app, "accepted", viewerId, note?.trim() || "Accepted by the main tenant. Landlord consent and signatures are still needed.");
      tx.update(applications).set({ decisionNote: note?.trim() || null }).where(eq(applications.id, id)).run();
    },
    { behavior: "immediate" },
  );
}

export function declineApplication(db: DB, viewerId: string, id: string, note?: string | null) {
  db.transaction((tx) => {
    const { app, space } = loadApp(tx, id);
    assertStandalone(app);
    const role = actorFor(viewerId, app, space.hostUserId);
    assertTransition(app.status, "declined", role);
    recordTransition(tx, app, "declined", viewerId, note?.trim() || null);
    tx.update(applications).set({ decisionNote: note?.trim() || null }).where(eq(applications.id, id)).run();
  });
}

export function withdrawApplication(db: DB, viewerId: string, id: string) {
  db.transaction((tx) => {
    const { app, space } = loadApp(tx, id);
    assertStandalone(app);
    const role = actorFor(viewerId, app, space.hostUserId);
    assertTransition(app.status, "withdrawn", role);
    recordTransition(tx, app, "withdrawn", viewerId);
  });
}

export function reopenApplication(db: DB, viewerId: string, id: string, note?: string | null, today = todayIso()) {
  db.transaction(
    (tx) => {
      const { app, space } = loadApp(tx, id);
      assertStandalone(app);
      const role = actorFor(viewerId, app, space.hostUserId);
      assertTransition(app.status, "conversation", role);

      const period = tx.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, app.periodId)).get();
      if (!period || period.status !== "open") throw conflict("This place is no longer open.");

      const isMember = tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.spaceId, space.id), eq(memberships.userId, app.applicantId), eq(memberships.status, "active")))
        .get();
      if (isMember) throw conflict("The applicant already has an active membership in this Space.");

      const otherActive = tx
        .select({ id: applications.id })
        .from(applications)
        .where(
          and(
            eq(applications.spaceId, space.id),
            eq(applications.applicantId, app.applicantId),
            ne(applications.id, app.id),
            inArray(applications.status, ACTIVE_STATUSES as ApplicationStatus[]),
          ),
        )
        .get();
      if (otherActive) throw conflict("This student already has another active request for this Space.");

      if (app.startDate < today) throw invalid("The original move-in date is now in the past.");
      const free = freeIntervals({ start: period.startDate, end: period.endDate }, occupiedRangesForRoom(tx, app.roomId));
      if (stayFit(free, { start: app.startDate, end: app.endDate }) !== "full") {
        throw conflict("The requested dates are no longer fully available for this place.");
      }

      const trimmed = note?.trim() || null;
      recordTransition(tx, app, "conversation", viewerId, trimmed ?? "Request reopened by main tenant");
      tx.update(applications).set({ decisionNote: trimmed }).where(eq(applications.id, id)).run();
    },
    { behavior: "immediate" },
  );
}

// ── viewings ──────────────────────────────────────────────────────────────

export function proposeViewing(db: DB, viewerId: string, input: unknown) {
  const parsed = viewingSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the viewing.");
  const v = parsed.data;
  db.transaction((tx) => {
    const { app, space } = loadApp(tx, v.applicationId);
    const role = actorFor(viewerId, app, space.hostUserId);
    if (!["submitted", "conversation", "accepted"].includes(app.status)) throw invalid("Viewings can only be arranged while a request is open.");
    if (v.scheduledAt.slice(0, 10) < todayIso()) throw invalid("Pick a time in the future.");
    tx.insert(viewings).values({ id: newId("vw"), applicationId: app.id, mode: v.mode, scheduledAt: v.scheduledAt, status: "proposed", proposedBy: viewerId, createdAt: nowIso() }).run();
    systemMessage(tx, appConversationId(tx, app.id), `${v.mode === "video" ? "Video" : "In-person"} viewing proposed for ${formatDate(v.scheduledAt.slice(0, 10))}, ${v.scheduledAt.slice(11)} (St.Gallen time).`, viewerId);
    if (app.status === "submitted" && role === "host") recordTransition(tx, app, "conversation", viewerId, "Viewing proposed");
  });
}

export function respondViewing(db: DB, viewerId: string, viewingId: string, response: "confirmed" | "cancelled") {
  db.transaction((tx) => {
    const vw = tx.select().from(viewings).where(eq(viewings.id, viewingId)).get();
    if (!vw) throw notFound("That viewing");
    const { app, space } = loadApp(tx, vw.applicationId);
    actorFor(viewerId, app, space.hostUserId);
    if (vw.status !== "proposed" && !(vw.status === "confirmed" && response === "cancelled")) throw invalid("This viewing can't be changed any more.");
    if (response === "confirmed" && vw.proposedBy === viewerId) throw invalid("The other person needs to confirm your proposal.");
    tx.update(viewings).set({ status: response }).where(eq(viewings.id, viewingId)).run();
    systemMessage(tx, appConversationId(tx, app.id), `Viewing on ${formatDate(vw.scheduledAt.slice(0, 10))} ${response}.`, viewerId);
    if (response === "confirmed" && app.status === "submitted") recordTransition(tx, app, "conversation", viewerId, "Viewing confirmed");
  });
}

/** Called when a message is sent in a request conversation. */
export function onHostMessage(db: Q, applicationId: string, senderId: string) {
  const { app, space } = loadApp(db, applicationId);
  if (senderId === space.hostUserId && app.status === "submitted") recordTransition(db, app, "conversation", senderId, "Main tenant replied");
}

// ── paperwork (simulated) ─────────────────────────────────────────────────

const SUBTENANT_DOCS = [
  { kind: "id_copy", label: "Copy of passport or ID card" },
  { kind: "enrolment", label: "Enrolment confirmation (or exchange admission letter)" },
];
const MAIN_TENANT_DOCS = [{ kind: "main_lease", label: "Excerpt of the main lease showing the rent" }];

export function preparePaperworkForApp(tx: Q, app: AppRow, room: typeof rooms.$inferSelect, now: string) {
  const agreementId = newId("ag");
  const utilitiesIncluded = !/net|extra|not stated/i.test(room.rentNote ?? "");
  tx.insert(agreements)
    .values({
      id: agreementId,
      applicationId: app.id,
      roomId: room.id,
      rentChf: room.rentChf,
      depositChf: room.depositChf ?? room.rentChf,
      startDate: app.startDate,
      endDate: app.endDate,
      noticeTerms: app.endDate
        ? "Fixed-term sublet ending on the move-out date. Early termination only by mutual written agreement (sample wording)."
        : "Open-ended sublet; three months' notice to the end of a month (sample wording).",
      utilitiesIncluded,
      createdAt: now,
    })
    .run();
  tx.insert(landlordConsents)
    .values({ agreementId, landlordLabel: "Landlord / property management (simulated)", status: "not_requested", requestedAt: null, respondedAt: null, note: null })
    .run();
  for (const d of SUBTENANT_DOCS) tx.insert(agreementDocuments).values({ id: newId("doc"), agreementId, kind: d.kind, label: d.label, owner: "subtenant", status: "missing", updatedAt: now }).run();
  for (const d of MAIN_TENANT_DOCS) tx.insert(agreementDocuments).values({ id: newId("doc"), agreementId, kind: d.kind, label: d.label, owner: "main_tenant", status: "missing", updatedAt: now }).run();
  const tasks: [string, string, string | null][] = [
    ["Agree a key handover time", "Message the main tenant with your arrival time.", addDays(app.startDate, -3)],
    ["Pay the deposit", "Arrange directly with the main tenant. This demo does not handle money.", addDays(app.startDate, -7)],
    ["Move-in check", "Walk through the room together and note any existing damage.", app.startDate],
    [
      "Register with the city of St.Gallen",
      "The brief notes a 14-day registration duty for new residents (sGS 453.1). Verify current rules with Stadt St.Gallen before relying on this.",
      addDays(app.startDate, 14),
    ],
    ["Check insurance", "Personal liability and household contents insurance are commonly expected. Check what your lease requires.", addDays(app.startDate, 14)],
  ];
  tasks.forEach(([label, detail, due], i) =>
    tx.insert(moveInTasks).values({ id: newId("task"), applicationId: app.id, label, detail, dueDate: due, done: false, sortOrder: i }).run(),
  );
}

export function startPaperwork(db: DB, viewerId: string, id: string) {
  db.transaction((tx) => {
    const { app, space } = loadApp(tx, id);
    assertStandalone(app);
    const role = actorFor(viewerId, app, space.hostUserId);
    assertTransition(app.status, "paperwork", role);
    const room = tx.select().from(rooms).where(eq(rooms.id, app.roomId)).get()!;
    preparePaperworkForApp(tx, app, room, nowIso());
    recordTransition(tx, app, "paperwork", viewerId, "Demo sublet agreement prepared");
  });
}

export function getPaperwork(db: DB, viewerId: string, id: string) {
  const { app, space } = loadApp(db, id);
  const role = actorFor(viewerId, app, space.hostUserId);
  const agreement = db.select().from(agreements).where(eq(agreements.applicationId, id)).get() ?? null;
  if (!agreement) return { role, app, space, agreement: null, consent: null, documents: [], tasks: [], blockers: [] as string[] };
  const consent = db.select().from(landlordConsents).where(eq(landlordConsents.agreementId, agreement.id)).get()!;
  const documents = db.select().from(agreementDocuments).where(eq(agreementDocuments.agreementId, agreement.id)).all();
  const tasks = db.select().from(moveInTasks).where(eq(moveInTasks.applicationId, id)).orderBy(asc(moveInTasks.sortOrder)).all();
  const room = db.select().from(rooms).where(eq(rooms.id, app.roomId)).get()!;
  const blockers = confirmationBlockers({
    subtenantSigned: !!agreement.subtenantSignedAt,
    mainTenantSigned: !!agreement.mainTenantSignedAt,
    consent: consent.status,
    documentsMissing: documents.filter((d) => d.status === "missing").length,
  });
  const names = { subtenant: fullName(db, app.applicantId), mainTenant: fullName(db, space.hostUserId) };
  return { role, app, space, room, agreement, consent, documents, tasks, blockers, names };
}

export function loadAgreement(db: Q, id: string) {
  const agreement = db.select().from(agreements).where(eq(agreements.applicationId, id)).get();
  if (!agreement) throw invalid("Paperwork hasn't started for this request.");
  return agreement;
}

/**
 * Updates agreement terms during paperwork (host-only).
 * Resets any existing signatures if terms changed, and resets landlord consent
 * if rent or dates changed.
 */
export function updateAgreementTerms(db: DB, viewerId: string, input: unknown, today = todayIso()) {
  const parsed = agreementTermsSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the agreement terms.");
  const v = parsed.data;
  db.transaction(
    (tx) => {
      const { app, space } = loadApp(tx, v.applicationId);
      const role = actorFor(viewerId, app, space.hostUserId);
      if (role !== "host") throw forbidden("Only the main tenant can edit agreement terms.");
      if (app.status !== "paperwork") throw invalid("Agreement terms can only be edited during paperwork.");
      const ag = loadAgreement(tx, app.id);

      const datesChanged = v.startDate !== ag.startDate || (v.endDate ?? null) !== (ag.endDate ?? null);
      if (datesChanged) {
        if (v.startDate < today && v.startDate !== ag.startDate) throw invalid("Move-in date can't be in the past.");
        const period = tx.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, app.periodId)).get();
        if (!period || period.status !== "open") throw conflict("This place is no longer open.");
        if (period.endDate && !v.endDate) throw invalid(`This place ends on ${formatDate(period.endDate)} — please keep a move-out date.`);
        const stay: DateRange = { start: v.startDate, end: v.endDate };
        const free = freeIntervals({ start: period.startDate, end: period.endDate }, occupiedRangesForRoom(tx, app.roomId));
        if (stayFit(free, stay) !== "full") {
          throw invalid(`Those dates aren't fully available for this place. Free: ${free.map(formatRange).join("; ") || "none"}.`);
        }
        if (period.minStayMonths && v.endDate && monthsBetween(v.startDate, v.endDate) < period.minStayMonths) {
          throw invalid(`This place has a minimum stay of ${period.minStayMonths} months.`);
        }
        const holds = tx
          .select()
          .from(applications)
          .where(and(eq(applications.roomId, app.roomId), ne(applications.id, app.id), inArray(applications.status, HOLDING_STATUSES as ApplicationStatus[])))
          .all();
        if (holds.some((h) => rangesOverlap(stay, { start: h.startDate, end: h.endDate }))) {
          throw conflict("Another request for overlapping dates in this room is already held.");
        }
        tx.update(applications).set({ startDate: v.startDate, endDate: v.endDate, updatedAt: nowIso() }).where(eq(applications.id, app.id)).run();
      }

      const rentOrDatesChanged = v.rentChf !== ag.rentChf || datesChanged;
      const anyChanged =
        rentOrDatesChanged ||
        v.depositChf !== ag.depositChf ||
        v.noticeTerms !== ag.noticeTerms ||
        v.utilitiesIncluded !== ag.utilitiesIncluded;
      if (!anyChanged) return;

      const hadSignatures = !!(ag.subtenantSignedAt || ag.mainTenantSignedAt);
      tx.update(agreements)
        .set({
          rentChf: v.rentChf,
          depositChf: v.depositChf,
          startDate: v.startDate,
          endDate: v.endDate,
          noticeTerms: v.noticeTerms,
          utilitiesIncluded: v.utilitiesIncluded,
          subtenantSignedName: null,
          subtenantSignedAt: null,
          mainTenantSignedName: null,
          mainTenantSignedAt: null,
        })
        .where(eq(agreements.id, ag.id))
        .run();

      let consentReset = false;
      if (rentOrDatesChanged) {
        const c = tx.select().from(landlordConsents).where(eq(landlordConsents.agreementId, ag.id)).get();
        if (c && c.status !== "not_requested") {
          consentReset = true;
          tx.update(landlordConsents)
            .set({ status: "not_requested", requestedAt: null, respondedAt: null, note: null })
            .where(eq(landlordConsents.agreementId, ag.id))
            .run();
        }
      }

      const notes: string[] = [];
      if (hadSignatures) notes.push("previous signatures were cleared");
      if (consentReset) notes.push("landlord consent must be requested again");
      systemMessage(
        tx,
        appConversationId(tx, app.id),
        `Agreement terms updated (${v.rentChf} CHF/mo, deposit ${v.depositChf} CHF, ${formatRange({ start: v.startDate, end: v.endDate })})${notes.length ? ` — ${notes.join(" and ")}` : ""}.`,
        viewerId,
      );
    },
    { behavior: "immediate" },
  );
}

export function requestLandlordConsent(db: DB, viewerId: string, id: string) {
  db.transaction((tx) => {
    const { app, space } = loadApp(tx, id);
    if (actorFor(viewerId, app, space.hostUserId) !== "host") throw forbidden("Only the main tenant asks the landlord for consent.");
    if (app.status !== "paperwork") throw invalid("Consent can only be requested during paperwork.");
    const ag = loadAgreement(tx, id);
    const c = tx.select().from(landlordConsents).where(eq(landlordConsents.agreementId, ag.id)).get()!;
    if (c.status === "granted") throw invalid("Consent was already granted.");
    tx.update(landlordConsents).set({ status: "requested", requestedAt: nowIso(), respondedAt: null }).where(eq(landlordConsents.agreementId, ag.id)).run();
    systemMessage(tx, appConversationId(tx, id), "Landlord consent request prepared with names, rent, dates and return date. (Simulated — no landlord was contacted.)", viewerId);
  });
}

/** DEV SIMULATION: stands in for the landlord's reply. Clearly labelled in the UI. */
export function simulateLandlordResponse(db: DB, viewerId: string, id: string, outcome: "granted" | "refused") {
  db.transaction((tx) => {
    const { app, space } = loadApp(tx, id);
    if (actorFor(viewerId, app, space.hostUserId) !== "host") throw forbidden();
    const ag = loadAgreement(tx, id);
    const c = tx.select().from(landlordConsents).where(eq(landlordConsents.agreementId, ag.id)).get()!;
    if (c.status !== "requested") throw invalid("Send the consent request first.");
    tx.update(landlordConsents)
      .set({ status: outcome, respondedAt: nowIso(), note: "Simulated response for the demo" })
      .where(eq(landlordConsents.agreementId, ag.id))
      .run();
    systemMessage(tx, appConversationId(tx, id), `Simulated landlord response: consent ${outcome}.`, viewerId);
  });
}

export function attachSampleDocument(db: DB, viewerId: string, docId: string) {
  db.transaction((tx) => {
    const doc = tx.select().from(agreementDocuments).where(eq(agreementDocuments.id, docId)).get();
    if (!doc) throw notFound("That document");
    const ag = tx.select().from(agreements).where(eq(agreements.id, doc.agreementId)).get()!;
    const { app, space } = loadApp(tx, ag.applicationId);
    const role = actorFor(viewerId, app, space.hostUserId);
    if ((doc.owner === "subtenant" && role !== "applicant") || (doc.owner === "main_tenant" && role !== "host")) {
      throw forbidden("Only the person this document belongs to can attach it.");
    }
    if (app.status !== "paperwork") throw invalid("Documents can only be added during paperwork.");
    tx.update(agreementDocuments).set({ status: "sample_attached", updatedAt: nowIso() }).where(eq(agreementDocuments.id, docId)).run();
  });
}

export function signAgreement(db: DB, viewerId: string, input: unknown) {
  const parsed = signSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Type your name to sign.");
  const { applicationId, typedName } = parsed.data;
  db.transaction((tx) => {
    const { app, space } = loadApp(tx, applicationId);
    const role = actorFor(viewerId, app, space.hostUserId);
    if (app.status !== "paperwork") throw invalid("The agreement can only be signed during paperwork.");
    const expected = fullName(tx, viewerId);
    if (typedName.trim().toLowerCase() !== expected.toLowerCase()) throw invalid(`Type your full name exactly as on your profile: ${expected}.`);
    const ag = loadAgreement(tx, applicationId);
    const sig = signatureProvider.sign({ signerName: typedName, documentId: ag.id });
    if (role === "applicant") {
      if (ag.subtenantSignedAt) throw invalid("You've already signed.");
      tx.update(agreements).set({ subtenantSignedName: sig.signedName, subtenantSignedAt: sig.signedAt }).where(eq(agreements.id, ag.id)).run();
    } else {
      if (ag.mainTenantSignedAt) throw invalid("You've already signed.");
      tx.update(agreements).set({ mainTenantSignedName: sig.signedName, mainTenantSignedAt: sig.signedAt }).where(eq(agreements.id, ag.id)).run();
    }
    systemMessage(tx, appConversationId(tx, applicationId), `${sig.signedName} added a demo signature (typed name, not legally binding).`, viewerId);
  });
}

export function confirmSingleMembership(tx: Q, app: AppRow, space: typeof spaces.$inferSelect, viewerId: string) {
  const ag = loadAgreement(tx, app.id);
  const consent = tx.select().from(landlordConsents).where(eq(landlordConsents.agreementId, ag.id)).get()!;
  const docs = tx.select().from(agreementDocuments).where(eq(agreementDocuments.agreementId, ag.id)).all();
  const blockers = confirmationBlockers({
    subtenantSigned: !!ag.subtenantSignedAt,
    mainTenantSigned: !!ag.mainTenantSignedAt,
    consent: consent.status,
    documentsMissing: docs.filter((d) => d.status === "missing").length,
  });
  if (blockers.length) throw invalid(blockers.join(" "));
  const stay = { start: app.startDate, end: app.endDate };
  if (conflictsWith(stay, occupiedRangesForRoom(tx, app.roomId))) {
    throw conflict("Someone is already confirmed in this room for overlapping dates.");
  }
  const period = tx.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, app.periodId)).get()!;
  tx.insert(memberships)
    .values({
      id: newId("ms"),
      spaceId: space.id,
      userId: app.applicantId,
      roomId: app.roomId,
      role: period.kind === "sublet" ? "subtenant" : "resident",
      startDate: app.startDate,
      endDate: app.endDate,
      status: "active",
      applicationId: app.id,
      createdAt: nowIso(),
    })
    .run();
  const house = tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.spaceId, space.id), eq(conversations.kind, "household")))
    .get();
  if (house) {
    tx.insert(conversationParticipants).values({ conversationId: house.id, userId: app.applicantId, lastReadAt: null }).onConflictDoNothing().run();
    systemMessage(tx, house.id, `${fullName(tx, app.applicantId).split(" ")[0]} joins the household from ${formatDate(app.startDate)}.`, viewerId);
  }
  const others = tx
    .select()
    .from(applications)
    .where(and(eq(applications.roomId, app.roomId), ne(applications.id, app.id), inArray(applications.status, ["submitted", "conversation"] as ApplicationStatus[])))
    .all()
    .filter((o) => rangesOverlap(stay, { start: o.startDate, end: o.endDate }));
  for (const o of others) {
    const conv = tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.applicationId, o.id)).get();
    if (conv) systemMessage(tx, conv.id, "Heads-up: these dates in this room have now been confirmed for someone else.");
  }
  notifier.notify(app.applicantId, `You're confirmed at ${space.name}`);
}

/**
 * Confirms membership. Re-checks every precondition and overlapping
 * occupancy inside one IMMEDIATE transaction so two confirmations for the
 * same room and dates cannot both succeed.
 */
export function confirmMoveIn(db: DB, viewerId: string, id: string) {
  db.transaction(
    (tx) => {
      const { app, space } = loadApp(tx, id);
      assertStandalone(app);
      const role = actorFor(viewerId, app, space.hostUserId);
      assertTransition(app.status, "confirmed", role);
      confirmSingleMembership(tx, app, space, viewerId);
      recordTransition(tx, app, "confirmed", viewerId, "Membership confirmed. Arrival add-ons are unlocked.");
    },
    { behavior: "immediate" },
  );
}

export function toggleMoveInTask(db: DB, viewerId: string, taskId: string) {
  db.transaction((tx) => {
    const task = tx.select().from(moveInTasks).where(eq(moveInTasks.id, taskId)).get();
    if (!task) throw notFound("That task");
    const { app, space } = loadApp(tx, task.applicationId);
    if (actorFor(viewerId, app, space.hostUserId) !== "applicant") throw forbidden("Only the incoming student ticks off their checklist.");
    tx.update(moveInTasks).set({ done: !task.done }).where(eq(moveInTasks.id, taskId)).run();
  });
}

/** True when the viewer has a confirmed membership created through a request. */
export function confirmedApplicationFor(db: DB, viewerId: string) {
  return (
    db
      .select({ id: applications.id, spaceId: applications.spaceId, startDate: applications.startDate })
      .from(applications)
      .where(and(eq(applications.applicantId, viewerId), eq(applications.status, "confirmed")))
      .orderBy(desc(applications.updatedAt))
      .get() ?? null
  );
}
