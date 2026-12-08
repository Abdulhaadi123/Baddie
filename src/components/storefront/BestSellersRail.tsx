"use client";

import { useCatalog } from "@/components/catalog/CatalogProvider";
import { useHydrated } from "@/hooks/useHydrated";
import { useCartStore } from "@/store/useCartStore";
import { ProductRail } from "./FeaturedScroller";
import { ArrowLink, SectionTitle } from "@/components/ui/SectionTitle";

/** "Still deciding?": best sellers that are not already in the bag. Shown on the bag page. */
export function BestSellersRail({ title = "Still deciding?", eyebrow = "Best sellers" }: { title?: string; eyebrow?: string }) {
  const hydrated = useHydrated();
  const { products: all } = useCatalog();
  const lines = useCartStore((s) => s.lines);
  const inBag = lines.map((l) => l.productId);
  const products = all.filter((p) => p.isBestseller && p.stock > 0 && !(hydrated && inBag.includes(p.id))).slice(0, 8);
  if (products.length === 0) return null;
  return (
    <section className="section-y-sm" aria-labelledby="bestsellers-title">
      <div className="page-container">
        <SectionTitle eyebrow={eyebrow} id="bestsellers-title" title={title} actions={<ArrowLink href="/shop?list=best">All best sellers</ArrowLink>} />
        <ProductRail products={products} label="Best selling fragrances" className="mt-10" />
      </div>
    </section>
  );
}
