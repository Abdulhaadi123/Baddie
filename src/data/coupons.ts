export interface Coupon {
  code: string;
  label: string;
  type: "percent" | "fixed" | "free-shipping";
  /** percent (0–100) or PKR amount */
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
  active: boolean;
}

/**
 * SAMPLE coupons so the cart and checkout can be tried end to end. Real codes would be created and validated on the
 * server; nothing here is a live offer.
 */
export const COUPONS: Coupon[] = [
  { code: "BADDIE10", label: "10% off your order (up to Rs 2,000)", type: "percent", value: 10, minSubtotal: 3000, maxDiscount: 2000, active: true },
  { code: "FREESHIP", label: "Free standard delivery", type: "free-shipping", value: 0, minSubtotal: 2000, active: true },
  { code: "FLAGGED500", label: "Rs 500 off orders over Rs 6,000", type: "fixed", value: 500, minSubtotal: 6000, active: true },
  { code: "EXPIRED20", label: "20% off (ended)", type: "percent", value: 20, minSubtotal: 0, active: false },
];
