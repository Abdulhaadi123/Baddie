import "server-only";
import { ORDER_STATUSES, isCancellable, paymentLabel, statusLabel, type FlowStatus, type OrderStatus, type PaymentStatus } from "@/lib/commerce/orders";
import { newId } from "../../auth/tokens";
import type { Ctx } from "../../context";
import type { OrderRecord } from "../../db/schema";
import type { Reader } from "../../db/types";
import { writeAudit, type Actor } from "../audit";
import { loadSettings } from "../catalog";
import { sendOrderCancelled, sendOrderPlaced, sendOrderStatus } from "../order-mail";
import { restoreStock, toPublicOrder } from "../orders";
import type { Result } from "../staff";

/**
 * Orders, from the shop's side: finding them, moving them along, taking payment, adding tracking and notes, cancelling.
 * Every change is written to the audit log in the same transaction, and the customer is emailed only when something they
 * care about changes (and only when the person making the change leaves "tell the customer" on).
 */

const NOT_FOUND = "That order no longer exists.";

/* ------------------------------------------------------------------------------------------------ reading */

export interface OrderQuery {
  /** one status, or "open" for everything not yet delivered or cancelled */
  status?: OrderStatus | "open" | "all";
  payment?: PaymentStatus | "all";
  q?: string;
  page?: number;
  perPage?: number;
}

export interface OrderList {
  rows: OrderRecord[];
  total: number;
  /** how many orders each status filter would show, for the filter tabs */
  counts: Record<string, number>;
}

const haystack = (o: OrderRecord) =>
  [o.number, o.customer.name, o.customer.email, o.customer.phone, o.shipping.phone, o.shipping.city, o.couponCode ?? "", o.tracking?.number ?? ""].join(" ").toLowerCase();

export async function listOrders(db: Reader, query: OrderQuery = {}): Promise<OrderList> {
  const all = await db.find("orders", { sort: { by: "createdAt", dir: "desc" } });
  const counts: Record<string, number> = { all: all.length, open: 0 };
  for (const o of all) {
    counts[o.status] = (counts[o.status] ?? 0) + 1;
    if (o.status !== "delivered" && o.status !== "cancelled") counts.open += 1;
  }
  const q = (query.q ?? "").trim().toLowerCase().replace(/^#/, "");
  const status = query.status ?? "all";
  const filtered = all.filter((o) => {
    if (status === "open" && (o.status === "delivered" || o.status === "cancelled")) return false;
    if (status !== "open" && status !== "all" && o.status !== status) return false;
    if (query.payment && query.payment !== "all" && o.paymentStatus !== query.payment) return false;
    return !q || haystack(o).includes(q);
  });
  const perPage = Math.max(1, query.perPage ?? 25);
  const start = (Math.max(1, query.page ?? 1) - 1) * perPage;
  return { rows: filtered.slice(start, start + perPage), total: filtered.length, counts };
}

export const getOrder = (db: Reader, id: string) => db.get("orders", id);

/** Everything the shop has for one customer: their orders by account, plus guest orders placed with the same email. */
export async function ordersForCustomer(db: Reader, customer: { id: string; email: string }): Promise<OrderRecord[]> {
  const email = customer.email.toLowerCase();
  const all = await db.find("orders", { sort: { by: "createdAt", dir: "desc" } });
  return all.filter((o) => o.customerId === customer.id || o.customer.email.toLowerCase() === email);
}

/* ------------------------------------------------------------------------------------------------ changing */

const FLOW = ORDER_STATUSES.map((s) => s.id) as FlowStatus[];
/** Customers are emailed for these steps; "pending" is covered by the confirmation they get when ordering. */
const NOTIFY_ON: ReadonlySet<OrderStatus> = new Set(["confirmed", "shipped", "out-for-delivery", "delivered"]);

const noteEntry = (actor: Actor, at: Date, text: string) => ({ id: newId("note"), at: at.toISOString(), by: actor.label, text });

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Moves an order to another step of the delivery journey (forward or back, to fix a mistake). Cancelling is its own action. */
export async function setOrderStatus(ctx: Ctx, actor: Actor, id: string, input: { status: OrderStatus; note?: string; notify?: boolean }): Promise<Result<{ order: OrderRecord }>> {
  if (!FLOW.includes(input.status as FlowStatus)) return { ok: false, error: input.status === "cancelled" ? "Use “Cancel order” to cancel, so the stock goes back on the shelf." : "That is not a valid status." };
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx): Promise<Result<{ order: OrderRecord; changed: boolean }>> => {
    const order = await tx.get("orders", id);
    if (!order) return { ok: false, error: NOT_FOUND };
    if (order.status === "cancelled") return { ok: false, error: "This order was cancelled, so it cannot move on." };
    if (order.status === input.status) return { ok: false, error: `The order is already “${statusLabel(order.status)}”.` };
    const nowIso = now.toISOString();
    // cash on delivery is collected when the parcel arrives
    const collected = input.status === "delivered" && order.paymentStatus === "unpaid";
    const note = clean(input.note, 300);
    const updated = await tx.update("orders", id, {
      status: input.status,
      updatedAt: nowIso,
      ...(collected ? { paymentStatus: "paid" as const } : {}),
      timeline: [...order.timeline, { status: input.status, at: nowIso, ...(note ? { note } : {}), by: actor.label }],
      ...(collected ? { internalNotes: [...order.internalNotes, noteEntry(actor, now, "Cash collected on delivery: payment marked as paid.")] } : {}),
    });
    await writeAudit(tx, actor, { action: "order.status", entity: "order", entityId: id, summary: `${order.number}: ${statusLabel(order.status)} → ${statusLabel(input.status)}`, meta: { from: order.status, to: input.status } }, now);
    return { ok: true, order: updated, changed: true };
  });
  if (!result.ok) return result;
  if (input.notify !== false && NOTIFY_ON.has(input.status)) {
    try {
      await sendOrderStatus(ctx, toPublicOrder(result.order), await loadSettings(ctx.db));
    } catch (error) {
      console.error("[orders] status email failed", error);
    }
  }
  return { ok: true, order: result.order };
}

