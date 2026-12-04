import { cx } from "@/lib/format";

/** Houseful mark: a gabled house whose "windows" are seats — two filled, one open. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cx("size-8", className)}>
      <path d="M4 14.5 16 4l12 10.5V27a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V14.5Z" fill="#0B1220" />
      <circle cx="10.5" cy="19" r="3" fill="#FFD166" />
      <circle cx="16" cy="19" r="3" fill="#FFFFFF" />
      <circle cx="21.5" cy="19" r="2.4" fill="none" stroke="#5B7CFF" strokeWidth="1.6" strokeDasharray="2 1.6" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="display text-[22px] text-ink">houseful</span>
    </span>
  );
}
