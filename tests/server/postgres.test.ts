import { afterAll, describe, expect, it } from "vitest";
import { COLLECTION_NAMES, UNIQUE_FIELDS, type CustomerRecord, type StockMovementRecord } from "@/server/db/schema";
import { MemoryDatabase } from "@/server/db/memory";
import { PostgresDatabase, buildWhere, schemaSql, tableName, toJson, type SqlPool } from "@/server/db/postgres";
import { readPostgresSettings } from "@/server/db/postgres-config";
import { createPgPool } from "@/server/db/postgres-pool";
import { UniqueViolation, type Database, type FindOptions } from "@/server/db/types";
import { closeSharedPglitePool, dropSchema, sharedPglitePool, throwawaySchema } from "../pglite-pool";

afterAll(closeSharedPglitePool);

const customer = (id: string, extra: Partial<CustomerRecord> = {}): CustomerRecord => ({
  id, email: `${id}@x.com`, name: id, phone: "0300", passwordHash: "x", passwordChangedAt: "2026-01-01T00:00:00.000Z", emailVerifiedAt: null,
  newsletter: false, addresses: [], wishlist: [], disabled: false, lastLoginAt: null,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", ...extra,
});

async function freshDatabase(options: { schema?: string } = {}) {
  const pool = await sharedPglitePool();
  const schema = options.schema ?? throwawaySchema();
  return { pool, schema, db: new PostgresDatabase(pool, { schema }) };
}

/* ------------------------------------------------------------------------------------------------ settings */

