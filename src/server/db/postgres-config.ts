/**
 * Where the PostgreSQL database is (Supabase, Neon, or any other Postgres) and how to talk to it, read from the
 * environment. This file only parses: nothing here connects.
 *
 * The connection string contains the database password, so an error message here names the variable and says what is
 * wrong, and never repeats what was in it.
 */
export type Env = Readonly<Record<string, string | undefined>>;

export interface PostgresSettings {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  /** `false` is a plain connection; otherwise TLS, which is checked against a certificate authority only when one is given */
  ssl: false | { rejectUnauthorized: boolean; ca?: string };
  /** the private schema (never the exposed `public` one) that holds the shop's tables */
  schema: string;
  /** how many connections one server process may hold open */
  poolMax: number;
  /** things worth telling whoever set this up, shown by `npm run db:check` and once in the server log */
  warnings: string[];
}

export const DEFAULT_SCHEMA = "baddie";
const SCHEMA_NAME = /^[a-z_][a-z0-9_]{0,40}$/;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1"]);

const trimmed = (value: string | undefined) => (value ?? "").trim();

function words(text: string | undefined): string {
  return trimmed(text).toLowerCase();
}

/**
 * The pooled address as Vercel names it when a database is connected with a prefix (STORAGE_POSTGRES_URL). The direct
 * (..._NON_POOLING) and Prisma (..._PRISMA_URL) variants do not end this way, so they are never picked up by mistake.
 */
const PREFIXED_URL = /^[A-Z][A-Z0-9_]*_(?:POSTGRES|DATABASE)_URL$/;

/** The variables that hold such an address (names only), and the distinct addresses in them. */
function prefixedUrls(env: Env): { names: string[]; addresses: string[] } {
  const names = Object.keys(env)
    .filter((name) => PREFIXED_URL.test(name) && trimmed(env[name]))
    .sort();
  return { names, addresses: [...new Set(names.map((name) => trimmed(env[name])))] };
}

/**
 * The connection string, from `DATABASE_URL` or (the name the Vercel and Supabase integration uses) `POSTGRES_URL`, or that
 * name with the prefix Vercel adds when a database is connected (`STORAGE_POSTGRES_URL`). Empty when there is none, and
 * also when differently prefixed variables hold different addresses: the shop does not guess which database is meant.
 */
export function postgresUrlFrom(env: Env): string {
  const own = trimmed(env.DATABASE_URL) || trimmed(env.POSTGRES_URL);
  if (own) return own;
  const { addresses } = prefixedUrls(env);
  return addresses.length === 1 ? addresses[0] : "";
}

export function readPostgresSettings(env: Env): PostgresSettings {
  const raw = postgresUrlFrom(env);
  if (!raw) {
    const { names, addresses } = prefixedUrls(env);
    if (addresses.length > 1) {
      throw new Error(`These variables hold different database addresses: ${names.join(", ")}. Set DATABASE_URL to the one the shop should use.`);
    }
    throw new Error(
      "DB_DRIVER=postgres needs DATABASE_URL, the database connection string. In Supabase it is under Project Settings, Database, Connection string: choose the Transaction pooler and copy the address. On Vercel, adding Supabase from the project's Storage tab sets POSTGRES_URL for you."
    );
  }
  const bad = (why: string) =>
    new Error(`DATABASE_URL ${why} It should look like postgresql://USER:PASSWORD@HOST:6543/postgres, with any special characters in the password written as percent codes (for example @ as %40).`);

  if (/\[YOUR-PASSWORD\]/i.test(raw)) {
    throw new Error("DATABASE_URL still has the [YOUR-PASSWORD] placeholder from the Supabase dashboard. Replace it, brackets included, with your database password.");
  }
  if (!/^postgres(ql)?:\/\//i.test(raw)) throw bad("must start with postgresql:// (or postgres://).");

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw bad("is not a valid address.");
  }

  const decode = (part: string) => {
    try {
      return decodeURIComponent(part);
    } catch {
      throw bad("has a broken percent code in the user name or password.");
    }
  };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host) throw bad("has no server name.");
  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw bad("has a port that is not a number between 1 and 65535.");
  const user = decode(url.username);
  const password = decode(url.password);
  if (!user) throw bad("has no user name.");
  if (/^\[.*\]$/.test(password)) {
    throw new Error("DATABASE_URL still has a placeholder where the password goes. Replace it, brackets included, with your database password.");
  }
  const local = LOOPBACK.has(host);
  if (!password && !local) throw bad("has no password.");
  const database = decode(url.pathname.replace(/^\//, "")) || "postgres";

  // TLS: DATABASE_SSL wins, then ?sslmode= in the address, then "on unless the server is on this machine"
  const sslSetting = words(env.DATABASE_SSL);
  const sslmode = words(url.searchParams.get("sslmode") ?? undefined);
  let useSsl = !local;
  if (sslSetting) {
    if (["off", "false", "0", "no", "disable"].includes(sslSetting)) useSsl = false;
    else if (["on", "true", "1", "yes", "require", "verify"].includes(sslSetting)) useSsl = true;
    else throw new Error('DATABASE_SSL must be "on", "off" or "verify".');
  } else if (sslmode === "disable") useSsl = false;
  else if (sslmode) useSsl = true;

  const ca = trimmed(env.DATABASE_CA_CERT).replace(/\\n/g, "\n");
  if (ca && !/-----BEGIN CERTIFICATE-----/.test(ca)) throw new Error("DATABASE_CA_CERT must be the certificate text, starting with -----BEGIN CERTIFICATE-----.");
  // Supabase's pooler presents a certificate from its own authority, which Node does not know, so the connection is
  // encrypted but not verified unless that authority's certificate is supplied (or DATABASE_SSL=verify for a public one).
  const ssl = useSsl ? { rejectUnauthorized: Boolean(ca) || sslSetting === "verify", ...(ca ? { ca } : {}) } : false;

  const schema = trimmed(env.DATABASE_SCHEMA) || DEFAULT_SCHEMA;
  if (!SCHEMA_NAME.test(schema)) {
    throw new Error("DATABASE_SCHEMA must be lower-case letters, numbers and underscores, starting with a letter or underscore (up to 41 characters).");
  }
  if (schema === "public" || schema === "information_schema" || schema.startsWith("pg_")) {
    throw new Error(
      `DATABASE_SCHEMA cannot be "${schema}". The shop's tables must live in a schema of their own: Supabase publishes everything in "public" through a web API.`
    );
  }

  const poolText = trimmed(env.DATABASE_POOL_MAX);
  const poolMax = poolText ? Number(poolText) : 5;
  if (!Number.isInteger(poolMax) || poolMax < 2 || poolMax > 20) throw new Error("DATABASE_POOL_MAX must be a whole number from 2 to 20.");

  const warnings: string[] = [];
  if (/^db\.[a-z0-9]+\.supabase\.co$/i.test(host)) {
    warnings.push(
      "This is Supabase's direct connection address. It works only over IPv6 and allows few connections, so most hosting (Vercel included) cannot use it. Use the Transaction pooler address from Project Settings, Database."
    );
  }
  if (/\.pooler\.supabase\.com$/i.test(host) && port === 5432 && env.VERCEL) {
    warnings.push("Port 5432 on the Supabase pooler is session mode. On Vercel use the Transaction pooler, port 6543.");
  }

  return { host, port, user, password, database, ssl, schema, poolMax, warnings };
}
