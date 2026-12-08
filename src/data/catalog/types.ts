import type { VialSpec } from "@/components/three/vial-spec";
import type { Concentration, FamilyId, Gender, LineId, MoodId, ProductKind } from "./taxonomy";

/** An image of a product: either real photography or a render of the 3D model. */
export interface ProductImage {
  src: string;
  alt: string;
  w: number;
  h: number;
}

export interface VariantOption {
  id: string;
  label: string;
  /** shown under the label, e.g. "Roll-on" */
  format?: string;
  /** millilitres, used to scale the 3D model */
  ml: number;
  /** added to the base price */
  priceDelta?: number;
  /** units in stock for this option (defaults to the product's stock) */
  stock?: number;
}
export interface VariantGroup {
  id: string;
  label: string;
  options: VariantOption[];
}

export interface SetItem {
  /** product id of the fragrance */
  id: string;
  qty: number;
  /** what the customer gets of it, e.g. "10 ml roll-on" or "5 ml mini" */
  size: string;
}

export interface NotePyramid {
  top: string[];
  heart: string[];
  base: string[];
}

/** Everything a listing, card, search result or cart line needs. Kept small on purpose. */
export interface ProductSummary {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  kind: ProductKind;
  gender: Gender;
  line: LineId;
  /** "Roll-on", "Spray" or "Set": the format line shown on cards */
  format: string;
  /** for sets: the fragrances inside */
  contains?: SetItem[];
  /** for sets: what the fragrances inside would cost bought one by one (PKR) */
  bundleValue?: number;
  /** first entry is the primary family */
  families: FamilyId[];
  moods: MoodId[];
  concentration: Concentration;
  /** 1 (whisper) to 5 (unmissable) */
  intensity: 1 | 2 | 3 | 4 | 5;
  longevity: string;
  sillage: string;
  notes: NotePyramid;
  /** PKR, starting price (smallest size) */
  price: number;
  salePrice?: number;
  stock: number;
  popularity: number;
  /** ISO date the fragrance went on sale */
  createdAt: string;
  isNew: boolean;
  isBestseller: boolean;
  isTrending: boolean;
  isLimited: boolean;
  /** colour of the liquid (UI accents, glow) */
  tint: string;
  /** the same colour as a pale, warm wash: the backdrop of the product's tile and studio render */
  wash: string;
  /** colour of the small print on the bottle */
  accent: string;
  /** the card image: a studio render of the vial */
  image: ProductImage;
  vial: VialSpec;
  variants?: VariantGroup;
  collections: string[];
}

export interface Spec {
  label: string;
  value: string;
}

/** The long-form content for a product page. */
export interface ProductDetail extends ProductSummary {
  sku: string;
  description: string;
  story: string;
  highlights: string[];
  howToWear: string[];
  specs: Spec[];
  /** extra pictures for the gallery (real photography where it exists) */
  gallery: ProductImage[];
  care: string;
}

/** A curated group of products as the storefront sees it (active products only). */
export interface Collection {
  id: string;
  name: string;
  blurb: string;
  /** a longer line for the collection page and menus */
  tagline: string;
  productIds: string[];
  /** the product shown on the collection's tile (its studio render) */
  cover: string;
  /** background glow of the tile */
  tint: string;
  /** pale version of the tint, for tile backgrounds */
  wash: string;
}

/**
 * Shop categories: the tiles on the home page, the menu overlay and the mega menu. Each one is a plain link into the
 * shop (a filter) or into a collection, with a cover fragrance whose picture is shown on the tile.
 */
export interface Category {
  id: string;
  name: string;
  blurb: string;
  href: string;
  /** product id whose picture sits on the tile */
  cover: string;
  tint: string;
  /** pale version of the tint, for tile backgrounds */
  wash: string;
  /** how many products it holds right now */
  count: number;
}
