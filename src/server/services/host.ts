import { and, eq, inArray, asc } from "drizzle-orm";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import { spaces, rooms, availabilityPeriods, memberships, listingProvenance, conversations, conversationParticipants, applications, messages } from "../db/schema";
import { spaceSchema, roomSchema, periodSchema, endMembershipSchema } from "../validation";
import { formatDate, rangesOverlap, todayIso } from "@/domain/dates";
import { getPublicProfiles } from "./profiles";
import { conflict, forbidden, invalid, notFound } from "./errors";
import type { ApplicationStatus } from "@/domain/applications";

type TX = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Q = DB | TX;

function requireHost(db: Q, viewerId: string, spaceId: string) {
  const s = db.select().from(spaces).where(eq(spaces.id, spaceId)).get();
  if (!s) throw notFound("That Space");
  if (s.hostUserId !== viewerId) throw forbidden("Only the main tenant can manage this Space.");
  return s;
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);
}

export function listHostedSpaces(db: DB, viewerId: string) {
  const rows = db.select().from(spaces).where(eq(spaces.hostUserId, viewerId)).all();
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const roomRows = db.select().from(rooms).where(inArray(rooms.spaceId, ids)).all();
  const periodRows = roomRows.length ? db.select().from(availabilityPeriods).where(inArray(availabilityPeriods.roomId, roomRows.map((r) => r.id))).all() : [];
  const memberRows = db.select().from(memberships).where(and(inArray(memberships.spaceId, ids), eq(memberships.status, "active"))).all();
  const today = todayIso();
  return rows.map((s) => ({
    space: s,
    rooms: roomRows.filter((r) => r.spaceId === s.id).length,
    openPeriods: periodRows.filter((p) => p.status === "open" && roomRows.some((r) => r.id === p.roomId && r.spaceId === s.id)).length,
    residentsToday: new Set(memberRows.filter((m) => m.spaceId === s.id && m.startDate <= today && (!m.endDate || m.endDate >= today)).map((m) => m.userId)).size,
  }));
}

export function getHostSpace(db: DB, viewerId: string, spaceId: string) {
  const space = requireHost(db, viewerId, spaceId);
  const roomRows = db.select().from(rooms).where(eq(rooms.spaceId, spaceId)).orderBy(asc(rooms.sortOrder)).all();
  const periodRows = roomRows.length
    ? db.select().from(availabilityPeriods).where(inArray(availabilityPeriods.roomId, roomRows.map((r) => r.id))).orderBy(asc(availabilityPeriods.startDate)).all()
    : [];
  const memberRows = db.select().from(memberships).where(and(eq(memberships.spaceId, spaceId), eq(memberships.status, "active"))).orderBy(asc(memberships.startDate)).all();
  const profs = getPublicProfiles(db, [...new Set(memberRows.map((m) => m.userId))]);
  const apps = db
    .select({ id: applications.id, roomId: applications.roomId, periodId: applications.periodId, status: applications.status, start: applications.startDate, end: applications.endDate, applicantId: applications.applicantId })
    .from(applications)
    .where(eq(applications.spaceId, spaceId))
    .all();
  const provenance = db.select().from(listingProvenance).where(eq(listingProvenance.spaceId, spaceId)).get() ?? null;
  return {
    space,
    provenance,
    rooms: roomRows.map((r) => ({
      room: r,
      periods: periodRows.filter((p) => p.roomId === r.id),
      occupancy: memberRows.filter((m) => m.roomId === r.id).map((m) => ({ ...m, name: profs.get(m.userId)?.displayName ?? "Resident" })),
      activeRequests: apps.filter((a) => a.roomId === r.id && ["submitted", "conversation", "accepted", "paperwork"].includes(a.status)).length,
    })),
  };
}

