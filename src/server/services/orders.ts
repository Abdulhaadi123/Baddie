import "server-only";
import { LIMITS_TEXT, validateCheckout, type CheckoutPayload, type FormErrors } from "@/lib/commerce/checkout";
import { couponEffect, type PublicCoupon } from "@/lib/commerce/coupons";
import {
  FIRST_ORDER_NUMBER,
  formatOrderNumber,
  initialPaymentStatus,
  isCancellable,
  normalizeOrderNumber,
  orderMatchesContact,
  type Address,
  type Order,
  type OrderItem,
} from "@/lib/commerce/orders";
import { MAX_QTY, computeTotals, priceLine, type PricedLine, type Priceable } from "@/lib/commerce/pricing";
import { deliveryOptions, paymentOptions } from "@/lib/store-settings";
import { normalizePhone } from "@/lib/validation";
import { LIMITS, addressKey, consume } from "../auth/rate-limit";
import { newId, orderViewToken, verifyOrderViewToken } from "../auth/tokens";
import type { Ctx } from "../context";
import type { CouponRecord, OrderRecord, ProductRecord, StockMovementRecord } from "../db/schema";
import type { Reader, Writer } from "../db/types";
import { SYSTEM_ACTOR, writeAudit, type Actor } from "./audit";
import { loadSettings } from "./catalog";
import { checkCoupon, findCouponByCode, toPublicCoupon } from "./coupons";
import { subscribeToNewsletter } from "./engagement";
import { sendOrderCancelled, sendOrderPlaced } from "./order-mail";

/**
 * Orders, from the shopper's side.
 *
 * Nothing the browser says about money is believed. A checkout sends only what the shopper chose (which products and
 * sizes, how many, a code, where to, how to pay); the server prices every line from the stored products, checks the
 * stock, validates the code and numbers the order, all inside one database transaction, so two people can never buy the
 * last bottle or use a code beyond its limit.
 */

/* ------------------------------------------------------------------------------------------------ shared helpers */

/** The order as the browser may see it: no internal notes, no customer id, no IP, no staff names. */
export function toPublicOrder(r: OrderRecord): Order {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { customerId, couponId, internalNotes, stockRestored, ip, ...order } = r;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return { ...order, timeline: order.timeline.map(({ by, ...event }) => event) };
}

const priceable = (p: ProductRecord): Priceable => ({
  id: p.id,
  name: p.name,
  price: p.price,
  salePrice: p.salePrice,
  stock: p.stock,
  variants: p.variants.length ? { options: p.variants } : undefined,
});

const clip = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const clipBlock = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);

function cleanAddress(a: Partial<Address> | undefined): Address {
  const out: Address = {
    fullName: clip(a?.fullName, LIMITS_TEXT.name),
    phone: normalizePhone(clip(a?.phone, 30)),
    line1: clip(a?.line1, LIMITS_TEXT.line),
    city: clip(a?.city, 80),
    province: clip(a?.province, 60),
  };
  const line2 = clip(a?.line2, LIMITS_TEXT.line);
  const postalCode = clip(a?.postalCode, 10);
  if (line2) out.line2 = line2;
  if (postalCode) out.postalCode = postalCode;
  return out;
}

const asForm = (a: Address) => ({ ...a, line2: a.line2 ?? "", postalCode: a.postalCode ?? "" });

/* ------------------------------------------------------------------------------------------------ stock */

/** Puts the units of an order back on the shelf and records it. Call it inside the transaction that cancels the order. */
export async function restoreStock(tx: Writer, order: Pick<OrderRecord, "id" | "items" | "number">, now: Date, actorLabel: string, reason: StockMovementRecord["reason"] = "cancellation"): Promise<void> {
  const touched = new Map<string, ProductRecord>();
  for (const item of order.items) {
    const product = touched.get(item.productId) ?? (await tx.get("products", item.productId));
    if (!product) continue; // deleted since: nothing to put back
    let before: number;
    let after: number;
    if (item.variantId && product.variants.some((v) => v.id === item.variantId)) {
      const option = product.variants.find((v) => v.id === item.variantId)!;
      before = option.stock ?? 0;
      after = before + item.quantity;
      product.variants = product.variants.map((v) => (v.id === item.variantId ? { ...v, stock: after } : v));
    } else {
      before = product.stock;
      after = before + item.quantity;
      product.stock = after;
    }
    touched.set(product.id, product);
    await tx.insert("stockMovements", {
      id: newId("stk"),
      at: now.toISOString(),
      productId: product.id,
      variantId: item.variantId ?? null,
      delta: item.quantity,
      before,
      after,
      reason,
      note: `Order ${order.number}`,
      orderId: order.id,
      actorLabel,
    });
  }
  for (const p of touched.values()) await tx.update("products", p.id, { variants: p.variants, stock: p.stock, updatedAt: now.toISOString() });
}

