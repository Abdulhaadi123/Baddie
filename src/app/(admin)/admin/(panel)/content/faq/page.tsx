import type { Metadata } from "next";
import Link from "next/link";
import { OrderArrows } from "@/components/admin/OrderArrows";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import type { FaqRecord } from "@/server/db/schema";
import { deleteFaqAction, faqPublishedAction, moveFaqAction, saveFaqAction } from "./actions";
import { FaqForm } from "./FaqForm";

export const metadata: Metadata = { title: "FAQ" };

export default async function FaqAdminPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("content:write");
  const sp = await searchParams;
  const rows = (await ctx.db.find("faq")).sort((a, b) => a.sortOrder - b.sortOrder);

  // Groups appear on the site in the order their first question appears, so list them the same way.
  const groups = new Map<string, FaqRecord[]>();
  for (const r of rows) groups.set(r.group, [...(groups.get(r.group) ?? []), r]);

  return (
    <>
      <PageHead title="FAQ" sub="Questions and answers for the FAQ page, grouped under headings. Use the arrows to reorder questions within a heading." />
      {one(sp.notice) === "saved" && <Notice tone="ok">Saved.</Notice>}
      <Card title="Add a question">
        <FaqForm action={saveFaqAction} item={null} groups={[...groups.keys()]} />
      </Card>
      {groups.size === 0 ? (
        <Card>
          <Empty title="No questions yet">The FAQ page stays empty until you add some.</Empty>
        </Card>
      ) : (
        [...groups].map(([group, items]) => (
          <Card key={group} title={group} flush>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <caption className="sr">Questions under {group}</caption>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "5rem" }}><span className="sr">Order</span></th>
                    <th scope="col">Question</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="sr">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((f, i) => (
                    <tr key={f.id}>
                      <td>
                        <OrderArrows action={moveFaqAction} id={f.id} name={`“${f.q.slice(0, 40)}”`} first={i === 0} last={i === items.length - 1} />
                      </td>
                      <td style={{ maxWidth: "36rem" }}>
                        <Link href={`/admin/content/faq/${f.id}`} className="cell-main">
                          {f.q}
                        </Link>
                        <div className="muted" style={{ fontSize: "0.78rem" }}>
                          {f.a.length > 120 ? `${f.a.slice(0, 120)}…` : f.a}
                        </div>
                      </td>
                      <td>{f.published ? <Badge tone="ok">Shown</Badge> : <Badge>Hidden</Badge>}</td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <ActionButton action={faqPublishedAction} fields={{ id: f.id, ...(f.published ? {} : { published: "on" }) }} variant="ghost">
                          {f.published ? "Hide" : "Show"}
                        </ActionButton>{" "}
                        <ActionButton action={deleteFaqAction} fields={{ id: f.id }} variant="ghost" confirm="Delete this question?">
                          Delete
                        </ActionButton>{" "}
                        <Link href={`/admin/content/faq/${f.id}`} className="adm-btn" data-size="sm">
                          Edit
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      )}
    </>
  );
}
