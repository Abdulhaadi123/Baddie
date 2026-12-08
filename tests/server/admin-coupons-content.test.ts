import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ADDRESS } from "@/lib/commerce/checkout";
import { COUPON_TYPES, checkCouponInput, couponState, deleteCoupon, saveCoupon, setCouponActive, type CouponInput } from "@/server/services/admin/coupons";
import { deleteFaq, deleteTestimonial, moveFaq, moveTestimonial, saveFaq, savePage, saveTestimonial, unknownPlaceholders } from "@/server/services/admin/content";
import type { Actor } from "@/server/services/audit";
import { applyCouponCode } from "@/server/services/coupons";
import { loadFaq, loadPage, loadTestimonials } from "@/server/services/content";
import { placeOrder } from "@/server/services/orders";
import { createTestContext, DAY, type TestContext } from "../helpers";

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "manager" };

const coupon = (over: Partial<CouponInput> = {}): CouponInput => ({ code: "winter15", label: "", type: "percent", value: 15, minSubtotal: 3000, maxDiscount: 2000, active: true, startsAt: null, endsAt: null, usageLimit: null, featured: false, ...over });

describe("discount codes", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("creates a code in capitals, makes up a label, and the shop accepts it straight away", async () => {
    const r = await saveCoupon(t.ctx, staff, null, coupon({ code: " winter 15 " }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.coupon).toMatchObject({ code: "WINTER15", usedCount: 0, label: "15% off your order" });
    const applied = await applyCouponCode(t.ctx, { code: "winter15", subtotal: 10000, ip: "1.1.1.1" });
    expect(applied).toMatchObject({ ok: true, discount: 1500 });
  });

  it("refuses a code that already exists, however it is spelled", async () => {
    await saveCoupon(t.ctx, staff, null, coupon());
    expect(await saveCoupon(t.ctx, staff, null, coupon({ code: "WINTER15" }))).toMatchObject({ ok: false, field: "code" });
    expect(await saveCoupon(t.ctx, staff, null, coupon({ code: "baddie10" }))).toMatchObject({ ok: false, field: "code" });
  });

  it("checks the numbers for each kind of code", () => {
    const bad = (over: Partial<CouponInput>) => checkCouponInput(coupon(over));
    expect(bad({ code: "x" })).toMatchObject({ ok: false, field: "code" });
    expect(bad({ code: "has space&" })).toMatchObject({ ok: false, field: "code" });
    expect(bad({ value: 0 })).toMatchObject({ ok: false, field: "value" });
    expect(bad({ value: 101 })).toMatchObject({ ok: false, field: "value" });
    expect(bad({ value: 12.5 })).toMatchObject({ ok: false, field: "value" });
    expect(bad({ type: "fixed", value: 0, maxDiscount: null })).toMatchObject({ ok: false, field: "value" });
    expect(bad({ type: "fixed", value: 500, maxDiscount: 100 })).toMatchObject({ ok: false, field: "maxDiscount" }); // a cap only applies to percentages
    expect(bad({ type: "free-shipping", value: 10, maxDiscount: null })).toMatchObject({ ok: false, field: "value" });
    expect(bad({ type: "free-shipping", value: 0, maxDiscount: null })).toMatchObject({ ok: true });
    expect(bad({ minSubtotal: -1 })).toMatchObject({ ok: false, field: "minSubtotal" });
    expect(bad({ startsAt: "2026-12-10T00:00:00.000Z", endsAt: "2026-12-09T00:00:00.000Z" })).toMatchObject({ ok: false, field: "endsAt" });
    expect(bad({ startsAt: "not a date" })).toMatchObject({ ok: false });
    expect(bad({ usageLimit: 0 })).toMatchObject({ ok: false, field: "usageLimit" });
    expect(COUPON_TYPES.map((c) => c.id)).toEqual(["percent", "fixed", "free-shipping"]);
  });

  it("will not set a usage limit below the number of times it was already used", async () => {
    const r = await saveCoupon(t.ctx, staff, null, coupon({ usageLimit: 5 }));
    if (!r.ok) throw new Error(r.error);
    await t.ctx.db.update("coupons", r.coupon.id, { usedCount: 3 });
    expect(await saveCoupon(t.ctx, staff, r.coupon.id, coupon({ usageLimit: 2 }))).toMatchObject({ ok: false, field: "usageLimit" });
    expect((await saveCoupon(t.ctx, staff, r.coupon.id, coupon({ usageLimit: 3 }))).ok).toBe(true);
  });

  it("reports where a code stands and stops working when switched off", async () => {
    const now = t.clock.now;
    const base = { active: true, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0 };
    expect(couponState(base, now)).toBe("live");
    expect(couponState({ ...base, active: false }, now)).toBe("off");
    expect(couponState({ ...base, endsAt: new Date(now.getTime() - DAY).toISOString() }, now)).toBe("ended");
    expect(couponState({ ...base, startsAt: new Date(now.getTime() + DAY).toISOString() }, now)).toBe("scheduled");
    expect(couponState({ ...base, usageLimit: 2, usedCount: 2 }, now)).toBe("used-up");
    const r = await saveCoupon(t.ctx, staff, null, coupon());
    if (!r.ok) throw new Error(r.error);
    await setCouponActive(t.ctx, staff, r.coupon.id, false);
    expect(await applyCouponCode(t.ctx, { code: "WINTER15", subtotal: 9000, ip: "1.1.1.1" })).toMatchObject({ ok: false });
    await setCouponActive(t.ctx, staff, r.coupon.id, true);
    expect(await applyCouponCode(t.ctx, { code: "WINTER15", subtotal: 9000, ip: "1.1.1.1" })).toMatchObject({ ok: true });
  });

  it("deletes a code nobody used, and keeps one that has been used", async () => {
    const fresh = await saveCoupon(t.ctx, staff, null, coupon({ code: "FRESH10" }));
    if (!fresh.ok) throw new Error(fresh.error);
    expect((await deleteCoupon(t.ctx, staff, fresh.coupon.id)).ok).toBe(true);
    const placed = await placeOrder(t.ctx, { lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }], email: "a@b.co", shipping: { ...EMPTY_ADDRESS, fullName: "A B", phone: "03001234567", line1: "House 1, Street 2", city: "Lahore", province: "Punjab" }, billingSameAsShipping: true, billing: EMPTY_ADDRESS, paymentMethod: "cod", delivery: "standard", giftWrap: false, giftNote: "", notes: "", newsletter: false, acceptedTerms: true, couponCode: "BADDIE10" }, { customerId: null, ip: null });
    expect(placed.ok).toBe(true);
    const used = (await t.ctx.db.findOne("coupons", { code: "BADDIE10" }))!;
    expect(await deleteCoupon(t.ctx, staff, used.id)).toMatchObject({ ok: false });
    expect(await deleteCoupon(t.ctx, staff, "missing")).toMatchObject({ ok: false });
  });
});

