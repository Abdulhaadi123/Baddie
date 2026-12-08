import "server-only";
import path from "node:path";
import { getConfig } from "./config";
import type { Database } from "./db/types";
import { FileDatabase } from "./db/file";
import { MemoryDatabase } from "./db/memory";
import { PostgresDatabase } from "./db/postgres";
import { readPostgresSettings } from "./db/postgres-config";
import { createPgPool } from "./db/postgres-pool";
import { createMailer, type Mailer } from "./mail";
import { seedDatabase } from "./seed";
import { createStorage, type MediaStorage } from "./storage";
import { getSiteUrl } from "@/lib/site";

/**
 * Everything a service needs from the outside world, in one object: the database, the mailer, file storage, the clock
 * and the public address of the site (for links in emails). Services take a `Ctx` as their first argument; the web layer
 * gets the real one from `getContext()`, the tests build their own with `createTestContext()`.
 */
export interface Ctx {
  db: Database;
  mailer: Mailer;
  storage: MediaStorage;
  now: () => Date;
  siteUrl: string;
}

function createDatabase(driver: string, dataDir: string): Database {
  if (driver === "file") return new FileDatabase(path.join(dataDir, "db.json"));
  if (driver === "memory") return new MemoryDatabase();
  // Supabase is PostgreSQL: DB_DRIVER=supabase is the same adapter under the name people look for. Nothing connects until
  // the first query, and the tables are created then if they are not there yet.
  if (driver === "postgres" || driver === "supabase") {
    const settings = readPostgresSettings(process.env);
    return new PostgresDatabase(createPgPool(settings), { schema: settings.schema, warnings: settings.warnings });
  }
  throw new Error(`Unknown DB_DRIVER "${driver}". Available: file, memory, postgres (also called supabase). To use another database, implement the Database interface in src/server/db/types.ts and add it here.`);
}

const g = globalThis as unknown as { __baddieCtx?: Promise<Ctx> };

/** The shared context for this server process. Created once; seeds an empty database and creates the first owner. */
export function getContext(): Promise<Ctx> {
  g.__baddieCtx ??= build().catch((error) => {
    // do not cache a failure: fixing the cause (a bad env var, a corrupt file) should work without a restart
    delete g.__baddieCtx;
    throw error;
  });
  return g.__baddieCtx;
}

async function build(): Promise<Ctx> {
  const cfg = getConfig();
  const db = createDatabase(cfg.dbDriver, cfg.dataDir);
  const now = () => new Date();
  const ctx: Ctx = { db, mailer: createMailer(cfg.mailDriver, db, now), storage: createStorage(cfg.storageDriver, cfg.dataDir), now, siteUrl: getSiteUrl() };
  await seedDatabase(db, { whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "" });
  const { bootstrapOwnerFromEnv } = await import("./services/staff");
  await bootstrapOwnerFromEnv(ctx);
  return ctx;
}
