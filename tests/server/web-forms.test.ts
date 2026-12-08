import { beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { saveCoupon } from "@/server/services/admin/coupons";
import { saveProduct } from "@/server/services/admin/catalog";
import type { Actor } from "@/server/services/audit";
import { parseCouponForm } from "@/server/web/coupon-form";
import { optionalWhole, parse, readForm, whole } from "@/server/web/form";
import { parseProductForm } from "@/server/web/product-form";
import { createTestContext, type TestContext } from "../helpers";

/**
 * The admin forms are only as good as the way their values are read. These tests post what a browser really sends: every
 * text box is present even when empty, unticked checkboxes are absent, and the row editors send their rows as JSON.
 */

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "manager" };

const form = (fields: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  return readForm(fd);
};

describe("whole and optionalWhole", () => {
  const required = z.object({ n: whole("the price", { min: 1, max: 9999 }) });
  const optional = z.object({ n: optionalWhole("the sale price", { min: 1, max: 9999 }) });

  it("reads numbers the way people type them", () => {
    expect(parse(required, form({ n: "4500" }))).toMatchObject({ ok: true, data: { n: 4500 } });
    expect(parse(required, form({ n: " 1,200 " }))).toMatchObject({ ok: true, data: { n: 1200 } });
  });

  it("insists on a number when one is required, and says which", () => {
    const blank = parse(required, form({ n: "" }));
    expect(blank).toMatchObject({ ok: false, state: { fieldErrors: { n: "Enter the price as a number." } } });
    expect(parse(required, form({ n: "   " })).ok).toBe(false);
    expect(parse(required, form({}))).toMatchObject({ ok: false });
    expect(parse(required, form({ n: "abc" }))).toMatchObject({ ok: false, state: { fieldErrors: { n: "Enter the price as a number." } } });
    expect(parse(required, form({ n: "12.5" }))).toMatchObject({ ok: false, state: { fieldErrors: { n: "The price must be a whole number." } } });
    expect(parse(required, form({ n: "0" }))).toMatchObject({ ok: false, state: { fieldErrors: { n: "The price cannot be below 1." } } });
  });

  it("lets an optional number stay blank, without turning it into 0", () => {
    for (const blank of ["", "   ", undefined]) {
      const result = parse(optional, form(blank === undefined ? {} : { n: blank }));
      expect(result.ok).toBe(true);
      expect(result.ok && result.data.n).toBeUndefined();
    }
  });

  it("still checks an optional number when something is typed", () => {
    expect(parse(optional, form({ n: "3900" }))).toMatchObject({ ok: true, data: { n: 3900 } });
    expect(parse(optional, form({ n: "abc" }))).toMatchObject({ ok: false, state: { fieldErrors: { n: "Enter the sale price as a number." } } });
    expect(parse(optional, form({ n: "0" })).ok).toBe(false);
    expect(parse(optional, form({ n: "10000" })).ok).toBe(false);
  });
});

/** What the new-product screen sends when someone fills in a name and a price and changes nothing else. */
const productFields = (over: Record<string, string | string[]> = {}): Record<string, string | string[]> => ({
  name: "Ember Test",
  slug: "",
  tagline: "",
  kind: "fragrance",
  line: "flag",
  gender: "unisex",
  concentration: "Eau de Parfum",
  sku: "",
  price: "4500",
  salePrice: "",
  variants: JSON.stringify([
    { id: "10ml", label: "10 ml", format: "Roll-on", ml: 10, priceDelta: 0, stock: 10 },
    { id: "30ml", label: "30 ml", format: "", ml: 30, priceDelta: 4200, stock: 10 },
  ]),
  familyMain: "amber",
  intensity: "3",
  longevity: "",
  sillage: "",
  notesTop: "",
  notesHeart: "",
  notesBase: "",
  image: "",
  gallery: "[]",
  description: "A test fragrance.",
  story: "",
  howToWear: "",
  highlights: "",
  care: "",
  status: "draft",
  tint: "#dd2630",
  accent: "#dd2630",
  nameColor: "",
  trim: "",
  isNew: "on",
  popularity: "50",
  sortOrder: "30",
  ...over,
});

