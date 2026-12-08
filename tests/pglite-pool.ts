import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { SqlPool, SqlRunner } from "@/server/db/postgres";

/**
 * A real PostgreSQL engine running inside the test process (PGlite: Postgres compiled to WebAssembly), shaped like the
 * pool the adapter uses in production. It needs no server and no network, so the database tests run anywhere.
 *
 * It has one connection, so a second query waits while a transaction is open. Tests that need two connections at once
 * run against a real server instead (see TEST_DATABASE_URL in db.test.ts).
 */
export async function pglitePool(): Promise<SqlPool & { engine: PGlite }> {
  const engine = new PGlite();
  await engine.waitReady;
  const runner = (client: Pick<PGlite, "query" | "exec">): SqlRunner => ({
    async query(text, params) {
      const result = await client.query<Record<string, unknown>>(text, params as unknown[] | undefined);
      return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
    },
    async exec(sql) {
      await client.exec(sql);
    },
  });
  return {
    engine,
    ...runner(engine),
    transaction: (fn, begin) =>
      engine.transaction(async (tx) => {
        if (begin) await tx.exec(begin);
        return fn(runner(tx));
      }),
    end: () => engine.close(),
  };
}

/**
 * Starting the engine takes a second or two, so a test file starts it once and gives every test a schema of its own
 * (a few milliseconds), dropped afterwards.
 */
let shared: Promise<SqlPool & { engine: PGlite }> | undefined;
export const sharedPglitePool = () => (shared ??= pglitePool());
export const closeSharedPglitePool = async () => {
  const pool = await shared;
  shared = undefined;
  await pool?.end();
};
export const throwawaySchema = () => `t_${randomBytes(6).toString("hex")}`;
export const dropSchema = (pool: SqlRunner, schema: string) => pool.exec(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
