import { mkdtempSync, copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, PHOTO_SLOTS } from "@/lib/store-settings";
import type { Database } from "@/server/db/types";
import { isShopPicture } from "@/server/services/admin/catalog";
import { MemoryStorage, type MediaStorage } from "@/server/storage";
import { CloudinaryStorage } from "@/server/storage/cloudinary";
import { detectImage } from "@/server/storage/image";
import { DEFAULT_IMAGES_DIR, importStarterShop, picturesOf, starterShop } from "../../migration/import";
import { createTestContext } from "../helpers";
import { PretendCloudinary } from "../pretend-cloudinary";

const NOW = new Date("2026-12-08T10:00:00.000Z");
const FAST = { now: NOW, retryDelayMs: 0 };
const temp: string[] = [];
afterAll(() => temp.forEach((d) => rmSync(d, { recursive: true, force: true })));

const filesOnDisk = (): string[] =>
  (readdirSync(DEFAULT_IMAGES_DIR, { recursive: true }) as string[])
    .map((f) => f.split(path.sep).join("/"))
    .filter((f) => /\.(png|jpe?g|webp|gif)$/.test(f))
    .sort();

const strings = (value: unknown): string[] => (typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(strings) : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []);
const EVERYTHING = ["products", "collections", "categories", "coupons", "faq", "testimonials", "pages", "settings", "media"] as const;
const everyString = async (db: Database) => (await Promise.all(EVERYTHING.map((c) => db.find(c)))).flatMap(strings);

/** A MemoryStorage that remembers how many uploads it was given. */
class CountingStorage extends MemoryStorage {
  puts = 0;
  override async put(key: string, data: Buffer) {
    this.puts++;
    return super.put(key, data);
  }
}

const cloudinary = () => {
  const pretend = new PretendCloudinary({ cloud: "my-cloud", apiKey: "123456789012345", apiSecret: "s3cr3t-Value_xyz-789", now: () => NOW.getTime() });
  const storage = new CloudinaryStorage({ cloudName: "my-cloud", apiKey: "123456789012345", apiSecret: "s3cr3t-Value_xyz-789", folder: "baddie" }, { fetch: pretend.fetch, now: () => NOW.getTime() });
  return { pretend, storage };
};

describe("the pictures the starter shop uses", () => {
  it("are all files in migration/images, with exactly the size each record claims", () => {
    const shop = starterShop({ now: NOW });
    const problems: string[] = [];
    const check = (img: { src: string; w: number; h: number } | null) => {
      if (!img) return;
      let info;
      try {
        info = detectImage(readFileSync(path.join(DEFAULT_IMAGES_DIR, img.src)));
      } catch {
        return void problems.push(`${img.src}: no such file`);
      }
      if (!info) return void problems.push(`${img.src}: not a picture`);
      if (info.width !== img.w || info.height !== img.h) problems.push(`${img.src}: the file is ${info.width}x${info.height} but the record says ${img.w}x${img.h}`);
    };
    for (const p of shop.products) {
      check(p.image);
      p.gallery.forEach(check);
    }
    Object.values(shop.settings.photos).forEach(check);
    expect(problems).toEqual([]);
  });

  it("are the only pictures in migration/images: nothing is left over and nothing is missing", () => {
    expect([...picturesOf(starterShop({ now: NOW })).keys()].sort()).toEqual(filesOnDisk());
  });

  it("are named with storage keys, never with the paths of files served by the site", () => {
    for (const key of picturesOf(starterShop({ now: NOW })).keys()) expect(key, key).toMatch(/^(products|site)\/[a-z0-9][a-z0-9_-]*\.(png|jpg)$/);
  });
});

