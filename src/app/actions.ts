"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/server/db/client";
import { AuthError, requireUserId, setSessionUser, clearSession } from "@/server/auth";
import { DomainError } from "@/server/services/errors";
import { TransitionError } from "@/domain/applications";
import { createDemoStudent, saveProfile, startUniversityVerification, confirmUniversityVerification } from "@/server/services/profiles";
import { toggleSaved } from "@/server/services/spaces";
import * as apps from "@/server/services/applications";
import * as groupApps from "@/server/services/group-applications";
import { sendMessage } from "@/server/services/messaging";
import * as host from "@/server/services/host";
import * as shop from "@/server/services/shop";
import { seed, wipe } from "@/server/seed/seed";
import type { ProfileInput } from "@/server/validation";
import { eq } from "drizzle-orm";
import { users } from "@/server/db/schema";

export type ActionState = { ok?: boolean; error?: string; message?: string; at?: number };

async function run(fn: (uid: string) => void | string, revalidate: string[] = ["/", "/requests", "/messages", "/host"]): Promise<ActionState> {
  try {
    const uid = await requireUserId();
    fn(uid);
  } catch (e) {
    if (e instanceof DomainError || e instanceof AuthError || e instanceof TransitionError) return { error: e.message, at: Date.now() };
    throw e;
  }
  for (const p of revalidate) revalidatePath(p, "layout");
  return { ok: true, at: Date.now() };
}

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const optStr = (fd: FormData, k: string) => str(fd, k).trim() || null;

// ── Demo entry & dev persona switching (NOT authentication) ──────────────

export async function enterAs(userId: string, to: string = "/") {
  const exists = getDb().select({ id: users.id }).from(users).where(eq(users.id, userId)).get();
  if (!exists) throw new Error("Unknown demo persona");
  await setSessionUser(userId);
  revalidatePath("/", "layout");
  redirect(to);
}

export async function switchPersona(formData: FormData) {
  const id = str(formData, "userId");
  const back = str(formData, "back") || "/";
  await enterAs(id, back.startsWith("/") && !back.startsWith("//") ? back : "/");
}

export async function startFresh() {
  const id = createDemoStudent(getDb());
  await setSessionUser(id);
  redirect("/onboarding");
}

export async function leaveDemo() {
  await clearSession();
  redirect("/welcome");
}

export async function resetDemoData() {
  if (process.env.HOUSEFUL_ALLOW_RESET === "0") throw new Error("Reset disabled");
  const db = getDb();
  wipe(db);
  seed(db);
  await clearSession();
  revalidatePath("/", "layout");
  redirect("/welcome?reset=1");
}

// ── Profile ───────────────────────────────────────────────────────────────

export async function saveProfileAction(input: ProfileInput, next: string | null): Promise<ActionState> {
  const r = await run((uid) => saveProfile(getDb(), uid, input));
  if (r.ok && next) redirect(next);
  return r.ok ? { ...r, message: "Profile saved." } : r;
}

export async function startVerificationAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let msg = "Verification code ready (demo).";
  const r = await run((uid) => {
    const res = startUniversityVerification(getDb(), uid, { email: str(fd, "email") });
    msg = `Demo code ready for ${res.institution} — enter ${res.demoCode} below.`;
  }, ["/profile", "/people"]);
  return r.ok ? { ...r, message: msg } : r;
}

export async function confirmVerificationAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const r = await run((uid) => confirmUniversityVerification(getDb(), uid, { code: str(fd, "code") }), ["/profile", "/people", "/requests", "/host"]);
  return r.ok ? { ...r, message: "University verified (demo)." } : r;
}

// ── Discovery ─────────────────────────────────────────────────────────────

export async function toggleSaveAction(spaceId: string): Promise<ActionState> {
  let saved = false;
  const r = await run((uid) => {
    saved = toggleSaved(getDb(), uid, spaceId);
  });
  return r.ok ? { ...r, message: saved ? "saved" : "unsaved" } : r;
}

// ── Requests ──────────────────────────────────────────────────────────────

