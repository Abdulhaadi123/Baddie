import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ADDRESS } from "@/lib/commerce/checkout";
import { adjustStock, deleteCategory, deleteCollection, deleteProduct, listStockMovements, moveInOrder, saveCategory, saveCollection, saveProduct, setProductStatus, standardSizes, type ProductInput } from "@/server/services/admin/catalog";
import type { Actor } from "@/server/services/audit";
import { placeOrder } from "@/server/services/orders";
import type { ProductRecord } from "@/server/db/schema";
import { createTestContext, type TestContext } from "../helpers";

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "manager" };

/** The form's view of a stored product (what the edit screen would send back unchanged). */
const inputFrom = (p: ProductRecord): ProductInput => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, ...rest } = p;
  return structuredClone(rest);
};

const newFragrance = (over: Partial<ProductInput> = {}): ProductInput => ({
  name: "Smoke Signal",
  slug: "smoke-signal",
  status: "active",
  kind: "fragrance",
  line: "flag",
  gender: "unisex",
  tagline: "Burnt sugar and cedar.",
  concentration: "Extrait de Parfum",
  families: ["woody", "amber"],
  moods: ["magnetic"],
  intensity: 4,
  longevity: "8–10 hours",
  sillage: "Strong",
  notes: { top: ["Pink pepper"], heart: ["Cedar"], base: ["Burnt sugar"] },
  price: 3200,
  salePrice: null,
  stock: 0,
  variants: [
    { id: "10ml", label: "10 ml", format: "Roll-on", ml: 10, priceDelta: 0, stock: 12 },
    { id: "30ml", label: "30 ml", ml: 30, priceDelta: 4200, stock: 5 },
  ],
  contains: [],
  popularity: 50,
  isNew: true,
  isBestseller: false,
  isTrending: false,
  isLimited: false,
  tint: "#c2410c",
  accent: "#fff7ed",
  nameColor: null,
  trim: "chrome",
  image: null,
  gallery: [],
  sku: "BD-SS-10",
  description: "A smoky extrait.",
  story: "",
  howToWear: [],
  care: "",
  highlights: [],
  sortOrder: 500,
  ...over,
});

const created = async (t: TestContext, over: Partial<ProductInput> = {}) => {
  const r = await saveProduct(t.ctx, staff, null, newFragrance(over));
  if (!r.ok) throw new Error(r.error);
  return r.product;
};

