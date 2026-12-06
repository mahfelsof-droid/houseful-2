import { eq, inArray, and } from "drizzle-orm";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import { users, profiles, preferences, universityVerifications, memberships, spaces } from "../db/schema";
import { DIMENSION_KEYS, type PreferenceSet, type PreferenceAnswer, type DimensionKey } from "@/domain/preferences";
import { monthsBetween, rangesOverlap, todayIso } from "@/domain/dates";
import { universityVerifier, type UniversityVerificationResult } from "../adapters";
import { profileSchema, startVerificationSchema, confirmVerificationSchema, type ProfileInput } from "../validation";
import { invalid, notFound } from "./errors";

/** Fields any signed-in demo user may see about another person. */
export interface PublicProfile {
  id: string;
  displayName: string; // first name + last initial
  firstName: string;
  photoUrl: string | null;
  university: string;
  homeUniversity: string | null;
  subject: string;
  studyLevel: string;
  studentStatus: string;
  intro: string;
  interests: string[];
  languages: string[];
  preferences: PreferenceSet;
  isFictional: boolean;
  verification: UniversityVerificationResult;
}

/** Owner-only view: adds private fields. */
export interface OwnProfile extends PublicProfile {
  lastName: string;
  email: string;
  arrivalDate: string | null;
  departureDate: string | null;
  budgetMaxChf: number | null;
  onboarded: boolean;
  verificationEmail: string | null;
  pendingDemoCode: string | null;
}

type ProfileRow = typeof profiles.$inferSelect;

export function displayName(p: { firstName: string; lastName: string }) {
  return `${p.firstName} ${p.lastName.charAt(0)}.`;
}

export function loadPreferences(db: DB, userIds: string[]): Map<string, PreferenceSet> {
  const map = new Map<string, PreferenceSet>();
  if (userIds.length === 0) return map;
  for (const id of userIds) map.set(id, {});
  const rows = db.select().from(preferences).where(inArray(preferences.userId, userIds)).all();
  for (const r of rows) {
    if ((DIMENSION_KEYS as readonly string[]).includes(r.dimension)) {
      map.get(r.userId)![r.dimension as DimensionKey] = r.answer;
    }
  }
  return map;
}

type VerifRow = typeof universityVerifications.$inferSelect;

function toPublic(p: ProfileRow, prefs: PreferenceSet, verif?: VerifRow | null): PublicProfile {
  return {
    id: p.userId,
    displayName: displayName(p),
    firstName: p.firstName,
    photoUrl: p.photoUrl,
    university: p.university,
    homeUniversity: p.homeUniversity,
    subject: p.subject,
    studyLevel: p.studyLevel,
    studentStatus: p.studentStatus,
    intro: p.intro,
    interests: p.interests,
    languages: p.languages,
    preferences: prefs,
    isFictional: p.provenance === "fictional_seed",
    verification: universityVerifier.status(verif ?? null),
  };
}

export function getPublicProfiles(db: DB, userIds: string[]): Map<string, PublicProfile> {
  const out = new Map<string, PublicProfile>();
  if (userIds.length === 0) return out;
  const rows = db.select().from(profiles).where(inArray(profiles.userId, userIds)).all();
  const prefs = loadPreferences(db, userIds);
  const verifs = new Map(
    db.select().from(universityVerifications).where(inArray(universityVerifications.userId, userIds)).all().map((v) => [v.userId, v]),
  );
  for (const r of rows) out.set(r.userId, toPublic(r, prefs.get(r.userId) ?? {}, verifs.get(r.userId)));
  return out;
}

export function getPublicProfile(db: DB, userId: string): PublicProfile {
  const p = getPublicProfiles(db, [userId]).get(userId);
  if (!p) throw notFound("That profile");
  return p;
}

/** Only ever call with the viewer's own id. */
export function getOwnProfile(db: DB, viewerId: string): OwnProfile {
  const row = db.select().from(profiles).where(eq(profiles.userId, viewerId)).get();
  const u = db.select().from(users).where(eq(users.id, viewerId)).get();
  if (!row || !u) throw notFound("Your profile");
  const prefs = loadPreferences(db, [viewerId]).get(viewerId) ?? {};
  const verif = db.select().from(universityVerifications).where(eq(universityVerifications.userId, viewerId)).get() ?? null;
  return {
    ...toPublic(row, prefs, verif),
    lastName: row.lastName,
    email: u.email,
    arrivalDate: row.arrivalDate,
    departureDate: row.departureDate,
    budgetMaxChf: row.budgetMaxChf,
    onboarded: !!row.onboardedAt,
    verificationEmail: verif?.universityEmail ?? null,
    pendingDemoCode: verif?.status === "pending" ? (verif.verificationCode ?? null) : null,
  };
}

