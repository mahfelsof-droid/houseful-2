import Link from "next/link";
import type { ReactNode, ComponentProps } from "react";
import { Info, AlertTriangle, FlaskConical } from "lucide-react";
import { cx } from "@/lib/format";
import { createAvatar } from "@dicebear/core";
import { notionists } from "@dicebear/collection";

// ── Buttons ───────────────────────────────────────────────────────────────

type Variant = "primary" | "secondary" | "ghost" | "clay" | "danger";
type Size = "sm" | "md" | "lg";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-full font-bold transition-[background,color,box-shadow,transform] duration-150 active:translate-y-px disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap";
  const sizes: Record<Size, string> = {
    sm: "h-8 px-3.5 text-[13px]",
    md: "h-10 px-5 text-sm",
    lg: "h-12 px-6 text-[15px]",
  };
  const variants: Record<Variant, string> = {
    primary: "bg-ink text-white hover:bg-[#1c2433] shadow-[0_1px_0_rgb(0_0_0/0.1)]",
    secondary: "bg-card text-ink ring-1 ring-inset ring-line-2 hover:ring-ink-3 hover:bg-paper/60",
    ghost: "text-ink-2 hover:bg-paper-2 hover:text-ink",
    clay: "bg-clay text-white hover:bg-clay-600",
    danger: "bg-card text-danger ring-1 ring-inset ring-danger/30 hover:bg-danger-50",
  };
  return cx(base, sizes[size], variants[variant], extra);
}

export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link {...props} className={buttonClass(variant, size, className)} />;
}

// ── Avatar ────────────────────────────────────────────────────────────────

const AVATAR_BG = ["ffd8c7", "cfe8df", "d8e3ff", "ffe7a8", "e6dcfa", "d4ecd2", "fcd8e3", "d6ecf3"];
const avatarCache = new Map<string, string>();

/** Illustrated avatar (Notionists by Zoish, CC0) generated from the person's id. */
export function illustratedAvatar(id: string): string {
  let uri = avatarCache.get(id);
  if (!uri) {
    let h = 7;
    for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
    uri = createAvatar(notionists, { seed: id, backgroundColor: [AVATAR_BG[Math.abs(h) % AVATAR_BG.length]] }).toDataUri();
    avatarCache.set(id, uri);
  }
  return uri;
}

export function Avatar({
  id,
  name,
  photoUrl,
  size = 40,
  ring,
  className,
}: {
  id: string;
  name: string;
  photoUrl?: string | null;
  size?: number;
  ring?: boolean;
  className?: string;
}) {
  const src = photoUrl || illustratedAvatar(id);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      title={name}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={cx("shrink-0 rounded-full bg-paper-2 object-cover", ring && "ring-[3px] ring-card", className)}
    />
  );
}

// ── Badges & pills ────────────────────────────────────────────────────────

type Tone = "neutral" | "pine" | "clay" | "butter" | "warn" | "danger" | "outline";
export function Badge({ tone = "neutral", children, className, icon }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode }) {
  const tones: Record<Tone, string> = {
    neutral: "bg-paper-2 text-ink-2",
    pine: "bg-pine-50 text-pine",
    clay: "bg-clay-50 text-clay-600",
    butter: "bg-butter-50 text-warn",
    warn: "bg-warn-50 text-warn",
    danger: "bg-danger-50 text-danger",
    outline: "ring-1 ring-inset ring-line-2 text-ink-2",
  };
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

// ── Notices ───────────────────────────────────────────────────────────────

export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: "info" | "warn" | "demo" | "danger";
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const map = {
    info: { cls: "bg-pine-50 text-pine-800 ring-pine-100", Icon: Info },
    warn: { cls: "bg-warn-50 text-warn ring-butter/40", Icon: AlertTriangle },
    demo: { cls: "bg-butter-50 text-[#6b4a00] ring-butter/50", Icon: FlaskConical },
    danger: { cls: "bg-danger-50 text-danger ring-danger/20", Icon: AlertTriangle },
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "note"} className={cx("flex gap-3 rounded-xl px-4 py-3 text-sm ring-1 ring-inset", map.cls, className)}>
      <map.Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div>
      </div>
    </div>
  );
}

// ── Layout helpers ────────────────────────────────────────────────────────

export function PageHeader({ eyebrow, title, children, actions }: { eyebrow?: string; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="display text-3xl leading-tight font-medium sm:text-4xl">{title}</h1>
        {children && <div className="mt-2 max-w-2xl text-ink-2">{children}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ children, className, as: As = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "aside" }) {
  return <As className={cx("rounded-2xl bg-card p-5 shadow-[var(--shadow-card)] ring-1 ring-line/70 sm:p-6", className)}>{children}</As>;
}

export function SectionTitle({ children, id, aside }: { children: ReactNode; id?: string; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 id={id} className="display text-xl font-medium sm:text-2xl">
        {children}
      </h2>
      {aside}
    </div>
  );
}

export function EmptyState({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-2 bg-card/60 px-6 py-12 text-center">
      {icon && <div className="mb-3 text-ink-3">{icon}</div>}
      <p className="display text-xl font-medium">{title}</p>
      {children && <div className="mt-2 max-w-md text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function DemoTag({ children = "Demo" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-butter-50 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#6b4a00] uppercase ring-1 ring-inset ring-butter/50">
      <FlaskConical aria-hidden className="size-3" />
      {children}
    </span>
  );
}

export function Dl({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cx("grid grid-cols-[minmax(0,auto)_1fr] gap-x-6 gap-y-2.5 text-sm", className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-ink-3">{k}</dt>
          <dd className="font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
