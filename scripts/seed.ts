/**
 * npm run db:reset  → wipe all data and re-seed the demo
 * npm run db:seed   → seed only if the database is empty
 */
import path from "node:path";
import { openDb } from "../src/server/db/client";
import { seed, wipe, ensureSeeded } from "../src/server/seed/seed";

const file = process.env.HOUSEFUL_DB ?? path.join(process.cwd(), "var", "houseful.db");
const { db, sqlite } = openDb(file);
if (process.argv.includes("--reset")) {
  wipe(db);
  seed(db);
  console.log(`Database reset and seeded: ${file}`);
} else {
  ensureSeeded(db);
  console.log(`Database ready: ${file}`);
}
const counts = ["users", "spaces", "rooms", "availability_periods", "memberships", "listing_provenance", "applications", "products"].map(
  (t) => `${t}=${(sqlite.prepare(`SELECT count(*) n FROM ${t}`).get() as { n: number }).n}`,
);
console.log(counts.join("  "));
sqlite.close();
