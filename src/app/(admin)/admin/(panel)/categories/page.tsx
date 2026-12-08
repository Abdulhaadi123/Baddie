import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { OrderArrows } from "@/components/admin/OrderArrows";
import { Badge, Card, Empty, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { can } from "@/server/auth/rbac";
import { moveCategoryAction } from "./actions";

export const metadata: Metadata = { title: "Categories" };
const NOTICES: Record<string, string> = { deleted: "The category was deleted." };

export default async function CategoriesPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, staff } = await requireStaffPage("products:view");
  const sp = await searchParams;
  const canWrite = can(staff.role, "catalogue:write");
  const [categories, products] = await Promise.all([ctx.db.find("categories"), ctx.db.find("products")]);
  const rows = categories.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const names = new Map(products.map((p) => [p.id, p.name]));
  const notice = NOTICES[one(sp.notice)];

  return (
    <>
      <PageHead
        title="Categories"
        sub="The tiles on the home page and in the menus. Each one is a link into the shop with a fragrance whose picture sits on the tile."
        actions={
          canWrite && (
            <Link href="/admin/categories/new" className="adm-btn" data-variant="primary">
              <Plus size={16} aria-hidden="true" /> New category
            </Link>
          )
        }
      />
      {notice && <Notice tone="ok">{notice}</Notice>}
      <Card flush>
        {rows.length === 0 ? (
          <Empty title="No categories yet">{canWrite ? "Create the first one with the button above." : undefined}</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  {canWrite && <th scope="col" style={{ width: "5rem" }}><span className="sr">Order</span></th>}
                  <th scope="col">Category</th>
                  <th scope="col">Links to</th>
                  <th scope="col">Tile picture</th>
                  <th scope="col">Status</th>
                  {canWrite && <th scope="col"><span className="sr">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((c, i) => (
                  <tr key={c.id}>
                    {canWrite && (
                      <td>
                        <OrderArrows action={moveCategoryAction} id={c.id} name={c.name} first={i === 0} last={i === rows.length - 1} />
                      </td>
                    )}
                    <td>
                      {canWrite ? (
                        <Link href={`/admin/categories/${c.id}`} className="cell-main">
                          {c.name}
                        </Link>
                      ) : (
                        <span className="cell-main">{c.name}</span>
                      )}
                      <div className="muted" style={{ fontSize: "0.78rem" }}>{c.blurb}</div>
                    </td>
                    <td className="muted">
                      <code style={{ fontSize: "0.8rem" }}>{c.href}</code>
                    </td>
                    <td className="muted">{names.get(c.cover) ?? <Badge tone="bad">Missing</Badge>}</td>
                    <td>
                      <Badge tone={c.active ? "ok" : "neutral"}>{c.active ? "Shown" : "Hidden"}</Badge>
                    </td>
                    {canWrite && (
                      <td style={{ textAlign: "right" }}>
                        <Link href={`/admin/categories/${c.id}`} className="adm-btn" data-size="sm">
                          Edit
                        </Link>
                      </td>
                    )}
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
