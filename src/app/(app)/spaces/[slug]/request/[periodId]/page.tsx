import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requireUserId } from "@/server/auth";
import { getPlace, getSpaceDetail } from "@/server/services/spaces";
import { getOwnProfile } from "@/server/services/profiles";
import { DomainError } from "@/server/services/errors";
import { createRequestAction } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/client/action-form";
import { FitPill } from "@/components/compatibility";
import { Avatar, Badge, Card, Dl, Notice } from "@/components/ui";
import { formatDate, money, STUDENT_STATUS, STUDY_LEVEL, FURNISHED } from "@/lib/format";
import { todayIso } from "@/domain/dates";
import { ArrowLeft } from "lucide-react";

export const metadata = { title: "Request a place" };

export default async function RequestPage({ params }: { params: Promise<{ slug: string; periodId: string }> }) {
  const { slug, periodId } = await params;
  const uid = await requireUserId();
  const db = getDb();
  let place, detail;
  try {
    place = getPlace(db, periodId);
    detail = getSpaceDetail(db, uid, slug);
  } catch (e) {
    if (e instanceof DomainError) notFound();
    throw e;
  }
  if (place.space.slug !== slug || !place.place) notFound();
  if (detail.activeApplication) redirect(`/requests/${detail.activeApplication.id}`);
  const me = getOwnProfile(db, uid);
  const p = place.place;
  const free = p.free[0];
  const today = todayIso();

  // Prefill with the student's own dates, clipped into the free period.
  const lo = [free.start, today, me.arrivalDate ?? ""].reduce((a, b) => (b > a ? b : a));
  let hi = me.departureDate ?? free.end ?? "";
  if (free.end && hi && hi > free.end) hi = free.end;
  if (hi && hi < lo) hi = free.end ?? "";

  const blocked = detail.viewerRelation !== null;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href={`/spaces/${slug}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {place.space.name}
      </Link>
      <h1 className="display text-3xl font-medium sm:text-4xl">Request to join {place.space.name}</h1>
      <p className="mt-2 text-ink-2">
        For <span className="font-semibold text-ink">{p.roomName}</span> · {money(p.rentChf)} / month. Free and non-binding: it opens a conversation with {detail.host.firstName}, the main tenant.
      </p>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          {blocked ? (
            <Notice tone="warn">You can&apos;t request a place in a Space you host or live in.</Notice>
          ) : (
            <ActionForm action={createRequestAction} className="space-y-6">
              <input type="hidden" name="periodId" value={periodId} />
              <fieldset>
                <legend className="field-label">Your dates</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="startDate" className="text-xs text-ink-3">
                      Move in
                    </label>
                    <input id="startDate" name="startDate" type="date" required min={free.start < today ? today : free.start} max={free.end ?? undefined} defaultValue={lo} className="field" />
                  </div>
                  <div>
                    <label htmlFor="endDate" className="text-xs text-ink-3">
                      Move out {free.end ? "" : "(optional — leave empty for open-ended)"}
                    </label>
                    <input id="endDate" name="endDate" type="date" required={!!free.end} min={free.start} max={free.end ?? undefined} defaultValue={hi} className="field" />
                  </div>
                </div>
                <p className="hint">
                  This place is free {formatDate(free.start < today ? today : free.start)} – {free.end ? formatDate(free.end) : "open-ended"}
                  {p.minStayMonths ? ` · minimum stay ${p.minStayMonths} months` : ""}.
                </p>
              </fieldset>
              <div>
                <label htmlFor="intro" className="field-label">
                  Introduce yourself
                </label>
                <textarea id="intro" name="intro" rows={5} required minLength={20} maxLength={1000} defaultValue={me.intro} className="field resize-y" />
                <p className="hint">Prefilled from your profile. Say why this household appeals to you.</p>
              </div>
              <div>
                <label htmlFor="householdQuestion" className="field-label">
                  A question for the household <span className="font-normal text-ink-3">(optional)</span>
                </label>
                <input id="householdQuestion" name="householdQuestion" maxLength={300} placeholder="e.g. How do you split groceries?" className="field" />
              </div>
              <Notice>
                Sending a request doesn&apos;t make you a member or give access to the household&apos;s private chat. You&apos;ll talk with the main tenant first; acceptance, landlord consent and
                signatures are separate steps.
              </Notice>
              <SubmitButton variant="clay" size="lg" pendingLabel="Sending…" className="w-full sm:w-auto">
                Send request
              </SubmitButton>
            </ActionForm>
          )}
        </Card>

        <aside className="space-y-4">
          <Card>
            <p className="eyebrow mb-3">The place</p>
            <Dl
              items={[
                ["Room", p.roomName],
                ["Rent", `${money(p.rentChf)} / month`],
                ["Deposit", p.depositChf != null ? money(p.depositChf) : "Not stated"],
                ["Type", p.kind === "sublet" ? "Sublet" : "Open-ended"],
                ["Furnishing", FURNISHED[p.furnished]],
              ]}
            />
            {detail.household && (
              <div className="mt-4 flex items-center justify-between rounded-xl bg-paper px-3 py-2.5">
                <span className="text-sm font-medium">Your household fit</span>
                <FitPill result={detail.household} />
              </div>
            )}
          </Card>
          <Card>
            <p className="eyebrow mb-3">What {detail.host.firstName} will see</p>
            <div className="flex items-center gap-3">
              <Avatar id={uid} name={`${me.firstName} ${me.lastName}`} photoUrl={me.photoUrl} size={52} />
              <div className="min-w-0">
                <p className="font-semibold">{me.displayName}</p>
                <p className="text-sm text-ink-2">
                  {me.subject} · {STUDY_LEVEL[me.studyLevel]}
                </p>
                <p className="text-xs text-ink-3">{STUDENT_STATUS[me.studentStatus]}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1">
              {me.interests.slice(0, 5).map((i) => (
                <Badge key={i} tone="neutral">
                  {i}
                </Badge>
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-3">
              Plus your introduction, requested dates and household habits. Your budget and e-mail stay private.{" "}
              <Link href="/profile" className="underline underline-offset-2">
                Edit profile
              </Link>
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
