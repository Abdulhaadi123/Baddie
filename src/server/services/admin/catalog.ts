import "server-only";
import { SIZE_OPTIONS } from "@/data/catalog/sizes";
import { CONCENTRATIONS, FAMILIES, GENDERS, KINDS, LINES, MOODS, type Concentration, type FamilyId, type Gender, type LineId, type MoodId, type ProductKind } from "@/data/catalog/taxonomy";
import type { NotePyramid, ProductImage, SetItem, VariantOption } from "@/data/catalog/types";
import { PRODUCT_STATUSES, STOCK_REASONS, TRIMS } from "@/lib/product-meta";
import { sameValue } from "@/lib/same-value";
import { isSlug, slugify } from "@/lib/slug";
import { newId } from "../../auth/tokens";
import type { Ctx } from "../../context";
import { UniqueViolation, type Reader } from "../../db/types";
import type { CategoryRecord, CollectionRecord, ProductRecord, ProductStatus, StockMovementRecord } from "../../db/schema";
import { isSafeKey, type MediaStorage } from "../../storage";
import { writeAudit, type Actor } from "../audit";
import type { Result } from "../staff";

/**
 * Products, stock, collections and categories, from the shop's side. The forms check the shape of what was typed; the
 * rules that depend on other records (a slug nobody else uses, the fragrances inside a set, sizes that still hold stock)
 * live here, so the same rules hold whichever screen or script calls them.
 */

export { PRODUCT_STATUSES, TRIMS };

export interface ProductInput {
  name: string;
  slug: string;
  status: ProductStatus;
  kind: ProductKind;
  line: LineId;
  gender: Gender;
  tagline: string;
  concentration: Concentration;
  families: FamilyId[];
  moods: MoodId[];
  intensity: 1 | 2 | 3 | 4 | 5;
  longevity: string;
  sillage: string;
  notes: NotePyramid;
  price: number;
  salePrice: number | null;
  /** only used when a product is created: units on the shelf for a set. Later changes go through `adjustStock`. */
  stock: number;
  /** each size; `stock` is only used for sizes that are new, existing sizes keep what is on the shelf */
  variants: VariantOption[];
  contains: SetItem[];
  popularity: number;
  isNew: boolean;
  isBestseller: boolean;
  isTrending: boolean;
  isLimited: boolean;
  tint: string;
  accent: string;
  nameColor: string | null;
  trim: (typeof TRIMS)[number] | null;
  image: ProductImage | null;
  gallery: ProductImage[];
  sku: string;
  description: string;
  story: string;
  howToWear: string[];
  care: string;
  highlights: string[];
  sortOrder: number;
}

const fail = (error: string, field?: string): { ok: false; error: string; field?: string } => ({ ok: false, error, field });

/**
 * A picture must come from somewhere the shop controls: its own folders, an upload served by this site (`/media/...`), or
 * the address the current storage serves uploads from (the Cloudinary folder, say). Any other address is refused, because
 * pages would otherwise load images from whatever site a form named, and next.config only allows the shop's own places.
 */
export function isShopPicture(src: string, storage: Pick<MediaStorage, "publicBase">): boolean {
  if (/^\/(products|images)\/[A-Za-z0-9/_.-]+$/.test(src) && !src.includes("..")) return true;
  return ["/media/", storage.publicBase].some((base) => src.startsWith(base) && isSafeKey(src.slice(base.length)));
}

const changedFields = (before: object, after: object): string[] =>
  Object.keys(after).filter((k) => !sameValue((before as Record<string, unknown>)[k], (after as Record<string, unknown>)[k]));

