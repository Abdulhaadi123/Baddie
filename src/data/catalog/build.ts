import { wash } from "@/lib/color";
import type { VialSpec } from "@/components/three/vial-spec";
import { COLLECTIONS } from "./collections";
import { FLAG_DEFS } from "./products";
import { MORE_DEFS } from "./products-more";
import { SET_DEFS } from "./sets";
import { FAMILIES, GENDERS, LINES, type Concentration, type FamilyId, type LineId, type MoodId } from "./taxonomy";
import type { ProductDef, ProductDetail, ProductSummary, SetDef, Spec, VariantGroup, VariantOption } from "./types";

/** Catalogue dates are measured from here so builds are repeatable. */
const EPOCH = Date.UTC(2026, 11, 1);
const DAY = 86_400_000;

const kebab = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['"’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

type SizedLine = Exclude<LineId, "set">;

/**
 * Sizes each line is offered in (sample prices, added to the product's starting price). The 10 ml roll-on is the real
 * format from the photography; every other size is a placeholder to demonstrate size selection, pricing and stock.
 */
export const SIZE_OPTIONS: Record<SizedLine, VariantOption[]> = {
  flag: [
    { id: "10ml", label: "10 ml", format: "Roll-on", ml: 10, priceDelta: 0 },
    { id: "30ml", label: "30 ml", format: "Travel spray", ml: 30, priceDelta: 4200 },
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 7200 },
  ],
  signature: [
    { id: "30ml", label: "30 ml", format: "Spray", ml: 30, priceDelta: 0 },
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 3800 },
    { id: "100ml", label: "100 ml", format: "Spray", ml: 100, priceDelta: 8400 },
  ],
  luxury: [
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 0 },
    { id: "100ml", label: "100 ml", format: "Spray", ml: 100, priceDelta: 9500 },
  ],
  toilette: [
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 0 },
    { id: "100ml", label: "100 ml", format: "Spray", ml: 100, priceDelta: 2800 },
  ],
};
/** Back-compat: the size group of the signature roll-on line. */
export const SIZES: VariantGroup = { id: "size", label: "Size", options: SIZE_OPTIONS.flag };

const PRINT_SIZE: Record<SizedLine, string> = { flag: "", signature: "50 ML", luxury: "50 ML", toilette: "100 ML" };

const IMAGE_ALT: Record<LineId, string> = {
  flag: "extrait de parfum roll-on in matte black with a chrome cap",
  signature: "eau de parfum in a heavy glass flacon with a black stencil label",
  luxury: "extrait de parfum in a faceted glass bottle with a gold crown",
  toilette: "eau de toilette in a tall glass column with a black stencil label",
  set: "BADDIE set in a matte black carton",
};

const lineInfo = (id: LineId) => LINES.find((l) => l.id === id)!;

function vialSpec(d: ProductDef): VialSpec {
  const [a, ...rest] = d.name.toUpperCase().split(" ");
  const line = d.line as SizedLine;
  return {
    name: [a, rest.join(" ") || ""],
    liquid: d.liquid,
    accent: d.accent,
    nameColor: d.nameColor,
    concentration: (d.conc ?? "Extrait de Parfum").toUpperCase(),
    shape: lineInfo(d.line).bottle as VialSpec["shape"],
    trim: d.trim,
    size: PRINT_SIZE[line] || undefined,
  };
}

function summarise(d: ProductDef): ProductSummary {
  const slug = kebab(d.name);
  const days = d.days ?? 60;
  const pop = d.pop ?? 50;
  const sale = d.sale && d.sale < d.price ? d.sale : undefined;
  const line = d.line as SizedLine;
  // limited editions are offered in one size fewer, so the sample catalogue shows both cases
  const all = SIZE_OPTIONS[line];
  const options = d.limited ? all.slice(0, Math.max(1, all.length - 1)) : all;
  const variants: VariantGroup = { id: "size", label: "Size", options };
  return {
    id: d.id,
    slug,
    name: d.name,
    tagline: d.tag,
    kind: "fragrance",
    gender: d.gender,
    line: d.line,
    format: lineInfo(d.line).format,
    families: d.families,
    moods: d.moods,
    concentration: d.conc ?? "Extrait de Parfum",
    intensity: d.intensity,
    longevity: d.longevity,
    sillage: d.sillage,
    notes: d.notes,
    price: d.price,
    salePrice: sale,
    stock: d.stock ?? 20,
    popularity: pop,
    createdAt: new Date(EPOCH - days * DAY).toISOString().slice(0, 10),
    isNew: days <= 30,
    isBestseller: pop >= 85,
    isTrending: d.trending === true,
    isLimited: d.limited === true,
    tint: d.liquid,
    wash: wash(d.liquid),
    accent: d.accent,
    image: { src: `/products/${slug}.png`, alt: `${d.name} ${IMAGE_ALT[d.line]}`, w: 900, h: 1200 },
    vial: vialSpec(d),
    variants,
    collections: COLLECTIONS.filter((c) => c.productIds.includes(d.id)).map((c) => c.id),
  };
}

