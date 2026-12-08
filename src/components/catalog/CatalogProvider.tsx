"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { makeCatalogApi, type CatalogApi } from "@/lib/catalog-api";
import type { Catalog } from "@/server/services/catalog";
import { useCartStore } from "@/store/useCartStore";
import { useHydrated } from "@/hooks/useHydrated";

const CatalogContext = createContext<CatalogApi | null>(null);

/**
 * Hands the live catalogue (loaded by the server layout from the database) to every client component. A product
 * changed in the admin panel arrives with the next page load; the order itself is always checked again on the server.
 */
export function CatalogProvider({ catalog, children }: { catalog: Catalog; children: ReactNode }) {
  const api = useMemo(() => makeCatalogApi(catalog), [catalog]);
  const hydrated = useHydrated();
  const prune = useCartStore((s) => s.prune);

  // a saved bag can mention something that has since been archived or deleted: quietly drop those lines
  useEffect(() => {
    if (hydrated) prune((id, variantId) => api.byId.has(id) && (!variantId || !!api.byId.get(id)?.variants?.options.some((o) => o.id === variantId)));
  }, [hydrated, api, prune]);

  return <CatalogContext.Provider value={api}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogApi {
  const api = useContext(CatalogContext);
  if (!api) throw new Error("useCatalog() was used outside <CatalogProvider>. Every store page is wrapped by it in app/(store)/layout.tsx.");
  return api;
}
