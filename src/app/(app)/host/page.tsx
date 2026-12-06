import Link from "next/link";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { listHostApplications, type ApplicationSummary } from "@/server/services/applications";
import { listHostedSpaces } from "@/server/services/host";
import { Avatar, Badge, Card, EmptyState, LinkButton, PageHeader, SectionTitle } from "@/components/ui";
import { FitPill } from "@/components/compatibility";
import { StatusBadge } from "@/components/status";
import { formatDate, formatTimestamp, cx } from "@/lib/format";
import { Plus, Building2, Inbox, ArrowRight } from "lucide-react";

export const metadata = { title: "Host" };

const GROUPS: { key: string; title: string; statuses: string[] }[] = [
  { key: "decide", title: "Needs your decision", statuses: ["submitted", "conversation"] },
  { key: "progress", title: "Accepted — paperwork", statuses: ["accepted", "paperwork"] },
  { key: "closed", title: "Closed", statuses: ["confirmed", "declined", "withdrawn"] },
];

export default async function HostPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { sort } = await searchParams;
  const uid = await requirePageUserId();
  const db = getDb();
  const order = sort === "recent" ? "recent" : "fit";
  const rawApps = listHostApplications(db, uid, order);
  const seenGroups = new Set<string>();
  const apps = rawApps.filter((a) => {
    if (!a.groupId) return true;
    if (seenGroups.has(a.groupId)) return false;
    seenGroups.add(a.groupId);
    return true;
  });
  const spaces = listHostedSpaces(db, uid);

  return (
    <div>
      <PageHeader
        eyebrow="Main tenant"
        title="Host"
        actions={
          <LinkButton href="/host/spaces/new" variant="secondary">
            <Plus aria-hidden className="size-4" /> New Space
          </LinkButton>
        }
      >
        Review requests, fill open places and track paperwork. Listing is free.
      </PageHeader>

      {spaces.length === 0 ? (
        <EmptyState icon={<Building2 className="size-8" />} title="You don't host a Space yet" action={<LinkButton href="/host/spaces/new">Create a Space</LinkButton>}>
          List your flat once with rooms, rent, dates and house rules — then let it fill one place at a time.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-labelledby="req-h" className="min-w-0">
            <SectionTitle
              id="req-h"
              aside={
                <nav aria-label="Sort requests" className="flex rounded-full bg-paper-2 p-1 text-xs font-semibold">
                  {[
                    ["fit", "Household fit"],
                    ["recent", "Most recent"],
                  ].map(([k, l]) => (
                    <Link key={k} href={`/host?sort=${k}`} aria-current={order === k ? "true" : undefined} className={cx("rounded-full px-3 py-1.5", order === k ? "bg-card text-ink shadow-sm" : "text-ink-3 hover:text-ink")}>
                      {l}
                    </Link>
                  ))}
                </nav>
              }
            >
              Requests
            </SectionTitle>
            <p className="mb-5 -mt-2 text-xs text-ink-3">Sorted by lifestyle fit with your current household (or by date). No personal traits are used.</p>
            {apps.length === 0 ? (
              <EmptyState icon={<Inbox className="size-8" />} title="No requests yet">
                When students request one of your open places, they&apos;ll appear here.
              </EmptyState>
            ) : (
              <div className="space-y-8">
                {GROUPS.map((g) => {
                  const list = apps.filter((a) => g.statuses.includes(a.status));
                  if (!list.length) return null;
                  return (
                    <div key={g.key}>
                      <h3 className="mb-3 text-sm font-semibold text-ink-2">
                        {g.title} <span className="text-ink-3">({list.length})</span>
                      </h3>
                      <ul className="space-y-3">
                        {list.map((a) => (
                          <ApplicantRow key={a.id} a={a} />
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <aside aria-labelledby="spaces-h" className="space-y-4">
            <h2 id="spaces-h" className="display text-xl font-medium">
              Your Spaces
            </h2>
            {spaces.map(({ space, rooms, openPeriods, residentsToday }) => (
              <Card key={space.id} className="p-0 sm:p-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {space.photos[0] && <img src={space.photos[0].src} alt="" className="aspect-[5/2] w-full rounded-t-2xl object-cover" />}
                <div className="p-4">
                  <p className="font-semibold">{space.name}</p>
                  <p className="text-sm text-ink-2">
                    {rooms} rooms · {residentsToday} living there today · {openPeriods} open place{openPeriods === 1 ? "" : "s"}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <LinkButton href={`/host/spaces/${space.id}`} size="sm">
                      Manage
                    </LinkButton>
                    <LinkButton href={`/spaces/${space.slug}`} size="sm" variant="ghost">
                      View listing
                    </LinkButton>
                  </div>
                </div>
              </Card>
            ))}
          </aside>
        </div>
      )}
    </div>
  );
}

function ApplicantRow({ a }: { a: ApplicationSummary }) {
  return (
    <li>
      <Link href={a.groupId ? `/requests/group/${a.groupId}` : `/requests/${a.id}`} className="group flex items-center gap-4 rounded-2xl bg-card p-4 shadow-[var(--shadow-card)] ring-1 ring-line/70 hover:shadow-[var(--shadow-lift)]">
        <Avatar id={a.applicant.id} name={a.applicant.displayName} photoUrl={a.applicant.photoUrl} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold group-hover:underline">{a.applicant.displayName}</p>
            {a.groupId && <Badge tone="clay">Group ({a.groupSize})</Badge>}
            <StatusBadge status={a.status} />
          </div>
          <p className="truncate text-sm text-ink-2">
            {a.applicant.subject} · {a.spaceName}, {a.roomName}
          </p>
          <p className="text-xs text-ink-3">
            {formatDate(a.startDate)} – {a.endDate ? formatDate(a.endDate) : "open-ended"} · updated {formatTimestamp(a.updatedAt)}
          </p>
        </div>
        <div className="hidden shrink-0 sm:block">
          <FitPill result={a.household} />
        </div>
        <ArrowRight aria-hidden className="size-4 shrink-0 text-ink-3" />
      </Link>
    </li>
  );
}
