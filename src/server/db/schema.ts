import { sqliteTable, text, integer, real, primaryKey, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { PreferenceAnswer } from "@/domain/preferences";

const id = () => text("id").primaryKey();
const createdAt = () => text("created_at").notNull();

// ── People ─────────────────────────────────────────────────────────────────

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull(), // private; demo addresses only
  kind: text("kind", { enum: ["demo_persona", "demo_fictional", "demo_new"] }).notNull(),
  createdAt: createdAt(),
});

export const profiles = sqliteTable("profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(), // public views show only the initial
  photoUrl: text("photo_url"), // data URL (uploaded) or /public path; null → monogram
  university: text("university").notNull(),
  homeUniversity: text("home_university"), // exchange students
  subject: text("subject").notNull(),
  studyLevel: text("study_level", { enum: ["bachelor", "master", "phd", "exchange_semester"] }).notNull(),
  studentStatus: text("student_status", { enum: ["regular", "exchange_incoming", "outgoing"] }).notNull(),
  arrivalDate: text("arrival_date"), // private: shown to hosts only inside a request
  departureDate: text("departure_date"),
  budgetMaxChf: integer("budget_max_chf"), // private
  intro: text("intro").notNull().default(""),
  interests: text("interests", { mode: "json" }).$type<string[]>().notNull().default([]),
  languages: text("languages", { mode: "json" }).$type<string[]>().notNull().default([]),
  onboardedAt: text("onboarded_at"),
  provenance: text("provenance", { enum: ["fictional_seed", "user_entered"] }).notNull(),
  updatedAt: text("updated_at").notNull(),
});

/** One row per answered dimension. Missing row = not answered. */
export const preferences = sqliteTable(
  "preferences",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dimension: text("dimension").notNull(),
    answer: text("answer", { mode: "json" }).$type<PreferenceAnswer>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dimension] })],
);

/** University verification record (demo email-code flow behind UniversityVerifier adapter). */
export const universityVerifications = sqliteTable("university_verifications", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["unverified", "pending", "verified"] }).notNull().default("unverified"),
  universityEmail: text("university_email"), // private — never exposed on PublicProfile
  domain: text("domain"),
  institutionLabel: text("institution_label"),
  method: text("method", { enum: ["demo_email_code", "seed_demo", "edu_id_sso"] }).notNull().default("demo_email_code"),
  verificationCode: text("verification_code"),
  verifiedAt: text("verified_at"),
  updatedAt: text("updated_at").notNull(),
});

// ── Spaces & rooms ─────────────────────────────────────────────────────────

export type Photo = {
  src: string;
  alt: string;
  kind: "illustration" | "photo";
  credit: string;
  license: string;
  licenseUrl?: string | null;
  sourceUrl?: string | null;
  /** What the photo shows. Photos are examples or neighbourhood shots, never the listed property. */
  caption?: string;
};
export type HouseRules = {
  smokingIndoors: "no" | "balcony" | "yes" | "unknown";
  overnightGuests: "yes" | "ask" | "no" | "unknown";
  pets: "yes" | "no" | "unknown";
  quietHours: string | null; // e.g. "22:00–07:00"
  other: string[];
};

export const spaces = sqliteTable(
  "spaces",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    tagline: text("tagline").notNull(),
    description: text("description").notNull(),
    hostUserId: text("host_user_id").notNull().references(() => users.id),
    street: text("street"), // street name only, no house number
    postcode: text("postcode").notNull(),
    city: text("city").notNull().default("St.Gallen"),
    area: text("area").notNull(), // general neighbourhood label
    lat: real("lat"),
    lng: real("lng"),
    locationPrecision: text("location_precision", { enum: ["street_estimate", "postcode_estimate", "none"] }).notNull(),
    flatSizeM2: integer("flat_size_m2"),
    totalRooms: integer("total_rooms").notNull(),
    furnished: text("furnished", { enum: ["furnished", "partly", "unfurnished", "unknown"] }).notNull(),
    kitchenEquipped: integer("kitchen_equipped", { mode: "boolean" }),
    rules: text("rules", { mode: "json" }).$type<HouseRules>().notNull(),
    routines: text("routines", { mode: "json" }).$type<string[]>().notNull().default([]),
    amenities: text("amenities", { mode: "json" }).$type<string[]>().notNull().default([]),
    photos: text("photos", { mode: "json" }).$type<Photo[]>().notNull().default([]),
    neighbourhood: text("neighbourhood").notNull().default(""),
    published: integer("published", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("spaces_published_area_idx").on(t.published, t.area, t.postcode)],
);

