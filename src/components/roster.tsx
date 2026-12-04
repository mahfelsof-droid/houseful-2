import Link from "next/link";
import { Plus, ArrowRight, Clock } from "lucide-react";
import type { RosterSlot } from "@/server/services/spaces";
import type { PairResult } from "@/domain/matching";
import { Avatar } from "@/components/ui";
import { cx, formatDate, money } from "@/lib/format";

/** Segmented "x of y taken" meter. */
export function FillMeter({ taken, total, open, className }: { taken: number; total: number; open: number; className?: string }) {
  return (
    <div className={cx("flex items-center gap-2", className)}>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: total }).map((_, i) => (
          <span key={i} className={cx("h-1.5 w-4 rounded-full", i < taken ? "bg-pine" : i < taken + open ? "bg-clay/70" : "bg-line-2")} />
        ))}
      </div>
      <span className="text-xs font-semibold text-ink-2">
        {taken} of {total} taken
        {open > 0 && <span className="text-clay-600"> · {open} open</span>}
      </span>
    </div>
  );
}

/** Compact roster for cards: residents' faces followed by open seats. */
export function RosterStrip({
  residents,
  openCount,
  max = 6,
}: {
  residents: { userId: string; name: string; photoUrl: string | null }[];
  openCount: number;
  max?: number;
}) {
  const shown = residents.slice(0, max);
  const openShown = Math.min(openCount, Math.max(0, max - shown.length + 1));
  return (
    <div className="flex items-center">
      <ul className="flex -space-x-2" aria-label={`${residents.length} resident${residents.length === 1 ? "" : "s"}`}>
        {shown.map((r) => (
          <li key={r.userId} title={r.name}>
            <Avatar id={r.userId} name={r.name} photoUrl={r.photoUrl} size={32} ring />
            <span className="sr-only">{r.name}</span>
          </li>
        ))}
      </ul>
      {openShown > 0 && (
        <ul className={cx("flex -space-x-1.5", shown.length > 0 && "ml-1.5")} aria-label={`${openCount} open place${openCount === 1 ? "" : "s"}`}>
          {Array.from({ length: openShown }).map((_, i) => (
            <li key={i} className="flex size-8 items-center justify-center rounded-full border-[1.5px] border-dashed border-clay bg-clay-50 ring-[3px] ring-card">
              <Plus aria-hidden className="size-3.5 text-clay" strokeWidth={2.5} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ROLE: Record<string, string> = { main_tenant: "Main tenant", resident: "Resident", subtenant: "Subtenant" };

/** Full roster for the Space page — the signature interaction. */
export function Roster({
  slots,
  slug,
  individual,
  viewerId,
  canRequest,
  date,
  ratings,
}: {
  ratings?: Map<string, { average: number; count: number }>;
  slots: RosterSlot[];
  slug: string;
  individual: Map<string, PairResult>;
  viewerId: string;
  canRequest: boolean;
  date: string;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {slots.map((slot) => {
        if (slot.kind === "resident") {
          const r = slot.resident;
          const fit = individual.get(r.userId);
          const isMe = r.userId === viewerId;
          return (
            <li key={slot.roomId}>
              <Link
                href={`/people/${r.userId}`}
                className="group flex h-full flex-col items-center rounded-2xl bg-card p-4 text-center shadow-[var(--shadow-card)] ring-1 ring-line/70 transition-shadow hover:shadow-[var(--shadow-lift)]"
              >
                <Avatar id={r.userId} name={r.profile.displayName} photoUrl={r.profile.photoUrl} size={64} />
                <span className="mt-3 text-[15px] font-semibold group-hover:underline">
                  {r.profile.firstName}
                  {isMe && " (you)"}
                </span>
                <span className="text-xs text-ink-3">{ROLE[r.role]}</span>
                {ratings?.get(r.userId) && (
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-bold" aria-label={`Rated ${ratings.get(r.userId)!.average} out of 5 by flatmates`}>
                    <span aria-hidden className="text-[#f5a524]">★</span>
                    {ratings.get(r.userId)!.average.toFixed(1)}
                    <span className="font-medium text-ink-3">({ratings.get(r.userId)!.count})</span>
                  </span>
                )}
                <span className="mt-1 line-clamp-1 text-xs text-ink-2">{r.profile.subject}</span>
                <span className="mt-2 min-h-5">
                  {fit?.kind === "score" ? (
                    <span className="rounded-full bg-pine-50 px-2 py-0.5 text-xs font-semibold text-pine tabular-nums">{fit.score}% match</span>
                  ) : fit ? (
                    <span className="text-xs text-ink-3">Not enough info</span>
                  ) : null}
                </span>
                {r.profile.interests[0] && <span className="mt-2 text-xs text-ink-3">{r.profile.interests.slice(0, 2).join(" · ")}</span>}
                {slot.nextPlace && (
                  <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-clay-50 px-2 py-0.5 text-[11px] font-semibold text-clay-600">
                    <Clock aria-hidden className="size-3" /> Room opens {formatDate(slot.nextPlace.availableFrom)}
                  </span>
                )}
              </Link>
            </li>
          );
        }
        if (slot.kind === "open") {
          const p = slot.place;
          const body = (
            <>
              <span className="flex size-16 items-center justify-center rounded-full border-2 border-dashed border-clay bg-card transition-transform group-hover:scale-105">
                <Plus aria-hidden className="size-6 text-clay" strokeWidth={2.5} />
              </span>
              <span className="mt-3 text-[15px] font-semibold text-clay-600">Open place</span>
              <span className="text-xs text-ink-2">{p.roomName}</span>
              <span className="mt-2 display text-lg font-medium text-ink tabular-nums">{money(p.rentChf)}</span>
              <span className="text-xs text-ink-2">
                {slot.availableOnDate ? "Free on this date" : `From ${formatDate(p.availableFrom)}`}
                {p.end ? ` · until ${formatDate(p.end)}` : " · open-ended"}
              </span>
              {p.onHold && <span className="mt-2 rounded-full bg-warn-50 px-2 py-0.5 text-[11px] font-semibold text-warn">Accepted request pending</span>}
              {canRequest && (
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-clay-600">
                  Request to join <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              )}
            </>
          );
          return (
            <li key={slot.roomId}>
              {canRequest ? (
                <Link
                  href={`/spaces/${slug}/request/${p.periodId}?date=${date}`}
                  aria-label={`Request the open place: ${p.roomName}, ${money(p.rentChf)} per month`}
                  className="group flex h-full flex-col items-center rounded-2xl border-[1.5px] border-dashed border-clay/60 bg-clay-50/60 p-4 text-center transition-colors hover:border-clay hover:bg-clay-50"
                >
                  {body}
                </Link>
              ) : (
                <div className="group flex h-full flex-col items-center rounded-2xl border-[1.5px] border-dashed border-clay/60 bg-clay-50/60 p-4 text-center">{body}</div>
              )}
            </li>
          );
        }
        return (
          <li key={slot.roomId} className="flex h-full min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-line-2 p-4 text-center">
            <span className="size-12 rounded-full bg-paper-2" aria-hidden />
            <span className="mt-3 text-sm font-semibold text-ink-3">{slot.roomName}</span>
            <span className="text-xs text-ink-3">Not offered on this date</span>
          </li>
        );
      })}
    </ul>
  );
}
