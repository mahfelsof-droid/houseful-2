import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getSpaceDetail } from "@/server/services/spaces";
import { getOwnProfile } from "@/server/services/profiles";
import { listEligibleCoApplicants } from "@/server/services/group-applications";
import { DomainError } from "@/server/services/errors";
import { GroupRequestForm } from "@/components/client/group-request-form";
import { Card, Notice } from "@/components/ui";
import { todayIso } from "@/domain/dates";
import { ArrowLeft } from "lucide-react";

export const metadata = { title: "Group request" };

export default async function GroupRequestPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const uid = await requirePageUserId();
  const db = getDb();
  let detail;
  try {
    detail = getSpaceDetail(db, uid, slug);
  } catch (e) {
    if (e instanceof DomainError) notFound();
    throw e;
  }

  if (detail.activeApplication) {
    redirect(detail.activeApplication.groupId ? `/requests/group/${detail.activeApplication.groupId}` : `/requests/${detail.activeApplication.id}`);
  }

  const me = getOwnProfile(db, uid);
  const coApplicants = listEligibleCoApplicants(db, uid, detail.space.id);
  const openPlaces = detail.places.map((p) => ({
    periodId: p.periodId,
    roomId: p.roomId,
    roomName: p.roomName,
    rentChf: p.rentChf,
    start: p.free[0].start,
    end: p.free[0].end,
    minStayMonths: p.minStayMonths,
  }));
  const blocked = detail.viewerRelation !== null;

  return (
    <div className="mx-auto max-w-4xl">
      <Link href={`/spaces/${slug}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> {detail.space.name}
      </Link>
      <h1 className="display text-3xl font-medium sm:text-4xl">Apply as a group to {detail.space.name}</h1>
      <p className="mt-2 text-ink-2">
        Select 2 or more open rooms and apply together in one shared conversation with {detail.host.firstName}.
      </p>

      <Card className="mt-8">
        {blocked ? (
          <Notice tone="warn">You can&apos;t request places in a Space you host or live in.</Notice>
        ) : openPlaces.length < 2 ? (
          <Notice tone="warn">This Space currently has fewer than 2 open places, so a group request isn&apos;t available.</Notice>
        ) : (
          <GroupRequestForm
            spaceId={detail.space.id}
            viewer={{
              id: uid,
              displayName: me.displayName,
              photoUrl: me.photoUrl,
              subject: me.subject,
              arrivalDate: me.arrivalDate,
              departureDate: me.departureDate,
            }}
            places={openPlaces}
            coApplicants={coApplicants}
            defaultIntro={me.intro}
            today={todayIso()}
          />
        )}
      </Card>
    </div>
  );
}