/**
 * Where a listing comes from. Property provenance is deliberately separate
 * from profile provenance (residents are always fictional demo people).
 */
export const listingProvenance = sqliteTable("listing_provenance", {
  spaceId: text("space_id").primaryKey().references(() => spaces.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["sourced_public_listing", "synthetic_demo", "host_created"] }).notNull(),
  platform: text("platform"),
  url: text("url"),
  urlKind: text("url_kind", { enum: ["listing", "index_page", "search_page"] }),
  retrievedAt: text("retrieved_at"),
  retrievalMethod: text("retrieval_method"),
  advertisedRentChf: integer("advertised_rent_chf"),
  advertisedRentText: text("advertised_rent_text"),
  advertisedAvailability: text("advertised_availability"),
  availabilityStatus: text("availability_status", {
    enum: ["unknown", "stated_future", "stated_date_passed", "marked_rented"],
  }),
  furnishedStated: text("furnished_stated"),
  amenitiesStated: text("amenities_stated", { mode: "json" }).$type<string[]>(),
  locationStated: text("location_stated"),
  summary: text("summary"),
  notes: text("notes"),
  residentsFictional: integer("residents_fictional", { mode: "boolean" }).notNull(),
  photosIllustrative: integer("photos_illustrative", { mode: "boolean" }).notNull(),
});

