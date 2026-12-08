import "server-only";
import { formatPKR } from "@/lib/format";
import { paymentMethodLabel, type StoreSettings } from "@/lib/store-settings";
import { statusLabel, type Order } from "@/lib/commerce/orders";
import { orderViewToken } from "../auth/tokens";
import type { Ctx } from "../context";

/**
 * The emails an order produces. They are plain text on purpose: they read well everywhere and cannot hide anything.
 * Every send is best effort. The order is already saved, so a failing mail provider never turns into a failed order.
 */

export const orderLink = (ctx: Pick<Ctx, "siteUrl">, order: Pick<Order, "id" | "number">): string =>
  `${ctx.siteUrl}/order-confirmation?order=${encodeURIComponent(order.number)}&t=${orderViewToken(order.id)}`;

const line = (label: string, value: string) => `${label.padEnd(18)}${value}`;

export function orderSummary(order: Order): string {
  const items = order.items.map((i) => `  ${i.quantity} x ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ""}   ${formatPKR(i.unitPrice * i.quantity)}`);
  const addr = [order.shipping.fullName, order.shipping.line1, order.shipping.line2, `${order.shipping.city}, ${order.shipping.province}`, order.shipping.phone].filter(Boolean).map((l) => `  ${l}`);
  return [
    "Items",
    ...items,
    "",
    line("Subtotal", formatPKR(order.subtotal)),
    ...(order.discount > 0 ? [line(`Discount${order.couponCode ? ` (${order.couponCode})` : ""}`, `-${formatPKR(order.discount)}`)] : []),
    line(order.delivery.label, order.shippingFee === 0 ? "Free" : formatPKR(order.shippingFee)),
    line("Total", formatPKR(order.total)),
    "",
    "Delivering to",
    ...addr,
    "",
    `Delivery: ${order.delivery.label}, ${order.delivery.eta}`,
  ].join("\n");
}

async function send(ctx: Ctx, mail: { to: string; subject: string; text: string; kind: string }) {
  try {
    await ctx.mailer.send(mail);
  } catch (error) {
    console.error(`[mail] could not queue "${mail.kind}"`, error);
  }
}

/** The customer's confirmation, plus (unless `shopCopy` is false, as when the shop re-sends it) a heads-up to the shop's own address. */
export async function sendOrderPlaced(ctx: Ctx, order: Order, settings: StoreSettings, opts: { shopCopy?: boolean } = {}): Promise<void> {
  const bank = order.paymentMethod === "bank-transfer";
  const how = bank
    ? [
        "How to pay",
        `  ${paymentMethodLabel(settings, "bank-transfer")}. Please transfer ${formatPKR(order.total)} to:`,
        `  Bank: ${settings.bank.bankName}`,
        `  Account title: ${settings.bank.accountTitle}`,
        `  Account number: ${settings.bank.accountNumber}`,
        `  IBAN: ${settings.bank.iban}`,
        `  Reference: ${order.number}`,
        "  We confirm and box your order once the transfer reaches us.",
      ]
    : ["How to pay", `  ${paymentMethodLabel(settings, "cod")}. Please have ${formatPKR(order.total)} ready when the parcel arrives.`];
  await Promise.all([
    send(ctx, {
      to: order.customer.email,
      kind: "order-confirmation",
      subject: `${settings.name} order ${order.number} is in`,
      text: [`Hi ${order.customer.name.split(/\s+/)[0]},`, "", `Thank you for your order. It is ${order.number}.`, "", orderSummary(order), "", ...how, "", `See your order any time: ${orderLink(ctx, order)}`, "", `Questions? Reply to ${settings.email}.`, `${settings.name}`].join("\n"),
    }),
    ...(opts.shopCopy === false
      ? []
      : [
          send(ctx, {
            to: settings.email,
            kind: "order-new",
            subject: `New order ${order.number}: ${formatPKR(order.total)} (${paymentMethodLabel(settings, order.paymentMethod)})`,
            text: [`${order.customer.name} <${order.customer.email}> placed order ${order.number}.`, "", orderSummary(order), "", `Open it: ${ctx.siteUrl}/admin/orders/${order.id}`].join("\n"),
          }),
        ]),
  ]);
}

export async function sendOrderCancelled(ctx: Ctx, order: Order, settings: StoreSettings, by: "customer" | "shop", reason?: string): Promise<void> {
  await Promise.all([
    send(ctx, {
      to: order.customer.email,
      kind: "order-cancelled",
      subject: `${settings.name} order ${order.number} was cancelled`,
      text: [`Hi ${order.customer.name.split(/\s+/)[0]},`, "", `Your order ${order.number} was cancelled${by === "customer" ? " at your request" : ""}.${reason ? ` ${reason}` : ""}`, "", "Nothing has been charged. If you paid by bank transfer, reply to this email and we will refund you.", "", `${settings.name}`].join("\n"),
    }),
    ...(by === "customer"
      ? [send(ctx, { to: settings.email, kind: "order-cancelled-by-customer", subject: `Order ${order.number} was cancelled by the customer`, text: `${order.customer.name} cancelled ${order.number} (${formatPKR(order.total)}).\n\n${ctx.siteUrl}/admin/orders/${order.id}` })]
      : []),
  ]);
}

/** Sent when the shop moves an order along (confirmed, shipped with tracking, delivered). */
export async function sendOrderStatus(ctx: Ctx, order: Order, settings: StoreSettings): Promise<void> {
  const t = order.tracking;
  await send(ctx, {
    to: order.customer.email,
    kind: "order-status",
    subject: `${settings.name} order ${order.number}: ${statusLabel(order.status)}`,
    text: [
      `Hi ${order.customer.name.split(/\s+/)[0]},`,
      "",
      `Your order ${order.number} is now: ${statusLabel(order.status)}.`,
      ...(t && (order.status === "shipped" || order.status === "out-for-delivery") ? ["", `Courier: ${t.courier}`, `Tracking number: ${t.number}`, ...(t.url ? [`Track it: ${t.url}`] : [])] : []),
      "",
      `See the whole journey: ${orderLink(ctx, order)}`,
      "",
      `${settings.name}`,
    ].join("\n"),
  });
}