export async function createRequestAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id = "";
  const r = await run((uid) => {
    id = apps.createApplication(getDb(), uid, {
      periodId: str(fd, "periodId"),
      startDate: str(fd, "startDate"),
      endDate: optStr(fd, "endDate"),
      intro: str(fd, "intro"),
      householdQuestion: optStr(fd, "householdQuestion"),
    });
  });
  if (r.ok) redirect(`/requests/${id}?sent=1`);
  return r;
}

export async function acceptAction(appId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => apps.acceptApplication(getDb(), uid, appId, optStr(fd, "note")));
}
export async function declineAction(appId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => apps.declineApplication(getDb(), uid, appId, optStr(fd, "note")));
}
export async function withdrawAction(appId: string) {
  return run((uid) => apps.withdrawApplication(getDb(), uid, appId));
}
export async function reopenApplicationAction(appId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => apps.reopenApplication(getDb(), uid, appId, optStr(fd, "note")));
}
export async function startPaperworkAction(appId: string) {
  const r = await run((uid) => apps.startPaperwork(getDb(), uid, appId));
  if (r.ok) redirect(`/requests/${appId}/paperwork`);
  return r;
}
export async function proposeViewingAction(appId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => apps.proposeViewing(getDb(), uid, { applicationId: appId, mode: str(fd, "mode"), scheduledAt: str(fd, "scheduledAt") }));
}
export async function respondViewingAction(viewingId: string, response: "confirmed" | "cancelled") {
  return run((uid) => apps.respondViewing(getDb(), uid, viewingId, response));
}

// ── Group Requests ────────────────────────────────────────────────────────

export async function createGroupRequestAction(input: unknown): Promise<ActionState> {
  let id = "";
  const r = await run((uid) => {
    id = groupApps.createGroupApplication(getDb(), uid, input);
  });
  if (r.ok) redirect(`/requests/group/${id}?sent=1`);
  return r;
}

export async function acceptGroupAction(groupId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => groupApps.acceptGroupApplication(getDb(), uid, groupId, optStr(fd, "note")));
}

export async function declineGroupAction(groupId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => groupApps.declineGroupApplication(getDb(), uid, groupId, optStr(fd, "note")));
}

export async function reopenGroupAction(groupId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => groupApps.reopenGroupApplication(getDb(), uid, groupId, optStr(fd, "note")));
}

export async function withdrawGroupAction(groupId: string) {
  return run((uid) => groupApps.withdrawGroupApplication(getDb(), uid, groupId));
}

export async function startGroupPaperworkAction(groupId: string) {
  return run((uid) => groupApps.startGroupPaperwork(getDb(), uid, groupId));
}

export async function confirmGroupMoveInAction(groupId: string) {
  return run((uid) => groupApps.confirmGroupMoveIn(getDb(), uid, groupId), ["/", "/requests", "/host", "/messages"]);
}

// ── Paperwork (simulated) ─────────────────────────────────────────────────

export async function requestConsentAction(appId: string) {
  return run((uid) => apps.requestLandlordConsent(getDb(), uid, appId));
}
export async function simulateConsentAction(appId: string, outcome: "granted" | "refused") {
  return run((uid) => apps.simulateLandlordResponse(getDb(), uid, appId, outcome));
}
export async function attachDocAction(docId: string) {
  return run((uid) => apps.attachSampleDocument(getDb(), uid, docId));
}
export async function signAction(appId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => apps.signAgreement(getDb(), uid, { applicationId: appId, typedName: str(fd, "typedName") }));
}
export async function confirmMoveInAction(appId: string) {
  return run((uid) => apps.confirmMoveIn(getDb(), uid, appId), ["/"]);
}
export async function toggleTaskAction(taskId: string) {
  return run((uid) => apps.toggleMoveInTask(getDb(), uid, taskId));
}
export async function updateAgreementTermsAction(appId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const r = await run((uid) =>
    apps.updateAgreementTerms(getDb(), uid, {
      applicationId: appId,
      rentChf: str(fd, "rentChf"),
      depositChf: str(fd, "depositChf"),
      startDate: str(fd, "startDate"),
      endDate: optStr(fd, "endDate"),
      noticeTerms: str(fd, "noticeTerms"),
      utilitiesIncluded: fd.get("utilitiesIncluded") === "on",
    }),
  );
  return r.ok ? { ...r, message: "Agreement terms updated." } : r;
}

