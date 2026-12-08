import "server-only";
import { Pool, type PoolClient } from "pg";
import type { PostgresSettings } from "./postgres-config";
import type { SqlPool, SqlResult, SqlRunner } from "./postgres";

/**
 * Connections to a real PostgreSQL server, with `pg`.
 *
 * Written to work through Supabase's Transaction pooler (port 6543), which hands a connection to one transaction at a
 * time: no named prepared statements, no session settings that outlive a transaction, no startup options. Everything
 * the adapter sets is `SET LOCAL`, inside a transaction.
 */
function runner(client: Pick<Pool | PoolClient, "query">): SqlRunner {
  return {
    async query(text, params): Promise<SqlResult> {
      const result = await client.query(text, params as unknown[] | undefined);
      return { rows: result.rows as Record<string, unknown>[], rowCount: result.rowCount ?? result.rows.length };
    },
    async exec(sql) {
      await client.query(sql);
    },
  };
}

export function createPgPool(settings: PostgresSettings): SqlPool {
  const pool = new Pool({
    host: settings.host,
    port: settings.port,
    user: settings.user,
    password: settings.password,
    database: settings.database,
    ssl: settings.ssl,
    max: settings.poolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 30_000,
    keepAlive: true,
  });
  // A connection that dies while idle (the database restarted, the pooler dropped it) must not take the server down.
  pool.on("error", (error) => console.error("[db] an idle database connection failed:", error.message));

  return {
    ...runner(pool),
    async transaction(fn, begin) {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query(begin ? `BEGIN; ${begin}` : "BEGIN");
        const result = await fn(runner(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          broken = true; // the connection is gone or confused: do not hand it to anyone else
        }
        throw error;
      } finally {
        client.release(broken);
      }
    },
    end: () => pool.end(),
  };
}
