import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ADDRESS, type CheckoutPayload } from "@/lib/commerce/checkout";
import { addInternalNote, cancelOrderByShop, listOrders, ordersForCustomer, resendOrderEmail, setOrderStatus, setPaymentStatus, setTracking } from "@/server/services/admin/orders";
import { placeOrder } from "@/server/services/orders";
import type { Actor } from "@/server/services/audit";
import { createTestContext, type TestContext } from "../helpers";

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "manager" };
const address = { ...EMPTY_ADDRESS, fullName: "Sana Malik", phone: "0300 1234567", line1: "House 12, Street 4, DHA", city: "Lahore", province: "Punjab" };

const checkout = (over: Partial<CheckoutPayload> & { expectedTotal?: number } = {}): CheckoutPayload & { expectedTotal?: number } => ({
  lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }],
  email: "sana@example.com",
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
});

async function order(t: TestContext, over: Parameters<typeof checkout>[0] = {}) {
  const r = await placeOrder(t.ctx, checkout(over), { customerId: null, ip: "5.5.5.5" });
  if (!r.ok) throw new Error("order failed");
  t.mailer.sent.length = 0;
  return r.order;
}

const stock = async (t: TestContext, id: string, variant: string) => ((await t.ctx.db.get("products", id))!.variants.find((v) => v.id === variant)!.stock ?? 0);

describe("moving an order along", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("records each step on the timeline with who did it, and emails the customer for the steps they care about", async () => {
    const o = await order(t);
    const r = await setOrderStatus(t.ctx, staff, o.id, { status: "confirmed" });
    expect(r.ok).toBe(true);
    const stored = (await t.ctx.db.get("orders", o.id))!;
    expect(stored.status).toBe("confirmed");
    expect(stored.timeline.at(-1)).toMatchObject({ status: "confirmed", by: staff.label });
    expect(t.mailer.sent.map((m) => [m.kind, m.to])).toEqual([["order-status", "sana@example.com"]]);
    expect(t.mailer.sent[0].subject).toContain("Confirmed");
    const audit = await t.ctx.db.find("audit", { where: { action: "order.status" } });
    expect(audit).toHaveLength(1);
    expect(audit[0].actorLabel).toBe(staff.label);
  });

  it("sends nothing for a step the customer is not told about, or when told not to", async () => {
    const o = await order(t);
    await setOrderStatus(t.ctx, staff, o.id, { status: "confirmed", notify: false });
    await setOrderStatus(t.ctx, staff, o.id, { status: "packed" });
    expect(t.mailer.sent).toHaveLength(0);
  });

  it("refuses a status it does not know, the same status again, and any move after cancelling", async () => {
    const o = await order(t);
    expect((await setOrderStatus(t.ctx, staff, o.id, { status: "teleported" as never })).ok).toBe(false);
    const same = await setOrderStatus(t.ctx, staff, o.id, { status: "pending" });
    expect(same).toMatchObject({ ok: false });
    const viaStatus = await setOrderStatus(t.ctx, staff, o.id, { status: "cancelled" });
    expect(viaStatus).toMatchObject({ ok: false });
    expect((viaStatus as { error: string }).error).toMatch(/Cancel order/);
    await cancelOrderByShop(t.ctx, staff, o.id, {});
    const after = await setOrderStatus(t.ctx, staff, o.id, { status: "confirmed" });
    expect(after).toMatchObject({ ok: false });
    expect(await setOrderStatus(t.ctx, staff, "ord_missing", { status: "confirmed" })).toMatchObject({ ok: false });
  });

  it("marks a cash-on-delivery order paid when it is delivered", async () => {
    const o = await order(t);
    await setOrderStatus(t.ctx, staff, o.id, { status: "delivered" });
    const stored = (await t.ctx.db.get("orders", o.id))!;
    expect(stored.paymentStatus).toBe("paid");
    expect(stored.internalNotes.at(-1)?.text).toMatch(/Cash collected/);
  });

  it("leaves the payment alone when it was already settled before delivery", async () => {
    const o = await order(t);
    await setPaymentStatus(t.ctx, staff, o.id, "paid", "Paid early by the customer");
    await setOrderStatus(t.ctx, staff, o.id, { status: "delivered" });
    const stored = (await t.ctx.db.get("orders", o.id))!;
    expect(stored.paymentStatus).toBe("paid");
    expect(stored.internalNotes.filter((n) => /Cash collected/.test(n.text))).toHaveLength(0);
  });
});