export function saveProfile(db: DB, viewerId: string, input: ProfileInput) {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check the form.");
  const v = parsed.data;
  const now = nowIso();
  db.transaction((tx) => {
    const existing = tx.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, viewerId)).get();
    const values = {
      firstName: v.firstName,
      lastName: v.lastName,
      photoUrl: v.photoUrl,
      university: v.university,
      homeUniversity: v.homeUniversity,
      subject: v.subject,
      studyLevel: v.studyLevel,
      studentStatus: v.studentStatus,
      arrivalDate: v.arrivalDate,
      departureDate: v.departureDate,
      budgetMaxChf: v.budgetMaxChf ?? null,
      intro: v.intro,
      interests: v.interests,
      languages: v.languages,
      onboardedAt: now,
      updatedAt: now,
    };
    if (existing) {
      tx.update(profiles).set(values).where(eq(profiles.userId, viewerId)).run();
    } else {
      tx.insert(profiles).values({ userId: viewerId, provenance: "user_entered", ...values }).run();
    }
    tx.delete(preferences).where(eq(preferences.userId, viewerId)).run();
    for (const k of DIMENSION_KEYS) {
      const a = v.preferences[k] as PreferenceAnswer | null | undefined;
      if (a) tx.insert(preferences).values({ userId: viewerId, dimension: k, answer: a }).run();
    }
  });
}

/** Creates a blank demo student account (no credentials). */
export function createDemoStudent(db: DB): string {
  const id = newId("u");
  const now = nowIso();
  db.transaction((tx) => {
    tx.insert(users).values({ id, email: `${id}@demo.houseful.invalid`, kind: "demo_new", createdAt: now }).run();
    tx.insert(profiles)
      .values({
        userId: id,
        firstName: "New",
        lastName: "Student",
        photoUrl: null,
        university: "University of St.Gallen (HSG)",
        subject: "",
        studyLevel: "bachelor",
        studentStatus: "regular",
        intro: "",
        interests: [],
        languages: [],
        onboardedAt: null,
        provenance: "user_entered",
        updatedAt: now,
      })
      .run();
  });
  return id;
}

// ── University verification (demo adapter) ─────────────────────────────────

export function startUniversityVerification(db: DB, viewerId: string, input: unknown) {
  const parsed = startVerificationSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Enter a valid university e-mail.");
  const email = parsed.data.email.trim().toLowerCase();
  const match = universityVerifier.recognisedInstitution(email);
  if (!match) {
    throw invalid("Use a recognised university e-mail domain (e.g. @student.unisg.ch, @ethz.ch, @uzh.ch, or a partner .edu address).");
  }
  const code = universityVerifier.issueCode(viewerId, email);
  const now = nowIso();
  db.insert(universityVerifications)
    .values({
      userId: viewerId,
      status: "pending",
      universityEmail: email,
      domain: match.domain,
      institutionLabel: match.institution,
      method: "demo_email_code",
      verificationCode: code,
      verifiedAt: null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: universityVerifications.userId,
      set: {
        status: "pending",
        universityEmail: email,
        domain: match.domain,
        institutionLabel: match.institution,
        method: "demo_email_code",
        verificationCode: code,
        verifiedAt: null,
        updatedAt: now,
      },
    })
    .run();
  return { domain: match.domain, institution: match.institution, demoCode: code };
}

export function confirmUniversityVerification(db: DB, viewerId: string, input: unknown) {
  const parsed = confirmVerificationSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Enter the 6-digit code.");
  const row = db.select().from(universityVerifications).where(eq(universityVerifications.userId, viewerId)).get();
  if (!row || row.status !== "pending" || !row.verificationCode) {
    throw invalid("Start verification with your university e-mail first.");
  }
  if (!universityVerifier.verifyCode(row.verificationCode, parsed.data.code)) {
    throw invalid("That code does not match the demo verification code.");
  }
  const now = nowIso();
  db.update(universityVerifications)
    .set({ status: "verified", verificationCode: null, verifiedAt: now, updatedAt: now })
    .where(eq(universityVerifications.userId, viewerId))
    .run();
}

