import { readFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_SETTINGS, PHOTO_SLOTS, type PhotoSlot, type SitePhoto } from "@/lib/store-settings";
import { newId } from "@/server/auth/tokens";
import type { CategoryRecord, CollectionRecord, CouponRecord, FaqRecord, MediaRecord, PageRecord, ProductRecord, SettingsRecord, TestimonialRecord } from "@/server/db/schema";
import type { Database } from "@/server/db/types";
import { detectImage } from "@/server/storage/image";
import { isSafeKey, type MediaStorage } from "@/server/storage/types";
import { seedCategories, seedCollections, seedProducts } from "./data/catalog";
import { seedFaq, seedPages, seedTestimonials } from "./data/content";
import { seedCoupons } from "./data/coupons";
import { STARTER_PHOTOS, photoKey } from "./data/photos";

/**
 * THE ONE-TIME IMPORT.
 *
 * The shop's data lives in the database and its pictures in the picture storage (Cloudinary on the live shop). This file is
 * how a new database gets its starting content: the sample catalogue, collections, category tiles, coupons, FAQ,
 * testimonials, policy pages, settings and the site photographs. `npm run migrate` runs it, the Vercel build runs it, and
 * nothing in the running site reads `migration/` (a test checks that).
 *
 * Rules it keeps:
 *  - It only fills an EMPTY shop. A shop that has any content, or that was imported before, is never written to, so an
 *    owner's edits (and an owner who deleted a sample product) are safe on every deploy.
 *  - Pictures go first. If any upload fails, nothing is written to the database and the import can simply be run again.
 *  - Records are written in one transaction, so a database never ends up half imported.
 *  - A shop imported by an older version, whose records still point at files in /public (/products/..., /images/...), is
 *    repaired: those pictures are uploaded and the addresses rewritten. That is the only change it makes to a shop that
 *    already has content.
 */

/** The folder the starter pictures are read from, relative to the project root. */
export const DEFAULT_IMAGES_DIR = path.join(process.cwd(), "migration", "images");

/** A shop that was imported has this record in `counters`, so it is never imported into again, even if it is emptied. */
const MARKER = "starter-import";
/** Collections that hold the shop's content. All of them empty (and no marker) is what "a new database" means. */
const CONTENT = ["products", "collections", "categories", "coupons", "faq", "testimonials", "pages"] as const;

export interface StarterShop {
  products: ProductRecord[];
  collections: CollectionRecord[];
  categories: CategoryRecord[];
  coupons: CouponRecord[];
  faq: FaqRecord[];
  testimonials: TestimonialRecord[];
  pages: PageRecord[];
  settings: SettingsRecord;
  /** orders start at BD-10241 (counter value + 1) */
  orderCounter: number;
}

/** The starter shop as plain records. Every picture address in it is a storage KEY (`products/red-flag.png`), turned into a real address when it is imported. */
export function starterShop(options: { now?: Date; whatsappNumber?: string } = {}): StarterShop {
  const now = (options.now ?? new Date()).toISOString();
  const photos = Object.fromEntries(
    PHOTO_SLOTS.map((slot) => {
      const p = STARTER_PHOTOS[slot];
      return [slot, { src: photoKey(p), alt: p.alt, w: p.w, h: p.h }];
    }),
  ) as Record<PhotoSlot, SitePhoto>;
  return {
    products: seedProducts(),
    collections: seedCollections(),
    categories: seedCategories(),
    coupons: seedCoupons(),
    faq: seedFaq(),
    testimonials: seedTestimonials(),
    pages: seedPages(),
    settings: { id: "store", ...DEFAULT_SETTINGS, whatsappNumber: options.whatsappNumber ?? DEFAULT_SETTINGS.whatsappNumber, photos, updatedAt: now },
    orderCounter: 10240,
  };
}

/** key → description of every picture the starter shop uses. */
export function picturesOf(shop: StarterShop): Map<string, string> {
  const found = new Map<string, string>();
  const add = (img: { src: string; alt: string } | null | undefined) => {
    if (img && !found.has(img.src)) found.set(img.src, img.alt);
  };
  for (const p of shop.products) {
    add(p.image);
    p.gallery.forEach(add);
  }
  Object.values(shop.settings.photos).forEach(add);
  return found;
}

/** The same shop with every picture key replaced by the address pages should use. */
export function withAddresses(shop: StarterShop, urlFor: (key: string) => string): StarterShop {
  const one = <T extends { src: string }>(img: T): T => ({ ...img, src: urlFor(img.src) });
  return {
    ...shop,
    products: shop.products.map((p) => ({ ...p, image: p.image ? one(p.image) : p.image, gallery: p.gallery.map(one) })),
    settings: { ...shop.settings, photos: Object.fromEntries(Object.entries(shop.settings.photos).map(([slot, img]) => [slot, one(img)])) },
  };
}

/** A picture on disk, checked: its real type and size come from its own bytes. */
export interface PictureFile {
  key: string;
  alt: string;
  bytes: Buffer;
  mime: string;
  width: number;
  height: number;
}

