"use client";

import { useMemo } from "react";
import type { ProductSummary } from "@/data/catalog";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { useHydrated } from "@/hooks/useHydrated";
import { useCartStore } from "@/store/useCartStore";
import { computeTotals, priceLine, type PricedLine, type Totals } from "./pricing";

/** The products on sale right now, straight from the server's catalogue. */
export function useLiveCatalog(): ProductSummary[] {
  return useCatalog().products;
}

export function useLiveProduct(id: string): ProductSummary | undefined {
  return useCatalog().byId.get(id);
}

export function useLiveProducts(ids: string[]): ProductSummary[] {
  const catalog = useCatalog();
  return useMemo(() => catalog.pick(ids), [catalog, ids]);
}

export interface CartPricing extends Totals {
  /** false until the browser has loaded the saved bag (so server and client markup match) */
  ready: boolean;
}

/** Bag lines priced against the live catalogue, with the coupon and delivery choice applied. */
export function useCartPricing(opts: { city?: string } = {}): CartPricing {
  const catalog = useCatalog();
  const hydrated = useHydrated();
  const lines = useCartStore((s) => s.lines);
  const coupon = useCartStore((s) => s.coupon);
  const delivery = useCartStore((s) => s.delivery);

  return useMemo(() => {
    const priced: PricedLine[] = [];
    if (hydrated) {
      for (const l of lines) {
        const product = catalog.byId.get(l.productId);
        if (product) priced.push(priceLine(product, l.variantId, l.quantity));
      }
    }
    const totals = computeTotals(priced, { coupon, settings: catalog.settings, delivery, city: opts.city });
    return { ...totals, ready: hydrated };
  }, [hydrated, lines, coupon, delivery, catalog, opts.city]);
}

/** How many items are in the bag (0 until hydrated). */
export function useCartCount(): number {
  const hydrated = useHydrated();
  const lines = useCartStore((s) => s.lines);
  return hydrated ? lines.reduce((n, l) => n + l.quantity, 0) : 0;
}
