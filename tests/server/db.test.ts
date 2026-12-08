import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileDatabase } from "@/server/db/file";
import { MemoryDatabase } from "@/server/db/memory";
import { PostgresDatabase } from "@/server/db/postgres";
import { readPostgresSettings } from "@/server/db/postgres-config";
import { createPgPool } from "@/server/db/postgres-pool";
import { closeSharedPglitePool, dropSchema, sharedPglitePool, throwawaySchema } from "../pglite-pool";
import type { Database } from "@/server/db/types";
import { NotFound, UniqueViolation } from "@/server/db/types";
import type { CustomerRecord, StockMovementRecord } from "@/server/db/schema";

const customer = (id: string, email: string, extra: Partial<CustomerRecord> = {}): CustomerRecord => ({
  id, email, name: id, phone: "", passwordHash: "x", passwordChangedAt: "2026-01-01T00:00:00.000Z", emailVerifiedAt: null,
  newsletter: false, addresses: [], wishlist: [], disabled: false, lastLoginAt: null,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", ...extra,
});

/**
 * The same behaviour is required of every adapter, so the suite runs against each one.
 * `parallel: false` is for an adapter with a single connection (PGlite), which cannot answer a read while a transaction is open.
 */
function contract(name: string, make: () => Promise<{ db: Database; cleanup: () => Promise<void> }>, { parallel = true, skip = false } = {}) {
  (skip ? describe.skip : describe)(`${name} adapter`, () => {
    let db: Database;
    let cleanup: () => Promise<void>;
    beforeEach(async () => ({ db, cleanup } = await make()));
    afterEach(async () => cleanup());

    it("inserts, reads, updates and deletes", async () => {
      await db.insert("customers", customer("c1", "a@x.com"));
      expect((await db.get("customers", "c1"))?.email).toBe("a@x.com");
      const updated = await db.update("customers", "c1", { name: "Ana" });
      expect(updated.name).toBe("Ana");
      expect(updated.email).toBe("a@x.com");
      expect(await db.delete("customers", "c1")).toBe(true);
      expect(await db.get("customers", "c1")).toBeNull();
      expect(await db.delete("customers", "c1")).toBe(false);
    });

    it("rejects duplicate ids and unique fields", async () => {
      await db.insert("customers", customer("c1", "a@x.com"));
      await expect(db.insert("customers", customer("c1", "b@x.com"))).rejects.toBeInstanceOf(UniqueViolation);
      await expect(db.insert("customers", customer("c2", "a@x.com"))).rejects.toBeInstanceOf(UniqueViolation);
      await db.insert("customers", customer("c2", "b@x.com"));
      await expect(db.update("customers", "c2", { email: "a@x.com" })).rejects.toBeInstanceOf(UniqueViolation);
      // updating a record to its own value is not a violation
      await expect(db.update("customers", "c2", { email: "b@x.com", name: "B" })).resolves.toBeTruthy();
    });

    it("update of a missing record fails with NotFound", async () => {
      await expect(db.update("customers", "nope", { name: "x" })).rejects.toBeInstanceOf(NotFound);
    });

    it("returns copies, so callers cannot change stored data by accident", async () => {
      await db.insert("customers", customer("c1", "a@x.com", { wishlist: ["red-flag"] }));
      const read = await db.get("customers", "c1");
      read!.wishlist.push("hacked");
      read!.name = "changed";
      const again = await db.get("customers", "c1");
      expect(again!.wishlist).toEqual(["red-flag"]);
      expect(again!.name).toBe("c1");
    });

    it("filters by equality, in, ne and ranges, then sorts and pages", async () => {
      for (let i = 1; i <= 6; i++) await db.insert("customers", customer(`c${i}`, `u${i}@x.com`, { name: `n${i}`, disabled: i % 2 === 0, createdAt: `2026-01-0${i}T00:00:00.000Z` }));
      expect((await db.find("customers", { where: { disabled: true } })).map((c) => c.id).sort()).toEqual(["c2", "c4", "c6"]);
      expect((await db.find("customers", { where: { id: { in: ["c1", "c3", "zz"] } } })).map((c) => c.id).sort()).toEqual(["c1", "c3"]);
      expect(await db.count("customers", { id: { ne: "c1" } })).toBe(5);
      expect((await db.find("customers", { where: { createdAt: { gte: "2026-01-03T00:00:00.000Z", lt: "2026-01-06T00:00:00.000Z" } }, sort: { by: "createdAt" } })).map((c) => c.id)).toEqual(["c3", "c4", "c5"]);
      const page = await db.find("customers", { sort: { by: "createdAt", dir: "desc" }, limit: 2, offset: 1 });
      expect(page.map((c) => c.id)).toEqual(["c5", "c4"]);
      expect((await db.findOne("customers", { email: "u4@x.com" }))?.id).toBe("c4");
      expect(await db.findOne("customers", { email: "nobody@x.com" })).toBeNull();
    });

    it("null-valued fields match null filters and sort last", async () => {
      await db.insert("customers", customer("c1", "a@x.com", { emailVerifiedAt: "2026-02-01T00:00:00.000Z" }));
      await db.insert("customers", customer("c2", "b@x.com"));
      expect((await db.find("customers", { where: { emailVerifiedAt: null } })).map((c) => c.id)).toEqual(["c2"]);
      expect((await db.find("customers", { sort: { by: "emailVerifiedAt" } })).map((c) => c.id)).toEqual(["c1", "c2"]);
    });

    it("a transaction commits all of its writes together", async () => {
      await db.transaction(async (tx) => {
        await tx.insert("customers", customer("c1", "a@x.com"));
        await tx.insert("customers", customer("c2", "b@x.com"));
        // a transaction sees its own writes, including through find and unique checks
        expect(await tx.count("customers")).toBe(2);
        await expect(tx.insert("customers", customer("c3", "a@x.com"))).rejects.toBeInstanceOf(UniqueViolation);
      });
      expect(await db.count("customers")).toBe(2);
    });

    it("a transaction that throws leaves nothing behind", async () => {
      await db.insert("customers", customer("keep", "keep@x.com"));
      await expect(
        db.transaction(async (tx) => {
          await tx.insert("customers", customer("c1", "a@x.com"));
          await tx.update("customers", "keep", { name: "changed" });
          await tx.delete("customers", "keep");
          throw new Error("boom");
        })
      ).rejects.toThrow("boom");
      expect(await db.get("customers", "c1")).toBeNull();
      expect((await db.get("customers", "keep"))?.name).toBe("keep");
    });

    it.skipIf(!parallel)("uncommitted writes are invisible outside the transaction", async () => {
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const running = db.transaction(async (tx) => {
        await tx.insert("customers", customer("c1", "a@x.com"));
        await gate;
      });
      await new Promise((r) => setTimeout(r, 20));
      expect(await db.get("customers", "c1")).toBeNull();
      release();
      await running;
      expect(await db.get("customers", "c1")).not.toBeNull();
    });

    it("serialises concurrent read-modify-write transactions (no lost updates)", async () => {
      await db.insert("customers", customer("c1", "a@x.com", { wishlist: [] }));
      await Promise.all(
        Array.from({ length: 25 }, (_, i) =>
          db.transaction(async (tx) => {
            const c = (await tx.get("customers", "c1"))!;
            await new Promise((r) => setTimeout(r, Math.random() * 3));
            await tx.update("customers", "c1", { wishlist: [...c.wishlist, `p${i}`] });
          })
        )
      );
      expect((await db.get("customers", "c1"))!.wishlist).toHaveLength(25);
    });

    it("increment is atomic and starts at zero", async () => {
      const values = await Promise.all(Array.from({ length: 20 }, () => db.increment("orders")));
      expect([...values].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      expect(await db.increment("orders", 10)).toBe(30);
    });

    it("refuses a transaction started inside another one", async () => {
      await expect(db.transaction(async () => db.transaction(async () => 1))).rejects.toThrow(/inside another/);
      await expect(db.transaction(async () => db.insert("customers", customer("c1", "a@x.com")))).rejects.toThrow(/inside another/);
    });

    it("deleteWhere removes only the matching records", async () => {
      for (let i = 1; i <= 4; i++) await db.insert("customers", customer(`c${i}`, `u${i}@x.com`, { disabled: i > 2 }));
      expect(await db.deleteWhere("customers", { disabled: true })).toBe(2);
      expect((await db.find("customers")).map((c) => c.id).sort()).toEqual(["c1", "c2"]);
    });

    it("compares numbers and text with gt, gte, lt and lte, and never matches a missing value against a range", async () => {
      const move = (id: string, delta: number): StockMovementRecord => ({ id, at: "2026-01-01T00:00:00.000Z", productId: "p", variantId: null, delta, before: 0, after: delta, reason: "initial", note: null, orderId: null, actorLabel: "test" });
      for (const [id, delta] of [["m1", -5], ["m2", 0], ["m3", 3], ["m4", 10]] as const) await db.insert("stockMovements", move(id, delta));
      const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
      expect(ids(await db.find("stockMovements", { where: { delta: { gt: 0 } }, sort: { by: "delta" } }))).toEqual(["m3", "m4"]);
      expect(ids(await db.find("stockMovements", { where: { delta: { gte: 0, lte: 3 } }, sort: { by: "delta" } }))).toEqual(["m2", "m3"]);
      expect(ids(await db.find("stockMovements", { where: { delta: { lt: 0 } } }))).toEqual(["m1"]);
      expect(ids(await db.find("stockMovements", { where: { delta: { lte: -5 } } }))).toEqual(["m1"]);
      expect(ids(await db.find("stockMovements", { where: { delta: { gt: 3, lt: 10 } } }))).toEqual([]);

      await db.insert("customers", customer("never", "never@x.com", { lastLoginAt: null }));
      await db.insert("customers", customer("lately", "lately@x.com", { lastLoginAt: "2026-02-01T00:00:00.000Z" }));
      expect(ids(await db.find("customers", { where: { lastLoginAt: { gt: "2026-01-01T00:00:00.000Z" } } }))).toEqual(["lately"]);
      expect(ids(await db.find("customers", { where: { lastLoginAt: { lte: "2030-01-01T00:00:00.000Z" } } }))).toEqual(["lately"]);
    });

    it("sorts numbers by value (not as text) and booleans false before true, with several keys", async () => {
      const move = (id: string, delta: number): StockMovementRecord => ({ id, at: "2026-01-01T00:00:00.000Z", productId: "p", variantId: null, delta, before: 0, after: delta, reason: "initial", note: null, orderId: null, actorLabel: "test" });
      for (const [id, delta] of [["a", 100], ["b", 9], ["c", -20], ["d", 9]] as const) await db.insert("stockMovements", move(id, delta));
      const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
      expect(ids(await db.find("stockMovements", { sort: { by: "delta" } }))).toEqual(["c", "b", "d", "a"]);
      expect(ids(await db.find("stockMovements", { sort: [{ by: "delta", dir: "desc" }, { by: "id", dir: "desc" }] }))).toEqual(["a", "d", "b", "c"]);
      for (let i = 1; i <= 4; i++) await db.insert("customers", customer(`c${i}`, `u${i}@x.com`, { disabled: i % 2 === 0 }));
      expect(ids(await db.find("customers", { sort: [{ by: "disabled" }, { by: "id" }] }))).toEqual(["c1", "c3", "c2", "c4"]);
      expect(ids(await db.find("customers", { sort: [{ by: "disabled", dir: "desc" }, { by: "id" }] }))).toEqual(["c2", "c4", "c1", "c3"]);
    });

    it("upserts: inserts, then replaces; keeps unique fields unique; and needs an id", async () => {
      await db.upsert("customers", customer("u1", "a@x.com", { name: "First" }));
      await db.upsert("customers", customer("u1", "a@x.com", { name: "Second" }));
      expect(await db.count("customers")).toBe(1);
      expect((await db.get("customers", "u1"))?.name).toBe("Second");
      await expect(db.upsert("customers", customer("u2", "a@x.com"))).rejects.toBeInstanceOf(UniqueViolation);
      await expect(db.upsert("customers", customer("", "b@x.com"))).rejects.toThrow(/needs a string id/);
      await expect(db.insert("customers", customer("", "b@x.com"))).rejects.toThrow(/needs a string id/);
      expect(await db.count("customers")).toBe(1);
    });
  });
}

contract("memory", async () => ({ db: new MemoryDatabase(), cleanup: async () => {} }));

contract("file", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "baddie-db-"));
  return { db: new FileDatabase(path.join(dir, "db.json")), cleanup: () => rm(dir, { recursive: true, force: true }) };
});

