import type { CouponRecord } from "@/server/db/schema";

const SEEDED_AT = "2026-12-01T00:00:00.000Z";

type Seed = Pick<CouponRecord, "code" | "label" | "type" | "value" | "minSubtotal" | "maxDiscount" | "active" | "featured">;

/**
 * SAMPLE coupons so the cart and checkout can be tried end to end. They are ordinary records: edit, disable or delete
 * them in the admin panel under Coupons. Nothing here is a live offer.
 */
const COUPONS: Seed[] = [
  { code: "BADDIE10", label: "10% off your order (up to Rs 2,000)", type: "percent", value: 10, minSubtotal: 3000, maxDiscount: 2000, active: true, featured: true },
  { code: "FREESHIP", label: "Free standard delivery", type: "free-shipping", value: 0, minSubtotal: 2000, maxDiscount: null, active: true, featured: false },
  { code: "FLAGGED500", label: "Rs 500 off orders over Rs 6,000", type: "fixed", value: 500, minSubtotal: 6000, maxDiscount: null, active: true, featured: true },
  { code: "EXPIRED20", label: "20% off (ended)", type: "percent", value: 20, minSubtotal: 0, maxDiscount: null, active: false, featured: false },
];

export const seedCoupons = (): CouponRecord[] =>
  COUPONS.map((c) => ({
    ...c,
    id: `cpn_${c.code.toLowerCase()}`,
    startsAt: null,
    endsAt: null,
    usageLimit: null,
    usedCount: 0,
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  }));
