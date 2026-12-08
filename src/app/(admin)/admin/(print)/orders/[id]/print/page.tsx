import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/dal";
import { formatDateTimeLong, formatPKR } from "@/lib/format";
import { paymentLabel } from "@/lib/commerce/orders";
import { paymentMethodLabel } from "@/lib/store-settings";
import { getOrder } from "@/server/services/admin/orders";
import { loadSettings } from "@/server/services/catalog";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Packing slip" };

/** A packing slip and receipt on one page: what to put in the box, where it goes and what the customer owes or paid. */
export default async function PrintOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx } = await requireStaffPage("orders:view");
  const order = await getOrder(ctx.db, id);
  if (!order) notFound();
  const s = await loadSettings(ctx.db);
  const cod = order.paymentMethod === "cod" && order.paymentStatus !== "paid";
  const a = order.shipping;
  return (
    <article className="adm-slip">
      <div className="adm-noprint" style={{ textAlign: "right", marginBottom: "1rem" }}>
        <PrintButton />
      </div>
      <header style={{ display: "flex", justifyContent: "space-between", gap: "1rem", borderBottom: "2px solid #111", paddingBottom: "0.8rem" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.6rem", letterSpacing: "0.12em" }}>{s.name}</h1>
          <div>{s.email}{s.phone ? ` · ${s.phone}` : ""}</div>
          {s.address && <div>{s.address}</div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: "1.2rem", fontWeight: 700 }}>{order.number}</div>
          <div>{formatDateTimeLong(order.createdAt)}</div>
        </div>
      </header>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem", margin: "1.2rem 0" }}>
        <div>
          <h2 style={{ fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 0.3rem" }}>Deliver to</h2>
          <div style={{ fontWeight: 650 }}>{a.fullName}</div>
          <div>{a.line1}</div>
          {a.line2 && <div>{a.line2}</div>}
          <div>{[a.city, a.province, a.postalCode].filter(Boolean).join(", ")}</div>
          <div>{a.phone}</div>
        </div>
        <div>
          <h2 style={{ fontSize: "0.8rem", textTransform: "uppercase", letterSpacing: "0.1em", margin: "0 0 0.3rem" }}>Order</h2>
          <div>{order.delivery.label}</div>
          <div>Payment: {paymentMethodLabel(s, order.paymentMethod)} ({paymentLabel(order.paymentStatus)})</div>
          {order.tracking && <div>{order.tracking.courier}: {order.tracking.number}</div>}
          {order.giftWrap && <div><strong>Gift wrap</strong></div>}
        </div>
      </section>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            {["Fragrance", "Size", "Qty", "Price", "Total"].map((h, i) => (
              <th key={h} style={{ textAlign: i > 1 ? "right" : "left", borderBottom: "1px solid #111", padding: "0.4rem 0.3rem", fontSize: "0.8rem" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {order.items.map((i, n) => (
            <tr key={n}>
              <td style={{ padding: "0.45rem 0.3rem", borderBottom: "1px solid #ddd" }}>{i.name}</td>
              <td style={{ padding: "0.45rem 0.3rem", borderBottom: "1px solid #ddd" }}>{i.variantLabel ?? ""}</td>
              <td style={{ padding: "0.45rem 0.3rem", borderBottom: "1px solid #ddd", textAlign: "right" }}>{i.quantity}</td>
              <td style={{ padding: "0.45rem 0.3rem", borderBottom: "1px solid #ddd", textAlign: "right" }}>{formatPKR(i.unitPrice)}</td>
              <td style={{ padding: "0.45rem 0.3rem", borderBottom: "1px solid #ddd", textAlign: "right" }}>{formatPKR(i.unitPrice * i.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl style={{ marginLeft: "auto", width: "16rem", display: "grid", gridTemplateColumns: "1fr auto", gap: "0.2rem 1rem", marginTop: "0.8rem" }}>
        <dt>Subtotal</dt><dd style={{ margin: 0, textAlign: "right" }}>{formatPKR(order.subtotal)}</dd>
        {order.discount > 0 && (<><dt>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</dt><dd style={{ margin: 0, textAlign: "right" }}>− {formatPKR(order.discount)}</dd></>)}
        <dt>Delivery</dt><dd style={{ margin: 0, textAlign: "right" }}>{order.shippingFee ? formatPKR(order.shippingFee) : "Free"}</dd>
        <dt style={{ fontWeight: 700 }}>Total</dt><dd style={{ margin: 0, textAlign: "right", fontWeight: 700 }}>{formatPKR(order.total)}</dd>
      </dl>

      {cod && <p style={{ marginTop: "1rem", padding: "0.6rem 0.8rem", border: "2px solid #111", fontWeight: 700 }}>Collect {formatPKR(order.total)} in cash on delivery.</p>}
      {order.giftNote && <p style={{ marginTop: "1rem" }}><strong>Gift note:</strong> {order.giftNote}</p>}
      {order.notes && <p><strong>Customer’s note:</strong> {order.notes}</p>}
      <p style={{ marginTop: "1.5rem", fontSize: "0.85rem" }}>Thank you for choosing {s.name}. Questions about this order? Write to {s.email} with {order.number}.</p>
    </article>
  );
}
