/**
 * Demo Spaces. Two kinds:
 *  - `sourced`: property facts come from a record in sourced-listings.ts.
 *    The room marked `fromSource` carries the advertised rent/size. All other
 *    rooms, the household size (unless stated), residents, rules and routines
 *    are ILLUSTRATIVE demo content and labelled as such in the UI.
 *  - `synthetic`: entirely fictional demo households (no real address).
 */
import type { HouseRules } from "@/server/db/schema";

export interface SeedPlace {
  start: string;
  end: string | null;
  minStayMonths?: number;
  kind: "sublet" | "permanent";
  datesSource: "advertised" | "demo";
}

export interface SeedRoom {
  name: string;
  sizeM2: number | null;
  rentChf: number;
  rentSource: "advertised" | "illustrative";
  rentNote?: string;
  depositChf: number | null;
  furnished: "furnished" | "partly" | "unfurnished" | "unknown";
  amenities: string[];
  description: string;
  fromSource?: boolean;
  occupants?: { person: string; role: "main_tenant" | "resident"; start: string; end: string | null }[];
  places?: SeedPlace[];
}

export interface SeedSpace {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  source: { kind: "sourced"; listingKey: string } | { kind: "synthetic" };
  host: string;
  street: string | null;
  postcode: string;
  area: string;
  lat: number | null;
  lng: number | null;
  locationPrecision: "street_estimate" | "postcode_estimate" | "none";
  flatSizeM2: number | null;
  furnished: "furnished" | "partly" | "unfurnished" | "unknown";
  kitchenEquipped: boolean | null;
  rules: HouseRules;
  routines: string[];
  amenities: string[];
  neighbourhood: string;
  palette: number;
  rooms: SeedRoom[];
}

const SINCE = "2025-09-01";
const SPRING = { start: "2027-02-01", end: "2027-07-31", kind: "sublet", datesSource: "demo" } as const;
const FROM_FEB = { start: "2027-02-01", end: null, kind: "permanent", datesSource: "demo" } as const;
const FROM_MAR = { start: "2027-03-01", end: null, kind: "permanent", datesSource: "demo" } as const;

const NB = {
  station:
    "Central St.Gallen by the main station: shops, the Neumarkt and regional trains are close. Buses towards the university leave from the station area.",
  oldTown:
    "The car-free old town around the Abbey precinct (a UNESCO World Heritage Site). Cafés and markets on the doorstep; the campus is uphill to the north.",
  rosenberg: "Rosenberg is the residential hill the HSG campus sits on: quiet streets, steep walks and views over the city.",
  pc9000: "Postcode 9000 covers central St.Gallen. The listing's exact location wasn't published, so the map shows an approximate area.",
  pc9008: "Postcode 9008 lies east of the city centre. The listing's exact location wasn't published, so the map shows an approximate area.",
  pc9010: "Postcode 9010 area of St.Gallen. The listing's exact location wasn't published, so the map shows an approximate area.",
  fictional: "This is a fictional demo household; the map shows an approximate area, not a real address.",
};

const rulesStd = (o: Partial<HouseRules> = {}): HouseRules => ({
  smokingIndoors: "no",
  overnightGuests: "ask",
  pets: "no",
  quietHours: "22:00–07:00",
  other: [],
  ...o,
});

