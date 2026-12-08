import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Empty, Notice, PageHead, Pager, Seg, withParams, one, pageNumber, type SearchParams, type Tone } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/format";
import type { MessageStatus } from "@/server/db/schema";
import { requireStaffPage } from "@/server/auth/dal";
import { MESSAGE_STATUSES, listMessages } from "@/server/services/admin/inbox";

export const metadata: Metadata = { title: "Messages" };
const PER_PAGE = 25;
const TONE: Record<MessageStatus, Tone> = { new: "warn", read: "neutral", replied: "ok", archived: "neutral" };
const TABS = [{ id: "all", label: "All" }, ...MESSAGE_STATUSES];
const NOTICES: Record<string, string> = { deleted: "The message was deleted." };

export default async function MessagesPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("messages:manage");
  const sp = await searchParams;
  const status = TABS.find((t) => t.id === one(sp.status))?.id ?? "all";
  const q = one(sp.q).trim().slice(0, 80);
  const page = pageNumber(sp.page);
  const list = await listMessages(ctx.db, { status: status as MessageStatus | "all", q, page, perPage: PER_PAGE });
  const link = (over: Record<string, string | number | undefined>) => withParams("/admin/messages", { status: status === "all" ? undefined : status, q, page, ...over });
  const notice = NOTICES[one(sp.notice)];

  return (
    <>
      <PageHead title="Messages" sub="Everything sent through the contact form, newest first." />
      {notice && <Notice tone="ok">{notice}</Notice>}
      <Card flush>
        <div style={{ padding: "0.75rem 1.1rem", borderBottom: "1px solid var(--adm-line)" }}>
          <Seg label="Message status" items={TABS.map((t) => ({ label: t.label, href: link({ status: t.id === "all" ? undefined : t.id, page: 1 }), active: t.id === status, count: list.counts[t.id] ?? 0 }))} />
        </div>
        <form method="get" action="/admin/messages" className="adm-filters" role="search">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <input type="search" name="q" defaultValue={q} className="adm-input" placeholder="Search name, email, order number or words in the message" aria-label="Search messages" />
          <button type="submit" className="adm-btn">Search</button>
          {q && (
            <Link href={link({ q: undefined, page: 1 })} className="adm-btn" data-variant="ghost">
              Clear
            </Link>
          )}
        </form>
        {list.rows.length === 0 ? (
          <Empty title={q || status !== "all" ? "No messages match" : "No messages yet"}>{q || status !== "all" ? "Try a shorter search, or look at All." : "They appear here when someone uses the contact form."}</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">From</th>
                  <th scope="col">About</th>
                  <th scope="col">Message</th>
                  <th scope="col">Received</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Link href={`/admin/messages/${m.id}`} className="cell-main" style={m.status === "new" ? { fontWeight: 750 } : undefined}>
                        {m.name}
                      </Link>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>{m.email}</div>
                    </td>
                    <td className="muted">
                      {m.topic}
                      {m.orderRef && <div style={{ fontSize: "0.78rem" }}>Order {m.orderRef}</div>}
                    </td>
                    <td className="muted" style={{ maxWidth: "26rem" }}>
                      <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{m.message}</span>
                    </td>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(m.at)}</td>
                    <td>
                      <Badge tone={TONE[m.status]}>{MESSAGE_STATUSES.find((s) => s.id === m.status)?.label}</Badge>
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