const FRAGRANCE_DEFS: ProductDef[] = [...FLAG_DEFS, ...MORE_DEFS];
const FRAGRANCES: ProductSummary[] = FRAGRANCE_DEFS.map(summarise);
const BY_ID: Record<string, ProductSummary> = Object.fromEntries(FRAGRANCES.map((p) => [p.id, p]));

const top = <T extends string>(lists: T[][], n: number): T[] => {
  const count = new Map<T, number>();
  lists.flat().forEach((x) => count.set(x, (count.get(x) ?? 0) + 1));
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
};

/**
 * What the full-size fragrances in a gift set would cost bought one by one. Discovery sets (minis) have no comparable
 * single price, so they make no saving claim.
 */
function bundleValue(d: SetDef): number | undefined {
  if (d.kind !== "gift-set") return undefined;
  let sum = 0;
  for (const c of d.contains) {
    const p = BY_ID[c.id];
    const opt = p?.variants?.options.find((o) => o.ml === Number.parseInt(c.size, 10));
    if (!p || !opt) return undefined;
    sum += ((p.salePrice ?? p.price) + (opt.priceDelta ?? 0)) * c.qty;
  }
  return sum;
}

function summariseSet(d: SetDef): ProductSummary {
  const slug = kebab(d.name);
  const members = d.contains.map((c) => BY_ID[c.id]).filter(Boolean);
  const days = d.days ?? 60;
  const pop = d.pop ?? 50;
  const conc = top<Concentration>(members.map((m) => [m.concentration]), 1)[0] ?? "Extrait de Parfum";
  const specs: VialSpec[] = members.map((m) => m.vial);
  const first = members[0];
  const merge = (k: "top" | "heart" | "base") => [...new Set(members.flatMap((m) => m.notes[k]))].slice(0, 6);
  return {
    id: d.id,
    slug,
    name: d.name,
    tagline: d.tag,
    kind: d.kind,
    gender: d.gender,
    line: "set",
    format: d.kind === "gift-set" ? "Gift set" : "Discovery set",
    contains: d.contains,
    bundleValue: bundleValue(d),
    families: top<FamilyId>(members.map((m) => m.families), 2),
    moods: top<MoodId>(members.map((m) => m.moods), 2),
    concentration: conc,
    intensity: Math.max(...members.map((m) => m.intensity)) as ProductSummary["intensity"],
    longevity: "Varies by fragrance",
    sillage: "Varies",
    notes: { top: merge("top"), heart: merge("heart"), base: merge("base") },
    price: d.price,
    salePrice: d.sale && d.sale < d.price ? d.sale : undefined,
    stock: d.stock ?? 20,
    popularity: pop,
    createdAt: new Date(EPOCH - days * DAY).toISOString().slice(0, 10),
    isNew: days <= 30,
    isBestseller: pop >= 85,
    isTrending: d.trending === true,
    isLimited: d.limited === true,
    tint: first?.tint ?? d.accent,
    wash: wash(first?.tint ?? d.accent),
    accent: d.accent,
    image: { src: `/products/${slug}.png`, alt: `${d.name}: ${d.contains.length} BADDIE fragrances in a matte black carton`, w: 900, h: 1200 },
    vial: {
      name: [d.name.toUpperCase().replace(/^THE /, ""), ""],
      liquid: first?.tint ?? d.accent,
      accent: d.accent,
      concentration: d.kind === "gift-set" ? "GIFT SET" : "DISCOVERY SET",
      shape: "set",
      items: specs,
    },
    collections: COLLECTIONS.filter((c) => c.productIds.includes(d.id)).map((c) => c.id),
  };
}

const SETS: ProductSummary[] = SET_DEFS.map(summariseSet);

export const PRODUCTS: ProductSummary[] = [...FRAGRANCES, ...SETS];
export const PRODUCT_BY_ID: Record<string, ProductSummary> = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
export const PRODUCT_BY_SLUG: Record<string, ProductSummary> = Object.fromEntries(PRODUCTS.map((p) => [p.slug, p]));

const familyName = (id: string) => FAMILIES.find((f) => f.id === id)?.name ?? id;
const genderLabel = (id: string) => GENDERS.find((g) => g.id === id)?.title ?? id;
const CARE = "Store away from direct sunlight and heat. Keep the cap closed. Apply to clean, moisturised skin.";

