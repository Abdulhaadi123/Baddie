import "server-only";
import { cache } from "react";
import { makeCatalogApi } from "@/lib/catalog-api";
import { getContext } from "../context";
import { loadCatalog, loadDescriptions, loadProductDetail, loadSettings, toPublicSettings } from "../services/catalog";
import { featuredCoupons } from "../services/coupons";
import { loadFaq, loadPage, loadTestimonials } from "../services/content";

/**
 * What server components use to read the shop. Reads the database on every request (cheap for the file adapter, and always
 * current: a product edited in the admin panel shows on the next page load). With a hosted database, this is the single
 * place to wrap `loadCatalog` in `unstable_cache` with a `catalog` tag; the admin actions would then call `updateTag("catalog")`.
 */
export const getCatalog = cache(async () => loadCatalog((await getContext()).db));

/** Just the public settings (name, tagline, delivery rules...), for pages that do not need the products. Falls back to the defaults when the database cannot be reached (for example while the app is being built). */
export const getSettings = cache(async () => {
  try {
    return toPublicSettings(await loadSettings((await getContext()).db));
  } catch (error) {
    console.error("[baddie] could not read the settings, using the defaults", error);
    const { DEFAULT_SETTINGS } = await import("@/lib/store-settings");
    return toPublicSettings(DEFAULT_SETTINGS);
  }
});

/** The catalogue with lookups (`byId`, `pick`, `hero`, ...). */
export const getCatalogApi = cache(async () => makeCatalogApi(await getCatalog()));

export const getProductDetail = cache(async (slug: string) => loadProductDetail((await getContext()).db, slug));

/** Codes promoted on the home page. */
export const getFeaturedCoupons = cache(async () => {
  const ctx = await getContext();
  return featuredCoupons(ctx.db, ctx.now());
});

/** Long descriptions for a few products, by id. */
export const getDescriptions = async (ids: readonly string[]) => loadDescriptions((await getContext()).db, ids);

/** The FAQ, grouped, with {{placeholders}} filled from Settings. */
export const getFaq = cache(async () => loadFaq((await getContext()).db));

/** A policy page (shipping, returns, privacy, terms) by slug. */
export const getPage = cache(async (slug: string) => loadPage((await getContext()).db, slug));

/** Customer lines for the home page. */
export const getTestimonials = cache(async () => loadTestimonials((await getContext()).db));
