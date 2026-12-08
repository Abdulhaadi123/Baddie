import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/store-settings";
import type { ProductRecord, SettingsRecord } from "@/server/db/schema";
import { isInternalHref, listInventory, listProducts, listStockMovements, moveInOrder, productFormData, standardSizes } from "@/server/services/admin/catalog";
import { categoryLinkSuggestions } from "@/server/services/admin/links";
import type { Actor } from "@/server/services/audit";
import { loadCatalog, loadDescriptions, loadProductDetail, loadSettings, toPublicSettings } from "@/server/services/catalog";
import { createTestContext, type TestContext } from "../helpers";

const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "manager" };

let t: TestContext;
beforeEach(async () => {
  t = await createTestContext({ seed: true });
});

/** Gives a product's sizes these amounts in order (a set has no sizes, so the first amount goes to the set itself). */
const setStocks = async (id: string, stocks: number[]) => {
  const p = (await t.ctx.db.get("products", id))!;
  if (p.variants.length) await t.ctx.db.update("products", id, { variants: p.variants.map((v, i) => ({ ...v, stock: stocks[i] ?? stocks.at(-1) ?? 0 })) });
  else await t.ctx.db.update("products", id, { stock: stocks[0] });
};
const setStatus = (id: string, status: ProductRecord["status"]) => t.ctx.db.update("products", id, { status });
const idsOf = (rows: { id: string }[]) => rows.map((r) => r.id);
const allProducts = () => t.ctx.db.find("products");

