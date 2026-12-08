import type { ProductSummary } from "@/data/catalog/types";
import type { Gender, LineId } from "@/data/catalog/taxonomy";

/**
 * "Which product should this tile show?" Tiles on the home page are not wired to product ids any more: they follow the
 * catalogue, so a new best seller takes over its tile without anyone editing code.
 */
const byPopularity = (a: ProductSummary, b: ProductSummary) => b.popularity - a.popularity || a.name.localeCompare(b.name);

const fragrances = (products: readonly ProductSummary[]) => products.filter((p) => p.kind === "fragrance");

/** The most popular fragrance in stock that is made for this gender; falls back to the most popular overall. */
export function topForGender(products: readonly ProductSummary[], gender: Gender): ProductSummary | undefined {
  const inStock = fragrances(products).filter((p) => p.stock > 0);
  const own = inStock.filter((p) => p.gender === gender);
  return [...(own.length ? own : inStock.length ? inStock : fragrances(products))].sort(byPopularity)[0];
}

/** The most popular fragrance of a product line, preferring one that is in stock. */
export function topForLine(products: readonly ProductSummary[], line: LineId): ProductSummary | undefined {
  const all = fragrances(products).filter((p) => p.line === line);
  const inStock = all.filter((p) => p.stock > 0);
  return [...(inStock.length ? inStock : all)].sort(byPopularity)[0];
}

/** Newest first, with products flagged "new" ahead of the rest. */
export function newestFirst(products: readonly ProductSummary[]): ProductSummary[] {
  return [...fragrances(products)].sort((a, b) => (a.isNew === b.isNew ? b.createdAt.localeCompare(a.createdAt) : a.isNew ? -1 : 1));
}

export type PreviewKey = import("@/data/nav").PreviewKey;

/** The product a menu line previews, chosen from the live catalogue (the line for "women" shows the top women's fragrance, and so on). */
export function previewFor(
  catalog: { products: readonly ProductSummary[]; collections: readonly { cover: string }[]; byId: ReadonlyMap<string, ProductSummary>; hero?: ProductSummary },
  key: PreviewKey
): ProductSummary | undefined {
  const { products } = catalog;
  switch (key) {
    case "women":
    case "men":
    case "unisex":
      return topForGender(products, key);
    case "collections": {
      const cover = catalog.collections[0] && catalog.byId.get(catalog.collections[0].cover);
      return cover ?? catalog.hero;
    }
    case "best":
      return [...fragrances(products).filter((p) => p.isBestseller && p.stock > 0)].sort(byPopularity)[0] ?? catalog.hero;
    case "new":
      return newestFirst(products)[0] ?? catalog.hero;
    case "unbox":
    case "about":
    case "hero":
    default:
      return catalog.hero;
  }
}
