/**
 * Deterministic demo seed. Run via `npm run db:reset` (wipe + seed) or
 * automatically on first start when the database is empty.
 */
import { sql } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as s from "../db/schema";
import { PEOPLE } from "@data/people";
import { SPACES } from "@data/spaces";
import { SOURCED_LISTINGS, RETRIEVAL_METHOD } from "@data/sourced-listings";
import { PRODUCTS } from "@data/products";
import { PHOTOS } from "@data/photos";
import { SPACE_GEO } from "@data/geo";
import { composePersonReview, SPACE_REVIEWS } from "@data/reviews";
import { rangesOverlap } from "@/domain/dates";
import { DIMENSION_KEYS, type PreferenceAnswer } from "@/domain/preferences";

type DB = BetterSQLite3Database<typeof s>;

/** Fixed "now" for seeded timestamps so the seed is reproducible. */
const SEED_TIME = "2026-11-20T09:00:00.000Z";
const at = (iso: string) => iso;

export const PERSONA_IDS = {
  student: "u_sofia",
  host: "u_lea",
  outgoing: "u_noah",
} as const;

export function userIdFor(key: string) {
  return `u_${key}`;
}

export function parsePrefs(code: string): { dimension: string; answer: PreferenceAnswer }[] {
  if (code.length !== DIMENSION_KEYS.length) throw new Error(`Bad prefs code ${code}`);
  const out: { dimension: string; answer: PreferenceAnswer }[] = [];
  DIMENSION_KEYS.forEach((k, i) => {
    const c = code[i];
    if (c === "-") return;
    out.push({ dimension: k, answer: c === "f" ? { kind: "flexible" } : { kind: "value", value: Number(c) } });
  });
  return out;
}

const TABLES_IN_DELETE_ORDER = [
  "reviews",
  "order_items",
  "orders",
  "products",
  "move_in_tasks",
  "agreement_documents",
  "landlord_consents",
  "agreements",
  "messages",
  "conversation_participants",
  "conversations",
  "viewings",
  "application_events",
  "applications",
  "application_groups",
  "saved_spaces",
  "memberships",
  "availability_periods",
  "rooms",
  "listing_provenance",
  "spaces",
  "university_verifications",
  "preferences",
  "profiles",
  "users",
];

export function wipe(db: DB) {
  db.transaction((tx) => {
    for (const t of TABLES_IN_DELETE_ORDER) tx.run(sql.raw(`DELETE FROM ${t}`));
  });
}

export function ensureSeeded(db: DB) {
  const row = db.select({ n: sql<number>`count(*)` }).from(s.users).get();
  if (!row || row.n === 0) seed(db);
}

const NEIGHBOURHOOD: Record<string, string> = {
  "rosenberg-five": "sg-rotmonten-panoramio",
  "rosenberg-view": "sg-st-gallen-schwertgasse-02",
  "noahs-semester-sublet": "sg-notkersegg-quartier",
  "east-three": "sg-notkersegg-quartier",
  "east-maisonette": "sg-notkersegg-quartier",
  "north-spring-sublet": "sg-rotmonten-panoramio",
  "vadian-corner": "sg-bahnhof-st-gallen-1y7a2279",
  "bahnhof-balcony": "sg-bahnhof-st-gallen-1y7a2279",
  "gallus-old-town": "sg-st-gallen-marktgasse-19-erker",
  "konkordia-second-floor": "sg-st-gallen-multergasse-02",
  "wildegg-balcony": "sg-st-gallen-webergasse-02",
  "schreiner-summer": "sg-st-gallen-bankgasse-01",
  "zwingli-furnished": "sg-st-gallen-marktgasse-06",
  "harfenberg-four": "sg-st-gallen-schwertgasse-02",
  "centre-open-ended": "sg-st-gallen-marktgasse-06",
  "innenstadt-three": "sg-st-gallen-multergasse-02",
};

