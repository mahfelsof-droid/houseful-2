/**
 * Join-request state machine.
 *
 *   submitted ──► conversation ──► accepted ──► paperwork ──► confirmed
 *       │              │              │              │
 *       ├──► declined ◄┘              │              │
 *       └──► withdrawn ◄──────────────┴──────────────┘
 *
 * - `accepted` is the main tenant's decision only. It does NOT grant
 *   membership, landlord consent or signatures.
 * - `confirmed` additionally requires (checked by `confirmationBlockers`):
 *   both demo signatures, (simulated) landlord consent granted, required
 *   documents provided, and no overlapping occupancy for the room.
 * - Only `confirmed` creates a membership (and household chat access).
 */

export const APPLICATION_STATUSES = [
  "submitted",
  "conversation",
  "accepted",
  "paperwork",
  "confirmed",
  "declined",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type Actor = "applicant" | "host" | "system";

export const ACTIVE_STATUSES: readonly ApplicationStatus[] = ["submitted", "conversation", "accepted", "paperwork"];
/** Statuses that hold a room for the requested dates (prevent double-accepting). */
export const HOLDING_STATUSES: readonly ApplicationStatus[] = ["accepted", "paperwork", "confirmed"];
export const CLOSED_STATUSES: readonly ApplicationStatus[] = ["declined", "withdrawn"];
export const TERMINAL_STATUSES: readonly ApplicationStatus[] = ["confirmed", "withdrawn"];

interface Transition {
  from: ApplicationStatus;
  to: ApplicationStatus;
  by: Actor[];
}

const TRANSITIONS: Transition[] = [
  { from: "submitted", to: "conversation", by: ["host", "system"] },
  { from: "submitted", to: "accepted", by: ["host"] },
  { from: "submitted", to: "declined", by: ["host"] },
  { from: "submitted", to: "withdrawn", by: ["applicant"] },
  { from: "conversation", to: "accepted", by: ["host"] },
  { from: "conversation", to: "declined", by: ["host"] },
  { from: "conversation", to: "withdrawn", by: ["applicant"] },
  { from: "declined", to: "conversation", by: ["host"] },
  { from: "accepted", to: "paperwork", by: ["host", "applicant", "system"] },
  { from: "accepted", to: "withdrawn", by: ["applicant"] },
  { from: "paperwork", to: "confirmed", by: ["host"] },
  { from: "paperwork", to: "withdrawn", by: ["applicant"] },
];

export function canTransition(from: ApplicationStatus, to: ApplicationStatus, by: Actor): boolean {
  return TRANSITIONS.some((t) => t.from === from && t.to === to && t.by.includes(by));
}

export function allowedTransitions(from: ApplicationStatus, by: Actor): ApplicationStatus[] {
  return TRANSITIONS.filter((t) => t.from === from && t.by.includes(by)).map((t) => t.to);
}

export class TransitionError extends Error {
  constructor(
    public readonly from: ApplicationStatus,
    public readonly to: ApplicationStatus,
    public readonly by: Actor,
  ) {
    super(`A ${by} cannot move a request from "${from}" to "${to}".`);
    this.name = "TransitionError";
  }
}

export function assertTransition(from: ApplicationStatus, to: ApplicationStatus, by: Actor): void {
  if (!canTransition(from, to, by)) throw new TransitionError(from, to, by);
}

export function isActive(status: ApplicationStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

export function isClosed(status: ApplicationStatus): boolean {
  return CLOSED_STATUSES.includes(status);
}

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  submitted: "Request sent",
  conversation: "In conversation",
  accepted: "Accepted by main tenant",
  paperwork: "Paperwork",
  confirmed: "Move-in confirmed",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

/** The ordered happy path, for progress displays. */
export const HAPPY_PATH: ApplicationStatus[] = ["submitted", "conversation", "accepted", "paperwork", "confirmed"];

// ── Paperwork ───────────────────────────────────────────────────────────────

export type ConsentStatus = "not_requested" | "requested" | "granted" | "refused";

export interface PaperworkState {
  subtenantSigned: boolean;
  mainTenantSigned: boolean;
  consent: ConsentStatus;
  documentsMissing: number;
}

/** Human-readable reasons why a request cannot be confirmed yet (empty = ready). */
export function confirmationBlockers(p: PaperworkState): string[] {
  const out: string[] = [];
  if (p.consent !== "granted") {
    out.push(
      p.consent === "refused"
        ? "The landlord refused consent (simulated)."
        : "Landlord consent has not been granted yet (simulated).",
    );
  }
  if (p.documentsMissing > 0) out.push(`${p.documentsMissing} required document(s) still missing.`);
  if (!p.subtenantSigned) out.push("The incoming student has not signed the demo agreement.");
  if (!p.mainTenantSigned) out.push("The main tenant has not signed the demo agreement.");
  return out;
}
