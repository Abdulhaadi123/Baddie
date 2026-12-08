import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { COLLECTION_NAMES, UNIQUE_FIELDS, type CollectionName, type Schema } from "./schema";
import { DEFAULT_SCHEMA } from "./postgres-config";
import { NotFound, UniqueViolation, type Database, type Filter, type FindOptions, type Sort, type Writer } from "./types";

/**
 * The shop's data in PostgreSQL (Supabase, Neon, or any Postgres), behind the same `Database` interface the file and
 * memory adapters implement, so no service, page or admin screen knows which one is in use.
 *
 * Layout: one table per collection in a private schema (default "baddie"), each with `id text primary key`, `seq`
 * (the order records were added, so unsorted reads and ties come back in the order the other adapters give) and
 * `data jsonb` (the record). Unique fields are real unique indexes. Row level security is on and nothing is granted
 * to the public roles, and the schema is not one Supabase publishes through its web API.
 *
 * Transactions: each runs on one connection and first takes a database-wide advisory lock, so transactions never
 * interleave, which is the guarantee the services rely on ("read the stock, then subtract" is safe), even across many
 * server instances. A single statement outside a transaction is atomic on its own.
 *
 * It talks to the database through `SqlPool`, so tests can run it on an in-process Postgres and production uses `pg`
 * (see postgres-pool.ts).
 */

export interface SqlResult {
  rows: Record<string, unknown>[];
  /** rows changed by an INSERT, UPDATE or DELETE (or returned by a SELECT) */
  rowCount: number;
}

export interface SqlRunner {
  query(text: string, params?: readonly unknown[]): Promise<SqlResult>;
  /** Several statements in one go, with no parameters (used for the schema and for the start of a transaction). */
  exec(sql: string): Promise<void>;
}

export interface SqlPool extends SqlRunner {
  /** Runs `fn` on one connection between BEGIN and COMMIT (ROLLBACK when it throws). `begin` runs right after BEGIN. */
  transaction<T>(fn: (tx: SqlRunner) => Promise<T>, begin?: string): Promise<T>;
  end(): Promise<void>;
}

/** Bump when the layout changes. A database written by a newer version is refused rather than guessed at. */
export const SCHEMA_VERSION = 1;

type Rec = { id: string; [field: string]: unknown };

/* ------------------------------------------------------------------------------------------------ names */

const SCHEMA_NAME = /^[a-z_][a-z0-9_]{0,40}$/;
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;
const snake = (name: string) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** `stockMovements` is the table `stock_movements`. */
export const tableName = (collection: string) => snake(collection);

const KNOWN = new Set<string>(COLLECTION_NAMES);
const uniqueFields = (collection: string): readonly string[] => (UNIQUE_FIELDS as Record<string, readonly string[] | undefined>)[collection] ?? [];
const uniqueIndexName = (collection: string, field: string) => `${tableName(collection)}_${snake(field)}_key`;

/** Field names go into the SQL text (so that an index on the same expression can be used), so only plain names are allowed. */
function fieldName(field: string): string {
  if (!FIELD_NAME.test(field)) throw new Error(`"${field}" is not a field name this database can search on.`);
  return field;
}

/* ------------------------------------------------------------------------------------------------ values */

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * JSON for a jsonb column. Postgres refuses two things JSON.stringify happily writes: the NUL character and a lone half
 * of an emoji. Both can arrive in text a visitor typed, so they are dropped or replaced instead of failing the request.
 */
export function toJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) => (typeof v === "string" ? v.replace(/\u0000/g, "").replace(LONE_SURROGATE, "�") : v)) ?? "null";
}

/* ------------------------------------------------------------------------------------------------ filters and sorting */