/** Rules that need only the input itself. Returns the first problem, worded for the person editing. */
export function checkProductShape(input: ProductInput, storage: Pick<MediaStorage, "publicBase">): { ok: true } | { ok: false; error: string; field?: string } {
  if (!isSlug(input.slug) || input.slug.length > 60) return fail("The web address can use lower-case letters, numbers and dashes only (like velvet-riot).", "slug");
  if (!LINES.some((l) => l.id === input.line)) return fail("Choose a line.", "line");
  if (!GENDERS.some((g) => g.id === input.gender)) return fail("Choose who it is for.", "gender");
  if (!KINDS.some((k) => k.id === input.kind)) return fail("Choose what kind of product it is.", "kind");
  if (!CONCENTRATIONS.includes(input.concentration)) return fail("Choose a concentration.", "concentration");
  if (input.families.length < 1 || input.families.length > 3) return fail("Pick one to three scent families. The first is the main one.", "families");
  if (input.families.some((f) => !FAMILIES.some((x) => x.id === f))) return fail("One of the scent families is not valid.", "families");
  if (input.moods.some((m) => !MOODS.some((x) => x.id === m)) || input.moods.length > 3) return fail("Pick up to three moods.", "moods");
  if (input.price < 1) return fail("Enter the price in rupees.", "price");
  if (input.salePrice !== null && (input.salePrice < 1 || input.salePrice >= input.price)) return fail("The sale price must be lower than the normal price.", "salePrice");
  if (input.image && !isShopPicture(input.image.src, storage)) return fail("The main picture must be one uploaded here or from the shop’s own folders.", "image");
  if (input.gallery.length > 8) return fail("The gallery holds up to 8 pictures.", "gallery");
  if (input.gallery.some((g) => !isShopPicture(g.src, storage))) return fail("Gallery pictures must be uploaded here or come from the shop’s own folders.", "gallery");

  const isSet = input.kind !== "fragrance";
  if (isSet !== (input.line === "set")) return fail(isSet ? "Gift sets and discovery sets belong to the “Sets” line." : "A single fragrance cannot be in the “Sets” line.", "line");
  if (isSet) {
    if (input.variants.length) return fail("A set is sold as it is, so it has no sizes.", "variants");
    if (input.contains.length < 2) return fail("A set holds at least two fragrances.", "contains");
    if (new Set(input.contains.map((c) => c.id)).size !== input.contains.length) return fail("Each fragrance can appear once in a set. Change its quantity instead.", "contains");
  } else {
    if (!input.variants.length) return fail("Add at least one size.", "variants");
    if (input.contains.length) return fail("Only sets hold other fragrances.", "contains");
    const ids = new Set<string>();
    for (const v of input.variants) {
      if (!/^[a-z0-9][a-z0-9-]{0,19}$/.test(v.id)) return fail(`The size code “${v.id}” can use lower-case letters, numbers and dashes only.`, "variants");
      if (ids.has(v.id)) return fail(`Two sizes share the code “${v.id}”.`, "variants");
      ids.add(v.id);
      if (!v.label.trim()) return fail("Every size needs a name, like “10 ml”.", "variants");
    }
    const smallest = [...input.variants].sort((a, b) => a.ml - b.ml)[0];
    if ((smallest.priceDelta ?? 0) !== 0) return fail("The smallest size carries the normal price, so its extra price must be 0.", "variants");
  }
  return { ok: true };
}

/** Everything that needs the database: the address is free, the fragrances in a set exist and come in the size named. */
async function checkProductAgainstShop(db: Reader, id: string | null, input: ProductInput): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  const clash = await db.findOne("products", { slug: input.slug });
  if (clash && clash.id !== id) return fail(`Another product already uses the address “${input.slug}”.`, "slug");
  if (input.kind !== "fragrance") {
    for (const item of input.contains) {
      if (item.id === id) return fail("A set cannot contain itself.", "contains");
      const member = await db.get("products", item.id);
      if (!member || member.kind !== "fragrance") return fail("A set can only hold single fragrances that exist in the shop.", "contains");
      if (!item.size.trim()) return fail("Say which size goes in the set, like “10 ml roll-on”.", "contains");
      // A gift set is priced from the sizes inside it, so each must be a size the fragrance really comes in. Discovery sets
      // hold minis that are not sold on their own ("5 ml mini"), so there the size is only a description.
      if (input.kind === "gift-set") {
        const ml = Number.parseInt(item.size, 10);
        if (!member.variants.some((v) => v.ml === ml)) return fail(`${member.name} does not come in ${item.size}. Start the size with a number that matches one of its sizes, like “10 ml roll-on”.`, "contains");
      }
      if (item.qty < 1 || item.qty > 20) return fail("Quantities in a set run from 1 to 20.", "contains");
    }
  }
  return { ok: true };
}

export interface ProductQuery {
  q?: string;
  status?: ProductStatus | "all";
  line?: LineId | "all";
  /** "low": some size is at or under `lowStockAt`; "out": nothing at all is left */
  stock?: "all" | "low" | "out";
  lowStockAt?: number;
  page?: number;
  perPage?: number;
}