describe("reading the database settings", () => {
  const SUPABASE = "postgresql://postgres.abcdefghij:s3cret-pw@aws-0-eu-west-1.pooler.supabase.com:6543/postgres";

  it("reads a Supabase Transaction pooler address", () => {
    const s = readPostgresSettings({ DATABASE_URL: SUPABASE });
    expect(s).toMatchObject({ host: "aws-0-eu-west-1.pooler.supabase.com", port: 6543, user: "postgres.abcdefghij", password: "s3cret-pw", database: "postgres", schema: "baddie", poolMax: 5, warnings: [] });
    // encrypted, but not verified: Supabase's pooler uses a certificate authority Node does not know
    expect(s.ssl).toEqual({ rejectUnauthorized: false });
  });

  it("decodes percent codes in the user name and password, and takes the database name from the path", () => {
    const s = readPostgresSettings({ DATABASE_URL: "postgres://me%40x:p%40ss%2Fw%3Ard%23@db.example.com/shop" });
    expect(s).toMatchObject({ user: "me@x", password: "p@ss/w:rd#", port: 5432, database: "shop" });
  });

  it("uses POSTGRES_URL (what the Vercel and Supabase integration sets) when DATABASE_URL is not set, and prefers DATABASE_URL", () => {
    expect(readPostgresSettings({ POSTGRES_URL: SUPABASE }).user).toBe("postgres.abcdefghij");
    expect(readPostgresSettings({ DATABASE_URL: SUPABASE, POSTGRES_URL: "postgres://other:pw@elsewhere/x" }).host).toContain("supabase");
  });

  it("also finds POSTGRES_URL under the prefix Vercel adds when a database is connected, but never the direct or Prisma variants", () => {
    const POOLED = "postgres://postgres.abcdefgh:pa55word@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x";
    const DIRECT = "postgres://postgres:pa55word@db.abcdefgh.supabase.co:5432/postgres";
    const s = readPostgresSettings({
      STORAGE_POSTGRES_URL: POOLED,
      STORAGE_POSTGRES_URL_NON_POOLING: DIRECT,
      STORAGE_POSTGRES_PRISMA_URL: DIRECT,
      STORAGE_SUPABASE_URL: "https://abcdefgh.supabase.co",
    });
    expect(s).toMatchObject({ host: "aws-0-us-east-1.pooler.supabase.com", port: 6543, user: "postgres.abcdefgh" });
    // the plain names win over a prefixed one, and the same address under two names is not a conflict
    expect(readPostgresSettings({ STORAGE_POSTGRES_URL: "postgres://other:pw@elsewhere/x", POSTGRES_URL: POOLED }).host).toContain("supabase");
    expect(readPostgresSettings({ STORAGE_POSTGRES_URL: POOLED, OLD_POSTGRES_URL: POOLED }).port).toBe(6543);
    // two different addresses are not guessed between; the message names the variables and never an address (it holds the password)
    let message = "";
    try {
      readPostgresSettings({ STORAGE_POSTGRES_URL: POOLED, OLD_POSTGRES_URL: "postgres://x:SENTINEL-PW@elsewhere/y" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/OLD_POSTGRES_URL, STORAGE_POSTGRES_URL.*DATABASE_URL/);
    expect(message).not.toContain("SENTINEL-PW");
    // an address that only the direct or Prisma variants hold is "missing", not picked up
    expect(() => readPostgresSettings({ STORAGE_POSTGRES_URL_NON_POOLING: DIRECT, STORAGE_POSTGRES_PRISMA_URL: DIRECT })).toThrow(/needs DATABASE_URL/);
  });

  it("says what is missing, and where to find it", () => {
    expect(() => readPostgresSettings({})).toThrow(/DATABASE_URL.*Transaction pooler.*Storage tab/);
    expect(() => readPostgresSettings({ DATABASE_URL: "   " })).toThrow(/DATABASE_URL/);
  });

  it("catches the usual mistakes without repeating the address (it holds the password)", () => {
    const cases: [string, RegExp][] = [
      ["postgresql://postgres.abc:[YOUR-PASSWORD]@host.supabase.com:6543/postgres", /\[YOUR-PASSWORD\]/],
      ["postgresql://postgres.abc:[secretpw123]@host.supabase.com:6543/postgres", /placeholder/],
      ["mysql://u:SENTINEL-PW@host/db", /must start with postgresql/],
      ["SENTINEL-PW host db", /must start with postgresql/],
      ["postgresql://:SENTINEL-PW@host/db", /no user name/],
      ["postgresql://user@host.example.com/db", /no password/],
      ["postgresql://user:SENTINEL-PW@host:0/db", /port/],
      ["postgresql://user:SENTINEL-PW@host:99999/db", /not a valid address/],
      ["postgresql://user:SENTINEL%ZZ-PW@host/db", /percent code/],
      ["postgresql://user:SENTINEL-PW@/db", /(no server name|not a valid address)/],
    ];
    for (const [url, message] of cases) {
      let error: Error | undefined;
      try {
        readPostgresSettings({ DATABASE_URL: url });
      } catch (e) {
        error = e as Error;
      }
      expect(error, url).toBeDefined();
      expect(error!.message, url).toMatch(message);
      expect(error!.message, url).not.toMatch(/SENTINEL|secretpw123|s3cret/);
    }
  });

  it("allows a server on this machine to have no password and no encryption", () => {
    const s = readPostgresSettings({ DATABASE_URL: "postgresql://me@localhost:5432/shop" });
    expect(s).toMatchObject({ host: "localhost", user: "me", password: "", ssl: false });
    expect(readPostgresSettings({ DATABASE_URL: "postgresql://me:pw@[::1]:5432/shop" }).host).toBe("::1");
  });

  it("chooses encryption from DATABASE_SSL, then ?sslmode=, then where the server is", () => {
    const url = "postgresql://u:p@db.example.com/x";
    expect(readPostgresSettings({ DATABASE_URL: url }).ssl).toEqual({ rejectUnauthorized: false });
    expect(readPostgresSettings({ DATABASE_URL: url, DATABASE_SSL: "off" }).ssl).toBe(false);
    expect(readPostgresSettings({ DATABASE_URL: `${url}?sslmode=disable` }).ssl).toBe(false);
    expect(readPostgresSettings({ DATABASE_URL: `${url}?sslmode=require&supa=base-pooler.x` }).ssl).toEqual({ rejectUnauthorized: false });
    expect(readPostgresSettings({ DATABASE_URL: url, DATABASE_SSL: "verify" }).ssl).toEqual({ rejectUnauthorized: true });
    expect(readPostgresSettings({ DATABASE_URL: "postgresql://u:p@localhost/x", DATABASE_SSL: "on" }).ssl).toEqual({ rejectUnauthorized: false });
    expect(() => readPostgresSettings({ DATABASE_URL: url, DATABASE_SSL: "maybe" })).toThrow(/DATABASE_SSL/);
  });

  it("verifies the server when it is given the certificate authority, written on one line or several", () => {
    const pem = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----";
    const url = "postgresql://u:p@db.example.com/x";
    expect(readPostgresSettings({ DATABASE_URL: url, DATABASE_CA_CERT: pem }).ssl).toEqual({ rejectUnauthorized: true, ca: pem });
    expect(readPostgresSettings({ DATABASE_URL: url, DATABASE_CA_CERT: pem.replace(/\n/g, "\\n") }).ssl).toEqual({ rejectUnauthorized: true, ca: pem });
    expect(() => readPostgresSettings({ DATABASE_URL: url, DATABASE_CA_CERT: "not a certificate" })).toThrow(/DATABASE_CA_CERT/);
  });

  it("keeps the shop's tables out of the schemas Supabase publishes", () => {
    const base = { DATABASE_URL: SUPABASE };
    expect(readPostgresSettings({ ...base, DATABASE_SCHEMA: "shop_2" }).schema).toBe("shop_2");
    for (const bad of ["public", "information_schema", "pg_catalog", "Shop", "1shop", 'a"b', "a-b", "x".repeat(42)]) {
      expect(() => readPostgresSettings({ ...base, DATABASE_SCHEMA: bad }), bad).toThrow(/DATABASE_SCHEMA/);
    }
  });

  it("limits the connection pool", () => {
    expect(readPostgresSettings({ DATABASE_URL: SUPABASE, DATABASE_POOL_MAX: "12" }).poolMax).toBe(12);
    for (const bad of ["1", "21", "x", "2.5", "-3"]) expect(() => readPostgresSettings({ DATABASE_URL: SUPABASE, DATABASE_POOL_MAX: bad }), bad).toThrow(/DATABASE_POOL_MAX/);
  });

  it("warns about the Supabase addresses that fail on most hosts", () => {
    expect(readPostgresSettings({ DATABASE_URL: "postgresql://postgres:pw@db.abcdefghij.supabase.co:5432/postgres" }).warnings.join(" ")).toMatch(/IPv6.*Transaction pooler/);
    expect(readPostgresSettings({ DATABASE_URL: "postgresql://postgres.abc:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres", VERCEL: "1" }).warnings.join(" ")).toMatch(/session mode/);
    expect(readPostgresSettings({ DATABASE_URL: "postgresql://postgres.abc:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres" }).warnings).toEqual([]);
  });
});

/* ------------------------------------------------------------------------------------------------ layout */

describe("the tables the adapter makes", () => {
  it("creates one table per collection in its own schema, with row level security on, and nothing in public", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.count("customers");
    const tables = await pool.query("SELECT c.relname AS name, c.relrowsecurity AS rls FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind = 'r' ORDER BY 1", [schema]);
    expect(tables.rows.map((r) => r.name)).toEqual([...COLLECTION_NAMES.map(tableName), "meta"].sort());
    expect(tables.rows.every((r) => r.rls === true)).toBe(true);
    expect(tableName("stockMovements")).toBe("stock_movements");
    const leaked = await pool.query("SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'");
    expect(leaked.rows[0].n).toBe(0);
    await dropSchema(pool, schema);
  });

  it("makes every unique field a unique index, so the database itself refuses a duplicate", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.count("customers");
    const indexes = await pool.query("SELECT tablename, indexdef FROM pg_indexes WHERE schemaname = $1", [schema]);
    for (const [collection, fields] of Object.entries(UNIQUE_FIELDS)) {
      for (const field of fields ?? []) {
        const hit = indexes.rows.find((r) => r.tablename === tableName(collection) && String(r.indexdef).includes("UNIQUE") && String(r.indexdef).includes(`'${field}'`));
        expect(hit, `${collection}.${field}`).toBeDefined();
      }
    }
    // straight at the table, past the adapter: the second row is refused
    const insert = (id: string) => pool.query(`INSERT INTO "${schema}"."customers" (id, data) VALUES ($1, $2::jsonb)`, [id, JSON.stringify({ id, email: "same@x.com" })]);
    await insert("a");
    await expect(insert("b")).rejects.toMatchObject({ code: "23505" });
    await dropSchema(pool, schema);
  });

  it("records the layout version, and leaves existing data alone when another process starts up", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.insert("customers", customer("c1"));
    expect((await pool.query(`SELECT value FROM "${schema}".meta WHERE key = 'schema_version'`)).rows[0].value).toBe("1");
    const second = new PostgresDatabase(pool, { schema });
    expect((await second.get("customers", "c1"))?.id).toBe("c1");
    await dropSchema(pool, schema);
  });

  it("refuses a database laid out by a newer version instead of guessing", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.count("customers");
    await pool.query(`UPDATE "${schema}".meta SET value = '99' WHERE key = 'schema_version'`);
    await expect(new PostgresDatabase(pool, { schema }).count("customers")).rejects.toThrow(/schema version 99/);
    await dropSchema(pool, schema);
  });

  it("is safe to set up twice, and the setup text is the same every time", async () => {
    const { pool, schema } = await freshDatabase();
    await pool.exec(schemaSql(schema));
    await pool.exec(schemaSql(schema));
    expect(schemaSql(schema)).toBe(schemaSql(schema));
    await dropSchema(pool, schema);
  });

  it("will not build SQL from a schema name that could break out of its quotes", async () => {
    const pool = await sharedPglitePool();
    for (const bad of ['a"; DROP SCHEMA public; --', "Upper", "", "a b"]) {
      expect(() => new PostgresDatabase(pool, { schema: bad }), bad).toThrow(/usable schema name/);
      expect(() => schemaSql(bad), bad).toThrow(/usable schema name/);
    }
  });
});

