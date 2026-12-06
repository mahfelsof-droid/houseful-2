import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import type { DB } from "../db/client";
import { nowIso } from "../db/client";
import {
  spaces,
  rooms,
  availabilityPeriods,
  memberships,
  listingProvenance,
  savedSpaces,
  applications,
} from "../db/schema";
import { containsDate, rangesOverlap, todayIso, type DateRange } from "@/domain/dates";
import { freeIntervals, stayFit, type FitKind } from "@/domain/occupancy";
import { evaluatePlace, placePasses, rulesPass, type EligibilityFilters } from "@/domain/eligibility";
import { householdCompatibility, type HouseholdResult } from "@/domain/matching";
import { ACTIVE_STATUSES, type ApplicationStatus } from "@/domain/applications";
import { HSG_MAIN_BUILDING, MAIN_STATION, straightLineKm } from "../adapters";
import { commuteFor } from "@/lib/transit";
import { getPublicProfiles, loadPreferences, type PublicProfile } from "./profiles";
import { reviews } from "../db/schema";
import { notFound } from "./errors";

type SpaceRow = typeof spaces.$inferSelect;
type RoomRow = typeof rooms.$inferSelect;
type PeriodRow = typeof availabilityPeriods.$inferSelect;
type MembershipRow = typeof memberships.$inferSelect;
export type ProvenanceRow = typeof listingProvenance.$inferSelect;

export interface PlaceView {
  periodId: string;
  roomId: string;
  roomName: string;
  rentChf: number;
  rentSource: RoomRow["rentSource"];
  rentNote: string | null;
  depositChf: number | null;
  furnished: RoomRow["furnished"];
  sizeM2: number | null;
  amenities: string[];
  description: string;
  start: string;
  end: string | null;
  kind: PeriodRow["kind"];
  minStayMonths: number | null;
  datesSource: PeriodRow["datesSource"];
  free: DateRange[];
  availableFrom: string | null; // first free day from today on, null = fully taken
  fit: FitKind | null; // vs. requested stay
  onHold: boolean; // an accepted request is completing paperwork for overlapping dates
}

export interface ResidentView {
  userId: string;
  roomId: string | null;
  role: MembershipRow["role"];
  startDate: string;
  endDate: string | null;
  profile: PublicProfile;
}

interface Graph {
  space: SpaceRow;
  provenance: ProvenanceRow | null;
  rooms: RoomRow[];
  periods: PeriodRow[];
  memberships: MembershipRow[];
  holds: { roomId: string; start: string; end: string | null }[];
}

function loadGraphs(db: DB, spaceRows: SpaceRow[]): Graph[] {
  if (spaceRows.length === 0) return [];
  const ids = spaceRows.map((s) => s.id);
  const roomRows = db.select().from(rooms).where(inArray(rooms.spaceId, ids)).all();
  const roomIds = roomRows.map((r) => r.id);
  const periodRows = roomIds.length ? db.select().from(availabilityPeriods).where(inArray(availabilityPeriods.roomId, roomIds)).all() : [];
  const memberRows = db
    .select()
    .from(memberships)
    .where(and(inArray(memberships.spaceId, ids), eq(memberships.status, "active")))
    .all();
  const provRows = db.select().from(listingProvenance).where(inArray(listingProvenance.spaceId, ids)).all();
  const holdRows = db
    .select({ roomId: applications.roomId, start: applications.startDate, end: applications.endDate, spaceId: applications.spaceId })
    .from(applications)
    .where(and(inArray(applications.spaceId, ids), inArray(applications.status, ["accepted", "paperwork"] as ApplicationStatus[])))
    .all();
  return spaceRows.map((space) => ({
    space,
    provenance: provRows.find((p) => p.spaceId === space.id) ?? null,
    rooms: roomRows.filter((r) => r.spaceId === space.id).sort((a, b) => a.sortOrder - b.sortOrder),
    periods: periodRows.filter((p) => roomRows.some((r) => r.id === p.roomId && r.spaceId === space.id)),
    memberships: memberRows.filter((m) => m.spaceId === space.id),
    holds: holdRows.filter((h) => h.spaceId === space.id),
  }));
}