/* ------------------------------------------------------------------------------------------------ placing an order */

export interface StockIssue {
  productId: string;
  variantId?: string;
  name: string;
  available: number;
}

export type PlaceResult =
  | { ok: true; order: Order; token: string }
  | { ok: false; error: string; errors?: FormErrors; stock?: StockIssue[]; couponProblem?: boolean; priceChanged?: { total: number }; retryAfterSec?: number };

export interface Shopper {
  customerId: string | null;
  ip: string | null;
}

type Fail = Extract<PlaceResult, { ok: false }>;
const fail = (error: string, extra: Partial<Fail> = {}): Fail => ({ ok: false, error, ...extra });

/** Merges repeated lines and drops anything that cannot be a real line, so a crafted request cannot dodge the quantity limit. */
function normalizeLines(raw: CheckoutPayload["lines"]): { productId: string; variantId?: string; quantity: number }[] {
  const merged = new Map<string, { productId: string; variantId?: string; quantity: number }>();
  for (const l of Array.isArray(raw) ? raw.slice(0, 60) : []) {
    const productId = clip(l?.productId, 80);
    const variantId = l?.variantId ? clip(l.variantId, 80) : undefined;
    const quantity = Math.floor(Number(l?.quantity));
    if (!productId || !Number.isFinite(quantity) || quantity < 1) continue;
    const key = `${productId}\u0000${variantId ?? ""}`;
    const row = merged.get(key) ?? { productId, variantId, quantity: 0 };
    row.quantity += quantity;
    merged.set(key, row);
  }
  return [...merged.values()];
}

