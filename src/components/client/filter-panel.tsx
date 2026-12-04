"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontal, ChevronDown } from "lucide-react";
import { cx } from "@/lib/format";

/** Collapsible on mobile, always visible from md up. */
export function FilterPanel({ children, activeCount }: { children: ReactNode; activeCount: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="filters"
        className="mb-3 flex h-11 w-full items-center justify-between rounded-xl bg-card px-4 text-sm font-semibold ring-1 ring-line-2 ring-inset md:hidden"
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal aria-hidden className="size-4" /> Filters
          {activeCount > 0 && <span className="rounded-full bg-pine px-1.5 text-[11px] leading-5 text-white">{activeCount}</span>}
        </span>
        <ChevronDown aria-hidden className={cx("size-4 transition-transform", open && "rotate-180")} />
      </button>
      <div id="filters" className={cx(open ? "block" : "hidden", "md:block")}>
        {children}
      </div>
    </div>
  );
}
