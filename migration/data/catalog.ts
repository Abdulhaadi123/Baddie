import { IMAGE_ALT, SIZE_OPTIONS, type SizedLine } from "@/data/catalog/sizes";
import { slugify } from "@/lib/slug";
import { DEFAULT_CARE } from "@/server/catalog/views";
import { deriveSetAttributes } from "@/server/catalog/derive";
import type { CategoryRecord, CollectionRecord, ProductRecord } from "@/server/db/schema";
import { CATEGORY_DEFS } from "./categories";
import { COLLECTION_DEFS } from "./collections";
import { FLAG_DEFS } from "./products";
import { MORE_DEFS } from "./products-more";
import { SET_DEFS } from "./sets";
import type { ProductDef, SetDef } from "./types";

/** Seed dates are measured from here so a fresh database always looks the same. */
const EPOCH = Date.UTC(2026, 11, 1);
const DAY = 86_400_000;
const when = (days: number) => new Date(EPOCH - days * DAY).toISOString();

const fragrance = (d: ProductDef, index: number): ProductRecord => {
  const slug = slugify(d.name);
  const days = d.days ?? 60;
  const pop = d.pop ?? 50;
  const line = d.line as SizedLine;
  const stock = d.stock ?? 20;
  // limited editions are offered in one size fewer, so the sample catalogue shows both cases
  const all = SIZE_OPTIONS[line];
  const sizes = d.limited ? all.slice(0, Math.max(1, all.length - 1)) : all;
  return {
    id: d.id,
    slug,
    status: "active",
    kind: "fragrance",
    line: d.line,
    gender: d.gender,
    name: d.name,
    tagline: d.tag,
    concentration: d.conc ?? "Extrait de Parfum",
    families: d.families,
    moods: d.moods,
    intensity: d.intensity,
    longevity: d.longevity,
    sillage: d.sillage,
    notes: d.notes,
    price: d.price,
    salePrice: d.sale && d.sale < d.price ? d.sale : null,
    stock,
    variants: sizes.map((o) => ({ ...o, stock })),
    contains: [],
    popularity: pop,
    isNew: days <= 30,
    isBestseller: pop >= 85,
    isTrending: d.trending === true,
    isLimited: d.limited === true,
    tint: d.liquid,
    accent: d.accent,
    nameColor: d.nameColor ?? null,
    trim: d.trim ?? null,
    image: { src: `products/${slug}.png`, alt: `${d.name} ${IMAGE_ALT[d.line]}`, w: 900, h: 1200 },
    gallery: d.photos ?? [],
    sku: `BD-${1001 + index}`,
    description: d.desc,
    story: d.story,
    howToWear: d.wear,
    care: DEFAULT_CARE,
    highlights: [],
    sortOrder: index,
    createdAt: when(days),
    updatedAt: when(days),
  };
};

const set = (d: SetDef, index: number, offset: number, members: Map<string, ProductRecord>): ProductRecord => {
  const slug = slugify(d.name);
  const days = d.days ?? 60;
  const pop = d.pop ?? 50;
  const derived = deriveSetAttributes(d.contains.map((c) => members.get(c.id)).filter((m): m is ProductRecord => !!m));
  const first = members.get(d.contains[0]?.id ?? "");
  return {
    id: d.id,
    slug,
    status: "active",
    kind: d.kind,
    line: "set",
    gender: d.gender,
    name: d.name,
    tagline: d.tag,
    concentration: derived.concentration,
    families: derived.families,
    moods: derived.moods,
    intensity: derived.intensity,
    longevity: "Varies by fragrance",
    sillage: "Varies",
    notes: derived.notes,
    price: d.price,
    salePrice: d.sale && d.sale < d.price ? d.sale : null,
    stock: d.stock ?? 20,
    variants: [],
    contains: d.contains,
    popularity: pop,
    isNew: days <= 30,
    isBestseller: pop >= 85,
    isTrending: d.trending === true,
    isLimited: d.limited === true,
    tint: first?.tint ?? d.accent,
    accent: d.accent,
    nameColor: null,
    trim: null,
    image: { src: `products/${slug}.png`, alt: `${d.name}: ${d.contains.length} BADDIE fragrances in a matte black carton`, w: 900, h: 1200 },
    gallery: [],
    sku: `BD-S${String(index + 1).padStart(2, "0")}`,
    description: d.desc,
    story: d.story,
    howToWear: d.wear,
    care: DEFAULT_CARE,
    highlights: [],
    sortOrder: offset + index,
    createdAt: when(days),
    updatedAt: when(days),
  };
};

export function seedProducts(): ProductRecord[] {
  const defs = [...FLAG_DEFS, ...MORE_DEFS];
  const fragrances = defs.map(fragrance);
  const byId = new Map(fragrances.map((p) => [p.id, p]));
  return [...fragrances, ...SET_DEFS.map((d, i) => set(d, i, fragrances.length, byId))];
}

const SEEDED_AT = new Date(EPOCH).toISOString();

export const seedCollections = (): CollectionRecord[] =>
  COLLECTION_DEFS.map((c, i) => ({ ...c, active: true, sortOrder: i, createdAt: SEEDED_AT, updatedAt: SEEDED_AT }));

export const seedCategories = (): CategoryRecord[] =>
  CATEGORY_DEFS.map((c, i) => ({ ...c, active: true, sortOrder: i, createdAt: SEEDED_AT, updatedAt: SEEDED_AT }));