/** Records money in or out. Bank-transfer orders go awaiting → paid; cash on delivery goes unpaid → paid; a paid order can be refunded. */
export async function setPaymentStatus(ctx: Ctx, actor: Actor, id: string, status: PaymentStatus, note?: string): Promise<Result<{ order: OrderRecord }>> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ order: OrderRecord }>> => {
    const order = await tx.get("orders", id);
    if (!order) return { ok: false, error: NOT_FOUND };
    if (order.paymentStatus === status) return { ok: false, error: `Payment is already marked “${paymentLabel(status)}”.` };
    if (status === "unpaid" && order.paymentMethod !== "cod") return { ok: false, error: "A bank-transfer order is either awaiting the transfer, paid or refunded." };
    if (status === "awaiting-transfer" && order.paymentMethod !== "bank-transfer") return { ok: false, error: "A cash-on-delivery order has no transfer to wait for." };
    if (status === "refunded" && order.paymentStatus !== "paid") return { ok: false, error: "Only a payment that was received can be refunded." };
    if (order.paymentStatus === "refunded") return { ok: false, error: "A refunded order cannot be changed. Place a new order instead." };
    const text = clean(note, 200);
    const updated = await tx.update("orders", id, {
      paymentStatus: status,
      updatedAt: now.toISOString(),
      internalNotes: [...order.internalNotes, noteEntry(actor, now, `Payment: ${paymentLabel(order.paymentStatus)} → ${paymentLabel(status)}${text ? `. ${text}` : ""}`)],
    });
    await writeAudit(tx, actor, { action: "order.payment", entity: "order", entityId: id, summary: `${order.number}: payment ${paymentLabel(order.paymentStatus)} → ${paymentLabel(status)}`, meta: { from: order.paymentStatus, to: status } }, now);
    return { ok: true, order: updated };
  });
}

export interface TrackingInput {
  courier: string;
  number: string;
  url: string;
}

/** Courier and consignment number shown to the customer on their tracking page. Empty fields remove the tracking. */
export async function setTracking(ctx: Ctx, actor: Actor, id: string, input: TrackingInput): Promise<Result<{ order: OrderRecord }>> {
  const courier = clean(input.courier, 60);
  const number = clean(input.number, 80);
  const url = clean(input.url, 300);
  if (url && !/^https?:\/\/[^\s]+$/i.test(url)) return { ok: false, error: "The tracking link must start with http:// or https://", field: "url" };
  if ((courier || url) && !number) return { ok: false, error: "Enter the courier’s tracking number as well.", field: "number" };
  if (number && !courier) return { ok: false, error: "Enter the courier’s name as well.", field: "courier" };
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ order: OrderRecord }>> => {
    const order = await tx.get("orders", id);
    if (!order) return { ok: false, error: NOT_FOUND };
    const updated = await tx.update("orders", id, { tracking: number ? { courier, number, url } : undefined, updatedAt: now.toISOString() });
    await writeAudit(tx, actor, { action: "order.tracking", entity: "order", entityId: id, summary: number ? `${order.number}: tracking ${courier} ${number}` : `${order.number}: tracking removed` }, now);
    return { ok: true, order: updated };
  });
}

