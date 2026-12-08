import "server-only";
import * as z from "zod";
import { CONCENTRATIONS, FAMILIES, GENDERS, KINDS, LINES, MOODS } from "@/data/catalog/taxonomy";
import type { FormState } from "@/lib/form-state";
import { slugify } from "@/lib/slug";
import { PRODUCT_STATUSES, TRIMS, type ProductInput } from "@/server/services/admin/catalog";
import { flag, jsonField as json, listField as items, many, optionalWhole, parse, text, whole, type FormObject } from "./form";

/**
 * The product form, as the browser sends it, turned into a `ProductInput`. It lives apart from the Server Action so that
 * it can be tested on its own: the tests post the same field names the form uses (a blank sale price, the sizes as JSON, and so on).
 */

const id = z.string().min(1).max(60);
const ids = <T extends readonly { id: string }[]>(list: T) => list.map((x) => x.id) as [string, ...string[]];
const colour = (label: string) => z.string({ error: `Choose ${label}.` }).trim().regex(/^#[0-9a-fA-F]{6}$/, `Choose ${label}.`);

const int = (label: string, min: number, max: number) => z.number({ error: `${label} must be a number.` }).int(`${label} must be a whole number.`).min(min, `${label} cannot be below ${min}.`).max(max, `${label} cannot be above ${max}.`);

const pictureSchema = z.object({
  src: z.string().trim().min(1).max(200),
  alt: z.string().trim().max(200).default(""),
  w: int("The picture width", 1, 20000),
  h: int("The picture height", 1, 20000),
});

const sizeRow = z.object({
  id: z.string().trim().toLowerCase().min(1, "Every size needs a code.").max(20, "A size code can have at most 20 characters."),
  label: z.string().trim().min(1, "Every size needs a name, like “10 ml”.").max(30, "A size name can have at most 30 characters."),
  format: z.string().trim().max(30, "A size's format can have at most 30 characters.").default(""),
  ml: int("The millilitres", 1, 5000),
  priceDelta: int("A size's extra price", 0, 1_000_000).default(0),
  stock: int("A size's stock", 0, 100_000).default(0),
});

const contentRow = z.object({
  id: z.string().trim().min(1, "Choose a fragrance for each row.").max(60),
  qty: int("A quantity", 1, 20),
  size: z.string().trim().min(1, "Say which size goes in the set, like “10 ml roll-on”.").max(40, "The size description can have at most 40 characters."),
});

const productSchema = z.object({
  id: id.optional(),
  name: text("the name", { min: 2, max: 60 }),
  slug: text("the web address", { max: 60 }),
  status: z.enum(ids(PRODUCT_STATUSES), { error: "Choose a status." }),
  kind: z.enum(ids(KINDS), { error: "Choose what kind of product it is." }),
  line: z.enum(ids(LINES), { error: "Choose a line." }),
  gender: z.enum(ids(GENDERS), { error: "Choose who it is for." }),
  concentration: z.enum(CONCENTRATIONS, { error: "Choose a concentration." }),
  tagline: text("the tagline", { max: 120 }),
  sku: text("the SKU", { max: 40 }),
  price: whole("the price", { min: 1, max: 1_000_000 }),
  salePrice: optionalWhole("the sale price", { min: 1, max: 1_000_000 }),
  stock: optionalWhole("the stock", { min: 0, max: 100_000 }),
  variants: json("sizes", z.array(sizeRow).max(8, "A product can have at most 8 sizes."), []),
  contains: json("set contents", z.array(contentRow).max(12, "A set can hold at most 12 different fragrances."), []),
  familyMain: z.enum(ids(FAMILIES), { error: "Choose the main scent family." }),
  familyMore: many(z.enum(ids(FAMILIES))),
  moods: many(z.enum(ids(MOODS))),
  intensity: whole("the intensity", { min: 1, max: 5 }),
  longevity: text("the longevity", { max: 60 }),
  sillage: text("the sillage", { max: 60 }),
  notesTop: items("the top notes", { max: 8, each: 40, split: /[,\n]/ }),
  notesHeart: items("the heart notes", { max: 8, each: 40, split: /[,\n]/ }),
  notesBase: items("the base notes", { max: 8, each: 40, split: /[,\n]/ }),
  popularity: whole("the popularity", { min: 0, max: 100 }),
  sortOrder: whole("the sort order", { min: 0, max: 9999 }),
  isNew: flag,
  isBestseller: flag,
  isTrending: flag,
  isLimited: flag,
  tint: colour("the liquid colour"),
  accent: colour("the print colour"),
  nameColor: z.string().trim().regex(/^(#[0-9a-fA-F]{6})?$/, "Choose a colour.").default(""),
  trim: z.enum(["", ...TRIMS], { error: "Choose a cap finish." }).default(""),
  image: json("main picture", pictureSchema.nullable(), null),
  gallery: json("gallery", z.array(pictureSchema).max(8, "The gallery holds up to 8 pictures."), []),
  description: text("the description", { max: 2000 }),
  story: text("the story", { max: 4000 }),
  howToWear: items("how to wear it", { max: 8, each: 200, split: /\n/ }),
  highlights: items("the highlights", { max: 8, each: 120, split: /\n/ }),
  care: text("the care note", { max: 400 }),
});

type Parsed = z.infer<typeof productSchema>;

function toInput(p: Parsed): ProductInput {
  const families = [p.familyMain, ...p.familyMore.filter((f) => f !== p.familyMain)] as ProductInput["families"];
  const name = p.name.trim();
  const picture = (x: z.infer<typeof pictureSchema>) => ({ src: x.src, alt: x.alt || name, w: x.w, h: x.h });
  return {
    name,
    slug: p.slug || slugify(name),
    status: p.status as ProductInput["status"],
    kind: p.kind as ProductInput["kind"],
    line: p.line as ProductInput["line"],
    gender: p.gender as ProductInput["gender"],
    tagline: p.tagline,
    concentration: p.concentration,
    families,
    moods: p.moods as ProductInput["moods"],
    intensity: p.intensity as ProductInput["intensity"],
    longevity: p.longevity,
    sillage: p.sillage,
    notes: { top: p.notesTop, heart: p.notesHeart, base: p.notesBase },
    price: p.price,
    salePrice: p.salePrice ?? null,
    stock: p.stock ?? 0,
    variants: p.variants.map((v) => ({ id: v.id, label: v.label, ...(v.format ? { format: v.format } : {}), ml: v.ml, priceDelta: v.priceDelta, stock: v.stock })),
    contains: p.contains,
    popularity: p.popularity,
    isNew: p.isNew,
    isBestseller: p.isBestseller,
    isTrending: p.isTrending,
    isLimited: p.isLimited,
    tint: p.tint,
    accent: p.accent,
    nameColor: p.nameColor || null,
    trim: (p.trim || null) as ProductInput["trim"],
    image: p.image ? picture(p.image) : null,
    gallery: p.gallery.map(picture),
    sku: p.sku,
    description: p.description,
    story: p.story,
    howToWear: p.howToWear,
    care: p.care,
    highlights: p.highlights,
    sortOrder: p.sortOrder,
  };
}

/** Reads a submitted product form: the product to change (null for a new one) and what it should become, or what is wrong with the form. */
export function parseProductForm(form: FormObject): { ok: true; id: string | null; input: ProductInput } | { ok: false; state: FormState } {
  const p = parse(productSchema, form);
  if (!p.ok) return p;
  return { ok: true, id: p.data.id ?? null, input: toInput(p.data) };
}