// ── Household & flatmate history ───────────────────────────────────────────

export interface PersonStayView {
  spaceId: string;
  slug: string;
  name: string;
  area: string;
  photo: string | null;
  role: "main_tenant" | "resident" | "subtenant";
  startDate: string;
  endDate: string | null;
  phase: "current" | "upcoming" | "past";
}

export interface PastFlatmateView {
  profile: PublicProfile;
  spaceName: string;
  spaceSlug: string;
  overlapStart: string;
  overlapEnd: string | null;
  monthsTogether: number;
}

export function getPersonHistory(db: DB, userId: string, today = todayIso()): { stays: PersonStayView[]; flatmates: PastFlatmateView[] } {
  const rows = db
    .select({
      spaceId: spaces.id,
      slug: spaces.slug,
      name: spaces.name,
      area: spaces.area,
      photos: spaces.photos,
      role: memberships.role,
      startDate: memberships.startDate,
      endDate: memberships.endDate,
      status: memberships.status,
    })
    .from(memberships)
    .innerJoin(spaces, eq(spaces.id, memberships.spaceId))
    .where(and(eq(memberships.userId, userId), inArray(memberships.status, ["active", "ended"])))
    .all();

  const stays: PersonStayView[] = rows
    .map((r) => {
      const phase: PersonStayView["phase"] =
        r.status === "ended" || (r.endDate != null && r.endDate < today) ? "past" : r.startDate > today ? "upcoming" : "current";
      return {
        spaceId: r.spaceId,
        slug: r.slug,
        name: r.name,
        area: r.area,
        photo: r.photos[0]?.src ?? null,
        role: r.role,
        startDate: r.startDate,
        endDate: r.endDate,
        phase,
      };
    })
    .sort((a, b) => (a.startDate > b.startDate ? -1 : 1));

  const spaceIds = [...new Set(stays.map((s) => s.spaceId))];
  if (!spaceIds.length) return { stays, flatmates: [] };

  const peerRows = db
    .select()
    .from(memberships)
    .where(and(inArray(memberships.spaceId, spaceIds), inArray(memberships.status, ["active", "ended"])))
    .all()
    .filter((m) => m.userId !== userId);

  const overlapByPeer = new Map<string, { spaceName: string; spaceSlug: string; overlapStart: string; overlapEnd: string | null; monthsTogether: number }>();
  for (const mine of stays) {
    for (const peer of peerRows) {
      if (peer.spaceId !== mine.spaceId) continue;
      if (!rangesOverlap({ start: mine.startDate, end: mine.endDate }, { start: peer.startDate, end: peer.endDate })) continue;
      const overlapStart = mine.startDate > peer.startDate ? mine.startDate : peer.startDate;
      if (overlapStart > today) continue; // only show flatmates whose shared stay has started
      const endA = mine.endDate ?? today;
      const endB = peer.endDate ?? today;
      const overlapEndRaw = endA < endB ? endA : endB;
      const overlapEnd = mine.endDate == null && peer.endDate == null ? null : overlapEndRaw;
      const monthsTogether = monthsBetween(overlapStart, overlapEndRaw < overlapStart ? overlapStart : overlapEndRaw);
      const prev = overlapByPeer.get(peer.userId);
      if (!prev || overlapStart > prev.overlapStart) {
        overlapByPeer.set(peer.userId, { spaceName: mine.name, spaceSlug: mine.slug, overlapStart, overlapEnd, monthsTogether });
      }
    }
  }

  const profilesMap = getPublicProfiles(db, [...overlapByPeer.keys()]);
  const flatmates: PastFlatmateView[] = [...overlapByPeer.entries()]
    .map(([uid, meta]) => {
      const profile = profilesMap.get(uid);
      return profile ? { profile, ...meta } : null;
    })
    .filter((x): x is PastFlatmateView => !!x)
    .sort((a, b) => (a.overlapStart > b.overlapStart ? -1 : 1));

  return { stays, flatmates };
}
