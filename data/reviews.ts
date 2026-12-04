/**
 * SAMPLE reviews between FICTIONAL people (labelled "Sample · fictional" in the app).
 * Person reviews are composed deterministically from the subject's own habits and
 * interests, so they stay consistent with their profile. Space reviews exist only for
 * the two fully fictional households — never for Spaces based on real listings.
 */
import type { SeedPerson } from "./people";

const h = (s: string) => [...s].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const pick = <T,>(arr: T[], seed: string) => arr[h(seed) % arr.length];

export function composePersonReview(subject: SeedPerson, authorKey: string): { rating: number; body: string; tags: string[] } {
  const p = subject.prefs; // cleanliness, quietHours, social, guests, smoking, studyAtHome, sharedMeals
  const n = (i: number) => (p[i] === "-" || p[i] === "f" ? null : Number(p[i]));
  const traits: string[] = [];
  const tags: string[] = [];
  const clean = n(0);
  if (clean != null && clean >= 2) {
    traits.push("always leaves the kitchen spotless");
    tags.push("Tidy");
  } else if (clean != null) traits.push("is relaxed about tidying but never skips a turn on the rota");
  const quiet = n(1);
  if (quiet != null && quiet >= 2) {
    traits.push("keeps evenings calm, which made exam weeks easy");
    tags.push("Respects quiet hours");
  } else if (quiet != null) traits.push("is a night owl, but headphones go on after 23:00");
  const cooks = subject.interests.some((i) => /cook|bak/i.test(i));
  if (cooks) {
    traits.push(subject.interests.some((i) => /bak/i.test(i)) ? "bakes something for the flat most Sundays" : "cooks big dinners and shares generously");
    tags.push("Great cook");
  }
  const meals = n(6);
  if (meals != null && meals >= 2) {
    traits.push("organises the shared dinners");
    tags.push("Fun to live with");
  }
  const social = n(2);
  if (social != null && social <= 1) traits.push("is friendly while giving everyone their own space");
  if (tags.length < 2) tags.push(pick(["Good communicator", "Reliable with bills", "Helpful", "Considerate with guests"], subject.key + authorKey));
  const first = subject.firstName;
  const [a, b] = traits.length >= 2 ? [traits[h(authorKey) % traits.length], traits[(h(authorKey) + 1) % traits.length]] : [traits[0] ?? "is easy to live with", "is always up for a chat in the kitchen"];
  const closer = pick(
    [
      "Would happily live together again.",
      "Bills and the cleaning rota were never an issue.",
      "A really easy flatmate to share a home with.",
      "Exactly the kind of person you hope to find in a flat share.",
      "Communication was always clear and friendly.",
    ],
    authorKey + subject.key,
  );
  const rating = h(authorKey + subject.key) % 5 === 0 ? 4 : 5;
  return { rating, body: `${first} ${a}, and ${b === a ? "is always up for a chat in the kitchen" : b}. ${closer}`, tags: [...new Set(tags)].slice(0, 3) };
}

export const SPACE_REVIEWS: { space: string; author: string; rating: number; aspects: { household: number; condition: number; value: number }; body: string }[] = [
  {
    space: "rosenberg-five",
    author: "marco",
    rating: 5,
    aspects: { household: 5, condition: 4, value: 5 },
    body: "Sunday dinners are the highlight of my week. The flat is bright, the kitchen is big enough for five, and the climb up Rosenberg means you're ten steps from campus.",
  },
  {
    space: "rosenberg-five",
    author: "aiko",
    rating: 5,
    aspects: { household: 5, condition: 4, value: 4 },
    body: "As an exchange student I worried about finding people — this household made me feel at home from week one. The radiators are old, but everything gets fixed quickly.",
  },
  {
    space: "noahs-semester-sublet",
    author: "clara",
    rating: 4,
    aspects: { household: 5, condition: 4, value: 4 },
    body: "Calm flat with a sunny balcony and a sensible cleaning-zone system. Walls are a bit thin, so quiet hours actually matter here.",
  },
  {
    space: "noahs-semester-sublet",
    author: "yusuf",
    rating: 4,
    aspects: { household: 4, condition: 4, value: 5 },
    body: "Good value for St.Gallen and easy to get into town. Shared grocery orders on Mondays save a lot of money.",
  },
];