describe("creating and editing products", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("creates a product, records its opening stock and audits it", async () => {
    const p = await created(t);
    expect(p).toMatchObject({ slug: "smoke-signal", status: "active", name: "Smoke Signal" });
    expect(p.id).toMatch(/^prd_/);
    expect(p.variants.map((v) => [v.id, v.stock])).toEqual([["10ml", 12], ["30ml", 5]]);
    const moves = await listStockMovements(t.ctx.db, { productId: p.id });
    expect(moves.rows.map((m) => [m.variantId, m.delta, m.reason]).sort()).toEqual([["10ml", 12, "initial"], ["30ml", 5, "initial"]]);
    expect((await t.ctx.db.find("audit", { where: { action: "product.create" } }))[0].summary).toContain("Smoke Signal");
  });

  it("appears in the shop only while it is on sale", async () => {
    const { loadCatalog } = await import("@/server/services/catalog");
    const p = await created(t, { status: "draft" });
    expect((await loadCatalog(t.ctx.db)).products.some((x) => x.id === p.id)).toBe(false);
    await setProductStatus(t.ctx, staff, p.id, "active");
    expect((await loadCatalog(t.ctx.db)).products.some((x) => x.id === p.id)).toBe(true);
    await setProductStatus(t.ctx, staff, p.id, "archived");
    expect((await loadCatalog(t.ctx.db)).products.some((x) => x.id === p.id)).toBe(false);
    expect(await setProductStatus(t.ctx, staff, p.id, "gone" as never)).toMatchObject({ ok: false });
  });

  it("refuses a web address that is taken or malformed", async () => {
    await created(t);
    expect(await saveProduct(t.ctx, staff, null, newFragrance({ name: "Other", sku: "x" }))).toMatchObject({ ok: false, field: "slug" });
    expect(await saveProduct(t.ctx, staff, null, newFragrance({ slug: "Not A Slug" }))).toMatchObject({ ok: false, field: "slug" });
    expect(await saveProduct(t.ctx, staff, null, newFragrance({ slug: "red-flag" }))).toMatchObject({ ok: false, field: "slug" });
  });

  it("checks prices, sizes, families and pictures", async () => {
    const check = (over: Partial<ProductInput>) => saveProduct(t.ctx, staff, null, newFragrance({ slug: "check-me", ...over }));
    expect(await check({ price: 0 })).toMatchObject({ ok: false, field: "price" });
    expect(await check({ salePrice: 3200 })).toMatchObject({ ok: false, field: "salePrice" });
    expect(await check({ salePrice: 2900 })).toMatchObject({ ok: true });
    expect(await check({ slug: "no-sizes", variants: [] })).toMatchObject({ ok: false, field: "variants" });
    expect(await check({ slug: "dupe-sizes", variants: [{ id: "a", label: "A", ml: 10, priceDelta: 0 }, { id: "a", label: "B", ml: 20, priceDelta: 100 }] })).toMatchObject({ ok: false, field: "variants" });
    expect(await check({ slug: "dear-small", variants: [{ id: "a", label: "A", ml: 10, priceDelta: 500 }] })).toMatchObject({ ok: false, field: "variants" });
    expect(await check({ slug: "no-family", families: [] })).toMatchObject({ ok: false, field: "families" });
    expect(await check({ slug: "bad-family", families: ["nonsense" as never] })).toMatchObject({ ok: false, field: "families" });
    expect(await check({ slug: "outside-pic", image: { src: "https://evil.example/x.png", alt: "x", w: 100, h: 100 } })).toMatchObject({ ok: false, field: "image" });
    expect(await check({ slug: "traversal", image: { src: "/media/../etc/passwd", alt: "x", w: 100, h: 100 } })).toMatchObject({ ok: false, field: "image" });
    expect(await check({ slug: "own-pic", image: { src: "/media/2026/12/abc123.png", alt: "x", w: 100, h: 100 } })).toMatchObject({ ok: true });
    expect(await check({ slug: "fragrance-in-sets", line: "set" })).toMatchObject({ ok: false, field: "line" });
  });

  it("never overwrites the shelf with a stale form: existing sizes keep their live stock", async () => {
    const p = await created(t);
    const form = inputFrom((await t.ctx.db.get("products", p.id))!); // the edit screen is opened now: 12 on the shelf
    // meanwhile a customer buys two
    const r = await placeOrder(t.ctx, { lines: [{ productId: p.id, variantId: "10ml", quantity: 2 }], email: "a@b.co", shipping: { ...EMPTY_ADDRESS, fullName: "A B", phone: "03001234567", line1: "House 1, Street 2", city: "Lahore", province: "Punjab" }, billingSameAsShipping: true, billing: EMPTY_ADDRESS, paymentMethod: "cod", delivery: "standard", giftWrap: false, giftNote: "", notes: "", newsletter: false, acceptedTerms: true }, { customerId: null, ip: null });
    expect(r.ok).toBe(true);
    // ...and the form is saved with its old numbers plus a changed name and a brand-new size
    form.name = "Smoke Signal II";
    form.variants = [...form.variants, { id: "50ml", label: "50 ml", ml: 50, priceDelta: 7000, stock: 3 }];
    const saved = await saveProduct(t.ctx, staff, p.id, form);
    expect(saved.ok).toBe(true);
    const stored = (await t.ctx.db.get("products", p.id))!;
    expect(stored.name).toBe("Smoke Signal II");
    expect(stored.variants.map((v) => [v.id, v.stock])).toEqual([["10ml", 10], ["30ml", 5], ["50ml", 3]]);
  });

  it("will not drop a size that still holds stock, but drops an empty one", async () => {
    const p = await created(t);
    const form = inputFrom(p);
    form.variants = form.variants.filter((v) => v.id !== "30ml");
    expect(await saveProduct(t.ctx, staff, p.id, form)).toMatchObject({ ok: false, field: "variants" });
    await adjustStock(t.ctx, staff, { productId: p.id, variantId: "30ml", mode: "set", amount: 0, reason: "correction" });
    expect((await saveProduct(t.ctx, staff, p.id, form)).ok).toBe(true);
    expect((await t.ctx.db.get("products", p.id))!.variants.map((v) => v.id)).toEqual(["10ml"]);
  });

  it("lists what changed in the audit trail", async () => {
    const p = await created(t);
    const form = inputFrom(p);
    form.price = 3500;
    form.tagline = "New line.";
    await saveProduct(t.ctx, staff, p.id, form);
    const entry = (await t.ctx.db.find("audit", { where: { action: "product.update" } }))[0];
    expect((entry.meta as { changed: string[] }).changed.sort()).toEqual(["price", "tagline"]);
  });

  it("offers the standard sizes for a line", () => {
    expect(standardSizes("flag").map((v) => v.id)).toEqual(["10ml", "30ml", "50ml"]);
    expect(standardSizes("set")).toEqual([]);
  });
});

