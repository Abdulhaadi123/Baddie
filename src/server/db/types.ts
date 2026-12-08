/**
 * THE STORAGE CONTRACT.
 *
 * Everything the shop knows is read and written through this interface, and nothing else. Three adapters implement it
 * (a JSON file for development, an in-memory store for tests and PostgreSQL, for Supabase and the like); another database
 * implements the same ~10 methods, and not one service, page or admin screen changes.
 *
 * What an adapter must guarantee:
 *  - `transaction` runs its callback atomically: either every write inside it is stored, or (if the callback throws) none.
 *    Transactions never interleave, so "read the stock, then subtract" inside one is safe.
 *  - `insert` / `update` / `upsert` reject with `UniqueViolation` when a field listed in `UNIQUE_FIELDS` would repeat.
 *  - Reads return copies: changing a returned record never changes what is stored.
 *  - Do not rely on the order of an object's keys inside a record: PostgreSQL's jsonb does not keep it (arrays keep theirs).
 *    Compare records with `sameValue` (src/lib/same-value.ts), never by their JSON text.
 *  - `find` supports equality, `in`, `ne` and range (`gt`/`gte`/`lt`/`lte`) filters on top-level fields, sorting and paging.
 */
import type { CollectionName, Schema } from "./schema";

export type Comparable = string | number;

export type FieldFilter<V> = V | { in: readonly V[] } | { ne: V } | { gt?: Comparable; gte?: Comparable; lt?: Comparable; lte?: Comparable };

export type Filter<T> = { [K in keyof T]?: FieldFilter<T[K]> };

export interface Sort<T> {
  by: keyof T & string;
  dir?: "asc" | "desc";
}

export interface FindOptions<T> {
  where?: Filter<T>;
  sort?: Sort<T> | Sort<T>[];
  limit?: number;
  offset?: number;
}

export interface Reader {
  get<K extends CollectionName>(collection: K, id: string): Promise<Schema[K] | null>;
  find<K extends CollectionName>(collection: K, options?: FindOptions<Schema[K]>): Promise<Schema[K][]>;
  findOne<K extends CollectionName>(collection: K, where: Filter<Schema[K]>): Promise<Schema[K] | null>;
  count<K extends CollectionName>(collection: K, where?: Filter<Schema[K]>): Promise<number>;
}

export interface Writer extends Reader {
  insert<K extends CollectionName>(collection: K, record: Schema[K]): Promise<Schema[K]>;
  /** Shallow-merges `patch` into the record. Rejects with `NotFound` when there is no such record. */
  update<K extends CollectionName>(collection: K, id: string, patch: Partial<Omit<Schema[K], "id">>): Promise<Schema[K]>;
  /** Inserts, or replaces the whole record when the id exists. */
  upsert<K extends CollectionName>(collection: K, record: Schema[K]): Promise<Schema[K]>;
  delete<K extends CollectionName>(collection: K, id: string): Promise<boolean>;
  deleteWhere<K extends CollectionName>(collection: K, where: Filter<Schema[K]>): Promise<number>;
  /** Adds `by` to a named counter (created at 0) and returns the new value. Used for order numbers. */
  increment(name: string, by?: number): Promise<number>;
}

export interface Database extends Writer {
  transaction<T>(fn: (tx: Writer) => Promise<T>): Promise<T>;
  /** The adapter's name, for the admin "system" page. */
  readonly driver: string;
  /** Removes every record. Only the test adapters implement it. */
  reset?(): Promise<void>;
}

export class UniqueViolation extends Error {
  constructor(
    readonly collection: string,
    readonly field: string,
    readonly value: unknown
  ) {
    super(`${collection}.${field} must be unique, but "${String(value)}" already exists`);
    this.name = "UniqueViolation";
  }
}

export class NotFound extends Error {
  constructor(
    readonly collection: string,
    readonly id: string
  ) {
    super(`${collection} "${id}" was not found`);
    this.name = "NotFound";
  }
}
