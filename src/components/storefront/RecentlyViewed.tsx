"use client";

import type { ProductSummary } from "@/data/catalog/types";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { useHydrated } from "@/hooks/useHydrated";
import { useRecentStore } from "@/store/useShopperStore";
import { cn } from "@/lib/cn";
import { ProductRail } from "./FeaturedScroller";
import { SectionTitle } from "@/components/ui/SectionTitle";

/** The last fragrances you looked at (this browser only). Shows nothing until you have looked at one. */
export function RecentlyViewed({ className, exclude }: { className?: string; exclude?: string }) {
  const hydrated = useHydrated();
  const { byId } = useCatalog();
  const ids = useRecentStore((s) => s.ids);
  const clear = useRecentStore((s) => s.clear);
  const products = (hydrated ? ids : []).filter((id) => id !== exclude).map((id) => byId.get(id)).filter((p): p is ProductSummary => !!p);
  if (products.length === 0) return null;
  return (
    <section className={cn("section-y-sm", className)} aria-labelledby="recent-title">
      <div className="page-container">
        <SectionTitle
          eyebrow="Pick up where you left off"
          id="recent-title"
          title="Recently viewed"
          actions={
            <button type="button" onClick={clear} className="inline-flex h-11 items-center rounded-full px-5 font-display text-[0.92rem] font-bold text-muted ring-2 ring-fg/15 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
              Clear
            </button>
          }
        />
        <ProductRail products={products} label="Recently viewed fragrances" className="mt-10" />
      </div>
    </section>
  );
}
