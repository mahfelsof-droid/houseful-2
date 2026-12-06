import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type DB } from "@/server/db/client";
import { seed } from "@/server/seed/seed";
import { discoverSpaces, getSpaceDetail, toggleSaved } from "@/server/services/spaces";
import {
  createApplication,
  acceptApplication,
  declineApplication,
  withdrawApplication,
  reopenApplication,
  startPaperwork,
  getPaperwork,
  updateAgreementTerms,
  requestLandlordConsent,
  simulateLandlordResponse,
  attachSampleDocument,
  signAgreement,
  confirmMoveIn,
  getApplication,
  listHostApplications,
} from "@/server/services/applications";
import { getConversation, listConversations, sendMessage } from "@/server/services/messaging";
import { getPublicProfile, getOwnProfile, saveProfile, startUniversityVerification, confirmUniversityVerification, getPersonHistory } from "@/server/services/profiles";
import { setBasketItem, placeDemoOrder, shopAccess, listOrders } from "@/server/services/shop";
import { addPeriod, createSpace, upsertRoom, endMembership, getHostSpace } from "@/server/services/host";
import { DomainError } from "@/server/services/errors";
import { memberships } from "@/server/db/schema";
import { and, eq } from "drizzle-orm";

const TODAY = "2026-11-22";
const SOFIA = "u_sofia";
const LEA = "u_lea";
const JONAS = "u_jonas";
const CORNER = "pl_rosenberg-five_4_1"; // open-ended from 1 Feb 2027
const GARDEN = "pl_rosenberg-five_5_1"; // 1 Feb – 31 Jul 2027

let db: DB;
let sqlite: ReturnType<typeof openDb>["sqlite"];
beforeEach(() => {
  ({ db, sqlite } = openDb(":memory:"));
  seed(db);
});

const request = (viewer: string, periodId: string, start = "2027-02-01", end: string | null = "2027-07-31") =>
  createApplication(db, viewer, { periodId, startDate: start, endDate: end, intro: "Hello! I'm a calm, tidy student looking for a friendly flat." }, TODAY);

function completePaperwork(appId: string, applicant = SOFIA, applicantName = "Sofia Marín") {
  startPaperwork(db, LEA, appId);
  requestLandlordConsent(db, LEA, appId);
  simulateLandlordResponse(db, LEA, appId, "granted");
  const pw = getPaperwork(db, LEA, appId);
  for (const d of pw.documents) attachSampleDocument(db, d.owner === "subtenant" ? applicant : LEA, d.id);
  signAgreement(db, applicant, { applicationId: appId, typedName: applicantName });
  signAgreement(db, LEA, { applicationId: appId, typedName: "Lea Meier" });
}

describe("discovery", () => {
  it("filters by budget and date overlap and keeps compatibility separate", () => {
    const all = discoverSpaces(db, SOFIA, {}, TODAY);
    expect(all.cards.length).toBeGreaterThan(10);
    expect(all.totalMatched).toBeGreaterThan(10);
    const cheap = discoverSpaces(db, SOFIA, { maxRent: 600 }, TODAY);
    expect(cheap.cards.every((c) => c.places.every((p) => p.rentChf <= 600))).toBe(true);
    const summer = discoverSpaces(db, SOFIA, { stay: { start: "2027-08-01", end: "2027-09-30" } }, TODAY);
    expect(summer.cards.every((c) => c.places.every((p) => p.fit !== "none"))).toBe(true);
    // A Space with a lower fit can still be eligible
    expect(all.cards.some((c) => c.household?.kind === "score")).toBe(true);
  });

  it("supports server-side SQL search, area/rule filters, and pagination with full map points", () => {
    const paged1 = discoverSpaces(db, SOFIA, { page: 1, pageSize: 5 }, TODAY);
    const paged2 = discoverSpaces(db, SOFIA, { page: 2, pageSize: 5 }, TODAY);
    expect(paged1.cards).toHaveLength(5);
    expect(paged2.cards).toHaveLength(5);
    expect(paged1.cards[0].id).not.toBe(paged2.cards[0].id);
    expect(paged1.totalPages).toBe(Math.ceil(paged1.totalMatched / 5));
    expect(paged1.allMapPoints.length).toBeGreaterThanOrEqual(paged1.cards.length);
    // Out-of-range page clamps to totalPages
    const clamped = discoverSpaces(db, SOFIA, { page: 999, pageSize: 5 }, TODAY);
    expect(clamped.page).toBe(clamped.totalPages);

    // Multi-token SQL search + special LIKE characters safely escaped
    const multi = discoverSpaces(db, SOFIA, { q: "Rosenberg Five" }, TODAY);
    expect(multi.cards.some((c) => c.slug === "rosenberg-five")).toBe(true);
    const wildcard = discoverSpaces(db, SOFIA, { q: "%_not_a_wildcard_%" }, TODAY);
    expect(wildcard.cards).toHaveLength(0);

    // Area and minRent filters
    const byArea = discoverSpaces(db, SOFIA, { area: "Rosenberg", paginate: false }, TODAY);
    expect(byArea.cards.length).toBeGreaterThan(0);
    expect(byArea.cards.every((c) => c.area.toLowerCase() === "rosenberg")).toBe(true);
    const minRentRes = discoverSpaces(db, SOFIA, { minRent: 700, paginate: false }, TODAY);
    expect(minRentRes.cards.every((c) => c.places.every((p) => p.rentChf >= 700))).toBe(true);
  });

  it("shows the roster for the selected date", () => {
    const before = getSpaceDetail(db, SOFIA, "noahs-semester-sublet", "2026-12-15", TODAY);
    const during = getSpaceDetail(db, SOFIA, "noahs-semester-sublet", "2027-03-01", TODAY);
    expect(before.residents.map((r) => r.userId)).toContain("u_noah");
    expect(during.residents.map((r) => r.userId)).not.toContain("u_noah");
    expect(during.roster.some((s) => s.kind === "open" && s.availableOnDate)).toBe(true);
  });

  it("saves and unsaves a Space", () => {
    expect(toggleSaved(db, SOFIA, "sp_rosenberg-five")).toBe(true);
    expect(discoverSpaces(db, SOFIA, { savedOnly: true }, TODAY).cards.map((c) => c.slug)).toEqual(["rosenberg-five"]);
    expect(toggleSaved(db, SOFIA, "sp_rosenberg-five")).toBe(false);
  });
});

