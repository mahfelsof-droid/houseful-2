import { z } from "zod";
import { DIMENSION_KEYS, DIMENSIONS } from "@/domain/preferences";
import { isIsoDate } from "@/domain/dates";

const isoDate = z.string().refine(isIsoDate, "Use a valid date (YYYY-MM-DD).");
const optionalIsoDate = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isIsoDate(v), "Use a valid date (YYYY-MM-DD).");

export const answerSchema = z.union([
  z.object({ kind: z.literal("flexible") }),
  z.object({ kind: z.literal("value"), value: z.number().int().min(0).max(3) }),
]);

export const preferencesSchema = z
  .object(Object.fromEntries(DIMENSION_KEYS.map((k) => [k, answerSchema.nullable().optional()])) as Record<
    (typeof DIMENSION_KEYS)[number],
    z.ZodOptional<z.ZodNullable<typeof answerSchema>>
  >)
  .superRefine((prefs, ctx) => {
    for (const k of DIMENSION_KEYS) {
      const a = prefs[k];
      if (a && a.kind === "value" && a.value >= DIMENSIONS[k].options.length) {
        ctx.addIssue({ code: "custom", path: [k], message: "Unknown option." });
      }
    }
  });

const PHOTO_MAX = 400_000; // ~300 KB image as data URL, resized client-side

export const profileSchema = z
  .object({
    firstName: z.string().trim().min(1, "Add your first name.").max(40),
    lastName: z.string().trim().min(1, "Add your last name.").max(60),
    photoUrl: z
      .string()
      .max(PHOTO_MAX, "That photo is too large.")
      .refine((v) => v === "" || /^data:image\/(png|jpe?g|webp);base64,/.test(v) || v.startsWith("/"), "Unsupported image.")
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    university: z.string().trim().min(2).max(120),
    homeUniversity: z
      .string()
      .trim()
      .max(120)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    subject: z.string().trim().min(2, "Add your subject.").max(120),
    studyLevel: z.enum(["bachelor", "master", "phd", "exchange_semester"]),
    studentStatus: z.enum(["regular", "exchange_incoming", "outgoing"]),
    arrivalDate: optionalIsoDate,
    departureDate: optionalIsoDate,
    budgetMaxChf: z.coerce.number().int().min(200).max(5000).optional().nullable(),
    intro: z.string().trim().max(600, "Keep it under 600 characters."),
    interests: z.array(z.string().trim().min(1).max(30)).max(12),
    languages: z.array(z.string().trim().min(1).max(30)).max(8).default([]),
    preferences: preferencesSchema,
  })
  .refine((p) => !p.arrivalDate || !p.departureDate || p.departureDate >= p.arrivalDate, {
    message: "Departure must be after arrival.",
    path: ["departureDate"],
  });
export type ProfileInput = z.input<typeof profileSchema>;

export const applicationSchema = z
  .object({
    periodId: z.string().min(1),
    startDate: isoDate,
    endDate: optionalIsoDate,
    intro: z.string().trim().min(20, "Write at least a couple of sentences (20+ characters).").max(1000),
    householdQuestion: z
      .string()
      .trim()
      .max(300)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
  })
  .refine((a) => !a.endDate || a.endDate >= a.startDate, { message: "End date must be after start date.", path: ["endDate"] });

export const messageSchema = z.object({
  conversationId: z.string().min(1),
  body: z.string().trim().min(1, "Write a message first.").max(2000),
});

export const viewingSchema = z.object({
  applicationId: z.string().min(1),
  mode: z.enum(["in_person", "video"]),
  scheduledAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time."),
});

const rulesSchema = z.object({
  smokingIndoors: z.enum(["no", "balcony", "yes", "unknown"]),
  overnightGuests: z.enum(["yes", "ask", "no", "unknown"]),
  pets: z.enum(["yes", "no", "unknown"]),
  quietHours: z
    .string()
    .trim()
    .max(40)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  other: z.array(z.string().trim().min(1).max(120)).max(10),
});

