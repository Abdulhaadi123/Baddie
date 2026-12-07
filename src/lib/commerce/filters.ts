import {
  COLLECTIONS,
  CONCENTRATION_INFO,
  FAMILIES,
  GENDERS,
  KINDS,
  LISTS,
  MOODS,
  PRICE_BUCKETS,
  concentrationId,
  type ConcentrationId,
  type FamilyId,
  type Gender,
  type ListId,
  type MoodId,
  type ProductKind,
  type ProductSummary,
} from "@/data/catalog";

export const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "popular", label: "Most loved" },
  { id: "newest", label: "Newest first" },
  { id: "intensity", label: "Boldest first" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "discount", label: "Biggest saving" },
] as const;
export type SortId = (typeof SORTS)[number]["id"];

export interface ShopFilters {
  q: string;
  genders: Gender[];
  concs: ConcentrationId[];
  kinds: ProductKind[];
  /** best sellers / new arrivals / trending */
  list?: ListId;
  families: FamilyId[];
  moods: MoodId[];
  collection?: string;
  priceMin?: number;
  priceMax?: number;
  inStock: boolean;
  onSale: boolean;
  limited: boolean;
  sort: SortId;
}

export const EMPTY_FILTERS: ShopFilters = { q: "", genders: [], concs: [], kinds: [], families: [], moods: [], inStock: false, onSale: false, limited: false, sort: "featured" };

const list_ = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);
const num = (v: string | null) => {
  if (v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

const valid = <T extends string>(values: string[], allowed: readonly T[]): T[] =>
  values.filter((v): v is T => (allowed as readonly string[]).includes(v));

export function parseFilters(sp: { get(name: string): string | null }): ShopFilters {
  const sort = sp.get("sort") as SortId | null;
  const collection = sp.get("collection");
  const list = sp.get("list");
  return {
    q: (sp.get("q") ?? "").slice(0, 80),
    genders: valid(list_(sp.get("gender")), GENDERS.map((g) => g.id)),
    concs: valid(list_(sp.get("conc")), CONCENTRATION_INFO.map((c) => c.id)),
    kinds: valid(list_(sp.get("kind")), KINDS.map((k) => k.id)),
    list: LISTS.some((l) => l.id === list) ? (list as ListId) : undefined,
    families: valid(list_(sp.get("family")), FAMILIES.map((f) => f.id)),
    moods: valid(list_(sp.get("mood")), MOODS.map((m) => m.id)),
    collection: collection && COLLECTIONS.some((c) => c.id === collection) ? collection : undefined,
    priceMin: num(sp.get("min")),
    priceMax: num(sp.get("max")),
    inStock: sp.get("stock") === "1",
    onSale: sp.get("sale") === "1",
    limited: sp.get("limited") === "1",
    sort: SORTS.some((s) => s.id === sort) ? (sort as SortId) : "featured",
  };
}

export function serializeFilters(f: ShopFilters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.genders.length) p.set("gender", f.genders.join(","));
  if (f.concs.length) p.set("conc", f.concs.join(","));
  if (f.kinds.length) p.set("kind", f.kinds.join(","));
  if (f.list) p.set("list", f.list);
  if (f.families.length) p.set("family", f.families.join(","));
  if (f.moods.length) p.set("mood", f.moods.join(","));
  if (f.collection) p.set("collection", f.collection);
  if (f.priceMin !== undefined) p.set("min", String(f.priceMin));
  if (f.priceMax !== undefined) p.set("max", String(f.priceMax));
  if (f.inStock) p.set("stock", "1");
  if (f.onSale) p.set("sale", "1");
  if (f.limited) p.set("limited", "1");
  if (f.sort !== "featured") p.set("sort", f.sort);
  return p.toString();
}

export const effectivePrice = (p: ProductSummary) => p.salePrice ?? p.price;

type FacetKey = "genders" | "concs" | "kinds" | "list" | "families" | "moods" | "collection" | "price" | "inStock" | "onSale" | "limited";

const inList = (p: ProductSummary, l: ListId) => (l === "best" ? p.isBestseller : l === "new" ? p.isNew : p.isTrending);

function matches(p: ProductSummary, f: ShopFilters, skip?: FacetKey): boolean {
  if (f.q) {
    const hay = `${p.name} ${p.tagline} ${p.gender} ${p.concentration} ${p.format}`.toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).every((t) => hay.includes(t))) return false;
  }
  if (skip !== "genders" && f.genders.length && !f.genders.includes(p.gender)) return false;
  if (skip !== "concs" && f.concs.length && !f.concs.includes(concentrationId(p.concentration))) return false;
  if (skip !== "kinds" && f.kinds.length && !f.kinds.includes(p.kind)) return false;
  if (skip !== "list" && f.list && !inList(p, f.list)) return false;
  if (skip !== "families" && f.families.length && !f.families.some((x) => p.families.includes(x))) return false;
  if (skip !== "moods" && f.moods.length && !f.moods.some((x) => p.moods.includes(x))) return false;
  if (skip !== "collection" && f.collection && !p.collections.includes(f.collection)) return false;
  if (skip !== "price") {
    const price = effectivePrice(p);
    if (f.priceMin !== undefined && price < f.priceMin) return false;
    if (f.priceMax !== undefined && price > f.priceMax) return false;
  }
  if (skip !== "inStock" && f.inStock && p.stock <= 0) return false;
  if (skip !== "onSale" && f.onSale && !p.salePrice) return false;
  if (skip !== "limited" && f.limited && !p.isLimited) return false;
  return true;
}

