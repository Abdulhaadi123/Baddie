import "server-only";
import { couponEffect, type PublicCoupon } from "@/lib/commerce/coupons";
import type { Ctx } from "../context";
import type { CouponRecord } from "../db/schema";
import type { Reader } from "../db/types";
import { LIMITS, addressKey, consume } from "../auth/rate-limit";

/**
 * Discount codes, read side: which codes are live, and whether a code a shopper typed may be used. Creating and editing
 * codes is done by the admin service. Order placement checks a code again inside its own transaction and counts the use.
 */

export const normalizeCode = (code: string): string => code.trim().toUpperCase().replace(/\s+/g, "");

export const toPublicCoupon = (c: CouponRecord): PublicCoupon => ({
  code: c.code,
  label: c.label,
  type: c.type,
  value: c.value,
  minSubtotal: c.minSubtotal,
  maxDiscount: c.maxDiscount,
});

export type CouponCheck = { ok: true } | { ok: false; reason: string };

/** Whether the code may be used right now (the order total is checked separately, by `couponEffect`). */
export function checkCoupon(c: CouponRecord | null | undefined, now: Date): CouponCheck {
  if (!c) return { ok: false, reason: "That code is not valid." };
  if (!c.active) return { ok: false, reason: "That code has ended." };
  if (c.startsAt && new Date(c.startsAt) > now) return { ok: false, reason: "That code is not active yet." };
  if (c.endsAt && new Date(c.endsAt) < now) return { ok: false, reason: "That code has ended." };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { ok: false, reason: "That code has been fully redeemed." };
  return { ok: true };
}

export async function findCouponByCode(db: Reader, code: string): Promise<CouponRecord | null> {
  const normalized = normalizeCode(code);
  return normalized ? db.findOne("coupons", { code: normalized }) : null;
}

/** The codes promoted on the home page that can be used right now. */
export async function featuredCoupons(db: Reader, now: Date): Promise<PublicCoupon[]> {
  const rows = await db.find("coupons", { where: { active: true }, sort: { by: "createdAt" } });
  return rows.filter((c) => c.featured && checkCoupon(c, now).ok).map(toPublicCoupon);
}

export type ApplyResult = { ok: true; coupon: PublicCoupon; discount: number; freeShipping: boolean } | { ok: false; reason: string };

/** The bag's "Apply" button: is this code valid for a bag with this subtotal? Rate limited per address. */
export async function applyCouponCode(ctx: Ctx, input: { code: string; subtotal: number; ip?: string | null }): Promise<ApplyResult> {
  const rule = addressKey("coupon:ip", input.ip);
  if (rule && !(await consume(ctx, rule, LIMITS.couponByIp)).allowed) return { ok: false, reason: "Too many attempts. Please wait a few minutes and try again." };
  const record = await findCouponByCode(ctx.db, input.code);
  const check = checkCoupon(record, ctx.now());
  if (!check.ok || !record) return { ok: false, reason: check.ok ? "That code is not valid." : check.reason };
  const coupon = toPublicCoupon(record);
  const effect = couponEffect(coupon, Math.max(0, Math.floor(input.subtotal)));
  // a code that needs a bigger bag is still accepted: the bag shows how much more to add
  return effect.ok ? { ok: true, coupon, discount: effect.discount, freeShipping: effect.freeShipping } : { ok: true, coupon, discount: 0, freeShipping: false };
}
