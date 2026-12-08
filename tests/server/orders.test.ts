import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ADDRESS, type CheckoutPayload } from "@/lib/commerce/checkout";
import { orderViewToken } from "@/server/auth/tokens";
import { cancelOrderForShopper, getOrderByToken, listCustomerOrders, placeOrder, trackOrder, toPublicOrder } from "@/server/services/orders";
import { createTestContext, MINUTE, type TestContext } from "../helpers";

const address = { ...EMPTY_ADDRESS, fullName: "Sana Malik", phone: "0300 1234567", line1: "House 12, Street 4, DHA", city: "Lahore", province: "Punjab" };

function checkout(over: Partial<CheckoutPayload> & { expectedTotal?: number } = {}): CheckoutPayload & { expectedTotal?: number } {
  return {
    lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }],
    email: "Sana@Example.com",
    shipping: address,
    billingSameAsShipping: true,
    billing: EMPTY_ADDRESS,
    paymentMethod: "cod",
    delivery: "standard",
    giftWrap: false,
    giftNote: "",
    notes: "",
    newsletter: false,
    acceptedTerms: true,
    ...over,
  };
}
const guest = { customerId: null, ip: "5.5.5.5" };

const stockOf = async (t: TestContext, id: string, variant?: string) => {
  const p = (await t.ctx.db.get("products", id))!;
  return (variant ? p.variants.find((v) => v.id === variant)!.stock : p.stock) ?? 0;
};

async function setup() {
  return createTestContext({ seed: true });
}

