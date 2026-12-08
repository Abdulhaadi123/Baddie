import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Empty, OrderStatusBadge, PageHead, PaymentBadge, Pager, Seg, withParams, one, pageNumber, type SearchParams } from "@/components/admin/ui";
import { ORDER_STATUSES, PAYMENT_STATUSES, paymentLabel, type OrderStatus, type PaymentStatus } from "@/lib/commerce/orders";
import { formatDateTime, formatPKR, plural } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { listOrders } from "@/server/services/admin/orders";
import { paymentMethodLabel } from "@/lib/store-settings";
import { loadSettings } from "@/server/services/catalog";

export const metadata: Metadata = { title: "Orders" };
const PER_PAGE = 25;

const TABS: { id: string; label: string }[] = [
  { id: "open", label: "To do" },
  { id: "all", label: "All" },
  ...ORDER_STATUSES.map((s) => ({ id: s.id, label: s.label })),
  { id: "cancelled", label: "Cancelled" },
];

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("orders:view");
  const sp = await searchParams;
  const status = TABS.some((t) => t.id === one(sp.status)) ? one(sp.status) : "open";
  const payment = PAYMENT_STATUSES.some((p) => p.id === one(sp.payment)) ? (one(sp.payment) as PaymentStatus) : "all";
  const q = one(sp.q).trim().slice(0, 80);
  const page = pageNumber(sp.page);
  const [list, settings] = await Promise.all([listOrders(ctx.db, { status: status as OrderStatus | "open" | "all", payment, q, page, perPage: PER_PAGE }), loadSettings(ctx.db)]);
  const link = (over: Record<string, string | number | undefined>) => withParams("/admin/orders", { status, payment: payment === "all" ? undefined : payment, q, page, ...over });

  return (
    <>
      <PageHead title="Orders" sub="Every order, newest first. Open one to confirm it, add tracking or take payment." />
      <Card flush>
        <div style={{ padding: "0.75rem 1.1rem", borderBottom: "1px solid var(--adm-line)" }}>
          <Seg label="Order status" items={TABS.map((t) => ({ label: t.label, href: link({ status: t.id, page: 1 }), active: t.id === status, count: list.counts[t.id] }))} />
        </div>
        <form method="get" action="/admin/orders" className="adm-filters" role="search">
          <input type="hidden" name="status" value={status} />
          <input type="search" name="q" defaultValue={q} className="adm-input" placeholder="Number, name, email, phone, city…" title="Search by order number, name, email, phone, city or tracking number" aria-label="Search orders by number, name, email, phone, city or tracking number" />
          <select name="payment" defaultValue={payment} className="adm-select" aria-label="Payment status">
            <option value="all">Any payment</option>
            {PAYMENT_STATUSES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button type="submit" className="adm-btn">Search</button>
          {(q || payment !== "all") && (
            <Link href={withParams("/admin/orders", { status })} className="adm-btn" data-variant="ghost">
              Clear
            </Link>
          )}
        </form>
        {list.rows.length === 0 ? (
          <Empty title={q || payment !== "all" ? "No orders match" : status === "open" ? "Nothing to do right now" : "No orders here yet"}>
            {q || payment !== "all" ? "Try a shorter search, or clear the filters." : "New orders show up here the moment a customer places one."}
          </Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Placed</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Items</th>
                  <th scope="col" className="num">Total</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((o) => (
                  <tr key={o.id}>
                    <td className="nw">
                      <Link href={`/admin/orders/${o.id}`} className="cell-main">
                        {o.number}
                      </Link>
                      {o.customerId && <div className="muted" style={{ fontSize: "0.75rem" }}>Has an account</div>}
                    </td>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(o.createdAt)}</td>
                    <td>
                      <div>{o.customer.name}</div>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>{o.shipping.city}</div>
                    </td>
                    <td className="muted">{plural(o.items.reduce((n, i) => n + i.quantity, 0), "item")}</td>
                    <td className="num">{formatPKR(o.total)}</td>
                    <td>
                      <div className="row" style={{ gap: "0.35rem" }}>
                        <PaymentBadge status={o.paymentStatus} />
                      </div>
                      <div className="muted" style={{ fontSize: "0.75rem" }}>{paymentMethodLabel(settings, o.paymentMethod)}</div>
                    </td>
                    <td>
                      <OrderStatusBadge status={o.status} />
                      {o.status === "cancelled" && o.paymentStatus === "paid" && (
                        <div style={{ marginTop: "0.2rem" }}>
                          <Badge tone="bad">Refund due</Badge>
                        </div>
                      )}
                      {o.paymentStatus === "refunded" && <span className="sr">{paymentLabel(o.paymentStatus)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} perPage={PER_PAGE} total={list.total} href={(n) => link({ page: n })} />
      </Card>
    </>
  );
}
