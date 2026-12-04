/**
 * The seven household preference dimensions.
 *
 * Every dimension is an ordered scale: neighbouring options are "close", the
 * two ends are "far apart". Each dimension also accepts `flexible`
 * ("no preference / I adapt") and may be left unanswered (`null`).
 */

export const DIMENSION_KEYS = [
  "cleanliness",
  "quietHours",
  "social",
  "guests",
  "smoking",
  "studyAtHome",
  "sharedMeals",
] as const;

export type DimensionKey = (typeof DIMENSION_KEYS)[number];

export interface DimensionDef {
  key: DimensionKey;
  label: string;
  question: string;
  /** Ordered options, lowest → highest. */
  options: readonly string[];
  /** Short words used when explaining overlaps/differences. */
  noun: string;
}

export const DIMENSIONS: Record<DimensionKey, DimensionDef> = {
  cleanliness: {
    key: "cleanliness",
    label: "Cleanliness",
    noun: "tidiness",
    question: "How tidy should shared spaces be?",
    options: ["Relaxed", "Tidy-ish", "Tidy", "Spotless"],
  },
  quietHours: {
    key: "quietHours",
    label: "Sleep & quiet hours",
    noun: "quiet hours",
    question: "When does the flat usually go quiet?",
    options: ["Night owl, after 01:00", "Around midnight", "Around 23:00", "Early, by 22:00"],
  },
  social: {
    key: "social",
    label: "Social atmosphere",
    noun: "social atmosphere",
    question: "What kind of household do you want?",
    options: ["Private, own rhythm", "Friendly but independent", "Social", "Like a small family"],
  },
  guests: {
    key: "guests",
    label: "Guests",
    noun: "guests",
    question: "How often are guests over?",
    options: ["Rarely", "Sometimes", "Often", "Very often, incl. overnight"],
  },
  smoking: {
    key: "smoking",
    label: "Smoking",
    noun: "smoking",
    question: "Smoking at home?",
    options: ["Not at all", "Outside / balcony only", "Fine indoors"],
  },
  studyAtHome: {
    key: "studyAtHome",
    label: "Studying at home",
    noun: "studying at home",
    question: "How much do you study at home?",
    options: ["Rarely, I use the library", "Sometimes", "Often", "Mostly at home"],
  },
  sharedMeals: {
    key: "sharedMeals",
    label: "Shared meals & activities",
    noun: "shared meals",
    question: "How often would you cook or do things together?",
    options: ["Rarely", "Now and then", "Weekly", "Several times a week"],
  },
};

/**
 * One answer. `value` is an index into DIMENSIONS[key].options.
 * - { kind: "value", value }  → a concrete preference
 * - { kind: "flexible" }      → explicitly "no preference / flexible"
 * - null / absent            → not answered
 */
export type PreferenceAnswer = { kind: "value"; value: number } | { kind: "flexible" };
export type PreferenceSet = Partial<Record<DimensionKey, PreferenceAnswer | null>>;

export function describeAnswer(key: DimensionKey, answer: PreferenceAnswer | null | undefined): string {
  if (!answer) return "Not answered";
  if (answer.kind === "flexible") return "Flexible";
  return DIMENSIONS[key].options[answer.value] ?? "Not answered";
}

export function isValidAnswer(key: DimensionKey, answer: PreferenceAnswer): boolean {
  if (answer.kind === "flexible") return true;
  return Number.isInteger(answer.value) && answer.value >= 0 && answer.value < DIMENSIONS[key].options.length;
}
