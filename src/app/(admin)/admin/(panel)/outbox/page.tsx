import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Empty, Notice, Pager, PageHead, one, pageNumber, withParams, type SearchParams } from "@/components/admin/ui";
import { FormFilters } from "@/components/admin/FormFilters";
import { formatDateTimeLong } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Email outbox" };
const PER_PAGE = 30;

export default async function OutboxPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("outbox:view");
  const sp = await searchParams;
  const q = one(sp.q).trim().toLowerCase().slice(0, 80);
  const kind = one(sp.kind);
  const page = pageNumber(sp.page);
  const all = await ctx.db.find("outbox", { sort: { by: "at", dir: "desc" } });
  const kinds = [...new Set(all.map((m) => m.kind))].sort();
  const rows = all.filter((m) => (!kind || m.kind === kind) && (!q || `${m.to} ${m.subject}`.toLowerCase().includes(q)));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (n: number) => withParams("/admin/outbox", { q: one(sp.q), kind, page: n });

  return (
    <>
      <PageHead title="Email outbox" sub="Every email the shop has written. Until a real email service is connected, nothing here is delivered: open a message to copy a link out of it, or forward it by hand." />
      {ctx.mailer.driver === "outbox" && (
        <Notice tone="warn">
          No email service is connected, so customers are <b>not</b> receiving these. Connect one before launch (see “Email” in the README).
        </Notice>
      )}
      <Card flush>
        <FormFilters action="/admin/outbox">
          <input type="search" name="q" defaultValue={one(sp.q)} placeholder="Search by address or subject" aria-label="Search" className="adm-input" />
          <select name="kind" defaultValue={kind} aria-label="Kind of email" className="adm-select">
            <option value="">All kinds</option>
            {kinds.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
        </FormFilters>
        {shown.length === 0 ? (
          <Empty title="No emails">Emails appear here as customers order, sign up or write to you.</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Sent</th>
                  <th scope="col">To</th>
                  <th scope="col">Subject</th>
                  <th scope="col">Kind</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => (
                  <tr key={m.id}>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTimeLong(m.at)}</td>
                    <td>{m.to}</td>
                    <td>
                      <Link href={`/admin/outbox/${m.id}`} className="cell-main">
                        {m.subject}
                      </Link>
                    </td>
                    <td><Badge>{m.kind}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} perPage={PER_PAGE} total={rows.length} href={href} />
      </Card>
    </>
  );
}