export const rooms = sqliteTable(
  "rooms",
  {
    id: id(),
    spaceId: text("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sizeM2: integer("size_m2"),
    rentChf: integer("rent_chf").notNull(), // monthly, incl. utilities unless notes say otherwise
    rentSource: text("rent_source", { enum: ["advertised", "illustrative", "host_entered"] }).notNull(),
    rentNote: text("rent_note"), // e.g. "net, utilities extra (amount not stated)"
    depositChf: integer("deposit_chf"),
    furnished: text("furnished", { enum: ["furnished", "partly", "unfurnished", "unknown"] }).notNull(),
    amenities: text("amenities", { mode: "json" }).$type<string[]>().notNull().default([]),
    description: text("description").notNull().default(""),
    fromSourceListing: integer("from_source_listing", { mode: "boolean" }).notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("rooms_space_rent_idx").on(t.spaceId, t.rentChf)],
);

/** A room offered over a date range — an "available place" in the UI. */
export const availabilityPeriods = sqliteTable(
  "availability_periods",
  {
    id: id(),
    roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"), // null = open-ended
    minStayMonths: integer("min_stay_months"),
    status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
    kind: text("kind", { enum: ["sublet", "permanent"] }).notNull(),
    /** advertised = dates stated by the source listing; demo = chosen for this demo; host = entered in-app */
    datesSource: text("dates_source", { enum: ["advertised", "demo", "host_entered"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("periods_room_idx").on(t.roomId), index("periods_status_room_start_idx").on(t.status, t.roomId, t.startDate)],
);

export const memberships = sqliteTable(
  "memberships",
  {
    id: id(),
    spaceId: text("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id),
    roomId: text("room_id").references(() => rooms.id),
    role: text("role", { enum: ["main_tenant", "resident", "subtenant"] }).notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    status: text("status", { enum: ["active", "ended"] }).notNull().default("active"),
    applicationId: text("application_id"),
    createdAt: createdAt(),
  },
  (t) => [index("memberships_room_idx").on(t.roomId), index("memberships_user_idx").on(t.userId)],
);

export const savedSpaces = sqliteTable(
  "saved_spaces",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.spaceId] })],
);

// ── Requests, viewings, messaging ──────────────────────────────────────────

export const applicationGroups = sqliteTable(
  "application_groups",
  {
    id: id(),
    spaceId: text("space_id").notNull().references(() => spaces.id),
    leadApplicantId: text("lead_applicant_id").notNull().references(() => users.id),
    status: text("status", {
      enum: ["submitted", "conversation", "accepted", "paperwork", "confirmed", "declined", "withdrawn"],
    }).notNull(),
    intro: text("intro").notNull(),
    householdQuestion: text("household_question"),
    decisionNote: text("decision_note"),
    createdAt: createdAt(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("app_groups_space_idx").on(t.spaceId), index("app_groups_lead_idx").on(t.leadApplicantId)],
);

export const applications = sqliteTable(
  "applications",
  {
    id: id(),
    spaceId: text("space_id").notNull().references(() => spaces.id),
    roomId: text("room_id").notNull().references(() => rooms.id),
    periodId: text("period_id").notNull().references(() => availabilityPeriods.id),
    applicantId: text("applicant_id").notNull().references(() => users.id),
    groupId: text("group_id").references(() => applicationGroups.id, { onDelete: "cascade" }),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    intro: text("intro").notNull(),
    householdQuestion: text("household_question"),
    status: text("status", {
      enum: ["submitted", "conversation", "accepted", "paperwork", "confirmed", "declined", "withdrawn"],
    }).notNull(),
    decisionNote: text("decision_note"),
    createdAt: createdAt(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("applications_applicant_idx").on(t.applicantId), index("applications_space_idx").on(t.spaceId), index("applications_group_idx").on(t.groupId)],
);

export const applicationEvents = sqliteTable("application_events", {
  id: id(),
  applicationId: text("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  fromStatus: text("from_status"),
  toStatus: text("to_status").notNull(),
  actorId: text("actor_id"),
  note: text("note"),
  createdAt: createdAt(),
});

export const viewings = sqliteTable("viewings", {
  id: id(),
  applicationId: text("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  mode: text("mode", { enum: ["in_person", "video"] }).notNull(),
  scheduledAt: text("scheduled_at").notNull(), // ISO datetime, Europe/Zurich wall time
  status: text("status", { enum: ["proposed", "confirmed", "cancelled"] }).notNull(),
  proposedBy: text("proposed_by").notNull().references(() => users.id),
  createdAt: createdAt(),
});

export const conversations = sqliteTable(
  "conversations",
  {
    id: id(),
    kind: text("kind", { enum: ["application", "household"] }).notNull(),
    spaceId: text("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }),
    applicationId: text("application_id").references(() => applications.id, { onDelete: "cascade" }),
    groupId: text("group_id").references(() => applicationGroups.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("conversations_group_idx").on(t.groupId)],
);

export const conversationParticipants = sqliteTable(
  "conversation_participants",
  {
    conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    lastReadAt: text("last_read_at"),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.userId] })],
);

export const messages = sqliteTable(
  "messages",
  {
    id: id(),
    conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
    senderId: text("sender_id").references(() => users.id), // null for system notes
    body: text("body").notNull(),
    kind: text("kind", { enum: ["user", "system"] }).notNull(),
    /** true for seeded sample messages written for fictional people */
    isSample: integer("is_sample", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conversation_idx").on(t.conversationId, t.createdAt)],
);

// ── Paperwork (all simulated) ──────────────────────────────────────────────

export const agreements = sqliteTable(
  "agreements",
  {
    id: id(),
    applicationId: text("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
    roomId: text("room_id").notNull().references(() => rooms.id),
    rentChf: integer("rent_chf").notNull(),
    depositChf: integer("deposit_chf").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    noticeTerms: text("notice_terms").notNull(),
    utilitiesIncluded: integer("utilities_included", { mode: "boolean" }).notNull(),
    subtenantSignedName: text("subtenant_signed_name"),
    subtenantSignedAt: text("subtenant_signed_at"),
    mainTenantSignedName: text("main_tenant_signed_name"),
    mainTenantSignedAt: text("main_tenant_signed_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("agreements_application_uq").on(t.applicationId)],
);

export const landlordConsents = sqliteTable("landlord_consents", {
  agreementId: text("agreement_id").primaryKey().references(() => agreements.id, { onDelete: "cascade" }),
  landlordLabel: text("landlord_label").notNull(), // fictional, e.g. "Demo property management"
  status: text("status", { enum: ["not_requested", "requested", "granted", "refused"] }).notNull(),
  requestedAt: text("requested_at"),
  respondedAt: text("responded_at"),
  note: text("note"),
});

export const agreementDocuments = sqliteTable("agreement_documents", {
  id: id(),
  agreementId: text("agreement_id").notNull().references(() => agreements.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  owner: text("owner", { enum: ["subtenant", "main_tenant"] }).notNull(),
  status: text("status", { enum: ["missing", "sample_attached"] }).notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const moveInTasks = sqliteTable("move_in_tasks", {
  id: id(),
  applicationId: text("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  detail: text("detail").notNull(),
  dueDate: text("due_date"),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
  sortOrder: integer("sort_order").notNull(),
});

// ── Arrival shop (demo) ────────────────────────────────────────────────────

export const products = sqliteTable("products", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category", { enum: ["pack", "single"] }).notNull(),
  costModel: text("cost_model", { enum: ["purchase", "semester_rental", "shared_flat"] }).notNull(),
  priceChf: integer("price_chf").notNull(), // illustrative
  priceRangeText: text("price_range_text").notNull(), // range from the brief
  contents: text("contents", { mode: "json" }).$type<string[]>().notNull(),
  description: text("description").notNull(),
  sortOrder: integer("sort_order").notNull(),
});

export const orders = sqliteTable("orders", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  applicationId: text("application_id").references(() => applications.id),
  status: text("status", { enum: ["basket", "placed_demo", "cancelled"] }).notNull(),
  deliveryNote: text("delivery_note"),
  totalChf: integer("total_chf").notNull().default(0),
  placedAt: text("placed_at"),
  createdAt: createdAt(),
});

export const orderItems = sqliteTable(
  "order_items",
  {
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id),
    quantity: integer("quantity").notNull(),
    unitPriceChf: integer("unit_price_chf").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.productId] })],
);

// ── Reviews ────────────────────────────────────────────────────────────────

export const PERSON_REVIEW_TAGS = [
  "Tidy",
  "Respects quiet hours",
  "Great cook",
  "Good communicator",
  "Reliable with bills",
  "Fun to live with",
  "Considerate with guests",
  "Helpful",
] as const;

export type SpaceAspects = { household: number; condition: number; value: number };

/**
 * A review of a person (by someone who lived with them) or of a Space (by a resident).
 * Eligibility is enforced in services/reviews.ts.
 */
export const reviews = sqliteTable(
  "reviews",
  {
    id: id(),
    kind: text("kind", { enum: ["person", "space"] }).notNull(),
    authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectUserId: text("subject_user_id").references(() => users.id, { onDelete: "cascade" }),
    spaceId: text("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }), // the Space reviewed, or where they lived together
    rating: integer("rating").notNull(), // 1–5
    aspects: text("aspects", { mode: "json" }).$type<SpaceAspects | null>(),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull().default([]),
    body: text("body").notNull(),
    isSample: integer("is_sample", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("reviews_subject_idx").on(t.subjectUserId), index("reviews_space_idx").on(t.spaceId), index("reviews_author_idx").on(t.authorId)],
);
