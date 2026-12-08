import type { Category, Collection, ProductSummary } from "@/data/catalog/types";
import type { Catalog } from "@/server/services/catalog";

/**
 * A catalogue snapshot with the lookups every screen needs. Pure data in, pure helpers out, so the same code serves
 * server components (from `getCatalog()`) and client components (from `useCatalog()`).
 */
export interface CatalogApi extends Catalog {
  byId: ReadonlyMap<string, ProductSummary>;
  bySlug: ReadonlyMap<string, ProductSummary>;
  collectionById: ReadonlyMap<string, Collection>;
  categoryById: ReadonlyMap<string, Category>;
  /** the product the shop leads with: the one chosen in Settings, else the best seller */
  hero: ProductSummary | undefined;
  /** the products for these ids, in order, skipping any that no longer exist or are not on sale */
  pick: (ids: readonly string[]) => ProductSummary[];
  /** units that can be bought of a product (of one size, when `variantId` is given) */
  stockOf: (productId: string, variantId?: string) => number;
  /** the size to use: the one asked for if it exists, otherwise the first. Undefined for products without sizes. */
  resolveVariant: (productId: string, variantId?: string) => string | undefined;
}

export function makeCatalogApi(catalog: Catalog): CatalogApi {
  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const bySlug = new Map(catalog.products.map((p) => [p.slug, p]));
  const hero =
    byId.get(catalog.settings.heroProductId) ??
    catalog.products.find((p) => p.isBestseller && p.stock > 0 && p.kind === "fragrance") ??
    catalog.products.find((p) => p.kind === "fragrance") ??
    catalog.products[0];
  return {
    ...catalog,
    byId,
    bySlug,
    collectionById: new Map(catalog.collections.map((c) => [c.id, c])),
    categoryById: new Map(catalog.categories.map((c) => [c.id, c])),
    hero,
    pick: (ids) => ids.map((id) => byId.get(id)).filter((p): p is ProductSummary => !!p),
    stockOf: (productId, variantId) => {
      const p = byId.get(productId);
      if (!p) return 0;
      const option = p.variants?.options.find((o) => o.id === variantId);
      return option ? Math.max(0, option.stock ?? 0) : p.stock;
    },
    resolveVariant: (productId, variantId) => {
      const options = byId.get(productId)?.variants?.options;
      if (!options?.length) return undefined;
      return options.some((o) => o.id === variantId) ? variantId : options[0].id;
    },
  };
}