describe("join requests", () => {
  it("creates a request with a conversation, without household access", () => {
    const id = request(SOFIA, GARDEN);
    const view = getApplication(db, SOFIA, id);
    expect(view.app.status).toBe("submitted");
    expect(() => getConversation(db, SOFIA, "cv_house_rosenberg-five")).toThrow(DomainError);
    expect(listConversations(db, SOFIA).some((c) => c.kind === "household")).toBe(false);
  });

  it("prevents duplicate active requests for the same Space", () => {
    request(SOFIA, GARDEN);
    expect(() => request(SOFIA, CORNER, "2027-02-01", null)).toThrow(/active request/);
  });

  it("rejects dates outside the free period and below a minimum stay", () => {
    expect(() => request(SOFIA, GARDEN, "2027-02-01", "2027-09-30")).toThrow(/aren't fully available/);
    expect(() => request(SOFIA, "pl_harfenberg-four_1_1", "2027-02-01", "2027-04-30")).toThrow(/minimum stay/);
    expect(() => request(SOFIA, GARDEN, "2026-01-01", "2026-02-01")).toThrow(/past/);
  });

  it("forbids hosts from requesting their own Space", () => {
    expect(() => request(LEA, GARDEN)).toThrow(/manage this Space/);
  });

  it("counts as unread only what someone else did", () => {
    const id = request(SOFIA, GARDEN);
    const conv = getApplication(db, SOFIA, id).conversationId;
    const unread = (uid: string) => listConversations(db, uid).find((c) => c.id === conv)!.unread;
    expect(unread(SOFIA)).toBe(0); // her own request + intro
    expect(unread(LEA)).toBeGreaterThan(0);
    getConversation(db, LEA, conv); // Lea reads it
    acceptApplication(db, LEA, id);
    expect(unread(LEA)).toBe(0); // her own decision note
    expect(unread(SOFIA)).toBe(1); // the decision is news to Sofia
  });

  it("persists messages and moves to conversation when the host replies", () => {
    const id = request(SOFIA, GARDEN);
    const conv = getApplication(db, SOFIA, id).conversationId;
    sendMessage(db, SOFIA, { conversationId: conv, body: "Could we do a video call?" });
    sendMessage(db, LEA, { conversationId: conv, body: "Of course — Thursday?" });
    expect(getApplication(db, LEA, id).app.status).toBe("conversation");
    const thread = getConversation(db, SOFIA, conv);
    expect(thread.messages.filter((m) => m.kind === "user").map((m) => m.body)).toContain("Could we do a video call?");
  });
});

describe("decisions, paperwork and occupancy", () => {
  it("only the host accepts; acceptance alone does not create membership", () => {
    const id = request(SOFIA, GARDEN);
    expect(() => acceptApplication(db, SOFIA, id)).toThrow();
    acceptApplication(db, LEA, id);
    expect(getApplication(db, SOFIA, id).app.status).toBe("accepted");
    const detail = getSpaceDetail(db, SOFIA, "rosenberg-five", "2027-03-01", TODAY);
    expect(detail.residents.some((r) => r.userId === SOFIA)).toBe(false);
  });

  it("prevents accepting two overlapping requests for the same room", () => {
    // Jonas already has a seeded request in conversation for the garden room
    const id = request(SOFIA, GARDEN);
    acceptApplication(db, LEA, id);
    expect(() => acceptApplication(db, LEA, "ap_sample_jonas")).toThrow(/already been accepted/);
  });

  it("cannot confirm until consent, documents and both signatures exist", () => {
    const id = request(SOFIA, GARDEN);
    acceptApplication(db, LEA, id);
    startPaperwork(db, LEA, id);
    expect(() => confirmMoveIn(db, LEA, id)).toThrow(/consent/);
    requestLandlordConsent(db, LEA, id);
    simulateLandlordResponse(db, LEA, id, "granted");
    expect(() => confirmMoveIn(db, LEA, id)).toThrow(/document/);
    expect(() => signAgreement(db, SOFIA, { applicationId: id, typedName: "Someone Else" })).toThrow(/full name/);
  });

  it("completes the full journey and blocks overlapping confirmed occupancy", () => {
    const id = request(SOFIA, GARDEN);
    acceptApplication(db, LEA, id);
    completePaperwork(id);
    expect(() => confirmMoveIn(db, SOFIA, id)).toThrow(); // applicant can't confirm
    confirmMoveIn(db, LEA, id);
    expect(getApplication(db, SOFIA, id).app.status).toBe("confirmed");
    // membership now reflected for the selected dates
    const detail = getSpaceDetail(db, SOFIA, "rosenberg-five", "2027-03-01", TODAY);
    expect(detail.residents.some((r) => r.userId === SOFIA)).toBe(true);
    // household chat unlocked
    expect(() => getConversation(db, SOFIA, "cv_house_rosenberg-five")).not.toThrow();
    // Jonas's overlapping request can no longer be accepted or confirmed
    expect(() => acceptApplication(db, LEA, "ap_sample_jonas")).toThrow();
    // and a fresh request for those dates is rejected as unavailable
    expect(() => request("u_emma", GARDEN)).toThrow();
  });

  it("guards the confirm transaction against a conflicting membership", () => {
    const id = request(SOFIA, GARDEN);
    acceptApplication(db, LEA, id);
    completePaperwork(id);
    // Simulate a concurrent confirmation that already occupied the room
    sqlite.prepare(
      "INSERT INTO memberships (id, space_id, user_id, room_id, role, start_date, end_date, status, created_at) VALUES ('ms_race','sp_rosenberg-five','u_emma','rm_rosenberg-five_5','subtenant','2027-03-01','2027-04-30','active','x')",
    ).run();
    expect(() => confirmMoveIn(db, LEA, id)).toThrow(/already confirmed/);
    expect(getApplication(db, SOFIA, id).app.status).toBe("paperwork");
  });

  it("supports decline and withdraw with the right actors", () => {
    const id = request(SOFIA, GARDEN);
    expect(() => declineApplication(db, SOFIA, id)).toThrow();
    withdrawApplication(db, SOFIA, id);
    expect(getApplication(db, SOFIA, id).app.status).toBe("withdrawn");
    const conv = getApplication(db, SOFIA, id).conversationId;
    expect(() => sendMessage(db, SOFIA, { conversationId: conv, body: "hi" })).toThrow(/closed/);
    // a new request is possible after withdrawing
    expect(() => request(SOFIA, CORNER, "2027-02-01", null)).not.toThrow();
  });
});

describe("authorization and privacy", () => {
  it("hides private profile fields from other users", () => {
    const pub = getPublicProfile(db, SOFIA) as unknown as Record<string, unknown>;
    expect(pub.budgetMaxChf).toBeUndefined();
    expect(pub.email).toBeUndefined();
    expect(pub.arrivalDate).toBeUndefined();
    expect(pub.lastName).toBeUndefined();
    expect(getOwnProfile(db, SOFIA).budgetMaxChf).toBe(750);
  });

  it("restricts request and conversation access to participants", () => {
    const id = request(SOFIA, GARDEN);
    expect(() => getApplication(db, JONAS, id)).toThrow(/Only the applicant/);
    const conv = getApplication(db, SOFIA, id).conversationId;
    expect(() => getConversation(db, JONAS, conv)).toThrow(/private/);
    expect(() => sendMessage(db, JONAS, { conversationId: conv, body: "hi" })).toThrow();
  });

  it("restricts Space management to its main tenant", () => {
    expect(() => upsertRoom(db, SOFIA, { spaceId: "sp_rosenberg-five", name: "x", rentChf: 500, furnished: "furnished", amenities: [] })).toThrow(/main tenant/);
    expect(() => addPeriod(db, SOFIA, { roomId: "rm_rosenberg-five_4", startDate: "2027-09-01", endDate: null, kind: "permanent" })).toThrow(/main tenant/);
  });

  it("ranks host applicants by lifestyle fit only", () => {
    const list = listHostApplications(db, LEA, "fit");
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((a) => !("nationality" in a.applicant))).toBe(true);
  });
});

