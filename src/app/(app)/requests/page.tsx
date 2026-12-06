import Link from "next/link";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { listMyApplications, listHostApplications } from "@/server/services/applications";
import { Badge, EmptyState, LinkButton, PageHeader, Notice } from "@/components/ui";
import { StatusBadge, StatusSteps } from "@/components/status";
import { formatDate, money } from "@/lib/format";
import { Inbox, ArrowRight } from "lucide-react";

export const metadata = { title: "Requests" };

export default async function RequestsPage() {
  const uid = await requirePageUserId();
  const db = getDb();
  const mine = listMyApplications(db, uid);
  const incoming = listHostApplications(db, uid);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Join requests" title="Your requests">
        Each request is for one specific place and date range.
      </PageHeader>
      {incoming.length > 0 && (
        <Notice className="mb-6">
          You also have {incoming.length} request{incoming.length === 1 ? "" : "s"} to Spaces you host.{" "}
          <Link href="/host" className="font-semibold underline underline-offset-2">
            Review in Host
          </Link>
        </Notice>
      )}
      {mine.length === 0 ? (
        <EmptyState icon={<Inbox className="size-8" />} title="No requests yet" action={<LinkButton href="/">Discover Spaces</LinkButton>}>
          Find a household you like and tap an open place to request it.
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {mine.map((a) => (
            <li key={a.id}>
              <Link href={a.groupId ? `/requests/group/${a.groupId}` : `/requests/${a.id}`} className="group flex flex-col gap-4 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)] ring-1 ring-line/70 transition-shadow hover:shadow-[var(--shadow-lift)] sm:flex-row sm:items-center sm:p-5">
                {a.spacePhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.spacePhoto} alt="" className="aspect-[3/2] w-full rounded-xl object-cover sm:w-36" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="display text-xl font-medium group-hover:underline">{a.spaceName}</p>
                    {a.groupId && <Badge tone="clay">Group ({a.groupSize})</Badge>}
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="text-sm text-ink-2">
                    {a.roomName} · {money(a.rentChf)} · {formatDate(a.startDate)} – {a.endDate ? formatDate(a.endDate) : "open-ended"}
                  </p>
                  <div className="mt-4 max-w-md">
                    <StatusSteps status={a.status} />
                  </div>
                </div>
                <ArrowRight aria-hidden className="hidden size-5 text-ink-3 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
