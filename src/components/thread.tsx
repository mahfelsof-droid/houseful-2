import { Avatar } from "@/components/ui";
import { Composer, ScrollToEnd } from "@/components/client/composer";
import { cx, formatTimestamp } from "@/lib/format";
import type { getConversation } from "@/server/services/messaging";

type Conv = ReturnType<typeof getConversation>;

export function Thread({ conv, viewerId, readOnly, compact }: { conv: Conv; viewerId: string; readOnly?: string | null; compact?: boolean }) {
  const firstUnreadId = conv.lastReadBefore
    ? conv.messages.find((m) => m.senderId !== viewerId && m.createdAt > conv.lastReadBefore!)?.id ?? null
    : null;
  return (
    <div className="flex min-h-0 flex-col">
      <ol aria-label="Messages" tabIndex={0} className={cx("flex flex-col gap-3 overflow-y-auto px-1 py-2", compact ? "max-h-[420px]" : "max-h-[60dvh] min-h-[300px]")} id="thread">
        {conv.messages.length === 0 && <li className="py-10 text-center text-sm text-ink-3">No messages yet. Say hello!</li>}
        {conv.messages.map((m) => {
          const mine = m.senderId === viewerId;
          const isNew = m.id === firstUnreadId;
          return (
            <li key={m.id} className="contents">
              {isNew && (
                <div role="separator" className="my-1 flex items-center gap-2 text-[11px] font-bold tracking-wider text-clay uppercase">
                  <span className="h-px flex-1 bg-clay/40" /> New <span className="h-px flex-1 bg-clay/40" />
                </div>
              )}
              {m.kind === "system" ? (
                <div className="mx-auto max-w-[90%] rounded-full bg-paper-2 px-3 py-1 text-center text-xs text-ink-2">
                  {m.body} <span className="text-ink-3">· {formatTimestamp(m.createdAt)}</span>
                </div>
              ) : (
                <div className={cx("flex max-w-[85%] gap-2.5", mine ? "flex-row-reverse self-end" : "self-start")}>
                  {!mine && m.sender && <Avatar id={m.sender.id} name={m.sender.displayName} photoUrl={m.sender.photoUrl} size={32} className="mt-5" />}
                  <div className={cx("min-w-0", mine && "text-right")}>
                    <p className="mb-1 text-xs text-ink-3">
                      {mine ? "You" : m.sender?.firstName} · <time dateTime={m.createdAt}>{formatTimestamp(m.createdAt)}</time>
                      {m.isSample && <span className="ml-1.5 rounded bg-butter-50 px-1 font-semibold text-[#6b4a00]">Sample · fictional</span>}
                    </p>
                    <p
                      className={cx(
                        "inline-block rounded-2xl px-3.5 py-2.5 text-left text-[15px] leading-snug whitespace-pre-wrap",
                        mine ? "rounded-tr-md bg-pine text-white" : "rounded-tl-md bg-card text-ink ring-1 ring-line",
                      )}
                    >
                      {m.body}
                    </p>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <ScrollToEnd targetId="thread" count={conv.messages.length} />
      {readOnly ? (
        <p className="mt-3 rounded-xl bg-paper-2 px-4 py-3 text-sm text-ink-2">{readOnly}</p>
      ) : (
        <Composer conversationId={conv.conversation.id} />
      )}
    </div>
  );
}