describe("payment", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("takes a payment from unpaid to paid and then refunded, noting each change", async () => {
    const o = await order(t);
    expect(o.paymentStatus).toBe("unpaid");
    expect((await setPaymentStatus(t.ctx, staff, o.id, "paid", "Courier remitted, slip 8841")).ok).toBe(true);
    expect((await setPaymentStatus(t.ctx, staff, o.id, "refunded")).ok).toBe(true);
    const stored = (await t.ctx.db.get("orders", o.id))!;
    expect(stored.paymentStatus).toBe("refunded");
    expect(stored.internalNotes.map((n) => n.text)).toEqual(["Payment: Pay on delivery → Paid. Courier remitted, slip 8841", "Payment: Paid → Refunded"]);
    expect(await setPaymentStatus(t.ctx, staff, o.id, "paid")).toMatchObject({ ok: false }); // a refunded order is closed
  });

  it("rejects payment changes that make no sense", async () => {
    const o = await order(t);
    expect(await setPaymentStatus(t.ctx, staff, o.id, "refunded")).toMatchObject({ ok: false }); // nothing was received
    expect(await setPaymentStatus(t.ctx, staff, o.id, "unpaid")).toMatchObject({ ok: false }); // already so
    expect(await setPaymentStatus(t.ctx, staff, o.id, "awaiting-transfer" as never)).toMatchObject({ ok: false, error: "That is not a valid payment status." }); // a status from an old page
    expect(await setPaymentStatus(t.ctx, staff, "ord_missing", "paid")).toMatchObject({ ok: false });
    expect((await t.ctx.db.get("orders", o.id))!.paymentStatus).toBe("unpaid");
  });

  it("lets a payment marked paid by mistake go back to unpaid, until it is refunded", async () => {
    const o = await order(t);
    expect((await setPaymentStatus(t.ctx, staff, o.id, "paid")).ok).toBe(true);
    expect((await setPaymentStatus(t.ctx, staff, o.id, "unpaid", "Marked by mistake")).ok).toBe(true);
    expect((await t.ctx.db.get("orders", o.id))!.paymentStatus).toBe("unpaid");
  });
});

describe("tracking and notes", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("stores a courier and number, checks the link, and removes tracking when emptied", async () => {
    const o = await order(t);
    expect((await setTracking(t.ctx, staff, o.id, { courier: "TCS", number: "779012345", url: "https://www.tcsexpress.com/track/779012345" })).ok).toBe(true);
    expect((await t.ctx.db.get("orders", o.id))!.tracking).toEqual({ courier: "TCS", number: "779012345", url: "https://www.tcsexpress.com/track/779012345" });
    expect(await setTracking(t.ctx, staff, o.id, { courier: "TCS", number: "1", url: "javascript:alert(1)" })).toMatchObject({ ok: false, field: "url" });
    expect(await setTracking(t.ctx, staff, o.id, { courier: "", number: "1", url: "" })).toMatchObject({ ok: false, field: "courier" });
    expect(await setTracking(t.ctx, staff, o.id, { courier: "TCS", number: "", url: "" })).toMatchObject({ ok: false, field: "number" });
    expect((await setTracking(t.ctx, staff, o.id, { courier: "", number: "", url: "" })).ok).toBe(true);
    expect((await t.ctx.db.get("orders", o.id))!.tracking).toBeUndefined();
  });

  it("keeps internal notes private to the shop", async () => {
    const o = await order(t);
    expect(await addInternalNote(t.ctx, staff, o.id, "   ")).toMatchObject({ ok: false });
    expect((await addInternalNote(t.ctx, staff, o.id, "Customer asked for evening delivery")).ok).toBe(true);
    const stored = (await t.ctx.db.get("orders", o.id))!;
    expect(stored.internalNotes).toHaveLength(1);
    expect(stored.internalNotes[0]).toMatchObject({ by: staff.label, text: "Customer asked for evening delivery" });
    const { toPublicOrder } = await import("@/server/services/orders");
    expect(JSON.stringify(toPublicOrder(stored))).not.toContain("evening delivery");
  });
});

