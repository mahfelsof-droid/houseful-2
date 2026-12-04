import { HAPPY_PATH, STATUS_LABEL, type ApplicationStatus } from "@/domain/applications";
import { Badge } from "@/components/ui";
import { cx } from "@/lib/format";
import { Check } from "lucide-react";

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const tone = ({ submitted: "clay", conversation: "butter", accepted: "pine", paperwork: "pine", confirmed: "pine", declined: "danger", withdrawn: "neutral" } as const)[status];
  return <Badge tone={tone}>{STATUS_LABEL[status]}</Badge>;
}

const SHORT: Record<string, string> = { submitted: "Sent", conversation: "Talk & view", accepted: "Accepted", paperwork: "Paperwork", confirmed: "Confirmed" };

export function StatusSteps({ status }: { status: ApplicationStatus }) {
  const ended = status === "declined" || status === "withdrawn";
  const idx = HAPPY_PATH.indexOf(status);
  return (
    <ol className="flex w-full items-center" aria-label="Request progress">
      {HAPPY_PATH.map((s, i) => {
        const done = !ended && i < idx;
        const current = !ended && i === idx;
        return (
          <li key={s} className="flex flex-1 items-center last:flex-none" aria-current={current ? "step" : undefined}>
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={cx(
                  "flex size-7 items-center justify-center rounded-full text-xs font-bold",
                  done && "bg-pine text-white",
                  current && (s === "confirmed" ? "bg-pine text-white" : "bg-clay text-white ring-4 ring-clay-100"),
                  !done && !current && "bg-paper-2 text-ink-3",
                )}
              >
                {done || (current && s === "confirmed") ? <Check aria-hidden className="size-4" /> : i + 1}
              </span>
              <span className={cx("text-[11px] font-semibold whitespace-nowrap", current ? "text-ink" : "text-ink-3")}>{SHORT[s]}</span>
            </div>
            {i < HAPPY_PATH.length - 1 && <span className={cx("mx-1 mb-5 h-0.5 flex-1 rounded", done ? "bg-pine" : "bg-line-2")} />}
          </li>
        );
      })}
    </ol>
  );
}
