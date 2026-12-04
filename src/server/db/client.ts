import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { ensureSeeded } from "../seed/seed";

export type DB = BetterSQLite3Database<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

export function openDb(file: string): { db: DB; sqlite: Database.Database } {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS });
  return { db, sqlite };
}

const globalForDb = globalThis as unknown as { __housefulDb?: DB };

/** Process-wide database handle. Seeds demo data automatically on first run. */
export function getDb(): DB {
  if (!globalForDb.__housefulDb) {
    // On Vercel only /tmp is writable: the demo DB lives there and is re-seeded on each cold start.
    const file = process.env.HOUSEFUL_DB ?? (process.env.VERCEL ? "/tmp/houseful.db" : path.join(process.cwd(), "var", "houseful.db"));
    const { db } = openDb(file);
    ensureSeeded(db);
    globalForDb.__housefulDb = db;
  }
  return globalForDb.__housefulDb;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
