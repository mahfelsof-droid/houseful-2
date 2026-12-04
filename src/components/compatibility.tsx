import type { HouseholdResult, PairResult } from "@/domain/matching";
import { scoreLabel } from "@/domain/matching";
import { DIMENSIONS, DIMENSION_KEYS, describeAnswer, type PreferenceSet } from "@/domain/preferences";
import { cx } from "@/lib/format";
import { Sparkles, MessageCircleQuestion, CircleHelp } from "lucide-react";

export function scoreTone(score: number) {
  if (score >= 85) return "bg-pine text-white";
  if (score >= 70) return "bg-pine-50 text-pine";
  if (score >= 55) return "bg-butter-50 text-warn";
  return "bg-paper-2 text-ink-2";
}

/** Compact household-fit pill used on cards. */
export function FitPill({ result, className }: { result: HouseholdResult | null; className?: string }) {
  if (!result) return null;
  if (result.kind === "insufficient") {
    return (
      <span className={cx("inline-flex items-center gap-1 rounded-full bg-paper-2 px-2.5 py-1 text-xs font-semibold text-ink-3", className)}>
        <CircleHelp aria-hidden className="size-3.5" />
        {result.reason === "applicant-incomplete" ? "Add habits to see fit" : "Not enough info"}
      </span>
    );
  }
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", scoreTone(result.score), className)}>
      <span className="tabular-nums">{result.score}%</span>
      <span className="font-medium opacity-90">household fit</span>
    </span>
  );
}

export function PersonFit({ result }: { result: PairResult | undefined }) {
  if (!result) return null;
  if (result.kind === "insufficient") return <span className="text-xs text-ink-3">Not enough info</span>;
  return <span className="text-xs font-semibold text-pine tabular-nums">{result.score}% match</span>;
}

/** Full explanation, used on the Space page, request page and profiles. */
export function HouseholdExplanation({ result, viewerName = "you" }: { result: HouseholdResult; viewerName?: string }) {
  if (result.kind === "insufficient") {
    const msg = {
      "no-residents": "Nobody lives here on the selected date yet, so there's no household to compare with. You'd be shaping it.",
      "applicant-incomplete": `Answer at least 4 of the 7 household questions in your profile to see how ${viewerName === "you" ? "you'd" : `${viewerName} would`} fit.`,
      "residents-incomplete": "The current residents haven't answered enough household questions for a fair comparison.",
    }[result.reason];
    return (
      <div className="flex gap-3 rounded-xl bg-paper-2 p-4 text-sm text-ink-2">
        <CircleHelp aria-hidden className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-semibold text-ink">Not enough information for a score</p>
          <p className="mt-1">{msg}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cx("inline-flex items-baseline gap-1 rounded-2xl px-4 py-2", scoreTone(result.score))}>
          <span className="display text-3xl font-medium tabular-nums">{result.score}%</span>
          <span className="text-sm font-semibold">household fit</span>
        </span>
        <div className="text-sm text-ink-2">
          <p className="font-semibold text-ink">{scoreLabel(result.score)}</p>
          <p>
            Based on {result.scoredMembers} of {result.totalMembers} resident{result.totalMembers === 1 ? "" : "s"} · lowest individual match {result.lowest.score}% ({result.lowest.name})
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-pine-50/70 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-pine">
            <Sparkles aria-hidden className="size-4" /> Strong overlaps
          </p>
          {result.overlaps.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {result.overlaps.map((k) => (
                <li key={k} className="rounded-full bg-card px-2.5 py-1 text-xs font-medium text-pine ring-1 ring-pine-100">
                  {DIMENSIONS[k].label}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">No dimension where everyone answered the same.</p>
          )}
        </div>
        <div className="rounded-xl bg-clay-50/70 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-clay-600">
            <MessageCircleQuestion aria-hidden className="size-4" /> Worth discussing
          </p>
          {result.differences.length ? (
            <ul className="space-y-1 text-sm text-ink-2">
              {result.differences.map((d) => (
                <li key={d.key}>
                  <span className="font-medium text-ink">{DIMENSIONS[d.key].label}</span> — different from {d.with.join(", ")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">No big differences in the answers we have.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Side-by-side answers of two people. */
export function AnswerComparison({ a, b, aLabel, bLabel }: { a: PreferenceSet; b: PreferenceSet; aLabel: string; bLabel: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <caption className="sr-only">
          Household preferences of {aLabel} and {bLabel}
        </caption>
        <thead>
          <tr className="text-left text-xs text-ink-3">
            <th scope="col" className="pb-2 font-semibold">Habit</th>
            <th scope="col" className="pb-2 font-semibold">{aLabel}</th>
            <th scope="col" className="pb-2 font-semibold">{bLabel}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {DIMENSION_KEYS.map((k) => {
            const av = a[k];
            const bv = b[k];
            const same = av && bv && av.kind === "value" && bv.kind === "value" && av.value === bv.value;
            return (
              <tr key={k}>
                <th scope="row" className="py-2 pr-3 text-left font-medium text-ink">{DIMENSIONS[k].label}</th>
                <td className={cx("py-2 pr-3", !av && "text-ink-3", same && "font-semibold text-pine")}>{describeAnswer(k, av)}</td>
                <td className={cx("py-2", !bv && "text-ink-3", same && "font-semibold text-pine")}>{describeAnswer(k, bv)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Visual habit scales: where person A (and optionally B) sits on each dimension. */
export function HabitMeters({ a, b, aLabel, bLabel }: { a: PreferenceSet; b?: PreferenceSet; aLabel: string; bLabel?: string }) {
  return (
    <ul className="space-y-5">
      {DIMENSION_KEYS.map((k) => {
        const def = DIMENSIONS[k];
        const av = a[k];
        const bv = b?.[k];
        const n = def.options.length;
        const pos = (v: typeof av) => (v && v.kind === "value" ? (v.value / (n - 1)) * 100 : null);
        const ap = pos(av);
        const bp = pos(bv);
        return (
          <li key={k}>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <p className="text-sm font-bold">{def.label}</p>
              <p className="text-right text-xs text-ink-2">
                <span className="font-bold text-ink">{aLabel}:</span> {describeAnswer(k, av)}
                {b && (
                  <>
                    {" "}
                    · <span className="font-bold text-clay">{bLabel}:</span> {describeAnswer(k, bv)}
                  </>
                )}
              </p>
            </div>
            <div className="relative h-2.5 rounded-full bg-paper-2" aria-hidden>
              {av?.kind === "flexible" && <div className="absolute inset-0 rounded-full bg-butter/70" />}
              {ap != null && ap === bp ? (
                <span className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[linear-gradient(90deg,var(--color-ink)_50%,var(--color-clay)_50%)] ring-[3px] ring-card" style={{ left: `${ap}%` }} />
              ) : (
                <>
                  {ap != null && <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-[3px] ring-card" style={{ left: `${ap}%` }} />}
                  {bp != null && <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-clay ring-[3px] ring-card" style={{ left: `${bp}%` }} />}
                </>
              )}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-ink-3" aria-hidden>
              <span>{def.options[0]}</span>
              <span>{def.options[n - 1]}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
