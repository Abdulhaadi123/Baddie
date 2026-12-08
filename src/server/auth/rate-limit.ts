import "server-only";
import type { Ctx } from "../context";

/**
 * Database-backed counters, so limits hold across restarts and server instances. Two styles:
 *
 *  - failures: `isLocked` before the work, `recordFailure` when it fails, `clearLimit` when it succeeds. After `limit`
 *    failures inside `windowMs` the key is locked for `lockMs`. Used for logins.
 *  - hits: `consume` counts every request, allowed or not. Used for the contact form, order tracking and reset emails.
 *
 * Keys are free-form strings such as `login:staff:email:ana@x.com`. The caller builds them (see the services).
 */
export interface LimitRule {
  limit: number;
  windowMs: number;
  /** how long a locked key stays locked (failures style). Defaults to the window. */
  lockMs?: number;
}

export interface LimitState {
  allowed: boolean;
  retryAfterSec: number;
}

const OPEN: LimitState = { allowed: true, retryAfterSec: 0 };
const secondsUntil = (iso: string, now: Date) => Math.max(1, Math.ceil((new Date(iso).getTime() - now.getTime()) / 1000));

export async function isLocked(ctx: Ctx, key: string): Promise<LimitState> {
  const row = await ctx.db.get("rateLimits", key);
  const now = ctx.now();
  if (row?.lockedUntil && new Date(row.lockedUntil) > now) return { allowed: false, retryAfterSec: secondsUntil(row.lockedUntil, now) };
  return OPEN;
}

export async function recordFailure(ctx: Ctx, key: string, rule: LimitRule): Promise<LimitState> {
  return ctx.db.transaction(async (tx) => {
    const now = ctx.now();
    const row = await tx.get("rateLimits", key);
    const fresh = !row || now.getTime() - new Date(row.windowStart).getTime() > rule.windowMs;
    const count = (fresh ? 0 : row.count) + 1;
    const windowStart = fresh ? now.toISOString() : row.windowStart;
    let lockedUntil = row?.lockedUntil && new Date(row.lockedUntil) > now ? row.lockedUntil : null;
    if (count >= rule.limit) lockedUntil = new Date(now.getTime() + (rule.lockMs ?? rule.windowMs)).toISOString();
    await tx.upsert("rateLimits", { id: key, count, windowStart, lockedUntil });
    return lockedUntil ? { allowed: false, retryAfterSec: secondsUntil(lockedUntil, now) } : OPEN;
  });
}

export async function clearLimit(ctx: Ctx, key: string): Promise<void> {
  await ctx.db.delete("rateLimits", key);
}

/** Counts one request against the key and says whether it may go ahead. */
export async function consume(ctx: Ctx, key: string, rule: LimitRule): Promise<LimitState> {
  return ctx.db.transaction(async (tx) => {
    const now = ctx.now();
    const row = await tx.get("rateLimits", key);
    const fresh = !row || now.getTime() - new Date(row.windowStart).getTime() > rule.windowMs;
    const count = (fresh ? 0 : row.count) + 1;
    const windowStart = fresh ? now.toISOString() : row.windowStart;
    await tx.upsert("rateLimits", { id: key, count, windowStart, lockedUntil: null });
    if (count <= rule.limit) return OPEN;
    return { allowed: false, retryAfterSec: secondsUntil(new Date(new Date(windowStart).getTime() + rule.windowMs).toISOString(), now) };
  });
}

/**
 * A per-address key, or null when the address is unknown. Without a trusted proxy the server cannot see who is
 * connecting, and sharing one "unknown" bucket would let one visitor lock everybody out, so address limits are simply
 * skipped then and the per-account and per-email limits do the work. Set TRUST_PROXY=1 behind a reverse proxy.
 */
export const addressKey = (prefix: string, ip?: string | null): string | null => (ip ? `${prefix}:${ip}` : null);

export const minutes = (n: number) => n * 60_000;
export const hours = (n: number) => n * 3_600_000;

/** The rules the services use, in one place so they are easy to review and tune. */
export const LIMITS = {
  loginByEmail: { limit: 5, windowMs: minutes(15), lockMs: minutes(15) },
  loginByIp: { limit: 20, windowMs: minutes(15), lockMs: minutes(15) },
  resetByEmail: { limit: 3, windowMs: hours(1) },
  resetByIp: { limit: 10, windowMs: hours(1) },
  registerByIp: { limit: 10, windowMs: hours(1) },
  registerByEmail: { limit: 5, windowMs: hours(1) },
  contactByIp: { limit: 5, windowMs: hours(1) },
  contactByEmail: { limit: 5, windowMs: hours(1) },
  newsletterByIp: { limit: 10, windowMs: hours(1) },
  newsletterByEmail: { limit: 5, windowMs: hours(1) },
  trackByIp: { limit: 30, windowMs: minutes(15) },
  trackByOrder: { limit: 8, windowMs: minutes(15) },
  orderByIp: { limit: 20, windowMs: hours(1) },
  couponByIp: { limit: 60, windowMs: minutes(15) },
} satisfies Record<string, LimitRule>;

/** Deletes counters that expired long ago. Called now and then from login paths; it is cheap and safe to run often. */
export async function purgeRateLimits(ctx: Ctx): Promise<void> {
  const cutoff = new Date(ctx.now().getTime() - 24 * 3_600_000).toISOString();
  const nowIso = ctx.now().toISOString();
  const stale = await ctx.db.find("rateLimits", { where: { windowStart: { lt: cutoff } } });
  await Promise.all(stale.filter((r) => !r.lockedUntil || r.lockedUntil < nowIso).map((r) => ctx.db.delete("rateLimits", r.id)));
}