const HIGHLIGHTS: Record<SizedLine, string[]> = {
  flag: ["Pocket-sized roll-on, no spray, no waste", "Matte black sleeve, chrome cap and amber glass", "Matte black box with the BADDIE stencil"],
  signature: ["Heavy glass flacon with a black stencil label", "Eau de parfum strength, built for the full day", "Matte black box with the BADDIE stencil"],
  luxury: ["Faceted glass with a gold-finish crown", "Extrait concentration: the deepest we make", "Presented in a matte black BADDIE carton"],
  toilette: ["Tall glass column, light and easy to reapply", "Eau de toilette: bright, clean, everyday", "Matte black box with the BADDIE stencil"],
};

function fragranceDetail(d: ProductDef, index: number): ProductDetail {
  const s = PRODUCT_BY_ID[d.id];
  const line = d.line as SizedLine;
  const sizes = s.variants!.options;
  const sku = `BD-${1001 + index}`;
  const specs: Spec[] = [
    { label: "Concentration", value: s.concentration },
    { label: "Format", value: line === "flag" ? "Roll-on (10 ml)" : `${lineInfo(line).format} (${sizes.map((o) => o.ml).join(" / ")} ml)` },
    { label: "For", value: genderLabel(s.gender) },
    { label: "Family", value: s.families.map(familyName).join(" · ") },
    { label: "Longevity", value: s.longevity },
    { label: "Sillage", value: s.sillage },
    { label: "SKU", value: sku },
  ];
  return {
    ...s,
    sku,
    description: d.desc,
    story: d.story,
    highlights: [`${s.concentration}, ${line === "toilette" ? "made to be reapplied" : "built to last"}`, `${s.longevity} typical wear`, ...HIGHLIGHTS[line]],
    howToWear: d.wear,
    specs,
    gallery: d.photos ?? [],
    care: CARE,
  };
}

function setDetail(d: SetDef, index: number): ProductDetail {
  const s = PRODUCT_BY_ID[d.id];
  const count = d.contains.reduce((n, c) => n + c.qty, 0);
  const sku = `BD-S${String(index + 1).padStart(2, "0")}`;
  const specs: Spec[] = [
    { label: "Type", value: d.kind === "gift-set" ? "Gift set" : "Discovery set" },
    { label: "Contains", value: d.contains.map((c) => `${c.qty > 1 ? `${c.qty} × ` : ""}${BY_ID[c.id]?.name} (${c.size})`).join(", ") },
    { label: "Packaging", value: "Matte black BADDIE carton" },
    { label: "For", value: genderLabel(s.gender) },
    { label: "SKU", value: sku },
  ];
  return {
    ...s,
    sku,
    description: d.desc,
    story: d.story,
    highlights: [
      `${count} fragrances in one carton`,
      s.bundleValue && s.bundleValue > s.price ? `Worth Rs ${s.bundleValue.toLocaleString("en-PK")} bought separately` : "Everything in one order",
      d.kind === "gift-set" ? "Ready to give: the carton is the wrapping" : "Wear each for a day, then find your keeper",
    ],
    howToWear: d.wear,
    specs,
    gallery: [],
    care: CARE,
  };
}

const DETAILS: ProductDetail[] = [...FRAGRANCE_DEFS.map(fragranceDetail), ...SET_DEFS.map(setDetail)];
const DETAIL_BY_SLUG: Record<string, ProductDetail> = Object.fromEntries(DETAILS.map((d) => [d.slug, d]));

/** Full product page content. */
export function getProductDetail(slug: string): ProductDetail | undefined {
  return DETAIL_BY_SLUG[slug];
}

export function getAllDetails(): ProductDetail[] {
  return DETAILS;
}

/** Dev-time sanity checks: no duplicate ids/slugs, valid collection ids and set contents. Returns problems. */
export function validateCatalog(): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const ids = new Set<string>();
  for (const p of PRODUCTS) {
    if (slugs.has(p.slug)) problems.push(`duplicate slug ${p.slug}`);
    if (ids.has(p.id)) problems.push(`duplicate id ${p.id}`);
    slugs.add(p.slug);
    ids.add(p.id);
  }
  for (const col of COLLECTIONS) {
    if (!PRODUCT_BY_ID[col.cover]) problems.push(`collection ${col.id}: unknown cover ${col.cover}`);
    for (const id of col.productIds) if (!PRODUCT_BY_ID[id]) problems.push(`collection ${col.id}: unknown product ${id}`);
  }
  for (const s of SET_DEFS) for (const c of s.contains) if (!BY_ID[c.id]) problems.push(`set ${s.id}: unknown product ${c.id}`);
  return problems;
}