describe("what the adapter will and will not put into SQL", () => {
  it("only searches on plain field names, and only in the collections it knows", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.insert("customers", customer("c1"));
    for (const field of ["email'; DROP TABLE customers; --", "a b", "x)--", ""]) {
      await expect(db.find("customers", { where: { [field]: 1 } as never }), field).rejects.toThrow(/not a field name/);
      await expect(db.find("customers", { sort: { by: field } as never }), field).rejects.toThrow(/not a field name/);
    }
    await expect(db.find('customers"; DROP SCHEMA x; --' as never)).rejects.toThrow(/Unknown collection/);
    expect(await db.count("customers")).toBe(1);
    await dropSchema(pool, schema);
  });

  it("keeps values out of the SQL text: they travel as parameters", () => {
    const params: unknown[] = [];
    const sql = buildWhere({ email: "x' OR '1'='1", delta: { gt: 5, lte: 9 }, tag: { in: ["a", "b'; --"] } }, params);
    expect(sql).not.toMatch(/OR '1'|; --/);
    expect(params).toContain(JSON.stringify("x' OR '1'='1"));
    expect(params).toEqual(expect.arrayContaining([5, 9]));
  });

  it("drops what Postgres cannot store in text (NUL, a lone half of an emoji) instead of failing the request", async () => {
    expect(JSON.parse(toJson({ a: "x\u0000y", b: "ok 😀 and \uD83D alone", c: ["\uDE00"] }))).toEqual({ a: "xy", b: "ok 😀 and � alone", c: ["�"] });
    const { pool, schema, db } = await freshDatabase();
    await db.insert("customers", customer("c1", { name: "Sa\u0000ra \uD83D" }));
    expect((await db.get("customers", "c1"))?.name).toBe("Sara �");
    await dropSchema(pool, schema);
  });
});