describe("importing the starter shop into an empty database", () => {
  it("writes every record, uploads every picture, and points each record at the stored picture", async () => {
    const { ctx } = await createTestContext();
    const storage = new CountingStorage();
    const report = await importStarterShop({ db: ctx.db, storage }, FAST);
    const shop = starterShop({ now: NOW });

    expect(report).toMatchObject({ outcome: "imported", dryRun: false, pictures: filesOnDisk().length, repairedProducts: 0 });
    expect(report.records).toEqual({ products: shop.products.length, collections: shop.collections.length, categories: shop.categories.length, coupons: shop.coupons.length, faq: shop.faq.length, testimonials: shop.testimonials.length, pages: shop.pages.length });
    for (const name of ["products", "collections", "categories", "coupons", "faq", "testimonials", "pages"] as const) expect(await ctx.db.count(name), name).toBe(report.records[name]);
    expect(await ctx.db.get("counters", "order")).toEqual({ id: "order", value: 10240 });
    expect(await ctx.db.get("settings", "store")).toMatchObject({ name: DEFAULT_SETTINGS.name, tagline: DEFAULT_SETTINGS.tagline });

    // each picture file reached the storage with its own bytes
    expect([...storage.files.keys()].sort()).toEqual(filesOnDisk());
    for (const [key, data] of storage.files) expect(data.equals(readFileSync(path.join(DEFAULT_IMAGES_DIR, key))), key).toBe(true);

    // every record carries the storage's address for its picture, and none is a path to a file of the site itself
    const red = (await ctx.db.get("products", "red-flag"))!;
    expect(red.image?.src).toBe(storage.urlFor("products/red-flag.png"));
    expect(red.gallery.length).toBeGreaterThan(0);
    for (const g of red.gallery) expect(g.src.startsWith(storage.publicBase + "site/"), g.src).toBe(true);
    const settings = (await ctx.db.get("settings", "store"))!;
    expect(Object.keys(settings.photos).sort()).toEqual([...PHOTO_SLOTS].sort());
    for (const photo of Object.values(settings.photos)) expect(photo.src.startsWith(storage.publicBase + "site/")).toBe(true);
    expect((await everyString(ctx.db)).filter((s) => /^\/(products|images)\//.test(s))).toEqual([]);

    // the pictures are in the media library too, so the admin panel can reuse (and protect) them
    const media = await ctx.db.find("media");
    expect(media).toHaveLength(filesOnDisk().length);
    expect(media.every((m) => m.createdBy === "import" && m.width > 0 && m.height > 0 && m.url === storage.urlFor(m.key))).toBe(true);
    // and the admin product form would accept each one when the product is saved again
    for (const p of await ctx.db.find("products")) {
      expect(isShopPicture(p.image!.src, storage), p.image!.src).toBe(true);
      for (const g of p.gallery) expect(isShopPicture(g.src, storage), g.src).toBe(true);
    }
  });

  it("on Cloudinary: signed uploads under the shop's folder, nothing else contacted, no secret sent", async () => {
    const { ctx } = await createTestContext();
    const { pretend, storage } = cloudinary();
    await importStarterShop({ db: ctx.db, storage }, FAST);

    const uploads = pretend.calls.filter((c) => c.method === "POST" && c.url.endsWith("/image/upload"));
    expect(uploads).toHaveLength(filesOnDisk().length);
    expect(new Set(uploads.map((u) => u.fields.public_id)).size).toBe(uploads.length);
    expect(pretend.files.has("baddie/products/red-flag")).toBe(true);
    expect(pretend.files.has("baddie/site/box-in-hands")).toBe(true);
    expect([...pretend.hosts]).toEqual(["api.cloudinary.com"]);
    expect(pretend.everythingSent).not.toContain("s3cr3t-Value_xyz-789");

    const red = (await ctx.db.get("products", "red-flag"))!;
    expect(red.image?.src).toBe("https://res.cloudinary.com/my-cloud/image/upload/baddie/products/red-flag.png");
    expect(isShopPicture(red.image!.src, storage)).toBe(true);
    // the address really serves the picture that was uploaded
    const served = await storage.get("products/red-flag.png");
    expect(served?.data.equals(readFileSync(path.join(DEFAULT_IMAGES_DIR, "products/red-flag.png")))).toBe(true);
  });

  it("only fills an empty shop: a second run changes nothing, whatever the owner has done since", async () => {
    const { ctx } = await createTestContext();
    const storage = new CountingStorage();
    await importStarterShop({ db: ctx.db, storage }, FAST);
    const uploaded = storage.puts;

    await ctx.db.update("products", "red-flag", { price: 9999 });
    await ctx.db.delete("products", "velvet-riot");
    await ctx.db.update("settings", "store", { tagline: "Mine now." });
    const before = (await ctx.db.find("products")).length;

    expect(await importStarterShop({ db: ctx.db, storage }, FAST)).toMatchObject({ outcome: "already-imported", pictures: 0, repairedProducts: 0 });
    expect(storage.puts).toBe(uploaded);
    expect((await ctx.db.get("products", "red-flag"))?.price).toBe(9999);
    expect(await ctx.db.get("products", "velvet-riot")).toBeNull();
    expect((await ctx.db.get("settings", "store"))?.tagline).toBe("Mine now.");
    expect((await ctx.db.find("products")).length).toBe(before);
  });

  it("never brings the sample shop back, even if the owner deleted all of it", async () => {
    const { ctx } = await createTestContext();
    const storage = new CountingStorage();
    await importStarterShop({ db: ctx.db, storage }, FAST);
    for (const name of ["products", "collections", "categories", "coupons", "faq", "testimonials", "pages"] as const) {
      for (const record of await ctx.db.find(name)) await ctx.db.delete(name, record.id);
    }
    const uploaded = storage.puts;
    expect(await importStarterShop({ db: ctx.db, storage }, FAST)).toMatchObject({ outcome: "already-imported" });
    expect(await ctx.db.count("products")).toBe(0);
    expect(storage.puts).toBe(uploaded);
  });

  it("keeps settings an owner saved before any import, and adds what is missing", async () => {
    const { ctx } = await createTestContext();
    await ctx.db.upsert("settings", { ...DEFAULT_SETTINGS, id: "store", name: "Mine", email: "me@shop.test", updatedAt: NOW.toISOString() });
    const report = await importStarterShop({ db: ctx.db, storage: new MemoryStorage() }, FAST);
    expect(report.outcome).toBe("imported");
    const settings = (await ctx.db.get("settings", "store"))!;
    expect(settings).toMatchObject({ name: "Mine", email: "me@shop.test" });
    expect(Object.keys(settings.photos)).toHaveLength(PHOTO_SLOTS.length);
    expect(await ctx.db.count("products")).toBe(report.records.products);
  });

  it("two imports at the same moment make one shop, not two", async () => {
    const { ctx } = await createTestContext();
    const storage = new MemoryStorage();
    const [a, b] = await Promise.all([importStarterShop({ db: ctx.db, storage }, FAST), importStarterShop({ db: ctx.db, storage }, FAST)]);
    expect([a.outcome, b.outcome].sort()).toEqual(["already-imported", "imported"]);
    expect(await ctx.db.count("products")).toBe(starterShop({ now: NOW }).products.length);
    expect(await ctx.db.count("media")).toBe(filesOnDisk().length);
  });

  it("writes nothing to the database when a picture cannot be uploaded, and works when run again", async () => {
    const { ctx } = await createTestContext();
    const { pretend, storage } = cloudinary();
    let attempts = 0;
    pretend.intercept = (url, init) => {
      const form = init?.body instanceof FormData ? init.body : null;
      if (url.pathname.endsWith("/image/upload") && form?.get("public_id") === "baddie/products/red-flag") {
        attempts += 1;
        return Response.json({ error: { message: "Server unavailable" } }, { status: 503 });
      }
      return undefined;
    };
    await expect(importStarterShop({ db: ctx.db, storage }, FAST)).rejects.toThrow(/Could not upload products\/red-flag\.png.*Cloudinary refused the request/);
    expect(attempts).toBe(3); // tried three times, then gave up
    expect(await ctx.db.count("products")).toBe(0);
    expect(await ctx.db.get("settings", "store")).toBeNull();
    expect(await ctx.db.get("counters", "starter-import")).toBeNull();
    expect(await ctx.db.count("media")).toBe(0);

    pretend.intercept = null;
    expect(await importStarterShop({ db: ctx.db, storage }, FAST)).toMatchObject({ outcome: "imported" });
    expect(await ctx.db.count("products")).toBeGreaterThan(20);
  });

  it("tells you every missing or damaged picture at once, and writes nothing", async () => {
    const { ctx } = await createTestContext();
    const dir = mkdtempSync(path.join(tmpdir(), "baddie-pictures-"));
    temp.push(dir);
    mkdirSync(path.join(dir, "products"), { recursive: true });
    copyFileSync(path.join(DEFAULT_IMAGES_DIR, "products/red-flag.png"), path.join(dir, "products/red-flag.png"));
    const error = await importStarterShop({ db: ctx.db, storage: new MemoryStorage() }, { ...FAST, imagesDir: dir }).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toMatch(/not complete/);
    expect(message).toContain("products/velvet-riot.png: the file is missing");
    expect(message).toContain("site/box-in-hands.jpg: the file is missing");
    expect(message).not.toContain("products/red-flag.png");
    expect(await ctx.db.count("products")).toBe(0);
  });

  it("a dry run checks the pictures and reports the plan, and changes nothing", async () => {
    const { ctx } = await createTestContext();
    const storage = new CountingStorage();
    const report = await importStarterShop({ db: ctx.db, storage }, { ...FAST, dryRun: true });
    expect(report).toMatchObject({ outcome: "imported", dryRun: true, pictures: filesOnDisk().length });
    expect(report.records.products).toBeGreaterThan(20);
    expect(storage.puts).toBe(0);
    expect(await ctx.db.count("products")).toBe(0);
    expect(await ctx.db.get("settings", "store")).toBeNull();
    // and a real run afterwards still imports
    expect((await importStarterShop({ db: ctx.db, storage }, FAST)).outcome).toBe("imported");
  });

  it("images: skip works out the addresses without reading or uploading anything (for tests)", async () => {
    const { ctx } = await createTestContext();
    const storage = new CountingStorage();
    await importStarterShop({ db: ctx.db, storage }, { ...FAST, images: "skip", imagesDir: "/nonexistent" });
    expect(storage.puts).toBe(0);
    expect((await ctx.db.get("products", "red-flag"))?.image?.src).toBe("/media/products/red-flag.png");
    expect(await ctx.db.count("media")).toBe(0);
  });
});

describe("repairing a shop an older version imported", () => {
  /** What an older version left behind: pictures that are files of the site, no site photos in the settings, no marker. */
  async function olderShop() {
    const { ctx } = await createTestContext();
    await importStarterShop({ db: ctx.db, storage: new MemoryStorage() }, { ...FAST, images: "skip" });
    for (const p of await ctx.db.find("products")) {
      await ctx.db.update("products", p.id, {
        image: p.image ? { ...p.image, src: p.image.src.replace("/media/products/", "/products/") } : null,
        gallery: p.gallery.map((g) => ({ ...g, src: g.src.replace("/media/site/", "/images/") })),
      });
    }
    const settings = (await ctx.db.get("settings", "store"))!;
    await ctx.db.upsert("settings", { ...settings, photos: undefined } as unknown as typeof settings);
    await ctx.db.delete("counters", "starter-import");
    return ctx;
  }

  it("uploads the pictures those records name, rewrites the addresses and adds the site photos", async () => {
    const ctx = await olderShop();
    expect((await everyString(ctx.db)).some((s) => s.startsWith("/products/"))).toBe(true);
    const storage = new CountingStorage();
    const report = await importStarterShop({ db: ctx.db, storage }, FAST);

    expect(report).toMatchObject({ outcome: "repaired", sitePhotosAdded: true, repairedProducts: await ctx.db.count("products"), pictures: filesOnDisk().length });
    expect((await everyString(ctx.db)).filter((s) => /^\/(products|images)\//.test(s))).toEqual([]);
    expect((await ctx.db.get("products", "red-flag"))?.image?.src).toBe(storage.urlFor("products/red-flag.png"));
    expect(Object.keys((await ctx.db.get("settings", "store"))!.photos)).toHaveLength(PHOTO_SLOTS.length);
    expect(storage.files.size).toBe(filesOnDisk().length);
    expect(await ctx.db.count("media")).toBe(filesOnDisk().length);
    expect(await ctx.db.count("products")).toBeGreaterThan(20); // nothing was added or removed

    const again = await importStarterShop({ db: ctx.db, storage }, FAST);
    expect(again.outcome).toBe("already-imported");
    expect(storage.puts).toBe(filesOnDisk().length);
  });

  it("does not put a site photo back that the owner removed (an empty photos object means 'none on purpose')", async () => {
    const { ctx } = await createTestContext();
    const storage = new CountingStorage();
    await importStarterShop({ db: ctx.db, storage }, FAST);
    await ctx.db.update("settings", "store", { photos: {} });
    const puts = storage.puts;
    expect((await importStarterShop({ db: ctx.db, storage }, FAST)).outcome).toBe("already-imported");
    expect(storage.puts).toBe(puts);
    expect((await ctx.db.get("settings", "store"))?.photos).toEqual({});
  });

  it("leaves a picture the owner uploaded alone", async () => {
    const { ctx } = await createTestContext();
    const storage: MediaStorage = new MemoryStorage();
    await importStarterShop({ db: ctx.db, storage }, FAST);
    await ctx.db.update("products", "red-flag", { image: { src: "/media/2026/12/abc123.png", alt: "mine", w: 800, h: 1000 } });
    expect((await importStarterShop({ db: ctx.db, storage }, FAST)).outcome).toBe("already-imported");
    expect((await ctx.db.get("products", "red-flag"))?.image?.src).toBe("/media/2026/12/abc123.png");
  });
});
