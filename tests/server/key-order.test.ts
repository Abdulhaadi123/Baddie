import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/store-settings";
import type { ProductRecord } from "@/server/db/schema";
import { saveProduct, type ProductInput } from "@/server/services/admin/catalog";
import { setupChecklist, updateSettings } from "@/server/services/admin/settings";
import type { Actor } from "@/server/services/audit";
import { createTestContext, type TestContext } from "../helpers";
import { inJsonbOrder } from "../jsonb-key-order";

/**
 * PostgreSQL's jsonb does not keep the order of an object's keys, so a record read back from it has its keys in another order
 * than the one a form builds. Nothing in the shop may depend on that order. These tests read everything back the way
 * PostgreSQL returns it (the same check, against a real server, is `TEST_DB=postgres`, see docs/ARCHITECTURE.md).
 */
const staff: Actor = { kind: "staff", id: "stf_1", label: "Ana Khan <ana@baddie.test>", role: "owner" };

const formFor = (p: ProductRecord): ProductInput => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, ...rest } = p;
  return structuredClone(rest);
};

const auditChanges = async (t: TestContext, action: string): Promise<string[][]> =>
  (await t.ctx.db.find("audit", { where: { action } })).map((entry) => [...(entry.meta as { changed: string[] }).changed].sort());

describe("the test database that reads records back in PostgreSQL's key order", () => {
  it("puts shorter names first, then alphabetical, and leaves arrays alone", () => {
    expect(Object.keys(inJsonbOrder({ enabled: true, id: "x", label: "l", eta: "e", fee: 1, note: "n" }))).toEqual(["id", "eta", "fee", "note", "label", "enabled"]);
    expect(inJsonbOrder({ list: [{ b: 1, a: 2 }, { b: 3, a: 4 }] })).toEqual({ list: [{ a: 2, b: 1 }, { a: 4, b: 3 }] });
    expect(inJsonbOrder({ list: [3, 1, 2] }).list).toEqual([3, 1, 2]);
    expect(Object.keys(inJsonbOrder({ a: 1, b: undefined }))).toEqual(["a"]);
  });

  it("really is what the shop gets back from it", async () => {
    const t = await createTestContext({ seed: true, jsonbOrder: true });
    const stored = (await t.ctx.db.get("settings", "store"))!;
    expect(Object.keys(stored.delivery[0])).toEqual(["id", "eta", "fee", "note", "label", "enabled"]);
    expect(Object.keys(stored.delivery[0])).not.toEqual(Object.keys(DEFAULT_SETTINGS.delivery[0]));
  });
});

describe("products and settings do not depend on the order of object keys", () => {
  let t: TestContext;
  beforeEach(async () => (t = await createTestContext({ seed: true, jsonbOrder: true })));

  it("lists exactly the product fields that changed", async () => {
    const [product] = await t.ctx.db.find("products", { where: { status: "active" } });
    const form = formFor(product);
    form.price = product.price + 100;
    form.tagline = "A new line.";
    expect((await saveProduct(t.ctx, staff, product.id, form)).ok).toBe(true);
    expect(await auditChanges(t, "product.update")).toEqual([["price", "tagline"]]);
  });

  it("lists nothing when a product is saved exactly as it was", async () => {
    const [product] = await t.ctx.db.find("products", { where: { status: "active" } });
    expect((await saveProduct(t.ctx, staff, product.id, formFor(product))).ok).toBe(true);
    expect(await auditChanges(t, "product.update")).toEqual([[]]);
  });

  it("does not call the delivery options changed when the form sends them back as they were", async () => {
    expect((await updateSettings(t.ctx, staff, { delivery: DEFAULT_SETTINGS.delivery.map((d) => ({ ...d })) })).ok).toBe(true);
    expect(await auditChanges(t, "settings.update")).toEqual([]);
  });

  it("lists the delivery options, and only them, when a fee really changes", async () => {
    const delivery = DEFAULT_SETTINGS.delivery.map((d) => (d.id === "standard" ? { ...d, fee: d.fee + 50 } : { ...d }));
    expect((await updateSettings(t.ctx, staff, { delivery })).ok).toBe(true);
    expect(await auditChanges(t, "settings.update")).toEqual([["delivery"]]);
  });

  it("only ticks off 'check the delivery fees' once they have been changed", async () => {
    const delivery = async () => (await setupChecklist(t.ctx.db)).find((item) => item.id === "delivery")!.done;
    expect(await delivery()).toBe(false);
    await updateSettings(t.ctx, staff, { delivery: DEFAULT_SETTINGS.delivery.map((d) => (d.id === "express" ? { ...d, fee: d.fee + 100 } : { ...d })) });
    expect(await delivery()).toBe(true);
  });
});
