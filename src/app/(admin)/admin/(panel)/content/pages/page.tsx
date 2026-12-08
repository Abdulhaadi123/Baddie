import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Empty, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Policy pages" };

/** The order the pages are listed in; anything else a seed adds follows alphabetically. */
const ORDER = ["shipping", "returns", "privacy", "terms"];

export default async function PagesAdminPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx } = await requireStaffPage("content:write");
  const sp = await searchParams;
  const pages = (await ctx.db.find("pages")).sort((a, b) => {
    const ai = ORDER.indexOf(a.id);
    const bi = ORDER.indexOf(b.id);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.id.localeCompare(b.id);
  });
  const samples = pages.filter((p) => p.sample);

  return (
    <>
      <PageHead title="Policy pages" sub="The shipping, returns, privacy and terms pages. The text is yours to edit; their addresses stay the same." />
      {one(sp.notice) === "saved" && <Notice tone="ok">Page saved.</Notice>}
      {samples.length > 0 && (
        <Notice tone="warn">
          {samples.length === 1 ? "One page still carries template text" : `${samples.length} pages still carry template text`} ({samples.map((p) => p.title).join(", ")}). Have the wording checked, then untick “template text” on each page.
        </Notice>
      )}
      <Card flush>
        {pages.length === 0 ? (
          <Empty title="No pages">The policy pages are created when the shop is first set up.</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Page</th>
                  <th scope="col">Sections</th>
                  <th scope="col">Last updated</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/admin/content/pages/${p.id}`} className="cell-main">
                        {p.title}
                      </Link>
                      <div className="muted" style={{ fontSize: "0.78rem" }}>/{p.id}</div>
                    </td>
                    <td>{p.sections.length}</td>
                    <td>{p.updatedLabel || <span className="muted">Not set</span>}</td>
                    <td>{p.sample ? <Badge tone="warn">Template text</Badge> : <Badge tone="ok">Reviewed</Badge>}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <Link href={`/${p.id}`} className="adm-btn" data-variant="ghost" data-size="sm" target="_blank" rel="noopener">
                        View
                      </Link>{" "}
                      <Link href={`/admin/content/pages/${p.id}`} className="adm-btn" data-size="sm">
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
