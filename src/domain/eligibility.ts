/**
 * Eligibility = hard, factual criteria (budget, dates, furnishing, house rules).
 * Kept separate from lifestyle compatibility (matching.ts) on purpose: a
 * Space can be eligible and a poor fit, or a great fit and over budget.
 */
import type { DateRange } from "./dates";
import { stayFit, type FitKind } from "./occupancy";

export type Furnished = "furnished" | "partly" | "unfurnished" | "unknown";

export interface PlaceFacts {
  rentChf: number;
  free: DateRange[]; // free intervals of the availability period
  furnished: Furnished;
}

export interface SpaceRules {
  smokingIndoors: "no" | "balcony" | "yes" | "unknown";
  overnightGuests: "yes" | "ask" | "no" | "unknown";
  pets: "yes" | "no" | "unknown";
}

export interface EligibilityFilters {
  maxRent?: number | null;
  stay?: DateRange | null;
  furnishedOnly?: boolean;
  smokeFree?: boolean;
  guestsWelcome?: boolean;
  petsAllowed?: boolean;
}

export interface PlaceEligibility {
  withinBudget: boolean | null; // null = no budget filter
  dateFit: FitKind | null; // null = no dates filter
  furnishedOk: boolean;
}

export function evaluatePlace(place: PlaceFacts, f: EligibilityFilters): PlaceEligibility {
  return {
    withinBudget: f.maxRent ? place.rentChf <= f.maxRent : null,
    dateFit: f.stay ? stayFit(place.free, f.stay) : null,
    furnishedOk: !f.furnishedOnly || place.furnished === "furnished" || place.furnished === "partly",
  };
}

export function placePasses(e: PlaceEligibility): boolean {
  return e.withinBudget !== false && e.dateFit !== "none" && e.furnishedOk;
}

export function rulesPass(rules: SpaceRules, f: EligibilityFilters): boolean {
  if (f.smokeFree && rules.smokingIndoors !== "no" && rules.smokingIndoors !== "balcony") return false;
  if (f.guestsWelcome && rules.overnightGuests !== "yes") return false;
  if (f.petsAllowed && rules.pets !== "yes") return false;
  return true;
}
