import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "@/lib/format";

/** Accessible link-based pagination control preserving search params. */
export function Pagination({
  page,
  totalPages,
  hrefForPage,
  totalItems,
  itemLabel = "results",
}: {
  page: number;
  totalPages: number;
  hrefForPage: (page: number) => string;
  totalItems: number;
  itemLabel?: string;
}) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
  return (
    <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
      <p className="text-xs font-medium text-ink-3">
        Page {page} of {totalPages} · {totalItems} {itemLabel}
      </p>
      <ul className="flex items-center gap-1.5">
        <li>
          {page > 1 ? (
            <Link
              href={hrefForPage(page - 1)}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-card px-3 text-xs font-bold text-ink ring-1 ring-line hover:ring-ink-3"
            >
              <ChevronLeft aria-hidden className="size-3.5" /> Prev
            </Link>
          ) : (
            <span aria-disabled="true" className="inline-flex h-9 items-center gap-1 rounded-full bg-paper-2 px-3 text-xs font-bold text-ink-3 opacity-60">
              <ChevronLeft aria-hidden className="size-3.5" /> Prev
            </span>
          )}
        </li>
        {pages.map((p) => (
          <li key={p}>
            <Link
              href={hrefForPage(p)}
              aria-current={p === page ? "page" : undefined}
              className={cx(
                "inline-flex size-9 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors",
                p === page ? "bg-ink text-white" : "bg-card text-ink-2 ring-1 ring-line hover:ring-ink-3",
              )}
            >
              {p}
            </Link>
          </li>
        ))}
        <li>
          {page < totalPages ? (
            <Link
              href={hrefForPage(page + 1)}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-card px-3 text-xs font-bold text-ink ring-1 ring-line hover:ring-ink-3"
            >
              Next <ChevronRight aria-hidden className="size-3.5" />
            </Link>
          ) : (
            <span aria-disabled="true" className="inline-flex h-9 items-center gap-1 rounded-full bg-paper-2 px-3 text-xs font-bold text-ink-3 opacity-60">
              Next <ChevronRight aria-hidden className="size-3.5" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
