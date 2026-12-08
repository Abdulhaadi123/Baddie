import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ADDRESS, type CheckoutPayload } from "@/lib/commerce/checkout";
import { PAYMENT_STATUSES, initialPaymentStatus, paymentLabel } from "@/lib/commerce/orders";
import { DEFAULT_SETTINGS, paymentMethodLabel, paymentOptions } from "@/lib/store-settings";
import { seedFaq, seedPages } from "../../migration/data/content";
import { listOrders, setPaymentStatus } from "@/server/services/admin/orders";
import { loadDashboard } from "@/server/services/admin/dashboard";
import type { Actor } from "@/server/services/audit";
import { placeOrder, toPublicOrder } from "@/server/services/orders";
import { createTestContext, type TestContext } from "../helpers";

/**
 * Cash on delivery is the only way to pay. These are the things that must stay true everywhere a payment method used to
 * be a choice: the defaults, the labels, the order, the old records a database may still hold, and what the shop says.
 */

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "manager" };

const checkout: CheckoutPayload = {
  lines: [{ productId: "red-flag", variantId: "10ml", quantity: 1 }],
  email: "sana@example.com",
  shipping: { ...EMPTY_ADDRESS, fullName: "Sana Malik", phone: "0300 1234567", line1: "House 12, Street 4, DHA", city: "Lahore", province: "Punjab" },
  billingSameAsShipping: true,
  billing: EMPTY_ADDRESS,
  paymentMethod: "cod",
  delivery: "standard",
  giftWrap: false,
  giftNote: "",
  notes: "",
  newsletter: false,
  acceptedTerms: true,
};

let t: TestContext;
beforeEach(async () => {
  t = await createTestContext({ seed: true });
});

describe("the ways to pay a new shop starts with", () => {
  it("is cash on delivery and nothing else", () => {
    expect(DEFAULT_SETTINGS.payment.map((p) => [p.id, p.enabled])).toEqual([["cod", true]]);
    expect(paymentOptions(DEFAULT_SETTINGS).map((p) => p.label)).toEqual(["Cash on delivery"]);
    expect(DEFAULT_SETTINGS).not.toHaveProperty("bank");
  });

  it("has no payment status for a transfer that is awaited", () => {
    expect(PAYMENT_STATUSES.map((s) => s.id)).toEqual(["unpaid", "paid", "refunded"]);
    expect(initialPaymentStatus("cod")).toBe("unpaid");
  });

  it("is what the stored settings of a seeded shop hold", async () => {
    const stored = (await t.ctx.db.get("settings", "store"))!;
    expect(stored.payment.map((p) => p.id)).toEqual(["cod"]);
    expect(stored).not.toHaveProperty("bank");
  });
});

describe("naming a way to pay", () => {
  it("uses the shop's own wording for cash on delivery", () => {
    expect(paymentMethodLabel(DEFAULT_SETTINGS, "cod")).toBe("Cash on delivery");
    expect(paymentMethodLabel({ payment: [{ ...DEFAULT_SETTINGS.payment[0], label: "Pay when it arrives" }] }, "cod")).toBe("Pay when it arrives");
  });

  it("still names an old order's method in plain words, without a trace of it in the settings", () => {
    expect(paymentMethodLabel(DEFAULT_SETTINGS, "bank-transfer")).toBe("Bank transfer");
    expect(paymentMethodLabel({ payment: [] }, "cod")).toBe("Cash on delivery");
    expect(paymentMethodLabel(DEFAULT_SETTINGS, "jazz-cash-wallet")).toBe("Jazz cash wallet");
  });

  it("names an old payment status in plain words too", () => {
    expect(paymentLabel("unpaid")).toBe("Pay on delivery");
    expect(paymentLabel("awaiting-transfer")).toBe("Awaiting transfer");
    expect(paymentLabel("paid")).toBe("Paid");
  });
});

describe("an order saved before cash on delivery became the only way to pay", () => {
  const legacy = async () => {
    const placed = await placeOrder(t.ctx, checkout, { customerId: null, ip: null });
    if (!placed.ok) throw new Error("order failed");
    await t.ctx.db.update("orders", placed.order.id, { paymentMethod: "bank-transfer", paymentStatus: "awaiting-transfer" } as never);
    return placed.order.id;
  };

  it("still opens for the customer, with its method named", async () => {
    const id = await legacy();
    const order = toPublicOrder((await t.ctx.db.get("orders", id))!);
    expect(order.paymentMethod).toBe("bank-transfer");
    expect(paymentMethodLabel(DEFAULT_SETTINGS, order.paymentMethod)).toBe("Bank transfer");
  });

  it("shows up in the admin list and the dashboard without a problem", async () => {
    const id = await legacy();
    expect((await listOrders(t.ctx.db)).rows.map((o) => o.id)).toContain(id);
    expect((await listOrders(t.ctx.db, { payment: "paid" })).rows).toHaveLength(0);
    const dashboard = await loadDashboard(t.ctx.db, t.ctx.now());
    expect(dashboard.toProcess).toBe(1);
    expect(dashboard).not.toHaveProperty("awaitingTransfer");
  });

  it("can still be marked paid, and refunded, by the shop", async () => {
    const id = await legacy();
    expect((await setPaymentStatus(t.ctx, staff, id, "paid", "Transfer checked")).ok).toBe(true);
    const stored = (await t.ctx.db.get("orders", id))!;
    expect(stored.paymentStatus).toBe("paid");
    expect(stored.internalNotes.at(-1)?.text).toBe("Payment: Awaiting transfer → Paid. Transfer checked");
    expect((await setPaymentStatus(t.ctx, staff, id, "refunded")).ok).toBe(true);
  });
});

describe("what the shop tells visitors about paying", () => {
  const everything = () => [...seedFaq().flatMap((f) => [f.q, f.a]), ...seedPages().flatMap((p) => [p.title, p.intro, ...p.sections.flatMap((s) => [s.title, s.body])])].join("\n");

  it("says cash on delivery in the FAQ", () => {
    const answer = seedFaq().find((f) => f.q === "How can I pay?")!.a;
    expect(answer).toMatch(/^Cash on delivery\./);
    expect(answer).not.toMatch(/bank|transfer/i);
  });

  it("never offers to take a payment by transfer or shows account details", () => {
    const text = everything();
    for (const phrase of [/\bIBAN\b/, /bank account/i, /transfer reference/i, /bank transfers? work/i, /pay(ing)?\s+(by|via)\s+(bank\s+)?transfer/i, /by transfer\b/i, /cash on delivery or bank/i]) expect(text).not.toMatch(phrase);
  });

  it("still explains refunds, which do go back by bank transfer", () => {
    expect(everything()).toMatch(/Refunds go back by bank transfer/);
  });
});
