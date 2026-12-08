import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, PageHead, Pager, Seg, Stat, withParams, one, pageNumber, type SearchParams } from "@/components/admin/ui";
import { formatDate } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { listSubscribers } from "@/server/services/admin/inbox";
import { addSubscriberAction, removeSubscriberAction } from "./actions";
import { AddSubscriberForm } from "./AddForm";

export const metadata: Metadata = { title: "Newsletter" };
const PER_PAGE = 50;
const TABS = [
  { id: "active", label: "Subscribed" },
  { id: "gone", label: "Unsubscribed" },
  { id: "all", label: "Everyone" },
] as const;

export default async function NewsletterPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("newsletter:manage");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === one(sp.show))?.id ?? "active";
  const q = one(sp.q).trim().slice(0, 80);
  const page = pageNumber(sp.page);
  const list = await listSubscribers(ctx.db, { q, active: tab === "all" ? undefined : tab === "active", page, perPage: PER_PAGE });
  const link = (over: Record<string, string | number | undefined>) => withParams("/admin/newsletter", { show: tab === "active" ? undefined : tab, q, page, ...over });

  return (
    <>
      <PageHead
        title="Newsletter"
        sub="Everyone who signed up through the shop, or whom you added. Download the list for your mailing tool."
        actions={
          <a href="/admin/newsletter/export" className="adm-btn" download>
            <Download size={16} aria-hidden="true" /> Download CSV
          </a>
        }
      />
      <div className="adm-grid" data-cols="3">
        <Stat label="Subscribed" value={list.active} />
        <Stat label="Unsubscribed" value={list.all - list.active} />
        <Stat label="Ever signed up" value={list.all} />
      </div>
      <Card title="Add someone">
        <AddSubscriberForm action={addSubscriberAction} />
      </Card>
      <Card flush>
        <div style={{ padding: "0.75rem 1.1rem", borderBottom: "1px solid var(--adm-line)" }}>
          <Seg label="Who to show" items={TABS.map((t) => ({ label: t.label, href: link({ show: t.id === "active" ? undefined : t.id, page: 1 }), active: t.id === tab }))} />
        </div>
        <form method="get" action="/admin/newsletter" className="adm-filters" role="search">
          {tab !== "active" && <input type="hidden" name="show" value={tab} />}
          <input type="search" name="q" defaultValue={q} className="adm-input" placeholder="Search by email" aria-label="Search the list" />
          <button type="submit" className="adm-btn">Search</button>
          {q && (
            <Link href={link({ q: undefined, page: 1 })} className="adm-btn" data-variant="ghost">
              Clear
            </Link>
          )}
        </form>
        {list.rows.length === 0 ? (
          <Empty title={q ? "No address matches" : "Nobody here yet"}>{q ? "Try a shorter search." : "People who tick the newsletter box or use the sign-up in the footer appear here."}</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">Signed up</th>
                  <th scope="col">Where from</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((s) => (
                  <tr key={s.id}>
                    <td className="cell-main">{s.email}</td>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDate(s.subscribedAt)}</td>
                    <td className="muted">{s.source}</td>
                    <td>{s.unsubscribedAt ? <Badge>Unsubscribed {formatDate(s.unsubscribedAt)}</Badge> : <Badge tone="ok">Subscribed</Badge>}</td>
                    <td style={{ textAlign: "right" }}>
                      <ActionButton action={removeSubscriberAction} fields={{ id: s.id }} variant="ghost" confirm={`Remove ${s.email}?`} title={`Remove ${s.email} from the list`}>
                        Remove
                      </ActionButton>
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
