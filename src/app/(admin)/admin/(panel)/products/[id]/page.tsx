import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/forms";
import { Badge, Card, KV, Notice, PageHead, one, type SearchParams } from "@/components/admin/ui";
import { LINES } from "@/data/catalog/taxonomy";
import { formatDateTimeLong, formatPKR } from "@/lib/format";
import { PRODUCT_STATUSES } from "@/lib/product-meta";
import { requireStaffPage } from "@/server/auth/dal";
import { can } from "@/server/auth/rbac";
import { totalStock } from "@/server/catalog/views";
import { productFormData } from "@/server/services/admin/catalog";
import { listMedia } from "@/server/services/admin/media";
import { loadSettings } from "@/server/services/catalog";
import { deleteProductAction, saveProductAction } from "../actions";
import { ProductForm } from "../ProductForm";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { ctx, staff } = await requireStaffPage("products:view");
  const { id } = await params;
  const product = await ctx.db.get("products", id);
  if (!product) notFound();
  const sp = await searchParams;
  const canWrite = can(staff.role, "products:write");
  const canDelete = can(staff.role, "products:delete");
  const settings = await loadSettings(ctx.db);
  const status = PRODUCT_STATUSES.find((s) => s.id === product.status);

  if (!canWrite) {
    return (
      <>
        <PageHead title={product.name} crumb={{ href: "/admin/products", label: "Products" }} sub={`${LINES.find((l) => l.id === product.line)?.name} · ${product.sku || "no SKU"}`} />
        <Notice>Your role can look at products but not change them.</Notice>
        <Card title="Details">
          <KV
            rows={[
              ["Status", <Badge key="s" tone={product.status === "active" ? "ok" : product.status === "draft" ? "warn" : "neutral"}>{status?.label}</Badge>],
              ["Price", product.salePrice ? `${formatPKR(product.salePrice)} (was ${formatPKR(product.price)})` : formatPKR(product.price)],
              ["In stock", product.variants.length ? product.variants.map((v) => `${v.label}: ${v.stock ?? 0}`).join(" · ") : String(totalStock(product))],
              ["Last changed", formatDateTimeLong(product.updatedAt)],
            ]}
          />
        </Card>
      </>
    );
  }

  const [{ fragrances, nextSortOrder }, media] = await Promise.all([productFormData(ctx.db), listMedia(ctx.db, { perPage: 48 })]);
  const library = media.rows.map((m) => ({ url: m.url, filename: m.filename, width: m.width, height: m.height, alt: m.alt }));

  return (
    <>
      <PageHead title={product.name} crumb={{ href: "/admin/products", label: "Products" }} sub={`${LINES.find((l) => l.id === product.line)?.name} · changed ${formatDateTimeLong(product.updatedAt)}`} />
      {one(sp.notice) === "created" && <Notice tone="ok">Product added{product.status === "draft" ? ". It is a draft, so it is hidden from the shop until you put it on sale." : "."}</Notice>}
      <ProductForm action={saveProductAction} product={product} fragrances={fragrances.filter((f) => f.id !== product.id)} library={library} lowStock={settings.lowStockThreshold} nextSortOrder={nextSortOrder} />
      {canDelete && (
        <Card title="Delete this product" className="adm-danger">
          <p className="muted" style={{ marginBottom: "0.8rem" }}>
            Deleting removes the product for good. If anyone has ordered it, archive it instead (set the status to Archived above): past orders keep showing it. <Link href="/admin/orders">Orders</Link> never lose their history.
          </p>
          <ActionButton action={deleteProductAction} fields={{ id: product.id }} variant="danger" size="md" confirm={`Delete ${product.name}?`}>
            Delete product
          </ActionButton>
        </Card>
      )}
    </>
  );
}