describe("behaviour the other adapters have and the shared tests do not spell out", () => {
  it("returns records in the order they were added, and breaks ties that way", async () => {
    const { pool, schema, db } = await freshDatabase();
    for (const id of ["c3", "c1", "c2", "c0"]) await db.insert("customers", customer(id, { createdAt: id === "c0" ? "2025-01-01T00:00:00.000Z" : "2026-01-01T00:00:00.000Z" }));
    expect((await db.find("customers")).map((c) => c.id)).toEqual(["c3", "c1", "c2", "c0"]);
    expect((await db.find("customers", { sort: { by: "createdAt" } })).map((c) => c.id)).toEqual(["c0", "c3", "c1", "c2"]);
    await db.upsert("customers", customer("c1", { name: "again" })); // replacing keeps its place
    expect((await db.find("customers")).map((c) => c.id)).toEqual(["c3", "c1", "c2", "c0"]);
    await dropSchema(pool, schema);
  });

  it("an update with undefined clears the field, as it does in the other adapters", async () => {
    const { pool, schema, db } = await freshDatabase();
    const memory = new MemoryDatabase();
    for (const d of [db, memory] as Database[]) {
      await d.insert("customers", customer("c1", { phone: "0300" }));
      const after = await d.update("customers", "c1", { phone: undefined, name: "New" } as never);
      expect(after.name).toBe("New");
      expect("phone" in JSON.parse(JSON.stringify(after))).toBe(false);
      expect(JSON.parse(JSON.stringify(await d.get("customers", "c1")))).toEqual(JSON.parse(JSON.stringify(after)));
    }
    await dropSchema(pool, schema);
  });

  it("ignores an id in an update patch, and keeps the rest of the record", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.insert("customers", customer("c1"));
    const after = await db.update("customers", "c1", { id: "hijacked", name: "N" } as never);
    expect(after).toMatchObject({ id: "c1", name: "N", email: "c1@x.com" });
    expect(await db.get("customers", "hijacked")).toBeNull();
    await dropSchema(pool, schema);
  });

  it("names the field and value that clashed", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.insert("customers", customer("c1", { email: "a@x.com" }));
    const clash = async (run: () => Promise<unknown>) => (await run().then(() => null, (e) => e)) as UniqueViolation;
    expect(await clash(() => db.insert("customers", customer("c1", { email: "z@x.com" })))).toMatchObject({ collection: "customers", field: "id", value: "c1" });
    expect(await clash(() => db.insert("customers", customer("c2", { email: "a@x.com" })))).toMatchObject({ field: "email", value: "a@x.com" });
    await db.insert("customers", customer("c3", { email: "c@x.com" }));
    expect(await clash(() => db.update("customers", "c3", { email: "a@x.com" }))).toMatchObject({ field: "email", value: "a@x.com" });
    expect(await clash(() => db.upsert("customers", customer("c4", { email: "a@x.com" })))).toMatchObject({ field: "email" });
    await dropSchema(pool, schema);
  });

  it("keeps a transaction usable after a duplicate was refused, and rolls back everything when it fails later", async () => {
    const { pool, schema, db } = await freshDatabase();
    await db.insert("customers", customer("keep", { email: "keep@x.com" }));
    await expect(
      db.transaction(async (tx) => {
        await tx.insert("customers", customer("c1", { email: "a@x.com" }));
        await expect(tx.insert("customers", customer("c2", { email: "keep@x.com" }))).rejects.toBeInstanceOf(UniqueViolation);
        await expect(tx.update("customers", "c1", { email: "keep@x.com" })).rejects.toBeInstanceOf(UniqueViolation);
        await tx.insert("customers", customer("c3", { email: "c@x.com" })); // still works
        throw new Error("stop here");
      })
    ).rejects.toThrow("stop here");
    expect((await db.find("customers")).map((c) => c.id)).toEqual(["keep"]);
    await dropSchema(pool, schema);
  });

  it("counts from the number it is told, by any step, and keeps separate counters apart", async () => {
    const { pool, schema, db } = await freshDatabase();
    expect(await db.increment("orders")).toBe(1);
    expect(await db.increment("orders", 10241)).toBe(10242);
    expect(await db.increment("other", 5)).toBe(5);
    expect(await db.increment("orders", 0)).toBe(10242);
    expect(await db.get("counters", "orders")).toEqual({ id: "orders", value: 10242 });
    await dropSchema(pool, schema);
  });
});