export interface ProductList {
  rows: ProductRecord[];
  total: number;
  /** how many products each status tab holds, ignoring the other filters */
  counts: Record<ProductStatus | "all", number>;
}

const stockSlots = (p: Pick<ProductRecord, "variants" | "stock">): number[] => (p.variants.length ? p.variants.map((v) => v.stock ?? 0) : [p.stock]);

/** The product list: search by name, address, SKU or tagline; filter by status, line and stock; A to Z. */
export async function listProducts(db: Reader, query: ProductQuery = {}): Promise<ProductList> {
  const all = (await db.find("products")).sort((a, b) => a.name.localeCompare(b.name));
  const counts: ProductList["counts"] = { all: all.length, active: 0, draft: 0, archived: 0 };
  for (const p of all) counts[p.status] += 1;

  const needle = (query.q ?? "").trim().toLowerCase();
  const low = query.lowStockAt ?? 5;
  const rows = all.filter((p) => {
    if (query.status && query.status !== "all" && p.status !== query.status) return false;
    if (query.line && query.line !== "all" && p.line !== query.line) return false;
    if (query.stock === "low" && !stockSlots(p).some((n) => n <= low)) return false;
    if (query.stock === "out" && stockSlots(p).some((n) => n > 0)) return false;
    if (needle && ![p.name, p.slug, p.sku, p.tagline].some((f) => f.toLowerCase().includes(needle))) return false;
    return true;
  });
  const perPage = Math.max(1, query.perPage ?? 25);
  const start = (Math.max(1, query.page ?? 1) - 1) * perPage;
  return { rows: rows.slice(start, start + perPage), total: rows.length, counts };
}

/** What the product form needs besides the product itself: the fragrances a set can hold, and where a new product goes in the lists. */
export async function productFormData(db: Reader): Promise<{ fragrances: { id: string; name: string; sizes: { label: string; format: string; ml: number }[] }[]; nextSortOrder: number }> {
  const all = await db.find("products");
  return {
    fragrances: all
      .filter((p) => p.kind === "fragrance" && p.status !== "archived")
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ id: p.id, name: p.name, sizes: [...p.variants].sort((a, b) => a.ml - b.ml).map((v) => ({ label: v.label, format: v.format ?? "", ml: v.ml })) })),
    nextSortOrder: all.reduce((m, p) => Math.max(m, p.sortOrder), 0) + 1,
  };
}

/** The standard sizes of a line as editable rows (used to pre-fill the form). */
export const standardSizes = (line: LineId): VariantOption[] => (line === "set" ? [] : SIZE_OPTIONS[line].map((o) => ({ ...o, stock: 0 })));