/** The SQL for a `where`, pushing its values onto `params`. Matches core.ts's `matches` in every case, including null and missing. */
export function buildWhere(where: Record<string, unknown> | undefined, params: unknown[]): string {
  const parts: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  for (const [field, wanted] of Object.entries(where ?? {})) {
    if (wanted === undefined) continue;
    const name = fieldName(field);
    const json = `data->'${name}'`; // jsonb, or SQL NULL when the key is missing
    const text = `data->>'${name}'`; // text, or SQL NULL when the key is missing or holds a JSON null

    if (wanted !== null && typeof wanted === "object" && !Array.isArray(wanted)) {
      const f = wanted as Record<string, unknown>;
      if ("in" in f) {
        const list = (f.in as unknown[]).map((x) => x ?? null);
        const real = list.filter((x) => x !== null);
        const alternatives: string[] = [];
        if (real.length) alternatives.push(`${json} IN (SELECT jsonb_array_elements(${bind(toJson(real))}::jsonb))`);
        if (list.length > real.length) alternatives.push(`${text} IS NULL`);
        parts.push(alternatives.length ? `(${alternatives.join(" OR ")})` : "FALSE");
      } else if ("ne" in f) {
        parts.push(f.ne === null || f.ne === undefined ? `${text} IS NOT NULL` : `${json} IS DISTINCT FROM ${bind(toJson(f.ne))}::jsonb`);
      } else {
        parts.push(`${text} IS NOT NULL`); // a missing value never matches a range
        for (const [op, symbol] of [["gt", ">"], ["gte", ">="], ["lt", "<"], ["lte", "<="]] as const) {
          const bound = f[op];
          if (bound === undefined) continue;
          if (typeof bound === "number") parts.push(`(CASE WHEN jsonb_typeof(${json}) = 'number' THEN (${text})::numeric END) ${symbol} ${bind(bound)}::numeric`);
          else parts.push(`(CASE WHEN jsonb_typeof(${json}) = 'string' THEN ${text} END) COLLATE "C" ${symbol} ${bind(String(bound))}::text COLLATE "C"`);
        }
      }
    } else if (wanted === null) {
      parts.push(`${text} IS NULL`);
    } else {
      parts.push(`${json} = ${bind(toJson(wanted))}::jsonb`);
    }
  }
  return parts.length ? parts.join(" AND ") : "TRUE";
}

/**
 * ORDER BY with the other adapters' rules: missing and null values last (first when descending), numbers by value,
 * false before true, text by character code (the "C" collation, not the database's language rules), and ties in the
 * order the records were added.
 */
export function buildOrder(sort: FindOptions<never>["sort"]): string {
  const keys = (Array.isArray(sort) ? sort : sort ? [sort] : []) as Sort<Rec>[];
  const terms: string[] = [];
  for (const key of keys) {
    const name = fieldName(key.by);
    const dir = key.dir === "desc" ? "DESC" : "ASC";
    const json = `data->'${name}'`;
    const text = `data->>'${name}'`;
    terms.push(
      `(${text} IS NULL) ${dir}`,
      `(CASE WHEN jsonb_typeof(${json}) = 'number' THEN (${text})::numeric END) ${dir}`,
      `(CASE WHEN jsonb_typeof(${json}) = 'boolean' THEN (${text})::boolean END) ${dir}`,
      `(CASE WHEN jsonb_typeof(${json}) = 'string' THEN ${text} END) COLLATE "C" ${dir}`
    );
  }
  terms.push("seq ASC");
  return terms.join(", ");
}

const wholeNumber = (n: number | undefined, fallback: number) => (n === undefined ? fallback : Math.max(0, Math.floor(n)));

/* ------------------------------------------------------------------------------------------------ reads and writes */

function requireId(collection: string, rec: Rec) {
  if (typeof rec.id !== "string" || !rec.id) throw new Error(`${collection}: a record needs a string id`);
}

/** Postgres' own report of a unique index being broken, turned into the `UniqueViolation` the services expect. */
function asUniqueViolation(collection: string, error: unknown, rec: Record<string, unknown>): unknown {
  const e = error as { code?: string; constraint?: string };
  if (e?.code !== "23505") return error;
  if (e.constraint === `${tableName(collection)}_pkey`) return new UniqueViolation(collection, "id", rec.id);
  const field = uniqueFields(collection).find((f) => uniqueIndexName(collection, f) === e.constraint);
  return field ? new UniqueViolation(collection, field, rec[field]) : error;
}