/* ------------------------------------------------------------------------------------------------ same answers as the in-memory adapter */

/** A small seeded random number generator, so a failure can be repeated. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("answers every query the way the in-memory adapter does", () => {
  const NAMES = ["alice", "Bob", "carol", "Dave", "éclair", "zed", "Zed", "", "a b", "10", "9", "Zoë"];
  const DAYS = ["2026-01-01", "2026-01-02", "2026-01-02", "2026-01-05", "2026-02-01"].map((d) => `${d}T00:00:00.000Z`);
  const REASONS = ["initial", "sale", "restock", "correction"] as const;

  type Spec = { field: string; kind: "string" | "number" | "boolean" | "nullable-string"; values: unknown[] };
  const customerSpecs: Spec[] = [
    { field: "name", kind: "string", values: NAMES },
    { field: "disabled", kind: "boolean", values: [true, false] },
    { field: "newsletter", kind: "boolean", values: [true, false] },
    { field: "createdAt", kind: "string", values: DAYS },
    { field: "emailVerifiedAt", kind: "nullable-string", values: [null, ...DAYS] },
    { field: "lastLoginAt", kind: "nullable-string", values: [null, ...DAYS] },
  ];
  const moveSpecs: Spec[] = [
    { field: "delta", kind: "number", values: [-5, -1, 0, 0, 1, 3, 10, 100] },
    { field: "before", kind: "number", values: [0, 1, 2, 50] },
    { field: "productId", kind: "string", values: ["p1", "p2", "p10"] },
    { field: "note", kind: "nullable-string", values: [null, "x", "Y", "a note"] },
    { field: "orderId", kind: "nullable-string", values: [null, "o1", "o2"] },
    { field: "reason", kind: "string", values: [...REASONS] },
    { field: "at", kind: "string", values: DAYS },
  ];

  const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)];

  function where(r: () => number, specs: Spec[]): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (let i = r() * 3; i > 0; i--) {
      const spec = pick(r, specs);
      const value = () => (r() < 0.15 ? (spec.kind === "number" ? 7 : spec.kind === "boolean" ? true : "nope") : pick(r, spec.values));
      const choice = r();
      if (choice < 0.3) out[spec.field] = value();
      else if (choice < 0.5) out[spec.field] = { in: Array.from({ length: 1 + Math.floor(r() * 3) }, value) };
      else if (choice < 0.65) out[spec.field] = { ne: value() };
      else if (spec.kind === "boolean") out[spec.field] = { ne: pick(r, [true, false]) };
      else {
        const range: Record<string, unknown> = {};
        for (const op of ["gt", "gte", "lt", "lte"]) if (r() < 0.35) range[op] = pick(r, spec.values.filter((v) => v !== null));
        out[spec.field] = range;
      }
    }
    return out;
  }

  function options(r: () => number, specs: Spec[]): FindOptions<never> {
    const sort = Array.from({ length: Math.floor(r() * 4) }, () => ({ by: pick(r, [...specs.map((s) => s.field), "id"]), dir: pick(r, ["asc", "desc"] as const) }));
    return {
      where: where(r, specs) as never,
      sort: sort.length ? sort : undefined,
      limit: r() < 0.4 ? Math.floor(r() * 12) : undefined,
      offset: r() < 0.3 ? Math.floor(r() * 6) : undefined,
    };
  }

  it("gives the same ids in the same order for 400 random searches over two collections", async () => {
    const r = random(20261208);
    const { pool, schema, db: postgres } = await freshDatabase();
    const memory = new MemoryDatabase();
    for (const db of [postgres, memory] as Database[]) {
      const q = random(7);
      for (let i = 0; i < 60; i++) {
        await db.insert("customers", customer(`c${String(i).padStart(3, "0")}`, {
          name: pick(q, NAMES), disabled: q() < 0.5, newsletter: q() < 0.3, createdAt: pick(q, DAYS),
          emailVerifiedAt: q() < 0.5 ? null : pick(q, DAYS), lastLoginAt: q() < 0.6 ? null : pick(q, DAYS),
        }));
        const move: StockMovementRecord = {
          id: `m${String(i).padStart(3, "0")}`, at: pick(q, DAYS), productId: pick(q, ["p1", "p2", "p10"]), variantId: null,
          delta: pick(q, [-5, -1, 0, 0, 1, 3, 10, 100]), before: pick(q, [0, 1, 2, 50]), after: 0, reason: pick(q, REASONS),
          note: q() < 0.4 ? null : pick(q, ["x", "Y", "a note"]), orderId: q() < 0.5 ? null : pick(q, ["o1", "o2"]), actorLabel: "test",
        };
        await db.insert("stockMovements", move);
      }
    }
    for (let i = 0; i < 400; i++) {
      const [collection, specs] = (i % 2 ? ["customers", customerSpecs] : ["stockMovements", moveSpecs]) as ["customers" | "stockMovements", Spec[]];
      const o = options(r, specs) as FindOptions<never>;
      const label = `${collection} ${JSON.stringify(o)}`;
      const ids = async (db: Database) => (await db.find(collection, o as never)).map((x) => (x as { id: string }).id);
      expect(await ids(postgres), label).toEqual(await ids(memory));
      expect(await postgres.count(collection, o.where as never), label).toBe(await memory.count(collection, o.where as never));
      expect((await postgres.findOne(collection, (o.where ?? {}) as never))?.id ?? null, label).toBe((await memory.findOne(collection, (o.where ?? {}) as never))?.id ?? null);
    }
    await dropSchema(pool, schema);
  }, 120_000);

  it("deletes the same records", async () => {
    const r = random(99);
    const { pool, schema, db: postgres } = await freshDatabase();
    const memory = new MemoryDatabase();
    for (const db of [postgres, memory] as Database[]) {
      const q = random(3);
      for (let i = 0; i < 40; i++) await db.insert("customers", customer(`c${String(i).padStart(3, "0")}`, { name: pick(q, NAMES), disabled: q() < 0.5, createdAt: pick(q, DAYS), lastLoginAt: q() < 0.5 ? null : pick(q, DAYS) }));
    }
    for (let i = 0; i < 25; i++) {
      const w = where(r, customerSpecs) as never;
      expect(await postgres.deleteWhere("customers", w), JSON.stringify(w)).toBe(await memory.deleteWhere("customers", w));
    }
    expect((await postgres.find("customers")).map((c) => c.id)).toEqual((await memory.find("customers")).map((c) => c.id));
    await dropSchema(pool, schema);
  });
});

/* ------------------------------------------------------------------------------------------------ a real server: several connections at once */