contract(
  "postgres (in-process PGlite)",
  async () => {
    const pool = await sharedPglitePool();
    const schema = throwawaySchema();
    return { db: new PostgresDatabase(pool, { schema }), cleanup: () => dropSchema(pool, schema) };
  },
  { parallel: false }
);
afterAll(closeSharedPglitePool);

// Against a real server (a local Postgres, or a Supabase project made for testing): TEST_DATABASE_URL=postgresql://...
// Each test builds its own throw-away schema and drops it afterwards, so nothing else in that database is touched.
const REAL_SERVER = process.env.TEST_DATABASE_URL;
contract(
  "postgres (real server)",
  async () => {
    const schema = throwawaySchema();
    const pool = createPgPool(readPostgresSettings({ DATABASE_URL: REAL_SERVER, DATABASE_SCHEMA: schema }));
    return {
      db: new PostgresDatabase(pool, { schema }),
      cleanup: async () => {
        await dropSchema(pool, schema);
        await pool.end();
      },
    };
  },
  { skip: !REAL_SERVER }
);

describe("file adapter persistence", () => {
  let dir: string;
  beforeEach(async () => (dir = await mkdtemp(path.join(tmpdir(), "baddie-db-"))));
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("survives a restart", async () => {
    const file = path.join(dir, "db.json");
    await new FileDatabase(file).insert("customers", customer("c1", "a@x.com"));
    expect((await new FileDatabase(file).get("customers", "c1"))?.email).toBe("a@x.com");
  });

  it("sees changes another instance (another process) wrote", async () => {
    const file = path.join(dir, "db.json");
    const a = new FileDatabase(file);
    const b = new FileDatabase(file);
    await a.insert("customers", customer("c1", "a@x.com"));
    await new Promise((r) => setTimeout(r, 60));
    expect((await b.get("customers", "c1"))?.email).toBe("a@x.com");
    await b.insert("customers", customer("c2", "b@x.com"));
    await new Promise((r) => setTimeout(r, 60));
    expect(await a.count("customers")).toBe(2);
  });

  it("two instances writing at once never lose an update", async () => {
    const file = path.join(dir, "db.json");
    const a = new FileDatabase(file);
    const b = new FileDatabase(file);
    await Promise.all(Array.from({ length: 30 }, (_, i) => (i % 2 ? a : b).increment("n")));
    expect(await a.increment("n", 0)).toBe(30);
  });

  it("refuses to start from a file it cannot read, instead of overwriting it", async () => {
    const file = path.join(dir, "db.json");
    await writeFile(file, "{ this is not json");
    expect(() => new FileDatabase(file)).toThrow(/could not be read/);
    expect(await readFile(file, "utf8")).toBe("{ this is not json");
  });

  it("leaves no temporary or lock files behind", async () => {
    const file = path.join(dir, "db.json");
    const db = new FileDatabase(file);
    await db.insert("customers", customer("c1", "a@x.com"));
    expect((await readdir(dir)).sort()).toEqual(["db.json"]);
  });

  it("refuses a file written in a format it does not know, or one that is not a database at all, and leaves it untouched", async () => {
    const file = path.join(dir, "db.json");
    for (const [content, message] of [
      [JSON.stringify({ version: 99, collections: {} }), /unrecognised database format \(version 99\)/],
      [JSON.stringify({ collections: {} }), /unrecognised database format/],
      ["[]", /unrecognised database format/],
      ["null", /could not be read/],
      ["", /could not be read/],
    ] as const) {
      await writeFile(file, content);
      expect(() => new FileDatabase(file), content).toThrow(message);
      expect(await readFile(file, "utf8")).toBe(content);
    }
  });

  it("carries on after a lock left behind by a process that crashed", async () => {
    const file = path.join(dir, "db.json");
    const db = new FileDatabase(file);
    await mkdir(`${file}.lock`);
    const long_ago = new Date(Date.now() - 5 * 60_000);
    await utimes(`${file}.lock`, long_ago, long_ago);
    await db.insert("customers", customer("c1", "a@x.com"));
    expect((await db.get("customers", "c1"))?.email).toBe("a@x.com");
    expect(await readdir(dir)).toEqual(["db.json"]);
  });

  it("gives up with a clear message when another process keeps the lock too long, and works again once it lets go", async () => {
    const file = path.join(dir, "db.json");
    const db = new FileDatabase(file);
    await mkdir(`${file}.lock`); // a recent lock: someone else is writing
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const waiting = db.insert("customers", customer("c1", "a@x.com"));
      const outcome = expect(waiting).rejects.toThrow("The database is locked by another process.");
      await new Promise((resolve) => setTimeout(resolve, 80));
      vi.setSystemTime(new Date(Date.now() + 11_000));
      await outcome;
    } finally {
      vi.useRealTimers();
    }
    await rm(`${file}.lock`, { recursive: true });
    await db.insert("customers", customer("c2", "b@x.com"));
    expect(await db.count("customers")).toBe(1);
    expect(await readdir(dir)).toEqual(["db.json"]);
  });

  it("starts empty when the file is deleted while the server runs, instead of serving records that are gone", async () => {
    const file = path.join(dir, "db.json");
    const db = new FileDatabase(file);
    await db.insert("customers", customer("c1", "a@x.com"));
    await rm(file);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(await db.get("customers", "c1")).toBeNull();
    await db.insert("customers", customer("c2", "b@x.com"));
    expect((await new FileDatabase(file).find("customers")).map((c) => c.id)).toEqual(["c2"]);
  });

  it("reset empties the database for good", async () => {
    const file = path.join(dir, "db.json");
    const db = new FileDatabase(file);
    await db.insert("customers", customer("c1", "a@x.com"));
    await db.reset();
    expect(await db.count("customers")).toBe(0);
    expect(await new FileDatabase(file).count("customers")).toBe(0);
    await new MemoryDatabase().reset();
  });
});