describe("customer lines", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));
  const line = { quote: "Lasted from the office to dinner.", name: "Hira A.", city: "Lahore", scent: "Red Flag", isSample: false, published: true };

  it("adds a line that shows up on the site only while published, in the order set", async () => {
    const before = (await loadTestimonials(t.ctx.db)).length;
    const r = await saveTestimonial(t.ctx, staff, null, line);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const shown = await loadTestimonials(t.ctx.db);
    expect(shown).toHaveLength(before + 1);
    expect(shown.at(-1)).toMatchObject({ name: "Hira A.", isSample: false });
    await saveTestimonial(t.ctx, staff, r.testimonial.id, { ...line, published: false });
    expect(await loadTestimonials(t.ctx.db)).toHaveLength(before);
    await saveTestimonial(t.ctx, staff, r.testimonial.id, { ...line, published: true });
    await moveTestimonial(t.ctx, staff, r.testimonial.id, "up");
    expect((await loadTestimonials(t.ctx.db)).at(-2)?.name).toBe("Hira A.");
    expect((await deleteTestimonial(t.ctx, staff, r.testimonial.id)).ok).toBe(true);
    expect(await deleteTestimonial(t.ctx, staff, r.testimonial.id)).toMatchObject({ ok: false });
  });

  it("needs words and a name", async () => {
    expect(await saveTestimonial(t.ctx, staff, null, { ...line, quote: "  " })).toMatchObject({ ok: false, field: "quote" });
    expect(await saveTestimonial(t.ctx, staff, null, { ...line, name: "" })).toMatchObject({ ok: false, field: "name" });
    expect(await saveTestimonial(t.ctx, staff, "missing", line)).toMatchObject({ ok: false });
  });
});

