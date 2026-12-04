import { Star } from "lucide-react";
import type { ReviewSummary } from "@/server/services/reviews";
import { Avatar, Badge } from "@/components/ui";
import { cx, formatDate } from "@/lib/format";
import Link from "next/link";

export function Stars({ value, size = 16, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }} aria-hidden>
            <Star className="absolute inset-0 text-line-2" style={{ width: size, height: size }} fill="currentColor" strokeWidth={0} />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="text-[#f5a524]" style={{ width: size, height: size }} fill="currentColor" strokeWidth={0} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Compact "★ 4.8 (12)" chip. */
export function RatingChip({ average, count, className }: { average: number; count: number; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 text-sm font-bold", className)} aria-label={`Rated ${average} out of 5 from ${count} review${count === 1 ? "" : "s"}`}>
      <Star aria-hidden className="size-3.5 text-[#f5a524]" fill="currentColor" strokeWidth={0} />
      {average.toFixed(1)}
      <span className="font-medium text-ink-3">({count})</span>
    </span>
  );
}

export function ReviewSummaryBlock({ s, kind }: { s: ReviewSummary; kind: "person" | "space" }) {
  if (!s.count || s.average == null) return null;
  return (
    <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
      <div>
        <p className="text-5xl font-black tabular-nums">{s.average.toFixed(1)}</p>
        <Stars value={s.average} size={18} className="mt-1" />
        <p className="mt-1 text-sm text-ink-2">
          {s.count} review{s.count === 1 ? "" : "s"}
        </p>
      </div>
      <div className="space-y-4">
        <ul className="space-y-1" aria-label="Rating distribution">
          {[5, 4, 3, 2, 1].map((n) => {
            const c = s.distribution[n - 1];
            return (
              <li key={n} className="flex items-center gap-2 text-xs">
                <span className="w-3 tabular-nums">{n}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-paper-2">
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${(c / s.count) * 100}%` }} />
                </span>
                <span className="w-5 text-right text-ink-3 tabular-nums">{c}</span>
              </li>
            );
          })}
        </ul>
        {kind === "space" && s.aspects && (
          <dl className="grid grid-cols-3 gap-3">
            {(
              [
                ["household", "Household"],
                ["condition", "Condition"],
                ["value", "Value"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="rounded-2xl bg-paper px-3 py-2.5">
                <dt className="text-xs text-ink-3">{label}</dt>
                <dd className="font-black tabular-nums">{s.aspects![k].toFixed(1)}</dd>
              </div>
            ))}
          </dl>
        )}
        {kind === "person" && s.topTags.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="What flatmates mention most">
            {s.topTags.map((t) => (
              <li key={t.tag} className="rounded-full bg-pine-50 px-3 py-1 text-sm font-bold text-pine">
                {t.tag} <span className="font-medium">· {t.count}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ReviewList({ s, kind }: { s: ReviewSummary; kind: "person" | "space" }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {s.reviews.map((r) => (
        <li key={r.id} className="flex flex-col rounded-3xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line">
          <div className="flex items-center gap-3">
            <Avatar id={r.author.id} name={r.author.displayName} photoUrl={r.author.photoUrl} size={40} />
            <div className="min-w-0">
              <Link href={`/people/${r.author.id}`} className="font-bold hover:underline">
                {r.author.displayName}
              </Link>
              <p className="truncate text-xs text-ink-3">
                {kind === "person" ? (
                  <>
                    Lived together at{" "}
                    <Link href={`/spaces/${r.spaceSlug}`} className="hover:underline">
                      {r.spaceName}
                    </Link>
                  </>
                ) : (
                  "Resident"
                )}{" "}
                · {formatDate(r.createdAt.slice(0, 10))}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Stars value={r.rating} size={14} />
            {r.isSample && <Badge tone="butter">Sample · fictional</Badge>}
          </div>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-ink-2">{r.body}</p>
          {r.tags.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {r.tags.map((t) => (
                <li key={t}>
                  <Badge tone="neutral">{t}</Badge>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