/** Reads and checks the pictures. Every problem is reported at once, so one run is enough to fix them all. */
export async function readPictures(wanted: Map<string, string>, dir: string): Promise<PictureFile[]> {
  const problems: string[] = [];
  const files = await Promise.all(
    [...wanted].map(async ([key, alt]): Promise<PictureFile | null> => {
      if (!isSafeKey(key)) {
        problems.push(`${key}: not a valid picture name`);
        return null;
      }
      let bytes: Buffer;
      try {
        bytes = await readFile(path.join(dir, key));
      } catch {
        problems.push(`${key}: the file is missing from ${dir}`);
        return null;
      }
      const info = detectImage(bytes);
      if (!info) {
        problems.push(`${key}: not a PNG, JPEG, WebP or GIF picture`);
        return null;
      }
      return { key, alt, bytes, mime: info.mime, width: info.width, height: info.height };
    }),
  );
  if (problems.length) throw new Error(`The starter pictures are not complete:\n  - ${problems.join("\n  - ")}`);
  return files.filter((f): f is PictureFile => f !== null);
}

/** Runs `fn` over the items, a few at a time, and stops at the first failure. */
async function inPool<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let failed: unknown = null;
  const worker = async () => {
    while (next < items.length && failed === null) {
      const item = items[next++];
      try {
        await fn(item);
      } catch (error) {
        failed = error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  if (failed !== null) throw failed;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function upload(storage: MediaStorage, file: PictureFile, retryDelayMs: number): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await storage.put(file.key, file.bytes);
      return;
    } catch (error) {
      if (attempt >= 3) throw new Error(`Could not upload ${file.key}: ${error instanceof Error ? error.message : "unknown error"}`);
      await sleep(retryDelayMs * attempt);
    }
  }
}

/** `/products/red-flag.png` and `/images/box-in-hands.jpg` are what an older version stored; these are the keys they became. */
const LEGACY = /^\/(products|images)\/([a-z0-9][a-z0-9_-]*\.(?:png|jpg|jpeg|webp|gif))$/;
const legacyKey = (src: string): string | null => {
  const m = LEGACY.exec(src);
  return m ? `${m[1] === "products" ? "products" : "site"}/${m[2]}` : null;
};

interface ProductFix {
  id: string;
  patch: Pick<ProductRecord, "image" | "gallery">;
}

/** Products whose pictures still point at files in /public, with the corrected records and the pictures they need. */
async function legacyFixes(db: Database, urlFor: (key: string) => string): Promise<{ fixes: ProductFix[]; wanted: Map<string, string> }> {
  const fixes: ProductFix[] = [];
  const wanted = new Map<string, string>();
  for (const p of await db.find("products")) {
    let touched = false;
    const fix = <T extends { src: string; alt: string }>(img: T): T => {
      const key = legacyKey(img.src);
      if (!key) return img;
      touched = true;
      wanted.set(key, img.alt);
      return { ...img, src: urlFor(key) };
    };
    const image = p.image ? fix(p.image) : p.image;
    const gallery = (p.gallery ?? []).map(fix);
    if (touched) fixes.push({ id: p.id, patch: { image, gallery } });
  }
  return { fixes, wanted };
}

const toMedia = (f: PictureFile, url: string, at: string): MediaRecord => ({
  id: newId("med"),
  key: f.key,
  url,
  filename: path.basename(f.key),
  mime: f.mime,
  size: f.bytes.length,
  width: f.width,
  height: f.height,
  alt: f.alt.slice(0, 200),
  createdAt: at,
  createdBy: "import",
});

export interface ImportOptions {
  /** the clock; fixes the dates the sample records carry */
  now?: Date;
  /** digits with country code, for the shop's WhatsApp buttons */
  whatsappNumber?: string;
  /** `upload` (default) sends the pictures to the storage; `skip` only works out their addresses (tests that do not look at pictures) */
  images?: "upload" | "skip";
  imagesDir?: string;
  /** work out and report what would happen, change nothing (pictures are still read and checked) */
  dryRun?: boolean;
  /** pause before a failed upload is tried again */
  retryDelayMs?: number;
  log?: (line: string) => void;
}

export interface ImportReport {
  outcome: "imported" | "repaired" | "already-imported";
  dryRun: boolean;
  records: { products: number; collections: number; categories: number; coupons: number; faq: number; testimonials: number; pages: number };
  /** pictures uploaded (or, in a dry run, that would be) */
  pictures: number;
  /** products whose picture addresses were rewritten from /public paths */
  repairedProducts: number;
  /** the site photographs were added to settings that had none */
  sitePhotosAdded: boolean;
}

const NO_RECORDS: ImportReport["records"] = { products: 0, collections: 0, categories: 0, coupons: 0, faq: 0, testimonials: 0, pages: 0 };