export const spaceSchema = z.object({
  name: z.string().trim().min(3).max(60),
  tagline: z.string().trim().min(3).max(120),
  description: z.string().trim().min(20, "Describe the household in a few sentences.").max(1500),
  street: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  postcode: z.string().trim().regex(/^\d{4}$/, "Swiss postcodes have four digits."),
  area: z.string().trim().min(2).max(60),
  flatSizeM2: z.coerce.number().int().min(10).max(1000).optional().nullable(),
  furnished: z.enum(["furnished", "partly", "unfurnished", "unknown"]),
  kitchenEquipped: z.boolean().nullable(),
  rules: rulesSchema,
  routines: z.array(z.string().trim().min(1).max(120)).max(10),
  amenities: z.array(z.string().trim().min(1).max(60)).max(20),
  neighbourhood: z.string().trim().max(600).default(""),
});

export const roomSchema = z.object({
  roomId: z.string().optional().nullable(),
  spaceId: z.string().min(1),
  name: z.string().trim().min(1).max(40),
  sizeM2: z.coerce.number().int().min(4).max(100).optional().nullable(),
  rentChf: z.coerce.number().int().min(100, "Rent looks too low.").max(5000, "Rent looks too high."),
  depositChf: z.coerce.number().int().min(0).max(15000).optional().nullable(),
  furnished: z.enum(["furnished", "partly", "unfurnished", "unknown"]),
  amenities: z.array(z.string().trim().min(1).max(60)).max(12),
  description: z.string().trim().max(400).default(""),
});

export const periodSchema = z
  .object({
    roomId: z.string().min(1),
    startDate: isoDate,
    endDate: optionalIsoDate,
    minStayMonths: z.coerce.number().int().min(1).max(36).optional().nullable(),
    kind: z.enum(["sublet", "permanent"]),
  })
  .refine((p) => !p.endDate || p.endDate >= p.startDate, { message: "End date must be after start date.", path: ["endDate"] });

export const signSchema = z.object({
  applicationId: z.string().min(1),
  typedName: z.string().trim().min(3, "Type your full name to sign.").max(80),
});

export const endMembershipSchema = z.object({
  membershipId: z.string().min(1),
  endDate: optionalIsoDate,
});

export const agreementTermsSchema = z
  .object({
    applicationId: z.string().min(1),
    rentChf: z.coerce.number().int().min(100, "Rent looks too low.").max(5000, "Rent looks too high."),
    depositChf: z.coerce.number().int().min(0, "Deposit cannot be negative.").max(15000, "Deposit looks too high."),
    startDate: isoDate,
    endDate: optionalIsoDate,
    noticeTerms: z.string().trim().min(5, "Add notice terms.").max(400),
    utilitiesIncluded: z.boolean(),
  })
  .refine((a) => !a.endDate || a.endDate >= a.startDate, { message: "End date must be after start date.", path: ["endDate"] });

export const startVerificationSchema = z.object({
  email: z.string().trim().email("Enter a valid university e-mail address.").max(120),
});

export const confirmVerificationSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit demo verification code."),
});

export const groupMemberSchema = z
  .object({
    userId: z.string().min(1),
    periodId: z.string().min(1),
    startDate: isoDate,
    endDate: optionalIsoDate,
  })
  .refine((a) => !a.endDate || a.endDate >= a.startDate, { message: "End date must be after start date.", path: ["endDate"] });

export const groupApplicationSchema = z
  .object({
    spaceId: z.string().min(1),
    members: z
      .array(groupMemberSchema)
      .min(2, "Choose at least 2 people and 2 places for a group request.")
      .max(4, "A group request can include at most 4 people."),
    intro: z.string().trim().min(20, "Write at least a couple of sentences (20+ characters).").max(1000),
    householdQuestion: z
      .string()
      .trim()
      .max(300)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
  })
  .superRefine((v, ctx) => {
    if (new Set(v.members.map((m) => m.userId)).size !== v.members.length) {
      ctx.addIssue({ code: "custom", path: ["members"], message: "Each group member must be a different person." });
    }
    if (new Set(v.members.map((m) => m.periodId)).size !== v.members.length) {
      ctx.addIssue({ code: "custom", path: ["members"], message: "Each group member needs a different place." });
    }
  });