describe("sets", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  const newSet = (over: Partial<ProductInput> = {}) =>
    newFragrance({ name: "Duo", slug: "duo", kind: "gift-set", line: "set", variants: [], stock: 8, price: 5000, contains: [{ id: "red-flag", qty: 1, size: "10 ml roll-on" }, { id: "black-flag", qty: 1, size: "10 ml roll-on" }], ...over });

  it("creates a set from fragrances that exist, with its own stock", async () => {
    const r = await saveProduct(t.ctx, staff, null, newSet());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.product.stock).toBe(8);
    expect(r.product.variants).toEqual([]);
    expect((await listStockMovements(t.ctx.db, { productId: r.product.id })).rows).toHaveLength(1);
  });

  it("checks that the members exist, come in that size, and are not repeated", async () => {
    expect(await saveProduct(t.ctx, staff, null, newSet({ contains: [{ id: "red-flag", qty: 1, size: "10 ml" }] }))).toMatchObject({ ok: false, field: "contains" });
    expect(await saveProduct(t.ctx, staff, null, newSet({ contains: [{ id: "nope", qty: 1, size: "10 ml" }, { id: "red-flag", qty: 1, size: "10 ml" }] }))).toMatchObject({ ok: false, field: "contains" });
    expect(await saveProduct(t.ctx, staff, null, newSet({ contains: [{ id: "red-flag", qty: 1, size: "7 ml" }, { id: "black-flag", qty: 1, size: "10 ml" }] }))).toMatchObject({ ok: false, field: "contains" });
    expect(await saveProduct(t.ctx, staff, null, newSet({ contains: [{ id: "red-flag", qty: 1, size: "10 ml" }, { id: "red-flag", qty: 2, size: "10 ml" }] }))).toMatchObject({ ok: false, field: "contains" });
    expect(await saveProduct(t.ctx, staff, null, newSet({ variants: [{ id: "a", label: "A", ml: 10, priceDelta: 0 }] }))).toMatchObject({ ok: false, field: "variants" });
    expect(await saveProduct(t.ctx, staff, null, newSet({ line: "flag" }))).toMatchObject({ ok: false, field: "line" });
  });

  it("lets a discovery set hold minis the fragrance is not sold in on its own", async () => {
    const mini = [{ id: "red-flag", qty: 1, size: "5 ml mini" }, { id: "black-flag", qty: 1, size: "5 ml mini" }];
    const made = await saveProduct(t.ctx, staff, null, newSet({ name: "Mini Pair", slug: "mini-pair", kind: "discovery-set", contains: mini }));
    expect(made.ok).toBe(true);
    // the same minis are not allowed in a gift set, which is priced from real sizes
    expect(await saveProduct(t.ctx, staff, null, newSet({ name: "Mini Gift", slug: "mini-gift", kind: "gift-set", contains: mini }))).toMatchObject({ ok: false, field: "contains" });
    // a size is still needed
    expect(await saveProduct(t.ctx, staff, null, newSet({ name: "Blank", slug: "blank", kind: "discovery-set", contains: [{ id: "red-flag", qty: 1, size: " " }, { id: "black-flag", qty: 1, size: "5 ml mini" }] }))).toMatchObject({ ok: false, field: "contains" });
  });

  it("saves the seeded discovery sets again without complaint (the shop's own data must pass its own rules)", async () => {
    for (const set of (await t.ctx.db.find("products")).filter((p) => p.kind !== "fragrance")) {
      const again = await saveProduct(t.ctx, staff, set.id, inputFrom(set));
      expect(again, set.name).toMatchObject({ ok: true });
    }
  });

  it("saves every seeded fragrance unchanged too", async () => {
    for (const p of (await t.ctx.db.find("products")).filter((p) => p.kind === "fragrance")) {
      const again = await saveProduct(t.ctx, staff, p.id, inputFrom(p));
      expect(again, p.name).toMatchObject({ ok: true });
    }
  });
});