/** The operations, run on whatever connection it is given: the pool for a single statement, one connection for a transaction. */
class PgWriter implements Writer {
  constructor(
    private readonly sql: SqlRunner,
    private readonly schema: string
  ) {}

  private table(collection: string): string {
    if (!KNOWN.has(collection)) throw new Error(`Unknown collection "${collection}".`);
    return `${quote(this.schema)}.${quote(tableName(collection))}`;
  }

  async get<K extends CollectionName>(collection: K, id: string): Promise<Schema[K] | null> {
    const { rows } = await this.sql.query(`SELECT data FROM ${this.table(collection)} WHERE id = $1`, [id]);
    return (rows[0]?.data as Schema[K] | undefined) ?? null;
  }

  async find<K extends CollectionName>(collection: K, options: FindOptions<Schema[K]> = {}): Promise<Schema[K][]> {
    const params: unknown[] = [];
    const where = buildWhere(options.where as Record<string, unknown> | undefined, params);
    let text = `SELECT data FROM ${this.table(collection)} WHERE ${where} ORDER BY ${buildOrder(options.sort as FindOptions<never>["sort"])}`;
    const offset = wholeNumber(options.offset, 0);
    if (options.limit !== undefined) text += ` LIMIT ${wholeNumber(options.limit, 0)}`;
    if (offset) text += ` OFFSET ${offset}`;
    const { rows } = await this.sql.query(text, params);
    return rows.map((r) => r.data as Schema[K]);
  }

  async findOne<K extends CollectionName>(collection: K, where: Filter<Schema[K]>): Promise<Schema[K] | null> {
    return (await this.find(collection, { where, limit: 1 }))[0] ?? null;
  }

  async count<K extends CollectionName>(collection: K, where?: Filter<Schema[K]>): Promise<number> {
    const params: unknown[] = [];
    const { rows } = await this.sql.query(`SELECT count(*)::int AS n FROM ${this.table(collection)} WHERE ${buildWhere(where as Record<string, unknown> | undefined, params)}`, params);
    return Number(rows[0]?.n ?? 0);
  }

  async insert<K extends CollectionName>(collection: K, record: Schema[K]): Promise<Schema[K]> {
    const rec = record as unknown as Rec;
    requireId(collection, rec);
    // DO NOTHING (rather than letting Postgres raise an error) keeps an open transaction usable after a duplicate,
    // as it is in the other adapters. Which field clashed is worked out afterwards.
    const { rows } = await this.sql.query(`INSERT INTO ${this.table(collection)} (id, data) VALUES ($1, $2::jsonb) ON CONFLICT DO NOTHING RETURNING data`, [rec.id, toJson(rec)]);
    if (rows.length) return rows[0].data as Schema[K];
    throw await this.whatClashed(collection, rec);
  }

  async update<K extends CollectionName>(collection: K, id: string, patch: Partial<Omit<Schema[K], "id">>): Promise<Schema[K]> {
    const changes: Record<string, unknown> = { ...(patch as Record<string, unknown>) };
    delete changes.id;
    const cleared = Object.keys(changes).filter((k) => changes[k] === undefined);
    const touched = uniqueFields(collection).filter((f) => changes[f] !== undefined && changes[f] !== null);
    if (touched.length) {
      if (!(await this.get(collection, id))) throw new NotFound(collection, id);
      await this.assertNoClash(collection, { ...changes, id }, touched);
    }
    try {
      const { rows } = await this.sql.query(
        `UPDATE ${this.table(collection)} SET data = (data || $2::jsonb) - ARRAY(SELECT jsonb_array_elements_text($3::jsonb)) WHERE id = $1 RETURNING data`,
        [id, toJson(changes), JSON.stringify(cleared)]
      );
      if (!rows.length) throw new NotFound(collection, id);
      return rows[0].data as Schema[K];
    } catch (error) {
      throw asUniqueViolation(collection, error, { ...changes, id });
    }
  }

