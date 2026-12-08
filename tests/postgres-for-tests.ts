import { randomBytes } from "node:crypto";
import type { Database } from "@/server/db/types";
import { MemoryDatabase } from "@/server/db/memory";
import { PostgresDatabase, type SqlPool } from "@/server/db/postgres";
import { withJsonbKeyOrder } from "./jsonb-key-order";
import { readPostgresSettings } from "@/server/db/postgres-config";
import { createPgPool } from "@/server/db/postgres-pool";

/**
 * Lets the whole service test suite run on PostgreSQL instead of the in-memory database:
 *
 *   TEST_DB=postgres TEST_DATABASE_URL=postgresql://user:password@localhost:5432/postgres npm test
 *
 * Every test gets a schema of its own in that database (dropped when the test file ends), so nothing else in it is
 * touched. Without TEST_DB the tests use the in-memory database, as before.
 *
 * TEST_DB=jsonb-order runs them on the in-memory database but hands records back in the key order PostgreSQL uses, which
 * finds code that depends on the order of object keys without needing a server.
 */
const url = process.env.TEST_DB === "postgres" ? process.env.TEST_DATABASE_URL : undefined;
if (process.env.TEST_DB === "postgres" && !url) throw new Error("TEST_DB=postgres needs TEST_DATABASE_URL.");

let pool: SqlPool | undefined;
const schemas: string[] = [];

export function databaseForTest(options: { jsonbOrder?: boolean } = {}): Database {
  if (process.env.TEST_DB === "jsonb-order" || options.jsonbOrder) return withJsonbKeyOrder(new MemoryDatabase());
  if (!url) return new MemoryDatabase();
  pool ??= createPgPool(readPostgresSettings({ DATABASE_URL: url, DATABASE_POOL_MAX: "10" }));
  const schema = `t_${randomBytes(6).toString("hex")}`;
  schemas.push(schema);
  return new PostgresDatabase(pool, { schema });
}

export async function dropTestDatabases(): Promise<void> {
  if (!pool) return;
  const open = pool;
  pool = undefined;
  for (const schema of schemas.splice(0)) await open.exec(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
  await open.end();
}
