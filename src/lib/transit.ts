import data from "@data/transit.json";

/** Typical weekday-morning trip to the HSG campus stop (timetable snapshot, see data/transit.json). */
export interface Commute {
  mode: "bus" | "walk";
  minutes: number;
  walkOnlyMin: number;
  bus: null | { totalMin: number; walkToStopMin: number; rideMin: number; fromStop: string; toStop: string; lines: string[]; transfers: number; firstDeparture: string | null };
  approximate: boolean;
}

type Raw = { totalMin: number | null; walkOnlyMin: number; precision: string; walkToStopMin?: number; rideMin?: number; fromStop?: string; toStop?: string; lines?: string[]; transfers?: number; firstDeparture?: string | null };
const SPACES = data.spaces as Record<string, Raw>;
export const TRANSIT_META = { source: data.source, queriedOn: data.queriedOn, timetableFor: data.timetableFor, assumptions: data.assumptions };

export function commuteFor(slug: string): Commute | null {
  const r = SPACES[slug];
  if (!r) return null;
  const bus =
    r.totalMin != null
      ? { totalMin: r.totalMin, walkToStopMin: r.walkToStopMin!, rideMin: r.rideMin!, fromStop: r.fromStop!, toStop: r.toStop!, lines: r.lines ?? [], transfers: r.transfers ?? 0, firstDeparture: r.firstDeparture ?? null }
      : null;
  // Prefer walking when it is about as fast as the bus.
  const walk = !bus || r.walkOnlyMin <= bus.totalMin + 2;
  return { mode: walk ? "walk" : "bus", minutes: walk ? r.walkOnlyMin : bus!.totalMin, walkOnlyMin: r.walkOnlyMin, bus, approximate: r.precision === "area" };
}

/** "B5" → "Bus 5" */
export function lineLabel(code: string) {
  const m = /^([A-Z]+)(\d+.*)$/.exec(code);
  if (!m) return code;
  return `${m[1] === "B" ? "Bus" : m[1] === "T" ? "Tram" : m[1]} ${m[2]}`;
}

export function liveTimetableUrl(from: string, to: string) {
  return `https://fahrplan.search.ch/?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
}