  async upsert<K extends CollectionName>(collection: K, record: Schema[K]): Promise<Schema[K]> {
    const rec = record as unknown as Rec;
    requireId(collection, rec);
    await this.assertNoClash(collection, rec, uniqueFields(collection));
    try {
      const { rows } = await this.sql.query(
        `INSERT INTO ${this.table(collection)} (id, data) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data RETURNING data`,
        [rec.id, toJson(rec)]
      );
      return rows[0].data as Schema[K];
    } catch (error) {
      throw asUniqueViolation(collection, error, rec);
    }
  }

  async delete<K extends CollectionName>(collection: K, id: string): Promise<boolean> {
    const { rowCount } = await this.sql.query(`DELETE FROM ${this.table(collection)} WHERE id = $1`, [id]);
    return rowCount > 0;
  }

  async deleteWhere<K extends CollectionName>(collection: K, where: Filter<Schema[K]>): Promise<number> {
    const params: unknown[] = [];
    const { rowCount } = await this.sql.query(`DELETE FROM ${this.table(collection)} WHERE ${buildWhere(where as Record<string, unknown>, params)}`, params);
    return rowCount;
  }

  async increment(name: string, by = 1): Promise<number> {
    // one statement, so two servers adding at once each get their own number
    const { rows } = await this.sql.query(
      `INSERT INTO ${this.table("counters")} AS c (id, data) VALUES ($1, jsonb_build_object('id', $1::text, 'value', $2::numeric))
       ON CONFLICT (id) DO UPDATE SET data = jsonb_set(c.data, '{value}', to_jsonb(COALESCE((c.data->>'value')::numeric, 0) + $2::numeric))
       RETURNING (data->>'value')::numeric AS value`,
      [name, by]
    );
    return Number(rows[0].value);
  }

  /** Throws `UniqueViolation` when another record already has one of these unique values. */
  private async assertNoClash(collection: string, rec: Record<string, unknown>, fields: readonly string[]) {
    for (const field of fields) {
      const value = rec[field];
      if (value === null || value === undefined) continue;
      const { rows } = await this.sql.query(`SELECT 1 FROM ${this.table(collection)} WHERE data->>'${fieldName(field)}' = $1::text AND id <> $2 LIMIT 1`, [String(value), rec.id]);
      if (rows.length) throw new UniqueViolation(collection, field, value);
    }
  }

  /** After an insert that stored nothing: say which unique value was taken, the id first, like the other adapters. */
  private async whatClashed(collection: string, rec: Rec): Promise<Error> {
    const { rows } = await this.sql.query(`SELECT 1 FROM ${this.table(collection)} WHERE id = $1`, [rec.id]);
    if (rows.length) return new UniqueViolation(collection, "id", rec.id);
    try {
      await this.assertNoClash(collection, rec, uniqueFields(collection));
    } catch (error) {
      return error as Error;
    }
    return new Error(`${collection}: the record could not be saved because another change got there first. Please try again.`);
  }
}

/* ------------------------------------------------------------------------------------------------ the database */

const insideTransaction = new AsyncLocalStorage<true>();

export interface PostgresOptions {
  /** the schema the shop's tables live in (default "baddie") */
  schema?: string;
  /** shown once in the server log, e.g. "this address will not work from most hosts" */
  warnings?: readonly string[];
}

export class PostgresDatabase implements Database {
  readonly driver = "postgres";
  readonly schema: string;
  private readonly direct: PgWriter;
  private ready: Promise<void> | null = null;

  constructor(
    private readonly pool: SqlPool,
    options: PostgresOptions = {}
  ) {
    this.schema = options.schema ?? DEFAULT_SCHEMA;
    if (!SCHEMA_NAME.test(this.schema)) throw new Error(`"${this.schema}" is not a usable schema name.`);
    this.direct = new PgWriter(pool, this.schema);
    for (const warning of options.warnings ?? []) console.warn(`[db] ${warning}`);
  }

