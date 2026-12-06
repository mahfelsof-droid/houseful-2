import { describe, it, expect } from "vitest";
import { freeIntervals, stayFit, conflictsWith } from "@/domain/occupancy";
import { rangesOverlap, monthsBetween, isIsoDate, formatDate } from "@/domain/dates";
import { canTransition, allowedTransitions, assertTransition, confirmationBlockers, TransitionError } from "@/domain/applications";
import { evaluatePlace, placePasses, rulesPass } from "@/domain/eligibility";

describe("dates", () => {
  it("handles inclusive and open-ended overlap", () => {
    expect(rangesOverlap({ start: "2027-02-01", end: "2027-07-31" }, { start: "2027-07-31", end: null })).toBe(true);
    expect(rangesOverlap({ start: "2027-02-01", end: "2027-07-31" }, { start: "2027-08-01", end: null })).toBe(false);
    expect(rangesOverlap({ start: "2027-02-01", end: null }, { start: "2030-01-01", end: "2030-01-02" })).toBe(true);
  });
  it("counts months inclusively", () => {
    expect(monthsBetween("2027-02-01", "2027-07-31")).toBe(6);
    expect(monthsBetween("2027-02-01", "2027-07-30")).toBe(5);
  });
  it("validates and formats dates", () => {
    expect(isIsoDate("2027-02-30")).toBe(false);
    expect(formatDate("2027-02-01")).toBe("1 Feb 2027");
  });
});

describe("occupancy", () => {
  const period = { start: "2027-01-01", end: "2027-12-31" };
  it("subtracts occupied ranges", () => {
    const free = freeIntervals(period, [{ start: "2027-03-01", end: "2027-05-31" }]);
    expect(free).toEqual([
      { start: "2027-01-01", end: "2027-02-28" },
      { start: "2027-06-01", end: "2027-12-31" },
    ]);
  });
  it("handles open-ended periods and occupants", () => {
    expect(freeIntervals({ start: "2027-01-01", end: null }, [{ start: "2027-06-01", end: null }])).toEqual([{ start: "2027-01-01", end: "2027-05-31" }]);
    expect(freeIntervals({ start: "2027-01-01", end: null }, [{ start: "2026-01-01", end: "2027-01-31" }])).toEqual([{ start: "2027-02-01", end: null }]);
    expect(freeIntervals(period, [{ start: "2026-01-01", end: null }])).toEqual([]);
  });
  it("classifies stay fit", () => {
    const free = [{ start: "2027-02-01", end: "2027-07-31" }];
    expect(stayFit(free, { start: "2027-02-01", end: "2027-07-31" })).toBe("full");
    expect(stayFit(free, { start: "2027-02-01", end: "2027-09-30" })).toBe("partial");
    expect(stayFit(free, { start: "2027-09-01", end: "2027-12-31" })).toBe("none");
    expect(stayFit(free, { start: "2027-02-01", end: null })).toBe("partial");
  });
  it("detects conflicts", () => {
    expect(conflictsWith({ start: "2027-02-01", end: "2027-07-31" }, [{ start: "2027-07-31", end: "2027-12-31" }])).toBe(true);
    expect(conflictsWith({ start: "2027-02-01", end: "2027-07-31" }, [{ start: "2027-08-01", end: null }])).toBe(false);
  });
});

describe("application state machine", () => {
  it("allows the happy path with the right actors", () => {
    expect(canTransition("submitted", "conversation", "host")).toBe(true);
    expect(canTransition("conversation", "accepted", "host")).toBe(true);
    expect(canTransition("accepted", "paperwork", "applicant")).toBe(true);
    expect(canTransition("paperwork", "confirmed", "host")).toBe(true);
  });
  it("blocks wrong actors and skipped steps", () => {
    expect(canTransition("submitted", "accepted", "applicant")).toBe(false);
    expect(canTransition("submitted", "confirmed", "host")).toBe(false);
    expect(canTransition("accepted", "confirmed", "host")).toBe(false);
    expect(canTransition("submitted", "withdrawn", "host")).toBe(false);
    expect(canTransition("declined", "accepted", "host")).toBe(false);
    expect(canTransition("declined", "conversation", "host")).toBe(true);
    expect(canTransition("declined", "conversation", "applicant")).toBe(false);
    expect(allowedTransitions("declined", "host")).toEqual(["conversation"]);
    expect(canTransition("confirmed", "withdrawn", "applicant")).toBe(false);
    expect(() => assertTransition("paperwork", "confirmed", "applicant")).toThrow(TransitionError);
  });
  it("keeps acceptance, consent, signatures and membership separate", () => {
    const blockers = confirmationBlockers({ subtenantSigned: true, mainTenantSigned: false, consent: "requested", documentsMissing: 1 });
    expect(blockers).toHaveLength(3);
    expect(confirmationBlockers({ subtenantSigned: true, mainTenantSigned: true, consent: "granted", documentsMissing: 0 })).toEqual([]);
    expect(confirmationBlockers({ subtenantSigned: true, mainTenantSigned: true, consent: "refused", documentsMissing: 0 })[0]).toMatch(/refused/);
  });
});

describe("eligibility (separate from compatibility)", () => {
  const place = { rentChf: 700, free: [{ start: "2027-02-01", end: "2027-07-31" }], furnished: "furnished" as const };
  it("filters by budget, dates and furnishing", () => {
    expect(placePasses(evaluatePlace(place, { maxRent: 650 }))).toBe(false);
    expect(placePasses(evaluatePlace(place, { maxRent: 700 }))).toBe(true);
    expect(placePasses(evaluatePlace(place, { stay: { start: "2027-09-01", end: null } }))).toBe(false);
    expect(placePasses(evaluatePlace({ ...place, furnished: "unknown" }, { furnishedOnly: true }))).toBe(false);
  });
  it("treats unknown house rules as not matching a rule filter", () => {
    const rules = { smokingIndoors: "unknown" as const, overnightGuests: "yes" as const, pets: "no" as const };
    expect(rulesPass(rules, { smokeFree: true })).toBe(false);
    expect(rulesPass({ ...rules, smokingIndoors: "balcony" }, { smokeFree: true })).toBe(true);
    expect(rulesPass(rules, { guestsWelcome: true })).toBe(true);
  });
});
