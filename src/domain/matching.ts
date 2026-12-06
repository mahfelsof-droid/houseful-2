/**
 * Compatibility engine — deterministic, isolated and configurable.
 *
 * Scope: ONLY the seven household preference dimensions. Eligibility
 * (budget, dates, furnished, house rules) is handled separately in
 * `eligibility.ts`. No sensitive traits (religion, ethnicity, nationality,
 * gender, …) exist in the inputs, and none may be added here.
 *
 * Per dimension, for two people A and B:
 *   - either answer missing  → dimension is "unknown": excluded from the score
 *                              and from coverage. Missing data never helps.
 *   - either answer flexible → similarity 1.0 (flexible never counts as
 *                              disagreement) but the dimension's weight is
 *                              multiplied by `flexibleWeightFactor`, so a
 *                              flexible answer tells us less than a real match.
 *   - both concrete          → similarity = 1 − |a − b| / (options − 1)
 *
 * Score = Σ(weight·similarity) / Σ(weight) over counted dimensions, as 0–100.
 * A score is only produced when at least `minAnsweredDimensions` dimensions are
 * counted (answered by both, concretely or flexibly). Otherwise the result is
 * `insufficient`.
 *
 * Household compatibility = weighted mean of the individual scores against
 * each current resident with a score, plus the weakest individual match and
 * the per-dimension differences across the household.
 */
import { DIMENSIONS, DIMENSION_KEYS, type DimensionKey, type PreferenceAnswer, type PreferenceSet } from "./preferences";

export interface MatchingConfig {
  weights: Record<DimensionKey, number>;
  flexibleWeightFactor: number;
  minAnsweredDimensions: number;
  /** similarity ≥ this with both concrete → "strong overlap" */
  overlapThreshold: number;
  /** similarity ≤ this with both concrete → "worth discussing" */
  differenceThreshold: number;
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  weights: {
    smoking: 1.5,
    cleanliness: 1.3,
    quietHours: 1.3,
    guests: 1.0,
    social: 1.0,
    studyAtHome: 1.0,
    sharedMeals: 0.8,
  },
  flexibleWeightFactor: 0.5,
  minAnsweredDimensions: 4,
  overlapThreshold: 0.99,
  differenceThreshold: 0.34,
};

export type DimensionOutcome =
  | { key: DimensionKey; status: "unknown" }
  | { key: DimensionKey; status: "flexible"; similarity: 1; weight: number }
  | { key: DimensionKey; status: "compared"; similarity: number; weight: number; a: number; b: number };

export type PairResult =
  | {
      kind: "score";
      score: number; // 0–100, integer
      answered: number; // dimensions counted
      concrete: number; // dimensions where both gave a concrete answer
      confidence: "high" | "medium" | "low";
      overlaps: DimensionKey[];
      differences: DimensionKey[];
      dimensions: DimensionOutcome[];
    }
  | { kind: "insufficient"; answered: number; required: number; dimensions: DimensionOutcome[] };

function present(a: PreferenceAnswer | null | undefined): a is PreferenceAnswer {
  return a != null;
}

export function compareDimension(
  key: DimensionKey,
  a: PreferenceAnswer | null | undefined,
  b: PreferenceAnswer | null | undefined,
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG,
): DimensionOutcome {
  if (!present(a) || !present(b)) return { key, status: "unknown" };
  const weight = config.weights[key];
  if (a.kind === "flexible" || b.kind === "flexible") {
    return { key, status: "flexible", similarity: 1, weight: weight * config.flexibleWeightFactor };
  }
  const span = DIMENSIONS[key].options.length - 1;
  const similarity = span === 0 ? 1 : 1 - Math.abs(a.value - b.value) / span;
  return { key, status: "compared", similarity, weight, a: a.value, b: b.value };
}

export function compatibility(
  a: PreferenceSet,
  b: PreferenceSet,
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG,
): PairResult {
  const dimensions = DIMENSION_KEYS.map((k) => compareDimension(k, a[k], b[k], config));
  const counted = dimensions.filter((d) => d.status !== "unknown") as Exclude<DimensionOutcome, { status: "unknown" }>[];
  if (counted.length < config.minAnsweredDimensions) {
    return { kind: "insufficient", answered: counted.length, required: config.minAnsweredDimensions, dimensions };
  }
  const totalWeight = counted.reduce((s, d) => s + d.weight, 0);
  const weighted = counted.reduce((s, d) => s + d.weight * d.similarity, 0);
  const score = totalWeight === 0 ? 0 : Math.round((weighted / totalWeight) * 100);
  const compared = counted.filter((d) => d.status === "compared") as Extract<DimensionOutcome, { status: "compared" }>[];
  const concrete = compared.length;
  return {
    kind: "score",
    score,
    answered: counted.length,
    concrete,
    confidence: concrete >= 5 ? "high" : concrete >= 3 ? "medium" : "low",
    overlaps: compared.filter((d) => d.similarity >= config.overlapThreshold).map((d) => d.key),
    differences: compared.filter((d) => d.similarity <= config.differenceThreshold).map((d) => d.key),
    dimensions,
  };
}

