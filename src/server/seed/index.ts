import "server-only";
import { DEFAULT_SETTINGS } from "@/lib/store-settings";
import type { Database } from "../db/types";
import { seedCategories, seedCollections, seedProducts } from "./catalog";
import { seedFaq, seedPages, seedTestimonials } from "./content";
import { seedCoupons } from "./coupons";

/**
 * Fills an empty database with the starting shop: the sample catalogue, collections, category tiles, coupons, FAQ,
 * testimonials, policy pages and settings. It runs once, in one transaction, and does nothing if settings already exist,
 * so it can never overwrite a shop that has been edited. Returns true when it seeded.
 */
export async function seedDatabase(db: Database, options: { now?: Date; whatsappNumber?: string } = {}): Promise<boolean> {
  const now = (options.now ?? new Date()).toISOString();
  return db.transaction(async (tx) => {
    if (await tx.get("settings", "store")) return false;
    const products = seedProducts();
    for (const p of products) await tx.insert("products", p);
    for (const c of seedCollections()) await tx.insert("collections", c);
    for (const c of seedCategories()) await tx.insert("categories", c);
    for (const c of seedCoupons()) await tx.insert("coupons", c);
    for (const f of seedFaq()) await tx.insert("faq", f);
    for (const t of seedTestimonials()) await tx.insert("testimonials", t);
    for (const p of seedPages()) await tx.insert("pages", p);
    await tx.insert("settings", { id: "store", ...DEFAULT_SETTINGS, whatsappNumber: options.whatsappNumber ?? DEFAULT_SETTINGS.whatsappNumber, updatedAt: now });
    // orders start at BD-10241 (counter value + 1)
    await tx.upsert("counters", { id: "order", value: 10240 });
    return true;
  });
}