describe("stock", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));
  const shelf = async (id: string, variant: string | null) => {
    const p = (await t.ctx.db.get("products", id))!;
    return variant ? p.variants.find((v) => v.id === variant)!.stock : p.stock;
  };

  it("adds, removes and counts, writing a movement for each", async () => {
    const start = (await shelf("red-flag", "10ml"))!;
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "10ml", mode: "add", amount: 20, reason: "restock", note: "Batch 7" })).toMatchObject({ ok: true, before: start, after: start + 20 });
    t.clock.advance(1000);
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "10ml", mode: "add", amount: -3, reason: "damaged" })).toMatchObject({ ok: true, after: start + 17 });
    t.clock.advance(1000);
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "10ml", mode: "set", amount: 40, reason: "correction" })).toMatchObject({ ok: true, before: start + 17, after: 40 });
    expect(await shelf("red-flag", "10ml")).toBe(40);
    const moves = (await listStockMovements(t.ctx.db, { productId: "red-flag" })).rows.slice(0, 3);
    expect(moves.map((m) => [m.delta, m.reason, m.actorLabel])).toEqual([[40 - (start + 17), "correction", staff.label], [-3, "damaged", staff.label], [20, "restock", staff.label]]);
    expect(moves[2].note).toBe("Batch 7");
  });

  it("refuses to go below zero, to change nothing, or to guess the size", async () => {
    const start = (await shelf("red-flag", "10ml"))!;
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "10ml", mode: "add", amount: -(start + 1), reason: "damaged" })).toMatchObject({ ok: false, field: "amount" });
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "10ml", mode: "add", amount: 0, reason: "correction" })).toMatchObject({ ok: false });
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: null, mode: "add", amount: 1, reason: "restock" })).toMatchObject({ ok: false, field: "variantId" });
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "99ml", mode: "add", amount: 1, reason: "restock" })).toMatchObject({ ok: false, field: "variantId" });
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "10ml", mode: "add", amount: 1.5, reason: "restock" })).toMatchObject({ ok: false, field: "amount" });
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId: "10ml", mode: "add", amount: 1, reason: "sale" })).toMatchObject({ ok: false, field: "reason" });
    expect(await adjustStock(t.ctx, staff, { productId: "flag-trio", variantId: "10ml", mode: "add", amount: 1, reason: "restock" })).toMatchObject({ ok: false });
    expect(await shelf("red-flag", "10ml")).toBe(start);
  });

  it("makes the reason match the direction of the change", async () => {
    const product = (await t.ctx.db.get("products", "red-flag"))!;
    const variantId = product.variants[0].id;
    const base = { productId: "red-flag", variantId, mode: "add" as const };
    expect(await adjustStock(t.ctx, staff, { ...base, amount: -2, reason: "restock" })).toMatchObject({ ok: false, field: "reason" });
    expect(await adjustStock(t.ctx, staff, { ...base, amount: -2, reason: "return" })).toMatchObject({ ok: false, field: "reason" });
    expect(await adjustStock(t.ctx, staff, { ...base, amount: 2, reason: "damaged" })).toMatchObject({ ok: false, field: "reason" });
    expect(await adjustStock(t.ctx, staff, { ...base, amount: -2, reason: "damaged" })).toMatchObject({ ok: true });
    expect(await adjustStock(t.ctx, staff, { ...base, amount: 5, reason: "restock" })).toMatchObject({ ok: true });
    expect(await adjustStock(t.ctx, staff, { ...base, amount: -1, reason: "correction" })).toMatchObject({ ok: true });
    // setting an exact count is judged by whether it went up or down
    expect(await adjustStock(t.ctx, staff, { productId: "red-flag", variantId, mode: "set", amount: 1, reason: "restock" })).toMatchObject({ ok: false, field: "reason" });
  });

  it("adjusts the stock of a set directly", async () => {
    const start = (await shelf("flag-trio", null))!;
    expect(await adjustStock(t.ctx, staff, { productId: "flag-trio", variantId: null, mode: "add", amount: 5, reason: "restock" })).toMatchObject({ ok: true, after: start + 5 });
  });
});

