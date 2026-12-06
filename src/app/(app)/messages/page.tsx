import Link from "next/link";
import { getDb } from "@/server/db/client";
import { requirePageUserId } from "@/server/auth";
import { listConversations } from "@/server/services/messaging";
import { Avatar, EmptyState, LinkButton, PageHeader, Badge } from "@/components/ui";
import { StatusBadge } from "@/components/status";
import { formatTimestamp, cx } from "@/lib/format";
import { MessageCircle, Home } from "lucide-react";
import type { ApplicationStatus } from "@/domain/applications";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  const uid = await requirePageUserId();
  const convs = listConversations(getDb(), uid);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Inbox" title="Messages">
        Conversations about a request, and private chats of households you belong to. Messages are saved; delivery is in-app only.
      </PageHeader>
      {convs.length === 0 ? (
        <EmptyState icon={<MessageCircle className="size-8" />} title="No conversations yet" action={<LinkButton href="/">Discover Spaces</LinkButton>}>
          Requesting a place starts a conversation with the main tenant.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-card)] ring-1 ring-line/70">
          {convs.map((c) => (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} className="flex items-start gap-3 px-4 py-4 hover:bg-paper sm:px-5">
                {c.kind === "household" ? (
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-pine-50 text-pine">
                    <Home aria-hidden className="size-5" />
                  </span>
                ) : (
                  <Avatar id={c.others[0]?.id ?? c.id} name={c.others[0]?.displayName ?? "?"} photoUrl={c.others[0]?.photoUrl} size={44} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={cx("truncate", c.unread ? "font-bold" : "font-semibold")}>{c.title}</p>
                    {c.lastMessage && <time className="shrink-0 text-xs text-ink-3">{formatTimestamp(c.lastMessage.createdAt)}</time>}
                  </div>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
                    {c.subtitle}
                    {c.applicationStatus && <StatusBadge status={c.applicationStatus as ApplicationStatus} />}
                    {c.kind === "household" && <Badge tone="pine">Household</Badge>}
                  </p>
                  {c.lastMessage && (
                    <p className={cx("mt-1 line-clamp-1 text-sm", c.unread ? "text-ink" : "text-ink-2")}>
                      {c.lastMessage.kind === "system" ? "· " : c.lastMessage.senderName ? `${c.lastMessage.senderName}: ` : ""}
                      {c.lastMessage.body}
                    </p>
                  )}
                </div>
                {c.unread > 0 && (
                  <span className="mt-1 min-w-5 shrink-0 rounded-full bg-clay px-1.5 text-center text-[11px] leading-5 font-bold text-white">
                    {c.unread}
                    <span className="sr-only"> unread</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