function toPhoto(key: string, alt: string): s.Photo {
  const p = PHOTOS[key];
  if (!p) throw new Error(`Missing photo ${key}`);
  return { src: p.file, alt, kind: "photo", credit: `${p.credit} · ${p.via}`, license: p.license, licenseUrl: p.licenseUrl, sourceUrl: p.sourceUrl, caption: p.caption };
}

/** Example interiors + a real St.Gallen street photo. Never photos of the listed property. */
export function photosForSpace(slug: string, index: number, name: string): s.Photo[] {
  const of = (kind: string) => Object.keys(PHOTOS).filter((k) => PHOTOS[k].kind === kind);
  const [living, bedrooms, kitchens, studies] = [of("living"), of("bedroom"), of("kitchen"), of("study")];
  const hood = NEIGHBOURHOOD[slug];
  const pick = (list: string[], offset = 0) => list[(index + offset) % list.length];
  return [
    toPhoto(pick(living), `Example living space (not ${name})`),
    toPhoto(pick(bedrooms), `Example bedroom (not ${name})`),
    toPhoto(pick(kitchens), `Example kitchen (not ${name})`),
    toPhoto(pick(studies), `Example study corner (not ${name})`),
    toPhoto(pick(bedrooms, 4), `Another example bedroom (not ${name})`),
    ...(hood ? [toPhoto(hood, PHOTOS[hood].caption)] : []),
  ];
}

