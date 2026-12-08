import "server-only";
import type { Category, Collection, ProductDetail, ProductSummary } from "@/data/catalog/types";
import { DEFAULT_SETTINGS, type PublicSettings, type StoreSettings } from "@/lib/store-settings";
import { buildCategories, buildCollections, buildDetail, buildSummaries } from "../catalog/views";
import type { ProductRecord, SettingsRecord } from "../db/schema";
import type { Reader } from "../db/types";

/**
 * Read side of the catalogue: turns the stored products, collections, categories and settings into what the storefront
 * shows. Only products with status "active" ever leave this module.
 */

export type { PublicSettings };

export interface Catalog {
  products: ProductSummary[];
  collections: Collection[];
  categories: Category[];
  settings: PublicSettings;
}

export function toPublicSettings(s: StoreSettings): PublicSettings {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { bank, updatedAt, ...rest } = s;
  return rest;
}

/** Stored settings over the defaults, so a setting added in a later version has a sensible value in an older database. */
export async function loadSettings(db: Reader): Promise<SettingsRecord> {
  const stored = await db.get("settings", "store");
  return { ...DEFAULT_SETTINGS, ...stored, id: "store" };
}

export async function loadCatalog(db: Reader): Promise<Catalog> {
  const [products, collections, categories, settings] = await Promise.all([db.find("products"), db.find("collections"), db.find("categories"), loadSettings(db)]);
  const summaries = buildSummaries(products, collections);
  const visible = new Set(summaries.map((p) => p.id));
  const publicCollections = buildCollections(collections, visible);
  return {
    products: summaries,
    collections: publicCollections,
    categories: buildCategories(categories, summaries, publicCollections),
    settings: toPublicSettings(settings),
  };
}

/** One product's page content, or null when it does not exist or is not on sale. */
export async function loadProductDetail(db: Reader, slug: string): Promise<ProductDetail | null> {
  const [products, collections] = await Promise.all([db.find("products"), db.find("collections")]);
  const record = products.find((p) => p.slug === slug && p.status === "active");
  if (!record) return null;
  const summary = buildSummaries(products, collections).find((p) => p.id === record.id);
  return summary ? buildDetail(record, summary, new Map(products.map((p) => [p.id, p]))) : null;
}

/** The long description of each of these products by id (the home page showcase needs a paragraph, the listings do not). */
export async function loadDescriptions(db: Reader, ids: readonly string[]): Promise<Map<string, string>> {
  const rows = await Promise.all(ids.map((id) => db.get("products", id)));
  return new Map(rows.filter((r): r is ProductRecord => !!r && r.status === "active").map((r) => [r.id, r.description]));
}