describe("the product list", () => {
  it("lists every product A to Z, 25 to a page, with a count for each status tab", async () => {
    const list = await listProducts(t.ctx.db);
    expect(list.total).toBe(26);
    expect(list.rows).toHaveLength(25);
    const names = list.rows.map((p) => p.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(list.counts).toEqual({ all: 26, active: 26, draft: 0, archived: 0 });
  });

  it("pages through the list and never runs out of bounds", async () => {
    const first = await listProducts(t.ctx.db, { perPage: 10 });
    const second = await listProducts(t.ctx.db, { perPage: 10, page: 2 });
    const third = await listProducts(t.ctx.db, { perPage: 10, page: 3 });
    expect([first.rows.length, second.rows.length, third.rows.length]).toEqual([10, 10, 6]);
    expect(new Set([...idsOf(first.rows), ...idsOf(second.rows), ...idsOf(third.rows)]).size).toBe(26);
    expect([first.total, second.total, third.total]).toEqual([26, 26, 26]);

    const past = await listProducts(t.ctx.db, { perPage: 10, page: 9 });
    expect(past.rows).toEqual([]);
    expect(past.total).toBe(26);
    // silly page numbers fall back to something sensible
    expect(idsOf((await listProducts(t.ctx.db, { perPage: 10, page: 0 })).rows)).toEqual(idsOf(first.rows));
    expect(idsOf((await listProducts(t.ctx.db, { perPage: 10, page: -4 })).rows)).toEqual(idsOf(first.rows));
    expect((await listProducts(t.ctx.db, { perPage: 0 })).rows).toHaveLength(1);
  });

  it("filters by status while the tab counts keep showing the whole shop", async () => {
    await setStatus("red-flag", "draft");
    await setStatus("black-flag", "draft");
    await setStatus("white-flag", "archived");
    const drafts = await listProducts(t.ctx.db, { status: "draft" });
    expect(idsOf(drafts.rows).sort()).toEqual(["black-flag", "red-flag"]);
    expect(drafts.total).toBe(2);
    expect(drafts.counts).toEqual({ all: 26, active: 23, draft: 2, archived: 1 });
    expect(idsOf((await listProducts(t.ctx.db, { status: "archived" })).rows)).toEqual(["white-flag"]);
    expect((await listProducts(t.ctx.db, { status: "active", perPage: 100 })).total).toBe(23);
    expect((await listProducts(t.ctx.db, { status: "all" })).total).toBe(26);
  });

  it("filters by line", async () => {
    const byLine = async (line: "flag" | "signature" | "luxury" | "toilette" | "set" | "all") => (await listProducts(t.ctx.db, { line, perPage: 100 })).rows;
    expect((await byLine("flag")).length).toBe(8);
    expect((await byLine("set")).length).toBe(5);
    expect((await byLine("all")).length).toBe(26);
    expect((await byLine("luxury")).every((p) => p.line === "luxury")).toBe(true);
    expect((await listProducts(t.ctx.db, { line: "set", status: "draft" })).total).toBe(0);
  });

  it("searches name, address, SKU and tagline, ignoring case and stray spaces", async () => {
    const red = (await t.ctx.db.get("products", "red-flag"))!;
    for (const needle of ["red flag", "  RED FLAG ", "red-flag", red.sku, red.sku.toLowerCase(), red.tagline.slice(0, 12).toUpperCase()]) {
      const found = idsOf((await listProducts(t.ctx.db, { q: needle })).rows);
      expect(found, needle).toContain("red-flag");
    }
    expect((await listProducts(t.ctx.db, { q: "no such perfume anywhere" })).total).toBe(0);
    expect((await listProducts(t.ctx.db, { q: "   " })).total).toBe(26);
    expect(idsOf((await listProducts(t.ctx.db, { q: red.sku })).rows)).toEqual(["red-flag"]);
  });

  it("finds what is running low, and what is gone entirely", async () => {
    await setStocks("red-flag", [40, 3, 40]); // one size nearly gone
    await setStocks("black-flag", [0, 0, 0]); // nothing left
    await setStocks("white-flag", [0, 8, 8]); // one size gone, others fine
    const low = idsOf((await listProducts(t.ctx.db, { stock: "low" })).rows).sort();
    expect(low).toEqual(["black-flag", "red-flag", "white-flag"]);
    const out = idsOf((await listProducts(t.ctx.db, { stock: "out" })).rows);
    expect(out).toEqual(["black-flag"]); // white-flag still has two sizes to sell

    // the warning level can be moved
    expect(idsOf((await listProducts(t.ctx.db, { stock: "low", lowStockAt: 2 })).rows).sort()).toEqual(["black-flag", "white-flag"]);
    expect(idsOf((await listProducts(t.ctx.db, { stock: "low", lowStockAt: 3 })).rows).sort()).toEqual(["black-flag", "red-flag", "white-flag"]);
    expect(idsOf((await listProducts(t.ctx.db, { stock: "low", lowStockAt: 0 })).rows).sort()).toEqual(["black-flag", "white-flag"]);
    expect((await listProducts(t.ctx.db, { stock: "all" })).total).toBe(26);
  });

  it("reads a set's own stock, since a set has no sizes", async () => {
    const set = (await allProducts()).find((p) => p.line === "set")!;
    expect(set.variants).toEqual([]);
    await setStocks(set.id, [0]);
    expect(idsOf((await listProducts(t.ctx.db, { stock: "out" })).rows)).toEqual([set.id]);
    await setStocks(set.id, [4]);
    expect(idsOf((await listProducts(t.ctx.db, { stock: "out" })).rows)).toEqual([]);
    expect(idsOf((await listProducts(t.ctx.db, { stock: "low" })).rows)).toEqual([set.id]);
  });

  it("combines filters, and every one must match", async () => {
    await setStatus("red-flag", "draft");
    await setStocks("red-flag", [0, 0, 0]);
    const match = await listProducts(t.ctx.db, { status: "draft", line: "flag", stock: "out", q: "red" });
    expect(idsOf(match.rows)).toEqual(["red-flag"]);
    expect((await listProducts(t.ctx.db, { status: "active", line: "flag", stock: "out", q: "red" })).total).toBe(0);
    expect((await listProducts(t.ctx.db, { status: "draft", line: "luxury" })).total).toBe(0);
  });
});

describe("what the product form needs", () => {
  it("offers the fragrances a set can hold, A to Z, each with its sizes smallest first", async () => {
    const form = await productFormData(t.ctx.db);
    expect(form.fragrances).toHaveLength(21);
    const names = form.fragrances.map((f) => f.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const red = form.fragrances.find((f) => f.id === "red-flag")!;
    const stored = (await t.ctx.db.get("products", "red-flag"))!;
    expect(red.sizes.map((s) => s.ml)).toEqual([...stored.variants.map((v) => v.ml)].sort((a, b) => a - b));
    const smallest = [...stored.variants].sort((a, b) => a.ml - b.ml)[0];
    expect(red.sizes[0]).toEqual({ label: smallest.label, format: smallest.format ?? "", ml: smallest.ml });
  });

  it("leaves sets and archived fragrances out, but keeps drafts", async () => {
    await setStatus("red-flag", "archived");
    await setStatus("black-flag", "draft");
    const ids = (await productFormData(t.ctx.db)).fragrances.map((f) => f.id);
    expect(ids).not.toContain("red-flag");
    expect(ids).toContain("black-flag");
    expect(ids).toHaveLength(20);
    const setIds = (await allProducts()).filter((p) => p.line === "set").map((p) => p.id);
    expect(ids.some((id) => setIds.includes(id))).toBe(false);
  });

  it("puts a new product after the last one in the lists", async () => {
    const top = (await allProducts()).reduce((m, p) => Math.max(m, p.sortOrder), 0);
    expect((await productFormData(t.ctx.db)).nextSortOrder).toBe(top + 1);
    await t.ctx.db.update("products", "red-flag", { sortOrder: top + 40 });
    expect((await productFormData(t.ctx.db)).nextSortOrder).toBe(top + 41);
  });

  it("starts at 1 in an empty shop", async () => {
    const empty = await createTestContext();
    expect(await productFormData(empty.ctx.db)).toEqual({ fragrances: [], nextSortOrder: 1 });
  });

  it("pre-fills the sizes of each line, none of them in stock yet, and none for a set", () => {
    for (const line of ["flag", "signature", "luxury", "toilette"] as const) {
      const sizes = standardSizes(line);
      expect(sizes.length, line).toBeGreaterThan(0);
      expect(sizes.every((s) => s.stock === 0 && s.id && s.label && s.ml > 0), line).toBe(true);
      expect(new Set(sizes.map((s) => s.id)).size, line).toBe(sizes.length);
    }
    expect(standardSizes("set")).toEqual([]);
  });
});

describe("the inventory screen", () => {
  const expectedRows = async () => (await allProducts()).reduce((n, p) => n + Math.max(1, p.variants.length), 0);

  it("has a row for every size of every product, and one for each set", async () => {
    const inv = await listInventory(t.ctx.db, { perPage: 500 });
    const expected = await expectedRows();
    expect(inv.total).toBe(expected);
    expect(inv.rows).toHaveLength(expected);
    expect(inv.counts.all).toBe(expected);

    const set = (await allProducts()).find((p) => p.line === "set")!;
    const setRows = inv.rows.filter((r) => r.productId === set.id);
    expect(setRows).toEqual([{ productId: set.id, name: set.name, sku: set.sku, status: set.status, variantId: null, size: "Whole set", stock: set.stock }]);
  });

  it("labels each size with its format, smallest first, and products A to Z", async () => {
    const inv = await listInventory(t.ctx.db, { perPage: 500 });
    const stored = (await t.ctx.db.get("products", "red-flag"))!;
    const rows = inv.rows.filter((r) => r.productId === "red-flag");
    const sorted = [...stored.variants].sort((a, b) => a.ml - b.ml);
    expect(rows.map((r) => r.variantId)).toEqual(sorted.map((v) => v.id));
    expect(rows.map((r) => r.size)).toEqual(sorted.map((v) => (v.format ? `${v.label} · ${v.format}` : v.label)));
    expect(rows.map((r) => r.stock)).toEqual(sorted.map((v) => v.stock ?? 0));
    const names = inv.rows.map((r) => r.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("shows only what is low or out, and counts both regardless of the tab chosen", async () => {
    await setStocks("red-flag", [40, 3, 40]);
    await setStocks("black-flag", [0, 0, 0]);
    const low = await listInventory(t.ctx.db, { filter: "low", perPage: 500 });
    expect(low.total).toBe(low.rows.length);
    expect(low.rows.every((r) => r.stock <= 5)).toBe(true);
    expect(low.rows.filter((r) => r.productId === "black-flag")).toHaveLength(3);
    expect(low.rows.filter((r) => r.productId === "red-flag")).toHaveLength(1);
    expect(low.counts).toEqual({ all: await expectedRows(), low: 4, out: 3 });

    const out = await listInventory(t.ctx.db, { filter: "out", perPage: 500 });
    expect(out.rows.every((r) => r.stock === 0)).toBe(true);
    expect(out.total).toBe(3);
    expect(out.counts).toEqual(low.counts);
    expect((await listInventory(t.ctx.db, { filter: "all", perPage: 500 })).total).toBe(await expectedRows());
  });

  it("moves the low-stock line", async () => {
    await setStocks("red-flag", [40, 3, 40]);
    expect((await listInventory(t.ctx.db, { filter: "low", lowStockAt: 2 })).total).toBe(0);
    expect((await listInventory(t.ctx.db, { filter: "low", lowStockAt: 3 })).total).toBe(1);
    expect((await listInventory(t.ctx.db, { filter: "low", lowStockAt: 100, perPage: 500 })).total).toBe(await expectedRows());
  });

  it("searches name, SKU and address, and the counts follow the search", async () => {
    await setStocks("red-flag", [40, 3, 40]);
    const found = await listInventory(t.ctx.db, { q: " RED-flag " });
    expect(found.rows.every((r) => r.productId === "red-flag")).toBe(true);
    expect(found.total).toBe(3);
    expect(found.counts).toEqual({ all: 3, low: 1, out: 0 });
    const sku = (await t.ctx.db.get("products", "red-flag"))!.sku;
    expect((await listInventory(t.ctx.db, { q: sku })).rows.every((r) => r.productId === "red-flag")).toBe(true);
    expect((await listInventory(t.ctx.db, { q: "zzz" })).counts).toEqual({ all: 0, low: 0, out: 0 });
  });

  it("pages, 40 rows at a time by default", async () => {
    const expected = await expectedRows();
    expect(expected).toBeGreaterThan(40); // otherwise there is no second page to look at
    const first = await listInventory(t.ctx.db);
    expect(first.rows).toHaveLength(Math.min(40, expected));
    const second = await listInventory(t.ctx.db, { page: 2 });
    expect(second.rows.length).toBe(Math.min(40, expected - 40));
    expect(first.rows.map((r) => `${r.productId}/${r.variantId}`).some((k) => second.rows.some((r) => `${r.productId}/${r.variantId}` === k))).toBe(false);
    expect((await listInventory(t.ctx.db, { perPage: 7, page: 2 })).rows).toHaveLength(7);
    expect((await listInventory(t.ctx.db, { page: 0, perPage: 7 })).rows.map((r) => r.productId)).toEqual(first.rows.slice(0, 7).map((r) => r.productId));
  });

  it("includes drafts and archived products, so their stock can still be corrected", async () => {
    await setStatus("red-flag", "archived");
    const rows = (await listInventory(t.ctx.db, { q: "red-flag" })).rows;
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.status === "archived")).toBe(true);
  });
});

describe("the stock history", () => {
  const log = async (productId: string, n: number, startAt = "2026-12-01T00:00:00.000Z") => {
    for (let i = 0; i < n; i++) {
      await t.ctx.db.insert("stockMovements", {
        id: `mv_${productId}_${i}`,
        at: new Date(new Date(startAt).getTime() + i * 60_000).toISOString(),
        productId,
        variantId: null,
        delta: 1,
        before: i,
        after: i + 1,
        reason: "restock",
        note: null,
        orderId: null,
        actorLabel: "Ana Khan",
      });
    }
  };

  it("shows the newest movement first and counts them all", async () => {
    await log("red-flag", 3);
    const { rows, total } = await listStockMovements(t.ctx.db);
    expect(total).toBe(3);
    expect(rows.map((r) => r.after)).toEqual([3, 2, 1]);
  });

  it("shows one product's movements only", async () => {
    await log("red-flag", 3);
    await log("black-flag", 2, "2026-12-02T00:00:00.000Z");
    const red = await listStockMovements(t.ctx.db, { productId: "red-flag" });
    expect(red.total).toBe(3);
    expect(red.rows.every((r) => r.productId === "red-flag")).toBe(true);
    expect((await listStockMovements(t.ctx.db)).total).toBe(5);
    expect((await listStockMovements(t.ctx.db, { productId: "nothing" })).rows).toEqual([]);
  });

  it("pages, 50 at a time by default, without losing the total", async () => {
    await log("red-flag", 60);
    const first = await listStockMovements(t.ctx.db);
    expect(first.rows).toHaveLength(50);
    expect(first.total).toBe(60);
    const rest = await listStockMovements(t.ctx.db, { offset: 50 });
    expect(rest.rows).toHaveLength(10);
    expect(rest.rows[0].after).toBe(10);
    const some = await listStockMovements(t.ctx.db, { limit: 5, offset: 2 });
    expect(some.rows.map((r) => r.after)).toEqual([58, 57, 56, 55, 54]);
    expect(some.total).toBe(60);
  });
});

describe("reordering collections and categories", () => {
  const order = async (collection: "collections" | "categories") => (await t.ctx.db.find(collection)).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  it("moves a category down one place and renumbers 10, 20, 30...", async () => {
    const before = (await order("categories")).map((c) => c.id);
    expect(await moveInOrder(t.ctx, staff, "categories", before[0], "down")).toEqual({ ok: true });
    const after = await order("categories");
    expect(after.map((c) => c.id).slice(0, 3)).toEqual([before[1], before[0], before[2]]);
    expect(after.map((c) => c.sortOrder)).toEqual(before.map((_, i) => (i + 1) * 10));
  });

  it("does nothing, and says nothing in the audit log, when an item is already at the end", async () => {
    const before = (await order("categories")).map((c) => c.id);
    const auditBefore = await t.ctx.db.count("audit");
    expect(await moveInOrder(t.ctx, staff, "categories", before.at(-1)!, "down")).toEqual({ ok: true });
    expect(await moveInOrder(t.ctx, staff, "categories", before[0], "up")).toEqual({ ok: true });
    expect((await order("categories")).map((c) => c.id)).toEqual(before);
    expect(await t.ctx.db.count("audit")).toBe(auditBefore);
  });

  it("writes who moved what to the audit log", async () => {
    const [, second] = await order("collections");
    await moveInOrder(t.ctx, staff, "collections", second.id, "up");
    const entries = await t.ctx.db.find("audit", { where: { action: "collection.reorder" } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ entity: "collection", entityId: second.id, actorLabel: staff.label });
    expect(entries[0].summary).toBe(`Moved “${second.name}” up`);
    await moveInOrder(t.ctx, staff, "categories", (await order("categories"))[0].id, "down");
    expect(await t.ctx.db.count("audit", { action: "category.reorder" })).toBe(1);
  });

  it("settles a tie on the order number by name before swapping", async () => {
    for (const c of await t.ctx.db.find("collections")) await t.ctx.db.update("collections", c.id, { sortOrder: 5 });
    const alphabetical = (await t.ctx.db.find("collections")).sort((a, b) => a.name.localeCompare(b.name)).map((c) => c.id);
    await moveInOrder(t.ctx, staff, "collections", alphabetical[2], "up");
    const after = (await order("collections")).map((c) => c.id);
    expect(after.slice(0, 3)).toEqual([alphabetical[0], alphabetical[2], alphabetical[1]]);
    expect((await order("collections")).map((c) => c.sortOrder)).toEqual(alphabetical.map((_, i) => (i + 1) * 10));
  });

  it("refuses an item that no longer exists, in either list", async () => {
    expect(await moveInOrder(t.ctx, staff, "collections", "ghost", "up")).toEqual({ ok: false, error: "That item no longer exists." });
    expect(await moveInOrder(t.ctx, staff, "categories", "ghost", "down")).toMatchObject({ ok: false });
  });
});

describe("loading what the shop shows", () => {
  it("returns one product's page content, with the facts the page prints", async () => {
    const stored = (await t.ctx.db.get("products", "red-flag"))!;
    const detail = (await loadProductDetail(t.ctx.db, "red-flag"))!;
    expect(detail).toMatchObject({ id: "red-flag", slug: "red-flag", name: stored.name, sku: stored.sku, description: stored.description });
    expect(detail.care.length).toBeGreaterThan(10);
    expect(detail.specs.length).toBeGreaterThan(0);
  });

  it("does not return what is not on sale, or does not exist", async () => {
    expect(await loadProductDetail(t.ctx.db, "no-such-perfume")).toBeNull();
    expect(await loadProductDetail(t.ctx.db, "")).toBeNull();
    await setStatus("red-flag", "draft");
    expect(await loadProductDetail(t.ctx.db, "red-flag")).toBeNull();
    await setStatus("red-flag", "archived");
    expect(await loadProductDetail(t.ctx.db, "red-flag")).toBeNull();
    await setStatus("red-flag", "active");
    expect(await loadProductDetail(t.ctx.db, "red-flag")).not.toBeNull();
  });

  it("finds a product by its address even after the address differs from its id", async () => {
    await t.ctx.db.update("products", "red-flag", { slug: "scarlet-warning" });
    expect(await loadProductDetail(t.ctx.db, "red-flag")).toBeNull();
    expect((await loadProductDetail(t.ctx.db, "scarlet-warning"))?.id).toBe("red-flag");
  });

  it("opens a set with what is inside it", async () => {
    const set = (await allProducts()).find((p) => p.line === "set")!;
    const detail = (await loadProductDetail(t.ctx.db, set.slug))!;
    expect(detail.contains?.length).toBeGreaterThan(0);
    const ids = new Set((await allProducts()).map((p) => p.id));
    expect(detail.contains!.every((c) => ids.has(c.id) && c.qty >= 1)).toBe(true);
  });

  it("loads the long description of the products asked for, only those on sale", async () => {
    await setStatus("black-flag", "draft");
    const stored = (await t.ctx.db.get("products", "red-flag"))!;
    const map = await loadDescriptions(t.ctx.db, ["red-flag", "black-flag", "ghost", "white-flag"]);
    expect([...map.keys()].sort()).toEqual(["red-flag", "white-flag"]);
    expect(map.get("red-flag")).toBe(stored.description);
    expect((await loadDescriptions(t.ctx.db, [])).size).toBe(0);
  });

  it("puts only products on sale into the catalogue, and keeps the collections tidy", async () => {
    await setStatus("red-flag", "draft");
    const catalog = await loadCatalog(t.ctx.db);
    expect(catalog.products.some((p) => p.id === "red-flag")).toBe(false);
    expect(catalog.products).toHaveLength(25);
    expect(catalog.collections.every((c) => !c.productIds.includes("red-flag"))).toBe(true);
    const flagCollection = (await t.ctx.db.find("collections")).find((c) => c.productIds.includes("red-flag"))!;
    expect(catalog.collections.find((c) => c.id === flagCollection.id)!.productIds.length).toBe(flagCollection.productIds.length - 1);
  });

  it("falls back to another product for a cover that is no longer on sale", async () => {
    const col = (await t.ctx.db.find("collections")).find((c) => c.productIds.length > 1)!;
    await t.ctx.db.update("collections", col.id, { cover: col.productIds[0] });
    await setStatus(col.productIds[0], "draft");
    const shown = (await loadCatalog(t.ctx.db)).collections.find((c) => c.id === col.id)!;
    expect(shown.cover).toBe(shown.productIds[0]);
    expect(shown.cover).not.toBe(col.productIds[0]);
  });

  it("leaves switched-off collections and categories out", async () => {
    await t.ctx.db.update("collections", "limited", { active: false });
    await t.ctx.db.update("categories", "limited", { active: false });
    const catalog = await loadCatalog(t.ctx.db);
    expect(catalog.collections.some((c) => c.id === "limited")).toBe(false);
    expect(catalog.categories.some((c) => c.id === "limited")).toBe(false);
    expect(catalog.collections.length).toBe(7);
  });

  it("counts what each category tile holds, worked out from the stored products instead of the code under test", async () => {
    const tile = async (id: string) => (await loadCatalog(t.ctx.db)).categories.find((c) => c.id === id)!.count;
    const check = async () => {
      const live = (await allProducts()).filter((p) => p.status === "active");
      const fragrances = live.filter((p) => p.kind === "fragrance");
      const gifts = (await t.ctx.db.get("collections", "gift-sets"))!.productIds.filter((id) => live.some((p) => p.id === id));
      const expected: Record<string, number> = {
        edp: fragrances.filter((p) => p.concentration === "Eau de Parfum").length,
        edt: fragrances.filter((p) => p.concentration === "Eau de Toilette").length,
        extrait: fragrances.filter((p) => p.concentration === "Extrait de Parfum").length,
        women: fragrances.filter((p) => p.gender === "women").length,
        men: fragrances.filter((p) => p.gender === "men").length,
        unisex: fragrances.filter((p) => p.gender === "unisex").length,
        best: live.filter((p) => p.isBestseller).length,
        new: live.filter((p) => p.isNew).length,
        trending: live.filter((p) => p.isTrending).length,
        gifts: gifts.length,
      };
      for (const [id, count] of Object.entries(expected)) expect(await tile(id), id).toBe(count);
      return expected;
    };

    const before = await check();
    // the tiles must tell apart: a filter that is ignored would make them all equal to the whole shop
    expect(new Set(["edp", "edt", "extrait", "women", "men", "unisex", "best"].map((id) => before[id])).size).toBeGreaterThan(3);
    expect(before.edp).toBeGreaterThan(0);
    expect(before.edp).toBeLessThan(26);

    const live = (await allProducts()).filter((p) => p.status === "active");
    await setStatus(live.find((p) => p.kind === "fragrance" && p.concentration === "Eau de Parfum" && p.isBestseller)!.id, "draft");
    await setStatus(live.find((p) => p.kind === "fragrance" && p.gender === "women" && !p.isBestseller)!.id, "draft");
    await setStatus((await t.ctx.db.get("collections", "gift-sets"))!.productIds[0], "draft");
    // hiding products lowers the tiles they belong to (check() has just worked out each exact figure again)
    const after = await check();
    expect(after.edp).toBeLessThan(before.edp);
    expect(after.best).toBeLessThan(before.best);
    expect(after.gifts).toBe(before.gifts - 1);
  });
});

describe("the settings the shop loads", () => {
  it("starts from the defaults when nothing has been saved", async () => {
    const empty = await createTestContext();
    expect(await loadSettings(empty.ctx.db)).toEqual({ ...DEFAULT_SETTINGS, id: "store" });
  });

  it("puts what was saved over the defaults, and fills in settings added since the shop was set up", async () => {
    const empty = await createTestContext();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { lowStockThreshold, returnWindowDays, ...older } = DEFAULT_SETTINGS;
    await empty.ctx.db.insert("settings", { ...older, id: "store", name: "Another Shop", updatedAt: "2026-01-01T00:00:00.000Z" } as unknown as SettingsRecord);
    const loaded = await loadSettings(empty.ctx.db);
    expect(loaded.name).toBe("Another Shop");
    expect(loaded.lowStockThreshold).toBe(DEFAULT_SETTINGS.lowStockThreshold);
    expect(loaded.returnWindowDays).toBe(DEFAULT_SETTINGS.returnWindowDays);
    expect(loaded.id).toBe("store");
  });

  it("keeps bank details and the edit time off the public side", () => {
    const settings: StoreSettings = { ...DEFAULT_SETTINGS, updatedAt: "2026-02-02T00:00:00.000Z", bank: { bankName: "Secret Bank", accountTitle: "Hidden Title", accountNumber: "9876543210", iban: "PK00SECRET" } };
    const publicSide = toPublicSettings(settings);
    expect(publicSide).not.toHaveProperty("bank");
    expect(publicSide).not.toHaveProperty("updatedAt");
    const json = JSON.stringify(publicSide);
    for (const secret of ["Secret Bank", "Hidden Title", "9876543210", "PK00SECRET"]) expect(json).not.toContain(secret);
    expect(publicSide.name).toBe(settings.name);
    expect(publicSide.freeShippingThreshold).toBe(settings.freeShippingThreshold);
  });
});

describe("where a category tile can send people", () => {
  it("starts with the whole shop and ends with the unboxing story", async () => {
    const links = await categoryLinkSuggestions(t.ctx.db);
    expect(links[0]).toEqual({ href: "/shop", label: "Everything in the shop" });
    expect(links.at(-1)).toEqual({ href: "/unbox", label: "The unboxing story" });
  });

  it("only suggests addresses the category form will accept, each once", async () => {
    const links = await categoryLinkSuggestions(t.ctx.db);
    expect(links.length).toBeGreaterThan(15);
    for (const link of links) {
      expect(isInternalHref(link.href), link.href).toBe(true);
      expect(link.label.trim().length, link.href).toBeGreaterThan(0);
    }
    expect(new Set(links.map((l) => l.href)).size).toBe(links.length);
  });

  it("offers each filter of the shop, and each collection in its own order", async () => {
    const links = await categoryLinkSuggestions(t.ctx.db);
    const hrefs = links.map((l) => l.href);
    for (const href of ["/shop?gender=women", "/shop?gender=men", "/shop?gender=unisex", "/shop?conc=edp", "/shop?conc=extrait", "/shop?list=best", "/shop?list=new", "/shop?list=trending"]) expect(hrefs, href).toContain(href);
    expect(hrefs).not.toContain("/shop?kind=fragrance");
    const collectionLinks = links.filter((l) => l.href.startsWith("/collections/"));
    const inOrder = (await t.ctx.db.find("collections")).sort((a, b) => a.sortOrder - b.sortOrder);
    expect(collectionLinks.map((l) => l.href)).toEqual(inOrder.map((c) => `/collections/${c.id}`));
    expect(collectionLinks[0].label).toBe(`${inOrder[0].name} collection`);
  });

  it("suggests a collection as soon as one is added", async () => {
    await t.ctx.db.insert("collections", { ...(await t.ctx.db.get("collections", "limited"))!, id: "festive", name: "Festive", sortOrder: 99 });
    const links = await categoryLinkSuggestions(t.ctx.db);
    expect(links.find((l) => l.href === "/collections/festive")?.label).toBe("Festive collection");
  });
});
