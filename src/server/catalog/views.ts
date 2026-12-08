import { IMAGE_ALT, PRINT_SIZE, type SizedLine } from "@/data/catalog/sizes";
import { FAMILIES, GENDERS, LINES, type LineId } from "@/data/catalog/taxonomy";
import type { Category, Collection, ProductDetail, ProductSummary, Spec } from "@/data/catalog/types";
import type { VialSpec } from "@/components/three/vial-spec";
import { wash } from "@/lib/color";
import type { CategoryRecord, CollectionRecord, ProductRecord } from "../db/schema";
import { deriveSetAttributes } from "./derive";

/**
 * Turns stored records into what the storefront shows. These are pure functions (no database, no framework), which is
 * why they are easy to test and why a different storage adapter changes nothing here.
 */

const lineInfo = (id: LineId) => LINES.find((l) => l.id === id)!;
const familyName = (id: string) => FAMILIES.find((f) => f.id === id)?.name ?? id;
const genderLabel = (id: string) => GENDERS.find((g) => g.id === id)?.title ?? id;

export const DEFAULT_CARE = "Store away from direct sunlight and heat. Keep the cap closed. Apply to clean, moisturised skin.";

const DEFAULT_HIGHLIGHTS: Record<SizedLine, string[]> = {
  flag: ["Pocket-sized roll-on, no spray, no waste", "Matte black sleeve, chrome cap and amber glass", "Matte black box with the BADDIE stencil"],
  signature: ["Heavy glass flacon with a black stencil label", "Eau de parfum strength, built for the full day", "Matte black box with the BADDIE stencil"],
  luxury: ["Faceted glass with a gold-finish crown", "Extrait concentration: the deepest we make", "Presented in a matte black BADDIE carton"],
  toilette: ["Tall glass column, light and easy to reapply", "Eau de toilette: bright, clean, everyday", "Matte black box with the BADDIE stencil"],
};

/** Units on the shelf across every size (or the product's own stock when it has no sizes). */
export const totalStock = (p: Pick<ProductRecord, "variants" | "stock">): number =>
  p.variants.length ? p.variants.reduce((n, v) => n + Math.max(0, v.stock ?? 0), 0) : Math.max(0, p.stock);

function fragranceVial(p: ProductRecord): VialSpec {
  const [first, ...rest] = p.name.toUpperCase().split(" ");
  const line = p.line as SizedLine;
  return {
    name: [first, rest.join(" ") || ""],
    liquid: p.tint,
    accent: p.accent,
    nameColor: p.nameColor ?? undefined,
    concentration: p.concentration.toUpperCase(),
    shape: lineInfo(p.line).bottle as VialSpec["shape"],
    trim: p.trim ?? undefined,
    size: PRINT_SIZE[line] || undefined,
  };
}

function image(p: ProductRecord): ProductSummary["image"] {
  if (p.image) return p.image;
  // No picture on file: an empty src tells the storefront to draw the bottle from its specification instead.
  return { src: "", alt: `${p.name} ${IMAGE_ALT[p.line]}`, w: 900, h: 1200 };
}

/** What the fragrances inside a gift set would cost bought one by one. Discovery sets (minis) make no saving claim. */
function bundleValue(p: ProductRecord, byId: Map<string, ProductRecord>): number | undefined {
  if (p.kind !== "gift-set") return undefined;
  let sum = 0;
  for (const c of p.contains) {
    const member = byId.get(c.id);
    const option = member?.variants.find((o) => o.ml === Number.parseInt(c.size, 10));
    if (!member || !option) return undefined;
    sum += ((member.salePrice ?? member.price) + (option.priceDelta ?? 0)) * c.qty;
  }
  return sum;
}

export interface SummaryOptions {
  /** include products that are not on sale yet (admin previews) */
  includeInactive?: boolean;
}