describe("placing an order", () => {
  let t: TestContext;
  beforeEach(async () => (t = await setup()));

  it("prices from the stored product, takes the stock, numbers the order and emails both sides", async () => {
    const before = await stockOf(t, "red-flag", "10ml");
    const r = await placeOrder(t.ctx, checkout({ lines: [{ productId: "red-flag", variantId: "10ml", quantity: 2 }] }), guest);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.order.number).toBe("BD-10241");
    expect(r.order.status).toBe("pending");
    expect(r.order.paymentStatus).toBe("unpaid");
    expect(r.order.subtotal).toBe(6400);
    expect(r.order.shippingFee).toBe(0); // over the free delivery threshold
    expect(r.order.total).toBe(6400);
    expect(r.order.customer).toEqual({ name: "Sana Malik", email: "sana@example.com", phone: "03001234567" });
    expect(r.order.timeline).toEqual([{ status: "pending", at: t.clock.now.toISOString(), note: "Order placed" }]);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(before - 2);

    const movements = await t.ctx.db.find("stockMovements", { where: { orderId: r.order.id } });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ delta: -2, before, after: before - 2, reason: "sale", variantId: "10ml" });

    const kinds = t.mailer.sent.map((m) => m.kind).sort();
    expect(kinds).toEqual(["order-confirmation", "order-new"]);
    const confirmation = t.mailer.sent.find((m) => m.kind === "order-confirmation")!;
    expect(confirmation.to).toBe("sana@example.com");
    expect(confirmation.text).toContain("BD-10241");
    expect(confirmation.text).toContain(`t=${orderViewToken(r.order.id)}`);
    expect(confirmation.text).not.toMatch(/IBAN/); // cash on delivery: no bank details
  });

  it("numbers orders one after another", async () => {
    const a = await placeOrder(t.ctx, checkout(), guest);
    const b = await placeOrder(t.ctx, checkout(), guest);
    expect([a, b].map((x) => (x.ok ? x.order.number : "-"))).toEqual(["BD-10241", "BD-10242"]);
  });

  it("uses the price on file, never the browser's: a price change between viewing and ordering is what the order pays", async () => {
    await t.ctx.db.update("products", "red-flag", { price: 4000 });
    const r = await placeOrder(t.ctx, checkout({ lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }], delivery: "standard" }), guest);
    expect(r.ok && r.order.subtotal).toBe(4000);
    expect(r.ok && r.order.shippingFee).toBe(300);
  });

  it("charges the size's price step and the sale price", async () => {
    const r = await placeOrder(t.ctx, checkout({ lines: [{ productId: "red-flag", variantId: "30ml", quantity: 1 }, { productId: "yellow-flag", variantId: "10ml", quantity: 1 }] }), guest);
    expect(r.ok && r.order.items.map((i) => [i.name, i.variantLabel, i.unitPrice])).toEqual([
      ["Red Flag", "30 ml", 7400],
      ["Yellow Flag", "10 ml", 2500],
    ]);
  });

  it("never exposes internal fields to the browser", async () => {
    const r = await placeOrder(t.ctx, checkout(), { customerId: "cus_1", ip: "8.8.8.8" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const json = JSON.stringify(r.order);
    for (const secret of ["customerId", "cus_1", "internalNotes", "stockRestored", "8.8.8.8", "couponId"]) expect(json).not.toContain(secret);
    const stored = await t.ctx.db.get("orders", r.order.id);
    expect(stored?.customerId).toBe("cus_1");
    expect(stored?.ip).toBe("8.8.8.8");
    expect(JSON.stringify(toPublicOrder(stored!))).not.toContain("cus_1");
  });

  it("requires a size for products that have sizes, and ignores a size on products that do not", async () => {
    expect((await placeOrder(t.ctx, checkout({ lines: [{ productId: "red-flag", quantity: 1 }] }), guest)).ok).toBe(false);
    expect((await placeOrder(t.ctx, checkout({ lines: [{ productId: "red-flag", variantId: "999ml", quantity: 1 }] }), guest)).ok).toBe(false);
    const set = await placeOrder(t.ctx, checkout({ lines: [{ productId: "flag-trio", variantId: "whatever", quantity: 1 }] }), guest);
    expect(set.ok && set.order.items[0]).toMatchObject({ productId: "flag-trio", unitPrice: 8900 });
    expect(set.ok && set.order.items[0].variantId).toBeUndefined();
  });

  it("refuses products that are not on sale, and changes nothing", async () => {
    await t.ctx.db.update("products", "black-flag", { status: "draft" });
    const before = await stockOf(t, "black-flag", "10ml");
    const r = await placeOrder(t.ctx, checkout({ lines: [{ productId: "black-flag", variantId: "10ml", quantity: 1 }] }), guest);
    expect(r.ok).toBe(false);
    expect(await stockOf(t, "black-flag", "10ml")).toBe(before);
    expect(await t.ctx.db.count("orders")).toBe(0);
    const ghost = await placeOrder(t.ctx, checkout({ lines: [{ productId: "no-such-product", quantity: 1 }] }), guest);
    expect(ghost.ok).toBe(false);
  });

  it("refuses more than the shelf holds and says which items are short; nothing is taken", async () => {
    await t.ctx.db.update("products", "white-flag", { variants: (await t.ctx.db.get("products", "white-flag"))!.variants.map((v) => (v.id === "10ml" ? { ...v, stock: 2 } : v)) });
    const r = await placeOrder(t.ctx, checkout({ lines: [{ productId: "white-flag", variantId: "10ml", quantity: 3 }, { productId: "red-flag", variantId: "10ml", quantity: 1 }] }), guest);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.stock).toEqual([{ productId: "white-flag", variantId: "10ml", name: "White Flag (10 ml)", available: 2 }]);
    expect(r.error).toMatch(/only has 2 left/);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(48); // the other line was not taken either
    expect(await t.ctx.db.count("stockMovements")).toBe(0);
  });

  it("lets exactly one of two simultaneous buyers have the last unit", async () => {
    await t.ctx.db.update("products", "white-flag", { variants: (await t.ctx.db.get("products", "white-flag"))!.variants.map((v) => (v.id === "10ml" ? { ...v, stock: 1 } : v)) });
    const order = (email: string) => placeOrder(t.ctx, checkout({ email, lines: [{ productId: "white-flag", variantId: "10ml", quantity: 1 }] }), { customerId: null, ip: null });
    const results = await Promise.all([order("a@example.com"), order("b@example.com"), order("c@example.com")]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.error.includes("sold out"))).toHaveLength(2);
    expect(await stockOf(t, "white-flag", "10ml")).toBe(0);
    expect(await t.ctx.db.count("orders")).toBe(1);
  });

  it("merges repeated lines before applying the per-item limit", async () => {
    const lines = [{ productId: "red-flag", variantId: "10ml", quantity: 6 }, { productId: "red-flag", variantId: "10ml", quantity: 6 }];
    const r = await placeOrder(t.ctx, checkout({ lines }), guest);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.error).toMatch(/up to 10/);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(48);
  });

  it("ignores nonsense lines and rejects an empty bag", async () => {
    expect((await placeOrder(t.ctx, checkout({ lines: [] }), guest)).ok).toBe(false);
    expect((await placeOrder(t.ctx, checkout({ lines: [{ productId: "red-flag", variantId: "10ml", quantity: -3 }, { productId: "", quantity: 1 }, { productId: "red-flag", quantity: Number.NaN }] }), guest)).ok).toBe(false);
  });

  it("returns field errors for a bad form and takes nothing", async () => {
    const r = await placeOrder(t.ctx, checkout({ email: "nope", shipping: { ...address, phone: "12", city: "" }, acceptedTerms: false }), guest);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors ?? {}).sort()).toEqual(["email", "ship.city", "ship.phone", "terms"]);
    expect(await t.ctx.db.count("orders")).toBe(0);
  });

  it("orders are paid in cash on delivery: they start unpaid and the email says to have the money ready", async () => {
    const r = await placeOrder(t.ctx, checkout(), guest);
    expect(r.ok && [r.order.paymentMethod, r.order.paymentStatus]).toEqual(["cod", "unpaid"]);
    const mail = t.mailer.sent.find((m) => m.kind === "order-confirmation")!;
    expect(mail.text).toMatch(/How to pay\n\s+Cash on delivery\. Please have Rs [\d,]+ in cash ready when the parcel arrives\./);
    expect(mail.text).not.toMatch(/IBAN|Account number|transfer/i);
  });

  it("refuses any other way to pay, whatever it is called, and takes nothing", async () => {
    for (const method of ["bank-transfer", "card", "COD", "", undefined, null, 42]) {
      const r = await placeOrder(t.ctx, checkout({ paymentMethod: method as never }), guest);
      expect(r, String(method)).toMatchObject({ ok: false, error: expect.stringMatching(/Cash on delivery is the only way to pay/) });
    }
    expect(await t.ctx.db.count("orders")).toBe(0);
    expect(await t.ctx.db.count("rateLimits")).toBe(0);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(48);
  });

  it("still takes orders from a database whose settings once switched cash on delivery off", async () => {
    const s = (await t.ctx.db.get("settings", "store"))!;
    await t.ctx.db.update("settings", "store", { payment: s.payment.map((p) => ({ ...p, enabled: false })) });
    expect((await placeOrder(t.ctx, checkout(), guest)).ok).toBe(true);
  });

  it("stops everything when the shop has closed orders", async () => {
    await t.ctx.db.update("settings", "store", { ordersOpen: false, ordersClosedMessage: "Closed for Eid." });
    const r = await placeOrder(t.ctx, checkout(), guest);
    expect(r).toMatchObject({ ok: false, error: "Closed for Eid." });
    expect(await stockOf(t, "red-flag", "10ml")).toBe(48);
  });

  it("applies the delivery rules: fee below the threshold, free above, express only in listed cities", async () => {
    const cheap = await placeOrder(t.ctx, checkout(), guest);
    expect(cheap.ok && cheap.order.shippingFee).toBe(300);
    const express = await placeOrder(t.ctx, checkout({ delivery: "express" }), guest);
    expect(express.ok && [express.order.delivery.id, express.order.shippingFee]).toEqual(["express", 500]);
    const remote = await placeOrder(t.ctx, checkout({ delivery: "express", shipping: { ...address, city: "Gilgit", province: "Gilgit-Baltistan" } }), guest);
    expect(remote.ok).toBe(false);
    expect(remote.ok === false && remote.error).toMatch(/Express delivery is not available for Gilgit/);
  });

  it("flags a changed total instead of silently charging a different amount", async () => {
    const r = await placeOrder(t.ctx, checkout({ expectedTotal: 3500 }), guest);
    expect(r.ok).toBe(true); // 3200 + 300 delivery = 3500, matches
    await t.ctx.db.update("products", "red-flag", { price: 3400 });
    const stale = await placeOrder(t.ctx, checkout({ expectedTotal: 3500 }), guest);
    expect(stale.ok).toBe(false);
    expect(stale.ok === false && stale.priceChanged).toEqual({ total: 3700 });
    expect(await t.ctx.db.count("orders")).toBe(1);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(47);
  });

  it("limits how many orders one address can place per hour", async () => {
    await t.ctx.db.update("products", "red-flag", { variants: (await t.ctx.db.get("products", "red-flag"))!.variants.map((v) => ({ ...v, stock: 500 })) });
    for (let i = 0; i < 20; i++) expect((await placeOrder(t.ctx, checkout(), { customerId: null, ip: "9.9.9.9" })).ok).toBe(true);
    const blocked = await placeOrder(t.ctx, checkout(), { customerId: null, ip: "9.9.9.9" });
    expect(blocked.ok === false && blocked.retryAfterSec).toBeGreaterThan(0);
    expect((await placeOrder(t.ctx, checkout(), { customerId: null, ip: "9.9.9.10" })).ok).toBe(true);
    t.clock.advance(61 * MINUTE);
    expect((await placeOrder(t.ctx, checkout(), { customerId: null, ip: "9.9.9.9" })).ok).toBe(true);
  });

  it("saves a newsletter sign-up when the box was ticked", async () => {
    await placeOrder(t.ctx, checkout({ newsletter: true }), guest);
    expect(await t.ctx.db.findOne("subscribers", { email: "sana@example.com" })).toMatchObject({ source: "checkout", unsubscribedAt: null });
  });

  it("gift wrap keeps the note only when wrapping was asked for", async () => {
    const a = await placeOrder(t.ctx, checkout({ giftWrap: true, giftNote: "Happy birthday" }), guest);
    expect(a.ok && [a.order.giftWrap, a.order.giftNote]).toEqual([true, "Happy birthday"]);
    const b = await placeOrder(t.ctx, checkout({ giftWrap: false, giftNote: "Happy birthday" }), guest);
    expect(b.ok && b.order.giftNote).toBeUndefined();
  });
});

