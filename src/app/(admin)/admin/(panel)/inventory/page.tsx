import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, Empty, KV, Notice, PageHead, Pager, Seg, withParams, one, pageNumber, type SearchParams } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/format";
import { MOVEMENT_LABELS } from "@/lib/product-meta";
import { requireStaffPage } from "@/server/auth/dal";
import { can } from "@/server/auth/rbac";
import { listInventory, listStockMovements } from "@/server/services/admin/catalog";
import { loadSettings } from "@/server/services/catalog";
import { adjustStockAction } from "./actions";
import { StockForm } from "./StockForm";

export const metadata: Metadata = { title: "Inventory" };
const PER_PAGE = 40;
const HISTORY = 25;

const TABS = [
  { id: "all", label: "Everything" },
  { id: "low", label: "Running low" },
  { id: "out", label: "Sold out" },
] as const;

export default async function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  const { ctx, staff } = await requireStaffPage("products:view");
  const sp = await searchParams;
  const productId = one(sp.product);
  return productId ? <ProductStock productId={productId} page={pageNumber(sp.page)} canAdjust={can(staff.role, "inventory:adjust")} /> : <Overview sp={sp} canAdjust={can(staff.role, "inventory:adjust")} ctx={ctx} />;
}

async function Overview({ sp, ctx, canAdjust }: { sp: Awaited<SearchParams>; ctx: Awaited<ReturnType<typeof requireStaffPage>>["ctx"]; canAdjust: boolean }) {
  const filter = TABS.find((t) => t.id === one(sp.filter))?.id ?? "all";
  const q = one(sp.q).trim().slice(0, 80);
  const page = pageNumber(sp.page);
  const settings = await loadSettings(ctx.db);
  const [inv, recent, products] = await Promise.all([listInventory(ctx.db, { q, filter, lowStockAt: settings.lowStockThreshold, page, perPage: PER_PAGE }), listStockMovements(ctx.db, { limit: 10 }), ctx.db.find("products")]);
  const names = new Map(products.map((p) => [p.id, p.name]));
  const link = (over: Record<string, string | number | undefined>) => withParams("/admin/inventory", { filter: filter === "all" ? undefined : filter, q, page, ...over });

  return (
    <>
      <PageHead title="Inventory" sub={`What is on the shelf, size by size. A size is flagged when ${settings.lowStockThreshold} or fewer are left.`} />
      <Card flush>
        <div style={{ padding: "0.75rem 1.1rem", borderBottom: "1px solid var(--adm-line)" }}>
          <Seg label="Stock level" items={TABS.map((t) => ({ label: t.label, href: link({ filter: t.id === "all" ? undefined : t.id, page: 1 }), active: t.id === filter, count: inv.counts[t.id] }))} />
        </div>
        <form method="get" action="/admin/inventory" className="adm-filters" role="search">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <input type="search" name="q" defaultValue={q} className="adm-input" placeholder="Search name or SKU" aria-label="Search inventory" />
          <button type="submit" className="adm-btn">Search</button>
          {q && (
            <Link href={link({ q: undefined, page: 1 })} className="adm-btn" data-variant="ghost">
              Clear
            </Link>
          )}
        </form>
        {inv.rows.length === 0 ? (
          <Empty title={q ? "Nothing matches" : filter === "out" ? "Nothing is sold out" : filter === "low" ? "Nothing is running low" : "No products yet"}>{q ? "Try a shorter search." : undefined}</Empty>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Size</th>
                  <th scope="col" className="num">In stock</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {inv.rows.map((r) => (
                  <tr key={`${r.productId}-${r.variantId ?? "set"}`}>
                    <td>
                      <Link href={`/admin/inventory?product=${r.productId}`} className="cell-main">
                        {r.name}
                      </Link>
                      {r.sku && <div className="muted" style={{ fontSize: "0.78rem" }}>{r.sku}</div>}
                    </td>
                    <td className="muted">{r.size}</td>
                    <td className="num">{r.stock <= 0 ? <Badge tone="bad">Sold out</Badge> : r.stock <= settings.lowStockThreshold ? <Badge tone="warn">{r.stock} left</Badge> : r.stock}</td>
                    <td>
                      <Badge tone={r.status === "active" ? "ok" : r.status === "draft" ? "warn" : "neutral"}>{r.status === "active" ? "On sale" : r.status === "draft" ? "Draft" : "Archived"}</Badge>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link href={`/admin/inventory?product=${r.productId}`} className="adm-btn" data-size="sm">
                        {canAdjust ? "Adjust" : "History"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} perPage={PER_PAGE} total={inv.total} href={(n) => link({ page: n })} />
      </Card>

      <Card title="Latest changes" flush>
        {recent.rows.length === 0 ? (
          <Empty title="No stock has moved yet" />
        ) : (
          <MovementTable rows={recent.rows} names={names} showProduct />
        )}
      </Card>
    </>
  );
}

async function ProductStock({ productId, page, canAdjust }: { productId: string; page: number; canAdjust: boolean }) {
  const { ctx, staff } = await requireStaffPage("products:view");
  const product = await ctx.db.get("products", productId);
  if (!product) notFound();
  const settings = await loadSettings(ctx.db);
  const history = await listStockMovements(ctx.db, { productId, limit: HISTORY, offset: (page - 1) * HISTORY });
  const slots = product.variants.length
    ? [...product.variants].sort((a, b) => a.ml - b.ml).map((v) => ({ id: v.id as string | null, label: `${v.label}${v.format ? ` · ${v.format}` : ""}`, stock: v.stock ?? 0 }))
    : [{ id: null as string | null, label: "The whole set", stock: product.stock }];

  return (
    <>
      <PageHead
        title={product.name}
        crumb={{ href: "/admin/inventory", label: "Inventory" }}
        sub={`${product.sku ? `${product.sku} · ` : ""}${product.status === "active" ? "On sale" : product.status === "draft" ? "Draft" : "Archived"}`}
        actions={
          can(staff.role, "products:write") && (
            <Link href={`/admin/products/${product.id}`} className="adm-btn">
              Edit product
            </Link>
          )
        }
      />
      {!canAdjust && <Notice>Your role can look at stock but not change it.</Notice>}
      {slots.map((s) => (
        <Card key={s.id ?? "set"} title={s.label} actions={s.stock <= 0 ? <Badge tone="bad">Sold out</Badge> : s.stock <= settings.lowStockThreshold ? <Badge tone="warn">Running low</Badge> : undefined}>
          <KV rows={[["In stock now", <b key="n" style={{ fontSize: "1.2rem" }}>{s.stock}</b>]]} />
          {canAdjust && (
            <div style={{ marginTop: "1rem" }}>
              <StockForm action={adjustStockAction} productId={product.id} variantId={s.id} />
            </div>
          )}
        </Card>
      ))}
      <Card title="History" flush>
        {history.rows.length === 0 ? <Empty title="No changes recorded yet" /> : <MovementTable rows={history.rows} names={new Map([[product.id, product.name]])} sizes={new Map(product.variants.map((v) => [v.id, v.label]))} />}
        <Pager page={page} perPage={HISTORY} total={history.total} href={(n) => withParams("/admin/inventory", { product: product.id, page: n })} />
      </Card>
    </>
  );
}

function MovementTable({ rows, names, sizes, showProduct }: { rows: Awaited<ReturnType<typeof listStockMovements>>["rows"]; names: Map<string, string>; sizes?: Map<string, string>; showProduct?: boolean }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            {showProduct && <th scope="col">Product</th>}
            <th scope="col">Size</th>
            <th scope="col" className="num">Change</th>
            <th scope="col" className="num">Count</th>
            <th scope="col">Why</th>
            <th scope="col">By</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id}>
              <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(m.at)}</td>
              {showProduct && (
                <td>
                  <Link href={`/admin/inventory?product=${m.productId}`} className="cell-main">
                    {names.get(m.productId) ?? "Deleted product"}
                  </Link>
                </td>
              )}
              <td className="muted">{m.variantId ? sizes?.get(m.variantId) ?? m.variantId : "Whole set"}</td>
              <td className="num" style={{ color: m.delta < 0 ? "var(--adm-bad)" : "var(--adm-ok)", fontWeight: 650 }}>
                {m.delta > 0 ? "+" : ""}
                {m.delta}
              </td>
              <td className="num muted">
                {m.before} → {m.after}
              </td>
              <td>
                {MOVEMENT_LABELS[m.reason]}
                {m.orderId && (
                  <>
                    {" "}
                    <Link href={`/admin/orders/${m.orderId}`}>(order)</Link>
                  </>
                )}
                {m.note && <div className="muted" style={{ fontSize: "0.78rem" }}>{m.note}</div>}
              </td>
              <td className="muted">{m.actorLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