/** The storefront's view of the whole catalogue. Sets are built from their members, so members come first. */
export function buildSummaries(products: ProductRecord[], collections: CollectionRecord[], options: SummaryOptions = {}): ProductSummary[] {
  const visible = options.includeInactive ? products : products.filter((p) => p.status === "active");
  const byId = new Map(products.map((p) => [p.id, p]));
  const collectionsOf = (id: string) => collections.filter((c) => c.active && c.productIds.includes(id)).map((c) => c.id);
  const summaries = new Map<string, ProductSummary>();

  const common = (p: ProductRecord) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    tagline: p.tagline,
    kind: p.kind,
    gender: p.gender,
    line: p.line,
    price: p.price,
    salePrice: p.salePrice && p.salePrice < p.price ? p.salePrice : undefined,
    stock: totalStock(p),
    popularity: p.popularity,
    createdAt: p.createdAt,
    isNew: p.isNew,
    isBestseller: p.isBestseller,
    isTrending: p.isTrending,
    isLimited: p.isLimited,
    accent: p.accent,
    image: image(p),
    collections: collectionsOf(p.id),
  });

  for (const p of visible.filter((x) => x.kind === "fragrance")) {
    summaries.set(p.id, {
      ...common(p),
      format: lineInfo(p.line).format,
      families: p.families,
      moods: p.moods,
      concentration: p.concentration,
      intensity: p.intensity,
      longevity: p.longevity,
      sillage: p.sillage,
      notes: p.notes,
      tint: p.tint,
      wash: wash(p.tint),
      vial: fragranceVial(p),
      variants: p.variants.length ? { id: "size", label: "Size", options: p.variants } : undefined,
    });
  }

  for (const p of visible.filter((x) => x.kind !== "fragrance")) {
    const members = p.contains.map((c) => byId.get(c.id)).filter((m): m is ProductRecord => !!m);
    const derived = deriveSetAttributes(members);
    const first = members[0];
    const tint = first?.tint ?? p.tint;
    summaries.set(p.id, {
      ...common(p),
      format: p.kind === "gift-set" ? "Gift set" : "Discovery set",
      contains: p.contains,
      bundleValue: bundleValue(p, byId),
      families: derived.families,
      moods: derived.moods,
      concentration: derived.concentration,
      intensity: derived.intensity,
      longevity: "Varies by fragrance",
      sillage: "Varies",
      notes: derived.notes,
      tint,
      wash: wash(tint),
      image: { ...image(p), alt: p.image ? p.image.alt : `${p.name}: ${p.contains.length} BADDIE fragrances in a matte black carton` },
      vial: {
        name: [p.name.toUpperCase().replace(/^THE /, ""), ""],
        liquid: tint,
        accent: p.accent,
        concentration: p.kind === "gift-set" ? "GIFT SET" : "DISCOVERY SET",
        shape: "set",
        items: members.map((m) => fragranceVial(m)),
      },
    });
  }

  // keep the admin's own ordering (sortOrder, then name) for everything that has no other sort
  const order = new Map(products.map((p) => [p.id, p.sortOrder]));
  return [...summaries.values()].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0) || a.name.localeCompare(b.name));
}