export function seed(db: DB) {
  const listingByKey = new Map(SOURCED_LISTINGS.map((l) => [l.key, l]));

  db.transaction((tx) => {
    // People
    for (const p of PEOPLE) {
      const uid = userIdFor(p.key);
      const kind = ["sofia", "lea", "noah"].includes(p.key) ? "demo_persona" : "demo_fictional";
      tx.insert(s.users).values({ id: uid, email: `${p.key}@demo.houseful.invalid`, kind, createdAt: SEED_TIME }).run();
      tx.insert(s.profiles)
        .values({
          userId: uid,
          firstName: p.firstName,
          lastName: p.lastName,
          photoUrl: null,
          university: p.university,
          homeUniversity: p.homeUniversity ?? null,
          subject: p.subject,
          studyLevel: p.studyLevel,
          studentStatus: p.studentStatus,
          arrivalDate: p.arrivalDate ?? null,
          departureDate: p.departureDate ?? null,
          budgetMaxChf: p.budgetMaxChf ?? null,
          intro: p.intro,
          interests: p.interests,
          languages: p.languages,
          onboardedAt: SEED_TIME,
          provenance: "fictional_seed",
          updatedAt: SEED_TIME,
        })
        .run();
      for (const pref of parsePrefs(p.prefs)) tx.insert(s.preferences).values({ userId: uid, ...pref }).run();
      // Seed demo university verification for fictional residents & hosts (leave Sofia unverified to demo the flow).
      if (p.key !== "sofia" && p.key !== "jonas") {
        tx.insert(s.universityVerifications)
          .values({
            userId: uid,
            status: "verified",
            universityEmail: `${p.key}@student.unisg.ch`,
            domain: "student.unisg.ch",
            institutionLabel: p.university,
            method: "seed_demo",
            verificationCode: null,
            verifiedAt: SEED_TIME,
            updatedAt: SEED_TIME,
          })
          .run();
      }
    }

    // Spaces
    for (const [spaceIndex, sp] of SPACES.entries()) {
      const spaceId = `sp_${sp.slug}`;
      const listing = sp.source.kind === "sourced" ? listingByKey.get(sp.source.listingKey) : undefined;
      if (sp.source.kind === "sourced" && !listing) throw new Error(`Missing listing ${sp.source.listingKey}`);

      tx.insert(s.spaces)
        .values({
          id: spaceId,
          slug: sp.slug,
          name: sp.name,
          tagline: sp.tagline,
          description: sp.description,
          hostUserId: userIdFor(sp.host),
          street: sp.street,
          postcode: sp.postcode,
          city: "St.Gallen",
          area: sp.area,
          lat: SPACE_GEO[sp.slug]?.lat ?? null,
          lng: SPACE_GEO[sp.slug]?.lng ?? null,
          locationPrecision: SPACE_GEO[sp.slug] ? (SPACE_GEO[sp.slug].precision === "street" ? "street_estimate" : "postcode_estimate") : "none",
          flatSizeM2: sp.flatSizeM2,
          totalRooms: sp.rooms.length,
          furnished: sp.furnished,
          kitchenEquipped: sp.kitchenEquipped,
          rules: sp.rules,
          routines: sp.routines,
          amenities: sp.amenities,
          photos: photosForSpace(sp.slug, spaceIndex, sp.name),
          neighbourhood: sp.neighbourhood,
          published: true,
          createdAt: SEED_TIME,
          updatedAt: SEED_TIME,
        })
        .run();

      tx.insert(s.listingProvenance)
        .values(
          listing
            ? {
                spaceId,
                kind: "sourced_public_listing",
                platform: listing.platform,
                url: listing.url,
                urlKind: listing.urlKind,
                retrievedAt: listing.retrievedAt,
                retrievalMethod: RETRIEVAL_METHOD,
                advertisedRentChf: listing.rentChf,
                advertisedRentText: listing.rentText,
                advertisedAvailability: listing.advertisedAvailability,
                availabilityStatus: listing.availabilityStatus,
                furnishedStated: listing.furnished,
                amenitiesStated: listing.amenities,
                locationStated: [listing.street, listing.postcode, "St.Gallen", listing.areaStated].filter(Boolean).join(", "),
                summary: listing.summary,
                notes: listing.notes,
                residentsFictional: true,
                photosIllustrative: true,
              }
            : {
                spaceId,
                kind: "synthetic_demo",
                platform: null,
                url: null,
                urlKind: null,
                retrievedAt: null,
                retrievalMethod: null,
                notes: "Fictional household created for this demo. No real address, listing or people.",
                residentsFictional: true,
                photosIllustrative: true,
              },
        )
        .run();

      sp.rooms.forEach((r, ri) => {
        const roomId = `rm_${sp.slug}_${ri + 1}`;
        tx.insert(s.rooms)
          .values({
            id: roomId,
            spaceId,
            name: r.name,
            sizeM2: r.sizeM2,
            rentChf: r.rentChf,
            rentSource: r.rentSource,
            rentNote: r.rentNote ?? null,
            depositChf: r.depositChf,
            furnished: r.furnished,
            amenities: r.amenities,
            description: r.description,
            fromSourceListing: !!r.fromSource,
            sortOrder: ri,
          })
          .run();
        (r.occupants ?? []).forEach((o, oi) => {
          tx.insert(s.memberships)
            .values({
              id: `ms_${sp.slug}_${ri + 1}_${oi + 1}`,
              spaceId,
              userId: userIdFor(o.person),
              roomId,
              role: o.role,
              startDate: o.start,
              endDate: o.end,
              status: "active",
              applicationId: null,
              createdAt: SEED_TIME,
            })
            .run();
        });
        (r.places ?? []).forEach((pl, pi) => {
          tx.insert(s.availabilityPeriods)
            .values({
              id: `pl_${sp.slug}_${ri + 1}_${pi + 1}`,
              roomId,
              startDate: pl.start,
              endDate: pl.end,
              minStayMonths: pl.minStayMonths ?? null,
              status: "open",
              kind: pl.kind,
              datesSource: pl.datesSource,
              createdAt: SEED_TIME,
            })
            .run();
        });
      });

      // Private household chat for current members (sample content only for two households)
      const convId = `cv_house_${sp.slug}`;
      tx.insert(s.conversations).values({ id: convId, kind: "household", spaceId, applicationId: null, createdAt: SEED_TIME }).run();
      const memberKeys = new Set(sp.rooms.flatMap((r) => (r.occupants ?? []).map((o) => o.person)));
      for (const k of memberKeys) {
        tx.insert(s.conversationParticipants).values({ conversationId: convId, userId: userIdFor(k), lastReadAt: SEED_TIME }).run();
      }
    }

    // Sample household messages (fictional people, labelled as samples in the UI)
    const houseMsgs: [string, string, string, string][] = [
      ["rosenberg-five", "marco", "2026-11-18T18:02:00.000Z", "Pasta on Sunday? I'll do the sauce if someone brings dessert."],
      ["rosenberg-five", "aiko", "2026-11-18T18:15:00.000Z", "Dessert is mine — the bakery near the cathedral has new pastries."],
      ["rosenberg-five", "lea", "2026-11-19T08:40:00.000Z", "Reminder: two places open from February. I'll share requests here once I've talked to people."],
      ["noahs-semester-sublet", "clara", "2026-11-17T20:10:00.000Z", "Noah, can you leave the good frying pan when you go to Singapore?"],
      ["noahs-semester-sublet", "noah", "2026-11-17T20:31:00.000Z", "Yes. And I'll introduce whoever takes my room before I leave."],
    ];
    for (const [slug, who, ts, body] of houseMsgs) {
      tx.insert(s.messages)
        .values({ id: `msg_${slug}_${ts}`, conversationId: `cv_house_${slug}`, senderId: userIdFor(who), body, kind: "user", isSample: true, createdAt: at(ts) })
        .run();
    }

    // Sample requests in Lea's inbox (fictional applicants)
    const sampleApps = [
      {
        id: "ap_sample_jonas",
        applicant: "jonas",
        room: "rm_rosenberg-five_5",
        period: "pl_rosenberg-five_5_1",
        start: "2027-02-01",
        end: "2027-07-31",
        status: "conversation" as const,
        intro: "Hi! I'm in my second year of Business Administration and moving out from home. I play football on weekends and I'm happy to join the Sunday dinners.",
        question: "How do you split the cleaning?",
        messages: [
          ["jonas", "2026-11-15T10:00:00.000Z", "Hi Lea, thanks for listing the garden room! Would a video viewing work this week?"],
          ["lea", "2026-11-15T17:20:00.000Z", "Hi Jonas, sure. Thursday evening? Marco might join to say hello."],
        ] as [string, string, string][],
      },
      {
        id: "ap_sample_emma",
        applicant: "emma",
        room: "rm_rosenberg-five_4",
        period: "pl_rosenberg-five_4_1",
        start: "2027-02-01",
        end: "2027-07-31",
        status: "submitted" as const,
        intro: "Hej! I'm on exchange from CBS for the spring semester. I bake, I cycle and I'm good at remembering whose turn it is to take the bins out.",
        question: null,
        messages: [] as [string, string, string][],
      },
    ];
    for (const a of sampleApps) {
      tx.insert(s.applications)
        .values({
          id: a.id,
          spaceId: "sp_rosenberg-five",
          roomId: a.room,
          periodId: a.period,
          applicantId: userIdFor(a.applicant),
          startDate: a.start,
          endDate: a.end,
          intro: a.intro,
          householdQuestion: a.question,
          status: a.status,
          decisionNote: null,
          createdAt: "2026-11-15T09:30:00.000Z",
          updatedAt: "2026-11-15T17:20:00.000Z",
        })
        .run();
      tx.insert(s.applicationEvents)
        .values({ id: `ev_${a.id}_1`, applicationId: a.id, fromStatus: null, toStatus: "submitted", actorId: userIdFor(a.applicant), note: null, createdAt: "2026-11-15T09:30:00.000Z" })
        .run();
      if (a.status === "conversation") {
        tx.insert(s.applicationEvents)
          .values({ id: `ev_${a.id}_2`, applicationId: a.id, fromStatus: "submitted", toStatus: "conversation", actorId: "u_lea", note: "Main tenant replied", createdAt: "2026-11-15T17:20:00.000Z" })
          .run();
      }
      const conv = `cv_app_${a.id}`;
      tx.insert(s.conversations).values({ id: conv, kind: "application", spaceId: "sp_rosenberg-five", applicationId: a.id, createdAt: "2026-11-15T09:30:00.000Z" }).run();
      tx.insert(s.conversationParticipants).values({ conversationId: conv, userId: userIdFor(a.applicant), lastReadAt: "2026-11-15T17:30:00.000Z" }).run();
      tx.insert(s.conversationParticipants).values({ conversationId: conv, userId: "u_lea", lastReadAt: null }).run();
      tx.insert(s.messages)
        .values({ id: `msg_${a.id}_sys`, conversationId: conv, senderId: null, body: "Request sent with an introduction.", kind: "system", isSample: true, createdAt: "2026-11-15T09:30:00.000Z" })
        .run();
      a.messages.forEach(([who, ts, body], i) =>
        tx.insert(s.messages).values({ id: `msg_${a.id}_${i}`, conversationId: conv, senderId: userIdFor(who), body, kind: "user", isSample: true, createdAt: ts }).run(),
      );
    }

    // Sample reviews (fictional people). Person reviews only between people whose
    // shared time in a household had started by the seed date; max 2 per person.
    const SEED_DAY = SEED_TIME.slice(0, 10);
    const personByKey = new Map(PEOPLE.map((p) => [p.key, p]));
    for (const sp of SPACES) {
      const stays = sp.rooms.flatMap((r) => (r.occupants ?? []).map((o) => ({ person: o.person, start: o.start, end: o.end })));
      const received = new Map<string, number>();
      for (const author of stays) {
        for (const subject of stays) {
          if (author.person === subject.person || (received.get(subject.person) ?? 0) >= 2) continue;
          const sharedStart = author.start > subject.start ? author.start : subject.start;
          if (!rangesOverlap({ start: author.start, end: author.end }, { start: subject.start, end: subject.end }) || sharedStart > SEED_DAY) continue;
          const r = composePersonReview(personByKey.get(subject.person)!, author.person);
          const id = `rv_${sp.slug}_${author.person}_${subject.person}`;
          if (tx.select({ id: s.reviews.id }).from(s.reviews).where(sql`${s.reviews.id} = ${id}`).get()) continue;
          tx.insert(s.reviews)
            .values({ id, kind: "person", authorId: userIdFor(author.person), subjectUserId: userIdFor(subject.person), spaceId: `sp_${sp.slug}`, rating: r.rating, aspects: null, tags: r.tags, body: r.body, isSample: true, createdAt: "2026-10-15T10:00:00.000Z", updatedAt: "2026-10-15T10:00:00.000Z" })
            .run();
          received.set(subject.person, (received.get(subject.person) ?? 0) + 1);
        }
      }
    }
    for (const r of SPACE_REVIEWS) {
      tx.insert(s.reviews)
        .values({ id: `rv_space_${r.space}_${r.author}`, kind: "space", authorId: userIdFor(r.author), subjectUserId: null, spaceId: `sp_${r.space}`, rating: r.rating, aspects: r.aspects, tags: [], body: r.body, isSample: true, createdAt: "2026-10-20T10:00:00.000Z", updatedAt: "2026-10-20T10:00:00.000Z" })
        .run();
    }

    PRODUCTS.forEach((p, i) =>
      tx.insert(s.products)
        .values({ id: `pr_${p.slug}`, slug: p.slug, name: p.name, category: p.category, costModel: p.costModel, priceChf: p.priceChf, priceRangeText: p.priceRangeText, contents: p.contents, description: p.description, sortOrder: i })
        .run(),
    );
  });
}
