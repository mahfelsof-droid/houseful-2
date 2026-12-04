import { eq, inArray } from "drizzle-orm";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import { users, profiles, preferences } from "../db/schema";
import { DIMENSION_KEYS, type PreferenceSet, type PreferenceAnswer, type DimensionKey } from "@/domain/preferences";
import { profileSchema, type ProfileInput } from "../validation";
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
}

/** Owner-only view: adds private fields. */
export interface OwnProfile extends PublicProfile {
  lastName: string;
  email: string;
  arrivalDate: string | null;
  departureDate: string | null;
  budgetMaxChf: number | null;
  onboarded: boolean;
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

function toPublic(p: ProfileRow, prefs: PreferenceSet): PublicProfile {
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
  };
}

export function getPublicProfiles(db: DB, userIds: string[]): Map<string, PublicProfile> {
  const out = new Map<string, PublicProfile>();
  if (userIds.length === 0) return out;
  const rows = db.select().from(profiles).where(inArray(profiles.userId, userIds)).all();
  const prefs = loadPreferences(db, userIds);
  for (const r of rows) out.set(r.userId, toPublic(r, prefs.get(r.userId) ?? {}));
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
  return {
    ...toPublic(row, prefs),
    lastName: row.lastName,
    email: u.email,
    arrivalDate: row.arrivalDate,
    departureDate: row.departureDate,
    budgetMaxChf: row.budgetMaxChf,
    onboarded: !!row.onboardedAt,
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