function occupiedRanges(g: Graph, roomId: string): DateRange[] {
  return g.memberships.filter((m) => m.roomId === roomId).map((m) => ({ start: m.startDate, end: m.endDate }));
}

function placesFor(g: Graph, stay: DateRange | null, today: string): PlaceView[] {
  const out: PlaceView[] = [];
  for (const p of g.periods) {
    if (p.status !== "open") continue;
    const room = g.rooms.find((r) => r.id === p.roomId)!;
    const free = freeIntervals({ start: p.startDate, end: p.endDate }, occupiedRanges(g, room.id)).filter(
      (f) => f.end === null || f.end >= today,
    );
    const first = free[0];
    const availableFrom = first ? (first.start < today ? today : first.start) : null;
    out.push({
      periodId: p.id,
      roomId: room.id,
      roomName: room.name,
      rentChf: room.rentChf,
      rentSource: room.rentSource,
      rentNote: room.rentNote,
      depositChf: room.depositChf,
      furnished: room.furnished,
      sizeM2: room.sizeM2,
      amenities: room.amenities,
      description: room.description,
      start: p.startDate,
      end: p.endDate,
      kind: p.kind,
      minStayMonths: p.minStayMonths,
      datesSource: p.datesSource,
      free,
      availableFrom,
      fit: stay ? stayFit(free, stay) : null,
      onHold: g.holds.some((h) => h.roomId === room.id && free.some((f) => rangesOverlap(f, { start: h.start, end: h.end }))),
    });
  }
  return out.filter((p) => p.availableFrom !== null).sort((a, b) => (a.availableFrom! < b.availableFrom! ? -1 : 1));
}

function residentsOn(g: Graph, date: string): MembershipRow[] {
  const seen = new Set<string>();
  return g.memberships
    .filter((m) => containsDate({ start: m.startDate, end: m.endDate }, date))
    .sort((a, b) => (a.role === "main_tenant" ? -1 : b.role === "main_tenant" ? 1 : 0))
    .filter((m) => (seen.has(m.userId) ? false : (seen.add(m.userId), true)));
}

function distanceKm(s: SpaceRow, to: { lat: number; lng: number } = HSG_MAIN_BUILDING): number | null {
  if (s.lat == null || s.lng == null) return null;
  return Math.round(straightLineKm({ lat: s.lat, lng: s.lng }, to) * 10) / 10;
}

// ── Discovery ─────────────────────────────────────────────────────────────

export interface DiscoveryFilters extends EligibilityFilters {
  q?: string | null;
  area?: string | null;
  minRent?: number | null;
  maxCommuteMin?: number | null;
  minPlaces?: number | null;
  sort?: "match" | "rent" | "available" | "commute" | null;
  savedOnly?: boolean;
  page?: number | null;
  pageSize?: number | null;
  paginate?: boolean;
}

export interface DiscoveryMapPoint {
  id: string;
  slug: string;
  name: string;
  area: string;
  photo: string | null;
  minRent: number | null;
  geo: { lat: number; lng: number; precision: "street" | "area" };
}

export interface SpaceCard {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  area: string;
  postcode: string;
  street: string | null;
  photo: { src: string; alt: string; kind: string } | null;
  furnished: SpaceRow["furnished"];
  totalRooms: number;
  takenOnRefDate: number;
  places: PlaceView[]; // eligible places
  allPlacesCount: number;
  residents: { userId: string; name: string; photoUrl: string | null; role: string }[];
  household: HouseholdResult | null; // null when viewer is part of this household
  saved: boolean;
  provenanceKind: ProvenanceRow["kind"] | null;
  platform: string | null;
  availabilityStatus: ProvenanceRow["availabilityStatus"] | null;
  distanceKm: number | null;
  geo: { lat: number; lng: number; precision: "street" | "area" } | null;
  rating: { average: number; count: number } | null;
  minRent: number | null;
  viewerRelation: "host" | "member" | "applicant" | null;
}