describe("cancelling on the shop's side", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("puts the stock back, gives the coupon use back, notes the reason and emails the customer", async () => {
    const before = await stock(t, "red-flag", "10ml");
    const o = await order(t, { couponCode: "BADDIE10", lines: [{ productId: "red-flag", variantId: "10ml", quantity: 2 }] });
    expect(o.couponCode).toBe("BADDIE10");
    const coupon = (await t.ctx.db.findOne("coupons", { code: "BADDIE10" }))!;
    expect(coupon.usedCount).toBe(1);
    expect(await stock(t, "red-flag", "10ml")).toBe(before - 2);

    const r = await cancelOrderByShop(t.ctx, staff, o.id, { reason: "Duplicate order" });
    expect(r.ok).toBe(true);
    expect(await stock(t, "red-flag", "10ml")).toBe(before);
    expect((await t.ctx.db.get("coupons", coupon.id))!.usedCount).toBe(0);
    const stored = (await t.ctx.db.get("orders", o.id))!;
    expect(stored).toMatchObject({ status: "cancelled", stockRestored: true });
    expect(stored.timeline.at(-1)).toMatchObject({ status: "cancelled", note: "Cancelled by the shop: Duplicate order", by: staff.label });
    const mail = t.mailer.sent.find((m) => m.kind === "order-cancelled")!;
    expect(mail.to).toBe("sana@example.com");
    expect(mail.text).toContain("Duplicate order");
    // the shop does not need an alert about its own action
    expect(t.mailer.sent.find((m) => m.kind === "order-cancelled-by-customer")).toBeUndefined();
  });

  it("restores stock only once and refuses to cancel twice or after delivery", async () => {
    const before = await stock(t, "red-flag", "10ml");
    const o = await order(t);
    await cancelOrderByShop(t.ctx, staff, o.id, {});
    expect(await cancelOrderByShop(t.ctx, staff, o.id, {})).toMatchObject({ ok: false });
    expect(await stock(t, "red-flag", "10ml")).toBe(before);
    const d = await order(t);
    await setOrderStatus(t.ctx, staff, d.id, { status: "delivered" });
    expect(await cancelOrderByShop(t.ctx, staff, d.id, {})).toMatchObject({ ok: false });
  });

  it("flags a refund when the order was already paid", async () => {
    const o = await order(t);
    await setPaymentStatus(t.ctx, staff, o.id, "paid");
    await cancelOrderByShop(t.ctx, staff, o.id, { reason: "Out of stock at courier", notify: false });
    const stored = (await t.ctx.db.get("orders", o.id))!;
    expect(stored.paymentStatus).toBe("paid"); // stays so until the refund is recorded
    expect(stored.internalNotes.at(-1)?.text).toMatch(/refund is due/);
    expect(t.mailer.sent.find((m) => m.kind === "order-cancelled")).toBeUndefined();
  });
});

describe("finding orders", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("filters by status and payment, searches names, numbers, phones and tracking, and counts for the tabs", async () => {
    const a = await order(t);
    t.clock.advance(60_000);
    const b = await order(t, { email: "omar@example.com", shipping: { ...address, fullName: "Omar Farooq", phone: "0321 7654321", city: "Karachi", province: "Sindh" } });
    t.clock.advance(60_000);
    await setOrderStatus(t.ctx, staff, a.id, { status: "delivered" });
    await setTracking(t.ctx, staff, b.id, { courier: "Leopards", number: "LP-5521", url: "" });

    const all = await listOrders(t.ctx.db);
    expect(all.rows.map((o) => o.id)).toEqual([b.id, a.id]); // newest first
    expect(all.counts).toMatchObject({ all: 2, open: 1, pending: 1, delivered: 1 });
    expect((await listOrders(t.ctx.db, { status: "open" })).rows.map((o) => o.id)).toEqual([b.id]);
    expect((await listOrders(t.ctx.db, { status: "delivered" })).rows.map((o) => o.id)).toEqual([a.id]);
    expect((await listOrders(t.ctx.db, { payment: "paid" })).rows.map((o) => o.id)).toEqual([a.id]); // delivered, so the courier collected the cash
    expect((await listOrders(t.ctx.db, { payment: "unpaid" })).rows.map((o) => o.id)).toEqual([b.id]);
    expect((await listOrders(t.ctx.db, { q: "omar" })).rows.map((o) => o.id)).toEqual([b.id]);
    expect((await listOrders(t.ctx.db, { q: "#" + b.number.slice(3) })).rows.map((o) => o.id)).toEqual([b.id]);
    expect((await listOrders(t.ctx.db, { q: "03217654321" })).rows.map((o) => o.id)).toEqual([b.id]);
    expect((await listOrders(t.ctx.db, { q: "lp-5521" })).rows.map((o) => o.id)).toEqual([b.id]);
    expect((await listOrders(t.ctx.db, { q: "nobody" })).total).toBe(0);
    const paged = await listOrders(t.ctx.db, { perPage: 1, page: 2 });
    expect(paged.rows.map((o) => o.id)).toEqual([a.id]);
    expect(paged.total).toBe(2);
  });

  it("groups a customer's orders by account and by matching email", async () => {
    const guestOrder = await order(t);
    const other = await order(t, { email: "other@example.com" });
    const found = await ordersForCustomer(t.ctx.db, { id: "cus_x", email: "Sana@Example.com" });
    expect(found.map((o) => o.id)).toEqual([guestOrder.id]);
    expect(found.map((o) => o.id)).not.toContain(other.id);
  });

  it("can send the confirmation again without bothering the shop", async () => {
    const o = await order(t);
    expect((await resendOrderEmail(t.ctx, staff, o.id)).ok).toBe(true);
    expect(t.mailer.sent.map((m) => m.kind)).toEqual(["order-confirmation"]);
    expect(await resendOrderEmail(t.ctx, staff, "ord_missing")).toMatchObject({ ok: false });
  });
});