describe("discount codes at checkout", () => {
  let t: TestContext;
  beforeEach(async () => (t = await setup()));
  const big = (code?: string) => checkout({ couponCode: code, lines: [{ productId: "red-flag", variantId: "30ml", quantity: 1 }] }); // Rs 7,400

  it("applies a percentage code and counts the use", async () => {
    const r = await placeOrder(t.ctx, big("baddie10"), guest);
    expect(r.ok && [r.order.discount, r.order.couponCode, r.order.total]).toEqual([740, "BADDIE10", 6660]);
    expect((await t.ctx.db.get("coupons", "cpn_baddie10"))?.usedCount).toBe(1);
  });

  it("caps a percentage code at its maximum discount", async () => {
    const r = await placeOrder(t.ctx, checkout({ couponCode: "BADDIE10", lines: [{ productId: "red-flag", variantId: "50ml", quantity: 10 }] }), guest);
    expect(r.ok && r.order.discount).toBe(2000);
  });

  it("refuses a code below its minimum, an inactive one and an unknown one, without touching stock", async () => {
    const small = (code: string) => checkout({ couponCode: code }); // Rs 3,200: under FLAGGED500's Rs 6,000 minimum
    for (const [code, order] of [["FLAGGED500", small("FLAGGED500")], ["EXPIRED20", big("EXPIRED20")], ["NOPE", big("NOPE")]] as const) {
      const r = await placeOrder(t.ctx, order, guest);
      expect(r.ok, code).toBe(false);
      expect(r.ok === false && r.couponProblem, code).toBe(true);
    }
    expect(await stockOf(t, "red-flag", "30ml")).toBe(48);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(48);
    // the same code works once the basket is big enough
    const ok = await placeOrder(t.ctx, big("FLAGGED500"), guest);
    expect(ok.ok && ok.order.discount).toBe(500);
  });

  it("enforces the usage limit under concurrent orders", async () => {
    await t.ctx.db.update("coupons", "cpn_baddie10", { usageLimit: 2 });
    const results = await Promise.all([1, 2, 3, 4].map((i) => placeOrder(t.ctx, { ...big("BADDIE10"), email: `buyer${i}@example.com` }, { customerId: null, ip: null })));
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    expect((await t.ctx.db.get("coupons", "cpn_baddie10"))?.usedCount).toBe(2);
  });

  it("respects the start and end dates", async () => {
    await t.ctx.db.update("coupons", "cpn_baddie10", { startsAt: "2026-12-20T00:00:00.000Z" });
    expect((await placeOrder(t.ctx, big("BADDIE10"), guest)).ok).toBe(false);
    await t.ctx.db.update("coupons", "cpn_baddie10", { startsAt: null, endsAt: "2026-12-01T00:00:00.000Z" });
    expect((await placeOrder(t.ctx, big("BADDIE10"), guest)).ok).toBe(false);
  });

  it("a free-shipping code removes the delivery fee on standard delivery", async () => {
    const r = await placeOrder(t.ctx, checkout({ couponCode: "FREESHIP", lines: [{ productId: "pink-flag", variantId: "10ml", quantity: 1 }] }), guest);
    expect(r.ok && [r.order.shippingFee, r.order.total]).toEqual([0, 3200]);
  });
});