export interface DiscoveryResult {
  cards: SpaceCard[];
  allMapPoints: DiscoveryMapPoint[];
  availableAreas: string[];
  refDate: string;
  totalPublished: number;
  totalMatched: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function escapeLike(token: string): string {
  return token.replace(/[\\%_]/g, "\\$&");
}

export function discoverSpaces(db: DB, viewerId: string, f: DiscoveryFilters, today = todayIso()): DiscoveryResult {
  const publishedMeta = db.select({ id: spaces.id, area: spaces.area }).from(spaces).where(eq(spaces.published, true)).all();
  const totalPublished = publishedMeta.length;
  const availableAreas = [...new Set(publishedMeta.map((s) => s.area).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  const savedIds = new Set(
    db.select({ id: savedSpaces.spaceId }).from(savedSpaces).where(eq(savedSpaces.userId, viewerId)).all().map((r) => r.id),
  );

  const stay: DateRange | null = f.stay ?? null;
  const refDate = stay?.start && stay.start > today ? stay.start : today;
  const pageSize = Math.max(1, Math.min(50, f.pageSize ?? 12));
  const paginate = f.paginate !== false;

  // Build SQL-side filter conditions before hydrating graphs.
  const conditions: SQL[] = [eq(spaces.published, true)];
  if (f.savedOnly) {
    if (savedIds.size === 0) {
      return { cards: [], allMapPoints: [], availableAreas, refDate, totalPublished, totalMatched: 0, page: 1, pageSize, totalPages: 1 };
    }
    conditions.push(inArray(spaces.id, [...savedIds]));
  }
  if (f.area?.trim()) {
    conditions.push(sql`lower(${spaces.area}) = ${f.area.trim().toLowerCase()}`);
  }
  const tokens = (f.q ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  for (const tok of tokens) {
    const pattern = `%${escapeLike(tok)}%`;
    const matchToken = or(
      sql`lower(${spaces.name}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${spaces.tagline}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${spaces.area}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(coalesce(${spaces.street}, '')) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${spaces.postcode}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(${spaces.description}) LIKE ${pattern} ESCAPE '\\'`,
      sql`lower(coalesce(${listingProvenance.platform}, '')) LIKE ${pattern} ESCAPE '\\'`,
    );
    if (matchToken) conditions.push(matchToken);
  }
  if (f.smokeFree) conditions.push(sql`json_extract(${spaces.rules}, '$.smokingIndoors') IN ('no', 'balcony')`);
  if (f.guestsWelcome) conditions.push(sql`json_extract(${spaces.rules}, '$.overnightGuests') = 'yes'`);
  if (f.petsAllowed) conditions.push(sql`json_extract(${spaces.rules}, '$.pets') = 'yes'`);

  const roomSub: SQL[] = [
    sql`r.space_id = ${spaces.id}`,
    sql`ap.room_id = r.id`,
    sql`ap.status = 'open'`,
    sql`(ap.end_date IS NULL OR ap.end_date >= ${today})`,
  ];
  if (f.maxRent) roomSub.push(sql`r.rent_chf <= ${f.maxRent}`);
  if (f.minRent) roomSub.push(sql`r.rent_chf >= ${f.minRent}`);
  if (f.furnishedOnly) roomSub.push(sql`r.furnished IN ('furnished', 'partly')`);
  conditions.push(sql`EXISTS (SELECT 1 FROM rooms r INNER JOIN availability_periods ap ON ${sql.join(roomSub, sql` AND `)})`);

  const candidateSpaces = db
    .select({ space: spaces })
    .from(spaces)
    .leftJoin(listingProvenance, eq(listingProvenance.spaceId, spaces.id))
    .where(and(...conditions))
    .all()
    .map((r) => r.space);

  const graphs = loadGraphs(db, candidateSpaces);

  const myApps = db
    .select({ spaceId: applications.spaceId, status: applications.status })
    .from(applications)
    .where(eq(applications.applicantId, viewerId))
    .all()
    .filter((a) => (ACTIVE_STATUSES as readonly string[]).includes(a.status));

  const residentIdsBySpace = new Map(graphs.map((g) => [g.space.id, residentsOn(g, refDate)]));
  const allResidentIds = [...new Set([...residentIdsBySpace.values()].flat().map((m) => m.userId))];
  const profilesById = getPublicProfiles(db, [...allResidentIds, viewerId]);
  const viewerPrefs = loadPreferences(db, [viewerId]).get(viewerId) ?? {};

  const candidateIds = candidateSpaces.map((s) => s.id);
  const reviewRows = candidateIds.length
    ? db
        .select({ spaceId: reviews.spaceId, rating: reviews.rating })
        .from(reviews)
        .where(and(eq(reviews.kind, "space"), inArray(reviews.spaceId, candidateIds)))
        .all()
    : [];
  const ratingFor = (id: string) => {
    const r = reviewRows.filter((x) => x.spaceId === id);
    return r.length ? { average: Math.round((r.reduce((a, x) => a + x.rating, 0) / r.length) * 10) / 10, count: r.length } : null;
  };

  const cards: SpaceCard[] = [];
  for (const g of graphs) {
    const s = g.space;
    if (!rulesPass(s.rules, f)) continue;
    if (f.maxCommuteMin) {
      const mins = commuteFor(s.slug)?.minutes;
      if (mins == null || mins > f.maxCommuteMin) continue;
    }
    const allPlaces = placesFor(g, stay, today);
    const eligible = allPlaces.filter(
      (p) =>
        placePasses(evaluatePlace({ rentChf: p.rentChf, free: p.free, furnished: p.furnished }, f)) &&
        (!f.minRent || p.rentChf >= f.minRent),
    );
    if (eligible.length < Math.max(1, f.minPlaces ?? 1)) continue;

    const res = residentIdsBySpace.get(s.id)!;
    const isMember = res.some((m) => m.userId === viewerId) || g.memberships.some((m) => m.userId === viewerId);
    const isHost = s.hostUserId === viewerId;
    const others = res.filter((m) => m.userId !== viewerId);
    const household =
      isHost || isMember
        ? null
        : householdCompatibility(
            viewerPrefs,
            others.map((m) => ({ id: m.userId, name: profilesById.get(m.userId)?.firstName ?? "Resident", preferences: profilesById.get(m.userId)?.preferences ?? {} })),
          );
    cards.push({
      id: s.id,
      slug: s.slug,
      name: s.name,
      tagline: s.tagline,
      area: s.area,
      postcode: s.postcode,
      street: s.street,
      photo: s.photos[0] ?? null,
      furnished: s.furnished,
      totalRooms: g.rooms.length,
      takenOnRefDate: new Set(res.map((m) => m.roomId)).size,
      places: eligible,
      allPlacesCount: allPlaces.length,
      residents: res.map((m) => ({
        userId: m.userId,
        name: profilesById.get(m.userId)?.firstName ?? "Resident",
        photoUrl: profilesById.get(m.userId)?.photoUrl ?? null,
        role: m.role,
      })),
      household,
      saved: savedIds.has(s.id),
      provenanceKind: g.provenance?.kind ?? null,
      platform: g.provenance?.platform ?? null,
      availabilityStatus: g.provenance?.availabilityStatus ?? null,
      distanceKm: distanceKm(s),
      rating: ratingFor(s.id),
      geo: s.lat != null && s.lng != null ? { lat: s.lat, lng: s.lng, precision: s.locationPrecision === "street_estimate" ? "street" : "area" } : null,
      minRent: eligible.length ? Math.min(...eligible.map((p) => p.rentChf)) : null,
      viewerRelation: isHost ? "host" : isMember ? "member" : myApps.some((a) => a.spaceId === s.id) ? "applicant" : null,
    });
  }

  const scoreOf = (c: SpaceCard) => (c.household?.kind === "score" ? c.household.score : -1);
  const sort = f.sort ?? "match";
  cards.sort((a, b) => {
    if (sort === "rent") return (a.minRent ?? 1e9) - (b.minRent ?? 1e9) || a.name.localeCompare(b.name);
    if (sort === "commute") return (commuteFor(a.slug)?.minutes ?? 999) - (commuteFor(b.slug)?.minutes ?? 999) || a.name.localeCompare(b.name);
    if (sort === "available") {
      const fa = a.places[0]?.availableFrom ?? "9999";
      const fb = b.places[0]?.availableFrom ?? "9999";
      return fa < fb ? -1 : fa > fb ? 1 : a.name.localeCompare(b.name);
    }
    return scoreOf(b) - scoreOf(a) || (a.minRent ?? 1e9) - (b.minRent ?? 1e9) || a.name.localeCompare(b.name);
  });

  const allMapPoints: DiscoveryMapPoint[] = cards
    .filter((c) => c.geo)
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      area: c.area,
      photo: c.photo?.src ?? null,
      minRent: c.minRent,
      geo: c.geo!,
    }));

  const totalMatched = cards.length;
  const totalPages = Math.max(1, Math.ceil(totalMatched / pageSize));
  const requestedPage = Number.isFinite(f.page) && (f.page ?? 0) >= 1 ? Math.floor(f.page!) : 1;
  const page = Math.min(requestedPage, totalPages);
  const pagedCards = paginate ? cards.slice((page - 1) * pageSize, page * pageSize) : cards;

  return { cards: pagedCards, allMapPoints, availableAreas, refDate, totalPublished, totalMatched, page, pageSize, totalPages };
}

// ── Space detail ──────────────────────────────────────────────────────────

export type RosterSlot =
  | { kind: "resident"; roomId: string; roomName: string; resident: ResidentView; nextPlace: PlaceView | null }
  | { kind: "open"; roomId: string; roomName: string; place: PlaceView; availableOnDate: boolean }
  | { kind: "not_offered"; roomId: string; roomName: string };

export interface SpaceDetail {
  space: SpaceRow;
  provenance: ProvenanceRow | null;
  host: PublicProfile;
  date: string;
  roster: RosterSlot[];
  residents: ResidentView[];
  places: PlaceView[];
  rooms: RoomRow[];
  household: HouseholdResult | null;
  viewerPrefsAnswered: number;
  saved: boolean;
  viewerRelation: "host" | "member" | null;
  activeApplication: { id: string; status: ApplicationStatus; periodId: string; groupId: string | null } | null;
  distanceKm: number | null;
  stationKm: number | null;
}

export function getSpaceDetail(db: DB, viewerId: string, slug: string, date?: string | null, today = todayIso()): SpaceDetail {
  const s = db.select().from(spaces).where(eq(spaces.slug, slug)).get();
  if (!s || (!s.published && s.hostUserId !== viewerId)) throw notFound("That Space");
  const [g] = loadGraphs(db, [s]);
  const refDate = date && date >= today ? date : today;
  const places = placesFor(g, null, today);
  const resRows = residentsOn(g, refDate);
  const profilesById = getPublicProfiles(db, [...new Set([...g.memberships.map((m) => m.userId), s.hostUserId, viewerId])]);
  const residents: ResidentView[] = resRows.map((m) => ({
    userId: m.userId,
    roomId: m.roomId,
    role: m.role,
    startDate: m.startDate,
    endDate: m.endDate,
    profile: profilesById.get(m.userId)!,
  }));

  const roster: RosterSlot[] = g.rooms.map((room) => {
    const occ = residents.find((r) => r.roomId === room.id);
    const roomPlaces = places.filter((p) => p.roomId === room.id);
    if (occ) {
      const next = roomPlaces.find((p) => p.availableFrom! > refDate) ?? null;
      return { kind: "resident", roomId: room.id, roomName: room.name, resident: occ, nextPlace: next };
    }
    const onDate = roomPlaces.find((p) => p.free.some((f) => containsDate(f, refDate)));
    const later = roomPlaces.find((p) => p.availableFrom! > refDate);
    const place = onDate ?? later;
    if (place) return { kind: "open", roomId: room.id, roomName: room.name, place, availableOnDate: !!onDate };
    return { kind: "not_offered", roomId: room.id, roomName: room.name };
  });
  // Residents first, then open places, then rooms not on offer — fills "left to right".
  const order = { resident: 0, open: 1, not_offered: 2 } as const;
  roster.sort((a, b) => order[a.kind] - order[b.kind]);

  const isHost = s.hostUserId === viewerId;
  const isMember = g.memberships.some((m) => m.userId === viewerId);
  const viewerPrefs = profilesById.get(viewerId)?.preferences ?? {};
  const household =
    isHost || isMember
      ? null
      : householdCompatibility(
          viewerPrefs,
          residents.filter((r) => r.userId !== viewerId).map((r) => ({ id: r.userId, name: r.profile.firstName, preferences: r.profile.preferences })),
        );

  const saved = !!db
    .select()
    .from(savedSpaces)
    .where(and(eq(savedSpaces.userId, viewerId), eq(savedSpaces.spaceId, s.id)))
    .get();
  const app = db
    .select({ id: applications.id, status: applications.status, periodId: applications.periodId, groupId: applications.groupId })
    .from(applications)
    .where(and(eq(applications.spaceId, s.id), eq(applications.applicantId, viewerId), inArray(applications.status, [...ACTIVE_STATUSES, "confirmed"] as ApplicationStatus[])))
    .get();

  return {
    space: s,
    provenance: g.provenance,
    host: profilesById.get(s.hostUserId)!,
    date: refDate,
    roster,
    residents,
    places,
    rooms: g.rooms,
    household,
    viewerPrefsAnswered: Object.values(viewerPrefs).filter(Boolean).length,
    saved,
    viewerRelation: isHost ? "host" : isMember ? "member" : null,
    activeApplication: app ?? null,
    distanceKm: distanceKm(s),
    stationKm: distanceKm(s, MAIN_STATION),
  };
}

export function getPlace(db: DB, periodId: string, today = todayIso()) {
  const p = db.select().from(availabilityPeriods).where(eq(availabilityPeriods.id, periodId)).get();
  if (!p) throw notFound("That place");
  const room = db.select().from(rooms).where(eq(rooms.id, p.roomId)).get()!;
  const s = db.select().from(spaces).where(eq(spaces.id, room.spaceId)).get()!;
  const [g] = loadGraphs(db, [s]);
  const place = placesFor(g, null, today).find((x) => x.periodId === periodId) ?? null;
  return { period: p, room, space: s, place };
}

export function toggleSaved(db: DB, viewerId: string, spaceId: string): boolean {
  const s = db.select({ id: spaces.id }).from(spaces).where(eq(spaces.id, spaceId)).get();
  if (!s) throw notFound("That Space");
  const existing = db
    .select()
    .from(savedSpaces)
    .where(and(eq(savedSpaces.userId, viewerId), eq(savedSpaces.spaceId, spaceId)))
    .get();
  if (existing) {
    db.delete(savedSpaces).where(and(eq(savedSpaces.userId, viewerId), eq(savedSpaces.spaceId, spaceId))).run();
    return false;
  }
  db.insert(savedSpaces).values({ userId: viewerId, spaceId, createdAt: nowIso() }).run();
  return true;
}