export function sortProducts(products: ProductSummary[], sort: SortId): ProductSummary[] {
  const out = [...products];
  const pct = (p: ProductSummary) => (p.salePrice ? (p.price - p.salePrice) / p.price : 0);
  switch (sort) {
    case "popular":
      return out.sort((a, b) => b.popularity - a.popularity);
    case "newest":
      return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "intensity":
      return out.sort((a, b) => b.intensity - a.intensity || b.popularity - a.popularity);
    case "price-asc":
      return out.sort((a, b) => effectivePrice(a) - effectivePrice(b));
    case "price-desc":
      return out.sort((a, b) => effectivePrice(b) - effectivePrice(a));
    case "discount":
      return out.sort((a, b) => pct(b) - pct(a) || b.popularity - a.popularity);
    default:
      // "featured": the hero first, then best sellers and new arrivals; sold-out last
      return out.sort((a, b) => {
        const score = (p: ProductSummary) =>
          p.popularity + (p.id === "red-flag" ? 40 : 0) + (p.isBestseller ? 20 : 0) + (p.isNew ? 10 : 0) - (p.stock <= 0 ? 200 : 0);
        return score(b) - score(a);
      });
  }
}

export function filterProducts(products: ProductSummary[], f: ShopFilters): ProductSummary[] {
  return products.filter((p) => matches(p, f));
}

export function applyFilters(products: ProductSummary[], f: ShopFilters): ProductSummary[] {
  return sortProducts(filterProducts(products, f), f.sort);
}

/** Counts for each filter option, ignoring that facet's own selection so options stay clickable. */
export function facetCounts(products: ProductSummary[], f: ShopFilters) {
  const count = (skip: FacetKey, test: (p: ProductSummary) => boolean) => products.filter((p) => matches(p, f, skip) && test(p)).length;
  return {
    genders: Object.fromEntries(GENDERS.map((x) => [x.id, count("genders", (p) => p.gender === x.id)])) as Record<Gender, number>,
    concs: Object.fromEntries(CONCENTRATION_INFO.map((x) => [x.id, count("concs", (p) => concentrationId(p.concentration) === x.id)])) as Record<ConcentrationId, number>,
    kinds: Object.fromEntries(KINDS.map((x) => [x.id, count("kinds", (p) => p.kind === x.id)])) as Record<ProductKind, number>,
    lists: Object.fromEntries(LISTS.map((x) => [x.id, count("list", (p) => inList(p, x.id))])) as Record<ListId, number>,
    families: Object.fromEntries(FAMILIES.map((x) => [x.id, count("families", (p) => p.families.includes(x.id))])) as Record<FamilyId, number>,
    moods: Object.fromEntries(MOODS.map((x) => [x.id, count("moods", (p) => p.moods.includes(x.id))])) as Record<MoodId, number>,
    collections: Object.fromEntries(COLLECTIONS.map((c) => [c.id, count("collection", (p) => p.collections.includes(c.id))])) as Record<string, number>,
    price: Object.fromEntries(PRICE_BUCKETS.map((b) => [b.id, count("price", (p) => effectivePrice(p) >= b.min && effectivePrice(p) <= b.max)])) as Record<string, number>,
    inStock: count("inStock", (p) => p.stock > 0),
    onSale: count("onSale", (p) => !!p.salePrice),
    limited: count("limited", (p) => p.isLimited),
  };
}

export function activeFilterCount(f: ShopFilters): number {
  return (
    f.genders.length + f.concs.length + f.kinds.length + (f.list ? 1 : 0) +
    f.families.length + f.moods.length + (f.collection ? 1 : 0) +
    (f.priceMin !== undefined || f.priceMax !== undefined ? 1 : 0) +
    (f.inStock ? 1 : 0) + (f.onSale ? 1 : 0) + (f.limited ? 1 : 0)
  );
}
