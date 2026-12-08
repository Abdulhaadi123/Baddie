/**
 * Discount codes. The server decides whether a code may be used at all (active, inside its dates, not used up) and
 * checks it again when an order is placed; what is shared here is the public description of a code and the arithmetic,
 * so the bag can show the same discount the order will get.
 */
export type CouponType = "percent" | "fixed" | "free-shipping";

export const COUPON_TYPES: { id: CouponType; label: string; hint: string }[] = [
  { id: "percent", label: "Percentage off", hint: "For example 10 takes 10% off the fragrances in the bag." },
  { id: "fixed", label: "Fixed amount off", hint: "A set number of rupees off the fragrances in the bag." },
  { id: "free-shipping", label: "Free delivery", hint: "Standard delivery becomes free." },
];

/** What the browser is told about a code that has been accepted. Never includes usage counts or limits. */
export interface PublicCoupon {
  code: string;
  label: string;
  type: CouponType;
  /** percent (0-100) or PKR amount */
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
}

export type CouponEffect = { ok: true; discount: number; freeShipping: boolean } | { ok: false; reason: string };

/** What this code does to a bag with this subtotal (after sale prices, before delivery). */
export function couponEffect(coupon: PublicCoupon, subtotal: number): CouponEffect {
  if (subtotal < coupon.minSubtotal) return { ok: false, reason: `Add Rs ${(coupon.minSubtotal - subtotal).toLocaleString("en-PK")} more to use ${coupon.code}.` };
  if (coupon.type === "free-shipping") return { ok: true, discount: 0, freeShipping: true };
  let discount = coupon.type === "percent" ? Math.round((subtotal * coupon.value) / 100) : Math.min(coupon.value, subtotal);
  if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  return { ok: true, discount: Math.max(0, Math.min(discount, subtotal)), freeShipping: false };
}

const pkr = (n: number) => `Rs ${n.toLocaleString("en-PK")}`;

/** Plain-language copy for a code, used on the home page offer cards and in the bag. */
export function describeCoupon(c: PublicCoupon): { title: string; text: string; big: string; small: string } {
  const over = c.minSubtotal > 0 ? `on orders over ${pkr(c.minSubtotal)}` : "on any order";
  if (c.type === "percent") {
    return {
      title: `${c.value}% off your order`,
      text: `${c.maxDiscount ? `Up to ${pkr(c.maxDiscount)} off, ` : "Applied "}${over}.`.replace(/^./, (x) => x.toUpperCase()),
      big: `${c.value}%`,
      small: "off",
    };
  }
  if (c.type === "fixed") {
    return { title: `${pkr(c.value)} off ${c.minSubtotal > 0 ? "big baskets" : "your order"}`, text: `${pkr(c.value)} off ${over}.`, big: pkr(c.value), small: "off" };
  }
  return { title: "Free delivery", text: `Free standard delivery ${over}.`, big: "Free", small: "delivery" };
}