  /** Closes the connections. A server never needs this; scripts and tests do. */
  close(): Promise<void> {
    return this.pool.end();
  }

  /* ---- setting the tables up (once per process, and only when they are not there yet) ---- */

  /** The version written when the tables were made, or null when they are not there. Outside a transaction only: a missing table is an error. */
  private async currentVersion(): Promise<number | null> {
    try {
      const { rows } = await this.pool.query(`SELECT value FROM ${quote(this.schema)}.${quote("meta")} WHERE key = 'schema_version'`);
      return rows.length ? Number(rows[0].value) : null;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "42P01" || code === "3F000") return null; // no such table or schema yet
      throw error;
    }
  }

  /** The same, inside a transaction, where an error would end the transaction, so the table is looked for first. */
  private async versionWithin(tx: SqlRunner): Promise<number | null> {
    const meta = `${quote(this.schema)}.${quote("meta")}`;
    const { rows: exists } = await tx.query("SELECT to_regclass($1) IS NOT NULL AS there", [meta]);
    if (!exists[0]?.there) return null;
    const { rows } = await tx.query(`SELECT value FROM ${meta} WHERE key = 'schema_version'`);
    return rows.length ? Number(rows[0].value) : null;
  }

  private async migrate(): Promise<void> {
    const found = await this.currentVersion();
    if (found === SCHEMA_VERSION) return;
    if (found !== null) {
      throw new Error(`This database was set up by a different version of the shop (schema version ${found}, this one understands ${SCHEMA_VERSION}). Update the shop, or point DATABASE_SCHEMA at an empty schema.`);
    }
    await this.pool.transaction(async (tx) => {
      // two servers starting at once must not both create the tables
      await tx.exec(`SELECT pg_advisory_xact_lock(hashtextextended('${this.schema}:migrate', 0))`);
      if ((await this.versionWithin(tx)) === SCHEMA_VERSION) return;
      await tx.exec(schemaSql(this.schema));
    });
  }

  private async ensure(): Promise<void> {
    this.ready ??= this.migrate().catch((error) => {
      this.ready = null; // a database that was briefly unreachable should work once it is back, without a restart
      throw explainDatabaseError(error);
    });
    await this.ready;
  }

  /* ---- the Database interface ---- */

  private noNesting() {
    if (insideTransaction.getStore()) throw new Error("A transaction was started inside another one. Use the `tx` you were given, not the database.");
  }

  async transaction<T>(fn: (tx: Writer) => Promise<T>): Promise<T> {
    this.noNesting();
    await this.ensure();
    const begin = `SET LOCAL lock_timeout = '20s'; SELECT pg_advisory_xact_lock(hashtextextended('${this.schema}:transaction', 0))`;
    return this.pool
      .transaction((client) => insideTransaction.run(true, () => fn(new PgWriter(client, this.schema))), begin)
      .catch((error) => {
        throw explainDatabaseError(error);
      });
  }

  private async read<T>(run: () => Promise<T>): Promise<T> {
    await this.ensure();
    return run().catch((error) => {
      throw explainDatabaseError(error);
    });
  }

  private async write<T>(run: () => Promise<T>): Promise<T> {
    this.noNesting();
    return this.read(run);
  }

  get<K extends CollectionName>(c: K, id: string) {
    return this.read(() => this.direct.get(c, id));
  }
  find<K extends CollectionName>(c: K, o?: FindOptions<Schema[K]>) {
    return this.read(() => this.direct.find(c, o));
  }
  findOne<K extends CollectionName>(c: K, where: Filter<Schema[K]>) {
    return this.read(() => this.direct.findOne(c, where));
  }
  count<K extends CollectionName>(c: K, where?: Filter<Schema[K]>) {
    return this.read(() => this.direct.count(c, where));
  }
  insert<K extends CollectionName>(c: K, r: Schema[K]) {
    return this.write(() => this.direct.insert(c, r));
  }
  update<K extends CollectionName>(c: K, id: string, patch: Partial<Omit<Schema[K], "id">>) {
    return this.write(() => this.direct.update(c, id, patch));
  }
  upsert<K extends CollectionName>(c: K, r: Schema[K]) {
    return this.write(() => this.direct.upsert(c, r));
  }
  delete<K extends CollectionName>(c: K, id: string) {
    return this.write(() => this.direct.delete(c, id));
  }
  deleteWhere<K extends CollectionName>(c: K, where: Filter<Schema[K]>) {
    return this.write(() => this.direct.deleteWhere(c, where));
  }
  increment(name: string, by = 1) {
    return this.write(() => this.direct.increment(name, by));
  }
}

