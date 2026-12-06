import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type DB } from "@/server/db/client";
import { seed } from "@/server/seed/seed";
import {
  acceptGroupApplication,
  confirmGroupMoveIn,
  createGroupApplication,
  declineGroupApplication,
  getGroupApplication,
  listEligibleCoApplicants,
  reopenGroupApplication,
  startGroupPaperwork,
  withdrawGroupApplication,
} from "@/server/services/group-applications";
import {
  acceptApplication,
  attachSampleDocument,
  createApplication,
  getPaperwork,
  requestLandlordConsent,
  signAgreement,
  simulateLandlordResponse,
} from "@/server/services/applications";
import { getConversation, listConversations, sendMessage } from "@/server/services/messaging";
import { getSpaceDetail } from "@/server/services/spaces";

const TODAY = "2026-11-22";
const SOFIA = "u_sofia";
const LEA = "u_lea";
const CORNER = "pl_rosenberg-five_4_1"; // open-ended from 1 Feb 2027
const GARDEN = "pl_rosenberg-five_5_1"; // 1 Feb – 31 Jul 2027

let db: DB;
beforeEach(() => {
  db = openDb(":memory:").db;
  seed(db);
});

describe("group applications", () => {
  it("lists eligible co-applicants and validates distinct rooms and no active duplicates", () => {
    const eligible = listEligibleCoApplicants(db, SOFIA, "sp_rosenberg-five");
    expect(eligible.length).toBeGreaterThan(2);
    expect(eligible.some((u) => u.id === LEA)).toBe(false);
    expect(eligible.some((u) => u.id === "u_jonas")).toBe(false); // Jonas already has an active request

    const friend = eligible[0];
    expect(() =>
      createGroupApplication(
        db,
        SOFIA,
        {
          spaceId: "sp_rosenberg-five",
          members: [
            { userId: SOFIA, periodId: GARDEN, startDate: "2027-02-01", endDate: "2027-07-31" },
            { userId: friend.id, periodId: GARDEN, startDate: "2027-02-01", endDate: "2027-07-31" },
          ],
          intro: "We are two friends applying together for two rooms.",
        },
        TODAY,
      ),
    ).toThrow(/different place/);

    expect(() =>
      createGroupApplication(
        db,
        SOFIA,
        {
          spaceId: "sp_rosenberg-five",
          members: [
            { userId: SOFIA, periodId: GARDEN, startDate: "2027-02-01", endDate: "2027-07-31" },
            { userId: "u_jonas", periodId: CORNER, startDate: "2027-02-01", endDate: null },
          ],
          intro: "Trying to include someone with an active request already.",
        },
        TODAY,
      ),
    ).toThrow(/active request/);
  });

  it("moves group and all child apps to conversation when host replies, and closes all-or-nothing on withdraw", () => {
    const friend = listEligibleCoApplicants(db, SOFIA, "sp_rosenberg-five")[0];
    const groupId = createGroupApplication(
      db,
      SOFIA,
      {
        spaceId: "sp_rosenberg-five",
        members: [
          { userId: SOFIA, periodId: GARDEN, startDate: "2027-02-01", endDate: "2027-07-31" },
          { userId: friend.id, periodId: CORNER, startDate: "2027-02-01", endDate: "2027-07-31" },
        ],
        intro: "We are two exchange students looking to move into Rosenberg Five together.",
      },
      TODAY,
    );

    const view = getGroupApplication(db, SOFIA, groupId);
    expect(view.group.status).toBe("submitted");
    expect(view.members).toHaveLength(2);
    expect(getSpaceDetail(db, SOFIA, "rosenberg-five").activeApplication?.groupId).toBe(groupId);

    // Host reply moves group + both child apps to conversation
    sendMessage(db, LEA, { conversationId: view.conversationId, body: "Hi both! Happy to chat this week." });
    const afterReply = getGroupApplication(db, LEA, groupId);
    expect(afterReply.group.status).toBe("conversation");
    expect(afterReply.members.every((m) => m.app.status === "conversation")).toBe(true);

    // Co-applicant withdraws -> entire group closes atomically
    withdrawGroupApplication(db, friend.id, groupId);
    const withdrawn = getGroupApplication(db, SOFIA, groupId);
    expect(withdrawn.group.status).toBe("withdrawn");
    expect(withdrawn.members.every((m) => m.app.status === "withdrawn")).toBe(true);
    expect(() => sendMessage(db, SOFIA, { conversationId: view.conversationId, body: "One last message?" })).toThrow(/read-only/);
  });

  it("rolls back accept atomically if any room in the group conflicts", () => {
    const friend = listEligibleCoApplicants(db, SOFIA, "sp_rosenberg-five")[0];
    const groupId = createGroupApplication(
      db,
      SOFIA,
      {
        spaceId: "sp_rosenberg-five",
        members: [
          { userId: SOFIA, periodId: GARDEN, startDate: "2027-02-01", endDate: "2027-07-31" },
          { userId: friend.id, periodId: CORNER, startDate: "2027-02-01", endDate: "2027-07-31" },
        ],
        intro: "Applying together for Garden and Corner rooms for spring.",
      },
      TODAY,
    );

    // Another applicant holds CORNER already
    const solo = createApplication(
      db,
      "u_luca",
      { periodId: CORNER, startDate: "2027-02-01", endDate: "2027-07-31", intro: "Applying solo for Corner room." },
      TODAY,
    );
    acceptApplication(db, LEA, solo);

    expect(() => acceptGroupApplication(db, LEA, groupId)).toThrow(/already has an accepted request/);
    const after = getGroupApplication(db, LEA, groupId);
    expect(after.group.status).toBe("submitted");
    expect(after.members.every((m) => m.app.status === "submitted")).toBe(true);
  });

  it("supports decline -> reopen and completes full group paperwork and atomic move-in confirmation", () => {
    const friend = listEligibleCoApplicants(db, SOFIA, "sp_rosenberg-five").find((u) => u.id === "u_elena") ?? listEligibleCoApplicants(db, SOFIA, "sp_rosenberg-five")[0];
    const groupId = createGroupApplication(
      db,
      SOFIA,
      {
        spaceId: "sp_rosenberg-five",
        members: [
          { userId: SOFIA, periodId: GARDEN, startDate: "2027-02-01", endDate: "2027-07-31" },
          { userId: friend.id, periodId: CORNER, startDate: "2027-02-01", endDate: "2027-07-31" },
        ],
        intro: "Two tidy students looking to join Rosenberg Five for spring semester.",
      },
      TODAY,
    );

    declineGroupApplication(db, LEA, groupId, "Waitlist");
    expect(getGroupApplication(db, LEA, groupId).group.status).toBe("declined");
    reopenGroupApplication(db, LEA, groupId, "Both rooms are open again", TODAY);
    expect(getGroupApplication(db, LEA, groupId).group.status).toBe("conversation");

    acceptGroupApplication(db, LEA, groupId);
    startGroupPaperwork(db, LEA, groupId);

    const pwView = getGroupApplication(db, LEA, groupId);
    expect(pwView.group.status).toBe("paperwork");

    // Complete paperwork for Sofia only first -> confirmGroupMoveIn must still block
    const sofiaApp = pwView.members.find((m) => m.applicant.id === SOFIA)!.app;
    const friendApp = pwView.members.find((m) => m.applicant.id === friend.id)!.app;

    const completeOne = (appId: string, applicantId: string, fullName: string) => {
      requestLandlordConsent(db, LEA, appId);
      simulateLandlordResponse(db, LEA, appId, "granted");
      const pw = getPaperwork(db, LEA, appId);
      for (const d of pw.documents) attachSampleDocument(db, d.owner === "subtenant" ? applicantId : LEA, d.id);
      signAgreement(db, applicantId, { applicationId: appId, typedName: fullName });
      signAgreement(db, LEA, { applicationId: appId, typedName: "Lea Meier" });
    };

    completeOne(sofiaApp.id, SOFIA, "Sofia Marín");
    expect(() => confirmGroupMoveIn(db, LEA, groupId)).toThrow(/consent|signed|missing/i);

    const friendPw = getPaperwork(db, LEA, friendApp.id);
    completeOne(friendApp.id, friend.id, friendPw.names!.subtenant);

    confirmGroupMoveIn(db, LEA, groupId);
    const confirmed = getGroupApplication(db, SOFIA, groupId);
    expect(confirmed.group.status).toBe("confirmed");
    expect(confirmed.members.every((m) => m.app.status === "confirmed")).toBe(true);
    expect(listConversations(db, SOFIA).some((c) => c.id === "cv_house_rosenberg-five")).toBe(true);
    expect(listConversations(db, friend.id).some((c) => c.id === "cv_house_rosenberg-five")).toBe(true);
    expect(() => getConversation(db, friend.id, "cv_house_rosenberg-five")).not.toThrow();
  });
});
