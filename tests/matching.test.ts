import { describe, it, expect } from "vitest";
import { compatibility, householdCompatibility, DEFAULT_MATCHING_CONFIG, type MatchingConfig } from "@/domain/matching";
import type { PreferenceSet } from "@/domain/preferences";
import { parsePrefs } from "@/server/seed/seed";

const P = (code: string): PreferenceSet => Object.fromEntries(parsePrefs(code).map((p) => [p.dimension, p.answer]));

describe("compatibility", () => {
  it("scores identical concrete answers at 100 with high confidence", () => {
    const r = compatibility(P("2221012"), P("2221012"));
    expect(r.kind).toBe("score");
    if (r.kind !== "score") return;
    expect(r.score).toBe(100);
    expect(r.confidence).toBe("high");
    expect(r.overlaps).toHaveLength(7);
    expect(r.differences).toHaveLength(0);
  });

  it("is deterministic and symmetric", () => {
    const a = P("2321022");
    const b = P("1013031");
    const r1 = compatibility(a, b);
    const r2 = compatibility(b, a);
    const r3 = compatibility(a, b);
    expect(r1).toEqual(r3);
    expect(r1.kind === "score" && r2.kind === "score" && r1.score === r2.score).toBe(true);
  });

  it("never treats a flexible answer as disagreement", () => {
    const strict = P("0000000");
    const flexibleOnFar = P("3f3f2f3"); // far apart except where flexible
    const allFar = P("3333233");
    const a = compatibility(strict, flexibleOnFar);
    const b = compatibility(strict, allFar);
    expect(a.kind).toBe("score");
    expect(b.kind).toBe("score");
    if (a.kind !== "score" || b.kind !== "score") return;
    expect(a.score).toBeGreaterThan(b.score);
    // flexible dimensions are not listed as differences
    expect(a.differences).not.toContain("quietHours");
    expect(a.differences).not.toContain("guests");
    expect(a.differences).not.toContain("studyAtHome");
  });

  it("does not let missing answers inflate the score", () => {
    const base = P("0000000");
    const partialMatch = P("00-----"); // only 2 answered, both identical
    const r = compatibility(base, partialMatch);
    expect(r.kind).toBe("insufficient"); // 2 < minAnsweredDimensions
    // With enough answers, a missing dimension is excluded, not counted as agreement:
    const withGap = compatibility(P("0000330"), P("0000-3-"));
    const fullDisagree = compatibility(P("0000330"), P("0000030"));
    expect(withGap.kind === "score" && fullDisagree.kind === "score").toBe(true);
    if (withGap.kind === "score") expect(withGap.answered).toBe(5);
  });

  it("returns insufficient information below the configured threshold", () => {
    const r = compatibility(P("1-1-1--"), P("1111111"));
    expect(r.kind).toBe("insufficient");
    if (r.kind === "insufficient") {
      expect(r.answered).toBe(3);
      expect(r.required).toBe(DEFAULT_MATCHING_CONFIG.minAnsweredDimensions);
    }
  });

  it("flags opposite smoking answers as a difference worth discussing", () => {
    const r = compatibility(P("2221012"), P("2221212"));
    expect(r.kind === "score" && r.differences.includes("smoking")).toBe(true);
  });

  it("respects configurable weights", () => {
    const a = P("0000000");
    const b = P("3000000"); // differs only on cleanliness
    const heavy: MatchingConfig = { ...DEFAULT_MATCHING_CONFIG, weights: { ...DEFAULT_MATCHING_CONFIG.weights, cleanliness: 10 } };
    const light: MatchingConfig = { ...DEFAULT_MATCHING_CONFIG, weights: { ...DEFAULT_MATCHING_CONFIG.weights, cleanliness: 0.1 } };
    const rh = compatibility(a, b, heavy);
    const rl = compatibility(a, b, light);
    expect(rh.kind === "score" && rl.kind === "score" && rh.score < rl.score).toBe(true);
  });
});

describe("householdCompatibility", () => {
  it("averages individual scores and reports the lowest", () => {
    const me = P("2221012");
    const r = householdCompatibility(me, [
      { id: "a", name: "A", preferences: P("2221012") },
      { id: "b", name: "B", preferences: P("0003230") },
    ]);
    expect(r.kind).toBe("score");
    if (r.kind !== "score") return;
    expect(r.lowest.id).toBe("b");
    expect(r.score).toBeLessThan(100);
    expect(r.score).toBeGreaterThan(r.lowest.score);
    expect(r.differences.length).toBeGreaterThan(0);
  });

  it("skips residents with too little information and says so when none remain", () => {
    const me = P("2221012");
    const r = householdCompatibility(me, [{ id: "x", name: "X", preferences: P("2------") }]);
    expect(r.kind).toBe("insufficient");
    if (r.kind === "insufficient") expect(r.reason).toBe("residents-incomplete");
  });

  it("reports an incomplete applicant", () => {
    const r = householdCompatibility(P("2------"), [{ id: "a", name: "A", preferences: P("2221012") }]);
    expect(r.kind === "insufficient" && r.reason === "applicant-incomplete").toBe(true);
  });

  it("handles an empty household", () => {
    expect(householdCompatibility(P("2221012"), []).kind).toBe("insufficient");
  });
});
