import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getGroupApplication } from "@/server/services/group-applications";
import { getConversation } from "@/server/services/messaging";
import { DomainError } from "@/server/services/errors";
import {
  acceptGroupAction,
  confirmGroupMoveInAction,
  declineGroupAction,
  reopenGroupAction,
  startGroupPaperworkAction,
  withdrawGroupAction,
} from "@/app/actions";
import { ActionButton, ActionForm, SubmitButton } from "@/components/client/action-form";
import { FitPill } from "@/components/compatibility";
import { StatusBadge, StatusSteps } from "@/components/status";
import { Thread } from "@/components/thread";
import { Avatar, Badge, Card, Field, Input, LinkButton, Notice, SectionTitle, VerificationBadge } from "@/components/ui";
import { STATUS_LABEL, allowedTransitions, isActive, isClosed } from "@/domain/applications";
import { formatDate, formatTimestamp, money } from "@/lib/format";
import { ArrowLeft, FileSignature, PackageOpen, Users } from "lucide-react";

export const metadata = { title: "Group request" };

export default async function GroupRequestDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { id } = await params;
  const { sent } = await searchParams;
  const uid = await requirePageUserId();
  const db = getDb();

  let v;
  try {
    v = getGroupApplication(db, uid, id);
  } catch (e) {
    if (e instanceof DomainError) {
      if (e.code === "forbidden") {
        return (
          <div className="mx-auto max-w-xl">
            <Notice tone="danger" title="Private group request">
              Only the group applicants and the main tenant can see this request.
            </Notice>
          </div>
        );
      }
      notFound();
    }
    throw e;
  }

  const { group, role, space, host, members, groupFit } = v;
  const conv = getConversation(db, uid, v.conversationId);
  const closed = isClosed(group.status);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={role === "host" ? "/host" : "/requests"} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {role === "host" ? "Host" : "Your requests"}
      </Link>

      {sent && (
        <Notice className="mb-5" title="Group request sent">
          {host.firstName} can review all {members.length} places together in their Host inbox.
        </Notice>
      )}

      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow mb-2 flex items-center gap-1.5">
            <Users aria-hidden className="size-3.5" /> Group request · {members.length} places
          </p>
          <h1 className="display text-3xl font-medium sm:text-4xl">
            <Link href={`/spaces/${space.slug}`} className="hover:underline">
              {space.name}
            </Link>
          </h1>
          <p className="mt-1 text-ink-2">
            {members.map((m) => `${m.applicant.firstName} (${m.room.name})`).join(" · ")}
          </p>
        </div>
        <StatusBadge status={group.status} />
      </header>

      <Card className="mb-8">
        <StatusSteps status={group.status} />
        {closed && (
          <p className="mt-4 text-sm text-ink-2">
            This group request was {group.status}
            {group.decisionNote ? `: “${group.decisionNote}”` : "."}
          </p>
        )}
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-8">
          <GroupNextStep v={v} />

          <section aria-labelledby="members-h">
            <SectionTitle id="members-h">Members & rooms</SectionTitle>
            <ul className="space-y-3">
              {members.map((m) => (
                <li key={m.app.id}>
                  <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <Avatar id={m.applicant.id} name={m.applicant.displayName} photoUrl={m.applicant.photoUrl} size={48} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/people/${m.applicant.id}`} className="font-semibold hover:underline">
                            {m.applicant.displayName}
                          </Link>
                          {m.applicant.id === group.leadApplicantId && <Badge tone="clay">Lead</Badge>}
                          <VerificationBadge verification={m.applicant.verification} compact />
                        </div>
                        <p className="text-sm text-ink-2">
                          {m.room.name} · {money(m.room.rentChf)} / month · {formatDate(m.app.startDate)} – {m.app.endDate ? formatDate(m.app.endDate) : "open-ended"}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <FitPill result={m.household} />
                      {(group.status === "paperwork" || group.status === "confirmed") && (role === "host" || m.applicant.id === uid) && (
                        <LinkButton href={`/requests/${m.app.id}/paperwork`} size="sm" variant="secondary">
                          <FileSignature aria-hidden className="size-4" /> Paperwork
                        </LinkButton>
                      )}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="conv-h">
            <SectionTitle
              id="conv-h"
              aside={
                <Link href={`/messages/${v.conversationId}`} className="text-sm font-semibold text-pine hover:underline">
                  Open in Messages
                </Link>
              }
            >
              Group conversation
            </SectionTitle>
            <Card>
              <Thread conv={conv} viewerId={uid} readOnly={closed ? "This group request is closed, so the conversation is read-only." : null} compact />
            </Card>
          </section>
        </div>

        <aside className="space-y-6">
          <Card>
            <p className="eyebrow mb-3">Group household fit</p>
            {groupFit.kind === "score" ? (
              <div className="space-y-2">
                <p className="display text-3xl font-medium text-pine tabular-nums">{groupFit.score}% average fit</p>
                <p className="text-sm text-ink-2">
                  Lowest individual fit: {groupFit.lowestMember.name} ({groupFit.lowestMember.score}%)
                </p>
              </div>
            ) : (
              <p className="text-sm text-ink-2">Not enough answered habits across the group and household for an aggregate score yet.</p>
            )}
            <p className="mt-4 text-sm leading-relaxed text-ink-2">&ldquo;{group.intro}&rdquo;</p>
            {group.householdQuestion && (
              <p className="mt-3 rounded-xl bg-paper px-3 py-2 text-sm">
                <span className="font-semibold">Question for the household:</span> {group.householdQuestion}
              </p>
            )}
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

function GroupNextStep({ v }: { v: ReturnType<typeof getGroupApplication> }) {
  const { group, role, members, host } = v;
  const s = group.status;
  if (role === "host" && (s === "submitted" || s === "conversation")) {
    return (
      <Card>
        <SectionTitle>Your decision (group)</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">
          Accepting holds all {members.length} rooms together while each member completes paperwork.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <ActionForm action={acceptGroupAction.bind(null, group.id)} className="space-y-2" successToast="Group request accepted">
            <Field id="g-acc-note" label="Note to the group (optional)" labelClassName="text-xs font-semibold text-ink-2">
              <Input id="g-acc-note" name="note" placeholder="Welcome! Let's start paperwork." maxLength={200} />
            </Field>
            <SubmitButton className="w-full">Accept group ({members.length} rooms)</SubmitButton>
          </ActionForm>
          <ActionForm action={declineGroupAction.bind(null, group.id)} className="space-y-2" successToast="Group request declined">
            <Field id="g-dec-note" label="Reason (optional, shared)" labelClassName="text-xs font-semibold text-ink-2">
              <Input id="g-dec-note" name="note" placeholder="One of the rooms is no longer free." maxLength={200} />
            </Field>
            <SubmitButton variant="danger" className="w-full">
              Decline group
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
          Prepare demo sublet agreements for all {members.length} members, then each person completes their paperwork.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionButton action={startGroupPaperworkAction.bind(null, group.id)} successToast="Paperwork started for all members">
            <FileSignature aria-hidden className="size-4" /> Start group paperwork
          </ActionButton>
          {role === "applicant" && (
            <ActionButton action={withdrawGroupAction.bind(null, group.id)} variant="ghost" confirm="Withdraw the entire group request for all members?" successToast="Group request withdrawn">
              Withdraw group request
            </ActionButton>
          )}
        </div>
      </Card>
    );
  }
  if (s === "paperwork") {
    return (
      <Card>
        <SectionTitle>Group paperwork in progress</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">
          Each member completes consent, documents, and signatures on their room&apos;s paperwork page below. When every room is ready, the main tenant confirms all memberships together.
        </p>
        <div className="flex flex-wrap gap-2">
          {role === "host" && (
            <ActionButton action={confirmGroupMoveInAction.bind(null, group.id)} size="lg" successToast="All group memberships confirmed!">
              Confirm all group memberships
            </ActionButton>
          )}
          {role === "applicant" && (
            <ActionButton action={withdrawGroupAction.bind(null, group.id)} variant="ghost" confirm="Withdraw the entire group request for all members?">
              Withdraw group request
            </ActionButton>
          )}
        </div>
      </Card>
    );
  }
  if (s === "confirmed") {
    return (
      <Card className="bg-pine-50/60">
        <SectionTitle>Group move-in confirmed</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">All {members.length} members now have active memberships and access to the household chat.</p>
        {role === "applicant" && (
          <LinkButton href="/arrival">
            <PackageOpen aria-hidden className="size-4" /> Prepare your arrival
          </LinkButton>
        )}
      </Card>
    );
  }
  if (role === "host" && allowedTransitions(s, role).includes("conversation") && s === "declined") {
    return (
      <Card>
        <SectionTitle>Group request declined</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">Reopen this group request if all {members.length} places are available again.</p>
        <ActionForm action={reopenGroupAction.bind(null, group.id)} className="flex flex-col gap-3 sm:flex-row sm:items-end" successToast="Group request reopened">
          <Field id="g-reopen-note" label="Note to the group (optional)" labelClassName="text-xs font-semibold text-ink-2" className="flex-1">
            <Input id="g-reopen-note" name="note" maxLength={200} placeholder="Both rooms are available again." />
          </Field>
          <SubmitButton variant="secondary">Reopen group request</SubmitButton>
        </ActionForm>
      </Card>
    );
  }
  if (role === "applicant" && isActive(s)) {
    return (
      <Card>
        <SectionTitle>Waiting for {host.firstName}</SectionTitle>
        <p className="mb-4 text-sm text-ink-2">Use the group conversation below to coordinate with the household. Withdrawing closes the request for all members.</p>
        <ActionButton action={withdrawGroupAction.bind(null, group.id)} variant="ghost" confirm="Withdraw the entire group request for all members?">
          Withdraw group request
        </ActionButton>
      </Card>
    );
  }
  return null;
}
