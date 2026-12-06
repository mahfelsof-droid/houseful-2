import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type DB } from "@/server/db/client";
import { seed } from "@/server/seed/seed";
import { upsertPersonReview, upsertSpaceReview, personReviews, spaceReviews, sharedHome, canReviewSpace } from "@/server/services/reviews";
import { createApplication, acceptApplication, startPaperwork, requestLandlordConsent, simulateLandlordResponse, getPaperwork, attachSampleDocument, signAgreement, confirmMoveIn } from "@/server/services/applications";
import { endMembership } from "@/server/services/host";
import { memberships } from "@/server/db/schema";
import { eq, and } from "drizzle-orm";
import { SOURCED_LISTINGS } from "@data/sourced-listings";
import { SPACES } from "@data/spaces";

const TODAY = "2026-11-22";
let db: DB;
beforeEach(() => {
  db = openDb(":memory:").db;
  seed(db);
});

const text = "Lived together for a whole semester and it was great.";

describe("review eligibility", () => {
  it("lets flatmates review each other and rejects strangers and self-reviews", () => {
    expect(sharedHome(db, "u_marco", "u_lea", TODAY)).toBe("sp_rosenberg-five");
    expect(() => upsertPersonReview(db, "u_marco", { subjectUserId: "u_lea", rating: 5, body: text, tags: ["Tidy"] }, TODAY)).not.toThrow();
    expect(() => upsertPersonReview(db, "u_sofia", { subjectUserId: "u_lea", rating: 5, body: text }, TODAY)).toThrow(/lived with/);
    expect(() => upsertPersonReview(db, "u_marco", { subjectUserId: "u_marco", rating: 5, body: text }, TODAY)).toThrow(/yourself/);
  });

  it("only lets residents who have lived in a Space review it — not the host, not applicants", () => {
    expect(canReviewSpace(db, "u_marco", "sp_rosenberg-five", TODAY)).toBe(true);
    expect(canReviewSpace(db, "u_lea", "sp_rosenberg-five", TODAY)).toBe(false); // host
    expect(canReviewSpace(db, "u_jonas", "sp_rosenberg-five", TODAY)).toBe(false); // applicant
    expect(() => upsertSpaceReview(db, "u_lea", { spaceId: "sp_rosenberg-five", rating: 5, body: text, aspects: { household: 5, condition: 5, value: 5 } }, TODAY)).toThrow(/lived here/);
  });

  it("does not allow reviews before a confirmed stay has started", () => {
    const id = createApplication(db, "u_sofia", { periodId: "pl_rosenberg-five_5_1", startDate: "2027-02-01", endDate: "2027-07-31", intro: "Hello! A calm and tidy exchange student." }, TODAY);
    acceptApplication(db, "u_lea", id);
    startPaperwork(db, "u_lea", id);
    requestLandlordConsent(db, "u_lea", id);
    simulateLandlordResponse(db, "u_lea", id, "granted");
    for (const d of getPaperwork(db, "u_lea", id).documents) attachSampleDocument(db, d.owner === "subtenant" ? "u_sofia" : "u_lea", d.id);
    signAgreement(db, "u_sofia", { applicationId: id, typedName: "Sofia Marín" });
    signAgreement(db, "u_lea", { applicationId: id, typedName: "Lea Meier" });
    confirmMoveIn(db, "u_lea", id);
    expect(canReviewSpace(db, "u_sofia", "sp_rosenberg-five", TODAY)).toBe(false);
    expect(sharedHome(db, "u_sofia", "u_marco", TODAY)).toBeNull();
    expect(canReviewSpace(db, "u_sofia", "sp_rosenberg-five", "2027-03-01")).toBe(true);
    expect(sharedHome(db, "u_sofia", "u_marco", "2027-03-01")).toBe("sp_rosenberg-five");
  });

  it("still allows reviews after a started membership is ended by the host", () => {
    const marco = db
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.spaceId, "sp_rosenberg-five"), eq(memberships.userId, "u_marco")))
      .get()!;
    endMembership(db, "u_lea", { membershipId: marco.id, endDate: TODAY }, TODAY);
    expect(sharedHome(db, "u_marco", "u_lea", "2026-12-01")).toBe("sp_rosenberg-five");
    expect(canReviewSpace(db, "u_marco", "sp_rosenberg-five", "2026-12-01")).toBe(true);
  });
});

describe("review data", () => {
  it("updates instead of duplicating and validates stars and text", () => {
    const before = personReviews(db, "u_lea").count;
    upsertPersonReview(db, "u_marco", { subjectUserId: "u_lea", rating: 3, body: text }, TODAY);
    const mid = personReviews(db, "u_lea").count;
    upsertPersonReview(db, "u_marco", { subjectUserId: "u_lea", rating: 4, body: text }, TODAY);
    expect(personReviews(db, "u_lea").count).toBe(mid);
    expect(mid).toBeLessThanOrEqual(before + 1);
    expect(() => upsertPersonReview(db, "u_marco", { subjectUserId: "u_lea", rating: 6, body: text }, TODAY)).toThrow(/stars/);
    expect(() => upsertPersonReview(db, "u_marco", { subjectUserId: "u_lea", rating: 4, body: "too short" }, TODAY)).toThrow(/sentence/);
  });

  it("summarises averages, distribution and aspects", () => {
    const s = spaceReviews(db, "sp_rosenberg-five");
    expect(s.count).toBe(2);
    expect(s.average).toBe(5);
    expect(s.aspects?.household).toBe(5);
    expect(s.distribution.reduce((a, b) => a + b, 0)).toBe(s.count);
  });

  it("never seeds reviews for Spaces based on real listings", () => {
    const sourced = SPACES.filter((sp) => sp.source.kind === "sourced").map((sp) => `sp_${sp.slug}`);
    expect(SOURCED_LISTINGS.length).toBeGreaterThan(0);
    for (const id of sourced) expect(spaceReviews(db, id).count).toBe(0);
  });
});
