import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, KV, OrderStatusBadge, PageHead } from "@/components/admin/ui";
import { formatDate, formatDateTimeLong, formatPKR, plural } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { can } from "@/server/auth/rbac";
import { ordersForCustomer } from "@/server/services/admin/orders";
import { customerResetLinkAction, customerVerifyLinkAction, disableCustomerAction, signOutCustomerAction } from "../actions";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, staff } = await requireStaffPage("customers:view");
  const { id } = await params;
  const customer = await ctx.db.get("customers", id);
  if (!customer) notFound();
  const orders = await ordersForCustomer(ctx.db, customer);
  const canManage = can(staff.role, "customers:manage");
  const spent = orders.filter((o) => o.status !== "cancelled").reduce((n, o) => n + o.total, 0);

  return (
    <>
      <PageHead
        title={customer.name || customer.email}
        crumb={{ href: "/admin/customers", label: "Customers" }}
        sub={customer.email}
        actions={customer.disabled ? <Badge tone="bad">Switched off</Badge> : customer.emailVerifiedAt ? <Badge tone="ok">Email verified</Badge> : <Badge tone="warn">Email not verified</Badge>}
      />
      <div className="adm-grid" data-split="main">
        <div className="stack">
          <Card title={`Orders (${orders.length})`} flush>
            {orders.length === 0 ? (
              <Empty title="No orders yet" />
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">Order</th>
                      <th scope="col">Placed</th>
                      <th scope="col">Items</th>
                      <th scope="col" className="num">Total</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="nw">
                          <Link href={`/admin/orders/${o.id}`} className="cell-main">
                            {o.number}
                          </Link>
                        </td>
                        <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDate(o.createdAt)}</td>
                        <td className="muted">{plural(o.items.reduce((n, i) => n + i.quantity, 0), "item")}</td>
                        <td className="num">{formatPKR(o.total)}</td>
                        <td>
                          <OrderStatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="Saved addresses">
            {customer.addresses.length === 0 ? (
              <p className="muted">None saved.</p>
            ) : (
              <ul className="adm-lines">
                {customer.addresses.map((a) => (
                  <li key={a.id}>
                    <b>{a.label || "Address"}</b>
                    {a.isDefault && <> <Badge tone="info">Default</Badge></>}
                    <div className="muted">
                      {a.fullName}, {a.line1}
                      {a.line2 ? `, ${a.line2}` : ""}, {a.city}
                      {a.province ? `, ${a.province}` : ""} {a.postalCode ?? ""} · {a.phone}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="stack">
          <Card title="Account">
            <KV
              rows={[
                ["Phone", customer.phone || "–"],
                ["Joined", formatDateTimeLong(customer.createdAt)],
                ["Last signed in", customer.lastLoginAt ? formatDateTimeLong(customer.lastLoginAt) : "Never"],
                ["Newsletter", customer.newsletter ? "Yes" : "No"],
                ["Wishlist", plural(customer.wishlist.length, "item")],
                ["Spent so far", spent ? formatPKR(spent) : "–"],
              ]}
            />
          </Card>
          {canManage && (
            <Card title="Help this customer">
              <div className="stack" style={{ gap: "0.7rem" }}>
                <p className="muted" style={{ fontSize: "0.82rem" }}>Passwords are never shown or set here. Send them a link and they choose their own.</p>
                <ActionButton action={customerResetLinkAction} fields={{ id: customer.id }} size="md">
                  Email a password reset link
                </ActionButton>
                {!customer.emailVerifiedAt && (
                  <ActionButton action={customerVerifyLinkAction} fields={{ id: customer.id }} size="md">
                    Email a verification link
                  </ActionButton>
                )}
                <ActionButton action={signOutCustomerAction} fields={{ id: customer.id }} size="md" confirm="Sign them out everywhere?">
                  Sign out of every device
                </ActionButton>
                {customer.disabled ? (
                  <ActionButton action={disableCustomerAction} fields={{ id: customer.id }} size="md">
                    Switch the account on
                  </ActionButton>
                ) : (
                  <ActionButton action={disableCustomerAction} fields={{ id: customer.id, disabled: "on" }} variant="danger" size="md" confirm="Switch it off and sign them out?">
                    Switch the account off
                  </ActionButton>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
