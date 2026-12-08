import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Empty, PageHead, Pager, Seg, withParams, one, pageNumber, type SearchParams } from "@/components/admin/ui";
import { formatDate, formatPKR } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { listCustomers } from "@/server/services/admin/customers";

export const metadata: Metadata = { title: "Customers" };
const PER_PAGE = 25;
const TABS = [
  { id: "all", label: "Everyone" },
  { id: "unverified", label: "Email not verified" },
  { id: "newsletter", label: "On the newsletter" },
  { id: "disabled", label: "Switched off" },
] as const;

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("customers:view");
  const sp = await searchParams;
  const filter = TABS.find((t) => t.id === one(sp.filter))?.id ?? "all";
  const q = one(sp.q).trim().slice(0, 80);
  const page = pageNumber(sp.page);
  const [list, everyone] = await Promise.all([listCustomers(ctx.db, { q, filter, page, perPage: PER_PAGE }), ctx.db.find("customers")]);
  const counts = { all: everyone.length, unverified: everyone.filter((c) => !c.emailVerifiedAt).length, newsletter: everyone.filter((c) => c.newsletter).length, disabled: everyone.filter((c) => c.disabled).length };
  const link = (over: Record<string, string | number | undefined>) => withParams("/admin/customers", { filter: filter === "all" ? undefined : filter, q, page, ...over });

  return (
    <>
      <PageHead title="Customers" sub="People with an account. Guests who checked out without one appear on their orders only." />
      <Card flush>
        <div style={{ padding: "0.75rem 1.1rem", borderBottom: "1px solid var(--adm-line)" }}>
          <Seg label="Customer filter" items={TABS.map((t) => ({ label: t.label, href: link({ filter: t.id === "all" ? undefined : t.id, page: 1 }), active: t.id === filter, count: counts[t.id] }))} />
        </div>
        <form method="get" action="/admin/customers" className="adm-filters" role="search">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <input type="search" name="q" defaultValue={q} className="adm-input" placeholder="Search name, email or phone" aria-label="Search customers" />
          <button type="submit" className="adm-btn">Search</button>
          {q && (
            <Link href={link({ q: undefined, page: 1 })} className="adm-btn" data-variant="ghost">
              Clear
            </Link>
          )}
        </form>
        {list.rows.length === 0 ? (
          <Empty title={q || filter !== "all" ? "No customers match" : "No accounts yet"}>{q || filter !== "all" ? "Try a shorter search, or clear the filters." : "Accounts show up here when shoppers sign up."}</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">Joined</th>
                  <th scope="col" className="num">Orders</th>
                  <th scope="col" className="num">Spent</th>
                  <th scope="col">Last order</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map(({ customer: c, orders, spent, lastOrderAt }) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/admin/customers/${c.id}`} className="cell-main">
                        {c.name || c.email}
                      </Link>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>{c.email}</div>
                    </td>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDate(c.createdAt)}</td>
                    <td className="num">{orders}</td>
                    <td className="num">{spent ? formatPKR(spent) : <span className="muted">–</span>}</td>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{lastOrderAt ? formatDate(lastOrderAt) : "–"}</td>
                    <td>
                      <div className="row" style={{ gap: "0.3rem" }}>
                        {c.disabled ? <Badge tone="bad">Switched off</Badge> : c.emailVerifiedAt ? <Badge tone="ok">Verified</Badge> : <Badge tone="warn">Not verified</Badge>}
                      </div>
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
