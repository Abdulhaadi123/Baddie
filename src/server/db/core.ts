import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { UNIQUE_FIELDS, type CollectionName, type Schema } from "./schema";
import { NotFound, UniqueViolation, type Comparable, type Database, type FindOptions, type Filter, type Sort, type Writer } from "./types";

/**
 * The shared engine behind the development adapters: records live in memory as `{ collection: { id: record } }`, every
 * write goes through a serialised transaction, and a subclass decides where the state is persisted. A real database
 * adapter does NOT use this file; it implements `Database` from ./types directly with SQL or MongoDB operations.
 */

export type Rec = { id: string; [field: string]: unknown };
export type State = Record<string, Record<string, Rec>>;

const clone = <T>(v: T): T => structuredClone(v);

/* ------------------------------------------------------------------------------------------ filtering and sorting */

function matchesField(actual: unknown, wanted: unknown): boolean {
  if (wanted !== null && typeof wanted === "object" && !Array.isArray(wanted)) {
    const f = wanted as Record<string, unknown>;
    if ("in" in f) return (f.in as unknown[]).some((x) => x === (actual ?? null));
    if ("ne" in f) return (actual ?? null) !== (f.ne ?? null);
    if (actual === null || actual === undefined) return false;
    const a = actual as Comparable;
    if (f.gt !== undefined && !(a > (f.gt as Comparable))) return false;
    if (f.gte !== undefined && !(a >= (f.gte as Comparable))) return false;
    if (f.lt !== undefined && !(a < (f.lt as Comparable))) return false;
    if (f.lte !== undefined && !(a <= (f.lte as Comparable))) return false;
    return true;
  }
  return (actual ?? null) === (wanted ?? null);
}

export function matches(record: Rec, where?: Record<string, unknown>): boolean {
  if (!where) return true;
  for (const key of Object.keys(where)) if (where[key] !== undefined && !matchesField(record[key], where[key])) return false;
  return true;
}

