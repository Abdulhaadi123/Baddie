"use client";

import { useCallback } from "react";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { useCartStore, type AddResult, type Stock } from "@/store/useCartStore";
import { useUIStore } from "@/store/useUIStore";

/** The live catalogue as the bag's stock checker. */
export function useStock(): Stock {
  const catalog = useCatalog();
  return {
    has: (id) => catalog.byId.has(id),
    stockOf: catalog.stockOf,
    resolveVariant: catalog.resolveVariant,
  };
}

/** One way to add to the bag everywhere (cards, quick view, product page, unboxing): same checks, same feedback. */
export function useAddToBag() {
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const pushToast = useUIStore((s) => s.pushToast);
  const catalog = useCatalog();

  return useCallback(
    (productId: string, opts: { variantId?: string; quantity?: number; openDrawer?: boolean } = {}): AddResult => {
      const res = addItem(productId, opts, { has: (id) => catalog.byId.has(id), stockOf: catalog.stockOf, resolveVariant: catalog.resolveVariant });
      if (!res.ok) {
        pushToast(res.reason === "sold-out" ? "That one is sold out for now." : "We could not add that to your bag.", { tone: "error" });
        return res;
      }
      if (res.capped) pushToast("That is all we have in stock.", { tone: "info" });
      if (opts.openDrawer !== false) setDrawerOpen(true);
      return res;
    },
    [addItem, catalog, pushToast, setDrawerOpen]
  );
}
