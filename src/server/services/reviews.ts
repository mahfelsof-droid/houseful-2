import { and, eq, desc, inArray } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "../db/client";
import { newId, nowIso } from "../db/client";
import { reviews, memberships, spaces, PERSON_REVIEW_TAGS, type SpaceAspects } from "../db/schema";
import { rangesOverlap, todayIso } from "@/domain/dates";
import { getPublicProfiles, type PublicProfile } from "./profiles";
import { forbidden, invalid, notFound } from "./errors";

/**
 * Review rules
 *  - Person: author and subject must have lived in the same Space at overlapping times,
 *    with that shared time already started (you can't review someone you haven't lived with yet).
 *  - Space: author must be a non-host member whose stay has already started.
 *  - One review per author per target; writing again updates it. No self-reviews.
 */

const stars = z.coerce.number().int().min(1, "Choose 1 to 5 stars.").max(5, "Choose 1 to 5 stars.");
const body = z.string().trim().min(20, "Write at least a sentence (20+ characters).").max(800);

export const personReviewSchema = z.object({
  subjectUserId: z.string().min(1),
  rating: stars,
  body,
  tags: z.array(z.enum(PERSON_REVIEW_TAGS)).max(4).default([]),
});
export const spaceReviewSchema = z.object({
  spaceId: z.string().min(1),
  rating: stars,
  body,
  aspects: z.object({ household: stars, condition: stars, value: stars }),
});

type MRow = typeof memberships.$inferSelect;

function startedMemberships(db: DB, userId: string, today: string): MRow[] {
  return db
    .select()
    .from(memberships)
    .where(and(eq(memberships.userId, userId), inArray(memberships.status, ["active", "ended"])))
    .all()
    .filter((m) => m.startDate <= today && (!m.endDate || m.endDate >= m.startDate));
}

/** The Space where two people lived together (already started), or null. */
export function sharedHome(db: DB, a: string, b: string, today = todayIso()): string | null {
  if (a === b) return null;
  const ma = startedMemberships(db, a, today);
  const mb = startedMemberships(db, b, today);
  for (const x of ma) {
    for (const y of mb) {
      if (x.spaceId !== y.spaceId) continue;
      const overlap = rangesOverlap({ start: x.startDate, end: x.endDate }, { start: y.startDate, end: y.endDate });
      const sharedStart = x.startDate > y.startDate ? x.startDate : y.startDate;
      if (overlap && sharedStart <= today) return x.spaceId;
    }
  }
  return null;
}

export function canReviewSpace(db: DB, userId: string, spaceId: string, today = todayIso()): boolean {
  const s = db.select({ host: spaces.hostUserId }).from(spaces).where(eq(spaces.id, spaceId)).get();
  if (!s || s.host === userId) return false;
  return startedMemberships(db, userId, today).some((m) => m.spaceId === spaceId);
}

export function upsertPersonReview(db: DB, authorId: string, input: unknown, today = todayIso()): string {
  const parsed = personReviewSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check your review.");
  const v = parsed.data;
  if (v.subjectUserId === authorId) throw invalid("You can't review yourself.");
  const home = sharedHome(db, authorId, v.subjectUserId, today);
  if (!home) throw forbidden("You can only review people you have lived with.");
  return upsert(db, { kind: "person", authorId, subjectUserId: v.subjectUserId, spaceId: home, rating: v.rating, body: v.body, tags: v.tags, aspects: null });
}

export function upsertSpaceReview(db: DB, authorId: string, input: unknown, today = todayIso()): string {
  const parsed = spaceReviewSchema.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0]?.message ?? "Please check your review.");
  const v = parsed.data;
  if (!db.select({ id: spaces.id }).from(spaces).where(eq(spaces.id, v.spaceId)).get()) throw notFound("That Space");
  if (!canReviewSpace(db, authorId, v.spaceId, today)) throw forbidden("Only residents who have lived here can review this Space.");
  return upsert(db, { kind: "space", authorId, subjectUserId: null, spaceId: v.spaceId, rating: v.rating, body: v.body, tags: [], aspects: v.aspects });
}