describe("host management", () => {
  it("creates a Space with rooms and places, rejecting overlapping places", () => {
    const spaceId = createSpace(db, SOFIA, {
      name: "Test Flat",
      tagline: "Test tagline",
      description: "A test household with enough description.",
      postcode: "9000",
      area: "Centre",
      furnished: "furnished",
      kitchenEquipped: true,
      rules: { smokingIndoors: "no", overnightGuests: "ask", pets: "no", quietHours: "22:00–07:00", other: [] },
      routines: [],
      amenities: [],
      neighbourhood: "",
    });
    const roomId = upsertRoom(db, SOFIA, { spaceId, name: "Room 2", rentChf: 650, furnished: "furnished", amenities: [] });
    addPeriod(db, SOFIA, { roomId, startDate: "2027-02-01", endDate: "2027-07-31", kind: "sublet" });
    expect(() => addPeriod(db, SOFIA, { roomId, startDate: "2027-06-01", endDate: null, kind: "permanent" })).toThrow(/overlapping/);
  });

  it("ends a resident membership, removes them from household chat, and frees future room dates", () => {
    const marcoMs = db
      .select()
      .from(memberships)
      .where(and(eq(memberships.spaceId, "sp_rosenberg-five"), eq(memberships.userId, "u_marco")))
      .get()!;
    const leaMs = db
      .select()
      .from(memberships)
      .where(and(eq(memberships.spaceId, "sp_rosenberg-five"), eq(memberships.userId, "u_lea")))
      .get()!;
    expect(() => endMembership(db, LEA, { membershipId: leaMs.id, endDate: TODAY }, TODAY)).toThrow(/main tenant/);
    expect(listConversations(db, "u_marco").some((c) => c.id === "cv_house_rosenberg-five")).toBe(true);

    endMembership(db, LEA, { membershipId: marcoMs.id, endDate: TODAY }, TODAY);
    expect(listConversations(db, "u_marco").some((c) => c.id === "cv_house_rosenberg-five")).toBe(false);
    expect(getHostSpace(db, LEA, "sp_rosenberg-five").rooms.some((r) => r.occupancy.some((o) => o.id === marcoMs.id))).toBe(false);
  });

  it("edits agreement terms during paperwork, resetting signatures and consent when rent/dates change", () => {
    const id = request(SOFIA, GARDEN);
    acceptApplication(db, LEA, id);
    completePaperwork(id);
    expect(getPaperwork(db, LEA, id).blockers).toHaveLength(0);

    updateAgreementTerms(
      db,
      LEA,
      {
        applicationId: id,
        rentChf: 690,
        depositChf: 700,
        startDate: "2027-02-01",
        endDate: "2027-07-31",
        noticeTerms: "Updated notice terms for spring.",
        utilitiesIncluded: true,
      },
      TODAY,
    );
    const pw = getPaperwork(db, LEA, id);
    expect(pw.agreement?.rentChf).toBe(690);
    expect(pw.agreement?.subtenantSignedAt).toBeNull();
    expect(pw.agreement?.mainTenantSignedAt).toBeNull();
    expect(pw.consent?.status).toBe("not_requested");
    expect(pw.blockers.length).toBeGreaterThanOrEqual(3);
  });

  it("reopens a declined request to conversation and guards against conflicts or duplicate active requests", () => {
    const id = request(SOFIA, GARDEN);
    declineApplication(db, LEA, id, "Full right now");
    const conv = getApplication(db, SOFIA, id).conversationId;
    expect(() => sendMessage(db, SOFIA, { conversationId: conv, body: "Are you sure?" })).toThrow(/read-only/);

    reopenApplication(db, LEA, id, "Place opened again", TODAY);
    expect(getApplication(db, LEA, id).app.status).toBe("conversation");
    expect(() => sendMessage(db, SOFIA, { conversationId: conv, body: "Yes, still interested!" })).not.toThrow();

    // Declined request cannot be reopened once the room is confirmed for another applicant
    const lucaId = createApplication(db, "u_luca", { periodId: GARDEN, startDate: "2027-02-01", endDate: "2027-07-31", intro: "Luca also interested in the garden room." }, TODAY);
    declineApplication(db, LEA, lucaId);
    acceptApplication(db, LEA, id);
    completePaperwork(id);
    confirmMoveIn(db, LEA, id);
    expect(() => reopenApplication(db, LEA, lucaId, null, TODAY)).toThrow(/no longer fully available/);
  });
});