export async function saveProduct(ctx: Ctx, actor: Actor, id: string | null, input: ProductInput): Promise<Result<{ product: ProductRecord }>> {
  const shape = checkProductShape(input, ctx.storage);
  if (!shape.ok) return shape;
  const inShop = await checkProductAgainstShop(ctx.db, id, input);
  if (!inShop.ok) return inShop;
  const now = ctx.now();
  const nowIso = now.toISOString();

  try {
    return await ctx.db.transaction(async (tx): Promise<Result<{ product: ProductRecord }>> => {
      const current = id ? await tx.get("products", id) : null;
      if (id && !current) return fail("That product no longer exists.");

      // Existing sizes keep the stock the shelf really holds (orders may have changed it since the form was opened).
      const known = new Map((current?.variants ?? []).map((v) => [v.id, v]));
      const variants: VariantOption[] = input.variants.map((v) => {
        const existing = known.get(v.id);
        return { id: v.id, label: v.label.trim(), ...(v.format?.trim() ? { format: v.format.trim() } : {}), ml: v.ml, priceDelta: v.priceDelta ?? 0, stock: existing ? existing.stock ?? 0 : Math.max(0, Math.floor(v.stock ?? 0)) };
      });
      for (const old of current?.variants ?? []) {
        if (!variants.some((v) => v.id === old.id) && (old.stock ?? 0) > 0) return fail(`The ${old.label} size still has ${old.stock} in stock. Set it to 0 on the Inventory page before removing it.`, "variants");
      }
      const stock = current ? current.stock : input.kind === "fragrance" ? 0 : Math.max(0, Math.floor(input.stock));

      const fields = {
        slug: input.slug,
        status: input.status,
        kind: input.kind,
        line: input.line,
        gender: input.gender,
        name: input.name.trim(),
        tagline: input.tagline.trim(),
        concentration: input.concentration,
        families: input.families,
        moods: input.moods,
        intensity: input.intensity,
        longevity: input.longevity.trim(),
        sillage: input.sillage.trim(),
        notes: input.notes,
        price: input.price,
        salePrice: input.salePrice,
        stock,
        variants,
        contains: input.contains,
        popularity: input.popularity,
        isNew: input.isNew,
        isBestseller: input.isBestseller,
        isTrending: input.isTrending,
        isLimited: input.isLimited,
        tint: input.tint,
        accent: input.accent,
        nameColor: input.nameColor,
        trim: input.trim,
        image: input.image,
        gallery: input.gallery,
        sku: input.sku.trim(),
        description: input.description.trim(),
        story: input.story.trim(),
        howToWear: input.howToWear,
        care: input.care.trim(),
        highlights: input.highlights,
        sortOrder: input.sortOrder,
      } satisfies Omit<ProductRecord, "id" | "createdAt" | "updatedAt">;

      if (current) {
        const changed = changedFields(current, fields);
        const product = await tx.update("products", current.id, { ...fields, updatedAt: nowIso });
        await writeAudit(tx, actor, { action: "product.update", entity: "product", entityId: current.id, summary: `Updated ${product.name}`, meta: { changed } }, now);
        return { ok: true, product };
      }

      const product = await tx.insert("products", { id: newId("prd"), ...fields, createdAt: nowIso, updatedAt: nowIso });
      // what the shelf held on day one, so the stock history starts at the beginning
      const opening = product.variants.length ? product.variants.map((v) => ({ variantId: v.id as string | null, qty: v.stock ?? 0 })) : [{ variantId: null, qty: product.stock }];
      for (const o of opening) {
        if (o.qty > 0) await tx.insert("stockMovements", { id: newId("stk"), at: nowIso, productId: product.id, variantId: o.variantId, delta: o.qty, before: 0, after: o.qty, reason: "initial", note: "Opening stock", orderId: null, actorLabel: actor.label });
      }
      await writeAudit(tx, actor, { action: "product.create", entity: "product", entityId: product.id, summary: `Created ${product.name}` }, now);
      return { ok: true, product };
    });
  } catch (error) {
    if (error instanceof UniqueViolation) return fail(`Another product already uses the address “${input.slug}”.`, "slug");
    throw error;
  }
}

export async function setProductStatus(ctx: Ctx, actor: Actor, id: string, status: ProductStatus): Promise<Result<{ product: ProductRecord }>> {
  if (!PRODUCT_STATUSES.some((s) => s.id === status)) return fail("That is not a valid status.");
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ product: ProductRecord }>> => {
    const current = await tx.get("products", id);
    if (!current) return fail("That product no longer exists.");
    if (current.status === status) return { ok: true, product: current };
    const product = await tx.update("products", id, { status, updatedAt: now.toISOString() });
    await writeAudit(tx, actor, { action: "product.status", entity: "product", entityId: id, summary: `${product.name}: ${current.status} → ${status}` }, now);
    return { ok: true, product };
  });
}

/** Deletes a product nobody has ordered. Anything with history should be archived instead. */
export async function deleteProduct(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const product = await tx.get("products", id);
    if (!product) return fail("That product no longer exists.");
    const orders = await tx.find("orders");
    const ordered = orders.filter((o) => o.items.some((i) => i.productId === id)).length;
    if (ordered) return fail(`It appears on ${ordered} ${ordered === 1 ? "order" : "orders"}, so it cannot be deleted. Archive it to hide it from the shop.`);
    const sets = (await tx.find("products")).filter((p) => p.contains.some((c) => c.id === id));
    if (sets.length) return fail(`It is part of ${sets.map((s) => s.name).join(", ")}. Take it out of the set first.`);
    const settings = await tx.get("settings", "store");
    if (settings?.heroProductId === id) return fail("It is the hero fragrance on the home page. Choose another one in Settings first.");
    const covers = [...(await tx.find("collections")).filter((c) => c.cover === id).map((c) => `the “${c.name}” collection`), ...(await tx.find("categories")).filter((c) => c.cover === id).map((c) => `the “${c.name}” category`)];
    if (covers.length) return fail(`Its picture is the cover of ${covers.join(" and ")}. Choose another cover first.`);

    for (const c of (await tx.find("collections")).filter((c) => c.productIds.includes(id))) await tx.update("collections", c.id, { productIds: c.productIds.filter((p) => p !== id), updatedAt: now.toISOString() });
    if (settings?.homeFeaturedIds.includes(id)) await tx.update("settings", "store", { homeFeaturedIds: settings.homeFeaturedIds.filter((p) => p !== id) });
    await tx.deleteWhere("stockMovements", { productId: id });
    await tx.delete("products", id);
    await writeAudit(tx, actor, { action: "product.delete", entity: "product", entityId: id, summary: `Deleted ${product.name}` }, now);
    return { ok: true };
  });
}

