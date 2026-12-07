"use client";

import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ProductSummary } from "@/data/catalog";
import { useLiveProducts } from "@/lib/commerce/live";
import { ProductCard } from "@/components/product/ProductCard";
import { ArrowLink, SectionTitle } from "@/components/ui/SectionTitle";

/** A sideways row of fragrances with arrow buttons (swipe on touch). Used for favourites, on-sale and recently viewed. */
export function ProductRail({ products, label, className }: { products: ProductSummary[]; label: string; className?: string }) {
  const live = useLiveProducts(products.map((p) => p.id));
  const ref = useRef<HTMLUListElement>(null);
  const by = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.82, behavior: "smooth" });
  };
  return (
    <div className={className}>
      <ul ref={ref} aria-label={label} className="no-scrollbar -mx-[var(--gutter)] flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-[var(--gutter)] px-[var(--gutter)] pb-2 sm:gap-6 lg:mx-0 lg:px-0 lg:scroll-px-0" data-lenis-prevent-wheel>
        {live.map((p, i) => (
          <li key={p.id} className="w-[min(62vw,16.5rem)] shrink-0 snap-start sm:w-[17.5rem] lg:w-[calc((100%-4.5rem)/4)] lg:min-w-[15rem]">
            <ProductCard product={p} sizes="(min-width: 1024px) 22vw, 62vw" index={i} />
          </li>
        ))}
      </ul>
      <div className="mt-6 hidden justify-end gap-2 lg:flex">
        <button type="button" onClick={() => by(-1)} aria-label="Scroll back" className="grid h-11 w-11 place-items-center rounded-full ring-2 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
          <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
        </button>
        <button type="button" onClick={() => by(1)} aria-label="Scroll forward" className="grid h-11 w-11 place-items-center rounded-full ring-2 ring-fg/20 transition-colors hover:bg-fg hover:text-bg hover:ring-fg">
          <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}

export function FeaturedScroller({ products, eyebrow, title, href, hrefLabel }: { products: ProductSummary[]; eyebrow: string; title: string; href: string; hrefLabel: string }) {
  return (
    <section className="section-y-sm" aria-labelledby="fav-title">
      <div className="page-container">
        <SectionTitle eyebrow={eyebrow} id="fav-title" title={title} actions={<ArrowLink href={href}>{hrefLabel}</ArrowLink>} />
        <ProductRail products={products} label={title} className="mt-10" />
      </div>
    </section>
  );
}