function compareValues(a: unknown, b: unknown): number {
  // nulls sort last in ascending order, like most databases
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function sortRows(rows: Rec[], sort: FindOptions<never>["sort"]): Rec[] {
  const keys = (Array.isArray(sort) ? sort : sort ? [sort] : []) as Sort<Rec>[];
  if (!keys.length) return rows;
  return [...rows].sort((x, y) => {
    for (const k of keys) {
      const c = compareValues(x[k.by], y[k.by]);
      if (c !== 0) return k.dir === "desc" ? -c : c;
    }
    return 0;
  });
}

/* ------------------------------------------------------------------------------------------------ transaction */

/** A unit of work: reads see the committed state plus this transaction's own writes; nothing is stored until `commit`. */
class Tx implements Writer {
  private readonly overlay = new Map<string, Map<string, Rec | null>>();

  constructor(private readonly base: State) {}

  private lookup(collection: string, id: string): Rec | null {
    const o = this.overlay.get(collection);
    if (o?.has(id)) return o.get(id) ?? null;
    return this.base[collection]?.[id] ?? null;
  }

  private rows(collection: string): Rec[] {
    const base = this.base[collection] ?? {};
    const o = this.overlay.get(collection);
    if (!o) return Object.values(base);
    const out: Rec[] = [];
    for (const [id, rec] of Object.entries(base)) if (!o.has(id)) out.push(rec);
    for (const rec of o.values()) if (rec) out.push(rec);
    return out;
  }

  private put(collection: string, rec: Rec | null, id: string) {
    let o = this.overlay.get(collection);
    if (!o) this.overlay.set(collection, (o = new Map()));
    o.set(id, rec);
  }

  private assertUnique(collection: string, rec: Rec) {
    const fields = (UNIQUE_FIELDS as Record<string, readonly string[] | undefined>)[collection];
    if (!fields?.length) return;
    const rows = this.rows(collection);
    for (const field of fields) {
      const value = rec[field];
      if (value === null || value === undefined) continue;
      if (rows.some((r) => r.id !== rec.id && r[field] === value)) throw new UniqueViolation(collection, field, value);
    }
  }

  async get<K extends CollectionName>(collection: K, id: string): Promise<Schema[K] | null> {
    const r = this.lookup(collection, id);
    return r ? (clone(r) as unknown as Schema[K]) : null;
  }

  async find<K extends CollectionName>(collection: K, options: FindOptions<Schema[K]> = {}): Promise<Schema[K][]> {
    let rows = this.rows(collection).filter((r) => matches(r, options.where as Record<string, unknown> | undefined));
    rows = sortRows(rows, options.sort as FindOptions<never>["sort"]);
    const start = options.offset ?? 0;
    if (start || options.limit !== undefined) rows = rows.slice(start, options.limit === undefined ? undefined : start + options.limit);
    return rows.map((r) => clone(r) as unknown as Schema[K]);
  }

  async findOne<K extends CollectionName>(collection: K, where: Filter<Schema[K]>): Promise<Schema[K] | null> {
    const r = this.rows(collection).find((row) => matches(row, where as Record<string, unknown>));
    return r ? (clone(r) as unknown as Schema[K]) : null;
  }

  async count<K extends CollectionName>(collection: K, where?: Filter<Schema[K]>): Promise<number> {
    return this.rows(collection).filter((r) => matches(r, where as Record<string, unknown> | undefined)).length;
  }

  async insert<K extends CollectionName>(collection: K, record: Schema[K]): Promise<Schema[K]> {
    const rec = clone(record) as unknown as Rec;
    if (typeof rec.id !== "string" || !rec.id) throw new Error(`${collection}: a record needs a string id`);
    if (this.lookup(collection, rec.id)) throw new UniqueViolation(collection, "id", rec.id);
    this.assertUnique(collection, rec);
    this.put(collection, rec, rec.id);
    return clone(rec) as unknown as Schema[K];
  }

  async update<K extends CollectionName>(collection: K, id: string, patch: Partial<Omit<Schema[K], "id">>): Promise<Schema[K]> {
    const current = this.lookup(collection, id);
    if (!current) throw new NotFound(collection, id);
    const next = { ...current, ...clone(patch as Record<string, unknown>), id } as Rec;
    this.assertUnique(collection, next);
    this.put(collection, next, id);
    return clone(next) as unknown as Schema[K];
  }

  async upsert<K extends CollectionName>(collection: K, record: Schema[K]): Promise<Schema[K]> {
    const rec = clone(record) as unknown as Rec;
    if (typeof rec.id !== "string" || !rec.id) throw new Error(`${collection}: a record needs a string id`);
    this.assertUnique(collection, rec);
    this.put(collection, rec, rec.id);
    return clone(rec) as unknown as Schema[K];
  }

  async delete<K extends CollectionName>(collection: K, id: string): Promise<boolean> {
    if (!this.lookup(collection, id)) return false;
    this.put(collection, null, id);
    return true;
  }

  async deleteWhere<K extends CollectionName>(collection: K, where: Filter<Schema[K]>): Promise<number> {
    const hit = this.rows(collection).filter((r) => matches(r, where as Record<string, unknown>));
    for (const r of hit) this.put(collection, null, r.id);
    return hit.length;
  }

  async increment(name: string, by = 1): Promise<number> {
    const current = this.lookup("counters", name);
    const value = (typeof current?.value === "number" ? current.value : 0) + by;
    this.put("counters", { id: name, value }, name);
    return value;
  }

  /** Applies this transaction's writes to the committed state. Returns false when it wrote nothing. */
  commit(): boolean {
    let changed = false;
    for (const [collection, rows] of this.overlay) {
      for (const [id, rec] of rows) {
        changed = true;
        if (rec === null) {
          if (this.base[collection]) delete this.base[collection][id];
        } else (this.base[collection] ??= {})[id] = rec;
      }
    }
    return changed;
  }
}

/* ------------------------------------------------------------------------------------------------ the database */

const insideTransaction = new AsyncLocalStorage<true>();

export abstract class StateDatabase implements Database {
  abstract readonly driver: string;
  protected state: State = {};
  private tail: Promise<void> = Promise.resolve();

  /** Called before every read, so an adapter can pick up changes made by another process. */
  protected async beforeRead(): Promise<void> {}
  /** Called while holding the write lock, before a transaction runs. Returns a function that releases any outer lock. */
  protected async beforeWrite(): Promise<() => Promise<void> | void> {
    return () => {};
  }
  /** Stores the committed state. Called after every transaction that wrote something. */
  protected async persist(): Promise<void> {}

  private async exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => (release = resolve));
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async transaction<T>(fn: (tx: Writer) => Promise<T>): Promise<T> {
    if (insideTransaction.getStore()) {
      throw new Error("A transaction was started inside another one. Use the `tx` you were given, not the database.");
    }
    return this.exclusive(async () => {
      const unlock = await this.beforeWrite();
      try {
        return await insideTransaction.run(true, async () => {
          const tx = new Tx(this.state);
          const result = await fn(tx);
          if (tx.commit()) await this.persist();
          return result;
        });
      } finally {
        await unlock();
      }
    });
  }

  private async reader(): Promise<Tx> {
    await this.beforeRead();
    return new Tx(this.state);
  }

  async get<K extends CollectionName>(c: K, id: string) {
    return (await this.reader()).get(c, id);
  }
  async find<K extends CollectionName>(c: K, o?: FindOptions<Schema[K]>) {
    return (await this.reader()).find(c, o);
  }
  async findOne<K extends CollectionName>(c: K, where: Filter<Schema[K]>) {
    return (await this.reader()).findOne(c, where);
  }
  async count<K extends CollectionName>(c: K, where?: Filter<Schema[K]>) {
    return (await this.reader()).count(c, where);
  }
  insert<K extends CollectionName>(c: K, r: Schema[K]) {
    return this.transaction((tx) => tx.insert(c, r));
  }
  update<K extends CollectionName>(c: K, id: string, patch: Partial<Omit<Schema[K], "id">>) {
    return this.transaction((tx) => tx.update(c, id, patch));
  }
  upsert<K extends CollectionName>(c: K, r: Schema[K]) {
    return this.transaction((tx) => tx.upsert(c, r));
  }
  delete<K extends CollectionName>(c: K, id: string) {
    return this.transaction((tx) => tx.delete(c, id));
  }
  deleteWhere<K extends CollectionName>(c: K, where: Filter<Schema[K]>) {
    return this.transaction((tx) => tx.deleteWhere(c, where));
  }
  increment(name: string, by = 1) {
    return this.transaction((tx) => tx.increment(name, by));
  }

  async reset(): Promise<void> {
    await this.exclusive(async () => {
      const unlock = await this.beforeWrite();
      try {
        this.state = {};
        await this.persist();
      } finally {
        await unlock();
      }
    });
  }
}
