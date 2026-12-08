import "server-only";
import * as z from "zod";
import { COUPON_TYPES } from "@/lib/commerce/coupons";
import type { FormState } from "@/lib/form-state";
import type { CouponInput } from "@/server/services/admin/coupons";
import { dateOrNull, flag, optionalWhole, parse, text, type FormObject } from "./form";

/** The coupon form, as the browser sends it, turned into what the coupon service takes. Kept apart from the Server Action so it can be tested on its own. */

const couponSchema = z.object({
  id: z.string().min(1).max(60).optional(),
  code: text("the code", { min: 3, max: 24 }),
  label: text("the label", { max: 80 }),
  type: z.enum(COUPON_TYPES.map((t) => t.id) as [string, ...string[]], { error: "Choose what the code does." }),
  value: optionalWhole("the amount", { min: 0, max: 1_000_000 }),
  minSubtotal: optionalWhole("the minimum order", { min: 0, max: 10_000_000 }),
  maxDiscount: optionalWhole("the cap", { min: 1, max: 10_000_000 }),
  startsAt: dateOrNull("the start date"),
  endsAt: dateOrNull("the end date", true),
  usageLimit: optionalWhole("the limit", { min: 1, max: 1_000_000 }),
  active: flag,
  featured: flag,
});

export function parseCouponForm(form: FormObject): { ok: true; id: string | null; input: CouponInput } | { ok: false; state: FormState } {
  const p = parse(couponSchema, form);
  if (!p.ok) return p;
  const d = p.data;
  const type = d.type as CouponInput["type"];
  return {
    ok: true,
    id: d.id ?? null,
    input: {
      code: d.code,
      label: d.label,
      type,
      value: type === "free-shipping" ? 0 : (d.value ?? 0),
      minSubtotal: d.minSubtotal ?? 0,
      maxDiscount: type === "percent" ? (d.maxDiscount ?? null) : null,
      active: d.active,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      usageLimit: d.usageLimit ?? null,
      featured: d.featured,
    },
  };
}
