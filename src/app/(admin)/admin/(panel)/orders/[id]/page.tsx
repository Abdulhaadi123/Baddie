import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle, Printer } from "lucide-react";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, KV, Notice, OrderStatusBadge, PageHead, PaymentBadge } from "@/components/admin/ui";
import { can } from "@/server/auth/rbac";
import { requireStaffPage } from "@/server/auth/dal";
import { statusLabel, type Order } from "@/lib/commerce/orders";
import { formatDateTimeLong, formatPKR, plural } from "@/lib/format";
import { paymentMethodLabel } from "@/lib/store-settings";
import { getOrder } from "@/server/services/admin/orders";
import { loadSettings } from "@/server/services/catalog";
import { paymentAction, resendAction } from "../actions";
import { CancelOrderForm, NoteForm, StatusForm, TrackingForm } from "./OrderForms";

export const metadata: Metadata = { title: "Order" };

const addressLines = (a: Order["shipping"]) => [a.fullName, a.line1, a.line2, [a.city, a.province, a.postalCode].filter(Boolean).join(", "), a.phone].filter(Boolean) as string[];

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx, staff } = await requireStaffPage("orders:view");
  const order = await getOrder(ctx.db, id);
  if (!order) notFound();
  const settings = await loadSettings(ctx.db);
  const canUpdate = can(staff.role, "orders:update");
  const canPay = can(staff.role, "orders:payment");
  const canCancel = can(staff.role, "orders:cancel");
  const closed = order.status === "cancelled";
  const customer = order.customerId ? await ctx.db.get("customers", order.customerId) : null;
  const chat = `https://wa.me/${order.customer.phone.replace(/^0/, "92").replace(/\D/g, "")}?text=${encodeURIComponent(`Hello ${order.customer.name.split(" ")[0]}, this is ${settings.name} about your order ${order.number}.`)}`;
  const refundDue = closed && order.paymentStatus === "paid";

  return (
    <>
      <PageHead
        crumb={{ href: "/admin/orders", label: "All orders" }}
        title={
          <span className="row" style={{ gap: "0.6rem" }}>
            {order.number} <OrderStatusBadge status={order.status} /> <PaymentBadge status={order.paymentStatus} />
          </span>
        }
        sub={`Placed ${formatDateTimeLong(order.createdAt)} · ${plural(order.items.reduce((n, i) => n + i.quantity, 0), "item")} · ${formatPKR(order.total)}`}
        actions={
          <>
            <Link href={`/admin/orders/${order.id}/print`} className="adm-btn" target="_blank">
              <Printer size={15} aria-hidden="true" /> Print
            </Link>
            {canUpdate && (
              <ActionButton action={resendAction} fields={{ id: order.id }} title={`Email the confirmation to ${order.customer.email} again`}>
                Resend confirmation
              </ActionButton>
            )}
          </>
        }
      />

      {refundDue && <Notice tone="warn">This order was cancelled after the payment arrived, so a refund is due. Once you have sent the money back, mark the payment as refunded.</Notice>}

      <div className="adm-grid" data-split="main">
        <div className="stack" style={{ ["--gap" as string]: "1rem" }}>
          <Card title="Items" flush>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th scope="col">Fragrance</th>
                    <th scope="col" className="num">Price</th>
                    <th scope="col" className="num">Qty</th>
                    <th scope="col" className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i, n) => (
                    <tr key={`${i.productId}-${i.variantId ?? n}`}>
                      <td>
                        <Link href={`/admin/products/${i.productId}`} className="cell-main">
                          {i.name}
                        </Link>
                        {i.variantLabel && <div className="muted" style={{ fontSize: "0.78rem" }}>{i.variantLabel}</div>}
                      </td>
                      <td className="num">{formatPKR(i.unitPrice)}</td>
                      <td className="num">{i.quantity}</td>
                      <td className="num">{formatPKR(i.unitPrice * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="adm-card-body">
              <KV
                rows={[
                  ["Subtotal", formatPKR(order.subtotal)],
                  ...(order.discount > 0 ? ([[`Discount${order.couponCode ? ` (${order.couponCode})` : ""}`, `− ${formatPKR(order.discount)}`]] as [string, string][]) : []),
                  [`Delivery (${order.delivery.label})`, order.shippingFee ? formatPKR(order.shippingFee) : "Free"],
                  [<strong key="t">Total</strong>, <strong key="v">{formatPKR(order.total)}</strong>],
                ]}
              />
            </div>
          </Card>

          <Card title="History">
            <ol className="adm-timeline">
              {[...order.timeline].reverse().map((e, i) => (
                <li key={`${e.at}-${i}`}>
                  <strong>{statusLabel(e.status)}</strong> <span className="muted">· {formatDateTimeLong(e.at)}{e.by ? ` · ${e.by}` : ""}</span>
                  {e.note && <div className="muted">{e.note}</div>}
                </li>
              ))}
            </ol>
          </Card>

          <Card title="Internal notes" actions={<Badge>Only the team sees these</Badge>}>
            {order.internalNotes.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>No notes yet.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", margin: 0, padding: 0, ["--gap" as string]: "0.7rem" }}>
                {[...order.internalNotes].reverse().map((n) => (
                  <li key={n.id}>
                    <div style={{ whiteSpace: "pre-wrap" }}>{n.text}</div>
                    <div className="muted" style={{ fontSize: "0.78rem" }}>{n.by} · {formatDateTimeLong(n.at)}</div>
                  </li>
                ))}
              </ul>
            )}
            {canUpdate && <NoteForm orderId={order.id} />}
          </Card>
        </div>

        <div className="stack" style={{ ["--gap" as string]: "1rem" }}>
          {canUpdate && !closed && (
            <Card title="Move this order along">
              <StatusForm orderId={order.id} current={order.status} />
            </Card>
          )}

          <Card title="Payment">
            <KV rows={[["How", paymentMethodLabel(settings, order.paymentMethod)], ["Status", <PaymentBadge key="s" status={order.paymentStatus} />], ["Amount", formatPKR(order.total)]]} />
            {canPay && order.paymentStatus !== "refunded" && (
              <div className="row" style={{ marginTop: "0.9rem" }}>
                {(order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting-transfer") && (
                  <ActionButton action={paymentAction} fields={{ id: order.id, status: "paid" }} variant="accent" size="md" confirm={`Mark ${formatPKR(order.total)} as received?`}>
                    Mark as paid
                  </ActionButton>
                )}
                {order.paymentStatus === "paid" && (
                  <ActionButton action={paymentAction} fields={{ id: order.id, status: "refunded" }} variant="danger" size="md" confirm="Mark this payment as refunded?">
                    Mark as refunded
                  </ActionButton>
                )}
              </div>
            )}
            {order.paymentMethod === "bank-transfer" && order.paymentStatus === "awaiting-transfer" && <p className="adm-hint" style={{ marginTop: "0.6rem" }}>Check the transfer reached the account, then mark it paid and confirm the order.</p>}
          </Card>

          {canUpdate && (
            <Card title="Tracking">
              <TrackingForm orderId={order.id} tracking={order.tracking} />
            </Card>
          )}

          <Card title="Customer">
            <KV
              rows={[
                ["Name", order.customer.name],
                ["Email", <a key="e" className="link" href={`mailto:${order.customer.email}`}>{order.customer.email}</a>],
                ["Phone", <a key="p" className="link" href={`tel:${order.customer.phone}`}>{order.customer.phone}</a>],
                ["Account", customer ? <Link key="a" className="link" href={`/admin/customers/${customer.id}`}>{customer.email}</Link> : "Guest checkout"],
              ]}
            />
            <p style={{ margin: "0.8rem 0 0" }}>
              <a className="adm-btn" data-size="sm" href={chat} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={14} aria-hidden="true" /> WhatsApp
              </a>
            </p>
          </Card>

          <Card title="Deliver to">
            <address style={{ fontStyle: "normal" }}>
              {addressLines(order.shipping).map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </address>
            <p className="muted" style={{ margin: "0.6rem 0 0" }}>{order.delivery.label} · {order.delivery.eta}</p>
            {!order.billingSameAsShipping && (
              <>
                <h3 className="adm-label" style={{ margin: "0.9rem 0 0.3rem" }}>Billing address</h3>
                <address style={{ fontStyle: "normal" }}>
                  {addressLines(order.billing).map((l, i) => (
                    <div key={i}>{l}</div>
                  ))}
                </address>
              </>
            )}
            {(order.giftWrap || order.giftNote || order.notes) && (
              <div style={{ marginTop: "0.9rem" }}>
                {order.giftWrap && <p style={{ margin: "0 0 0.3rem" }}><Badge tone="info">Gift wrap</Badge></p>}
                {order.giftNote && <p style={{ margin: "0 0 0.3rem" }}><strong>Gift note:</strong> {order.giftNote}</p>}
                {order.notes && <p style={{ margin: 0 }}><strong>Customer’s note:</strong> {order.notes}</p>}
              </div>
            )}
          </Card>

          {canCancel && !closed && order.status !== "delivered" && (
            <Card title="Cancel this order">
              <p className="muted" style={{ marginTop: 0 }}>The units go back on the shelf and the discount code use is given back.{order.paymentStatus === "paid" ? " The payment was received, so you will need to refund it." : ""}</p>
              <CancelOrderForm orderId={order.id} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