/** Connection trouble in plain words. The messages Postgres and Node give never contain the password. */
export function explainDatabaseError(error: unknown): unknown {
  const e = error as { code?: string; message?: string };
  const hint: Record<string, string> = {
    ECONNREFUSED: "nothing is listening at that address and port",
    ENOTFOUND: "that server name does not exist (check the host in DATABASE_URL)",
    EAI_AGAIN: "the server name could not be looked up right now",
    ENETUNREACH: "that network is not reachable from here (Supabase's direct address needs IPv6; use the Transaction pooler address)",
    ETIMEDOUT: "the connection timed out",
    "28P01": "the user name or password was refused",
    "28000": "the user name or password was refused",
    "3D000": "that database does not exist",
    "57P03": "the database is still starting up",
    "53300": "the database has no free connections",
    "55P03": "the database stayed busy with another change for too long",
  };
  const why = e?.code ? hint[e.code] : undefined;
  if (!why) return error;
  const wrapped = new Error(`The database could not be used: ${why}.`, { cause: error });
  return wrapped;
}

/* ------------------------------------------------------------------------------------------------ the tables */

/** Everything needed for an empty schema. Safe to run twice. */
export function schemaSql(schema: string): string {
  if (!SCHEMA_NAME.test(schema)) throw new Error(`"${schema}" is not a usable schema name.`);
  const s = quote(schema);
  const out: string[] = [`CREATE SCHEMA IF NOT EXISTS ${s};`, `CREATE TABLE IF NOT EXISTS ${s}.${quote("meta")} (key text PRIMARY KEY, value text NOT NULL);`];
  const tables = [...COLLECTION_NAMES.map((c) => tableName(c)), "meta"];
  for (const collection of COLLECTION_NAMES) {
    out.push(`CREATE TABLE IF NOT EXISTS ${s}.${quote(tableName(collection))} (id text PRIMARY KEY, seq bigint GENERATED ALWAYS AS IDENTITY, data jsonb NOT NULL);`);
  }
  for (const collection of COLLECTION_NAMES) {
    for (const field of uniqueFields(collection)) {
      out.push(`CREATE UNIQUE INDEX IF NOT EXISTS ${quote(uniqueIndexName(collection, field))} ON ${s}.${quote(tableName(collection))} ((data->>'${fieldName(field)}'));`);
    }
  }
  // lookups the services make on every request or in a loop; everything else is a small table
  for (const [collection, field] of [["orders", "customerId"], ["sessions", "subjectId"], ["tokens", "subjectId"], ["stockMovements", "productId"], ["products", "status"]] as const) {
    out.push(`CREATE INDEX IF NOT EXISTS ${quote(`${tableName(collection)}_${snake(field)}_idx`)} ON ${s}.${quote(tableName(collection))} ((data->'${field}'));`);
  }
  // never reachable through Supabase's web API: private schema, row level security on, nothing granted to its public roles
  for (const table of tables) out.push(`ALTER TABLE ${s}.${quote(table)} ENABLE ROW LEVEL SECURITY;`);
  out.push(
    `DO $$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON SCHEMA %I FROM %I', '${schema}', r); EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', '${schema}', r); END IF; END LOOP; END $$;`,
    `INSERT INTO ${s}.${quote("meta")} (key, value) VALUES ('schema_version', '${SCHEMA_VERSION}') ON CONFLICT (key) DO NOTHING;`
  );
  return out.join("\n");
}
