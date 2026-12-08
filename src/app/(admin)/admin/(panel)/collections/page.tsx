import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { OrderArrows } from "@/components/admin/OrderArrows";
import { Badge, Card, Empty, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { can } from "@/server/auth/rbac";
import { moveCollectionAction } from "./actions";

export const metadata: Metadata = { title: "Collections" };
const NOTICES: Record<string, string> = { deleted: "The collection was deleted." };

export default async function CollectionsPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, staff } = await requireStaffPage("products:view");
  const sp = await searchParams;
  const canWrite = can(staff.role, "catalogue:write");
  const [collections, products] = await Promise.all([ctx.db.find("collections"), ctx.db.find("products")]);
  const rows = collections.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  const byId = new Map(products.map((p) => [p.id, p]));
  const notice = NOTICES[one(sp.notice)];

  return (
    <>
      <PageHead
        title="Collections"
        sub="Hand-picked groups of fragrances, with their own page in the shop. They appear in the menus in this order."
        actions={
          canWrite && (
            <Link href="/admin/collections/new" className="adm-btn" data-variant="primary">
              <Plus size={16} aria-hidden="true" /> New collection
            </Link>
          )
        }
      />
      {notice && <Notice tone="ok">{notice}</Notice>}
      <Card flush>
        {rows.length === 0 ? (
          <Empty title="No collections yet">{canWrite ? "Create the first one with the button above." : undefined}</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  {canWrite && <th scope="col" style={{ width: "5rem" }}><span className="sr">Order</span></th>}
                  <th scope="col">Collection</th>
                  <th scope="col" className="num">Fragrances</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c, i) => {
                  const live = c.productIds.filter((id) => byId.get(id)?.status === "active").length;
                  return (
                    <tr key={c.id}>
                      {canWrite && (
                        <td>
                          <OrderArrows action={moveCollectionAction} id={c.id} name={c.name} first={i === 0} last={i === rows.length - 1} />
                        </td>
                      )}
                      <td>
                        {canWrite ? (
                          <Link href={`/admin/collections/${c.id}`} className="cell-main">
                            {c.name}
                          </Link>
                        ) : (
                          <span className="cell-main">{c.name}</span>
                        )}
                        <div className="muted" style={{ fontSize: "0.78rem" }}>
                          /collections/{c.id}
                          {c.tagline ? ` · ${c.tagline}` : ""}
                        </div>
                      </td>
                      <td className="num">
                        {live}
                        {live !== c.productIds.length && <span className="muted"> of {c.productIds.length}</span>}
                      </td>
                      <td>
                        <Badge tone={c.active ? "ok" : "neutral"}>{c.active ? "Shown" : "Hidden"}</Badge>
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {c.active && (
                          <Link href={`/collections/${c.id}`} target="_blank" rel="noopener" className="adm-btn" data-size="sm" data-variant="ghost">
                            View<span className="sr"> {c.name} in the shop (opens in a new tab)</span>
                          </Link>
                        )}{" "}
                        {canWrite && (
                          <Link href={`/admin/collections/${c.id}`} className="adm-btn" data-size="sm">
                            Edit
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