describe("the product form", () => {
  let t: TestContext;
  beforeEach(async () => {
    t = await createTestContext({ seed: true });
  });

  it("accepts a product with no sale price and saves it", async () => {
    const parsed = parseProductForm(form(productFields()));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.id).toBeNull();
    expect(parsed.input.salePrice).toBeNull();
    expect(parsed.input.slug).toBe("ember-test");
    expect(parsed.input.isNew).toBe(true);
    expect(parsed.input.isBestseller).toBe(false);
    expect(parsed.input.variants.map((v) => [v.id, v.stock])).toEqual([["10ml", 10], ["30ml", 10]]);
    const saved = await saveProduct(t.ctx, staff, parsed.id, parsed.input);
    expect(saved).toMatchObject({ ok: true });
    expect(saved.ok && saved.product.status).toBe("draft");
  });

  it("reads a sale price when there is one", () => {
    const parsed = parseProductForm(form(productFields({ salePrice: "3,900" })));
    expect(parsed.ok && parsed.input.salePrice).toBe(3900);
  });

  it("names the field when a number is wrong", () => {
    const bad = parseProductForm(form(productFields({ salePrice: "cheap", price: "" })));
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.state.fieldErrors).toMatchObject({ salePrice: "Enter the sale price as a number.", price: "Enter the price as a number." });
  });

  it("keeps the product being edited, and one more family or mood when ticked", () => {
    const parsed = parseProductForm(form(productFields({ id: "prd_123", familyMore: ["woody", "amber"], moods: ["magnetic"], isBestseller: "on" })));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.id).toBe("prd_123");
    expect(parsed.input.families).toEqual(["amber", "woody"]);
    expect(parsed.input.moods).toEqual(["magnetic"]);
    expect(parsed.input.isBestseller).toBe(true);
  });

  it("reads the picture and the lists the row editors send", () => {
    const picture = { src: "/media/abc.png", alt: "", w: 64, h: 80 };
    const parsed = parseProductForm(form(productFields({ image: JSON.stringify(picture), gallery: JSON.stringify([picture, picture]), notesTop: "Saffron, Pink Pepper,, Saffron", highlights: "One\n\nTwo" })));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.input.image).toEqual({ src: "/media/abc.png", alt: "Ember Test", w: 64, h: 80 });
    expect(parsed.input.gallery).toHaveLength(2);
    expect(parsed.input.notes.top).toEqual(["Saffron", "Pink Pepper"]);
    expect(parsed.input.highlights).toEqual(["One", "Two"]);
  });

  it("does not crash on a damaged row editor value", () => {
    const parsed = parseProductForm(form(productFields({ variants: "{not json" })));
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.state.fieldErrors?.variants).toMatch(/could not be read/);
  });

  it("refuses unknown choices instead of trusting the browser", () => {
    const wrong: Record<string, string>[] = [{ status: "published" }, { line: "made-up" }, { kind: "car" }, { tint: "red" }, { trim: "gold-plated" }, { intensity: "9" }];
    for (const over of wrong) {
      expect(parseProductForm(form(productFields(over))).ok, JSON.stringify(over)).toBe(false);
    }
  });

  it("never lets the echo of a refused form carry anything secret", () => {
    const bad = parseProductForm(form(productFields({ price: "", password: "hunter2" })));
    expect(!bad.ok && JSON.stringify(bad.state.values)).not.toContain("hunter2");
  });
});

/** What the new-coupon screen sends. */
const couponFields = (over: Record<string, string | string[]> = {}): Record<string, string | string[]> => ({
  code: "spring15",
  label: "",
  active: "on",
  type: "percent",
  value: "15",
  maxDiscount: "",
  minSubtotal: "",
  startsAt: "",
  endsAt: "",
  usageLimit: "",
  ...over,
});

describe("the coupon form", () => {
  let t: TestContext;
  beforeEach(async () => {
    t = await createTestContext({ seed: true });
  });

  it("accepts a plain percentage code and leaves every optional box empty", async () => {
    const parsed = parseCouponForm(form(couponFields()));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.input).toMatchObject({ code: "spring15", type: "percent", value: 15, minSubtotal: 0, maxDiscount: null, usageLimit: null, startsAt: null, endsAt: null, active: true, featured: false });
    const saved = await saveCoupon(t.ctx, staff, parsed.id, parsed.input);
    expect(saved).toMatchObject({ ok: true });
    expect(saved.ok && saved.coupon.code).toBe("SPRING15");
  });

  it("reads the limits when they are filled in", () => {
    const parsed = parseCouponForm(form(couponFields({ maxDiscount: "1,000", minSubtotal: "2000", usageLimit: "50", startsAt: "2026-12-10", endsAt: "2026-12-31", featured: "on" })));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.input).toMatchObject({ maxDiscount: 1000, minSubtotal: 2000, usageLimit: 50, featured: true });
    expect(parsed.input.startsAt).toBe(new Date("2026-12-10T00:00:00+05:00").toISOString());
    expect(parsed.input.endsAt).toBe(new Date("2026-12-31T23:59:59+05:00").toISOString());
  });

  it("ignores an amount on free shipping and a cap on a fixed amount", () => {
    const free = parseCouponForm(form(couponFields({ type: "free-shipping", value: "" })));
    expect(free.ok && free.input).toMatchObject({ type: "free-shipping", value: 0, maxDiscount: null });
    const fixed = parseCouponForm(form(couponFields({ type: "fixed", value: "500", maxDiscount: "100" })));
    expect(fixed.ok && fixed.input).toMatchObject({ type: "fixed", value: 500, maxDiscount: null });
  });

  it("is switched off when the box is not ticked, because a browser sends nothing for it", () => {
    const { active: _active, ...withoutActive } = couponFields();
    void _active;
    const parsed = parseCouponForm(form(withoutActive));
    expect(parsed.ok && parsed.input.active).toBe(false);
  });

  it("names the field that is wrong", () => {
    const bad = parseCouponForm(form(couponFields({ usageLimit: "0", startsAt: "10/12/2026", code: "ab" })));
    expect(bad.ok).toBe(false);
    expect(!bad.ok && Object.keys(bad.state.fieldErrors ?? {}).sort()).toEqual(["code", "startsAt", "usageLimit"]);
  });
});
