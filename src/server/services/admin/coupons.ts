import "server-only";
import { COUPON_TYPES, describeCoupon, type CouponType } from "@/lib/commerce/coupons";
import { newId } from "../../auth/tokens";
import type { Ctx } from "../../context";
import type { CouponRecord } from "../../db/schema";
import { UniqueViolation, type Reader } from "../../db/types";
import { writeAudit, type Actor } from "../audit";
import { normalizeCode, toPublicCoupon } from "../coupons";
import type { Result } from "../staff";

/** Discount codes, from the shop's side: creating, changing, switching off and deleting codes that were never used. */

export interface CouponInput {
  code: string;
  label: string;
  type: CouponType;
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  featured: boolean;
}

export { COUPON_TYPES };

const fail = (error: string, field?: string): { ok: false; error: string; field?: string } => ({ ok: false, error, field });
const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const validDate = (s: string | null) => s === null || !Number.isNaN(Date.parse(s));

export type CouponState = "live" | "scheduled" | "ended" | "used-up" | "off";

/** Where a code stands right now, in one word for the list. */
export function couponState(c: Pick<CouponRecord, "active" | "startsAt" | "endsAt" | "usageLimit" | "usedCount">, now: Date): CouponState {
  if (!c.active) return "off";
  if (c.endsAt && new Date(c.endsAt) < now) return "ended";
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return "used-up";
  if (c.startsAt && new Date(c.startsAt) > now) return "scheduled";
  return "live";
}

export function checkCouponInput(input: CouponInput, usedCount = 0): { ok: true; code: string } | { ok: false; error: string; field?: string } {
  const code = normalizeCode(input.code);
  if (!/^[A-Z0-9][A-Z0-9_-]{2,23}$/.test(code)) return fail("The code needs 3 to 24 letters, numbers, dashes or underscores, like WELCOME10.", "code");
  if (input.label.length > 80) return fail("Keep the label under 80 characters.", "label");
  if (input.type === "percent" && !(isInt(input.value) && input.value >= 1 && input.value <= 100)) return fail("A percentage is a whole number from 1 to 100.", "value");
  if (input.type === "fixed" && !(isInt(input.value) && input.value >= 1 && input.value <= 1_000_000)) return fail("Enter the rupees to take off, as a whole number.", "value");
  if (input.type === "free-shipping" && input.value !== 0) return fail("Free delivery has no amount.", "value");
  if (!isInt(input.minSubtotal) || input.minSubtotal < 0) return fail("The minimum order is a whole number of rupees (0 for none).", "minSubtotal");
  if (input.maxDiscount !== null && (input.type !== "percent" || !isInt(input.maxDiscount) || input.maxDiscount < 1)) return fail("A cap only applies to a percentage code, and must be a whole number of rupees.", "maxDiscount");
  if (!validDate(input.startsAt) || !validDate(input.endsAt)) return fail("Enter valid dates.", "endsAt");
  if (input.startsAt && input.endsAt && Date.parse(input.endsAt) <= Date.parse(input.startsAt)) return fail("The end must come after the start.", "endsAt");
  if (input.usageLimit !== null && (!isInt(input.usageLimit) || input.usageLimit < 1)) return fail("The usage limit is a whole number of 1 or more, or empty for no limit.", "usageLimit");
  if (input.usageLimit !== null && input.usageLimit < usedCount) return fail(`It has already been used ${usedCount} ${usedCount === 1 ? "time" : "times"}, so the limit cannot be lower than that.`, "usageLimit");
  return { ok: true, code };
}

export async function saveCoupon(ctx: Ctx, actor: Actor, id: string | null, input: CouponInput): Promise<Result<{ coupon: CouponRecord }>> {
  const now = ctx.now();
  const nowIso = now.toISOString();
  try {
    return await ctx.db.transaction(async (tx): Promise<Result<{ coupon: CouponRecord }>> => {
      const current = id ? await tx.get("coupons", id) : null;
      if (id && !current) return fail("That code no longer exists.");
      const checked = checkCouponInput(input, current?.usedCount ?? 0);
      if (!checked.ok) return checked;
      const clash = await tx.findOne("coupons", { code: checked.code });
      if (clash && clash.id !== id) return fail(`The code ${checked.code} already exists.`, "code");
      const fields = {
        code: checked.code,
        label: input.label.trim() || describeCoupon(toPublicCoupon({ ...input, code: checked.code, label: "" } as CouponRecord)).title,
        type: input.type,
        value: input.value,
        minSubtotal: input.minSubtotal,
        maxDiscount: input.maxDiscount,
        active: input.active,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        usageLimit: input.usageLimit,
        featured: input.featured,
      };
      if (current) {
        const coupon = await tx.update("coupons", current.id, { ...fields, updatedAt: nowIso });
        await writeAudit(tx, actor, { action: "coupon.update", entity: "coupon", entityId: current.id, summary: `Updated code ${coupon.code}` }, now);
        return { ok: true, coupon };
      }
      const coupon = await tx.insert("coupons", { id: newId("cpn"), ...fields, usedCount: 0, createdAt: nowIso, updatedAt: nowIso });
      await writeAudit(tx, actor, { action: "coupon.create", entity: "coupon", entityId: coupon.id, summary: `Created code ${coupon.code}` }, now);
      return { ok: true, coupon };
    });
  } catch (error) {
    if (error instanceof UniqueViolation) return fail(`The code ${normalizeCode(input.code)} already exists.`, "code");
    throw error;
  }
}

export async function setCouponActive(ctx: Ctx, actor: Actor, id: string, active: boolean): Promise<Result<{ coupon: CouponRecord }>> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ coupon: CouponRecord }>> => {
    const current = await tx.get("coupons", id);
    if (!current) return fail("That code no longer exists.");
    const coupon = await tx.update("coupons", id, { active, updatedAt: now.toISOString() });
    await writeAudit(tx, actor, { action: active ? "coupon.on" : "coupon.off", entity: "coupon", entityId: id, summary: `Code ${coupon.code} switched ${active ? "on" : "off"}` }, now);
    return { ok: true, coupon };
  });
}

/** Only a code nobody has used can be deleted; switch the others off instead so past orders keep their record. */
export async function deleteCoupon(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const current = await tx.get("coupons", id);
    if (!current) return fail("That code no longer exists.");
    const orders = (await tx.find("orders")).filter((o) => o.couponId === id).length;
    if (current.usedCount > 0 || orders > 0) return fail("Customers have used this code, so it cannot be deleted. Switch it off instead.");
    await tx.delete("coupons", id);
    await writeAudit(tx, actor, { action: "coupon.delete", entity: "coupon", entityId: id, summary: `Deleted code ${current.code}` }, now);
    return { ok: true };
  });
}

export const listCoupons = (db: Reader) => db.find("coupons", { sort: { by: "createdAt", dir: "desc" } });