export async function placeOrder(ctx: Ctx, input: CheckoutPayload & { expectedTotal?: number }, shopper: Shopper): Promise<PlaceResult> {
  // cash on delivery is the only way to pay: a page that is out of date, or a hand-made request, is told so instead of guessed at
  if ((input.paymentMethod as string) !== "cod") return fail("Cash on delivery is the only way to pay right now. Please reload the page and try again.");
  const lines = normalizeLines(input.lines);
  if (lines.length === 0) return fail("Your bag is empty.");
  if (lines.length > 30) return fail("That is a lot of different items for one order. Please split it into two orders.");
  if (lines.some((l) => l.quantity > MAX_QTY)) return fail(`You can order up to ${MAX_QTY} of each fragrance at a time. For more, please contact us.`);

  const payload: CheckoutPayload = {
    lines,
    couponCode: input.couponCode ? clip(input.couponCode, 40) : undefined,
    email: clip(input.email, 200).toLowerCase(),
    shipping: asForm(cleanAddress(input.shipping)),
    billingSameAsShipping: input.billingSameAsShipping !== false,
    billing: asForm(cleanAddress(input.billing)),
    paymentMethod: "cod",
    delivery: input.delivery === "express" ? "express" : "standard",
    giftWrap: input.giftWrap === true,
    giftNote: clipBlock(input.giftNote, LIMITS_TEXT.giftNote + 1),
    notes: clipBlock(input.notes, LIMITS_TEXT.notes + 1),
    newsletter: input.newsletter === true,
    acceptedTerms: input.acceptedTerms === true,
  };
  const errors = validateCheckout(payload);
  if (Object.keys(errors).length) return fail("Please check the highlighted fields.", { errors });

  const ipKey = addressKey("order:ip", shopper.ip);
  if (ipKey) {
    const state = await consume(ctx, ipKey, LIMITS.orderByIp);
    if (!state.allowed) return fail("You have placed a lot of orders from this connection. Please wait a little before trying again.", { retryAfterSec: state.retryAfterSec });
  }

  const now = ctx.now();
  const nowIso = now.toISOString();

  const result = await ctx.db.transaction(async (tx): Promise<PlaceResult & { _record?: OrderRecord }> => {
    const settings = await loadSettings(tx);
    if (!settings.ordersOpen) return fail(settings.ordersClosedMessage || "We are not taking new orders right now.");
    if (!paymentOptions(settings).some((p) => p.id === payload.paymentMethod)) return fail("That payment method is not available. Please choose another.");
    const options = deliveryOptions(settings);
    if (options.length === 0) return fail("Delivery is not available right now. Please contact us.");

    // 1. price every line from the stored product, and look for anything that cannot be sold
    const products = new Map<string, ProductRecord>();
    const priced: PricedLine<Priceable>[] = [];
    const items: OrderItem[] = [];
    const issues: StockIssue[] = [];
    for (const l of lines) {
      const product = products.get(l.productId) ?? (await tx.get("products", l.productId));
      if (!product || product.status !== "active") return fail("One of the fragrances in your bag is no longer available. Please review your bag.", { stock: [{ productId: l.productId, variantId: l.variantId, name: product?.name ?? "A fragrance", available: 0 }] });
      products.set(product.id, product);
      const hasSizes = product.variants.length > 0;
      if (hasSizes && !product.variants.some((v) => v.id === l.variantId)) return fail(`Please choose a size for ${product.name}.`);
      const variantId = hasSizes ? l.variantId : undefined;
      const line = priceLine(priceable(product), variantId, l.quantity);
      if (line.quantity > line.available) issues.push({ productId: product.id, variantId, name: product.name + (line.variantLabel ? ` (${line.variantLabel})` : ""), available: line.available });
      priced.push(line);
      items.push({ productId: product.id, ...(variantId ? { variantId } : {}), name: product.name, ...(line.variantLabel ? { variantLabel: line.variantLabel } : {}), unitPrice: line.unit, quantity: l.quantity });
    }
    if (issues.length) {
      const first = issues[0];
      return fail(first.available === 0 ? `${first.name} just sold out.` : `${first.name} only has ${first.available} left.`, { stock: issues });
    }

    // 2. the discount code, checked against the stored coupon inside the same transaction
    const subtotal = priced.reduce((n, l) => n + l.total, 0);
    let couponRecord: CouponRecord | null = null;
    let coupon: PublicCoupon | undefined;
    if (payload.couponCode) {
      couponRecord = await findCouponByCode(tx, payload.couponCode);
      const check = checkCoupon(couponRecord, now);
      if (!check.ok || !couponRecord) return fail(check.ok ? "That discount code is not valid." : check.reason, { couponProblem: true });
      coupon = toPublicCoupon(couponRecord);
      const effect = couponEffect(coupon, subtotal);
      if (!effect.ok) return fail(effect.reason, { couponProblem: true });
    }

    // 3. totals, with delivery decided by the shop's rules
    const city = payload.shipping.city;
    const totals = computeTotals(priced, { coupon, settings, delivery: payload.delivery, city });
    if (payload.delivery === "express" && totals.deliveryId !== "express") return fail(`Express delivery is not available for ${city || "that city"}. Please choose standard delivery.`);
    if (typeof input.expectedTotal === "number" && input.expectedTotal !== totals.total) {
      return fail("Prices or delivery changed while you were checking out. Please review your total and place the order again.", { priceChanged: { total: totals.total } });
    }
    const chosen = options.find((o) => o.id === totals.deliveryId) ?? options[0];

    // 4. take the stock and the coupon use
    const changed = new Map<string, ProductRecord>();
    const movements: StockMovementRecord[] = [];
    const orderId = newId("ord");
    for (const line of items) {
      const product = changed.get(line.productId) ?? { ...products.get(line.productId)! };
      let before: number;
      let after: number;
      if (line.variantId) {
        const option = product.variants.find((v) => v.id === line.variantId)!;
        before = option.stock ?? 0;
        after = before - line.quantity;
        product.variants = product.variants.map((v) => (v.id === line.variantId ? { ...v, stock: after } : v));
      } else {
        before = product.stock;
        after = before - line.quantity;
        product.stock = after;
      }
      changed.set(product.id, product);
      movements.push({ id: newId("stk"), at: nowIso, productId: product.id, variantId: line.variantId ?? null, delta: -line.quantity, before, after, reason: "sale", note: null, orderId, actorLabel: "Checkout" });
    }
    for (const p of changed.values()) await tx.update("products", p.id, { variants: p.variants, stock: p.stock, updatedAt: nowIso });
    for (const m of movements) await tx.insert("stockMovements", m);
    if (couponRecord) await tx.update("coupons", couponRecord.id, { usedCount: couponRecord.usedCount + 1, updatedAt: nowIso });

    // 5. the order itself
    const number = formatOrderNumber(Math.max(await tx.increment("order"), FIRST_ORDER_NUMBER + 1));
    const customer = { name: payload.shipping.fullName, email: payload.email, phone: payload.shipping.phone };
    const shipping = cleanAddress(payload.shipping);
    const billing = payload.billingSameAsShipping ? shipping : cleanAddress(payload.billing);
    const record: OrderRecord = {
      id: orderId,
      number,
      createdAt: nowIso,
      updatedAt: nowIso,
      status: "pending",
      paymentMethod: payload.paymentMethod,
      paymentStatus: initialPaymentStatus(payload.paymentMethod),
      customer,
      shipping,
      billing,
      billingSameAsShipping: payload.billingSameAsShipping,
      items,
      subtotal: totals.subtotal,
      discount: totals.couponDiscount,
      ...(totals.coupon ? { couponCode: totals.coupon.code } : {}),
      shippingFee: totals.shipping,
      total: totals.total,
      delivery: { id: chosen.id, label: chosen.label, eta: chosen.eta },
      ...(payload.giftWrap ? { giftWrap: true } : {}),
      ...(payload.giftWrap && payload.giftNote ? { giftNote: payload.giftNote } : {}),
      ...(payload.notes ? { notes: payload.notes } : {}),
      timeline: [{ status: "pending", at: nowIso, note: "Order placed" }],
      customerId: shopper.customerId,
      couponId: couponRecord?.id ?? null,
      internalNotes: [],
      stockRestored: false,
      ip: shopper.ip,
    };
    await tx.insert("orders", record);
    await writeAudit(tx, shopper.customerId ? { kind: "customer", id: shopper.customerId, label: customer.email, ip: shopper.ip } : { kind: "system", id: null, label: `Guest ${customer.email}`, ip: shopper.ip }, { action: "order.place", entity: "order", entityId: record.id, summary: `Order ${number} placed: ${items.length} item(s), Rs ${record.total}` }, now);
    return { ok: true, order: toPublicOrder(record), token: orderViewToken(record.id), _record: record };
  });

  if (!result.ok) return result;
  const { _record, ...placed } = result;
  // everything below is best effort: the order exists and the stock is taken either way
  try {
    const settings = await loadSettings(ctx.db);
    await sendOrderPlaced(ctx, placed.order, settings);
    if (payload.newsletter) await subscribeToNewsletter(ctx, { email: payload.email, source: "checkout" }, null);
  } catch (error) {
    console.error("[orders] follow-up after placing an order failed", error);
  }
  void _record;
  return placed;
}

