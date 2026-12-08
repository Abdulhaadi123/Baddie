import type { Metadata } from "next";
import Link from "next/link";
import { OrderArrows } from "@/components/admin/OrderArrows";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { deleteTestimonialAction, moveTestimonialAction, saveTestimonialAction, testimonialPublishedAction } from "./actions";
import { TestimonialForm } from "./TestimonialForm";

export const metadata: Metadata = { title: "Testimonials" };

export default async function TestimonialsPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("content:write");
  const sp = await searchParams;
  const rows = (await ctx.db.find("testimonials")).sort((a, b) => a.sortOrder - b.sortOrder);
  const samples = rows.filter((r) => r.isSample && r.published).length;

  return (
    <>
      <PageHead title="Testimonials" sub="The customer lines on the home page, in this order. Lines marked as samples are labelled that way on the site until you replace them with real ones." />
      {one(sp.notice) === "saved" && <Notice tone="ok">Saved.</Notice>}
      {samples > 0 && <Notice tone="warn">{samples === 1 ? "One line shown on the site is a sample." : `${samples} lines shown on the site are samples.`} Replace them with real, permissioned customer quotes before launch.</Notice>}
      <Card title="Add a customer line">
        <TestimonialForm action={saveTestimonialAction} item={null} />
      </Card>
      <Card flush>
        {rows.length === 0 ? (
          <Empty title="No lines yet">The home page hides this section until there is at least one published line.</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "5rem" }}><span className="sr">Order</span></th>
                  <th scope="col">Line</th>
                  <th scope="col">Kind</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t, i) => (
                  <tr key={t.id}>
                    <td>
                      <OrderArrows action={moveTestimonialAction} id={t.id} name={`the line from ${t.name}`} first={i === 0} last={i === rows.length - 1} />
                    </td>
                    <td style={{ maxWidth: "34rem" }}>
                      <Link href={`/admin/content/testimonials/${t.id}`} className="cell-main">
                        “{t.quote.length > 110 ? `${t.quote.slice(0, 110)}…` : t.quote}”
                      </Link>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>
                        {t.name}
                        {t.city ? `, ${t.city}` : ""}
                        {t.scent ? ` · ${t.scent}` : ""}
                      </div>
                    </td>
                    <td>{t.isSample ? <Badge tone="warn">Sample</Badge> : <Badge tone="ok">Real customer</Badge>}</td>
                    <td>{t.published ? <Badge tone="ok">Shown</Badge> : <Badge>Hidden</Badge>}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <ActionButton action={testimonialPublishedAction} fields={{ id: t.id, ...(t.published ? {} : { published: "on" }) }} variant="ghost">
                        {t.published ? "Hide" : "Show"}
                      </ActionButton>{" "}
                      <ActionButton action={deleteTestimonialAction} fields={{ id: t.id }} variant="ghost" confirm={`Delete the line from ${t.name}?`}>
                        Delete
                      </ActionButton>{" "}
                      <Link href={`/admin/content/testimonials/${t.id}`} className="adm-btn" data-size="sm">
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
