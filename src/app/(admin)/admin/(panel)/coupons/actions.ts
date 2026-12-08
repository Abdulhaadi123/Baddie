"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";
import { deleteCoupon, saveCoupon, setCouponActive } from "@/server/services/admin/coupons";
import { adminAction } from "@/server/web/action";
import { parseCouponForm } from "@/server/web/coupon-form";
import { done, fail, flag, outcome, parse, readForm } from "@/server/web/form";

const id = z.string().min(1).max(60);

export const saveCouponAction = adminAction("coupons:manage", async (call, formData) => {
  const form = readForm(formData);
  const p = parseCouponForm(form);
  if (!p.ok) return p.state;
  const result = await saveCoupon(call.ctx, call.actor, p.id, p.input);
  if (!result.ok) return outcome(result, form, "");
  if (!p.id) redirect(`/admin/coupons/${result.coupon.id}?notice=created`);
  refresh();
  return done("Saved.");
});

export const couponActiveAction = adminAction("coupons:manage", async (call, formData) => {
  const p = parse(z.object({ id, active: flag }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await setCouponActive(call.ctx, call.actor, p.data.id, p.data.active);
  refresh();
  return result.ok ? { ok: true } : fail(result.error);
});

export const deleteCouponAction = adminAction("coupons:manage", async (call, formData) => {
  const p = parse(z.object({ id }), readForm(formData));
  if (!p.ok) return p.state;
  const result = await deleteCoupon(call.ctx, call.actor, p.data.id);
  if (!result.ok) return fail(result.error);
  redirect("/admin/coupons?notice=deleted");
});