/* ------------------------------------------------------------------------------------------------ looking an order up */

export type LookupResult = { ok: true; order: Order; token: string } | { ok: false; error: string; retryAfterSec?: number };
const NOT_FOUND = "We could not find an order with those details. Check the order number and the email or phone you used at checkout.";

async function findByNumber(db: Reader, number: string): Promise<OrderRecord | null> {
  const normalized = normalizeOrderNumber(number);
  return normalized ? db.findOne("orders", { number: normalized }) : null;
}

/** Guest tracking: the order number plus the email or phone used at checkout. Limited per address and per order number. */
export async function trackOrder(ctx: Ctx, input: { number: string; contact: string; ip?: string | null }): Promise<LookupResult> {
  const number = normalizeOrderNumber(input.number);
  if (!number || !input.contact.trim()) return { ok: false, error: NOT_FOUND };
  const keys: [string | null, typeof LIMITS.trackByIp][] = [[addressKey("track:ip", input.ip), LIMITS.trackByIp], [`track:order:${number}`, LIMITS.trackByOrder]];
  for (const [key, rule] of keys) {
    if (!key) continue;
    const state = await consume(ctx, key, rule);
    if (!state.allowed) return { ok: false, error: "Too many attempts. Please wait a few minutes and try again.", retryAfterSec: state.retryAfterSec };
  }
  const order = await findByNumber(ctx.db, number);
  if (!order || !orderMatchesContact(order, input.contact)) return { ok: false, error: NOT_FOUND };
  return { ok: true, order: toPublicOrder(order), token: orderViewToken(order.id) };
}

