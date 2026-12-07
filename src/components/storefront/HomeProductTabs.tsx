"use client";

import { useState } from "react";
import type { ProductSummary } from "@/data/catalog";
import { useLiveProducts } from "@/lib/commerce/live";
import { cn } from "@/lib/cn";
import { ProductCard } from "@/components/product/ProductCard";
import { ArrowLink } from "@/components/ui/SectionTitle";

export interface ProductTab {
  id: string;
  label: string;
  href: string;
  products: ProductSummary[];
}

/** Best sellers, new arrivals and trending fragrances in one tidy block, so the home page stays calm. */
export function HomeProductTabs({ tabs }: { tabs: ProductTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const tab = tabs.find((t) => t.id === active) ?? tabs[0];
  const ids = tab.products.map((p) => p.id);
  const live = useLiveProducts(ids);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div role="tablist" aria-label="Product groups" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={t.id === active}
              aria-controls="home-tab-panel"
              onClick={() => setActive(t.id)}
              className={cn(
                "h-12 rounded-full px-6 font-display text-[0.95rem] font-bold transition-all duration-300",
                t.id === active ? "bg-fg text-bg shadow-paper" : "bg-surface ring-1 ring-fg/20 hover:ring-fg"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <ArrowLink href={tab.href}>View all {tab.label.toLowerCase()}</ArrowLink>
      </div>
      <div id="home-tab-panel" role="tabpanel" aria-labelledby={`tab-${tab.id}`}>
        <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 lg:grid-cols-4">
          {live.map((p, i) => (
            <li key={p.id} className="min-w-0">
              <ProductCard product={p} index={i} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