export interface HouseholdMember {
  id: string;
  name: string;
  preferences: PreferenceSet;
}

export type HouseholdResult =
  | {
      kind: "score";
      score: number; // weighted mean of individual scores
      lowest: { id: string; name: string; score: number };
      scoredMembers: number;
      totalMembers: number;
      individual: { id: string; name: string; result: PairResult }[];
      /** dimensions where the applicant strongly overlaps with every scored resident who answered */
      overlaps: DimensionKey[];
      /** dimensions with a notable difference to at least one resident, with who */
      differences: { key: DimensionKey; with: string[] }[];
    }
  | {
      kind: "insufficient";
      reason: "no-residents" | "applicant-incomplete" | "residents-incomplete";
      totalMembers: number;
      individual: { id: string; name: string; result: PairResult }[];
    };

export function householdCompatibility(
  applicant: PreferenceSet,
  members: HouseholdMember[],
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG,
): HouseholdResult {
  const individual = members.map((m) => ({ id: m.id, name: m.name, result: compatibility(applicant, m.preferences, config) }));
  if (members.length === 0) return { kind: "insufficient", reason: "no-residents", totalMembers: 0, individual };

  const applicantAnswered = DIMENSION_KEYS.filter((k) => applicant[k] != null).length;
  if (applicantAnswered < config.minAnsweredDimensions) {
    return { kind: "insufficient", reason: "applicant-incomplete", totalMembers: members.length, individual };
  }
  const scored = individual.filter((i) => i.result.kind === "score") as {
    id: string;
    name: string;
    result: Extract<PairResult, { kind: "score" }>;
  }[];
  if (scored.length === 0) {
    return { kind: "insufficient", reason: "residents-incomplete", totalMembers: members.length, individual };
  }
  // Weight each individual score by how many dimensions it rests on.
  const totalAnswered = scored.reduce((s, i) => s + i.result.answered, 0);
  const score = Math.round(scored.reduce((s, i) => s + i.result.score * i.result.answered, 0) / totalAnswered);
  const lowest = scored.reduce((lo, i) => (i.result.score < lo.result.score ? i : lo), scored[0]);

  const overlaps = DIMENSION_KEYS.filter((k) => {
    const withAnswer = scored.filter((i) => i.result.dimensions.find((d) => d.key === k)?.status === "compared");
    return withAnswer.length > 0 && withAnswer.every((i) => i.result.overlaps.includes(k));
  });
  const differences = DIMENSION_KEYS.map((k) => ({
    key: k,
    with: scored.filter((i) => i.result.differences.includes(k)).map((i) => i.name),
  })).filter((d) => d.with.length > 0);

  return {
    kind: "score",
    score,
    lowest: { id: lowest.id, name: lowest.name, score: lowest.result.score },
    scoredMembers: scored.length,
    totalMembers: members.length,
    individual,
    overlaps,
    differences,
  };
}

export function scoreLabel(score: number): string {
  if (score >= 85) return "Great fit";
  if (score >= 70) return "Good fit";
  if (score >= 55) return "Some differences";
  return "Different habits";
}

export type GroupHouseholdResult =
  | {
      kind: "score";
      score: number;
      lowestMember: { id: string; name: string; score: number };
      perMember: { id: string; name: string; result: HouseholdResult }[];
    }
  | {
      kind: "insufficient";
      perMember: { id: string; name: string; result: HouseholdResult }[];
    };

export function groupHouseholdCompatibility(
  applicants: HouseholdMember[],
  residents: HouseholdMember[],
  config: MatchingConfig = DEFAULT_MATCHING_CONFIG,
): GroupHouseholdResult {
  const perMember = applicants.map((a) => ({
    id: a.id,
    name: a.name,
    result: householdCompatibility(a.preferences, residents, config),
  }));
  const scored = perMember.filter((m) => m.result.kind === "score") as {
    id: string;
    name: string;
    result: Extract<HouseholdResult, { kind: "score" }>;
  }[];
  if (scored.length === 0) return { kind: "insufficient", perMember };
  const score = Math.round(scored.reduce((s, m) => s + m.result.score, 0) / scored.length);
  const lowest = scored.reduce((lo, m) => (m.result.score < lo.result.score ? m : lo), scored[0]);
  return {
    kind: "score",
    score,
    lowestMember: { id: lowest.id, name: lowest.name, score: lowest.result.score },
    perMember,
  };
}