/* ------------------------------------------------------------------------------------------------ stock */

export { STOCK_REASONS };

export interface StockAdjustment {
  productId: string;
  /** required for products that have sizes */
  variantId: string | null;
  /** "add" changes the stock by `amount` (negative to remove); "set" makes the shelf hold exactly `amount` */
  mode: "add" | "set";
  amount: number;
  reason: StockMovementRecord["reason"];
  note?: string;
}

export async function adjustStock(ctx: Ctx, actor: Actor, input: StockAdjustment): Promise<Result<{ before: number; after: number }>> {
  if (!Number.isInteger(input.amount)) return fail("Enter a whole number.", "amount");
  if (input.amount < -100000 || input.amount > 100000) return fail("That number is too large.", "amount");
  if (!STOCK_REASONS.some((r) => r.id === input.reason)) return fail("Choose a reason.", "reason");
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result<{ before: number; after: number }>> => {
    const product = await tx.get("products", input.productId);
    if (!product) return fail("That product no longer exists.");
    const option = product.variants.length ? product.variants.find((v) => v.id === input.variantId) : null;
    if (product.variants.length && !option) return fail("Choose which size you are counting.", "variantId");
    if (!product.variants.length && input.variantId) return fail("This product has no sizes.", "variantId");
    const before = option ? option.stock ?? 0 : product.stock;
    const after = input.mode === "set" ? input.amount : before + input.amount;
    if (after < 0) return fail(`Only ${before} on the shelf, so that would go below zero.`, "amount");
    if (after === before) return fail("That would not change anything.", "amount");
    // the reason has to match what happened, or the history would say "new stock arrived" next to a loss
    const sign = STOCK_REASONS.find((r) => r.id === input.reason)?.sign;
    if (sign === "add" && after < before) return fail(`“${STOCK_REASONS.find((r) => r.id === input.reason)?.label}” can only add stock. Choose “Damaged or lost” or “Count correction” to take stock away.`, "reason");
    if (sign === "remove" && after > before) return fail(`“${STOCK_REASONS.find((r) => r.id === input.reason)?.label}” can only take stock away. Choose “New stock arrived” or “Count correction” to add some.`, "reason");
    const nowIso = now.toISOString();
    if (option) await tx.update("products", product.id, { variants: product.variants.map((v) => (v.id === option.id ? { ...v, stock: after } : v)), updatedAt: nowIso });
    else await tx.update("products", product.id, { stock: after, updatedAt: nowIso });
    await tx.insert("stockMovements", {
      id: newId("stk"),
      at: nowIso,
      productId: product.id,
      variantId: option?.id ?? null,
      delta: after - before,
      before,
      after,
      reason: input.reason,
      note: (input.note ?? "").trim().slice(0, 200) || null,
      orderId: null,
      actorLabel: actor.label,
    });
    await writeAudit(tx, actor, { action: "inventory.adjust", entity: "product", entityId: product.id, summary: `${product.name}${option ? ` (${option.label})` : ""}: ${before} → ${after}`, meta: { reason: input.reason } }, now);
    return { ok: true, before, after };
  });
}

export interface InventoryRow {
  productId: string;
  name: string;
  sku: string;
  status: ProductStatus;
  /** null for products without sizes (sets) */
  variantId: string | null;
  size: string;
  stock: number;
}