describe("profile and arrival shop", () => {
  it("validates and saves structured profiles with flexible answers", () => {
    saveProfile(db, SOFIA, {
      firstName: "Sofia",
      lastName: "Marín",
      university: "University of St.Gallen (HSG)",
      subject: "Strategy and International Management",
      studyLevel: "exchange_semester",
      studentStatus: "exchange_incoming",
      arrivalDate: "2027-02-01",
      departureDate: "2027-07-31",
      budgetMaxChf: 800,
      intro: "Updated intro",
      interests: ["Cooking"],
      languages: ["Spanish"],
      preferences: { cleanliness: { kind: "flexible" }, smoking: { kind: "value", value: 0 } },
    });
    const own = getOwnProfile(db, SOFIA);
    expect(own.budgetMaxChf).toBe(800);
    expect(own.preferences.cleanliness).toEqual({ kind: "flexible" });
    expect(own.preferences.quietHours).toBeUndefined();
    expect(() => saveProfile(db, SOFIA, { ...own, departureDate: "2027-01-01", preferences: {} } as never)).toThrow(/Departure/);
  });

  it("keeps the shop locked until move-in is confirmed, then places a demo order", () => {
    expect(shopAccess(db, SOFIA).unlocked).toBe(false);
    expect(() => setBasketItem(db, SOFIA, "pr_arrival-pack", 1)).toThrow(/unlock/);
    const id = request(SOFIA, GARDEN);
    acceptApplication(db, LEA, id);
    completePaperwork(id);
    confirmMoveIn(db, LEA, id);
    expect(shopAccess(db, SOFIA).unlocked).toBe(true);
    setBasketItem(db, SOFIA, "pr_arrival-pack", 1);
    setBasketItem(db, SOFIA, "pr_flat-kit", 1);
    expect(() => setBasketItem(db, SOFIA, "pr_flat-kit", 2)).toThrow(/One flat kit/);
    placeDemoOrder(db, SOFIA, "Leave at the door");
    const orders = listOrders(db, SOFIA);
    expect(orders).toHaveLength(1);
    expect(orders[0].totalChf).toBe(65 + 160);
    expect(orders[0].deliveryNote).toMatch(/nothing charged/);
  });

  it("verifies a student via demo university email code without leaking private email publicly", () => {
    expect(getPublicProfile(db, SOFIA).verification.status).toBe("unverified");
    expect(getPublicProfile(db, LEA).verification.status).toBe("verified");
    expect(() => startUniversityVerification(db, SOFIA, { email: "sofia@gmail.com" })).toThrow(/recognised university/);

    const started = startUniversityVerification(db, SOFIA, { email: "sofia.marin@student.unisg.ch" });
    expect(started.institution).toMatch(/St\.Gallen/);
    expect(getOwnProfile(db, SOFIA).pendingDemoCode).toBe(started.demoCode);
    expect(() => confirmUniversityVerification(db, SOFIA, { code: "000000" })).toThrow(/does not match/);

    confirmUniversityVerification(db, SOFIA, { code: started.demoCode });
    const pub = getPublicProfile(db, SOFIA) as unknown as Record<string, unknown>;
    expect(getPublicProfile(db, SOFIA).verification.status).toBe("verified");
    expect(pub.verificationEmail).toBeUndefined();
    expect(pub.pendingDemoCode).toBeUndefined();
  });

  it("computes household and flatmate history including ended memberships", () => {
    const marcoMs = db
      .select()
      .from(memberships)
      .where(and(eq(memberships.spaceId, "sp_rosenberg-five"), eq(memberships.userId, "u_marco")))
      .get()!;
    endMembership(db, LEA, { membershipId: marcoMs.id, endDate: TODAY }, TODAY);

    const hist = getPersonHistory(db, "u_marco", "2026-12-01");
    expect(hist.stays.some((s) => s.slug === "rosenberg-five" && s.phase === "past")).toBe(true);
    expect(hist.flatmates.some((f) => f.profile.id === LEA)).toBe(true);
  });
});