describe("the FAQ", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));
  const faq = { group: "Orders", q: "Can I change my address?", a: "Yes, within {{returnWindowDays}} days of ordering. Write to {{email}}.", linkLabel: "", linkHref: "", published: true };

  it("fills placeholders from the settings and groups under the heading", async () => {
    const r = await saveFaq(t.ctx, staff, null, faq);
    expect(r.ok).toBe(true);
    const groups = await loadFaq(t.ctx.db);
    const item = groups.flatMap((g) => g.items).find((i) => i.q === faq.q)!;
    expect(item.a).toBe("Yes, within 7 days of ordering. Write to hello@baddie.example.");
    await t.ctx.db.update("settings", "store", { returnWindowDays: 14 });
    expect((await loadFaq(t.ctx.db)).flatMap((g) => g.items).find((i) => i.q === faq.q)!.a).toContain("within 14 days");
  });

  it("catches an unknown placeholder and a link that leaves the shop", async () => {
    expect(await saveFaq(t.ctx, staff, null, { ...faq, a: "Costs {{shippingCost}}." })).toMatchObject({ ok: false, field: "a" });
    expect(await saveFaq(t.ctx, staff, null, { ...faq, linkHref: "https://evil.example", linkLabel: "Go" })).toMatchObject({ ok: false, field: "linkHref" });
    expect(await saveFaq(t.ctx, staff, null, { ...faq, linkHref: "/track-order" })).toMatchObject({ ok: false, field: "linkLabel" });
    expect((await saveFaq(t.ctx, staff, null, { ...faq, q: "Where to track?", linkHref: "/track-order", linkLabel: "Track an order" })).ok).toBe(true);
    expect(unknownPlaceholders("{{email}} {{ nope }} {{also_nope}}")).toEqual(["nope", "also_nope"]);
  });

  it("reorders only within a heading, hides unpublished entries and deletes", async () => {
    const a = await saveFaq(t.ctx, staff, null, { ...faq, q: "First?" });
    const b = await saveFaq(t.ctx, staff, null, { ...faq, q: "Second?" });
    if (!a.ok || !b.ok) throw new Error("save failed");
    await moveFaq(t.ctx, staff, b.faq.id, "up");
    const orders = (await loadFaq(t.ctx.db)).find((g) => g.title === "Orders")!.items.map((i) => i.q);
    expect(orders.indexOf("Second?")).toBeLessThan(orders.indexOf("First?"));
    await saveFaq(t.ctx, staff, a.faq.id, { ...faq, q: "First?", published: false });
    expect((await loadFaq(t.ctx.db)).flatMap((g) => g.items).some((i) => i.q === "First?")).toBe(false);
    expect((await deleteFaq(t.ctx, staff, a.faq.id)).ok).toBe(true);
    expect(await deleteFaq(t.ctx, staff, a.faq.id)).toMatchObject({ ok: false });
  });
});

describe("policy pages", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("edits a page's text, keeps section ids stable, and the site shows the new words", async () => {
    const page = (await t.ctx.db.get("pages", "returns"))!;
    const first = page.sections[0];
    const r = await savePage(t.ctx, staff, "returns", {
      title: "Returns and exchanges",
      intro: "Changed your mind? We have {{returnWindowDays}} days.",
      updatedLabel: "December 2026",
      sample: false,
      sections: [{ id: first.id, title: "The short version", body: "Write to {{email}}." }, { title: "Damaged parcels", body: "- Photograph the box\n- Write to us" }],
    });
    expect(r.ok).toBe(true);
    const shown = (await loadPage(t.ctx.db, "returns"))!;
    expect(shown.title).toBe("Returns and exchanges");
    expect(shown.intro).toBe("Changed your mind? We have 7 days.");
    expect(shown.sections[0]).toMatchObject({ id: first.id, body: "Write to hello@baddie.example." });
    expect(shown.sections[1].id).toMatch(/^sec_/);
    expect(shown.sample).toBe(false);
  });

  it("needs a title, headed sections with text, and known placeholders", async () => {
    const base = { title: "T", intro: "", updatedLabel: "", sample: true, sections: [{ title: "A", body: "b" }] };
    expect(await savePage(t.ctx, staff, "returns", { ...base, title: " " })).toMatchObject({ ok: false, field: "title" });
    expect(await savePage(t.ctx, staff, "returns", { ...base, sections: [] })).toMatchObject({ ok: false, field: "sections" });
    expect(await savePage(t.ctx, staff, "returns", { ...base, sections: [{ title: "", body: "text" }] })).toMatchObject({ ok: false, field: "sections" });
    expect(await savePage(t.ctx, staff, "returns", { ...base, sections: [{ title: "A", body: "" }] })).toMatchObject({ ok: false, field: "sections" });
    expect(await savePage(t.ctx, staff, "returns", { ...base, intro: "{{nope}}" })).toMatchObject({ ok: false, field: "sections" });
    expect(await savePage(t.ctx, staff, "no-such-page", base)).toMatchObject({ ok: false });
  });
});
