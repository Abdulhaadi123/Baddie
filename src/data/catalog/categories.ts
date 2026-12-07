import { wash } from "@/lib/color";
import { PRODUCTS } from "./build";
import { COLLECTIONS } from "./collections";
import type { ProductSummary } from "./types";

/**
 * Shop categories: the tiles on the home page, the menu overlay and the mega menu. Each one is a plain link into the
 * shop (a filter) or into a collection, with a cover fragrance whose studio render is shown on the tile.
 */
export interface Category {
  id: string;
  name: string;
  blurb: string;
  href: string;
  /** product id whose render sits on the tile */
  cover: string;
  tint: string;
  /** pale version of the tint, for tile backgrounds */
  wash: string;
}

const CATEGORY_DEFS: Omit<Category, "wash">[] = [
  { id: "women", name: "Women’s Perfumes", blurb: "Bold florals, warm amber, glossy gourmands.", href: "/shop?gender=women", cover: "velvet-riot", tint: "#e58aa0" },
  { id: "men", name: "Men’s Perfumes", blurb: "Smoke, leather, cedar and cold water.", href: "/shop?gender=men", cover: "noir-intent", tint: "#8a7458" },
  { id: "unisex", name: "Unisex Fragrances", blurb: "No rules about who wears what.", href: "/shop?gender=unisex", cover: "gilded-rebel", tint: "#c98a2b" },
  { id: "edp", name: "Eau de Parfum", blurb: "Rich and long-lasting. The everyday luxury.", href: "/shop?conc=edp", cover: "midnight-confession", tint: "#8a4a7a" },
  { id: "edt", name: "Eau de Toilette", blurb: "Lighter and brighter. Easy to reapply.", href: "/shop?conc=edt", cover: "petal-talk", tint: "#f2b8c6" },
  { id: "extrait", name: "Extrait de Parfum", blurb: "The most concentrated. One roll lasts the night.", href: "/shop?conc=extrait", cover: "red-flag", tint: "#dd2630" },
  { id: "signature", name: "Signature Collection", blurb: "Eau de parfum in heavy glass flacons.", href: "/collections/signature", cover: "sweet-trouble", tint: "#e0a46a" },
  { id: "luxury", name: "Luxury Collection", blurb: "Faceted glass and the deepest extraits.", href: "/collections/luxury", cover: "velvet-crown", tint: "#a3202e" },
  { id: "gifts", name: "Gift Sets", blurb: "Already wrapped in black.", href: "/collections/gift-sets", cover: "flag-trio", tint: "#dd2630" },
  { id: "discovery", name: "Discovery Sets", blurb: "Five minis. Find your keeper.", href: "/collections/discovery-sets", cover: "flag-discovery", tint: "#e8c26a" },
  { id: "limited", name: "Limited Edition", blurb: "Small batches. Then gone.", href: "/collections/limited", cover: "pearl-menace", tint: "#efe3cf" },
  { id: "best", name: "Best Sellers", blurb: "What everyone keeps reordering.", href: "/shop?list=best", cover: "sweet-trouble", tint: "#ff8a5c" },
  { id: "new", name: "New Arrivals", blurb: "Fresh warnings, just in.", href: "/shop?list=new", cover: "citrus-riot", tint: "#f2d45a" },
  { id: "trending", name: "Trending Fragrances", blurb: "The ones everyone is asking about.", href: "/shop?list=trending", cover: "red-flag", tint: "#e0242c" },
];

export const CATEGORIES: Category[] = CATEGORY_DEFS.map((c) => ({ ...c, wash: wash(c.tint, 0.78) }));

const counters: Record<string, (p: ProductSummary) => boolean> = {
  women: (p) => p.kind === "fragrance" && p.gender === "women",
  men: (p) => p.kind === "fragrance" && p.gender === "men",
  unisex: (p) => p.kind === "fragrance" && p.gender === "unisex",
  edp: (p) => p.concentration === "Eau de Parfum" && p.kind === "fragrance",
  edt: (p) => p.concentration === "Eau de Toilette" && p.kind === "fragrance",
  extrait: (p) => p.concentration === "Extrait de Parfum" && p.kind === "fragrance",
  best: (p) => p.isBestseller,
  new: (p) => p.isNew,
  trending: (p) => p.isTrending,
};

/** How many products a category holds. */
export function categoryCount(c: Category): number {
  const fn = counters[c.id];
  if (fn) return PRODUCTS.filter(fn).length;
  const col = COLLECTIONS.find((x) => x.id === c.href.split("/").pop());
  return col ? col.productIds.length : 0;
}
