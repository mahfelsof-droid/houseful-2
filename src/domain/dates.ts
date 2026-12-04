/**
 * Date ranges use ISO calendar dates ("YYYY-MM-DD"), inclusive on both ends.
 * `end: null` means open-ended ("unlimited").
 */
export interface DateRange {
  start: string;
  end: string | null;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(s: string): boolean {
  if (!ISO.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function compareIso(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Inclusive overlap of two ranges, either of which may be open-ended. */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  const aEndsBeforeB = a.end !== null && a.end < b.start;
  const bEndsBeforeA = b.end !== null && b.end < a.start;
  return !aEndsBeforeB && !bEndsBeforeA;
}

/** True if `inner` lies entirely within `outer`. */
export function rangeContains(outer: DateRange, inner: DateRange): boolean {
  if (inner.start < outer.start) return false;
  if (outer.end === null) return true;
  if (inner.end === null) return false;
  return inner.end <= outer.end;
}

export function isValidRange(r: DateRange): boolean {
  return isIsoDate(r.start) && (r.end === null || (isIsoDate(r.end) && r.end >= r.start));
}

export function containsDate(r: DateRange, iso: string): boolean {
  return r.start <= iso && (r.end === null || iso <= r.end);
}

/** Whole months between two dates (rounded down), for minimum-stay checks. */
export function monthsBetween(start: string, end: string): number {
  const after = addDays(end, 1); // inclusive end: 1 Feb–31 Jul counts as 6 months
  const [y1, m1, d1] = start.split("-").map(Number);
  const [y2, m2, d2] = after.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "1 Feb 2027" — unambiguous for an international audience. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function formatRange(r: DateRange): string {
  if (r.end === null) return `From ${formatDate(r.start)}, open-ended`;
  return `${formatDate(r.start)} – ${formatDate(r.end)}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
