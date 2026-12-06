export { formatDate, formatRange } from "@/domain/dates";

const chf = new Intl.NumberFormat("de-CH", { maximumFractionDigits: 0 });

/** "CHF 1’500" — Swiss thousands separator. */
export function money(n: number | null | undefined): string {
  if (n == null) return "—";
  return `CHF ${chf.format(n)}`;
}

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Timestamp in St.Gallen local time, e.g. "18 Nov, 19:02". */
export function formatTimestamp(iso: string, withYear = false): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Zurich",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${MONTHS[Number(get("month")) - 1]}${withYear ? ` ${get("year")}` : ""}, ${get("hour")}:${get("minute")}`;
}

export const STUDY_LEVEL: Record<string, string> = {
  bachelor: "Bachelor",
  master: "Master",
  phd: "PhD",
  exchange_semester: "Exchange semester",
};

export const STUDENT_STATUS: Record<string, string> = {
  regular: "Regular HSG student",
  exchange_incoming: "Incoming exchange student",
  outgoing: "Leaving on exchange",
};

export const FURNISHED: Record<string, string> = {
  furnished: "Furnished",
  partly: "Partly furnished",
  unfurnished: "Unfurnished",
  unknown: "Furnishing not stated",
};
