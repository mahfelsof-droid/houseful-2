/**
 * Arrival add-ons. Ranges come from the product brief ("Prices are
 * estimates"); `priceChf` is a single illustrative price inside that range so
 * the demo basket can total. Nothing is sold or charged.
 */
export interface SeedProduct {
  slug: string;
  name: string;
  category: "pack" | "single";
  costModel: "purchase" | "semester_rental" | "shared_flat";
  priceChf: number;
  priceRangeText: string;
  contents: string[];
  description: string;
}

export const PRODUCTS: SeedProduct[] = [
  {
    slug: "arrival-pack",
    name: "Arrival pack",
    category: "pack",
    costModel: "purchase",
    priceChf: 65,
    priceRangeText: "Brief estimate CHF 50–80",
    contents: ["Type J plug adapter", "Toiletries", "Toilet paper", "Towels", "Hangers", "First-aid kit"],
    description: "The things you need on night one, waiting in your room.",
  },
  {
    slug: "sleep-pack",
    name: "Sleep pack",
    category: "pack",
    costModel: "purchase",
    priceChf: 55,
    priceRangeText: "Brief estimate CHF 45–65",
    contents: ["Duvet", "Pillow", "Fitted sheet", "Pillowcase", "New and sealed"],
    description: "New, sealed bedding sized for a standard single or 140 cm bed.",
  },
  {
    slug: "study-rental",
    name: "Study equipment",
    category: "pack",
    costModel: "semester_rental",
    priceChf: 58,
    priceRangeText: "Brief estimate CHF 40–75 per semester",
    contents: ["External monitor", "Desk lamp"],
    description: "Rented for the semester and collected when you leave.",
  },
  {
    slug: "flat-kit",
    name: "Shared flat kit",
    category: "pack",
    costModel: "shared_flat",
    priceChf: 160,
    priceRangeText: "Brief estimate CHF 120–200 per flat",
    contents: ["Kitchen starter set", "Kettle", "Cleaning kit", "Drying rack", "Vacuum cleaner"],
    description: "Shared items for the whole flat. In this demo you order it for the flat at the full price; the per-person figure is only an indication.",
  },
  {
    slug: "bike-rental",
    name: "City bike",
    category: "single",
    costModel: "semester_rental",
    priceChf: 75,
    priceRangeText: "Brief estimate CHF 50–100 per semester",
    contents: ["Bike", "Lock", "Lights"],
    description: "A sturdy city bike for the semester. St.Gallen is hilly.",
  },
  {
    slug: "coffee-machine",
    name: "Coffee machine",
    category: "single",
    costModel: "semester_rental",
    priceChf: 40,
    priceRangeText: "Brief estimate CHF 30–50 per semester",
    contents: ["Capsule-free filter machine"],
    description: "Rented for the semester.",
  },
  {
    slug: "winter-kit",
    name: "Winter kit",
    category: "single",
    costModel: "purchase",
    priceChf: 40,
    priceRangeText: "Brief estimate CHF 30–50",
    contents: ["Hat", "Gloves", "Scarf", "Shoe spikes"],
    description: "For the first cold weeks if you're arriving from somewhere warm.",
  },
  {
    slug: "laundry-kit",
    name: "Laundry kit",
    category: "single",
    costModel: "purchase",
    priceChf: 20,
    priceRangeText: "Brief estimate CHF 15–25",
    contents: ["Laundry bag", "Detergent", "Pegs"],
    description: "Everything for the cellar laundry room.",
  },
  {
    slug: "hair-dryer",
    name: "Hair dryer",
    category: "single",
    costModel: "purchase",
    priceChf: 22,
    priceRangeText: "Brief estimate CHF 15–30",
    contents: ["Swiss-plug hair dryer"],
    description: "With a Swiss plug, so no adapter needed.",
  },
];