export const SPACES: SeedSpace[] = [
  // ── Synthetic, from the brief's illustrative example ───────────────────
  {
    slug: "rosenberg-five",
    name: "The Rosenberg Five",
    tagline: "Five rooms, hiking boots by the door, dinners on Sunday.",
    description:
      "A five-room flat share with a big kitchen table that gets used. Lea holds the lease; Marco and Aiko moved in last year. Two places open from February — one for the semester, one open-ended.",
    source: { kind: "synthetic" },
    host: "lea",
    street: null,
    postcode: "9000",
    area: "Rosenberg",
    lat: null,
    lng: null,
    locationPrecision: "none",
    flatSizeM2: 125,
    furnished: "furnished",
    kitchenEquipped: true,
    rules: rulesStd({ overnightGuests: "yes", other: ["Shared kitty for basics, CHF 20/month", "Bikes in the cellar"] }),
    routines: ["Sunday dinner, everyone cooks once a month", "Cleaning rota on the fridge, rotates weekly", "Flat meeting at the start of each semester"],
    amenities: ["Washing machine", "Dishwasher", "Cellar storage", "Wi-Fi", "Bike room"],
    neighbourhood: NB.rosenberg + " " + NB.fictional,
    palette: 0,
    rooms: [
      { name: "Lea's room", sizeM2: 16, rentChf: 760, rentSource: "illustrative", depositChf: 1500, furnished: "furnished", amenities: [], description: "", occupants: [{ person: "lea", role: "main_tenant", start: "2024-03-01", end: null }] },
      { name: "Marco's room", sizeM2: 14, rentChf: 700, rentSource: "illustrative", depositChf: 1400, furnished: "furnished", amenities: [], description: "", occupants: [{ person: "marco", role: "resident", start: SINCE, end: null }] },
      { name: "Aiko's room", sizeM2: 13, rentChf: 680, rentSource: "illustrative", depositChf: 1360, furnished: "furnished", amenities: [], description: "", occupants: [{ person: "aiko", role: "resident", start: "2026-09-01", end: "2027-07-31" }] },
      { name: "Corner room", sizeM2: 17, rentChf: 720, rentSource: "illustrative", depositChf: 1440, furnished: "furnished", amenities: ["Two windows", "Desk and chair", "Wardrobe"], description: "Bright corner room facing the garden, with a proper desk.", places: [FROM_FEB] },
      { name: "Garden room", sizeM2: 13, rentChf: 680, rentSource: "illustrative", depositChf: 1360, furnished: "furnished", amenities: ["Bed 140 cm", "Desk", "Shelves"], description: "Smaller and quieter, next to the garden door.", places: [SPRING] },
    ],
  },
  // ── Synthetic: outgoing exchange student subletting ────────────────────
  {
    slug: "noahs-semester-sublet",
    name: "Noah's semester sublet",
    tagline: "A room for spring while Noah studies in Singapore.",
    description:
      "Noah leaves on exchange from February to July. Clara and Yusuf stay, so you join a running household rather than an empty flat. Noah returns in August.",
    source: { kind: "synthetic" },
    host: "noah",
    street: null,
    postcode: "9008",
    area: "St.Gallen East",
    lat: null,
    lng: null,
    locationPrecision: "none",
    flatSizeM2: 78,
    furnished: "furnished",
    kitchenEquipped: true,
    rules: rulesStd({ quietHours: "23:00–07:00", other: ["Noah's desk drawer stays locked"] }),
    routines: ["Groceries ordered together on Mondays", "Cleaning: each person has a zone"],
    amenities: ["Washing machine", "Balcony", "Wi-Fi"],
    neighbourhood: NB.fictional,
    palette: 1,
    rooms: [
      {
        name: "Noah's room",
        sizeM2: 15,
        rentChf: 640,
        rentSource: "illustrative",
        depositChf: 640,
        furnished: "furnished",
        amenities: ["Bed 140 cm", "Desk", "Bookshelf", "Bedding can stay"],
        description: "Fully furnished; Noah clears the wardrobe before he leaves.",
        occupants: [
          { person: "noah", role: "main_tenant", start: "2024-09-01", end: "2027-01-31" },
          { person: "noah", role: "main_tenant", start: "2027-08-01", end: null },
        ],
        places: [SPRING],
      },
      { name: "Clara's room", sizeM2: 13, rentChf: 620, rentSource: "illustrative", depositChf: 620, furnished: "furnished", amenities: [], description: "", occupants: [{ person: "clara", role: "resident", start: SINCE, end: null }] },
      { name: "Yusuf's room", sizeM2: 12, rentChf: 600, rentSource: "illustrative", depositChf: 600, furnished: "furnished", amenities: [], description: "", occupants: [{ person: "yusuf", role: "resident", start: SINCE, end: null }] },
    ],
  },
  // ── Sourced listings (residents fictional) ─────────────────────────────
  {
    slug: "vadian-corner",
    name: "Vadian Corner",
    tagline: "A very large room steps from the station.",
    description: "A big furnished room in a 5½-room flat near the station and Neumarkt. The other rooms and residents shown are illustrative.",
    source: { kind: "sourced", listingKey: "ff-vadian" },
    host: "elena",
    street: "Vadianstrasse",
    postcode: "9000",
    area: "Centre · near the station",
    lat: 47.4243,
    lng: 9.3712,
    locationPrecision: "street_estimate",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: ["Illustrative: shared shopping list on the fridge"],
    amenities: ["Wi-Fi included (as advertised)"],
    neighbourhood: NB.station,
    palette: 2,
    rooms: [
      { name: "Large room", sizeM2: 50, rentChf: 933, rentSource: "advertised", rentNote: "gross, incl. utilities and Wi-Fi", depositChf: null, furnished: "furnished", amenities: ["Furnished", "Wi-Fi included"], description: "The advertised room: roughly 50 m², furnished.", fromSource: true, places: [FROM_FEB] },
      { name: "Room 2", sizeM2: null, rentChf: 720, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "elena", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 700, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "tim", role: "resident", start: SINCE, end: null }] },
      { name: "Room 4", sizeM2: null, rentChf: 700, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "priya", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "bahnhof-balcony",
    name: "Bahnhof Balcony",
    tagline: "Furnished room with a balcony, two minutes from the trains.",
    description: "A 20 m² furnished room with a balcony right by the station. Household size and residents are illustrative.",
    source: { kind: "sourced", listingKey: "ff-hintere-bahnhof" },
    host: "luca",
    street: "Hintere Bahnhofstrasse",
    postcode: "9000",
    area: "Centre · near the station",
    lat: 47.4239,
    lng: 9.3696,
    locationPrecision: "street_estimate",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "balcony", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: ["Illustrative: early risers, quiet mornings"],
    amenities: ["Balcony (as advertised)"],
    neighbourhood: NB.station,
    palette: 3,
    rooms: [
      { name: "Balcony room", sizeM2: 20, rentChf: 618, rentSource: "advertised", rentNote: "gross, incl. utilities", depositChf: null, furnished: "furnished", amenities: ["Balcony", "Furnished", "Furniture takeover optional (≈ CHF 1,000, as advertised)"], description: "The advertised room.", fromSource: true, places: [SPRING] },
      { name: "Room 2", sizeM2: null, rentChf: 640, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "luca", role: "main_tenant", start: "2024-02-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 620, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "hannah", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "gallus-old-town",
    name: "Gallus Old Town",
    tagline: "Small room, own balcony access, cleaning included.",
    description: "A compact room in the old town whose rent bundles the flat kitty, internet and cleaning. Other rooms and residents are illustrative.",
    source: { kind: "sourced", listingKey: "ff-gallus" },
    host: "selina",
    street: "Gallusstrasse",
    postcode: "9000",
    area: "Old town",
    lat: 47.4236,
    lng: 9.3768,
    locationPrecision: "street_estimate",
    flatSizeM2: null,
    furnished: "unknown",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: ["Cleaning included in rent (as advertised)", "Illustrative: monthly flat dinner"],
    amenities: ["Access to own balcony", "Internet included", "Cleaning included"],
    neighbourhood: NB.oldTown,
    palette: 4,
    rooms: [
      { name: "Balcony room", sizeM2: 13, rentChf: 658, rentSource: "advertised", rentNote: "incl. flat kitty, internet, Spotify, cleaning", depositChf: null, furnished: "unknown", amenities: ["Own balcony access"], description: "The advertised room. Furnishing not stated.", fromSource: true, places: [FROM_FEB] },
      { name: "Room 2", sizeM2: null, rentChf: 680, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "selina", role: "main_tenant", start: "2023-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 660, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "ben", role: "resident", start: SINCE, end: null }] },
      { name: "Room 4", sizeM2: null, rentChf: 640, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "mei", role: "resident", start: "2026-09-01", end: "2027-01-31" }], places: [{ ...SPRING }] },
    ],
  },
  {
    slug: "konkordia-second-floor",
    name: "Konkordia Second Floor",
    tagline: "A 15 m² room at a modest rent.",
    description: "A 15 m² second-floor room. The source listing dates from mid-2025; household details here are illustrative.",
    source: { kind: "sourced", listingKey: "ff-konkordia" },
    host: "david",
    street: "Konkordiastrasse",
    postcode: "9000",
    area: "St.Gallen 9000",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "unknown",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: [],
    amenities: [],
    neighbourhood: NB.pc9000,
    palette: 5,
    rooms: [
      { name: "Second-floor room", sizeM2: 15, rentChf: 594, rentSource: "advertised", rentNote: "gross (CHF 584 net)", depositChf: null, furnished: "unknown", amenities: [], description: "The advertised room.", fromSource: true, places: [FROM_MAR] },
      { name: "Room 2", sizeM2: null, rentChf: 600, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "david", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 600, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "julia", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "wildegg-balcony",
    name: "Wildegg Balcony",
    tagline: "Balcony room at one of the lowest rents around.",
    description: "A 16 m² room with a balcony. The source listing dates from mid-2025; household details here are illustrative.",
    source: { kind: "sourced", listingKey: "ff-wildegg" },
    host: "nora",
    street: "Wildeggstrasse",
    postcode: "9000",
    area: "St.Gallen 9000",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "unknown",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: [],
    amenities: ["Balcony (as advertised)"],
    neighbourhood: NB.pc9000,
    palette: 6,
    rooms: [
      { name: "Balcony room", sizeM2: 16, rentChf: 510, rentSource: "advertised", rentNote: "gross", depositChf: null, furnished: "unknown", amenities: ["Balcony"], description: "The advertised room.", fromSource: true, places: [SPRING] },
      { name: "Room 2", sizeM2: null, rentChf: 540, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "nora", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 540, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "felix", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "schreiner-summer",
    name: "Schreiner Summer Sublet",
    tagline: "Furnished summer sublet, flexible dates.",
    description: "A furnished, time-limited summer sublet; the source was flexible on exact dates and did not state the year. Residents are illustrative.",
    source: { kind: "sourced", listingKey: "ff-schreiner" },
    host: "laura",
    street: "Schreinerstrasse",
    postcode: "9000",
    area: "St.Gallen 9000",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: [],
    amenities: [],
    neighbourhood: NB.pc9000,
    palette: 7,
    rooms: [
      { name: "Summer room", sizeM2: null, rentChf: 760, rentSource: "advertised", rentNote: "net; utilities extra (amount not stated)", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "The advertised room.", fromSource: true, places: [{ start: "2027-06-01", end: "2027-09-30", kind: "sublet", datesSource: "demo" }] },
      { name: "Room 2", sizeM2: null, rentChf: 700, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "laura", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 700, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "sara", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "zwingli-furnished",
    name: "Zwingli Furnished",
    tagline: "Furnished room, extension possible.",
    description: "A furnished room originally offered as a fixed-term sublet in 2025 with the option to extend. Residents are illustrative.",
    source: { kind: "sourced", listingKey: "ff-zwingli" },
    host: "matteo",
    street: "Zwinglistrasse",
    postcode: "9000",
    area: "St.Gallen 9000",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: [],
    amenities: [],
    neighbourhood: NB.pc9000,
    palette: 8,
    rooms: [
      { name: "Furnished room", sizeM2: null, rentChf: 600, rentSource: "advertised", rentNote: "incl. utilities", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "The advertised room.", fromSource: true, places: [SPRING] },
      { name: "Room 2", sizeM2: null, rentChf: 620, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "matteo", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 620, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "lina", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "harfenberg-four",
    name: "Harfenberg Four",
    tagline: "Four furnished rooms at once — build the household together.",
    description:
      "Four furnished rooms offered in the same flat, with a six-month minimum stay. Only the CHF 580–740 range was published; the per-room split here is illustrative. Simon (fictional) holds the lease in this demo.",
    source: { kind: "sourced", listingKey: "ff-harfenberg" },
    host: "simon",
    street: "Harfenbergstrasse",
    postcode: "9000",
    area: "St.Gallen 9000",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null, other: ["Minimum stay 6 months (as advertised)"] }),
    routines: ["Illustrative: first flat dinner once everyone has moved in"],
    amenities: ["Furnished rooms"],
    neighbourhood: NB.pc9000,
    palette: 9,
    rooms: [
      { name: "Room A", sizeM2: null, rentChf: 580, rentSource: "illustrative", rentNote: "illustrative split of the advertised CHF 580–740 range", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "", fromSource: true, places: [{ ...FROM_FEB, minStayMonths: 6 }] },
      { name: "Room B", sizeM2: null, rentChf: 620, rentSource: "illustrative", rentNote: "illustrative split of the advertised CHF 580–740 range", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "", fromSource: true, places: [{ ...FROM_FEB, minStayMonths: 6 }] },
      { name: "Room C", sizeM2: null, rentChf: 690, rentSource: "illustrative", rentNote: "illustrative split of the advertised CHF 580–740 range", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "", fromSource: true, places: [{ ...FROM_FEB, minStayMonths: 6 }] },
      { name: "Room D", sizeM2: null, rentChf: 740, rentSource: "illustrative", rentNote: "illustrative split of the advertised CHF 580–740 range", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "", fromSource: true, places: [{ ...FROM_FEB, minStayMonths: 6 }] },
      { name: "Simon's room", sizeM2: null, rentChf: 700, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "simon", role: "main_tenant", start: "2026-08-01", end: null }] },
    ],
  },
  {
    slug: "east-three",
    name: "East Three",
    tagline: "Open-ended room in a three-person flat share.",
    description: "A 12 m² room in a three-person flat share east of the centre, at the lowest rent in this set. The household size is from the listing; the residents are illustrative.",
    source: { kind: "sourced", listingKey: "ff-9008" },
    host: "anja",
    street: null,
    postcode: "9008",
    area: "St.Gallen East",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "unknown",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: [],
    amenities: [],
    neighbourhood: NB.pc9008,
    palette: 10,
    rooms: [
      { name: "Small room", sizeM2: 12, rentChf: 495, rentSource: "advertised", rentNote: "incl. utilities", depositChf: null, furnished: "unknown", amenities: [], description: "The advertised room.", fromSource: true, places: [{ ...FROM_FEB }] },
      { name: "Room 2", sizeM2: null, rentChf: 520, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "anja", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 520, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "kofi", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "north-spring-sublet",
    name: "North Spring Sublet",
    tagline: "January to August 2027 — matches the spring semester.",
    description: "A room in the 9010 area offered from 1 Jan to 31 Aug 2027 (advertised dates). Household and residents are illustrative.",
    source: { kind: "sourced", listingKey: "wgz-9010-spring" },
    host: "moritz",
    street: null,
    postcode: "9010",
    area: "St.Gallen 9010",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "unknown",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: [],
    amenities: [],
    neighbourhood: NB.pc9010,
    palette: 11,
    rooms: [
      {
        name: "Advertised room",
        sizeM2: null,
        rentChf: 650,
        rentSource: "advertised",
        rentNote: "utilities not stated",
        depositChf: null,
        furnished: "unknown",
        amenities: [],
        description: "The advertised room.",
        fromSource: true,
        occupants: [{ person: "moritz", role: "main_tenant", start: "2024-09-01", end: "2026-12-31" }, { person: "moritz", role: "main_tenant", start: "2027-09-01", end: null }],
        places: [{ start: "2027-01-01", end: "2027-08-31", kind: "sublet", datesSource: "advertised" }],
      },
      { name: "Room 2", sizeM2: null, rentChf: 640, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "chiara", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "centre-open-ended",
    name: "Centre Open-ended",
    tagline: "Central room, no end date.",
    description: "A central room offered open-ended from 15 Nov 2026 (advertised). Household and residents are illustrative.",
    source: { kind: "sourced", listingKey: "wgz-9000-open" },
    host: "pia",
    street: null,
    postcode: "9000",
    area: "St.Gallen 9000",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "unknown",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: ["Illustrative: big Sunday lunch"],
    amenities: [],
    neighbourhood: NB.pc9000,
    palette: 12,
    rooms: [
      { name: "Advertised room", sizeM2: null, rentChf: 700, rentSource: "advertised", rentNote: "utilities not stated", depositChf: null, furnished: "unknown", amenities: [], description: "The advertised room.", fromSource: true, places: [{ start: "2026-11-15", end: null, kind: "permanent", datesSource: "advertised" }] },
      { name: "Room 2", sizeM2: null, rentChf: 700, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "pia", role: "main_tenant", start: "2023-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 680, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "elias", role: "resident", start: SINCE, end: null }] },
      { name: "Room 4", sizeM2: null, rentChf: 680, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "jana", role: "resident", start: "2026-02-01", end: null }] },
    ],
  },
  {
    slug: "rosenberg-view",
    name: "Rosenberg View",
    tagline: "Five-person student flat with a view over the city.",
    description: "A 20 m² furnished room in a five-person flat on Rosenberg. Household size is from the listing; the residents shown are illustrative, not the advertised flatmates.",
    source: { kind: "sourced", listingKey: "wgg-rosenberg" },
    host: "valentin",
    street: null,
    postcode: "9000",
    area: "Rosenberg",
    lat: null,
    lng: null,
    locationPrecision: "none",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: ["Illustrative: lively flat, frequent shared dinners"],
    amenities: ["View over St.Gallen (as advertised)"],
    neighbourhood: NB.rosenberg + " The exact location wasn't published, so the map shows an approximate area.",
    palette: 13,
    rooms: [
      { name: "View room", sizeM2: 20, rentChf: 650, rentSource: "advertised", rentNote: "total", depositChf: null, furnished: "furnished", amenities: ["Furnished", "View"], description: "The advertised room.", fromSource: true, places: [SPRING] },
      { name: "Room 2", sizeM2: null, rentChf: 650, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "valentin", role: "main_tenant", start: "2024-02-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 650, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "amira", role: "resident", start: SINCE, end: null }] },
      { name: "Room 4", sizeM2: null, rentChf: 650, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "tobias", role: "resident", start: SINCE, end: null }] },
      { name: "Room 5", sizeM2: null, rentChf: 650, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "ines", role: "resident", start: "2026-09-01", end: "2027-06-30" }] },
    ],
  },
  {
    slug: "innenstadt-three",
    name: "Innenstadt Three",
    tagline: "Small, friendly three-person flat in the centre.",
    description: "A 16 m² furnished room in a three-person flat in the centre, freeing up as the current tenant finishes a master's. Household size from the listing; residents illustrative.",
    source: { kind: "sourced", listingKey: "wgg-innenstadt" },
    host: "lara",
    street: null,
    postcode: "9000",
    area: "Centre",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: ["Illustrative: tea in the evening"],
    amenities: [],
    neighbourhood: NB.pc9000,
    palette: 14,
    rooms: [
      { name: "Furnished room", sizeM2: 16, rentChf: 653, rentSource: "advertised", rentNote: "utilities not stated", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "The advertised room.", fromSource: true, places: [FROM_FEB] },
      { name: "Room 2", sizeM2: null, rentChf: 640, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "lara", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 640, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "nils", role: "resident", start: SINCE, end: null }] },
    ],
  },
  {
    slug: "east-maisonette",
    name: "East Maisonette",
    tagline: "Furnished room in a maisonette near the university.",
    description: "A furnished room in a maisonette flat that the ad described as close to the HSG. Household and residents are illustrative.",
    source: { kind: "sourced", listingKey: "tutti-maisonette" },
    host: "fabian",
    street: null,
    postcode: "9008",
    area: "St.Gallen East",
    lat: null,
    lng: null,
    locationPrecision: "postcode_estimate",
    flatSizeM2: null,
    furnished: "furnished",
    kitchenEquipped: null,
    rules: rulesStd({ smokingIndoors: "unknown", overnightGuests: "unknown", pets: "unknown", quietHours: null }),
    routines: ["Illustrative: shared cooking in a big kitchen"],
    amenities: ["Maisonette (as advertised)"],
    neighbourhood: NB.pc9008,
    palette: 15,
    rooms: [
      { name: "Maisonette room", sizeM2: null, rentChf: 850, rentSource: "advertised", rentNote: "utilities not stated", depositChf: null, furnished: "furnished", amenities: ["Furnished"], description: "The advertised room.", fromSource: true, places: [FROM_FEB] },
      { name: "Room 2", sizeM2: null, rentChf: 800, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "fabian", role: "main_tenant", start: "2024-09-01", end: null }] },
      { name: "Room 3", sizeM2: null, rentChf: 780, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "yara", role: "resident", start: "2026-09-01", end: "2027-07-31" }] },
      { name: "Room 4", sizeM2: null, rentChf: 780, rentSource: "illustrative", depositChf: null, furnished: "unknown", amenities: [], description: "", occupants: [{ person: "leon", role: "resident", start: SINCE, end: null }] },
    ],
  },
];
