"use client";

import { Plus } from "lucide-react";
import { TLink } from "@/components/shell/Transition";
import { FAMILIES, discountPercent, type ProductSummary } from "@/data/catalog";
import { cn } from "@/lib/cn";
import { useAddToBag } from "@/lib/commerce/useAddToBag";
import { useUIStore } from "@/store/useUIStore";
import { Price } from "./Price";
import { ProductImage } from "./ProductImage";
import { WishlistButton } from "./WishlistButton";

interface Props {
  product: ProductSummary;
  priority?: boolean;
  sizes?: string;
  className?: string;
  /** "tall" is the shop grid tile; "wide" is a landscape tile for rails */
  shape?: "tall" | "wide";
  index?: number;
}

function Badge({ children, tone = "line" }: { children: React.ReactNode; tone?: "line" | "flag" | "bone" }) {
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1.5 font-display text-[0.7rem] font-extrabold leading-none tracking-wide",
        tone === "flag" && "bg-flag text-white",
        tone === "bone" && "bg-fg text-bg",
        tone === "line" && "bg-white/95 text-fg shadow-paper backdrop-blur-sm"
      )}
    >
      {children}
    </span>
  );
}

/**
 * A fragrance on the shelf. The vial stands in a warm pool of its own colour; on hover it lifts, the glow opens and a
 * quick add appears. The whole tile is one link, with the heart and quick buttons layered above it.
 */
export function ProductCard({ product: p, priority, sizes = "(min-width: 1280px) 24vw, (min-width: 768px) 33vw, 50vw", className, shape = "tall", index = 0 }: Props) {
  const add = useAddToBag();
  const setQuickView = useUIStore((s) => s.setQuickView);
  const soldOut = p.stock <= 0;
  const off = discountPercent(p);
  const family = FAMILIES.find((f) => f.id === p.families[0]);

  return (
    <article className={cn("group relative", className)} data-product-card>
      <div className={cn("relative overflow-hidden rounded-[1.75rem] shadow-paper ring-1 ring-fg/5 transition-shadow duration-500 group-hover:shadow-lift", shape === "tall" ? "aspect-[3/4]" : "aspect-[4/3]")} style={{ background: p.wash }}>
        <TLink href={`/product/${p.slug}`} className="absolute inset-0 block" aria-label={p.tagline ? `${p.name}, ${p.tagline}` : p.name} data-cursor="View">
          <div className="absolute inset-0 transition-transform duration-[1100ms] [transition-timing-function:var(--ease-out-expo)] group-hover:scale-[1.045]">
            <ProductImage product={p} priority={priority} sizes={sizes} fit={shape === "tall" ? "cover" : "contain"} />
          </div>
        </TLink>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {p.isLimited && <Badge tone="bone">Limited</Badge>}
          {off > 0 && <Badge tone="flag">−{off}%</Badge>}
          {p.isNew && !p.isLimited && off === 0 && <Badge>New</Badge>}
          {soldOut && <Badge>Sold out</Badge>}
        </div>
        <div className="absolute right-3 top-3">
          <WishlistButton productId={p.id} name={p.name} />
        </div>

        {/* quick actions slide up on hover (always visible on touch) */}
        <div className="absolute inset-x-3 bottom-3 flex gap-2 transition-all duration-500 [transition-timing-function:var(--ease-out-expo)] md:translate-y-3 md:opacity-0 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100 md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <button
            type="button"
            disabled={soldOut}
            onClick={() => add(p.id)}
            className="btn btn-solid btn-sm flex-1"
            aria-label={soldOut ? `${p.name} is sold out` : `Add ${p.name} to bag`}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {soldOut ? "Sold out" : "Add"}
          </button>
          <button type="button" onClick={() => setQuickView(p.id)} className="btn btn-ghost btn-sm border-transparent bg-white/90 text-fg shadow-paper backdrop-blur-sm" aria-label={`Quick view ${p.name}`}>
            Quick view
          </button>
        </div>
      </div>

      <div className="mt-5 px-1">
        <p className="eyebrow flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted">
          {family?.name ?? "Fragrance"}
          <span aria-hidden="true" className="opacity-40">
            ·
          </span>
          {p.concentration}
        </p>
        <h3 className="display-sm mt-2.5 line-clamp-2">
          <TLink href={`/product/${p.slug}`} className="underline-offset-4 hover:underline" data-cursor="View">
            {p.name}
          </TLink>
        </h3>
        <p className="voice mt-1.5 line-clamp-1 text-[1.08rem] leading-snug text-muted" data-index={index}>
          {p.tagline}
        </p>
        <div className="mt-3.5 flex items-center justify-between gap-3">
          <Price price={p.salePrice ?? p.price} compareAt={p.salePrice ? p.price : undefined} className="text-[1rem] font-bold" />
          <span className="micro truncate">{p.format}</span>
        </div>
      </div>
    </article>
  );
}