/** One row per size of every product (one per set): what is on the shelf, with the filters of the inventory screen. */
export async function listInventory(db: Reader, query: { q?: string; filter?: "all" | "low" | "out"; lowStockAt?: number; page?: number; perPage?: number } = {}): Promise<{ rows: InventoryRow[]; total: number; counts: { all: number; low: number; out: number } }> {
  const low = query.lowStockAt ?? 5;
  const needle = (query.q ?? "").trim().toLowerCase();
  const products = (await db.find("products")).sort((a, b) => a.name.localeCompare(b.name));
  const all: InventoryRow[] = [];
  for (const p of products) {
    if (needle && ![p.name, p.sku, p.slug].some((f) => f.toLowerCase().includes(needle))) continue;
    if (p.variants.length) for (const v of [...p.variants].sort((a, b) => a.ml - b.ml)) all.push({ productId: p.id, name: p.name, sku: p.sku, status: p.status, variantId: v.id, size: `${v.label}${v.format ? ` · ${v.format}` : ""}`, stock: v.stock ?? 0 });
    else all.push({ productId: p.id, name: p.name, sku: p.sku, status: p.status, variantId: null, size: "Whole set", stock: p.stock });
  }
  const counts = { all: all.length, low: all.filter((r) => r.stock <= low).length, out: all.filter((r) => r.stock <= 0).length };
  const shown = all.filter((r) => (query.filter === "low" ? r.stock <= low : query.filter === "out" ? r.stock <= 0 : true));
  const perPage = Math.max(1, query.perPage ?? 40);
  const start = (Math.max(1, query.page ?? 1) - 1) * perPage;
  return { rows: shown.slice(start, start + perPage), total: shown.length, counts };
}

export async function listStockMovements(db: Reader, filter: { productId?: string; limit?: number; offset?: number } = {}) {
  const rows = await db.find("stockMovements", { where: filter.productId ? { productId: filter.productId } : {}, sort: { by: "at", dir: "desc" } });
  const start = filter.offset ?? 0;
  return { rows: rows.slice(start, start + (filter.limit ?? 50)), total: rows.length };
}

/* ------------------------------------------------------------------------------------------------ collections */

export interface CollectionInput {
  name: string;
  tagline: string;
  blurb: string;
  productIds: string[];
  cover: string;
  tint: string;
  active: boolean;
}

async function uniqueId(db: Reader, collection: "collections" | "categories", base: string): Promise<string> {
  const root = slugify(base) || "item";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    if (!(await db.get(collection, candidate))) return candidate;
  }
  return `${root}-${newId("x").slice(2)}`;
}

async function checkProducts(db: Reader, ids: string[], cover: string): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  for (const id of ids) if (!(await db.get("products", id))) return fail("One of the chosen products no longer exists.", "productIds");
  if (cover && !(await db.get("products", cover))) return fail("The cover fragrance no longer exists.", "cover");
  return { ok: true };
}

export async function saveCollection(ctx: Ctx, actor: Actor, id: string | null, input: CollectionInput): Promise<Result<{ collection: CollectionRecord }>> {
  if (!input.productIds.length) return fail("Choose at least one fragrance for the collection.", "productIds");
  if (!input.productIds.includes(input.cover)) return fail("The cover must be one of the fragrances in the collection.", "cover");
  const products = await checkProducts(ctx.db, input.productIds, input.cover);
  if (!products.ok) return products;
  const now = ctx.now();
  const nowIso = now.toISOString();
  return ctx.db.transaction(async (tx): Promise<Result<{ collection: CollectionRecord }>> => {
    const fields = { name: input.name.trim(), tagline: input.tagline.trim(), blurb: input.blurb.trim(), productIds: [...new Set(input.productIds)], cover: input.cover, tint: input.tint, active: input.active };
    if (id) {
      const current = await tx.get("collections", id);
      if (!current) return fail("That collection no longer exists.");
      const collection = await tx.update("collections", id, { ...fields, updatedAt: nowIso });
      await writeAudit(tx, actor, { action: "collection.update", entity: "collection", entityId: id, summary: `Updated the “${collection.name}” collection`, meta: { changed: changedFields(current, fields) } }, now);
      return { ok: true, collection };
    }
    const all = await tx.find("collections");
    const collection = await tx.insert("collections", { id: await uniqueId(tx, "collections", input.name), ...fields, sortOrder: all.reduce((m, c) => Math.max(m, c.sortOrder), 0) + 10, createdAt: nowIso, updatedAt: nowIso });
    await writeAudit(tx, actor, { action: "collection.create", entity: "collection", entityId: collection.id, summary: `Created the “${collection.name}” collection` }, now);
    return { ok: true, collection };
  });
}