/** The confirmation link: the order number plus the signed token that was handed out when it was placed (and emailed). */
export async function getOrderByToken(ctx: Ctx, number: string, token: string): Promise<OrderRecord | null> {
  const order = await findByNumber(ctx.db, number);
  return order && token && verifyOrderViewToken(order.id, token) ? order : null;
}

/** Who is asking, for the order lookups that depend on an account. `emailVerified` decides whether guest orders with the same email count as theirs. */
export interface CustomerRef {
  id: string;
  email: string;
  emailVerified: boolean;
}

/** A signed-in customer's orders: the ones placed while signed in, and (once the email is verified) guest orders with the same email. */
export async function listCustomerOrders(db: Reader, customer: CustomerRef): Promise<Order[]> {
  const own = await db.find("orders", { where: { customerId: customer.id } });
  const guest = customer.emailVerified ? (await db.find("orders", { where: { customerId: null } })).filter((o) => o.customer.email.toLowerCase() === customer.email.toLowerCase()) : [];
  return [...own, ...guest].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(toPublicOrder);
}

/** One order by number, for a signed-in customer who owns it (see `listCustomerOrders` for what that means). */
export async function getCustomerOrder(db: Reader, number: string, customer: CustomerRef): Promise<OrderRecord | null> {
  const order = await findByNumber(db, number);
  return order && ownsOrder(order, customer) ? order : null;
}

export const ownsOrder = (o: OrderRecord, customer: CustomerRef) =>
  o.customerId === customer.id || (customer.emailVerified && o.customerId === null && o.customer.email.toLowerCase() === customer.email.toLowerCase());

/* ------------------------------------------------------------------------------------------------ cancelling */

export type CancelResult = { ok: true; order: Order } | { ok: false; error: string };

/**
 * Cancelling from the shopper's side. Allowed until the order is boxed and while no money has been received; the units go
 * back on the shelf and the coupon use is given back, in one transaction.
 */
export async function cancelOrderForShopper(ctx: Ctx, input: { number: string; proof: { customer: CustomerRef } | { token: string } | { contact: string }; ip?: string | null }): Promise<CancelResult> {
  const found = await findByNumber(ctx.db, input.number);
  if (!found) return { ok: false, error: "We could not find that order." };
  const proof = input.proof;
  const allowed =
    "customer" in proof ? ownsOrder(found, proof.customer) : "token" in proof ? verifyOrderViewToken(found.id, proof.token) : orderMatchesContact(found, proof.contact);
  if (!allowed) return { ok: false, error: "We could not find that order." };

  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx): Promise<CancelResult & { record?: OrderRecord }> => {
    const order = await tx.get("orders", found.id);
    if (!order) return { ok: false, error: "We could not find that order." };
    if (order.status === "cancelled") return { ok: true, order: toPublicOrder(order) };
    if (!isCancellable(order)) return { ok: false, error: "This order has already been boxed, so it can no longer be cancelled online. Please contact us and we will help." };
    if (order.paymentStatus === "paid") return { ok: false, error: "This order has already been paid for. Please contact us to cancel it and arrange the refund." };
    const nowIso = now.toISOString();
    if (!order.stockRestored) await restoreStock(tx, order, now, "Customer");
    if (order.couponId) {
      const coupon = await tx.get("coupons", order.couponId);
      if (coupon) await tx.update("coupons", coupon.id, { usedCount: Math.max(0, coupon.usedCount - 1), updatedAt: nowIso });
    }
    const updated = await tx.update("orders", order.id, {
      status: "cancelled",
      updatedAt: nowIso,
      stockRestored: true,
      timeline: [...order.timeline, { status: "cancelled", at: nowIso, note: "Cancelled at the customer's request" }],
    });
    await writeAudit(tx, "customer" in proof ? { kind: "customer", id: proof.customer.id, label: proof.customer.email, ip: input.ip } : { kind: "system", id: null, label: `Guest ${order.customer.email}`, ip: input.ip }, { action: "order.cancel", entity: "order", entityId: order.id, summary: `Order ${order.number} cancelled by the customer` }, now);
    return { ok: true, order: toPublicOrder(updated), record: updated };
  });
  if (result.ok && "record" in result && result.record) {
    try {
      await sendOrderCancelled(ctx, result.order, await loadSettings(ctx.db), "customer");
    } catch (error) {
      console.error("[orders] cancel follow-up failed", error);
    }
  }
  if (!result.ok) return result;
  return { ok: true, order: result.order };
}

export { SYSTEM_ACTOR };
export type { Actor };