export function createSpace(db: DB, viewerId: string, input: unknown): string {
  const parsed = spaceSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the form.");
  const v = parsed.data;
  const id = newId("sp");
  const now = nowIso();
  let slug = slugify(v.name) || "space";
  if (db.select({ id: spaces.id }).from(spaces).where(eq(spaces.slug, slug)).get()) slug = `${slug}-${id.slice(-5)}`;
  db.transaction((tx) => {
    tx.insert(spaces)
      .values({
        id,
        slug,
        name: v.name,
        tagline: v.tagline,
        description: v.description,
        hostUserId: viewerId,
        street: v.street,
        postcode: v.postcode,
        city: "St.Gallen",
        area: v.area,
        lat: null,
        lng: null,
        locationPrecision: "none",
        flatSizeM2: v.flatSizeM2 ?? null,
        totalRooms: 1,
        furnished: v.furnished,
        kitchenEquipped: v.kitchenEquipped,
        rules: v.rules,
        routines: v.routines,
        amenities: v.amenities,
        photos: [
          { src: "/illustrations/generic-facade.svg", alt: "Illustration of a St.Gallen house front", kind: "illustration", credit: "Original illustration, Houseful demo", license: "Created for this demo" },
          { src: "/illustrations/generic-room.svg", alt: "Illustration of a furnished bedroom", kind: "illustration", credit: "Original illustration, Houseful demo", license: "Created for this demo" },
          { src: "/illustrations/generic-living.svg", alt: "Illustration of a shared kitchen", kind: "illustration", credit: "Original illustration, Houseful demo", license: "Created for this demo" },
        ],
        neighbourhood: v.neighbourhood,
        published: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    tx.insert(listingProvenance)
      .values({ spaceId: id, kind: "host_created", notes: "Created in-app by a demo main tenant.", residentsFictional: false, photosIllustrative: true })
      .run();
    // The host lives in the Space: give them a room and a membership.
    const roomId = newId("rm");
    tx.insert(rooms)
      .values({ id: roomId, spaceId: id, name: "My room", sizeM2: null, rentChf: 700, rentSource: "host_entered", rentNote: null, depositChf: null, furnished: v.furnished, amenities: [], description: "", fromSourceListing: false, sortOrder: 0 })
      .run();
    tx.insert(memberships).values({ id: newId("ms"), spaceId: id, userId: viewerId, roomId, role: "main_tenant", startDate: todayIso(), endDate: null, status: "active", applicationId: null, createdAt: now }).run();
    const conv = newId("cv");
    tx.insert(conversations).values({ id: conv, kind: "household", spaceId: id, applicationId: null, createdAt: now }).run();
    tx.insert(conversationParticipants).values({ conversationId: conv, userId: viewerId, lastReadAt: now }).run();
  });
  return id;
}

export function updateSpace(db: DB, viewerId: string, spaceId: string, input: unknown) {
  requireHost(db, viewerId, spaceId);
  const parsed = spaceSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the form.");
  const v = parsed.data;
  db.update(spaces)
    .set({
      name: v.name,
      tagline: v.tagline,
      description: v.description,
      street: v.street,
      postcode: v.postcode,
      area: v.area,
      flatSizeM2: v.flatSizeM2 ?? null,
      furnished: v.furnished,
      kitchenEquipped: v.kitchenEquipped,
      rules: v.rules,
      routines: v.routines,
      amenities: v.amenities,
      neighbourhood: v.neighbourhood,
      updatedAt: nowIso(),
    })
    .where(eq(spaces.id, spaceId))
    .run();
}

export function upsertRoom(db: DB, viewerId: string, input: unknown): string {
  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the room.");
  const v = parsed.data;
  requireHost(db, viewerId, v.spaceId);
  return db.transaction((tx) => {
    if (v.roomId) {
      const r = tx.select().from(rooms).where(eq(rooms.id, v.roomId)).get();
      if (!r || r.spaceId !== v.spaceId) throw notFound("That room");
      // Rent edits apply to the room; requests already in paperwork keep the agreed rent in their agreement.
      tx.update(rooms)
        .set({
          name: v.name,
          sizeM2: v.sizeM2 ?? null,
          rentChf: v.rentChf,
          rentSource: "host_entered",
          rentNote: r.rentChf === v.rentChf ? r.rentNote : null,
          depositChf: v.depositChf ?? null,
          furnished: v.furnished,
          amenities: v.amenities,
          description: v.description,
        })
        .where(eq(rooms.id, v.roomId))
        .run();
      return v.roomId;
    }
    const count = tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.spaceId, v.spaceId)).all().length;
    if (count >= 12) throw invalid("A Space can have at most 12 rooms.");
    const id = newId("rm");
    tx.insert(rooms)
      .values({ id, spaceId: v.spaceId, name: v.name, sizeM2: v.sizeM2 ?? null, rentChf: v.rentChf, rentSource: "host_entered", rentNote: null, depositChf: v.depositChf ?? null, furnished: v.furnished, amenities: v.amenities, description: v.description, fromSourceListing: false, sortOrder: count })
      .run();
    tx.update(spaces).set({ totalRooms: count + 1, updatedAt: nowIso() }).where(eq(spaces.id, v.spaceId)).run();
    return id;
  });
}

