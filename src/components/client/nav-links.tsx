"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Heart, Inbox, MessageCircle, User, Building2, PackageOpen } from "lucide-react";
import { cx } from "@/lib/format";

const ICONS = { discover: Compass, saved: Heart, requests: Inbox, messages: MessageCircle, profile: User, host: Building2, arrival: PackageOpen };
export type NavKey = keyof typeof ICONS;
export interface NavItem {
  key: NavKey;
  href: string;
  label: string;
  badge?: number;
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/spaces");
  return pathname === href || pathname.startsWith(href + "/");
}

export function DesktopNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {items.map((it) => {
        const active = isActive(pathname, it.href);
        return (
          <Link
            key={it.key}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "relative inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors",
              active ? "bg-ink text-white" : "text-ink-2 hover:bg-paper-2 hover:text-ink",
            )}
          >
            {it.label}
            {!!it.badge && (
              <span className={cx("min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-bold tabular-nums", active ? "bg-white text-ink" : "bg-clay text-white")}>
                {it.badge}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileTabBar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="grid grid-cols-5">
        {items.map((it) => {
          const Icon = ICONS[it.key];
          const active = isActive(pathname, it.href);
          return (
            <li key={it.key}>
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={cx("relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold", active ? "text-pine" : "text-ink-3")}
              >
                <Icon aria-hidden className={cx("size-[22px]", active && "fill-pine-50")} strokeWidth={active ? 2.2 : 1.8} />
                {it.label}
                {!!it.badge && (
                  <span className="absolute top-2 left-1/2 ml-2 min-w-4 rounded-full bg-clay px-1 text-center text-[10px] leading-4 font-bold text-white">
                    {it.badge}
                    <span className="sr-only"> unread</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
