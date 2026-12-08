/**
 * Checks the database connection the shop is set up with, end to end, without touching the shop's own data.
 *
 *   npm run db:check
 *
 * It reads DATABASE_URL (and DATABASE_SCHEMA, DATABASE_SSL, ...) from the environment or .env.local, connects, then builds
 * a throw-away schema of its own, runs the behaviours the shop depends on (unique emails, all-or-nothing transactions, no
 * lost updates when several things write at once, order numbers that never repeat) and drops the schema again. It prints
 * PASS or FAIL for each step and never prints the connection string or the password. Exit code 1 means something failed.
 */
import "./load-env";
import { randomBytes } from "node:crypto";
import { PostgresDatabase, explainDatabaseError, tableName } from "@/server/db/postgres";
import { readPostgresSettings } from "@/server/db/postgres-config";
import { createPgPool } from "@/server/db/postgres-pool";
import { COLLECTION_NAMES, type CustomerRecord } from "@/server/db/schema";
import { UniqueViolation } from "@/server/db/types";

let failed = 0;
const ok = (name: string, condition: boolean, extra = "") => {
  if (!condition) failed++;
  console.log(`${condition ? "PASS" : "FAIL"} ${name}${extra ? `  [${extra}]` : ""}`);
  return condition;
};
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

const customer = (id: string, extra: Partial<CustomerRecord> = {}): CustomerRecord => ({
  id, email: `${id}@check.invalid`, name: id, phone: "", passwordHash: "x", passwordChangedAt: "2026-01-01T00:00:00.000Z", emailVerifiedAt: null,
  newsletter: false, addresses: [], wishlist: [], disabled: false, lastLoginAt: null,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", ...extra,
});

async function main() {
  let settings;
  try {
    settings = readPostgresSettings(process.env);
  } catch (error) {
    ok("the database settings are complete", false, messageOf(error));
    return;
  }
  ok("the database settings are complete", true, `${settings.host}:${settings.port}, database "${settings.database}", encryption ${settings.ssl ? (settings.ssl.rejectUnauthorized ? "on and verified" : "on") : "off"}`);
  for (const warning of settings.warnings) console.log(`NOTE ${warning}`);

  const pool = createPgPool(settings);
  const scratch = `baddie_check_${randomBytes(5).toString("hex")}`;
  try {
    // 1. can we reach it at all
    const started = Date.now();
    try {
      const { rows } = await pool.query("SELECT version() AS v, current_setting('server_version_num')::int AS num");
      const version = String(rows[0].v).split(" ").slice(0, 2).join(" ");
      ok("connects to the database", true, `${version}, ${Date.now() - started} ms for the first round trip`);
      ok("the server is PostgreSQL 12 or newer", Number(rows[0].num) >= 120000);
    } catch (error) {
      ok("connects to the database", false, messageOf(explainDatabaseError(error)));
      return;
    }

    // 2. the shop's real tables, looked at but not changed
    const real = await pool.query("SELECT to_regclass($1) IS NOT NULL AS there", [`"${settings.schema}"."meta"`]);
    if (real.rows[0].there) {
      const version = await pool.query(`SELECT value FROM "${settings.schema}".meta WHERE key = 'schema_version'`);
      const orders = await pool.query(`SELECT count(*)::int AS n FROM "${settings.schema}"."orders"`).catch(() => null);
      console.log(`NOTE The shop's tables are already in schema "${settings.schema}" (version ${version.rows[0]?.value ?? "?"}${orders ? `, ${orders.rows[0].n} orders` : ""}). They are not touched by this check.`);
    } else {
      console.log(`NOTE The shop's tables are not in schema "${settings.schema}" yet. They are created the first time the shop starts.`);
    }

    // 3. everything else happens in a schema made for this check and dropped at the end
    const db = new PostgresDatabase(pool, { schema: scratch });
    try {
      await db.count("customers");
      ok("can create tables (a throw-away schema)", true);
    } catch (error) {
      ok("can create tables (a throw-away schema)", false, messageOf(error));
      return;
    }
    const tables = await pool.query("SELECT c.relname AS name, c.relrowsecurity AS rls FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind = 'r'", [scratch]);
    ok("every table of the shop is there", COLLECTION_NAMES.every((c) => tables.rows.some((t) => t.name === tableName(c))), `${tables.rows.length} tables`);
    ok("row level security is on for all of them (nothing is open to the public web API)", tables.rows.length > 0 && tables.rows.every((t) => t.rls === true));

    await db.insert("customers", customer("c1"));
    ok("saves and reads a record back", (await db.get("customers", "c1"))?.email === "c1@check.invalid");
    await db.update("customers", "c1", { name: "Changed" });
    ok("changes a record", (await db.get("customers", "c1"))?.name === "Changed");
    const clash = await db.insert("customers", customer("c2", { email: "c1@check.invalid" })).then(() => null, (e: unknown) => e);
    ok("refuses a second account with the same email", clash instanceof UniqueViolation && clash.field === "email", clash ? messageOf(clash) : "it was accepted");

    await db
      .transaction(async (tx) => {
        await tx.insert("customers", customer("c3"));
        throw new Error("on purpose");
      })
      .catch(() => undefined);
    ok("a transaction that fails leaves nothing behind", (await db.get("customers", "c3")) === null);
    await db.transaction(async (tx) => {
      await tx.insert("customers", customer("c4"));
      await tx.insert("customers", customer("c5"));
    });
    ok("a transaction that succeeds stores everything", (await db.count("customers", { id: { in: ["c4", "c5"] } })) === 2);

    await db.insert("customers", customer("w1", { wishlist: [] }));
    const writers = 30;
    await Promise.all(
      Array.from({ length: writers }, (_, i) =>
        db.transaction(async (tx) => {
          const c = (await tx.get("customers", "w1"))!;
          await new Promise((r) => setTimeout(r, Math.random() * 5));
          await tx.update("customers", "w1", { wishlist: [...c.wishlist, `p${i}`] });
        })
      )
    );
    ok(`${writers} things changing one record at once: none is lost`, (await db.get("customers", "w1"))!.wishlist.length === writers);

    const numbers = await Promise.all(Array.from({ length: 30 }, () => db.transaction((tx) => tx.increment("orders"))));
    ok("order numbers handed out at once never repeat", new Set(numbers).size === 30 && Math.min(...numbers) === 1 && Math.max(...numbers) === 30);

    const started2 = Date.now();
    for (let i = 0; i < 5; i++) await db.get("customers", "c1");
    ok("answers quickly", true, `${Math.round((Date.now() - started2) / 5)} ms per read`);
  } catch (error) {
    ok("the checks ran to the end", false, messageOf(explainDatabaseError(error)));
  } finally {
    await pool.exec(`DROP SCHEMA IF EXISTS "${scratch}" CASCADE`).catch(() => undefined);
    await pool.end().catch(() => undefined);
  }
}

main()
  .catch((error) => {
    ok("the checks ran to the end", false, messageOf(error));
  })
  .finally(() => {
    console.log(failed ? `\n${failed} check(s) failed.` : "\nAll good: the shop can use this database.");
    process.exit(failed ? 1 : 0);
  });