export async function importStarterShop(ctx: { db: Database; storage: MediaStorage }, options: ImportOptions = {}): Promise<ImportReport> {
  const { db, storage } = ctx;
  const log = options.log ?? (() => undefined);
  const dir = options.imagesDir ?? DEFAULT_IMAGES_DIR;
  const upload_ = (options.images ?? "upload") === "upload";
  const now = options.now ?? new Date();
  const at = now.toISOString();
  const urlFor = (key: string) => storage.urlFor(key);
  const done = (outcome: ImportReport["outcome"], extra: Partial<ImportReport> = {}): ImportReport => ({
    outcome,
    dryRun: options.dryRun === true,
    records: NO_RECORDS,
    pictures: 0,
    repairedProducts: 0,
    sitePhotosAdded: false,
    ...extra,
  });

  const marked = (await db.get("counters", MARKER)) !== null;
  const counts = await Promise.all(CONTENT.map((name) => db.count(name)));
  const fresh = !marked && counts.every((n) => n === 0);

  // ---- an empty shop: the whole starter shop
  if (fresh) {
    const shop = starterShop({ now, whatsappNumber: options.whatsappNumber });
    const wanted = picturesOf(shop);
    const files = upload_ || options.dryRun ? await readPictures(wanted, dir) : [];
    const records = { products: shop.products.length, collections: shop.collections.length, categories: shop.categories.length, coupons: shop.coupons.length, faq: shop.faq.length, testimonials: shop.testimonials.length, pages: shop.pages.length };
    if (options.dryRun) return done("imported", { records, pictures: files.length });

    if (upload_) {
      log(`Uploading ${files.length} pictures to ${storage.driver} storage...`);
      await inPool(files, 4, async (file) => {
        await upload(storage, file, options.retryDelayMs ?? 700);
        log(`  uploaded ${file.key}`);
      });
    }
    const ready = withAddresses(shop, urlFor);
    const outcome = await db.transaction(async (tx) => {
      // somebody else (a second build running at the same moment) may have finished first
      if (await tx.get("counters", MARKER)) return "already-imported" as const;
      // one after another: a transaction is one connection, and a connection runs one query at a time
      for (const name of CONTENT) if ((await tx.count(name)) > 0) return "already-imported" as const;
      for (const p of ready.products) await tx.insert("products", p);
      for (const c of ready.collections) await tx.insert("collections", c);
      for (const c of ready.categories) await tx.insert("categories", c);
      for (const c of ready.coupons) await tx.insert("coupons", c);
      for (const f of ready.faq) await tx.insert("faq", f);
      for (const t of ready.testimonials) await tx.insert("testimonials", t);
      for (const p of ready.pages) await tx.insert("pages", p);
      // settings an owner saved before the import (a database used without the import) win, field by field
      const saved = await tx.get("settings", "store");
      await tx.upsert("settings", saved ? { ...ready.settings, ...saved, photos: { ...ready.settings.photos, ...(saved.photos ?? {}) } } : ready.settings);
      await tx.upsert("counters", { id: "order", value: ready.orderCounter });
      for (const f of files) await tx.insert("media", toMedia(f, urlFor(f.key), at));
      await tx.upsert("counters", { id: MARKER, value: 1 });
      return "imported" as const;
    });
    return outcome === "imported" ? done("imported", { records, pictures: files.length }) : done("already-imported");
  }

  // ---- a shop that has content: leave it alone, except for pictures an older version left in /public
  const { fixes, wanted } = await legacyFixes(db, urlFor);
  const settings = await db.get("settings", "store");
  const addPhotos = settings !== null && settings.photos === undefined;
  if (addPhotos) for (const slot of PHOTO_SLOTS) wanted.set(photoKey(STARTER_PHOTOS[slot]), STARTER_PHOTOS[slot].alt);
  if (!fixes.length && !addPhotos) return done("already-imported");

  const files = upload_ || options.dryRun ? await readPictures(wanted, dir) : [];
  if (options.dryRun) return done("repaired", { pictures: files.length, repairedProducts: fixes.length, sitePhotosAdded: addPhotos });
  if (upload_) {
    log(`Uploading ${files.length} pictures to ${storage.driver} storage...`);
    await inPool(files, 4, async (file) => {
      await upload(storage, file, options.retryDelayMs ?? 700);
      log(`  uploaded ${file.key}`);
    });
  }
  await db.transaction(async (tx) => {
    for (const fix of fixes) await tx.update("products", fix.id, fix.patch);
    if (addPhotos) {
      const photos = Object.fromEntries(PHOTO_SLOTS.map((slot) => [slot, { src: urlFor(photoKey(STARTER_PHOTOS[slot])), alt: STARTER_PHOTOS[slot].alt, w: STARTER_PHOTOS[slot].w, h: STARTER_PHOTOS[slot].h }]));
      await tx.update("settings", "store", { photos });
    }
    for (const f of files) if (!(await tx.findOne("media", { key: f.key }))) await tx.insert("media", toMedia(f, urlFor(f.key), at));
  });
  return done("repaired", { pictures: files.length, repairedProducts: fixes.length, sitePhotosAdded: addPhotos });
}
