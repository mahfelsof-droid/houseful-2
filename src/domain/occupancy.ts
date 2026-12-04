/**
 * Occupancy over time.
 *
 * A Room is physical. An AvailabilityPeriod ("place" in the UI) says when a
 * room is offered. Memberships say who occupies a room over which dates.
 * Free time for a place = its period minus overlapping occupied ranges.
 */
import { addDays, rangesOverlap, rangeContains, containsDate, type DateRange } from "./dates";

/** Subtract occupied ranges from a period, returning the free sub-ranges. */
export function freeIntervals(period: DateRange, occupied: DateRange[]): DateRange[] {
  const relevant = occupied
    .filter((o) => rangesOverlap(period, o))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const free: DateRange[] = [];
  let cursor: string | null = period.start; // null => nothing left
  for (const occ of relevant) {
    if (cursor === null) break;
    if (occ.start > cursor) {
      const gapEnd = addDays(occ.start, -1);
      const end = period.end !== null && period.end < gapEnd ? period.end : gapEnd;
      if (end >= cursor) free.push({ start: cursor, end });
    }
    if (occ.end === null) {
      cursor = null;
    } else {
      const next = addDays(occ.end, 1);
      if (next > cursor) cursor = next;
    }
    if (cursor !== null && period.end !== null && cursor > period.end) cursor = null;
  }
  if (cursor !== null) free.push({ start: cursor, end: period.end });
  return free;
}

export type FitKind = "full" | "partial" | "none";

/** How well a requested stay fits into free intervals of a place. */
export function stayFit(free: DateRange[], wanted: DateRange): FitKind {
  if (free.some((f) => rangeContains(f, wanted))) return "full";
  if (free.some((f) => rangesOverlap(f, wanted))) return "partial";
  return "none";
}

/** Is there a conflict between a proposed occupancy and existing ones? */
export function conflictsWith(proposed: DateRange, existing: DateRange[]): boolean {
  return existing.some((e) => rangesOverlap(proposed, e));
}

export function occupiedOn(occupied: DateRange[], iso: string): boolean {
  return occupied.some((o) => containsDate(o, iso));
}
