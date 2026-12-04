"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { FlaskConical, ChevronUp, X } from "lucide-react";
import { switchPersona, resetDemoData, leaveDemo } from "@/app/actions";
import { cx } from "@/lib/format";

export interface PersonaOption {
  id: string;
  name: string;
  role: string;
  group: "Demo personas" | "Main tenants (fictional)" | "Applicants (fictional)" | "Residents (fictional)" | "Your demo accounts";
}

/**
 * DEVELOPMENT-ONLY persona switcher. It sets a cookie that identifies the
 * current demo user — it is not authentication.
 */
export function PersonaSwitcher({ current, options }: { current: { id: string; name: string } | null; options: PersonaOption[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    panelRef.current?.querySelector<HTMLElement>("button, select")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const groups = [...new Set(options.map((o) => o.group))];
  return (
    <div className="fixed top-[68px] right-2 z-40 flex flex-col-reverse items-end md:top-auto md:right-auto md:bottom-4 md:left-4 md:flex-col md:items-start">
      {open && (
        <div
          ref={panelRef}
          id="persona-panel"
          role="dialog"
          aria-label="Development persona switcher"
          className="animate-rise mt-2 w-[min(92vw,340px)] md:mt-0 md:mb-2 rounded-2xl bg-ink p-4 text-white shadow-[var(--shadow-lift)]"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-butter uppercase">
                <FlaskConical aria-hidden className="size-3.5" /> Development only
              </p>
              <p className="mt-1 text-xs text-white/70">Switch who you are viewing as. This is not authentication.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close persona switcher" className="rounded-full p-1 text-white/70 hover:bg-white/10 hover:text-white">
              <X className="size-4" />
            </button>
          </div>
          <form action={switchPersona} className="space-y-2">
            <input type="hidden" name="back" value={pathname.startsWith("/requests/") || pathname.startsWith("/messages/") ? pathname : "/"} />
            <label htmlFor="persona-select" className="text-xs font-semibold text-white/80">
              View as
            </label>
            <select id="persona-select" name="userId" defaultValue={current?.id} className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm text-white [&>optgroup]:text-ink [&_option]:text-ink">
              {groups.map((g) => (
                <optgroup key={g} label={g}>
                  {options
                    .filter((o) => o.group === g)
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} — {o.role}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <button type="submit" className="w-full rounded-full bg-butter py-2 text-sm font-semibold text-ink hover:bg-[#f5d48a]">
              Switch persona
            </button>
          </form>
          <div className="mt-3 flex gap-2 border-t border-white/10 pt-3">
            <form action={leaveDemo} className="flex-1">
              <button type="submit" className="w-full rounded-full py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/20 hover:bg-white/10">
                Back to start
              </button>
            </form>
            <form
              action={resetDemoData}
              className="flex-1"
              onSubmit={(e) => {
                if (!window.confirm("Reset all demo data to the original seed? Everything you created will be removed.")) e.preventDefault();
              }}
            >
              <button type="submit" className="w-full rounded-full py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/20 hover:bg-white/10">
                Reset demo data
              </button>
            </form>
          </div>
        </div>
      )}
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls="persona-panel"
        aria-label={`Development persona switcher — viewing as ${current?.name ?? "nobody"}`}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "flex items-center gap-1.5 rounded-full bg-ink py-2 pr-2.5 pl-2 sm:gap-2 sm:pr-3 sm:pl-2.5 text-xs font-semibold text-white shadow-[var(--shadow-lift)] hover:bg-[#2a332e]",
        )}
      >
        <span className="rounded-full bg-butter px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-ink uppercase">Dev</span>
        <span className="hidden max-w-[150px] truncate sm:inline">Viewing as {current?.name ?? "—"}</span>
        <ChevronUp aria-hidden className={cx("size-3.5 transition-transform", !open && "rotate-180")} />
      </button>
    </div>
  );
}