const REAL_SERVER = process.env.TEST_DATABASE_URL;

describe.skipIf(!REAL_SERVER)("against a real server, with several connections at once", () => {
  const open = (schema: string, max = 5): { pool: SqlPool; db: PostgresDatabase } => {
    const pool = createPgPool(readPostgresSettings({ DATABASE_URL: REAL_SERVER, DATABASE_SCHEMA: schema, DATABASE_POOL_MAX: String(max) }));
    return { pool, db: new PostgresDatabase(pool, { schema }) };
  };

  it("two server instances starting on an empty database at the same moment both come up", async () => {
    const schema = throwawaySchema();
    const [a, b, c] = [open(schema), open(schema), open(schema)];
    try {
      await Promise.all([a, b, c].map(({ db }) => db.count("customers")));
      await a.db.insert("customers", customer("c1"));
      expect(await b.db.count("customers")).toBe(1);
    } finally {
      await dropSchema(a.pool, schema);
      await Promise.all([a, b, c].map(({ pool }) => pool.end()));
    }
  });

  it("transactions from different server instances never interleave: no update is lost", async () => {
    const schema = throwawaySchema();
    const [a, b] = [open(schema), open(schema)];
    try {
      await a.db.insert("customers", customer("c1", { wishlist: [] }));
      await Promise.all(
        Array.from({ length: 40 }, (_, i) =>
          (i % 2 ? a : b).db.transaction(async (tx) => {
            const c = (await tx.get("customers", "c1"))!;
            await new Promise((r) => setTimeout(r, Math.random() * 4));
            await tx.update("customers", "c1", { wishlist: [...c.wishlist, `p${i}`] });
          })
        )
      );
      expect((await a.db.get("customers", "c1"))!.wishlist).toHaveLength(40);
    } finally {
      await dropSchema(a.pool, schema);
      await Promise.all([a, b].map(({ pool }) => pool.end()));
    }
  }, 60_000);

  it("order numbers from different server instances are all different and in sequence", async () => {
    const schema = throwawaySchema();
    const [a, b] = [open(schema), open(schema)];
    try {
      const numbers = await Promise.all(Array.from({ length: 60 }, (_, i) => (i % 2 ? a : b).db.transaction((tx) => tx.increment("orders"))));
      expect([...numbers].sort((x, y) => x - y)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
    } finally {
      await dropSchema(a.pool, schema);
      await Promise.all([a, b].map(({ pool }) => pool.end()));
    }
  }, 60_000);

  it("two instances adding the same email at once: exactly one wins, the other gets a UniqueViolation", async () => {
    const schema = throwawaySchema();
    const [a, b] = [open(schema), open(schema)];
    try {
      await a.db.count("customers");
      const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => (i % 2 ? a : b).db.insert("customers", customer(`c${i}`, { email: "same@x.com" }))));
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      for (const r of results) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(UniqueViolation);
    } finally {
      await dropSchema(a.pool, schema);
      await Promise.all([a, b].map(({ pool }) => pool.end()));
    }
  }, 60_000);

  it("a pool of two is enough: a read made while a transaction is open does not wait for it", async () => {
    const schema = throwawaySchema();
    const { pool, db } = open(schema, 2);
    try {
      await db.insert("customers", customer("c1"));
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const open1 = db.transaction(async (tx) => {
        await tx.update("customers", "c1", { name: "inside" });
        await gate;
      });
      await new Promise((r) => setTimeout(r, 50));
      expect((await db.get("customers", "c1"))?.name).toBe("c1");
      release();
      await open1;
      expect((await db.get("customers", "c1"))?.name).toBe("inside");
    } finally {
      await dropSchema(pool, schema);
      await pool.end();
    }
  });

  it("says what is wrong in plain words when the database cannot be used, and never shows the password", async () => {
    const url = new URL(REAL_SERVER!);
    const attempt = async (patch: (u: URL) => void) => {
      const u = new URL(REAL_SERVER!);
      patch(u);
      const pool = createPgPool(readPostgresSettings({ DATABASE_URL: u.toString(), DATABASE_SCHEMA: throwawaySchema() }));
      const db = new PostgresDatabase(pool);
      try {
        return await db.count("customers").then(() => "", (e: Error) => e.message);
      } finally {
        await pool.end();
      }
    };
    const wrongPassword = await attempt((u) => (u.password = "SENTINEL-wrong-password"));
    expect(wrongPassword).toMatch(/user name or password was refused/);
    expect(wrongPassword).not.toContain("SENTINEL");
    expect(await attempt((u) => (u.port = "1"))).toMatch(/nothing is listening/);
    expect(await attempt((u) => (u.pathname = "/no_such_database"))).toMatch(/database does not exist/);
    expect(url.password.length).toBeGreaterThan(0);
  }, 60_000);

  it("works again by itself once a database that was unreachable comes back", async () => {
    const schema = throwawaySchema();
    const real = open(schema);
    let failures = 2;
    const flaky: SqlPool = {
      ...real.pool,
      query: (text, params) => (failures-- > 0 ? Promise.reject(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" })) : real.pool.query(text, params)),
      exec: (sql) => real.pool.exec(sql),
      transaction: (fn, begin) => real.pool.transaction(fn, begin),
    };
    const db = new PostgresDatabase(flaky, { schema });
    try {
      await expect(db.count("customers")).rejects.toThrow(/nothing is listening/);
      await expect(db.count("customers")).rejects.toThrow(/nothing is listening/);
      expect(await db.count("customers")).toBe(0);
    } finally {
      await dropSchema(real.pool, schema);
      await real.pool.end();
    }
  });
});
