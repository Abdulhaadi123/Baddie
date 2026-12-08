"use server";

import type { PublicCoupon } from "@/lib/commerce/coupons";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { applyCouponCode } from "@/server/services/coupons";

export type CouponAnswer = { ok: true; coupon: PublicCoupon } | { ok: false; reason: string };

/** The bag's "Apply" button. The code is checked again, with the real prices, when the order is placed. */
export async function applyCouponAction(code: string, subtotal: number): Promise<CouponAnswer> {
  const text = typeof code === "string" ? code.trim().slice(0, 40) : "";
  if (!text) return { ok: false, reason: "Enter a code." };
  const [ctx, info] = [await getContext(), await clientInfo()];
  const result = await applyCouponCode(ctx, { code: text, subtotal: Number.isFinite(subtotal) ? subtotal : 0, ip: info.ip });
  return result.ok ? { ok: true, coupon: result.coupon } : { ok: false, reason: result.reason };
}
