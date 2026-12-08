/**
 * What the storefront shares with the server about the catalogue: types, the fixed vocabulary (families, moods, lines,
 * concentrations) and two price helpers. The products, collections and categories themselves are DATA: they live in the
 * database, are edited in the admin panel, and reach pages through `useCatalog()` (browser) or `getCatalog()` (server).
 */
export * from "./types";
export * from "./taxonomy";
export * from "./sizes";

import type { ProductSummary } from "./types";

/** The price a customer pays right now for one unit (sale price when there is one). */
export const unitPrice = (p: Pick<ProductSummary, "price" | "salePrice">, delta = 0) => (p.salePrice ?? p.price) + delta;

export const discountPercent = (p: Pick<ProductSummary, "price" | "salePrice">) =>
  p.salePrice ? Math.round(((p.price - p.salePrice) / p.price) * 100) : 0;
