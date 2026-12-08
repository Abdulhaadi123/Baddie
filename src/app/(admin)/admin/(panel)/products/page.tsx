import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, Empty, Notice, PageHead, Pager, Seg, withParams, one, pageNumber, type SearchParams, type Tone } from "@/components/admin/ui";
import { LINES } from "@/data/catalog/taxonomy";
import { formatPKR } from "@/lib/format";
import { requireStaffPage } from "@/server/auth/dal";
import { can } from "@/server/auth/rbac";
import { totalStock } from "@/server/catalog/views";
import type { ProductStatus } from "@/server/db/schema";
import { PRODUCT_STATUSES, listProducts } from "@/server/services/admin/catalog";
import { loadSettings } from "@/server/services/catalog";
import { productStatusAction } from "./actions";

export const metadata: Metadata = { title: "Products" };
const PER_PAGE = 25;

const STATUS_TONE: Record<ProductStatus, Tone> = { active: "ok", draft: "warn", archived: "neutral" };
const NOTICES: Record<string, string> = { deleted: "The product was deleted." };

const TABS: { id: ProductStatus | "all"; label: string }[] = [{ id: "all", label: "All" }, ...PRODUCT_STATUSES.map((s) => ({ id: s.id, label: s.label }))];

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, staff } = await requireStaffPage("products:view");
  const sp = await searchParams;
  const status = TABS.find((t) => t.id === one(sp.status))?.id ?? "all";
  const line = LINES.find((l) => l.id === one(sp.line))?.id ?? "all";
  const stock = ["low", "out"].includes(one(sp.stock)) ? (one(sp.stock) as "low" | "out") : "all";
  const q = one(sp.q).trim().slice(0, 80);
  const page = pageNumber(sp.page);
  const settings = await loadSettings(ctx.db);
  const list = await listProducts(ctx.db, { q, status, line, stock, lowStockAt: settings.lowStockThreshold, page, perPage: PER_PAGE });
  const filtered = !!q || line !== "all" || stock !== "all";
  const link = (over: Record<string, string | number | undefined>) => withParams("/admin/products", { status: status === "all" ? undefined : status, line: line === "all" ? undefined : line, stock: stock === "all" ? undefined : stock, q, page, ...over });
  const canWrite = can(staff.role, "products:write");
  const notice = NOTICES[one(sp.notice)];

  return (
    <>
      <PageHead
        title="Products"
        sub="Everything the shop sells. Changes show on the storefront straight away."
        actions={
          canWrite && (
            <Link href="/admin/products/new" className="adm-btn" data-variant="primary">
              <Plus size={16} aria-hidden="true" /> Add product
            </Link>
          )
        }
      />
      {notice && <Notice tone="ok">{notice}</Notice>}
      <Card flush>
        <div style={{ padding: "0.75rem 1.1rem", borderBottom: "1px solid var(--adm-line)" }}>
          <Seg label="Product status" items={TABS.map((t) => ({ label: t.label, href: link({ status: t.id === "all" ? undefined : t.id, page: 1 }), active: t.id === status, count: list.counts[t.id] }))} />
        </div>
        <form method="get" action="/admin/products" className="adm-filters" role="search">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <input type="search" name="q" defaultValue={q} className="adm-input" placeholder="Search name, address, SKU or tagline" aria-label="Search products" />
          <select name="line" defaultValue={line} className="adm-select" aria-label="Line">
            <option value="all">Every line</option>
            {LINES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <select name="stock" defaultValue={stock} className="adm-select" aria-label="Stock">
            <option value="all">Any stock</option>
            <option value="low">Running low</option>
            <option value="out">Sold out</option>
          </select>
          <button type="submit" className="adm-btn">Search</button>
          {filtered && (
            <Link href={withParams("/admin/products", { status: status === "all" ? undefined : status })} className="adm-btn" data-variant="ghost">
              Clear
            </Link>
          )}
        </form>
        {list.rows.length === 0 ? (
          <Empty title={filtered ? "No products match" : "No products here yet"}>{filtered ? "Try a shorter search, or clear the filters." : canWrite ? "Add the first one with the button above." : undefined}</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col"><span className="sr">Picture</span></th>
                  <th scope="col">Product</th>
                  <th scope="col">Line</th>
                  <th scope="col" className="num">Price</th>
                  <th scope="col" className="num">In stock</th>
                  <th scope="col">Status</th>
                  {canWrite && <th scope="col"><span className="sr">Actions</span></th>}
                </tr>
              </thead>
              <tbody>
                {list.rows.map((p) => {
                  const left = totalStock(p);
                  const slots = p.variants.length ? p.variants.map((v) => v.stock ?? 0) : [p.stock];
                  const low = slots.some((n) => n <= settings.lowStockThreshold);
                  return (
                    <tr key={p.id}>
                      <td style={{ width: "3.6rem" }}>
                        {p.image?.src ? (
                          <Image src={p.image.src} alt="" width={42} height={42} sizes="42px" className="adm-thumb" />
                        ) : (
                          <span className="adm-thumb" style={{ display: "block", background: p.tint }} aria-hidden="true" />
                        )}
                      </td>
                      <td>
                        <Link href={`/admin/products/${p.id}`} className="cell-main">
                          {p.name}
                        </Link>
                        <div className="muted" style={{ fontSize: "0.78rem" }}>
                          {p.sku ? `${p.sku} · ` : ""}/product/{p.slug}
                        </div>
                      </td>
                      <td className="muted">{LINES.find((l) => l.id === p.line)?.name ?? p.line}</td>
                      <td className="num">
                        {p.salePrice ? (
                          <>
                            {formatPKR(p.salePrice)}
                            <div className="muted" style={{ fontSize: "0.75rem", textDecoration: "line-through" }}>{formatPKR(p.price)}</div>
                          </>
                        ) : (
                          formatPKR(p.price)
                        )}
                      </td>
                      <td className="num">
                        {left === 0 ? <Badge tone="bad">Sold out</Badge> : low ? <Badge tone="warn">{left} left</Badge> : left}
                      </td>
                      <td>
                        <Badge tone={STATUS_TONE[p.status]}>{PRODUCT_STATUSES.find((s) => s.id === p.status)?.label}</Badge>
                      </td>
                      {canWrite && (
                        <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                          {p.status === "active" ? (
                            <ActionButton action={productStatusAction} fields={{ id: p.id, status: "draft" }} variant="ghost" title={`Hide ${p.name} from the shop`}>
                              Hide
                            </ActionButton>
                          ) : p.status === "draft" ? (
                            <ActionButton action={productStatusAction} fields={{ id: p.id, status: "active" }} variant="ghost" title={`Put ${p.name} on sale`}>
                              Publish
                            </ActionButton>
                          ) : (
                            <ActionButton action={productStatusAction} fields={{ id: p.id, status: "draft" }} variant="ghost" title={`Bring ${p.name} back as a draft`}>
                              Restore
                            </ActionButton>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} perPage={PER_PAGE} total={list.total} href={(n) => link({ page: n })} />
      </Card>
    </>
  );
}
