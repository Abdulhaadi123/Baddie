import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { requireStaffPage } from "@/server/auth/dal";
import { listMedia } from "@/server/services/admin/media";
import { productFormData } from "@/server/services/admin/catalog";
import { loadSettings } from "@/server/services/catalog";
import { saveProductAction } from "../actions";
import { ProductForm } from "../ProductForm";

export const metadata: Metadata = { title: "Add a product" };

export default async function NewProductPage() {
  const { ctx } = await requireStaffPage("products:write");
  const [{ fragrances, nextSortOrder }, media, settings] = await Promise.all([productFormData(ctx.db), listMedia(ctx.db, { perPage: 48 }), loadSettings(ctx.db)]);
  const library = media.rows.map((m) => ({ url: m.url, filename: m.filename, width: m.width, height: m.height, alt: m.alt }));
  return (
    <>
      <PageHead title="Add a product" crumb={{ href: "/admin/products", label: "Products" }} sub="It starts as a draft, so nothing shows in the shop until you put it on sale." />
      <ProductForm action={saveProductAction} product={null} fragrances={fragrances} library={library} lowStock={settings.lowStockThreshold} nextSortOrder={nextSortOrder} />
    </>
  );
}
