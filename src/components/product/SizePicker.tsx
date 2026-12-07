"use client";

import { useId } from "react";
import type { ProductSummary } from "@/data/catalog";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Size choice as a radio group of soft tiles: size, format and the price of that size. */
export function SizePicker({
  product, value, onChange, className,
}: { product: Pick<ProductSummary, "variants" | "price" | "salePrice">; value: string | undefined; onChange: (id: string) => void; className?: string }) {
  const name = useId();
  const group = product.variants;
  if (!group) return null;
  const base = product.salePrice ?? product.price;
  return (
    <fieldset className={className}>
      <legend className="field-label">{group.label}</legend>
      <div className="grid gap-3 sm:grid-cols-3" role="radiogroup">
        {group.options.map((o) => {
          const checked = value === o.id;
          return (
            <label
              key={o.id}
              className={cn(
                "relative flex cursor-pointer flex-col gap-0.5 rounded-2xl px-4 py-3.5 ring-1 transition-colors duration-300",
                checked ? "bg-fg text-bg ring-2 ring-fg" : "bg-surface ring-fg/15 hover:ring-fg/50"
              )}
            >
              <input type="radio" name={name} value={o.id} checked={checked} onChange={() => onChange(o.id)} className="peer sr-only" />
              <span className="absolute inset-0 rounded-2xl peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-flag" aria-hidden="true" />
              <span className="whitespace-nowrap text-[0.95rem] font-semibold tnum">{o.label}</span>
              <span className={cn("whitespace-nowrap text-[0.8rem] tnum", checked ? "text-bg/85" : "text-fg/75")}>{formatPKR(base + (o.priceDelta ?? 0))}</span>
              {o.format && <span className={cn("micro", checked && "!text-bg/70")}>{o.format}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
