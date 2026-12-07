import type { MetadataRoute } from "next";
import { COLLECTIONS, PRODUCTS } from "@/data/catalog";
import { getSiteUrl } from "@/lib/site";

/** Every public page. Bag, checkout, account and order pages are left out on purpose. */
export default function sitemap(): MetadataRoute.Sitemap {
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
    ...COLLECTIONS.map((c) => ({ url: `${base}/collections/${c.id}`, lastModified: now, priority: 0.7 })),
    ...PRODUCTS.map((p) => ({ url: `${base}/product/${p.slug}`, lastModified: now, priority: 0.8 })),
  ];
}
