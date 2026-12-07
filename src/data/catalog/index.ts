export * from "./types";
export * from "./taxonomy";
export { CATEGORIES, categoryCount, type Category } from "./categories";
export { COLLECTIONS, type Collection } from "./collections";
export { PRODUCTS, PRODUCT_BY_ID, PRODUCT_BY_SLUG, SIZES, SIZE_OPTIONS, getProductDetail, getAllDetails, validateCatalog } from "./build";

import { PRODUCTS, PRODUCT_BY_ID, validateCatalog } from "./build";
import { COLLECTIONS } from "./collections";
import type { ProductSummary } from "./types";

// A catalogue with a duplicate slug, or a set or collection pointing at a product that does not exist, would only show up
// as a broken page later. Fail loudly instead: the build stops, and `npm run dev` shows the list.
const catalogueProblems = validateCatalog();
if (catalogueProblems.length) throw new Error(`The catalogue has problems:\n - ${catalogueProblems.join("\n - ")}`);

export const getProduct = (id: string): ProductSummary | undefined => PRODUCT_BY_ID[id];
export const collectionById = (id: string) => COLLECTIONS.find((c) => c.id === id);

export const productsInCollection = (id: string): ProductSummary[] => {
  const c = collectionById(id);
  return c ? c.productIds.map((pid) => PRODUCT_BY_ID[pid]).filter(Boolean) : [];
};

/** The price a customer pays right now for one unit (sale price when there is one). */
export const unitPrice = (p: Pick<ProductSummary, "price" | "salePrice">, delta = 0) => (p.salePrice ?? p.price) + delta;

export const discountPercent = (p: Pick<ProductSummary, "price" | "salePrice">) =>
  p.salePrice ? Math.round(((p.price - p.salePrice) / p.price) * 100) : 0;

/** The hero product of the site. */
export const HERO_PRODUCT = PRODUCT_BY_ID["red-flag"];
export const FEATURED = PRODUCTS;

export const FRAGRANCES = PRODUCTS.filter((p) => p.kind === "fragrance");
export const SETS = PRODUCTS.filter((p) => p.kind !== "fragrance");