export async function addInternalNote(ctx: Ctx, actor: Actor, id: string, text: string): Promise<Result<{ order: OrderRecord }>> {
  const body = String(text ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 1000);
  if (!body) return { ok: false, error: "Write a note first.", field: "note" };
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ order: OrderRecord }>> => {
    const order = await tx.get("orders", id);
    if (!order) return { ok: false, error: NOT_FOUND };
    const updated = await tx.update("orders", id, { internalNotes: [...order.internalNotes, noteEntry(actor, now, body)], updatedAt: now.toISOString() });
    await writeAudit(tx, actor, { action: "order.note", entity: "order", entityId: id, summary: `${order.number}: note added` }, now);
    return { ok: true, order: updated };
  });
}

/**
 * Cancels an order on the shop's side (a customer who cannot be reached, stock that turned out to be damaged, a
 * duplicate). The units go back on the shelf and the coupon use is given back. If money was already received the order
 * stays "Paid" until someone marks the refund, and the screen says a refund is due.
 */
export async function cancelOrderByShop(ctx: Ctx, actor: Actor, id: string, input: { reason?: string; notify?: boolean } = {}): Promise<Result<{ order: OrderRecord }>> {
  const now = ctx.now();
  const reason = clean(input.reason, 300);
  const result = await ctx.db.transaction(async (tx): Promise<Result<{ order: OrderRecord }>> => {
    const order = await tx.get("orders", id);
    if (!order) return { ok: false, error: NOT_FOUND };
    if (order.status === "cancelled") return { ok: false, error: "This order is already cancelled." };
    if (order.status === "delivered") return { ok: false, error: "A delivered order cannot be cancelled. Record a return or refund instead." };
    const nowIso = now.toISOString();
    if (!order.stockRestored) await restoreStock(tx, order, now, actor.label);
    if (order.couponId) {
      const coupon = await tx.get("coupons", order.couponId);
      if (coupon) await tx.update("coupons", coupon.id, { usedCount: Math.max(0, coupon.usedCount - 1), updatedAt: nowIso });
    }
    const refundDue = order.paymentStatus === "paid";
    const updated = await tx.update("orders", id, {
      status: "cancelled",
      stockRestored: true,
      updatedAt: nowIso,
      timeline: [...order.timeline, { status: "cancelled", at: nowIso, note: reason ? `Cancelled by the shop: ${reason}` : "Cancelled by the shop", by: actor.label }],
      ...(refundDue ? { internalNotes: [...order.internalNotes, noteEntry(actor, now, "Cancelled after payment was received: a refund is due.")] } : {}),
    });
    await writeAudit(tx, actor, { action: "order.cancel", entity: "order", entityId: id, summary: `${order.number} cancelled by the shop${reason ? `: ${reason}` : ""}`, meta: { refundDue } }, now);
    return { ok: true, order: updated };
  });
  if (result.ok && input.notify !== false) {
    try {
      await sendOrderCancelled(ctx, toPublicOrder(result.order), await loadSettings(ctx.db), "shop", reason || undefined);
    } catch (error) {
      console.error("[orders] cancel email failed", error);
    }
  }
  return result;
}

/** Sends the "your order is in" email again (the customer says it never arrived, or the address was fixed). */
export async function resendOrderEmail(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const order = await ctx.db.get("orders", id);
  if (!order) return { ok: false, error: NOT_FOUND };
  await sendOrderPlaced(ctx, toPublicOrder(order), await loadSettings(ctx.db), { shopCopy: false });
  await writeAudit(ctx.db, actor, { action: "order.email", entity: "order", entityId: id, summary: `${order.number}: confirmation email sent again to ${order.customer.email}` }, ctx.now());
  return { ok: true };
}

export { isCancellable };
