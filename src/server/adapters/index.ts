/**
 * Adapter boundaries for integrations that do NOT exist yet.
 *
 * Each interface has exactly one demo implementation that performs no
 * external call. Swap the implementation, not the call sites, when a real
 * provider is introduced. Nothing here claims verification, legal validity,
 * payment or delivery.
 */

// University verification (e.g. HSG e-mail / SWITCH edu-ID in future)
export type VerificationStatus = "unverified" | "pending" | "verified";

export interface UniversityVerificationResult {
  status: VerificationStatus;
  institution: string | null;
  domain: string | null;
  isDemo: boolean;
}

export interface UniversityVerifier {
  readonly name: string;
  readonly isDemo: boolean;
  recognisedInstitution(email: string): { domain: string; institution: string } | null;
  issueCode(userId: string, email: string): string;
  verifyCode(expected: string, submitted: string): boolean;
  status(record: { status: VerificationStatus; institutionLabel: string | null; domain: string | null } | null): UniversityVerificationResult;
}

const UNI_DOMAINS: Record<string, string> = {
  "student.unisg.ch": "University of St.Gallen (HSG)",
  "unisg.ch": "University of St.Gallen (HSG)",
  "ost.ch": "OST Eastern Switzerland University",
  "ethz.ch": "ETH Zurich",
  "student.ethz.ch": "ETH Zurich",
  "uzh.ch": "University of Zurich",
  "unibas.ch": "University of Basel",
  "epfl.ch": "EPFL",
  "unibe.ch": "University of Bern",
  "unil.ch": "University of Lausanne",
  "usi.ch": "USI Lugano",
  "unifr.ch": "University of Fribourg",
  "hslu.ch": "Lucerne University (HSLU)",
  "zhaw.ch": "ZHAW",
};

export const universityVerifier: UniversityVerifier = {
  name: "Demo university email code (no email sent)",
  isDemo: true,
  recognisedInstitution(email: string) {
    const at = email.trim().toLowerCase().lastIndexOf("@");
    if (at < 1) return null;
    const domain = email.trim().toLowerCase().slice(at + 1);
    if (UNI_DOMAINS[domain]) return { domain, institution: UNI_DOMAINS[domain] };
    for (const [k, label] of Object.entries(UNI_DOMAINS)) {
      if (domain.endsWith(`.${k}`)) return { domain, institution: label };
    }
    if (/\.edu(\.[a-z]{2})?$/.test(domain) || /\.ac\.[a-z]{2}$/.test(domain)) {
      return { domain, institution: `Partner university (${domain})` };
    }
    return null;
  },
  issueCode(userId: string, email: string) {
    let h = 2166136261;
    for (const ch of `${userId}:${email.trim().toLowerCase()}`) {
      h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    }
    return String(100000 + (Math.abs(h) % 900000));
  },
  verifyCode(expected: string, submitted: string) {
    return expected.trim() === submitted.trim();
  },
  status(record) {
    if (!record) return { status: "unverified", institution: null, domain: null, isDemo: true };
    return {
      status: record.status,
      institution: record.institutionLabel,
      domain: record.domain,
      isDemo: true,
    };
  },
};

// E-signature (e.g. a Swiss qualified e-signature provider in future)
export interface SignatureProvider {
  readonly name: string;
  readonly legallyBinding: false;
  /** Returns a record of a typed-name demo signature. */
  sign(input: { signerName: string; documentId: string }): { signedName: string; signedAt: string; method: "typed_name_demo" };
}
export const signatureProvider: SignatureProvider = {
  name: "Typed-name demo signature",
  legallyBinding: false,
  sign({ signerName }) {
    return { signedName: signerName.trim(), signedAt: new Date().toISOString(), method: "typed_name_demo" };
  },
};

// Payments: demo orders never charge anything.
export interface PaymentProvider {
  readonly name: string;
  authorise(amountChf: number): { reference: string; charged: false };
}
export const paymentProvider: PaymentProvider = {
  name: "No payment (demo order)",
  authorise() {
    return { reference: `DEMO-${Date.now().toString(36).toUpperCase()}`, charged: false };
  },
};

// Notifications: recorded in-app only; no e-mail/SMS/push is sent.
export interface Notifier {
  readonly name: string;
  notify(userId: string, text: string): void;
}
export const notifier: Notifier = {
  name: "In-app only (no e-mail sent)",
  notify() {
    /* intentionally a no-op: messages/timeline entries are the notification */
  },
};

// Maps: MapLibre GL + OpenFreeMap tiles (free, no key) on the client; coordinates from
// OpenStreetMap/Nominatim (data/geo.ts). Distances are straight-line; no routing provider is connected.
export const HSG_MAIN_BUILDING = { lat: 47.43, lng: 9.37222, label: "HSG campus (OpenStreetMap)" };
export const MAIN_STATION = { lat: 47.42325, lng: 9.36981, label: "St.Gallen main station (OpenStreetMap)" };

export function straightLineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
