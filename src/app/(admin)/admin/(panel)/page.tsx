import type { Metadata } from "next";
import Link from "next/link";
import { Check, Circle, ExternalLink } from "lucide-react";
import { Badge, Card, Empty, OrderStatusBadge, PageHead, PaymentBadge, Stat } from "@/components/admin/ui";
import { formatDateTime, formatPKR, plural } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { can } from "@/server/auth/rbac";
import { loadDashboard } from "@/server/services/admin/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { staff, ctx } = await requireStaffPage("dashboard:view");
  const data = await loadDashboard(ctx.db, ctx.now());
  const seeOrders = can(staff.role, "orders:view");
  const seeStock = can(staff.role, "products:view");
  const setupLeft = data.setup.filter((s) => !s.done);
  const showSetup = can(staff.role, "settings:write") && setupLeft.length > 0;
  const peak = Math.max(1, ...data.daily.map((d) => d.revenue));
  const best = data.daily.reduce((a, b) => (b.revenue > a.revenue ? b : a), data.daily[0]);

  return (
    <>
      <PageHead
        title={`Welcome, ${staff.name.split(" ")[0]}`}
        sub="Here is how the shop is doing."
        actions={
          <Link href="/" target="_blank" rel="noopener" className="adm-btn" data-variant="ghost">
            <ExternalLink size={15} aria-hidden="true" /> View the shop
          </Link>
        }
      />

      {showSetup && (
        <Card title={`Before you open the doors (${data.setup.length - setupLeft.length} of ${data.setup.length} done)`}>
          <ul className="adm-checklist">
            {data.setup.map((item) => (
              <li key={item.id}>
                {item.done ? <Check size={16} aria-label="Done" style={{ color: "var(--adm-ok)" }} /> : <Circle size={16} aria-label="To do" style={{ color: "var(--adm-muted)" }} />}
                {item.done ? (
                  <span className="muted" style={{ textDecoration: "line-through" }}>{item.label}</span>
                ) : (
                  <Link href={item.href} className="link">
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="adm-grid" data-cols="4">
        <Stat label="Sales today" value={formatPKR(data.today.revenue)} note={plural(data.today.orders, "order")} />
        <Stat label="Last 7 days" value={formatPKR(data.week.revenue)} note={plural(data.week.orders, "order")} />
        <Stat label="Last 30 days" value={formatPKR(data.month.revenue)} note={plural(data.month.orders, "order")} />
        {seeOrders ? (
          <Stat
            label="To process"
            value={data.toProcess}
            href="/admin/orders?status=open"
            tone={data.toProcess > 0 ? "bad" : undefined}
            note={data.awaitingTransfer ? `${plural(data.awaitingTransfer, "order")} waiting for a bank transfer` : "New and confirmed orders"}
          />
        ) : (
          <Stat label="Customers" value={data.customers.total} note={`${data.customers.joinedThisMonth} joined this month`} />
        )}
      </div>

      <div className="adm-grid" data-split="main">
        <div className="stack">
          <Card title="Sales, last 14 days" actions={<span className="muted">Best day: {best.revenue ? `${best.label} · ${formatPKR(best.revenue)}` : "none yet"}</span>}>
            <div className="adm-bars" role="img" aria-label={`Daily sales for the last 14 days. Best day ${best.revenue ? `${best.label}, ${formatPKR(best.revenue)}` : "none yet"}.`}>
              {data.daily.map((d) => (
                <div key={d.day} title={`${d.label}: ${formatPKR(d.revenue)} from ${plural(d.orders, "order")}`}>
                  <i style={{ height: `${Math.max(d.revenue ? 4 : 0, (d.revenue / peak) * 100)}%` }} />
                  <span aria-hidden="true">{d.label.split(" ")[0]}</span>
                </div>
              ))}
            </div>
          </Card>

          {seeOrders && (
            <Card title="Latest orders" actions={<Link href="/admin/orders" className="link">View all</Link>} flush>
              {data.recent.length === 0 ? (
                <Empty title="No orders yet">They will show up here the moment someone checks out.</Empty>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th scope="col">Order</th>
                        <th scope="col">Customer</th>
                        <th scope="col" className="num">Total</th>
                        <th scope="col">Status</th>
                        <th scope="col">Payment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recent.map((o) => (
                        <tr key={o.id}>
                          <td className="nw">
                            <Link href={`/admin/orders/${o.id}`} className="cell-main">
                              {o.number}
                            </Link>
                            <div className="muted" style={{ fontSize: "0.76rem" }}>{formatDateTime(o.createdAt)}</div>
                          </td>
                          <td>{o.customer.name}</td>
                          <td className="num">{formatPKR(o.total)}</td>
                          <td><OrderStatusBadge status={o.status} /></td>
                          <td><PaymentBadge status={o.paymentStatus} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>

        <div className="stack">
          {seeStock && (
            <Card title="Running low" actions={<Link href="/admin/inventory" className="link">Inventory</Link>} flush>
              {data.lowStock.length === 0 ? (
                <Empty title="Stock looks healthy">Nothing is at or below the low-stock level.</Empty>
              ) : (
                <ul className="adm-lines">
                  {data.lowStock.map((l) => (
                    <li key={`${l.productId}-${l.size}`} style={{ justifyContent: "space-between" }}>
                      <Link href={`/admin/products/${l.productId}`} className="link">
                        {l.name}
                        {l.size ? ` · ${l.size}` : ""}
                      </Link>
                      <Badge tone={l.stock <= 0 ? "bad" : "warn"}>{l.stock <= 0 ? "Sold out" : `${l.stock} left`}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card title="Top sellers, last 30 days" flush>
            {data.top.length === 0 ? (
              <Empty title="No sales yet" />
            ) : (
              <ul className="adm-lines">
                {data.top.map((t) => (
                  <li key={t.productId} style={{ justifyContent: "space-between" }}>
                    <span>{t.name}</span>
                    <span className="muted">
                      {plural(t.units, "unit")} · {formatPKR(t.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="adm-grid" data-cols="2">
            {can(staff.role, "messages:manage") && <Stat label="New messages" value={data.newMessages} href="/admin/messages" tone={data.newMessages > 0 ? "bad" : undefined} />}
            {can(staff.role, "newsletter:manage") && <Stat label="Subscribers" value={data.subscribers} href="/admin/newsletter" />}
            {can(staff.role, "customers:view") && <Stat label="Customers" value={data.customers.total} href="/admin/customers" note={`${data.customers.joinedThisMonth} new this month`} />}
            {seeStock && <Stat label="Sold-out sizes" value={data.outOfStock} href="/admin/inventory" tone={data.outOfStock > 0 ? "bad" : undefined} />}
          </div>
        </div>
      </div>
    </>
  );
}
