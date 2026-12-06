import { and, asc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import {
  applicationEvents,
  applicationGroups,
  applications,
  availabilityPeriods,
  conversationParticipants,
  conversations,
  memberships,
  messages,
  profiles,
  rooms,
  spaces,
  users,
} from "../db/schema";
import {
  ACTIVE_STATUSES,
  HOLDING_STATUSES,
  STATUS_LABEL,
  assertTransition,
  type ApplicationStatus,
} from "@/domain/applications";
import { formatDate, formatRange, monthsBetween, rangesOverlap, todayIso, type DateRange } from "@/domain/dates";
import { conflictsWith, freeIntervals, stayFit } from "@/domain/occupancy";
import { groupHouseholdCompatibility, householdCompatibility, type GroupHouseholdResult, type HouseholdResult } from "@/domain/matching";
import { groupApplicationSchema } from "../validation";
import { notifier } from "../adapters";
import { getPublicProfiles, type PublicProfile } from "./profiles";
import {
  confirmSingleMembership,
  occupiedRangesForRoom,
  preparePaperworkForApp,
  recordTransition,
  systemMessage,
} from "./applications";
import { conflict, forbidden, invalid, notFound } from "./errors";

type TX = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Q = DB | TX;

function loadGroup(db: Q, groupId: string) {
  const group = db.select().from(applicationGroups).where(eq(applicationGroups.id, groupId)).get();
  if (!group) throw notFound("That group request");
  const space = db.select().from(spaces).where(eq(spaces.id, group.spaceId)).get()!;
  const apps = db.select().from(applications).where(eq(applications.groupId, groupId)).orderBy(asc(applications.createdAt)).all();
  return { group, space, apps };
}

function groupActor(viewerId: string, hostUserId: string, apps: (typeof applications.$inferSelect)[]): "host" | "applicant" {
  if (viewerId === hostUserId) return "host";
  if (apps.some((a) => a.applicantId === viewerId)) return "applicant";
  throw forbidden("Only the group applicants and the main tenant can access this group request.");
}

function groupConversationId(db: Q, groupId: string): string {
  const c = db.select({ id: conversations.id }).from(conversations).where(eq(conversations.groupId, groupId)).get();
  if (!c) throw notFound("The conversation");
  return c.id;
}

function setGroupStatus(
  tx: Q,
  group: typeof applicationGroups.$inferSelect,
  apps: (typeof applications.$inferSelect)[],
  to: ApplicationStatus,
  actorId: string,
  note: string | null = null,
) {
  const now = nowIso();
  tx.update(applicationGroups).set({ status: to, updatedAt: now }).where(eq(applicationGroups.id, group.id)).run();
  for (const app of apps) {
    recordTransition(tx, app, to, actorId, note, false);
  }
  systemMessage(tx, groupConversationId(tx, group.id), `Group status: ${STATUS_LABEL[to]}${note ? ` — ${note}` : ""}`, actorId);
}

/** Lists onboarded demo students eligible to join a group request for this Space. */
export function listEligibleCoApplicants(db: DB, viewerId: string, spaceId: string): PublicProfile[] {
  const space = db.select().from(spaces).where(eq(spaces.id, spaceId)).get();
  if (!space) throw notFound("That Space");

  const activeMemberIds = new Set(
    db
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(and(eq(memberships.spaceId, spaceId), eq(memberships.status, "active")))
      .all()
      .map((m) => m.userId),
  );
  const activeApplicantIds = new Set(
    db
      .select({ applicantId: applications.applicantId })
      .from(applications)
      .where(and(eq(applications.spaceId, spaceId), inArray(applications.status, ACTIVE_STATUSES as ApplicationStatus[])))
      .all()
      .map((a) => a.applicantId),
  );
  const candidateIds = db
    .select({ userId: profiles.userId })
    .from(profiles)
    .innerJoin(users, eq(users.id, profiles.userId))
    .where(isNotNull(profiles.onboardedAt))
    .all()
    .map((r) => r.userId)
    .filter((id) => id !== viewerId && id !== space.hostUserId && !activeMemberIds.has(id) && !activeApplicantIds.has(id));

  const map = getPublicProfiles(db, candidateIds);
  return [...map.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function createGroupApplication(db: DB, viewerId: string, input: unknown, today = todayIso()): string {
  const parsed = groupApplicationSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the group request.");
  const v = parsed.data;
  if (!v.members.some((m) => m.userId === viewerId)) {
    throw invalid("You must be one of the applicants in your group request.");
  }

  return db.transaction(
    (tx) => {
      const space = tx.select().from(spaces).where(eq(spaces.id, v.spaceId)).get();
      if (!space || !space.published) throw notFound("That Space");
      if (space.hostUserId === viewerId) throw forbidden("You manage this Space, so you can't request places in it.");

      const periodRows = tx
        .select()
        .from(availabilityPeriods)
        .where(inArray(availabilityPeriods.id, v.members.map((m) => m.periodId)))
        .all();
      if (periodRows.length !== v.members.length || periodRows.some((p) => p.status !== "open")) {
        throw notFound("One or more selected places are no longer open");
      }

      const roomRows = tx
        .select()
        .from(rooms)
        .where(inArray(rooms.id, periodRows.map((p) => p.roomId)))
        .all();
      const roomById = new Map(roomRows.map((r) => [r.id, r]));
      const periodById = new Map(periodRows.map((p) => [p.id, p]));

      if (roomRows.some((r) => r.spaceId !== space.id)) {
        throw invalid("All places in a group request must belong to the same Space.");
      }
      if (new Set(periodRows.map((p) => p.roomId)).size !== v.members.length) {
        throw invalid("Each group member must request a different room.");
      }

      const profs = getPublicProfiles(db, v.members.map((m) => m.userId));
      const roomLabels: string[] = [];

      for (const m of v.members) {
        const profRow = tx.select().from(profiles).where(eq(profiles.userId, m.userId)).get();
        if (!profRow?.onboardedAt) throw invalid("Every group member must have a completed profile.");
        if (m.userId === space.hostUserId) throw forbidden("The main tenant cannot join as an applicant.");

        const isMember = tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(and(eq(memberships.spaceId, space.id), eq(memberships.userId, m.userId), eq(memberships.status, "active")))
          .get();
        if (isMember) throw conflict(`${profs.get(m.userId)?.firstName ?? "A member"} already lives in this Space.`);

        const dup = tx
          .select({ id: applications.id })
          .from(applications)
          .where(
            and(
              eq(applications.spaceId, space.id),
              eq(applications.applicantId, m.userId),
              inArray(applications.status, ACTIVE_STATUSES as ApplicationStatus[]),
            ),
          )
          .get();
        if (dup) throw conflict(`${profs.get(m.userId)?.firstName ?? "A member"} already has an active request for this Space.`);

        if (m.startDate < today) throw invalid("Move-in dates can't be in the past.");
        const period = periodById.get(m.periodId)!;
        const room = roomById.get(period.roomId)!;
        if (period.endDate && !m.endDate) {
          throw invalid(`${room.name} ends on ${formatDate(period.endDate)} — please add a move-out date.`);
        }
        const stay: DateRange = { start: m.startDate, end: m.endDate };
        const free = freeIntervals({ start: period.startDate, end: period.endDate }, occupiedRangesForRoom(tx, room.id));
        if (stayFit(free, stay) !== "full") {
          throw invalid(`Dates for ${room.name} aren't fully available. Free: ${free.map(formatRange).join("; ") || "none"}.`);
        }
        if (period.minStayMonths && m.endDate && monthsBetween(m.startDate, m.endDate) < period.minStayMonths) {
          throw invalid(`${room.name} has a minimum stay of ${period.minStayMonths} months.`);
        }
        roomLabels.push(`${profs.get(m.userId)?.firstName ?? "Member"} → ${room.name} (${formatRange(stay)})`);
      }

      const now = nowIso();
      const groupId = newId("agp");
      tx.insert(applicationGroups)
        .values({
          id: groupId,
          spaceId: space.id,
          leadApplicantId: viewerId,
          status: "submitted",
          intro: v.intro,
          householdQuestion: v.householdQuestion,
          decisionNote: null,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      let leadAppId = "";
      for (const m of v.members) {
        const period = periodById.get(m.periodId)!;
        const appId = newId("ap");
        if (m.userId === viewerId) leadAppId = appId;
        tx.insert(applications)
          .values({
            id: appId,
            spaceId: space.id,
            roomId: period.roomId,
            periodId: period.id,
            applicantId: m.userId,
            groupId,
            startDate: m.startDate,
            endDate: m.endDate,
            intro: v.intro,
            householdQuestion: v.householdQuestion,
            status: "submitted",
            decisionNote: null,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        tx.insert(applicationEvents)
          .values({ id: newId("ev"), applicationId: appId, fromStatus: null, toStatus: "submitted", actorId: viewerId, note: "Group request", createdAt: now })
          .run();
      }

      const convId = newId("cv");
      tx.insert(conversations).values({ id: convId, kind: "application", spaceId: space.id, applicationId: leadAppId, groupId, createdAt: now }).run();
      for (const m of v.members) {
        tx.insert(conversationParticipants).values({ conversationId: convId, userId: m.userId, lastReadAt: now }).run();
      }
      tx.insert(conversationParticipants).values({ conversationId: convId, userId: space.hostUserId, lastReadAt: null }).run();
      systemMessage(tx, convId, `Group request (${v.members.length} places): ${roomLabels.join(" · ")}.`, viewerId);
      tx.insert(messages).values({ id: newId("msg"), conversationId: convId, senderId: viewerId, body: v.intro, kind: "user", isSample: false, createdAt: now }).run();
      if (v.householdQuestion) {
        tx.insert(messages)
          .values({ id: newId("msg"), conversationId: convId, senderId: viewerId, body: `Question for the household: ${v.householdQuestion}`, kind: "user", isSample: false, createdAt: nowIso() })
          .run();
      }
      notifier.notify(space.hostUserId, `New group request (${v.members.length} places) for ${space.name}`);
      return groupId;
    },
    { behavior: "immediate" },
  );
}

export interface GroupMemberView {
  app: typeof applications.$inferSelect;
  room: typeof rooms.$inferSelect;
  period: typeof availabilityPeriods.$inferSelect;
  applicant: PublicProfile;
  household: HouseholdResult;
  hasAgreement: boolean;
}

export interface GroupApplicationView {
  group: typeof applicationGroups.$inferSelect;
  role: "host" | "applicant";
  space: typeof spaces.$inferSelect;
  host: PublicProfile;
  members: GroupMemberView[];
  groupFit: GroupHouseholdResult;
  events: (typeof applicationEvents.$inferSelect)[];
  conversationId: string;
}

export function getGroupApplication(db: DB, viewerId: string, groupId: string): GroupApplicationView {
  const { group, space, apps } = loadGroup(db, groupId);
  const role = groupActor(viewerId, space.hostUserId, apps);
  const roomRows = db.select().from(rooms).where(inArray(rooms.id, apps.map((a) => a.roomId))).all();
  const periodRows = db.select().from(availabilityPeriods).where(inArray(availabilityPeriods.id, apps.map((a) => a.periodId))).all();
  const profs = getPublicProfiles(db, [...apps.map((a) => a.applicantId), space.hostUserId]);

  const earliestStart = apps.map((a) => a.startDate).sort()[0];
  const applicantSet = new Set(apps.map((a) => a.applicantId));
  const currentMembers = db
    .select()
    .from(memberships)
    .where(and(eq(memberships.spaceId, space.id), eq(memberships.status, "active")))
    .all()
    .filter((m) => !applicantSet.has(m.userId) && rangesOverlap({ start: m.startDate, end: m.endDate }, { start: earliestStart, end: earliestStart }));
  const resIds = [...new Set(currentMembers.map((m) => m.userId))];
  const resProfs = getPublicProfiles(db, resIds);
  const residentsForMatch = resIds.map((id) => ({
    id,
    name: resProfs.get(id)!.firstName,
    preferences: resProfs.get(id)!.preferences,
  }));

  const members: GroupMemberView[] = apps.map((app) => {
    const applicant = profs.get(app.applicantId)!;
    const room = roomRows.find((r) => r.id === app.roomId)!;
    const period = periodRows.find((p) => p.id === app.periodId)!;
    return {
      app,
      room,
      period,
      applicant,
      household: householdCompatibility(applicant.preferences, residentsForMatch),
      hasAgreement: app.status === "paperwork" || app.status === "confirmed",
    };
  });

  const groupFit = groupHouseholdCompatibility(
    members.map((m) => ({ id: m.applicant.id, name: m.applicant.firstName, preferences: m.applicant.preferences })),
    residentsForMatch,
  );
  const leadApp = apps.find((a) => a.applicantId === group.leadApplicantId) ?? apps[0];
  const events = db
    .select()
    .from(applicationEvents)
    .where(eq(applicationEvents.applicationId, leadApp.id))
    .orderBy(asc(applicationEvents.createdAt))
    .all();

  return {
    group,
    role,
    space,
    host: profs.get(space.hostUserId)!,
    members,
    groupFit,
    events,
    conversationId: groupConversationId(db, groupId),
  };
}

export function acceptGroupApplication(db: DB, viewerId: string, groupId: string, note?: string | null) {
  db.transaction(
    (tx) => {
      const { group, space, apps } = loadGroup(tx, groupId);
      const role = groupActor(viewerId, space.hostUserId, apps);
      assertTransition(group.status, "accepted", role);

      const groupAppIds = apps.map((a) => a.id);
      for (const app of apps) {
        assertTransition(app.status, "accepted", role);
        const stay = { start: app.startDate, end: app.endDate };
        const holds = tx
          .select()
          .from(applications)
          .where(and(eq(applications.roomId, app.roomId), inArray(applications.status, HOLDING_STATUSES as ApplicationStatus[])))
          .all()
          .filter((h) => !groupAppIds.includes(h.id));
        if (holds.some((h) => rangesOverlap(stay, { start: h.startDate, end: h.endDate }))) {
          throw conflict("One of the rooms in this group request already has an accepted request for overlapping dates.");
        }
        if (conflictsWith(stay, occupiedRangesForRoom(tx, app.roomId))) {
          throw conflict("One of the rooms in this group request is already occupied for part of these dates.");
        }
      }

      const trimmed = note?.trim() || null;
      setGroupStatus(tx, group, apps, "accepted", viewerId, trimmed ?? "Group accepted by the main tenant. Each member now completes paperwork.");
      tx.update(applicationGroups).set({ decisionNote: trimmed }).where(eq(applicationGroups.id, groupId)).run();
      tx.update(applications).set({ decisionNote: trimmed }).where(eq(applications.groupId, groupId)).run();
    },
    { behavior: "immediate" },
  );
}

export function declineGroupApplication(db: DB, viewerId: string, groupId: string, note?: string | null) {
  db.transaction((tx) => {
    const { group, space, apps } = loadGroup(tx, groupId);
    const role = groupActor(viewerId, space.hostUserId, apps);
    assertTransition(group.status, "declined", role);
    for (const app of apps) assertTransition(app.status, "declined", role);
    const trimmed = note?.trim() || null;
    setGroupStatus(tx, group, apps, "declined", viewerId, trimmed);
    tx.update(applicationGroups).set({ decisionNote: trimmed }).where(eq(applicationGroups.id, groupId)).run();
    tx.update(applications).set({ decisionNote: trimmed }).where(eq(applications.groupId, groupId)).run();
  });
}

export function reopenGroupApplication(db: DB, viewerId: string, groupId: string, note?: string | null, today = todayIso()) {
  db.transaction(
    (tx) => {
      const { group, space, apps } = loadGroup(tx, groupId);
      const role = groupActor(viewerId, space.hostUserId, apps);
      assertTransition(group.status, "conversation", role);

      for (const app of apps) {
        assertTransition(app.status, "conversation", role);
        const period = tx.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, app.periodId)).get();
        if (!period || period.status !== "open") throw conflict("One of the places in this group request is no longer open.");
        const isMember = tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(and(eq(memberships.spaceId, space.id), eq(memberships.userId, app.applicantId), eq(memberships.status, "active")))
          .get();
        if (isMember) throw conflict("One of the group members already lives in this Space.");
        const otherActive = tx
          .select({ id: applications.id })
          .from(applications)
          .where(
            and(
              eq(applications.spaceId, space.id),
              eq(applications.applicantId, app.applicantId),
              ne(applications.groupId, groupId),
              inArray(applications.status, ACTIVE_STATUSES as ApplicationStatus[]),
            ),
          )
          .get();
        if (otherActive) throw conflict("One of the group members now has another active request for this Space.");
        if (app.startDate < today) throw invalid("One of the move-in dates is now in the past.");
        const free = freeIntervals({ start: period.startDate, end: period.endDate }, occupiedRangesForRoom(tx, app.roomId));
        if (stayFit(free, { start: app.startDate, end: app.endDate }) !== "full") {
          throw conflict("Dates for one of the places are no longer fully available.");
        }
      }

      const trimmed = note?.trim() || null;
      setGroupStatus(tx, group, apps, "conversation", viewerId, trimmed ?? "Group request reopened by main tenant");
      tx.update(applicationGroups).set({ decisionNote: trimmed }).where(eq(applicationGroups.id, groupId)).run();
      tx.update(applications).set({ decisionNote: trimmed }).where(eq(applications.groupId, groupId)).run();
    },
    { behavior: "immediate" },
  );
}

/** All-or-nothing withdrawal: if any group member withdraws, the entire group closes. */
export function withdrawGroupApplication(db: DB, viewerId: string, groupId: string) {
  db.transaction((tx) => {
    const { group, space, apps } = loadGroup(tx, groupId);
    const role = groupActor(viewerId, space.hostUserId, apps);
    assertTransition(group.status, "withdrawn", role);
    for (const app of apps) assertTransition(app.status, "withdrawn", role);
    const who = getPublicProfiles(db, [viewerId]).get(viewerId)?.firstName ?? "A group member";
    setGroupStatus(tx, group, apps, "withdrawn", viewerId, `Withdrawn by ${who} (group requests close together).`);
  });
}

export function startGroupPaperwork(db: DB, viewerId: string, groupId: string) {
  db.transaction((tx) => {
    const { group, space, apps } = loadGroup(tx, groupId);
    const role = groupActor(viewerId, space.hostUserId, apps);
    assertTransition(group.status, "paperwork", role);
    const now = nowIso();
    for (const app of apps) {
      assertTransition(app.status, "paperwork", role);
      const room = tx.select().from(rooms).where(eq(rooms.id, app.roomId)).get()!;
      preparePaperworkForApp(tx, app, room, now);
    }
    setGroupStatus(tx, group, apps, "paperwork", viewerId, "Demo sublet agreements prepared for every member");
  });
}

/** Atomic all-or-nothing confirmation: verifies all members' blockers and rooms before confirming any membership. */
export function confirmGroupMoveIn(db: DB, viewerId: string, groupId: string) {
  db.transaction(
    (tx) => {
      const { group, space, apps } = loadGroup(tx, groupId);
      const role = groupActor(viewerId, space.hostUserId, apps);
      assertTransition(group.status, "confirmed", role);
      for (const app of apps) {
        assertTransition(app.status, "confirmed", role);
        confirmSingleMembership(tx, app, space, viewerId);
      }
      setGroupStatus(tx, group, apps, "confirmed", viewerId, "All group memberships confirmed. Household chat and arrival add-ons are unlocked.");
    },
    { behavior: "immediate" },
  );
}

export function onHostGroupMessage(db: Q, groupId: string, senderId: string) {
  const { group, space, apps } = loadGroup(db, groupId);
  if (senderId === space.hostUserId && group.status === "submitted") {
    setGroupStatus(db, group, apps, "conversation", senderId, "Main tenant replied");
  }
}