/** The long-form content of a product page. */
export function buildDetail(p: ProductRecord, summary: ProductSummary, byId: Map<string, ProductRecord>): ProductDetail {
  const specs: Spec[] =
    p.kind === "fragrance"
      ? [
          { label: "Concentration", value: summary.concentration },
          {
            label: "Format",
            value: p.line === "flag" && p.variants.length === 1 ? "Roll-on (10 ml)" : `${lineInfo(p.line).format}${p.variants.length ? ` (${p.variants.map((o) => o.ml).join(" / ")} ml)` : ""}`,
          },
          { label: "For", value: genderLabel(p.gender) },
          { label: "Family", value: summary.families.map(familyName).join(" · ") },
          { label: "Longevity", value: summary.longevity },
          { label: "Sillage", value: summary.sillage },
          { label: "SKU", value: p.sku },
        ]
      : [
          { label: "Type", value: p.kind === "gift-set" ? "Gift set" : "Discovery set" },
          { label: "Contains", value: p.contains.map((c) => `${c.qty > 1 ? `${c.qty} × ` : ""}${byId.get(c.id)?.name ?? c.id} (${c.size})`).join(", ") },
          { label: "Packaging", value: "Matte black BADDIE carton" },
          { label: "For", value: genderLabel(p.gender) },
          { label: "SKU", value: p.sku },
        ];

  // optional facts left blank in the admin are left out of the page rather than shown as empty rows
  const filledSpecs = specs.filter((s) => s.value.trim());
  const count = p.contains.reduce((n, c) => n + c.qty, 0);
  const highlights = p.highlights.length
    ? p.highlights
    : p.kind === "fragrance"
      ? [
          `${summary.concentration}, ${p.line === "toilette" ? "made to be reapplied" : "built to last"}`,
          ...(summary.longevity ? [`${summary.longevity} typical wear`] : []),
          ...(DEFAULT_HIGHLIGHTS[p.line as SizedLine] ?? []),
        ]
      : [
          `${count} fragrances in one carton`,
          summary.bundleValue && summary.bundleValue > summary.price ? `Worth Rs ${summary.bundleValue.toLocaleString("en-PK")} bought separately` : "Everything in one order",
          p.kind === "gift-set" ? "Ready to give: the carton is the wrapping" : "Wear each for a day, then find your keeper",
        ];

  return { ...summary, sku: p.sku, description: p.description, story: p.story, highlights, howToWear: p.howToWear, specs: filledSpecs, gallery: p.gallery, care: p.care || DEFAULT_CARE };
}

/* ------------------------------------------------------------------------------------------ collections and categories */

export function buildCollections(collections: CollectionRecord[], visibleIds: Set<string>): Collection[] {
  return collections
    .filter((c) => c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((c) => {
      const productIds = c.productIds.filter((id) => visibleIds.has(id));
      return {
        id: c.id,
        name: c.name,
        blurb: c.blurb,
        tagline: c.tagline,
        productIds,
        cover: visibleIds.has(c.cover) ? c.cover : (productIds[0] ?? c.cover),
        tint: c.tint,
        wash: wash(c.tint, 0.78),
      };
    });
}

/**
 * How many products a category tile holds. A tile that links to a collection counts that collection; one that links to a
 * shop filter counts the products the filter would show.
 */
export function categoryCount(href: string, products: ProductSummary[], collections: Collection[]): number {
  const collection = /^\/collections\/([^/?#]+)/.exec(href);
  if (collection) return collections.find((c) => c.id === collection[1])?.productIds.length ?? 0;
  const q = new URL(href, "https://x.invalid").searchParams;
  const list = (k: string) => (q.get(k) ?? "").split(",").filter(Boolean);
  const genders = list("gender");
  const concs = list("conc");
  const concId = (c: string) => (c === "Extrait de Parfum" ? "extrait" : c === "Eau de Parfum" ? "edp" : "edt");
  const kinds = list("kind");
  const lst = q.get("list");
  return products.filter((p) => {
    if (genders.length && (p.kind !== "fragrance" || !genders.includes(p.gender))) return false;
    if (concs.length && (p.kind !== "fragrance" || !concs.includes(concId(p.concentration)))) return false;
    if (kinds.length && !kinds.includes(p.kind)) return false;
    if (lst === "best" && !p.isBestseller) return false;
    if (lst === "new" && !p.isNew) return false;
    if (lst === "trending" && !p.isTrending) return false;
    return true;
  }).length;
}

export function buildCategories(categories: CategoryRecord[], products: ProductSummary[], collections: Collection[]): Category[] {
  const visible = new Set(products.map((p) => p.id));
  return categories
    .filter((c) => c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((c) => ({
      id: c.id,
      name: c.name,
      blurb: c.blurb,
      href: c.href,
      cover: visible.has(c.cover) ? c.cover : (products[0]?.id ?? c.cover),
      tint: c.tint,
      wash: wash(c.tint, 0.78),
      count: categoryCount(c.href, products, collections),
    }));
}