export function addPeriod(db: DB, viewerId: string, input: unknown): string {
  const parsed = periodSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the dates.");
  const v = parsed.data;
  const room = db.select().from(rooms).where(eq(rooms.id, v.roomId)).get();
  if (!room) throw notFound("That room");
  requireHost(db, viewerId, room.spaceId);
  return db.transaction(
    (tx) => {
      const existing = tx.select().from(availabilityPeriods).where(and(eq(availabilityPeriods.roomId, v.roomId), eq(availabilityPeriods.status, "open"))).all();
      if (existing.some((p) => rangesOverlap({ start: p.startDate, end: p.endDate }, { start: v.startDate, end: v.endDate }))) {
        throw conflict("This room already has an open place overlapping those dates.");
      }
      const id = newId("pl");
      tx.insert(availabilityPeriods)
        .values({ id, roomId: v.roomId, startDate: v.startDate, endDate: v.endDate, minStayMonths: v.minStayMonths ?? null, status: "open", kind: v.kind, datesSource: "host_entered", createdAt: nowIso() })
        .run();
      return id;
    },
    { behavior: "immediate" },
  );
}

export function closePeriod(db: DB, viewerId: string, periodId: string) {
  const p = db.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, periodId)).get();
  if (!p) throw notFound("That place");
  const room = db.select().from(rooms).where(eq(rooms.id, p.roomId)).get()!;
  requireHost(db, viewerId, room.spaceId);
  const holding = db
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.periodId, periodId), inArray(applications.status, ["accepted", "paperwork"] as ApplicationStatus[])))
    .get();
  if (holding) throw conflict("An accepted request is completing paperwork for this place. Resolve it before closing the place.");
  db.update(availabilityPeriods).set({ status: "closed" }).where(eq(availabilityPeriods.id, periodId)).run();
}

/** Ends an active non-host membership and removes the former resident from the household chat. */
export function endMembership(db: DB, viewerId: string, input: unknown, today = todayIso()) {
  const parsed = endMembershipSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the end date.");
  const v = parsed.data;
  db.transaction(
    (tx) => {
      const m = tx.select().from(memberships).where(eq(memberships.id, v.membershipId)).get();
      if (!m) throw notFound("That membership");
      requireHost(tx, viewerId, m.spaceId);
      if (m.status !== "active") throw invalid("This membership has already ended.");
      if (m.role === "main_tenant") throw forbidden("You cannot end the main tenant's membership.");
      if (v.endDate && v.endDate < m.startDate) throw invalid("End date cannot be before the membership start date.");
      const effectiveEnd = v.endDate ?? (today >= m.startDate ? today : m.startDate);

      tx.update(memberships).set({ status: "ended", endDate: effectiveEnd }).where(eq(memberships.id, m.id)).run();

      const stillActive = tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.spaceId, m.spaceId), eq(memberships.userId, m.userId), eq(memberships.status, "active")))
        .get();
      const house = tx
        .select({ id: conversations.id })
        .from(conversations)
        .where(and(eq(conversations.spaceId, m.spaceId), eq(conversations.kind, "household")))
        .get();
      if (house) {
        if (!stillActive) {
          tx.delete(conversationParticipants)
            .where(and(eq(conversationParticipants.conversationId, house.id), eq(conversationParticipants.userId, m.userId)))
            .run();
        }
        const prof = getPublicProfiles(db, [m.userId]).get(m.userId);
        const now = nowIso();
        tx.insert(messages)
          .values({
            id: newId("msg"),
            conversationId: house.id,
            senderId: null,
            body: `${prof?.firstName ?? "A resident"}'s membership ended (${formatDate(effectiveEnd)}).`,
            kind: "system",
            isSample: false,
            createdAt: now,
          })
          .run();
      }
    },
    { behavior: "immediate" },
  );
}