export async function deleteCollection(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const collection = await tx.get("collections", id);
    if (!collection) return fail("That collection no longer exists.");
    const used = (await tx.find("categories")).filter((c) => c.href === `/collections/${id}`);
    if (used.length) return fail(`The “${used[0].name}” category links to it. Change or remove that category first.`);
    await tx.delete("collections", id);
    await writeAudit(tx, actor, { action: "collection.delete", entity: "collection", entityId: id, summary: `Deleted the “${collection.name}” collection` }, now);
    return { ok: true };
  });
}

/** Moves a collection or category one place earlier or later in the lists customers see. */
export async function moveInOrder(ctx: Ctx, actor: Actor, collection: "collections" | "categories", id: string, direction: "up" | "down"): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const rows = (await tx.find(collection)).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) return fail("That item no longer exists.");
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= rows.length) return { ok: true };
    [rows[i], rows[j]] = [rows[j], rows[i]];
    for (const [index, row] of rows.entries()) if (row.sortOrder !== (index + 1) * 10) await tx.update(collection, row.id, { sortOrder: (index + 1) * 10 });
    await writeAudit(tx, actor, { action: `${collection === "collections" ? "collection" : "category"}.reorder`, entity: collection === "collections" ? "collection" : "category", entityId: id, summary: `Moved “${rows[j].name}” ${direction}` }, now);
    return { ok: true };
  });
}

/* ------------------------------------------------------------------------------------------------ categories */

export interface CategoryInput {
  name: string;
  blurb: string;
  href: string;
  cover: string;
  tint: string;
  active: boolean;
}

/** Categories link inside the shop only: /shop?..., /collections/..., /unbox. Never another site. */
export const isInternalHref = (href: string): boolean => /^\/[A-Za-z0-9/_?=&.%,#-]*$/.test(href) && !href.startsWith("//");

export async function saveCategory(ctx: Ctx, actor: Actor, id: string | null, input: CategoryInput): Promise<Result<{ category: CategoryRecord }>> {
  if (!isInternalHref(input.href)) return fail("The link must start with / and stay inside the shop, like /shop?gender=women or /collections/limited.", "href");
  const products = await checkProducts(ctx.db, [], input.cover);
  if (!products.ok) return products;
  if (!input.cover) return fail("Choose a cover fragrance for the tile.", "cover");
  const now = ctx.now();
  const nowIso = now.toISOString();
  return ctx.db.transaction(async (tx): Promise<Result<{ category: CategoryRecord }>> => {
    const fields = { name: input.name.trim(), blurb: input.blurb.trim(), href: input.href.trim(), cover: input.cover, tint: input.tint, active: input.active };
    if (id) {
      const current = await tx.get("categories", id);
      if (!current) return fail("That category no longer exists.");
      const category = await tx.update("categories", id, { ...fields, updatedAt: nowIso });
      await writeAudit(tx, actor, { action: "category.update", entity: "category", entityId: id, summary: `Updated the “${category.name}” category`, meta: { changed: changedFields(current, fields) } }, now);
      return { ok: true, category };
    }
    const all = await tx.find("categories");
    const category = await tx.insert("categories", { id: await uniqueId(tx, "categories", input.name), ...fields, sortOrder: all.reduce((m, c) => Math.max(m, c.sortOrder), 0) + 10, createdAt: nowIso, updatedAt: nowIso });
    await writeAudit(tx, actor, { action: "category.create", entity: "category", entityId: category.id, summary: `Created the “${category.name}” category` }, now);
    return { ok: true, category };
  });
}

export async function deleteCategory(ctx: Ctx, actor: Actor, id: string): Promise<Result> {
  const now = ctx.now();
  return ctx.db.transaction(async (tx): Promise<Result> => {
    const category = await tx.get("categories", id);
    if (!category) return fail("That category no longer exists.");
    await tx.delete("categories", id);
    await writeAudit(tx, actor, { action: "category.delete", entity: "category", entityId: id, summary: `Deleted the “${category.name}” category` }, now);
    return { ok: true };
  });
}
