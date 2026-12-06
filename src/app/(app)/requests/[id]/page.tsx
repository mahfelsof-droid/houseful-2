import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getApplication } from "@/server/services/applications";
import { getConversation } from "@/server/services/messaging";
import { DomainError } from "@/server/services/errors";
import { acceptAction, declineAction, withdrawAction, reopenApplicationAction, startPaperworkAction, proposeViewingAction, respondViewingAction } from "@/app/actions";
import { ActionForm, ActionButton, SubmitButton } from "@/components/client/action-form";
import { HouseholdExplanation, AnswerComparison } from "@/components/compatibility";
import { StatusBadge, StatusSteps } from "@/components/status";
import { Thread } from "@/components/thread";
import { Avatar, Badge, Card, Field, Input, LinkButton, Notice, SectionTitle, Select, VerificationBadge } from "@/components/ui";
import { formatDate, formatTimestamp, money, STUDENT_STATUS, STUDY_LEVEL } from "@/lib/format";
import { STATUS_LABEL, allowedTransitions, isActive, isClosed } from "@/domain/applications";
import { ArrowLeft, Video, MapPin, FileSignature, PackageOpen } from "lucide-react";

export const metadata = { title: "Request" };

export default async function RequestDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { id } = await params;
  const { sent } = await searchParams;
  const uid = await requirePageUserId();
  const db = getDb();
  let v;
  try {
    v = getApplication(db, uid, id);
  } catch (e) {
    if (e instanceof DomainError) {
      if (e.code === "forbidden")
        return (
          <div className="mx-auto max-w-xl">
            <Notice tone="danger" title="Private request">
              Only the applicant and the main tenant can see this request.
            </Notice>
          </div>
        );
      notFound();
    }
    throw e;
  }
  const { app, role, space, room, applicant, host, household } = v;
  const conv = getConversation(db, uid, v.conversationId);
  const other = role === "host" ? applicant : host;
  const closed = isClosed(app.status);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={role === "host" ? "/host" : "/requests"} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {role === "host" ? "Host" : "Your requests"}
      </Link>

      {sent && (
        <Notice className="mb-5" title="Request sent">
          {host.firstName} can see it in their Host inbox (in-app only — no e-mail is sent). {host.isFictional && "Use the Dev persona switcher to reply as them."}
        </Notice>
      )}
      {app.groupId && (
        <Notice tone="info" className="mb-5" title="Part of a group request">
          Decisions, withdrawals, and the shared conversation are coordinated together.{" "}
          <Link href={`/requests/group/${app.groupId}`} className="font-semibold underline underline-offset-2">
            Open group request
          </Link>
        </Notice>
      )}

      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow mb-2">{role === "host" ? `Request from ${applicant.displayName}` : "Your request"}</p>
          <h1 className="display text-3xl font-medium sm:text-4xl">
            <Link href={`/spaces/${space.slug}`} className="hover:underline">
              {space.name}
            </Link>
          </h1>
          <p className="mt-1 text-ink-2">
            {room.name} · {money(room.rentChf)} / month · {formatDate(app.startDate)} – {app.endDate ? formatDate(app.endDate) : "open-ended"}
          </p>
        </div>
        <StatusBadge status={app.status} />
      </header>

      <Card className="mb-8">
        <StatusSteps status={app.status} />
        {closed && (
          <p className="mt-4 text-sm text-ink-2">
            This request was {app.status}
            {app.decisionNote ? `: “${app.decisionNote}”` : "."}
          </p>
        )}
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-8">
          <NextStep v={v} />

          <section aria-labelledby="conv-h">
            <SectionTitle id="conv-h" aside={<Link href={`/messages/${v.conversationId}`} className="text-sm font-semibold text-pine hover:underline">Open in Messages</Link>}>
              Conversation with {other.firstName}
            </SectionTitle>
            <Card>
              <Thread conv={conv} viewerId={uid} readOnly={closed ? "This request is closed, so the conversation is read-only." : null} compact />
            </Card>
          </section>

          <Viewings v={v} uid={uid} />
        </div>

        <aside className="space-y-6">
          <Card>
            <p className="eyebrow mb-3">{role === "host" ? "Applicant" : "Main tenant"}</p>
            <div className="flex items-center gap-3">
              <Avatar id={other.id} name={other.displayName} photoUrl={other.photoUrl} size={56} />
              <div className="min-w-0">
                <Link href={`/people/${other.id}`} className="font-semibold hover:underline">
                  {other.displayName}
                </Link>
                <p className="text-sm text-ink-2">
                  {other.subject} · {STUDY_LEVEL[other.studyLevel]}
                </p>
                <p className="text-xs text-ink-3">{STUDENT_STATUS[other.studentStatus]}</p>
                <div className="mt-1">
                  <VerificationBadge verification={other.verification} compact />
                </div>
              </div>
            </div>
            {role === "host" && (
              <>
                <p className="mt-4 text-sm leading-relaxed text-ink-2">&ldquo;{app.intro}&rdquo;</p>
                {app.householdQuestion && (
                  <p className="mt-3 rounded-xl bg-paper px-3 py-2 text-sm">
                    <span className="font-semibold">Question for the household:</span> {app.householdQuestion}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-1">
                  {applicant.interests.map((i) => (
                    <Badge key={i}>{i}</Badge>
                  ))}
                </div>
              </>
            )}
          </Card>

          <Card>
            <p className="eyebrow mb-3">{role === "host" ? "Fit with your household" : "Your fit with the household"}</p>
            <HouseholdExplanation result={household} viewerName={role === "host" ? applicant.firstName : "you"} />
            {role === "host" && (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-semibold text-pine">Compare habits with yours</summary>
                <div className="mt-3">
                  <AnswerComparison a={host.preferences} b={applicant.preferences} aLabel="You" bLabel={applicant.firstName} />
                </div>
              </details>
            )}
            <p className="mt-3 text-xs text-ink-3">Lifestyle habits only. No ranking by nationality, gender, religion or other personal traits — those aren&apos;t collected.</p>
          </Card>

          <Card>
            <p className="eyebrow mb-3">Timeline</p>
            <ol className="space-y-3 border-l-2 border-line pl-4">
              {v.events.map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-pine" aria-hidden />
                  <p className="text-sm font-semibold">{STATUS_LABEL[e.toStatus as keyof typeof STATUS_LABEL]}</p>
                  {e.note && <p className="text-xs text-ink-2">{e.note}</p>}
                  <p className="text-xs text-ink-3">{formatTimestamp(e.createdAt, true)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function NextStep({ v }: { v: ReturnType<typeof getApplication> }) {
  const { app, role, host, applicant } = v;
  if (app.groupId) {
    return (
      <Card>
        <SectionTitle>Group request</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">
          This room request belongs to a group request. Manage decisions, paperwork launch, or withdrawal from the group page.
        </p>
        <LinkButton href={`/requests/group/${app.groupId}`}>Open group request</LinkButton>
      </Card>
    );
  }
  const s = app.status;
  if (role === "host" && (s === "submitted" || s === "conversation")) {
    return (
      <Card>
        <SectionTitle>Your decision</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">
          Accepting reserves this place for {applicant.firstName} while you do the paperwork. It does <strong>not</strong> make them a member yet — landlord consent and both signatures come next.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <ActionForm action={acceptAction.bind(null, app.id)} className="space-y-2" successToast="Request accepted">
            <Field id="acc-note" label={`Note to ${applicant.firstName} (optional)`} labelClassName="text-xs font-semibold text-ink-2">
              <Input id="acc-note" name="note" placeholder="Welcome! Let's sort the papers." maxLength={200} />
            </Field>
            <SubmitButton className="w-full">Accept request</SubmitButton>
          </ActionForm>
          <ActionForm action={declineAction.bind(null, app.id)} className="space-y-2" successToast="Request declined">
            <Field id="dec-note" label="Reason (optional, shared)" labelClassName="text-xs font-semibold text-ink-2">
              <Input id="dec-note" name="note" placeholder="We chose someone with matching dates." maxLength={200} />
            </Field>
            <SubmitButton variant="danger" className="w-full">
              Decline
            </SubmitButton>
          </ActionForm>
        </div>
      </Card>
    );
  }
  if (s === "accepted") {
    return (
      <Card>
        <SectionTitle>Accepted — next: paperwork</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">
          {role === "host" ? `You accepted ${applicant.firstName}.` : `${host.firstName} accepted your request.`} Prepare the demo sublet agreement, request (simulated) landlord consent, add documents and sign.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionButton action={startPaperworkAction.bind(null, app.id)}>
            <FileSignature aria-hidden className="size-4" /> Start paperwork
          </ActionButton>
          {role === "applicant" && (
            <ActionButton action={withdrawAction.bind(null, app.id)} variant="ghost" confirm="Withdraw this request? The place goes back to other applicants." successToast="Request withdrawn">
              Withdraw
            </ActionButton>
          )}
        </div>
      </Card>
    );
  }
  if (s === "paperwork") {
    return (
      <Card>
        <SectionTitle>Paperwork in progress</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">Agreement details, landlord consent, documents, signatures and the move-in checklist.</p>
        <div className="flex flex-wrap gap-2">
          <LinkButton href={`/requests/${app.id}/paperwork`}>
            <FileSignature aria-hidden className="size-4" /> Open paperwork
          </LinkButton>
          {role === "applicant" && (
            <ActionButton action={withdrawAction.bind(null, app.id)} variant="ghost" confirm="Withdraw this request?">
              Withdraw
            </ActionButton>
          )}
        </div>
      </Card>
    );
  }
  if (s === "confirmed") {
    return (
      <Card className="bg-pine-50/60">
        <SectionTitle>Move-in confirmed 🎉</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">
          {role === "host" ? `${applicant.firstName} is now a member of the household from ${formatDate(app.startDate)}.` : `You're part of the household from ${formatDate(app.startDate)}. The household chat and arrival add-ons are unlocked.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <LinkButton href={`/requests/${app.id}/paperwork`} variant="secondary">
            Paperwork & checklist
          </LinkButton>
          {role === "applicant" && (
            <LinkButton href="/arrival">
              <PackageOpen aria-hidden className="size-4" /> Prepare your arrival
            </LinkButton>
          )}
        </div>
      </Card>
    );
  }
  if (role === "host" && allowedTransitions(s, role).includes("conversation") && s === "declined") {
    return (
      <Card>
        <SectionTitle>Request declined</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">
          Changed your mind or had a cancellation? You can reopen this request to continue the conversation with {applicant.firstName} if the room dates are still open.
        </p>
        <ActionForm action={reopenApplicationAction.bind(null, app.id)} className="flex flex-col gap-3 sm:flex-row sm:items-end" successToast="Request reopened">
          <Field id="reopen-note" label={`Note to ${applicant.firstName} (optional)`} labelClassName="text-xs font-semibold text-ink-2" className="flex-1">
            <Input id="reopen-note" name="note" placeholder="A room opened up again — are you still looking?" maxLength={200} />
          </Field>
          <SubmitButton variant="secondary">Reopen request</SubmitButton>
        </ActionForm>
      </Card>
    );
  }
  if (role === "applicant" && isActive(s)) {
    return (
      <Card>
        <SectionTitle>Waiting for {host.firstName}</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">Use the conversation below to introduce yourself or arrange a viewing. You&apos;ll see the decision here.</p>
        <ActionButton action={withdrawAction.bind(null, app.id)} variant="ghost" confirm="Withdraw this request?">
          Withdraw request
        </ActionButton>
      </Card>
    );
  }
  return null;
}

function Viewings({ v, uid }: { v: ReturnType<typeof getApplication>; uid: string }) {
  const canPropose = ["submitted", "conversation", "accepted"].includes(v.app.status);
  if (!canPropose && v.viewings.length === 0) return null;
  return (
    <section aria-labelledby="view-h">
      <SectionTitle id="view-h">Viewing</SectionTitle>
      <Card className="space-y-4">
        {v.viewings.length > 0 && (
          <ul className="space-y-2">
            {v.viewings.map((w) => (
              <li key={w.id} className="flex flex-col gap-2 rounded-xl bg-paper px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-sm">
                  {w.mode === "video" ? <Video aria-hidden className="size-4 text-pine" /> : <MapPin aria-hidden className="size-4 text-pine" />}
                  <span className="font-semibold">{w.mode === "video" ? "Video call" : "In person"}</span>
                  <span>
                    {formatDate(w.scheduledAt.slice(0, 10))}, {w.scheduledAt.slice(11)}
                  </span>
                  <Badge tone={w.status === "confirmed" ? "pine" : w.status === "cancelled" ? "neutral" : "butter"}>{w.status}</Badge>
                </div>
                {w.status === "proposed" && (
                  <div className="flex gap-2">
                    {w.proposedBy !== uid && (
                      <ActionButton action={respondViewingAction.bind(null, w.id, "confirmed")} size="sm">
                        Confirm
                      </ActionButton>
                    )}
                    <ActionButton action={respondViewingAction.bind(null, w.id, "cancelled")} size="sm" variant="ghost">
                      {w.proposedBy === uid ? "Cancel" : "Decline"}
                    </ActionButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {canPropose && (
          <ActionForm action={proposeViewingAction.bind(null, v.app.id)} className="grid gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-end" resetOnSuccess successToast="Viewing proposed">
            <Field id="mode" label="Type" labelClassName="text-xs font-semibold text-ink-2">
              <Select id="mode" name="mode">
                <option value="video">Video call</option>
                <option value="in_person">In person</option>
              </Select>
            </Field>
            <Field id="scheduledAt" label="Date & time (St.Gallen)" labelClassName="text-xs font-semibold text-ink-2">
              <Input id="scheduledAt" name="scheduledAt" type="datetime-local" required />
            </Field>
            <SubmitButton variant="secondary">Propose viewing</SubmitButton>
          </ActionForm>
        )}
      </Card>
    </section>
  );
}