describe("tracking an order", () => {
  let t: TestContext;
  let number: string;
  beforeEach(async () => {
    t = await setup();
    const r = await placeOrder(t.ctx, checkout(), guest);
    if (!r.ok) throw new Error(r.error);
    number = r.order.number;
  });

  it("finds an order by number plus the email or the phone used, in any common spelling", async () => {
    for (const [n, c] of [[number, "sana@example.com"], ["bd 10241", "SANA@example.com "], ["#10241", "0300-1234567"], ["10241", "+92 300 1234567"]] as const) {
      const r = await trackOrder(t.ctx, { number: n, contact: c, ip: "4.4.4.4" });
      expect(r.ok, `${n} / ${c}`).toBe(true);
    }
  });

  it("answers identically for a wrong contact and for an order that does not exist", async () => {
    const wrong = await trackOrder(t.ctx, { number, contact: "someone@else.com", ip: "4.4.4.4" });
    const ghost = await trackOrder(t.ctx, { number: "BD-99999", contact: "sana@example.com", ip: "4.4.4.5" });
    expect(wrong.ok).toBe(false);
    expect(ghost).toEqual(wrong);
    expect(await trackOrder(t.ctx, { number: "x", contact: "", ip: "4.4.4.6" })).toEqual(wrong);
  });

  it("locks guessing against one order number, even from many addresses", async () => {
    for (let i = 0; i < 8; i++) await trackOrder(t.ctx, { number, contact: `guess${i}@example.com`, ip: `7.7.7.${i}` });
    const r = await trackOrder(t.ctx, { number, contact: "sana@example.com", ip: "7.7.7.99" });
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.retryAfterSec).toBeGreaterThan(0);
    t.clock.advance(16 * MINUTE);
    expect((await trackOrder(t.ctx, { number, contact: "sana@example.com", ip: "7.7.7.99" })).ok).toBe(true);
  });

  it("opens the confirmation only with the right signed token", async () => {
    const stored = (await t.ctx.db.findOne("orders", { number }))!;
    expect((await getOrderByToken(t.ctx, number, orderViewToken(stored.id)))?.id).toBe(stored.id);
    expect(await getOrderByToken(t.ctx, number, "garbage")).toBeNull();
    expect(await getOrderByToken(t.ctx, number, "")).toBeNull();
    expect(await getOrderByToken(t.ctx, "BD-99999", orderViewToken(stored.id))).toBeNull();
    const other = await placeOrder(t.ctx, checkout(), guest);
    if (other.ok) expect(await getOrderByToken(t.ctx, number, other.token)).toBeNull();
  });
});

