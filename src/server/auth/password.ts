import "server-only";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { getConfig } from "../config";

/**
 * Password hashing with scrypt (memory-hard, built into Node, no native add-on to install).
 *
 * The stored value is `scrypt$N$r$p$salt$hash` (base64), so the cost can be raised later and old hashes still verify;
 * `needsRehash` tells the login code to upgrade a hash while the user's password is in hand. Every password has its own
 * random 16-byte salt, and comparison is constant-time.
 */

const KEY_LENGTH = 64;
const MAX_PASSWORD_LENGTH = 200;

export interface ScryptCost {
  N: number;
  r: number;
  p: number;
}

/** OWASP's minimum for scrypt is N=2^17,r=8,p=1 (or N=2^16,r=8,p=2); this uses N=2^15 for ~80ms on a small server. */
export const DEFAULT_COST: ScryptCost = { N: 32768, r: 8, p: 1 };
let cost: ScryptCost = DEFAULT_COST;

/** Tests lower the cost so hundreds of hashes stay fast. Refused in production. */
export function setPasswordCostForTests(next: ScryptCost | null) {
  if (getConfig().isProd) throw new Error("The password cost cannot be changed in production.");
  cost = next ?? DEFAULT_COST;
}

const derive = (password: string, salt: Buffer, keylen: number, options: ScryptOptions): Promise<Buffer> =>
  new Promise((resolve, reject) => scryptCallback(password.normalize("NFKC"), salt, keylen, options, (e, key) => (e ? reject(e) : resolve(key))));

const options = (c: ScryptCost): ScryptOptions => ({ N: c.N, r: c.r, p: c.p, maxmem: 256 * c.N * c.r });

export async function hashPassword(password: string): Promise<string> {
  if (password.length > MAX_PASSWORD_LENGTH) throw new Error("password too long");
  const salt = randomBytes(16);
  const key = await derive(password, salt, KEY_LENGTH, options(cost));
  return `scrypt$${cost.N}$${cost.r}$${cost.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

function parse(stored: string): { c: ScryptCost; salt: Buffer; hash: Buffer } | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [N, r, p] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const valid = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
  if (!valid(N, 1 << 20) || (N & (N - 1)) !== 0 || N < 2 || !valid(r, 32) || !valid(p, 16)) return null;
  const salt = Buffer.from(parts[4], "base64");
  const hash = Buffer.from(parts[5], "base64");
  if (!salt.length || !hash.length) return null;
  return { c: { N, r, p }, salt, hash };
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parse(stored);
  if (!parsed || password.length > MAX_PASSWORD_LENGTH) return false;
  const actual = await derive(password, parsed.salt, parsed.hash.length, options(parsed.c));
  return actual.length === parsed.hash.length && timingSafeEqual(actual, parsed.hash);
}

export function needsRehash(stored: string): boolean {
  const parsed = parse(stored);
  return !parsed || parsed.c.N < cost.N || parsed.c.r < cost.r || parsed.c.p < cost.p;
}

let dummy: Promise<string> | null = null;

/**
 * Spends the same time as a real check. Used when the account does not exist so that "unknown email" and "wrong
 * password" take equally long and the response time does not reveal which emails have accounts.
 */
export async function burnPasswordTime(password: string): Promise<void> {
  dummy ??= hashPassword("not-a-real-password-just-a-timing-decoy");
  await verifyPassword(password, await dummy);
}

/* ------------------------------------------------------------------------------------------------- policy */

export { MIN_CUSTOMER_PASSWORD, MIN_STAFF_PASSWORD } from "@/lib/password-rules";

const COMMON = new Set(
  [
    "password", "password1", "password12", "password123", "passw0rd", "12345678", "123456789", "1234567890", "12345678910", "qwerty123", "qwertyuiop",
    "iloveyou", "letmein1", "welcome1", "welcome123", "admin123", "administrator", "changeme", "changeme123", "baddie", "baddie123", "baddiebaddie",
    "pakistan", "pakistan123", "karachi123", "lahore123", "abc12345", "abcd1234", "11111111", "00000000", "88888888", "123123123", "asdfghjkl",
    "zxcvbnm123", "monkey123", "dragon123", "football1", "superman1", "trustno1", "p@ssw0rd", "p@ssword", "passwort", "whatever1",
  ].map((s) => s.toLowerCase())
);

/** Returns what is wrong with a new password, or null when it is acceptable. */
export function validatePassword(password: string, opts: { min: number; email?: string; name?: string }): string | null {
  if (password.length < opts.min) return `Use at least ${opts.min} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return "That password is too easy to guess. Choose something less common.";
  const local = opts.email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) return "Your password should not contain your email address.";
  const first = opts.name?.trim().split(/\s+/)[0]?.toLowerCase();
  if (first && first.length >= 4 && lower === first) return "Your password should not be your name.";
  return null;
}
