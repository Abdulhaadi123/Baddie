import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";
import { getCatalog } from "@/server/web/catalog";

/** Every public page. Bag, checkout, account and order pages are left out on purpose. */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const catalog = await getCatalog();
  const base = getSiteUrl();
  const now = new Date();
  const fixed: [string, number][] = [
    ["/", 1],
    ["/shop", 0.9],
    ["/collections", 0.8],
    ["/unbox", 0.7],
    ["/about", 0.6],
    ["/contact", 0.5],
    ["/faq", 0.5],
    ["/shipping", 0.4],
    ["/returns", 0.4],
    ["/privacy", 0.3],
    ["/terms", 0.3],
  ];
  return [
    ...fixed.map(([path, priority]) => ({ url: `${base}${path}`, lastModified: now, priority })),
    ...catalog.collections.map((c) => ({ url: `${base}/collections/${c.id}`, lastModified: now, priority: 0.7 })),
    ...catalog.products.map((p) => ({ url: `${base}/product/${p.slug}`, lastModified: new Date(p.createdAt), priority: 0.8 })),
  ];
}