describe("deleting products", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));

  it("deletes an unused product and takes it out of collections and the home favourites", async () => {
    const p = await created(t);
    await saveCollection(t.ctx, staff, "signature", { name: "Signature", tagline: "t", blurb: "b", productIds: ["velvet-riot", p.id], cover: "velvet-riot", tint: "#111111", active: true });
    await t.ctx.db.update("settings", "store", { homeFeaturedIds: ["red-flag", p.id] });
    expect((await deleteProduct(t.ctx, staff, p.id)).ok).toBe(true);
    expect(await t.ctx.db.get("products", p.id)).toBeNull();
    expect((await t.ctx.db.get("collections", "signature"))!.productIds).not.toContain(p.id);
    expect((await t.ctx.db.get("settings", "store"))!.homeFeaturedIds).toEqual(["red-flag"]);
  });

  it("refuses when it has orders, sits in a set, is the hero, or is a cover", async () => {
    const o = await placeOrder(t.ctx, { lines: [{ productId: "citrus-riot", variantId: "50ml", quantity: 1 }], email: "a@b.co", shipping: { ...EMPTY_ADDRESS, fullName: "A B", phone: "03001234567", line1: "House 1, Street 2", city: "Lahore", province: "Punjab" }, billingSameAsShipping: true, billing: EMPTY_ADDRESS, paymentMethod: "cod", delivery: "standard", giftWrap: false, giftNote: "", notes: "", newsletter: false, acceptedTerms: true }, { customerId: null, ip: null });
    expect(o.ok).toBe(true);
    const ordered = await deleteProduct(t.ctx, staff, "citrus-riot");
    expect(ordered).toMatchObject({ ok: false });
    expect((ordered as { error: string }).error).toMatch(/order/);
    expect(await deleteProduct(t.ctx, staff, "black-flag")).toMatchObject({ ok: false }); // inside a set
    const hero = (await t.ctx.db.get("settings", "store"))!.heroProductId;
    await t.ctx.db.update("products", "pearl-menace", {});
    expect(await deleteProduct(t.ctx, staff, hero)).toMatchObject({ ok: false });
    expect(await deleteProduct(t.ctx, staff, "ghost")).toMatchObject({ ok: false });
  });
});

describe("collections and categories", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true })));
  const col = (over = {}) => ({ name: "Winter Heat", tagline: "For cold nights", blurb: "Warm and loud.", productIds: ["red-flag", "black-flag"], cover: "red-flag", tint: "#b91c1c", active: true, ...over });

  it("creates a collection with a readable id and puts it last", async () => {
    const r = await saveCollection(t.ctx, staff, null, col());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.collection.id).toBe("winter-heat");
    const again = await saveCollection(t.ctx, staff, null, col());
    expect(again.ok && again.collection.id).toBe("winter-heat-2");
    const all = (await t.ctx.db.find("collections")).sort((a, b) => a.sortOrder - b.sortOrder);
    expect(all.at(-1)!.id).toBe("winter-heat-2");
  });

  it("needs real products and a cover from among them", async () => {
    expect(await saveCollection(t.ctx, staff, null, col({ productIds: [] }))).toMatchObject({ ok: false, field: "productIds" });
    expect(await saveCollection(t.ctx, staff, null, col({ cover: "velvet-riot" }))).toMatchObject({ ok: false, field: "cover" });
    expect(await saveCollection(t.ctx, staff, null, col({ productIds: ["red-flag", "ghost"] }))).toMatchObject({ ok: false, field: "productIds" });
    expect(await saveCollection(t.ctx, staff, "missing", col())).toMatchObject({ ok: false });
  });

  it("moves items up and down and keeps the order numbers tidy", async () => {
    const before = (await t.ctx.db.find("collections")).sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.id);
    await moveInOrder(t.ctx, staff, "collections", before[1], "up");
    const after = (await t.ctx.db.find("collections")).sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.id);
    expect(after.slice(0, 2)).toEqual([before[1], before[0]]);
    expect((await t.ctx.db.find("collections")).map((c) => c.sortOrder).sort((a, b) => a - b)).toEqual(before.map((_, i) => (i + 1) * 10));
    await moveInOrder(t.ctx, staff, "collections", after[0], "up"); // already first: nothing happens
    expect((await t.ctx.db.find("collections")).sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.id)).toEqual(after);
    expect(await moveInOrder(t.ctx, staff, "collections", "ghost", "down")).toMatchObject({ ok: false });
  });

  it("will not delete a collection a category still links to", async () => {
    expect(await deleteCollection(t.ctx, staff, "limited")).toMatchObject({ ok: false });
    await deleteCategory(t.ctx, staff, "limited");
    expect((await deleteCollection(t.ctx, staff, "limited")).ok).toBe(true);
  });

  it("keeps category links inside the shop", async () => {
    const cat = (href: string) => saveCategory(t.ctx, staff, null, { name: "Oud", blurb: "Deep.", href, cover: "red-flag", tint: "#111111", active: true });
    expect(await cat("https://evil.example")).toMatchObject({ ok: false, field: "href" });
    expect(await cat("//evil.example")).toMatchObject({ ok: false, field: "href" });
    expect(await cat("javascript:alert(1)")).toMatchObject({ ok: false, field: "href" });
    expect((await cat("/shop?family=amber")).ok).toBe(true);
  });
});
