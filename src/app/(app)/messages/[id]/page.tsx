import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { getConversation } from "@/server/services/messaging";
import { DomainError } from "@/server/services/errors";
import { Thread } from "@/components/thread";
import { Card, Notice, Avatar } from "@/components/ui";
import { StatusBadge } from "@/components/status";
import { formatDate, money } from "@/lib/format";
import { isClosed } from "@/domain/applications";
import { ArrowLeft } from "lucide-react";

export const metadata = { title: "Conversation" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const uid = await requirePageUserId();
  let conv;
  try {
    conv = getConversation(getDb(), uid, id);
  } catch (e) {
    if (e instanceof DomainError) {
      if (e.code === "forbidden")
        return (
          <div className="mx-auto max-w-xl">
            <Notice tone="danger" title="Private conversation">
              Only its participants can read this conversation. Household chats open to new members once their move-in is confirmed.
            </Notice>
          </div>
        );
      notFound();
    }
    throw e;
  }
  const { conversation: c, space, application: app, group, room } = conv;
  const others = conv.participants.filter((p) => p.id !== uid);
  const closed = group ? isClosed(group.status) : app ? isClosed(app.status) : false;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/messages" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Messages
      </Link>
      <Card className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {others.slice(0, 4).map((o) => (
              <Avatar key={o.id} id={o.id} name={o.displayName} photoUrl={o.photoUrl} size={40} ring />
            ))}
          </div>
          <div className="min-w-0">
            <h1 className="font-semibold">{c.kind === "household" ? `${space.name} · household` : others.map((o) => o.displayName).join(", ")}</h1>
            <p className="text-sm text-ink-2">
              {c.kind === "household" ? (
                <>Private to current residents · {conv.participants.length} people</>
              ) : (
                <>
                  <Link href={`/spaces/${space.slug}`} className="hover:underline">
                    {space.name}
                  </Link>
                  {room && ` · ${room.name} · ${money(room.rentChf)}`}
                  {app && ` · ${formatDate(app.startDate)} – ${app.endDate ? formatDate(app.endDate) : "open-ended"}`}
                </>
              )}
            </p>
          </div>
        </div>
        {(group || app) && (
          <div className="flex items-center gap-2">
            <StatusBadge status={group ? group.status : app!.status} />
            <Link href={group ? `/requests/group/${group.id}` : `/requests/${app!.id}`} className="text-sm font-semibold text-pine hover:underline">
              {group ? "View group request" : "View request"}
            </Link>
          </div>
        )}
      </Card>
      {conv.participants.some((p) => p.isFictional && p.id !== uid) && (
        <p className="mb-3 text-xs text-ink-3">
          Other participants are fictional demo people — nobody real receives these messages. To answer as them, use the Dev persona switcher.
        </p>
      )}
      <Card>
        <Thread conv={conv} viewerId={uid} readOnly={closed ? "This request is closed, so the conversation is read-only." : null} />
      </Card>
    </div>
  );
}
