"use client";

import { useMemo } from "react";
import { PRODUCTS, type ProductSummary } from "@/data/catalog";
import { useHydrated } from "@/hooks/useHydrated";
import { useCartStore } from "@/store/useCartStore";
import { useInventoryStore } from "@/store/useInventoryStore";
import { computeTotals, priceLine, unitsLeft, type PricedLine, type SoldMap, type Totals } from "./pricing";

/** The catalogue as the shopper sees it: the static data with this browser's own orders taken out of stock. */
export function mergeCatalog(base: ProductSummary[], sold: SoldMap): ProductSummary[] {
  if (!Object.keys(sold).length) return base;
  return base.map((p) => (sold[p.id] ? { ...p, stock: unitsLeft(p, sold) } : p));
}

export function useLiveCatalog(): ProductSummary[] {
  const hydrated = useHydrated();
  const sold = useInventoryStore((s) => s.sold);
  return useMemo(() => (hydrated ? mergeCatalog(PRODUCTS, sold) : PRODUCTS), [hydrated, sold]);
}

export function useLiveProduct(id: string): ProductSummary | undefined {
  const catalog = useLiveCatalog();
  return useMemo(() => catalog.find((p) => p.id === id), [catalog, id]);
}

export function useLiveProducts(ids: string[]): ProductSummary[] {
  const catalog = useLiveCatalog();
  return useMemo(() => {
    const map = new Map(catalog.map((p) => [p.id, p]));
    return ids.map((id) => map.get(id)).filter((p): p is ProductSummary => !!p);
  }, [catalog, ids]);
}

export interface CartPricing extends Totals {
  /** false until the browser has loaded the saved bag (so server and client markup match) */
  ready: boolean;
}

/** Bag lines priced against the live catalogue, with the coupon and delivery choice applied. */
export function useCartPricing(opts: { city?: string } = {}): CartPricing {
  const hydrated = useHydrated();
  const lines = useCartStore((s) => s.lines);
  const couponCode = useCartStore((s) => s.couponCode);
  const delivery = useCartStore((s) => s.delivery);
  const sold = useInventoryStore((s) => s.sold);

  return useMemo(() => {
    const priced: PricedLine[] = [];
    if (hydrated) {
      for (const l of lines) {
        const product = PRODUCTS.find((p) => p.id === l.productId);
        if (product) priced.push(priceLine(product, l.variantId, l.quantity, sold));
      }
    }
    const totals = computeTotals(priced, { couponCode, delivery, city: opts.city });
    return { ...totals, ready: hydrated };
  }, [hydrated, lines, couponCode, delivery, sold, opts.city]);
}

/** How many items are in the bag (0 until hydrated). */
export function useCartCount(): number {
  const hydrated = useHydrated();
  const lines = useCartStore((s) => s.lines);
  return hydrated ? lines.reduce((n, l) => n + l.quantity, 0) : 0;
}