function upsert(
  db: DB,
  r: { kind: "person" | "space"; authorId: string; subjectUserId: string | null; spaceId: string; rating: number; body: string; tags: string[]; aspects: SpaceAspects | null },
): string {
  return db.transaction((tx) => {
    const existing = tx
      .select({ id: reviews.id })
      .from(reviews)
      .where(
        and(
          eq(reviews.kind, r.kind),
          eq(reviews.authorId, r.authorId),
          r.kind === "person" ? eq(reviews.subjectUserId, r.subjectUserId!) : eq(reviews.spaceId, r.spaceId),
        ),
      )
      .get();
    const now = nowIso();
    if (existing) {
      tx.update(reviews).set({ rating: r.rating, body: r.body, tags: r.tags, aspects: r.aspects, spaceId: r.spaceId, isSample: false, updatedAt: now }).where(eq(reviews.id, existing.id)).run();
      return existing.id;
    }
    const id = newId("rv");
    tx.insert(reviews).values({ id, ...r, isSample: false, createdAt: now, updatedAt: now }).run();
    return id;
  });
}

export interface ReviewView {
  id: string;
  rating: number;
  body: string;
  tags: string[];
  aspects: SpaceAspects | null;
  isSample: boolean;
  createdAt: string;
  author: PublicProfile;
  spaceName: string;
  spaceSlug: string;
}

export interface ReviewSummary {
  average: number | null;
  count: number;
  distribution: number[]; // index 0 = 1 star … 4 = 5 stars
  topTags: { tag: string; count: number }[];
  aspects: SpaceAspects | null;
  reviews: ReviewView[];
}

function summarise(db: DB, rows: (typeof reviews.$inferSelect)[]): ReviewSummary {
  const authors = getPublicProfiles(db, [...new Set(rows.map((r) => r.authorId))]);
  const spaceRows = rows.length ? db.select({ id: spaces.id, name: spaces.name, slug: spaces.slug }).from(spaces).where(inArray(spaces.id, [...new Set(rows.map((r) => r.spaceId))])).all() : [];
  const distribution = [0, 0, 0, 0, 0];
  const tagCount = new Map<string, number>();
  for (const r of rows) {
    distribution[r.rating - 1]++;
    for (const t of r.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
  }
  const withAspects = rows.filter((r) => r.aspects);
  const avg = (k: keyof SpaceAspects) => Math.round((withAspects.reduce((s, r) => s + r.aspects![k], 0) / withAspects.length) * 10) / 10;
  return {
    average: rows.length ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 10) / 10 : null,
    count: rows.length,
    distribution,
    topTags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([tag, count]) => ({ tag, count })),
    aspects: withAspects.length ? { household: avg("household"), condition: avg("condition"), value: avg("value") } : null,
    reviews: rows
      .filter((r) => authors.has(r.authorId))
      .map((r) => {
        const sp = spaceRows.find((s) => s.id === r.spaceId);
        return { id: r.id, rating: r.rating, body: r.body, tags: r.tags, aspects: r.aspects ?? null, isSample: r.isSample, createdAt: r.createdAt, author: authors.get(r.authorId)!, spaceName: sp?.name ?? "", spaceSlug: sp?.slug ?? "" };
      }),
  };
}

export function personReviews(db: DB, subjectUserId: string): ReviewSummary {
  const rows = db.select().from(reviews).where(and(eq(reviews.kind, "person"), eq(reviews.subjectUserId, subjectUserId))).orderBy(desc(reviews.createdAt)).all();
  return summarise(db, rows);
}

export function spaceReviews(db: DB, spaceId: string): ReviewSummary {
  const rows = db.select().from(reviews).where(and(eq(reviews.kind, "space"), eq(reviews.spaceId, spaceId))).orderBy(desc(reviews.createdAt)).all();
  return summarise(db, rows);
}

/** Average rating per person, for compact display (roster, cards). */
export function personRatings(db: DB, userIds: string[]): Map<string, { average: number; count: number }> {
  const out = new Map<string, { average: number; count: number }>();
  if (!userIds.length) return out;
  const rows = db.select({ s: reviews.subjectUserId, r: reviews.rating }).from(reviews).where(and(eq(reviews.kind, "person"), inArray(reviews.subjectUserId, userIds))).all();
  for (const id of userIds) {
    const mine = rows.filter((x) => x.s === id);
    if (mine.length) out.set(id, { average: Math.round((mine.reduce((s, x) => s + x.r, 0) / mine.length) * 10) / 10, count: mine.length });
  }
  return out;
}

export function myReview(db: DB, authorId: string, target: { kind: "person"; subjectUserId: string } | { kind: "space"; spaceId: string }) {
  return (
    db
      .select()
      .from(reviews)
      .where(
        and(
          eq(reviews.kind, target.kind),
          eq(reviews.authorId, authorId),
          target.kind === "person" ? eq(reviews.subjectUserId, target.subjectUserId) : eq(reviews.spaceId, target.spaceId),
        ),
      )
      .get() ?? null
  );
}