describe("cancelling as a shopper", () => {
  let t: TestContext;
  beforeEach(async () => (t = await setup()));

  async function place(over: Partial<CheckoutPayload> = {}, who = guest) {
    const r = await placeOrder(t.ctx, checkout(over), who);
    if (!r.ok) throw new Error(r.error);
    return r;
  }

  it("puts the units back, gives the code use back, records it and emails both sides", async () => {
    const r = await place({ couponCode: "BADDIE10", lines: [{ productId: "red-flag", variantId: "30ml", quantity: 2 }] });
    expect(await stockOf(t, "red-flag", "30ml")).toBe(46);
    t.mailer.sent.length = 0;
    const c = await cancelOrderForShopper(t.ctx, { number: r.order.number, proof: { token: r.token } });
    expect(c.ok && c.order.status).toBe("cancelled");
    expect(await stockOf(t, "red-flag", "30ml")).toBe(48);
    expect((await t.ctx.db.get("coupons", "cpn_baddie10"))?.usedCount).toBe(0);
    const stored = (await t.ctx.db.get("orders", r.order.id))!;
    expect(stored.stockRestored).toBe(true);
    expect(stored.timeline.at(-1)).toMatchObject({ status: "cancelled" });
    const movements = await t.ctx.db.find("stockMovements", { where: { orderId: r.order.id } });
    expect(movements.map((m) => [m.reason, m.delta]).sort()).toEqual([["cancellation", 2], ["sale", -2]]);
    expect(t.mailer.sent.map((m) => m.kind).sort()).toEqual(["order-cancelled", "order-cancelled-by-customer"]);
  });

  it("is idempotent: cancelling twice restores the stock once", async () => {
    const r = await place({ lines: [{ productId: "red-flag", variantId: "10ml", quantity: 3 }] });
    await cancelOrderForShopper(t.ctx, { number: r.order.number, proof: { token: r.token } });
    const again = await cancelOrderForShopper(t.ctx, { number: r.order.number, proof: { token: r.token } });
    expect(again.ok).toBe(true);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(48);
  });

  it("works with the contact details too, and refuses anyone who cannot prove it is theirs", async () => {
    const r = await place();
    expect((await cancelOrderForShopper(t.ctx, { number: r.order.number, proof: { contact: "stranger@example.com" } })).ok).toBe(false);
    expect((await cancelOrderForShopper(t.ctx, { number: r.order.number, proof: { token: "forged" } })).ok).toBe(false);
    expect((await cancelOrderForShopper(t.ctx, { number: r.order.number, proof: { customer: { id: "cus_other", email: "other@example.com", emailVerified: true } } })).ok).toBe(false);
    expect((await t.ctx.db.get("orders", r.order.id))?.status).toBe("pending");
    expect((await cancelOrderForShopper(t.ctx, { number: r.order.number, proof: { contact: "sana@example.com" } })).ok).toBe(true);
  });

  it("cannot cancel once the order is boxed, or after the money has been received", async () => {
    const boxed = await place();
    await t.ctx.db.update("orders", boxed.order.id, { status: "packed" });
    const a = await cancelOrderForShopper(t.ctx, { number: boxed.order.number, proof: { token: boxed.token } });
    expect(a.ok === false && a.error).toMatch(/already been boxed/);
    const paid = await place();
    await t.ctx.db.update("orders", paid.order.id, { paymentStatus: "paid", status: "confirmed" });
    const b = await cancelOrderForShopper(t.ctx, { number: paid.order.number, proof: { token: paid.token } });
    expect(b.ok === false && b.error).toMatch(/already been paid/);
    expect(await stockOf(t, "red-flag", "10ml")).toBe(46);
  });
});

describe("an account's orders", () => {
  it("lists orders placed while signed in, plus guest orders with the same email once it is verified", async () => {
    const t = await setup();
    const mine = await placeOrder(t.ctx, checkout({ email: "sana@example.com" }), { customerId: "cus_sana", ip: null });
    const guestOrder = await placeOrder(t.ctx, checkout({ email: "sana@example.com" }), { customerId: null, ip: null });
    const stranger = await placeOrder(t.ctx, checkout({ email: "other@example.com" }), { customerId: null, ip: null });
    if (!mine.ok || !guestOrder.ok || !stranger.ok) throw new Error("setup failed");
    const unverified = await listCustomerOrders(t.ctx.db, { id: "cus_sana", email: "sana@example.com", emailVerified: false });
    expect(unverified.map((o) => o.number)).toEqual([mine.order.number]);
    const verified = await listCustomerOrders(t.ctx.db, { id: "cus_sana", email: "sana@example.com", emailVerified: true });
    expect(verified.map((o) => o.number).sort()).toEqual([mine.order.number, guestOrder.order.number].sort());
  });
});
