import "server-only";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Server configuration, read from environment variables each time so tests can change them. Every value has a safe
 * default for local development; production needs `AUTH_SECRET` (see `getAuthSecret`).
 */
export interface ServerConfig {
  isProd: boolean;
  /** where the development database, uploads and generated secrets live (git-ignored) */
  dataDir: string;
  /** `file` (default), `memory`, or `postgres` (`supabase` means the same: see src/server/db/postgres.ts). Another database would add its own name here. */
  dbDriver: string;
  /** `local` stores uploads on disk; `cloudinary` keeps them on Cloudinary (src/server/storage/cloudinary.ts). Another service would add its own name here. */
  storageDriver: string;
  /** `outbox` records emails in the admin panel instead of sending them; a real provider adds its own name here. */
  mailDriver: string;
  /** send the session cookie only over HTTPS. On by default in production. */
  cookieSecure: boolean;
  /**
   * How many reverse proxies sit in front of the server and may be believed about the visitor's address (0 = none, the
   * default). Set `TRUST_PROXY=1` behind one proxy you control; Vercel is detected automatically.
   */
  proxyHops: number;
}

const flag = (v: string | undefined, fallback: boolean) => (v === undefined || v === "" ? fallback : !["0", "false", "no", "off"].includes(v.toLowerCase()));

function proxyHops(env: NodeJS.ProcessEnv): number {
  const raw = env.TRUST_PROXY?.trim();
  if (raw) {
    if (/^\d+$/.test(raw)) return Math.min(5, Number(raw));
    // A word we do not recognise (a typo) is no reason to believe forwarded addresses: anyone could then claim any address
    // and dodge the per-address limits. Not believing them only means every visitor shares the proxy's address.
    return ["true", "yes", "on"].includes(raw.toLowerCase()) ? 1 : 0;
  }
  return env.VERCEL ? 1 : 0;
}

export function getConfig(): ServerConfig {
  const env = process.env;
  const isProd = env.NODE_ENV === "production";
  return {
    isProd,
    // Where the server keeps its own data at run time. It is not part of the source, so the bundler must not try to trace
    // (and ship) the whole project for it.
    dataDir: path.resolve(/*turbopackIgnore: true*/ env.BADDIE_DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), ".data")),
    dbDriver: env.DB_DRIVER || "file",
    storageDriver: env.STORAGE_DRIVER || "local",
    mailDriver: env.MAIL_DRIVER || "outbox",
    cookieSecure: flag(env.COOKIE_SECURE, isProd),
    proxyHops: proxyHops(env),
  };
}

const globalForSecret = globalThis as unknown as { __baddieSecret?: Map<string, Buffer> };

/**
 * The key used to sign things the server hands out (order links). Production must provide it through `AUTH_SECRET`
 * (at least 32 random characters, e.g. `openssl rand -base64 48`); the server refuses to guess one there. In development
 * a random key is generated once and kept in the data directory.
 */
export function getAuthSecret(): Buffer {
  const cfg = getConfig();
  const cache = (globalForSecret.__baddieSecret ??= new Map());
  const cacheKey = `${cfg.dataDir}|${process.env.AUTH_SECRET ?? ""}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  let secret: Buffer;
  const fromEnv = process.env.AUTH_SECRET;
  if (fromEnv && fromEnv.length >= 32) secret = Buffer.from(fromEnv, "utf8");
  else if (fromEnv) throw new Error("AUTH_SECRET is set but shorter than 32 characters. Generate one with: openssl rand -base64 48");
  else if (cfg.isProd) throw new Error("AUTH_SECRET is not set. It is required in production. Generate one with: openssl rand -base64 48");
  else {
    const file = path.join(cfg.dataDir, ".auth-secret");
    mkdirSync(cfg.dataDir, { recursive: true });
    if (!existsSync(file)) {
      writeFileSync(file, randomBytes(48).toString("base64url"), { mode: 0o600 });
      chmodSync(file, 0o600);
    }
    secret = Buffer.from(readFileSync(file, "utf8").trim(), "utf8");
  }
  cache.set(cacheKey, secret);
  return secret;
}