// ── Messaging ─────────────────────────────────────────────────────────────

export async function sendMessageAction(conversationId: string, _prev: ActionState, fd: FormData) {
  return run((uid) => {
    sendMessage(getDb(), uid, { conversationId, body: str(fd, "body") });
  });
}

// ── Host ──────────────────────────────────────────────────────────────────

export async function saveSpaceAction(spaceId: string | null, input: unknown): Promise<ActionState> {
  let id = spaceId ?? "";
  const r = await run((uid) => {
    if (spaceId) host.updateSpace(getDb(), uid, spaceId, input);
    else id = host.createSpace(getDb(), uid, input);
  });
  if (r.ok && !spaceId) redirect(`/host/spaces/${id}?created=1`);
  return r.ok ? { ...r, message: "Saved." } : r;
}

export async function saveRoomAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const r = await run((uid) => {
    host.upsertRoom(getDb(), uid, {
      roomId: optStr(fd, "roomId"),
      spaceId: str(fd, "spaceId"),
      name: str(fd, "name"),
      sizeM2: optStr(fd, "sizeM2"),
      rentChf: str(fd, "rentChf"),
      depositChf: optStr(fd, "depositChf"),
      furnished: str(fd, "furnished"),
      amenities: str(fd, "amenities").split(",").map((s) => s.trim()).filter(Boolean),
      description: str(fd, "description"),
    });
  });
  return r.ok ? { ...r, message: "Room saved." } : r;
}

export async function addPeriodAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const r = await run((uid) => {
    host.addPeriod(getDb(), uid, {
      roomId: str(fd, "roomId"),
      startDate: str(fd, "startDate"),
      endDate: optStr(fd, "endDate"),
      minStayMonths: optStr(fd, "minStayMonths"),
      kind: str(fd, "kind"),
    });
  });
  return r.ok ? { ...r, message: "Place opened." } : r;
}

export async function closePeriodAction(periodId: string) {
  return run((uid) => host.closePeriod(getDb(), uid, periodId));
}

export async function endMembershipAction(membershipId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const r = await run(
    (uid) => host.endMembership(getDb(), uid, { membershipId, endDate: optStr(fd, "endDate") }),
    ["/", "/host", "/messages", "/people"],
  );
  return r.ok ? { ...r, message: "Membership ended." } : r;
}

// ── Arrival shop (demo) ───────────────────────────────────────────────────

export async function setBasketItemAction(productId: string, quantity: number) {
  return run((uid) => shop.setBasketItem(getDb(), uid, productId, quantity), ["/arrival"]);
}

export async function placeOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const r = await run((uid) => {
    shop.placeDemoOrder(getDb(), uid, optStr(fd, "deliveryNote"));
  }, ["/arrival"]);
  if (r.ok) redirect("/arrival?ordered=1");
  return r;
}

// ── Reviews ───────────────────────────────────────────────────────────────

export async function personReviewAction(subjectUserId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const { upsertPersonReview } = await import("@/server/services/reviews");
  return run((uid) => {
    upsertPersonReview(getDb(), uid, { subjectUserId, rating: str(fd, "rating"), body: str(fd, "body"), tags: fd.getAll("tags").map(String) });
  }, ["/people", "/spaces"]);
}

export async function spaceReviewAction(spaceId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const { upsertSpaceReview } = await import("@/server/services/reviews");
  return run((uid) => {
    upsertSpaceReview(getDb(), uid, {
      spaceId,
      rating: str(fd, "rating"),
      body: str(fd, "body"),
      aspects: { household: str(fd, "household"), condition: str(fd, "condition"), value: str(fd, "value") },
    });
  }, ["/spaces", "/"]);
}
