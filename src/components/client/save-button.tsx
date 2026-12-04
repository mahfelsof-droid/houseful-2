"use client";

import { useOptimistic, useTransition } from "react";
import { Heart } from "lucide-react";
import { toggleSaveAction } from "@/app/actions";
import { cx } from "@/lib/format";
import { toast } from "./toaster";

export function SaveButton({ spaceId, saved, name, variant = "icon" }: { spaceId: string; saved: boolean; name: string; variant?: "icon" | "full" }) {
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [pending, start] = useTransition();
  const label = optimistic ? `Remove ${name} from saved` : `Save ${name}`;
  return (
    <button
      type="button"
      aria-pressed={optimistic}
      aria-label={variant === "icon" ? label : undefined}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          const r = await toggleSaveAction(spaceId);
          if (r?.ok) toast(r.message === "saved" ? `${name} saved to your shortlist` : `${name} removed from saved`);
        })
      }
      className={cx(
        "inline-flex items-center justify-center gap-2 transition-colors",
        variant === "icon"
          ? "size-10 rounded-full bg-card/95 shadow-[var(--shadow-card)] backdrop-blur hover:bg-card"
          : "h-10 rounded-full bg-card px-4 text-sm font-semibold ring-1 ring-line-2 ring-inset hover:ring-ink-3",
      )}
    >
      <Heart aria-hidden className={cx("size-[18px] transition-transform", optimistic ? "fill-clay text-clay scale-110" : "text-ink-2")} />
      {variant === "full" && <span>{optimistic ? "Saved" : "Save"}</span>}
    </button>
  );
}
